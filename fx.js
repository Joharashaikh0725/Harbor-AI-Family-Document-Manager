/* Harbor effects: card tilt, count-up numbers, family constellation.
   Pure visuals. It reads the page but never changes app data. */
(() => {
  "use strict";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* 2. spotlight that follows the pointer, and a gentle 3D tilt on member cards */
  document.addEventListener("pointermove", (e) => {
    const c = e.target.closest && e.target.closest(".card.click,.stat,.drow"); if (!c) return;
    const r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    c.style.setProperty("--mx", x + "px"); c.style.setProperty("--my", y + "px");
    if (!reduce && c.classList.contains("click")) c.style.transform = `perspective(700px) rotateX(${(y / r.height - 0.5) * -7}deg) rotateY(${(x / r.width - 0.5) * 9}deg) translateY(-4px)`;
  }, { passive: true });
  document.addEventListener("pointerout", (e) => {
    const c = e.target.closest && e.target.closest(".card.click");
    if (c && !c.contains(e.relatedTarget)) c.style.transform = "";
  });

  /* 3. numbers count up when the dashboard appears */
  function countUp(b) {
    b.dataset.n = "1";
    const to = parseInt(b.textContent, 10); if (!to || reduce) return;
    const t0 = performance.now();
    (function step(t) {
      const p = Math.min(1, (t - t0) / 800); b.textContent = Math.round(to * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(step);
    })(t0);
  }

  /* 4. family constellation: each member is a star joined to the family core.
        The star's colour shows urgency, its size shows how many documents they have. */
  function build(el) {
    el.dataset.built = "1";
    let M = []; try { M = JSON.parse(el.dataset.m || "[]"); } catch { /* ignore */ }
    const n = M.length;
    if (!n) { el.innerHTML = '<div class="empty" style="margin:2rem">Add a family member to light the first star.</div>'; return; }
    const pos = M.map((_, i) => {
      if (n === 1) return { x: 50, y: 22 };
      const a = (i / n) * Math.PI * 2 - Math.PI / 2 + 0.15 * Math.sin(i * 2.3);
      return { x: 50 + Math.cos(a) * 37, y: 50 + Math.sin(a) * 33 };
    });
    const spokes = pos.map((p) => `<line x1="50" y1="50" x2="${p.x}" y2="${p.y}"/>`).join("");
    const ring = n > 2 ? pos.map((p, i) => { const q = pos[(i + 1) % n]; return `<line class="ring" x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}"/>`; }).join("") : "";
    el.innerHTML = `<svg class="clines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${spokes}${ring}</svg><div class="core"><span>✦</span><b>FAMILY</b></div>` +
      M.map((m, i) => `<button class="snode s-${esc(m.s)}" data-person="${esc(m.id)}" style="left:${pos[i].x}%;top:${pos[i].y}%;--sz:${Math.min(76, 52 + m.c * 5)}px;--d:${(-i * 0.9).toFixed(1)}s" aria-label="${esc(m.n)}, ${m.c} documents"><i>✦</i><b>${esc(m.n)}</b><small>${esc(m.r)} · ${m.c} docs</small></button>`).join("");
  }

  let queued = false;
  new MutationObserver(() => {
    if (queued) return; queued = true;
    requestAnimationFrame(() => {
      queued = false;
      document.querySelectorAll(".stat b:not([data-n])").forEach(countUp);
      document.querySelectorAll("#const:not([data-built])").forEach(build);
    });
  }).observe(document.body, { childList: true, subtree: true });
})();

/* cursor glow: the background light follows the pointer */
(() => { const r = document.documentElement; let q = false, x = 0, y = 0;
  addEventListener("pointermove", (e) => { x = e.clientX; y = e.clientY; if (q) return; q = true; requestAnimationFrame(() => { r.style.setProperty("--gx", x + "px"); r.style.setProperty("--gy", y + "px"); q = false; }); }, { passive: true });
})();
