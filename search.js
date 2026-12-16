// Search any NBA, NFL or MLB player, past or present, and open their profile.
// kbSearch(inputElement) adds a results dropdown under the input. Needs player.js.
(() => {
  const LEAGUES = { 46: "nba", 28: "nfl", 10: "mlb" };
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const CSS = `
  .kbs { position: relative; }
  .kbs-list { position: absolute; top: calc(100% + 6px); left: 0; width: max(100%, 340px); z-index: 60; background: #121418; border: 1px solid #2a2d33;
    border-radius: 14px; padding: 6px; box-shadow: 0 20px 50px rgba(0,0,0,.55); max-height: 70vh; overflow-y: auto; }
  .kbs-list[hidden] { display: none; }
  .kbs-item { display: flex; align-items: center; gap: 12px; width: 100%; padding: 8px 10px; border-radius: 10px; cursor: pointer; color: #fff; text-align: left;
    background: none; border: 0; font: inherit; }
  .kbs-item[aria-selected="true"], .kbs-item:hover { background: #1d2026; }
  .kbs-item .av { width: 40px; height: 40px; flex: none; border-radius: 50%; background: #1d2026 center 20% / cover no-repeat; display: grid; place-items: center;
    font: 700 14px Oswald, sans-serif; color: #8a8f98; }
  .kbs-item .nm { font: 600 14px Inter, sans-serif; }
  .kbs-item .sub { font: 400 12px Inter, sans-serif; color: #8a8f98; margin-top: 2px; }
  .kbs-item .lg { margin-left: auto; font: 700 10px Inter, sans-serif; letter-spacing: .1em; color: #c9ccd2; border: 1px solid #2d3138; border-radius: 99px; padding: 3px 8px; }
  .kbs-note { padding: 12px; font: 13px Inter, sans-serif; color: #8a8f98; }`;

  window.kbSearch = function (input, opts = {}) {
    if (!document.getElementById("kbs-css")) {
      const st = document.createElement("style");
      st.id = "kbs-css"; st.textContent = CSS;
      document.head.appendChild(st);
    }
    const wrap = document.createElement("div");
    wrap.className = "kbs";
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);
    const list = document.createElement("div");
    list.className = "kbs-list"; list.hidden = true; list.setAttribute("role", "listbox"); list.id = `kbs-${Math.random().toString(36).slice(2)}`;
    wrap.appendChild(list);
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-controls", list.id);
    input.setAttribute("aria-expanded", "false");
    input.autocomplete = "off";

    let results = [], sel = -1, timer, seq = 0;
    const show = (on) => { list.hidden = !on; input.setAttribute("aria-expanded", String(on)); };

    function draw() {
      list.innerHTML = results.length
        ? results.map((r, i) => `<button class="kbs-item" role="option" aria-selected="${i === sel}" data-i="${i}">
            <span class="av" ${r.img ? `style="background-image:url('${esc(r.img)}')"` : ""}>${r.img ? "" : esc(r.name.split(" ").map((w) => w[0]).slice(0, 2).join(""))}</span>
            <span><div class="nm">${esc(r.name)}</div><div class="sub">${esc(r.team || "Former player")}</div></span>
            <span class="lg">${esc(r.sport.toUpperCase())}</span></button>`).join("")
        : `<div class="kbs-note">No NBA, NFL or MLB players match.</div>`;
      show(true);
    }

    async function run(q) {
      const mine = ++seq;
      try {
        const r = await fetch(`https://site.web.api.espn.com/apis/search/v2?query=${encodeURIComponent(q)}&limit=25&type=player`);
        const d = await r.json();
        if (mine !== seq) return;
        const items = (d.results || []).find((x) => x.type === "player")?.contents || [];
        results = items.map((c) => {
          const m = (c.uid || "").match(/l:(\d+)~a:(\d+)/);
          const sport = m && LEAGUES[m[1]];
          return sport && { sport, id: m[2], name: c.displayName, team: c.subtitle, img: /^https:/.test(c.image?.default || "") ? c.image.default : "" };
        }).filter(Boolean).slice(0, 8);
        sel = results.length ? 0 : -1;
        draw();
      } catch {
        if (mine === seq) { list.innerHTML = `<div class="kbs-note">Search isn't answering. Try again in a moment.</div>`; show(true); }
      }
    }

    function pick(i) {
      const r = results[i];
      if (!r) return;
      show(false);
      input.blur();
      if (opts.onPick) { input.value = ""; return opts.onPick(r); }
      kbOpenPlayer({ sport: r.sport, id: r.id, preview: { name: r.name, headshot: r.img } });
    }

    input.addEventListener("input", () => {
      clearTimeout(timer);
      const q = input.value.trim();
      if (q.length < 2) { seq++; show(false); return; }
      timer = setTimeout(() => run(q), 220);
    });
    input.addEventListener("keydown", (e) => {
      if (list.hidden || !results.length) return;
      if (e.key === "ArrowDown") { e.preventDefault(); sel = (sel + 1) % results.length; draw(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); sel = (sel + results.length - 1) % results.length; draw(); }
      else if (e.key === "Enter") { e.preventDefault(); pick(sel); }
      else if (e.key === "Escape") show(false);
    });
    input.addEventListener("focus", () => { if (results.length && input.value.trim().length >= 2) show(true); });
    list.addEventListener("mousedown", (e) => e.preventDefault()); // keep focus so the click lands
    list.addEventListener("click", (e) => { const b = e.target.closest("[data-i]"); if (b) pick(+b.dataset.i); });
    document.addEventListener("click", (e) => { if (!wrap.contains(e.target)) show(false); });
  };
})();
