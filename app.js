/* Harbor: AI Family Document Manager (frontend)
   Talks to Supabase Auth (Google + email) and to the FastAPI backend with the user's token. */
(() => {
  "use strict";

  /* ---------- setup ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);

  const TYPES = ["Aadhaar Card", "PAN Card", "Passport", "Driving Licence", "Voter ID", "Birth Certificate", "Educational Certificate", "Course / Skill Certificate", "Marksheet", "Insurance Document", "Medical Document", "Bank Document", "Other"];
  const MAY = { "Passport": 10, "Driving Licence": 20, "Insurance Document": 1, "Medical Document": 1, "Bank Document": 1 };
  const COLORS = ["var(--accent)", "color-mix(in srgb,var(--accent) 80%,var(--card))", "color-mix(in srgb,var(--accent) 65%,var(--card))", "color-mix(in srgb,var(--accent) 90%,var(--card))", "color-mix(in srgb,var(--accent) 72%,var(--card))"];
  const OK_TYPES = ["application/pdf", "image/png", "image/jpeg"];
  const EXT = { "application/pdf": ".pdf", "image/png": ".png", "image/jpeg": ".jpg" };
  const MAX_MB = 10;
  const CATS = [["gov", "Government IDs", "#9C6A5E"], ["edu", "Education", "#7C8F6B"], ["cert", "Certificates", "#B07A9E"], ["fin", "Finance & Insurance", "#C28A3A"], ["med", "Medical", "#B5524A"], ["other", "Other", "#8A7468"]];
  const CATOF = { "Aadhaar Card": "gov", "PAN Card": "gov", "Passport": "gov", "Driving Licence": "gov", "Voter ID": "gov", "Birth Certificate": "gov", "Educational Certificate": "edu", "Marksheet": "edu", "Course / Skill Certificate": "cert", "Insurance Document": "fin", "Bank Document": "fin", "Medical Document": "med" };
  const catOf = (d) => d.category || CATOF[d.doc_type] || "other";
  const catColor = (d) => (CATS.find(([k]) => k === catOf(d)) || CATS[5])[2];

  const S = { user: null, family: null, members: [], docs: [], notes: [], tab: "family", pid: null, cur: null, res: null, q: "", cat: "all", dq: "" };
  let F = {}; // add/edit document form state

  /* ---------- helpers ---------- */
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const dleft = (e) => Math.round((new Date(e + "T00:00:00") - today()) / 864e5);
  const stage = (d) => (d < 0 ? "expired" : d <= 7 ? "d7" : d <= 30 ? "d30" : d <= 90 ? "d90" : "ok");
  const stageTxt = (d) => (d < 0 ? `Expired ${-d} days ago` : d === 0 ? "Expires today" : `${d} days left`);
  const stageCol = (s) => ({ expired: "var(--st-bad)", d7: "var(--st-bad)", d30: "var(--st-d30)", d90: "var(--st-d90)", ok: "var(--st-ok)" }[s] || "#7fd1ae");
  const member = (id) => S.members.find((m) => String(m.id) === String(id));
  const mcolor = (m) => COLORS[Math.max(0, S.members.indexOf(m)) % COLORS.length];
  const expiring = () => S.docs.filter((d) => d.expiry_date).sort((a, b) => dleft(a.expiry_date) - dleft(b.expiry_date));
  const urgent = () => expiring().filter((d) => dleft(d.expiry_date) <= 30).length;
  const who = (u) => u.user_metadata?.username || u.user_metadata?.full_name || u.email;

  let toastTimer;
  function toast(t) {
    const e = $("#toast"); e.textContent = t; e.classList.add("on");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => e.classList.remove("on"), 3000);
  }
  const modal = (h) => { $("#sheet").innerHTML = h; $("#modal").classList.add("on"); };
  const closeM = () => $("#modal").classList.remove("on");

  /* ---------- API (sends the Supabase token to FastAPI) ---------- */
  async function api(path, { method = "GET", json, form } = {}) {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) throw new Error("Please sign in again.");
    const headers = { Authorization: `Bearer ${session.access_token}` };
    let body;
    if (json) { headers["Content-Type"] = "application/json"; body = JSON.stringify(json); }
    if (form) body = form;
    let res;
    try { res = await fetch(CFG.API_BASE + path, { method, headers, body }); }
    catch { throw new Error("Cannot reach the server. Check that the backend is running."); }
    if (res.status === 401) { await sb.auth.signOut(); throw new Error("Session expired. Please sign in again."); }
    if (!res.ok) {
      let m = "Something went wrong.";
      try { const j = await res.json(); if (typeof j.detail === "string") m = j.detail; } catch { /* ignore */ }
      const err = new Error(m); err.status = res.status; throw err;
    }
    return res.status === 204 ? null : res.json();
  }

  /* ---------- auth (Google + email/password with username) ---------- */
  let AM = "in", AEM = "", AUN = "", PEND = null, CD = 0, cdTimer;

  function startCD() {
    CD = 30; clearInterval(cdTimer);
    cdTimer = setInterval(() => {
      CD--; const b = $('[data-au="resend"]');
      if (b) { b.disabled = CD > 0; b.textContent = CD > 0 ? `Resend in ${CD}s` : "Resend email"; }
      if (CD <= 0) clearInterval(cdTimer);
    }, 1000);
  }

  function drawAuth() {
    const a = $("#auth");
    if (PEND) {
      a.innerHTML = `<div class="vbox"><h3>Check your inbox</h3><p style="margin:.4rem 0 .9rem">We sent a verification link to <b>${esc(PEND)}</b>. Open it to activate your account. You will be signed in automatically.</p>
        <div class="row"><button class="btn ghost" data-au="resend" ${CD > 0 ? "disabled" : ""}>${CD > 0 ? `Resend in ${CD}s` : "Resend email"}</button></div>
        <p style="margin:.8rem 0"></p><button class="chip" data-au="change">Use a different email</button></div>`;
      return;
    }
    a.innerHTML = `<div class="atabs"><button data-au="in" class="${AM === "in" ? "on" : ""}">Sign in</button><button data-au="up" class="${AM === "up" ? "on" : ""}">Create account</button></div>
      ${AM === "up" ? `<label for="un">Username</label><input id="un" type="text" autocomplete="username" maxlength="20" placeholder="e.g. johra_46" value="${esc(AUN)}">` : ""}
      <label for="em">Email</label><input id="em" type="email" autocomplete="email" placeholder="you@example.com" value="${esc(AEM)}">
      <label for="pw">Password</label><input id="pw" type="password" autocomplete="${AM === "up" ? "new-password" : "current-password"}" placeholder="At least 8 characters">
      <div class="err" id="aerr"></div>
      <button class="btn" data-au="go" style="width:100%">${AM === "up" ? "Create account" : "Sign in with email"}</button>`;
  }

  async function authGo() {
    const em = $("#em").value.trim().toLowerCase(), pw = $("#pw").value, un = $("#un")?.value.trim() || "";
    const err = (t) => { $("#aerr").textContent = t; }, btn = $('[data-au="go"]');
    AEM = em; AUN = un;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return err("Enter a valid email address.");
    btn.disabled = true;
    try {
      if (AM === "up") {
        if (!/^[A-Za-z0-9_]{3,20}$/.test(un)) return err("Username must be 3 to 20 characters: letters, numbers or underscore.");
        if (pw.length < 8) return err("Password must be at least 8 characters.");
        const { data: free, error: e1 } = await sb.rpc("username_available", { p_username: un });
        if (e1) throw e1;
        if (!free) return err("This username is taken. Try another.");
        const { error } = await sb.auth.signUp({ email: em, password: pw, options: { data: { username: un }, emailRedirectTo: location.origin + location.pathname } });
        if (error) throw error;
        PEND = em; startCD(); drawAuth();
      } else {
        const { error } = await sb.auth.signInWithPassword({ email: em, password: pw });
        if (error) {
          if (/confirm/i.test(error.message)) { PEND = em; startCD(); drawAuth(); toast("Verify your email first."); return; }
          throw error;
        }
      }
    } catch (e) { err(e.message || "Something went wrong."); }
    finally { btn.disabled = false; }
  }

  $("#auth").addEventListener("click", async (e) => {
    const b = e.target.closest("button[data-au]"); if (!b) return; const k = b.dataset.au;
    if (k === "in" || k === "up") { AEM = $("#em")?.value ?? AEM; AUN = $("#un")?.value ?? AUN; AM = k; drawAuth(); }
    else if (k === "go") authGo();
    else if (k === "change") { PEND = null; AM = "up"; clearInterval(cdTimer); drawAuth(); }
    else if (k === "resend") {
      const { error } = await sb.auth.resend({ type: "signup", email: PEND });
      if (error) return toast(error.message);
      toast("Verification email sent again."); startCD();
    }
  });
  $("#auth").addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.target.id === "em" || e.target.id === "pw" || e.target.id === "un")) authGo(); });

  $("#gbtn").addEventListener("click", async () => {
    const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: "select_account" } } });
    if (error) toast(error.message);
  });
  $("#signout").addEventListener("click", () => sb.auth.signOut());
  $("#login").addEventListener("click", (e) => {
    const b = e.target.closest("[data-go]"); if (!b) return;
    const t = $(b.dataset.go); if (!t) return;
    t.scrollIntoView({ behavior: "smooth", block: "center" });
    if (b.dataset.go === ".lcard") setTimeout(() => $("#em")?.focus(), 450);
  });

  /* ---------- session ---------- */
  function showLogin() {
    S.user = null; Object.assign(S, { family: null, members: [], docs: [], notes: [], tab: "family", pid: null, res: null });
    $("#app").style.display = "none"; $("#login").style.display = "grid"; AUN = ""; drawAuth();
  }
  async function enter(user) {
    if (S.user && S.user.id === user.id) return;
    S.user = user; $("#login").style.display = "none"; $("#app").style.display = "flex";
    $("#famName").textContent = who(user); window.scrollTo(0, 0);
    await loadAll();
  }
  async function loadAll() {
    try {
      try { S.family = await api("/api/family"); }
      catch (e) { if (e.status === 404) S.family = null; else throw e; }
      if (!S.family) return askFamily();
      [S.members, S.docs, S.notes] = await Promise.all([api("/api/members"), api("/api/documents"), api("/api/notifications")]);
      render();
    } catch (e) { $("#view").innerHTML = `<div class="empty">${esc(e.message)}<br><br><button class="btn sm" data-act="reload">Try again</button></div>`; }
  }
  function askFamily() {
    modal(`<h2>Create your Family Space</h2><p class="muted">Give it a name. You can add members next.</p><label for="fsn">Family Space name</label>
      <input class="f" id="fsn" maxlength="60" value="${esc(who(S.user))}’s Family"><div class="err" id="ferr"></div>
      <div class="acts"><button class="btn" data-act="saveFamily">Create</button></div>`);
  }

  /* ---------- views ---------- */
  function render() {
    const tabs = [["family", "Family"], ["search", "AI Search"], ["expiring", "Expiring Soon"], ["alerts", "Alerts"]];
    $("#nav").innerHTML = tabs.map(([k, l]) => `<button data-tab="${k}" class="${S.tab === k ? "on" : ""}">${l}${k === "alerts" && S.notes.length ? `<span class="badge">${S.notes.length}</span>` : ""}</button>`).join("");
    const v = $("#view");
    v.innerHTML = S.tab === "family" ? (S.pid ? personView() : familyView()) : S.tab === "search" ? searchView() : S.tab === "expiring" ? expiringView() : alertsView();
  }
  const gauge = (d) => { const n = dleft(d.expiry_date), w = Math.max(4, Math.min(100, (n / 365) * 100)); return `<div class="gauge"><span style="width:${w}%;--c:${stageCol(stage(n))}"></span></div>`; };
  function docRow(d, prefix = "") {
    const m = member(d.member_id), p = d.expiry_date ? stage(dleft(d.expiry_date)) : "ok";
    const initials = d.doc_type.split(" ").map((w) => w[0]).join("").slice(0, 2);
    return `<button class="drow" data-doc="${esc(d.id)}"><div class="ico" style="--cc:${catColor(d)}">${esc(initials)}</div><div><b>${esc(prefix && m ? m.name + " · " : "")}${esc(d.name)}</b>
      <div class="muted">${esc(d.doc_type)}${d.expiry_date ? ` · expires ${esc(d.expiry_date)}` : " · no expiry date"}</div>${d.expiry_date ? gauge(d) : ""}</div>
      <span class="pill ${p}">${d.expiry_date ? stageTxt(dleft(d.expiry_date)) : "Safe"}</span></button>`;
  }
  function banner() {
    const nx = expiring()[0], h = new Date().getHours(), g = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening", m = nx && member(nx.member_id);
    return `<div class="banner"><div><h2>${g}. Your documents are safe.</h2><p>${nx && m ? `Next up: ${esc(m.name)}’s ${esc(nx.name)}, ${stageTxt(dleft(nx.expiry_date)).toLowerCase()}.` : "No expiry dates saved yet."}</p></div>
      <div class="row">${nx ? `<button class="btn" data-doc="${esc(nx.id)}">Open document</button>` : ""}<button class="btn" data-tab="search">Ask AI</button></div></div>`;
  }
  function stats() {
    const s = [[S.members.length, "Family members"], [S.docs.length, "Documents stored"], [urgent(), "Need attention"], [S.notes.length, "Reminders"]];
    return `<div class="stats">${s.map((x, i) => `<div class="stat"><b${i === 2 && x[0] ? ' style="color:var(--danger)"' : ""}>${x[0]}</b><span>${x[1]}</span></div>`).join("")}</div>`;
  }
  function familyView() {
    const c = familyCards(), st = S.fv === "stars";
    const seg = `<div class="row" style="justify-content:space-between;margin:0 0 1rem"><div class="seg"><button data-fv="cards" class="${st ? "" : "on"}">Cards</button><button data-fv="stars" class="${st ? "on" : ""}">Constellation</button></div><button class="btn sm ghost" data-act="addMember">+ Add member</button></div>`;
    if (!st) return c.replace('<div class="grid">', seg + '<div class="grid">');
    const M = S.members.map((m) => {
      const ds = S.docs.filter((d) => String(d.member_id) === String(m.id)), ex = ds.filter((d) => d.expiry_date).sort((x, y) => dleft(x.expiry_date) - dleft(y.expiry_date))[0];
      return { id: m.id, n: m.name, r: m.relation, c: ds.length, s: ex ? stage(dleft(ex.expiry_date)) : "ok" };
    });
    return c.replace('<div class="grid">', seg + `<div class="const" id="const" data-m="${esc(JSON.stringify(M))}"></div>` + LEG + '<div class="grid" style="display:none">');
  }
  const LEG = '<div class="legend"><span><i style="background:var(--st-ok)"></i>All good</span><span><i style="background:var(--st-d90)"></i>Expires within 90 days</span><span><i style="background:var(--st-d30)"></i>Within 30 days</span><span><i style="background:var(--st-bad)"></i>Needs attention</span></div>';
  function familyCards() {
    return banner() + stats() + `<div class="title"><div><h3 style="font-size:1.4rem">${esc(S.family?.name || "Family members")}</h3><p>Choose a person to manage their documents.</p></div></div><div class="grid">` +
      S.members.map((m) => {
        const ds = S.docs.filter((d) => String(d.member_id) === String(m.id)), ex = ds.filter((d) => d.expiry_date).sort((a, b) => dleft(a.expiry_date) - dleft(b.expiry_date))[0];
        const pill = ex ? `<span class="pill ${stage(dleft(ex.expiry_date))}">${esc(ex.name)}: ${stageTxt(dleft(ex.expiry_date))}</span>` : `<span class="pill ok">No expiry dates</span>`;
        return `<button class="card click" data-person="${esc(m.id)}"><div class="av" style="background:${mcolor(m)}">${esc(m.name[0].toUpperCase())}</div><h3>${esc(m.name)}</h3><div class="muted">${esc(m.relation)} · ${ds.length} documents</div><div style="margin-top:.7rem">${pill}</div></button>`;
      }).join("") + `<button class="add" data-act="addMember">+ Add member</button></div>`;
  }
  function catBar(ds) {
    const n = {}; ds.forEach((d) => { const k = catOf(d); n[k] = (n[k] || 0) + 1; });
    if (S.cat !== "all" && !n[S.cat]) S.cat = "all";
    const b = (k, l, c, t) => `<button class="catbtn ${S.cat === k ? "on" : ""}" style="--cc:${c}" data-cat="${k}"><i></i>${l} <small>${t}</small></button>`;
    return `<div class="cats">${b("all", "All", "var(--ink)", ds.length)}${CATS.filter(([k]) => n[k]).map(([k, l, c]) => b(k, l, c, n[k])).join("")}</div>`;
  }
  function groups(ds) {
    const q = S.dq.trim().toLowerCase();
    const l = ds.filter((d) => (S.cat === "all" || catOf(d) === S.cat) && (!q || `${d.name} ${d.doc_type} ${d.notes || ""}`.toLowerCase().includes(q)));
    if (!l.length) return `<div class="empty">No documents match. Try another category or search.</div>`;
    return CATS.map(([k, name, c]) => {
      const g = l.filter((d) => catOf(d) === k);
      return g.length ? `<section class="grp" style="--cc:${c}"><h3 class="gh">${name} <small>${g.length}</small></h3><div class="dlist">${g.map((d) => docRow(d)).join("")}</div></section>` : "";
    }).join("");
  }
  function personView() {
    const m = member(S.pid); if (!m) { S.pid = null; return familyView(); }
    const ds = S.docs.filter((d) => String(d.member_id) === String(m.id));
    return `<div class="title"><div><button class="btn ghost sm" data-act="back">Back to family</button><h2 style="margin-top:.8rem">${esc(m.name)}’s documents</h2><p>${esc(m.relation)}</p></div>
      <div class="row"><button class="btn" data-act="addDoc">+ Add document</button><button class="btn ghost" data-act="delMember">Delete member</button></div></div>` +
      (ds.length ? catBar(ds) + `<div class="sbox" style="margin-bottom:1.2rem"><input id="dq" placeholder="Search in ${esc(m.name)}’s documents" value="${esc(S.dq)}" autocomplete="off"></div><div id="dgroups">${groups(ds)}</div>` : `<div class="empty">No documents yet. Add the first one for ${esc(m.name)}.</div>`);
  }
  function expiringView() {
    const l = expiring();
    return `<div class="title"><div><h2>Expiring soon</h2><p>Sorted by what needs you first.</p></div></div>` + (l.length ? `<div class="dlist">${l.map((d) => docRow(d, 1)).join("")}</div>` : `<div class="empty">Nothing expires yet. Add a passport or insurance document to see reminders.</div>`);
  }
  function alertsView() {
    return `<div class="title"><div><h2>AI reminders</h2><p>Sent automatically by the daily check.</p></div><button class="btn" data-act="reloadNotes">Refresh</button></div>` +
      (S.notes.length ? S.notes.map((n) => `<div class="note" style="--c:${stageCol(n.stage)}"><div style="flex:1"><b>${esc(n.message)}</b><div class="muted">${esc(new Date(n.created_at).toLocaleDateString())}</div></div>${n.document_id ? `<button class="btn ghost sm" data-doc="${esc(n.document_id)}">Open</button>` : ""}</div>`).join("") : `<div class="empty">All clear. You will see reminders here before documents expire.</div>`);
  }
  function searchView() {
    let h = `<div class="title"><div><h2>Ask for any document</h2><p>Try “Find Papa’s PAN card”.</p></div></div>
      <div class="sbox"><input id="q" placeholder="Find Papa’s PAN card" value="${esc(S.q)}" autocomplete="off"><button class="btn ghost" data-act="mic">Speak</button><button class="btn" data-act="go">Search</button></div>
      <div class="chips">${["Find Papa’s PAN card", "Show Mummy’s insurance", "Download Sara’s passport"].map((x) => `<button class="chip" data-ex="${esc(x)}">${x}</button>`).join("")}</div>`;
    const r = S.res; if (!r) return h;
    h += `<div class="chips"><span class="chip ai">AI understood</span><span class="chip">Person: ${esc(r.person?.name || "anyone")}</span><span class="chip">Document: ${esc(r.doc_type || "any")}</span><span class="chip">Action: ${esc(r.action || "view")}</span></div>`;
    if (!r.results.length) return h + `<div class="empty">Document not found. Check the person or type, or add it.</div>`;
    return h + (r.results.length > 1 ? `<p class="muted">Multiple matches. Choose one.</p>` : "") + `<div class="dlist">${r.results.map((d) => docRow(d, 1)).join("")}</div>`;
  }
  async function runSearch() {
    const q = ($("#q")?.value ?? S.q).trim(); S.q = q;
    if (!q) return toast("Type what you are looking for.");
    try { S.res = await api("/api/search", { method: "POST", json: { query: q } }); } catch (e) { return toast(e.message); }
    render();
    if (S.res.results.length === 1 && S.res.action && S.res.action !== "view") openDoc(S.res.results[0].id);
  }

  /* ---------- document modal ---------- */
  function openDoc(id) {
    const d = S.docs.find((x) => String(x.id) === String(id)) || S.res?.results.find((x) => String(x.id) === String(id)); if (!d) return;
    const m = member(d.member_id); S.cur = d.id;
    modal(`<h2>${esc(d.name)}</h2><p class="muted">${esc(m?.name || "")} · ${esc(d.doc_type)}</p>
      <div class="prev"><h3>${esc(d.doc_type)}</h3><div>${esc(m?.name || "")}</div><div class="num">STORED PRIVATELY</div></div>
      ${d.expiry_date ? `<span class="pill ${stage(dleft(d.expiry_date))}">${stageTxt(dleft(d.expiry_date))} · ${esc(d.expiry_date)}</span>` : `<span class="pill ok">No expiry date</span>`}
      ${d.notes ? `<p class="muted">Notes: ${esc(d.notes)}</p>` : ""}
      <div class="acts"><button class="btn sm" data-act="view">View</button><button class="btn sm" data-act="dl">Download</button><button class="btn sm ghost" data-act="share">Share</button><button class="btn sm ghost" data-act="edit">Edit details</button><button class="btn sm danger" data-act="del">Delete</button><button class="btn sm ghost" data-act="close">Close</button></div><div id="extra"></div>`);
  }
  const fileUrl = async (id, dl) => (await api(`/api/documents/${id}/url${dl ? "?download=true" : ""}`)).url;

  /* ---------- add / edit document form ---------- */
  function docForm(d) {
    F = d ? { edit: d.id, cat: catOf(d), catAuto: false, type: TYPES.includes(d.doc_type) ? d.doc_type : "Other", customVal: TYPES.includes(d.doc_type) ? "" : d.doc_type, name: d.name, issue: d.issue_date || "", exp: d.expiry_date || "", notes: d.notes || "", file: null, method: "" }
            : { cat: "other", catAuto: true, type: "", customVal: "", name: "", issue: "", exp: "", notes: "", file: null, method: "" };
    drawForm();
  }
  function readForm() {
    if (!$("#ft")) return;
    F.type = $("#ft").value; if ($("#fcat")) F.cat = $("#fcat").value; F.name = $("#fn").value; F.issue = $("#fi").value; F.exp = $("#fe").value; F.notes = $("#fo").value;
    if ($("#fc")) F.customVal = $("#fc").value;
  }
  function drawForm() {
    const m = member(S.pid) || member((S.docs.find((x) => String(x.id) === String(F.edit)) || {}).member_id);
    const hint = MAY[F.type] && !F.exp ? `<div class="hint"><b>AI tip:</b> ${esc(F.type)} usually expires (about ${MAY[F.type]} ${MAY[F.type] > 1 ? "years" : "year"}). Add an expiry date to get reminders. <button class="btn sm" data-act="suggest" style="margin-left:.4rem">Suggest date</button></div>` : "";
    modal(`<h2>${F.edit ? "Edit details" : `Add document for ${esc(m?.name || "")}`}</h2>
      ${F.edit ? "" : `<label>How would you like to add it?</label><div class="opts">${[["photo", "Take a photo"], ["pdf", "Upload PDF"], ["img", "Upload image"]].map(([k, l]) => `<button class="opt ${F.method === k ? "on" : ""}" data-method="${k}">${l}</button>`).join("")}</div>
        <input type="file" id="file" hidden><p class="muted">${F.file ? `Ready: ${esc(F.file.name)}` : "Choose a method to pick your file."}</p><div class="err" id="err"></div>`}
      <label for="ft">Document type</label><select class="f" id="ft"><option value="">Select type</option>${TYPES.map((t) => `<option ${F.type === t ? "selected" : ""}>${t}</option>`).join("")}</select>
      ${F.type === "Other" ? `<input class="f" id="fc" placeholder="Enter custom type" style="margin-top:.5rem" value="${esc(F.customVal)}">` : ""}
      <label for="fcat">Category</label><select class="f" id="fcat">${CATS.map(([k, l]) => `<option value="${k}" ${F.cat === k ? "selected" : ""}>${l}</option>`).join("")}</select>
      <label for="fn">Document name (optional)</label><input class="f" id="fn" value="${esc(F.name)}">
      <label for="fi">Issue date (optional)</label><input class="f" type="date" id="fi" value="${esc(F.issue)}">
      <label for="fe">Expiry date (optional)</label><input class="f" type="date" id="fe" value="${esc(F.exp)}">${hint}
      <label for="fo">Notes (optional)</label><textarea class="f" id="fo" rows="2">${esc(F.notes)}</textarea>
      <div class="acts"><button class="btn" data-act="saveDoc">Save document</button><button class="btn ghost" data-act="close">Cancel</button></div>`);
  }
  async function saveDoc() {
    readForm();
    const ty = F.type === "Other" ? F.customVal.trim() : F.type, ferr = (t) => { const e = $("#err"); e ? (e.textContent = t) : toast(t); };
    if (!F.edit && !F.file) return ferr("Add a file first: photo, PDF or image.");
    if (!ty) return toast(F.type === "Other" ? "Enter your custom type." : "Select a document type.");
    const btn = $('[data-act="saveDoc"]'); btn.disabled = true;
    try {
      if (F.edit) {
        const d = await api(`/api/documents/${F.edit}`, { method: "PATCH", json: { doc_type: ty, category: F.cat, name: F.name || ty, issue_date: F.issue || null, expiry_date: F.exp || null, notes: F.notes || "" } });
        S.docs = S.docs.map((x) => (String(x.id) === String(d.id) ? d : x)); toast("Details updated.");
      } else {
        const fd = new FormData();
        fd.append("file", F.file); fd.append("member_id", S.pid); fd.append("doc_type", ty); fd.append("category", F.cat); fd.append("name", F.name || ty); fd.append("notes", F.notes || "");
        if (F.issue) fd.append("issue_date", F.issue); if (F.exp) fd.append("expiry_date", F.exp);
        S.docs.unshift(await api("/api/documents", { method: "POST", form: fd })); toast("Saved to private storage.");
      }
      closeM(); render();
    } catch (e) { btn.disabled = false; ferr(e.message); }
  }

  /* ---------- events ---------- */
  document.addEventListener("change", (e) => {
    if (e.target.id === "ft") { readForm(); if (F.catAuto) F.cat = CATOF[F.type] || "other"; drawForm(); }
    else if (e.target.id === "fcat") { readForm(); F.catAuto = false; }
    else if (e.target.id === "fe" || e.target.id === "fi") readForm();
    else if (e.target.id === "file") {
      const f = e.target.files[0]; if (!f) return;
      if (!OK_TYPES.includes(f.type)) return ($("#err").textContent = "Use a PDF, PNG or JPG file.");
      if (f.size > MAX_MB * 1048576) return ($("#err").textContent = `File is larger than ${MAX_MB} MB. Try a smaller one.`);
      readForm(); F.file = f; drawForm();
    }
  });
  document.addEventListener("input", (e) => {
    if (e.target.id !== "dq") return; S.dq = e.target.value; const m = member(S.pid);
    if (m) $("#dgroups").innerHTML = groups(S.docs.filter((d) => String(d.member_id) === String(m.id)));
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.id === "q") runSearch(); if (e.key === "Escape") closeM(); });
  $("#modal").addEventListener("click", (e) => { if (e.target.id === "modal") closeM(); });

  document.addEventListener("click", async (e) => {
    const t = e.target.closest("button"); if (!t) return; const D = t.dataset;
    if (D.fv) { S.fv = D.fv; render(); return; }
    if (D.tab) { S.tab = D.tab; S.pid = null; render(); window.scrollTo(0, 0); return; }
    if (D.person) { S.pid = D.person; S.cat = "all"; S.dq = ""; render(); return; }
    if (D.cat) { S.cat = D.cat; render(); return; }
    if (D.doc) { openDoc(D.doc); return; }
    if (D.ex) { S.q = D.ex; render(); runSearch(); return; }
    if (D.method) {
      readForm(); F.method = D.method; drawForm(); const fi = $("#file");
      fi.accept = D.method === "pdf" ? ".pdf,application/pdf" : "image/png,image/jpeg";
      D.method === "photo" ? fi.setAttribute("capture", "environment") : fi.removeAttribute("capture"); fi.click(); return;
    }
    const a = D.act; if (!a) return;
    try {
      if (a === "close") closeM();
      else if (a === "reload") loadAll();
      else if (a === "back") { S.pid = null; render(); }
      else if (a === "reloadNotes") { S.notes = await api("/api/notifications"); render(); toast("Reminders refreshed."); }
      else if (a === "saveFamily") {
        const name = $("#fsn").value.trim(); if (!name) return ($("#ferr").textContent = "Enter a name.");
        S.family = await api("/api/family", { method: "POST", json: { name } }); closeM(); await loadAll();
      }
      else if (a === "addMember") modal(`<h2>Add family member</h2><label for="mn">Name</label><input class="f" id="mn" maxlength="40" placeholder="e.g. Papa"><label for="mr">Relation</label><input class="f" id="mr" maxlength="40" placeholder="e.g. Father"><div class="acts"><button class="btn" data-act="saveMember">Save member</button><button class="btn ghost" data-act="close">Cancel</button></div>`);
      else if (a === "saveMember") {
        const name = $("#mn").value.trim(), relation = $("#mr").value.trim(); if (!name || !relation) return toast("Enter a name and a relation.");
        S.members.push(await api("/api/members", { method: "POST", json: { name, relation } })); closeM(); render(); toast(`${name} added to your family.`);
      }
      else if (a === "delMember") { const m = member(S.pid); modal(`<h2>Delete ${esc(m.name)}?</h2><p class="muted">This also deletes all their documents and files. It cannot be undone.</p><div class="acts"><button class="btn danger" data-act="delMemberYes">Delete member</button><button class="btn ghost" data-act="close">Keep</button></div>`); }
      else if (a === "delMemberYes") {
        await api(`/api/members/${S.pid}`, { method: "DELETE" });
        S.docs = S.docs.filter((d) => String(d.member_id) !== String(S.pid)); S.members = S.members.filter((m) => String(m.id) !== String(S.pid)); S.pid = null; closeM(); render(); toast("Member and documents deleted.");
      }
      else if (a === "addDoc") docForm(null);
      else if (a === "edit") docForm(S.docs.find((x) => String(x.id) === String(S.cur)));
      else if (a === "suggest") {
        readForm(); const b = F.issue ? new Date(F.issue) : today(); b.setFullYear(b.getFullYear() + MAY[F.type]);
        F.exp = b.toISOString().slice(0, 10); drawForm(); toast("Suggested date added. Edit it if needed.");
      }
      else if (a === "saveDoc") await saveDoc();
      else if (a === "view") { const w = window.open("about:blank", "_blank"); try { const u = await fileUrl(S.cur); w.opener = null; w.location.href = u; } catch (err) { w?.close(); throw err; } }
      else if (a === "dl") { const l = document.createElement("a"); l.href = await fileUrl(S.cur, true); l.rel = "noopener"; document.body.appendChild(l); l.click(); l.remove(); }
      else if (a === "share") {
        const d = S.docs.find((x) => String(x.id) === String(S.cur)), blob = await (await fetch(await fileUrl(S.cur))).blob();
        const file = new File([blob], d.name + (EXT[blob.type] || ""), { type: blob.type });
        if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: d.name });
        else toast("Sharing is not supported on this browser. Use Download instead.");
      }
      else if (a === "del") $("#extra").innerHTML = `<div class="hint">Delete this document and its file permanently? <button class="btn sm danger" data-act="delYes">Delete</button></div>`;
      else if (a === "delYes") { await api(`/api/documents/${S.cur}`, { method: "DELETE" }); S.docs = S.docs.filter((x) => String(x.id) !== String(S.cur)); closeM(); render(); toast("Document deleted from storage and database."); }
      else if (a === "go") runSearch();
      else if (a === "mic") {
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return toast("Voice input is not supported in this browser. Type instead.");
        const r = new SR(); r.lang = "en-IN"; r.onresult = (ev) => { S.q = ev.results[0][0].transcript; render(); runSearch(); }; r.start(); toast("Listening…");
      }
    } catch (err) { if (err.name !== "AbortError") toast(err.message || "Something went wrong."); }
  });

  /* ---------- start ---------- */
  drawAuth();
  sb.auth.onAuthStateChange((_ev, session) => { if (session) enter(session.user); else showLogin(); });
  sb.auth.getSession().then(({ data }) => { if (!data.session) showLogin(); });
})();
