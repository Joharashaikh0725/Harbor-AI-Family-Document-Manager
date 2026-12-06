/* Harbor theme switcher. Themes are CSS variable sets in styles.css ([data-theme="..."]).
   Picking a colour plays a torn-paper transition in that colour, then applies it to the login page and the dashboard.
   Choices (theme and custom accent) are saved in this browser only. */
(() => {
  "use strict";
  const KEY = "harbor-theme", AKEY = "harbor-accent", DEFAULT = "night";
  const THEMES = [
    { id: "night", name: "Celestial Night", note: "Deep blue and gold", dark: 1, bg: "#0A1026", accent: "#D4B06A", sw: ["#0A1026", "#142B52", "#D4B06A", "#F0D79A"] },
    { id: "violet", name: "Midnight Violet", note: "Indigo with a lilac glow", dark: 1, bg: "#120B24", accent: "#A78BFA", sw: ["#120B24", "#2B1E52", "#A78BFA", "#C9B6FF"] },
    { id: "emerald", name: "Emerald Night", note: "Forest green and mint", dark: 1, bg: "#07160F", accent: "#34D399", sw: ["#07160F", "#14392A", "#34D399", "#A7F0C8"] },
    { id: "ember", name: "Ember Dusk", note: "Warm charcoal and amber", dark: 1, bg: "#17100C", accent: "#F59E4B", sw: ["#17100C", "#3A271B", "#F59E4B", "#FFC58A"] },
    { id: "noir", name: "Rose Noir", note: "Wine black and pink", dark: 1, bg: "#150A12", accent: "#F472B6", sw: ["#150A12", "#3A1F32", "#F472B6", "#FFB3CF"] },
    { id: "abyss", name: "Ocean Abyss", note: "Deep sea and aqua", dark: 1, bg: "#06151C", accent: "#22C7E0", sw: ["#06151C", "#123A4D", "#22C7E0", "#9BE7F5"] },
    { id: "mocha", name: "Mocha Rose", note: "College Resource Hub look", bg: "#EBD8D0", accent: "#B98A7E", sw: ["#EBD8D0", "#3A2418", "#B98A7E", "#FBF5F2"] },
    { id: "blossom", name: "Soft Blossom", note: "Gentle pink and plum", bg: "#F8EAF2", accent: "#B34F82", sw: ["#F8EAF2", "#5B3A5E", "#B34F82", "#E8A5C3"] },
    { id: "auto", name: "Match my device", note: "Light by day, dark at night", sw: ["#EBD8D0", "#B98A7E", "#142B52", "#D4B06A"] },
  ];
  const dark = matchMedia("(prefers-color-scheme: dark)");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const root = document.documentElement;
  const find = (id) => THEMES.find((t) => t.id === id);
  let choice = DEFAULT, accent = null;
  try { choice = localStorage.getItem(KEY) || DEFAULT; accent = localStorage.getItem(AKEY) || null; } catch { /* storage may be blocked */ }
  if (!find(choice)) choice = DEFAULT;
  const resolve = (c) => (c === "auto" ? (dark.matches ? "night" : "mocha") : c);
  const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const lum = (hex) => { const [r, g, b] = rgb(hex); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };

  function setAccent(hex) {
    const st = root.style;
    if (!hex) { ["--accent", "--accent-deep", "--bar-mid", "--accent-rgb", "--on-deep"].forEach((p) => st.removeProperty(p)); return; }
    st.setProperty("--accent-deep", hex); st.setProperty("--bar-mid", hex);
    st.setProperty("--accent", `color-mix(in srgb, ${hex} 55%, white)`);
    st.setProperty("--accent-rgb", rgb(hex).join(","));
    st.setProperty("--on-deep", lum(hex) > 0.6 ? "#1a1a1a" : "#ffffff");
  }
  const saveAccent = (hex) => { accent = hex; try { hex ? localStorage.setItem(AKEY, hex) : localStorage.removeItem(AKEY); } catch { /* ignore */ } };

  function apply(id) {
    if (!find(id)) id = DEFAULT;
    choice = id; root.dataset.theme = resolve(id);
    try { localStorage.setItem(KEY, id); } catch { /* ignore */ }
    document.querySelectorAll("[data-theme-pick]").forEach((b) => b.classList.toggle("on", b.dataset.themePick === id));
  }
  dark.addEventListener && dark.addEventListener("change", () => { if (choice === "auto") apply("auto"); });

  /* torn-paper transition: a sheet in the chosen colour tears up across the screen, the theme changes underneath, then it tears away */
  function rag(top) {
    const p = [top ? "0% 100%" : "0% 0%"]; let x = 0;
    while (x < 100) { p.push(`${x.toFixed(1)}% ${(top ? 10 + Math.random() * 60 : 30 + Math.random() * 65).toFixed(0)}%`); x += 1.5 + Math.random() * 3.5; }
    p.push(top ? "100% 100%" : "100% 0%");
    return `polygon(${p.join(",")})`;
  }
  function tear(sheet, ink, label, mid) {
    if (reduce.matches || !document.body.animate) { mid(); return; }
    const el = document.createElement("div");
    el.className = "tear"; el.setAttribute("aria-hidden", "true");
    el.style.cssText = `--sheet:${sheet};--ink:${ink};--tt:${rag(true)};--tb:${rag(false)}`;
    el.innerHTML = `<b>${label}</b>`;
    document.body.appendChild(el);
    const a = el.animate([
      { transform: "translateY(112%) rotate(-1.2deg)" },
      { transform: "translateY(0) rotate(0deg)", offset: 0.4, easing: "cubic-bezier(.5,0,.25,1)" },
      { transform: "translateY(0) rotate(0deg)", offset: 0.55 },
      { transform: "translateY(-112%) rotate(1deg)" },
    ], { duration: 1500, easing: "cubic-bezier(.6,0,.35,1)", fill: "forwards" });
    setTimeout(mid, 680);
    a.onfinish = () => el.remove();
  }

  function currentAccent() {
    if (accent) return accent;
    const v = getComputedStyle(root).getPropertyValue("--accent-deep").trim();
    return /^#[0-9a-f]{6}$/i.test(v) ? v : "#D4B06A";
  }
  const card = (t) => `<button class="theme ${t.id === choice ? "on" : ""}" data-theme-pick="${t.id}"><span class="sw">${t.sw.map((c) => `<i style="background:${c}"></i>`).join("")}</span><b>${t.name}</b><small>${t.note}</small></button>`;
  function openPicker() {
    document.getElementById("sheet").innerHTML = `<h2>Choose your colors</h2><p class="muted">Your pick applies to the login page and every dashboard screen, and is remembered on this device.</p>
      <h4 class="tgroup">Dark themes</h4><div class="themes">${THEMES.filter((t) => t.dark).map(card).join("")}</div>
      <h4 class="tgroup">Light themes</h4><div class="themes">${THEMES.filter((t) => !t.dark && t.id !== "auto").map(card).join("")}${card(find("auto"))}</div>
      <div class="custom"><div><b>Custom accent color</b><small>Buttons, bars and highlights</small></div>
        <input type="color" id="accentPick" value="${currentAccent()}" aria-label="Pick an accent color"><button class="btn ghost sm" data-accent-reset>Reset</button></div>
      <div class="acts"><button class="btn sm" data-act="close">Done</button></div>`;
    document.getElementById("modal").classList.add("on");
  }
  const syncPicker = () => { const c = document.getElementById("accentPick"); if (c) c.value = currentAccent(); };

  function choose(id) {
    const t = find(id); if (!t || (id === choice && !accent)) return;
    const m = id === "auto" ? find(resolve("auto")) : t;
    tear(m.bg, m.accent, t.name, () => { saveAccent(null); setAccent(null); apply(id); syncPicker(); });
  }

  document.addEventListener("click", (e) => {
    const pick = e.target.closest("[data-theme-pick]");
    if (pick) { choose(pick.dataset.themePick); return; }
    if (e.target.closest("[data-accent-reset]")) { saveAccent(null); setAccent(null); syncPicker(); return; }
    if (e.target.closest("[data-themebtn]")) openPicker();
  });
  document.addEventListener("input", (e) => { if (e.target.id === "accentPick") { saveAccent(e.target.value); setAccent(e.target.value); } });
  document.addEventListener("change", (e) => { if (e.target.id === "accentPick") tear(e.target.value, lum(e.target.value) > 0.6 ? "#1a1a1a" : "#ffffff", "Custom accent", () => {}); });

  apply(choice);
  if (accent) setAccent(accent);
})();
