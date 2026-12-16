// Full player profile in a scrollable overlay, styled like the main page.
// kbOpenPlayer({ sport: "nba" | "nfl" | "mlb", id: ESPN athlete id, videos?: [{ id, title }] from a daily page })
(() => {
  const PATH = { nba: "basketball/nba", nfl: "football/nfl", mlb: "baseball/mlb" };
  const WIKI_WORD = { nba: "basketball", nfl: "American football", mlb: "baseball" };
  const REF = {
    nba: "https://www.basketball-reference.com/search/search.fcgi?search=",
    nfl: "https://www.pro-football-reference.com/search/search.fcgi?search=",
    mlb: "https://www.baseball-reference.com/search/search.fcgi?search=",
  };
  const SKIP_SECTIONS = /^(references|external links|see also|notes|further reading|career statistics|statistics|awards and honors|honors|bibliography|filmography|discography)/i;
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const https = (u) => (/^https:\/\//i.test(u || "") ? u : "");
  const plain = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const get = (u) => fetch(u).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))));

  const CSS = `
  .kbp { position: fixed; inset: 0; top: var(--kbp-top, 0px); z-index: 2147483000; isolation: isolate; background: #08090b; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; color: #fff;
    font-family: Inter, system-ui, sans-serif; opacity: 0; transform: translateY(24px); transition: opacity .3s, transform .4s cubic-bezier(.2,.8,.2,1); }
  .kbp.open { opacity: 1; transform: none; }
  .kbp-x { all: unset; position: fixed; top: calc(var(--kbp-top, 0px) + 14px); right: 16px; z-index: 3; cursor: pointer; width: 44px; height: 44px; border-radius: 50%;
    display: grid; place-items: center; font: 400 26px Inter; color: #fff; background: #15171bcc; border: 1px solid #2a2d33; backdrop-filter: blur(6px); }
  .kbp-x:hover { background: var(--kbp-team); }
  .kbp-x:focus-visible { outline: 2px solid #fff; }
  .kbp-band { position: relative; background: color-mix(in srgb, var(--kbp-team) 72%, #08090b); overflow: clip; border-bottom: 1px solid rgba(255,255,255,.08); }
  .kbp-band-in { position: relative; max-width: 1240px; margin: 0 auto; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 500px); gap: 24px; align-items: end; padding: 58px 32px 0; min-height: 440px; }
  .kbp-big { position: absolute; right: 2%; top: 10px; font: 700 clamp(180px, 24vw, 340px)/.8 Oswald; color: rgba(255,255,255,.07); pointer-events: none; white-space: nowrap; }
  .kbp-photo { position: relative; align-self: end; display: flex; justify-content: center; align-items: flex-end; min-height: 300px; }
  .kbp-photo::before { content: ""; position: absolute; left: 7%; right: 7%; bottom: 0; height: 86%; border-radius: 999px 999px 0 0; background: rgba(255,255,255,.08); }
  .kbp-photo img { position: relative; width: min(100%, 500px); display: block; animation: kbp-rise .8s cubic-bezier(.2,.8,.2,1); }
  .kbp-photo img.portrait { width: min(62%, 280px); margin-bottom: 28px; border-radius: 16px; aspect-ratio: 3/4; object-fit: cover; object-position: center 25%; }
  .kbp-photo .logo { width: min(50%, 240px); margin: 0 auto 60px; opacity: .9; }
  .kbp.quiet .kbp-photo img, .kbp.quiet h1 span { animation: none; }
  @keyframes kbp-rise { from { opacity: 0; transform: translateY(40px) scale(.97); } }
  .kbp-info { position: relative; align-self: center; padding: 10px 0 34px; min-width: 0; }
  .kbp-kicker { display: inline-flex; align-items: center; gap: 10px; font: 600 12px Inter; letter-spacing: .16em; text-transform: uppercase; color: rgba(255,255,255,.72); }
  .kbp-kicker img { width: 28px; height: 28px; }
  .kbp h1 { font: 700 clamp(46px, 6vw, 92px)/.9 Oswald; text-transform: uppercase; margin: 10px 0 12px; overflow: hidden; }
  .kbp h1 span { display: block; animation: kbp-slide .7s cubic-bezier(.2,.8,.2,1) both; }
  .kbp h1 .first { color: transparent; -webkit-text-stroke: 1.5px rgba(255,255,255,.9); }
  .kbp h1 span + span { animation-delay: .08s; }
  @keyframes kbp-slide { from { transform: translateY(100%); } }
  .kbp-band .kbc { background: rgba(0,0,0,.22); border-color: rgba(255,255,255,.14); }
  .kbp-band .kbp-pills { margin-top: 12px; }
  .kbp-band .kbp-pills span { background: rgba(0,0,0,.22); border-color: rgba(255,255,255,.14); color: #fff; }
  .kbp-band .kbp-pills span b { color: rgba(255,255,255,.6); }
  .kbp-body { max-width: 1240px; margin: 0 auto; display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 32px; padding: 28px 32px 10px; align-items: start; }
  .kbp-body.one { grid-template-columns: minmax(0, 1fr); }
  .kbp-main { min-width: 0; }
  .kbp-lede { color: #b7bbc2; font-size: 15px; line-height: 1.65; margin: 20px 0 4px; max-width: 64ch; }
  .kbp-tabs { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }
  .kbp-tabs button { all: unset; cursor: pointer; font: 600 12px Inter; letter-spacing: .06em; padding: 6px 12px; border-radius: 99px; color: #8a8f98; border: 1px solid #23262c; }
  .kbp-tabs button[aria-pressed="true"] { background: var(--kbp-team); border-color: var(--kbp-team); color: #fff; }
  .kbp [hidden] { display: none !important; }
  .kbp-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); background: #111317; border: 1px solid #23262c; border-radius: 12px; overflow: hidden; }
  .kbp-stat { padding: 14px 10px; box-shadow: 0 0 0 .5px #23262c; }
  .kbp-stat b { display: block; font: 700 30px Oswald; font-variant-numeric: tabular-nums; }
  .kbp-stat span { font-size: 11px; color: #8a8f98; letter-spacing: .1em; }
  .kbp-pills { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 18px; }
  .kbp-pills span { background: #15171b; border: 1px solid #23262c; border-radius: 99px; padding: 6px 12px; font-size: 13px; color: #d3d6db; }
  .kbp-pills span b { color: #8a8f98; font-weight: 500; margin-right: 6px; }
  .kbp-pills.titles span { border-color: color-mix(in srgb, #ff7a3d 45%, #23262c); color: #ffc3a3; }
  .kbp-pills.titles span::before { content: "▲ "; color: #ff7a3d; }
  .kbp-pills.titles span b { color: #b98a73; font-weight: 500; margin: 0 0 0 4px; }
  .kbp-pills.awards span { border-color: color-mix(in srgb, #ffd23f 40%, #23262c); color: #ffe08a; }
  .kbp-cta { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 22px; }
  .kbp-cta a { color: #fff; text-decoration: none; font: 600 14px Inter; padding: 11px 16px; border-radius: 10px; background: var(--kbp-team); }
  .kbp-cta a.ghost { background: transparent; border: 1px solid #2d3138; }
  .kbp-cta a:focus-visible { outline: 2px solid #fff; }
  .kbp-side { position: relative; display: grid; gap: 14px; }
  .kbp-card { background: #111317; border: 1px solid #23262c; border-radius: 16px; padding: 14px 16px; }
  .kbp-card .note { color: #8a8f98; font-size: 12px; margin: 8px 0 0; }
  .kbp-card h4 { margin: 0 0 10px; display: flex; justify-content: space-between; font: 700 10px Inter; letter-spacing: .18em; text-transform: uppercase; color: #8a8f98; }
  .kbp-card h4 a { color: #8a8f98; text-decoration: none; letter-spacing: .1em; } .kbp-card h4 a:hover { color: #fff; }
  .kbp-g { display: grid; grid-template-columns: 52px 1fr auto; gap: 2px 10px; align-items: baseline; padding: 8px 0; border-top: 1px solid #1d2025; font-size: 13px; }
  .kbp-g:first-of-type { border-top: 0; padding-top: 0; }
  .kbp-g .d { color: #8a8f98; font-size: 12px; } .kbp-g .o { color: #fff; font-weight: 600; }
  .kbp-g .res { font: 600 12px Inter; color: #8a8f98; } .kbp-g .res b { color: #3ecf8e; } .kbp-g .res b.L { color: #e5484d; }
  .kbp-g .ln { grid-column: 2 / -1; color: #c9ccd1; font-variant-numeric: tabular-nums; font-size: 12px; }
  .kbp-g .ln span { margin-right: 10px; } .kbp-g .ln i { font-style: normal; color: #6d727a; margin-left: 3px; font-size: 10px; letter-spacing: .06em; }
  .kbp-card .nw { display: block; text-decoration: none; color: #e6e8eb; font-size: 13px; line-height: 1.4; padding: 8px 0; border-top: 1px solid #1d2025; }
  .kbp-card .nw:first-of-type { border-top: 0; padding-top: 0; } .kbp-card .nw:hover { color: #fff; }
  .kbp-card .nw small { display: block; color: #6d727a; font-size: 11px; margin-top: 3px; }
  @media (max-width: 1080px) { .kbp-body { grid-template-columns: minmax(0, 1fr); } .kbp-side { grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); } }
  .kbp-sec { max-width: 1240px; margin: 0 auto; padding: 46px 32px 10px; }
  .kbp-sec h2 { font: 700 30px Oswald; text-transform: uppercase; letter-spacing: .02em; margin: 0 0 18px; display: flex; align-items: baseline; gap: 12px; }
  .kbp-sec h2::before { content: ""; width: 6px; height: 22px; background: var(--kbp-team); border-radius: 2px; align-self: center; }
  .kbp-sec h2 a { margin-left: auto; font: 600 13px Inter; color: #8a8f98; text-decoration: none; letter-spacing: 0; text-transform: none; }
  .kbp-sec h2 a:hover { color: #fff; }
  .kbp-vids { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 16px; }
  .kbp-vid { position: relative; border-radius: 14px; overflow: hidden; background: #111317; border: 1px solid #23262c; cursor: pointer; text-align: left; padding: 0; color: #fff; font: inherit; }
  .kbp-vid .frame { position: relative; aspect-ratio: 16/9; background: #000 center / cover no-repeat; }
  .kbp-vid .frame::after { content: "▶"; position: absolute; inset: 0; margin: auto; width: 54px; height: 54px; border-radius: 50%; display: grid; place-items: center;
    background: rgba(0,0,0,.55); border: 2px solid #fff; font-size: 18px; padding-left: 4px; transition: transform .2s, background .2s; }
  .kbp-vid:hover .frame::after { transform: scale(1.1); background: var(--kbp-team); }
  .kbp-vid.playing .frame::after { display: none; }
  .kbp-vid video, .kbp-vid iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; background: #000; }
  .kbp-vid .cap { padding: 10px 12px 12px; font-size: 13px; line-height: 1.4; color: #d3d6db; }
  .kbp-vid .cap small { display: block; color: #8a8f98; margin-top: 4px; font-size: 11px; letter-spacing: .06em; text-transform: uppercase; }
  .kbp-empty { color: #8a8f98; font-size: 14px; }
  .kbp-story { columns: 2 340px; column-gap: 40px; }
  .kbp-story section { break-inside: avoid; margin-bottom: 22px; }
  .kbp-story h3 { font: 700 15px Inter; margin: 0 0 6px; color: #fff; }
  .kbp-story p { margin: 0 0 8px; color: #b7bbc2; font-size: 15px; line-height: 1.65; }
  .kbp-tablewrap { overflow-x: auto; border: 1px solid #23262c; border-radius: 12px; }
  .kbp table { border-collapse: collapse; width: 100%; font-size: 13px; font-variant-numeric: tabular-nums; }
  .kbp th, .kbp td { padding: 9px 10px; text-align: right; white-space: nowrap; }
  .kbp th:first-child, .kbp td:first-child, .kbp th:nth-child(2), .kbp td:nth-child(2) { text-align: left; }
  .kbp thead th { color: #8a8f98; font-weight: 600; font-size: 11px; letter-spacing: .06em; background: #111317; position: sticky; top: 0; }
  .kbp tbody tr { border-top: 1px solid #1c1f24; }
  .kbp tbody tr:hover { background: #111317; }
  .kbp tfoot td { border-top: 2px solid #2d3138; font-weight: 700; }
  .kbp .W { color: #3ddc84; } .kbp .L { color: #ff5c5c; }
  .kbp-news { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px; }
  .kbp-news a { display: block; text-decoration: none; color: #fff; background: #111317; border: 1px solid #23262c; border-radius: 12px; padding: 14px; font-size: 14px; line-height: 1.4; }
  .kbp-news a:hover { border-color: var(--kbp-team); }
  .kbp-news small { display: block; color: #8a8f98; margin-top: 6px; font-size: 12px; }
  .kbp-foot { max-width: 1240px; margin: 0 auto; padding: 40px 32px 60px; color: #6d727a; font-size: 12px; }
  .kbp-spin { width: 28px; height: 28px; border: 3px solid #2a2d33; border-top-color: var(--kbp-team); border-radius: 50%; animation: kbp-spin .8s linear infinite; }
  @keyframes kbp-spin { to { transform: rotate(360deg); } }
  .kbp-loading { min-height: 80vh; display: grid; place-items: center; }
  @media (max-width: 860px) {
    .kbp-band-in { grid-template-columns: 1fr; padding: 52px 16px 0; min-height: 0; gap: 0; }
    .kbp-photo { order: -1; min-height: 0; } .kbp-photo img { width: min(78%, 340px); } .kbp-photo img.portrait { width: min(50%, 220px); margin-bottom: 12px; }
    .kbp-info { padding: 18px 0 26px; }
    .kbp-body { padding: 22px 16px 6px; gap: 22px; }
    .kbp-stats { grid-template-columns: repeat(3, 1fr); }
    .kbp-sec { padding: 34px 16px 6px; }
  }`;

  let root, lastFocus, token = 0, pushed = false, fromEl = null, hideTimer;
  const EASE = "cubic-bezier(.2,.8,.2,1)";
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  // A clip-path that matches an element's box on screen, so the profile can grow out of (and back into) a roster card.
  // The site's top bar stays visible; the profile opens below it.
  const barBottom = () => Math.max(0, document.querySelector(".bar")?.getBoundingClientRect().bottom || 0);
  const fitBelowBar = () => root?.style.setProperty("--kbp-top", `${barBottom()}px`);
  addEventListener("resize", fitBelowBar);
  const clipTo = (el) => {
    const r = el.getBoundingClientRect();
    return `inset(${r.top - barBottom()}px ${innerWidth - r.right}px ${innerHeight - r.bottom}px ${r.left}px round 12px)`;
  };
  const onScreen = (el) => {
    if (!el?.isConnected) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  };
  function resetInline() { Object.assign(root.style, { clipPath: "", transition: "", opacity: "", transform: "" }); }

  function ensure() {
    if (root) return root;
    const style = document.createElement("style");
    style.textContent = CSS;
    document.head.appendChild(style);
    root = document.createElement("div");
    root.className = "kbp";
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-modal", "true");
    root.tabIndex = -1;
    document.body.appendChild(root);
    root.addEventListener("click", onClick);
    addEventListener("keydown", (e) => { if (e.key === "Escape" && root.classList.contains("open")) close(); });
    addEventListener("popstate", () => { if (root.classList.contains("open") && !location.hash.startsWith("#p=")) close(true); });
    return root;
  }

  function close(fromHistory) {
    root.querySelectorAll("video").forEach((v) => v.pause());
    let wait = 300;
    if (onScreen(fromEl) && !reduced()) {
      root.style.transition = `clip-path .42s ${EASE}`;
      root.style.clipPath = clipTo(fromEl);
      wait = 420;
    } else {
      resetInline();
    }
    root.classList.remove("open");
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => { root.style.display = "none"; root.innerHTML = ""; resetInline(); }, wait);
    document.documentElement.style.overflow = "";
    token++;
    // Opened from a shared link there is no earlier entry to go back to, so just drop the hash.
    if (!fromHistory && location.hash.startsWith("#p=")) {
      if (pushed) history.back(); else history.replaceState(null, "", location.pathname + location.search);
    }
    lastFocus?.focus?.();
  }

  function onClick(e) {
    if (e.target.closest(".kbp-x")) return close();
    const tab = e.target.closest("[data-split]");
    if (tab) {
      root.querySelectorAll("[data-split]").forEach((b) => b.setAttribute("aria-pressed", b === tab));
      root.querySelectorAll(".kbp-stats").forEach((s) => (s.hidden = s.dataset.for !== tab.dataset.split));
      return;
    }
    const cat = e.target.closest("[data-cat]");
    if (cat) {
      root.querySelectorAll("[data-cat]").forEach((b) => b.setAttribute("aria-pressed", b === cat));
      root.querySelectorAll(".kbp-tablewrap").forEach((t) => (t.hidden = t.dataset.for !== cat.dataset.cat));
      return;
    }
    const vid = e.target.closest(".kbp-vid");
    if (vid && !vid.classList.contains("playing")) {
      e.preventDefault();
      root.querySelectorAll("video").forEach((v) => v.pause());
      vid.classList.add("playing");
      const frame = vid.querySelector(".frame");
      if (vid.dataset.mp4) {
        frame.insertAdjacentHTML("beforeend", `<video controls autoplay playsinline src="${esc(vid.dataset.mp4)}"></video>`);
      } else if (vid.dataset.yt) {
        frame.insertAdjacentHTML("beforeend", `<iframe src="https://www.youtube-nocookie.com/embed/${esc(vid.dataset.yt)}?autoplay=1&rel=0" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen title="Highlight"></iframe>`);
      }
    }
  }

  async function wikipedia(name, sport) {
    const q = encodeURIComponent(`${name} ${WIKI_WORD[sport]}`);
    const s = await get(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${q}&srlimit=5&format=json&origin=*`);
    const last = plain(name.split(" ").filter((w) => !/^(jr|sr|ii|iii|iv)\.?$/i.test(w)).pop() || "");
    const titles = (s.query?.search || []).map((r) => r.title).filter((t) => plain(t).includes(last));
    if (!titles.length) return null;
    // Skip "may refer to" pages (Josh Johnson, Joshua Johnson…) and take the first real article, in search order.
    const props = await get(`https://en.wikipedia.org/w/api.php?action=query&prop=pageprops&ppprop=disambiguation&format=json&origin=*&titles=${encodeURIComponent(titles.join("|"))}`);
    const disamb = new Set(Object.values(props.query?.pages || {}).filter((p) => p.pageprops && "disambiguation" in p.pageprops).map((p) => p.title));
    const hit = titles.find((t) => !disamb.has(t));
    if (!hit) return null;
    const d = await get(`https://en.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&exsectionformat=wiki&redirects=1&format=json&origin=*&titles=${encodeURIComponent(hit)}`);
    const page = Object.values(d.query?.pages || {})[0];
    if (!page?.extract || /\bmay (also )?refer to\b/i.test(page.extract.slice(0, 300))) return null;
    const parts = page.extract.split(/\n(={2,})\s*(.+?)\s*\1\n/);
    const sections = [{ heading: "", text: parts[0].trim() }];
    for (let i = 1; i < parts.length; i += 3) sections.push({ heading: parts[i + 1], level: parts[i].length, text: (parts[i + 2] || "").trim() });
    const kept = [];
    let skipping = false;
    for (const s of sections) {
      if (s.level === 2) skipping = SKIP_SECTIONS.test(s.heading);
      if (skipping || !s.text || s.text.length < 80) continue;
      kept.push({ heading: s.heading, text: trim(s.text, 900) });
      if (kept.length >= 7) break;
    }
    return { title: page.title, url: `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, "_"))}`, sections: kept };
  }

  function trim(text, max) {
    if (text.length <= max) return text;
    const cut = text.slice(0, max);
    const end = cut.lastIndexOf(". ");
    return end > max * 0.5 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(" "))}…`;
  }

  async function clips(news) {
    const media = (news || []).filter((n) => n.type === "Media" && n.links?.api?.self?.href).slice(0, 6);
    const out = await Promise.all(media.map(async (n) => {
      try {
        const d = await get(n.links.api.self.href.replace(/^http:/, "https:"));
        const v = d.videos?.[0] || d;
        const src = https(v.links?.source?.HD?.href || v.links?.source?.href);
        return src ? { mp4: src, title: v.headline || n.headline, thumb: https(v.thumbnail || n.images?.[0]?.url), date: v.originalPublishDate } : null;
      } catch { return null; }
    }));
    return out.filter(Boolean);
  }

  const shortDate = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "");

  function render({ sport, a, ov, stats, wiki, vids, yt, team, titles }) {
    const name = a.displayName;
    const [first, ...rest] = name.split(" ");
    const head = https(a.headshot?.href);
    const portrait = head.includes("mlbstatic");
    const logo = https(team?.logos?.[0]?.href || a.team?.logos?.[0]?.href);
    const facts = [
      ["Age", a.age], ["Height", a.displayHeight], ["Weight", a.displayWeight], ["Born", a.displayBirthPlace],
      ["Draft", a.displayDraft], ["Experience", a.displayExperience],
      ["Status", a.injuries?.[0]?.status || (a.active === false ? "Retired / inactive" : a.status?.name !== "Active" ? a.status?.name : "")],
    ].filter(([, v]) => v);
    const intro = wiki?.sections?.[0]?.heading === "" ? wiki.sections[0].text : "";
    const lede = intro ? trim(intro.replace(/^[^.]*?\([^)]*\)[^.]*\.\s*/, "") || intro, 330) : "";

    // Headline numbers: this season and career, from ESPN's overview.
    const st = ov?.statistics;
    const blank = (v) => v == null || /^[-–—]*$/.test(String(v).trim());
    const zero = (v) => blank(v) || /^0*(\.0+)?%?$/.test(String(v).trim()) || /^0+[-/]0+$/.test(String(v).trim());
    const withStats = (st?.splits || []).filter((s) => s.stats?.some((v) => !blank(v)));
    const splits = withStats.some((s) => !s.stats.every(zero)) ? withStats.filter((s) => !s.stats.every(zero)) : withStats;
    const pick = (labels, vals) => labels.map((l, i) => ({ l, v: vals[i] })).filter((x) => x.v != null && x.v !== "").slice(0, 5);
    const splitBlocks = splits.map((s, i) => `<div class="kbp-stats" data-for="s${i}" ${i ? "hidden" : ""}>${pick(st.labels, s.stats)
      .map((x) => `<div class="kbp-stat"><b>${esc(x.v)}</b><span>${esc(x.l)}</span></div>`).join("")}</div>`).join("");
    const splitTabs = splits.length > 1 ? `<div class="kbp-tabs">${splits.map((s, i) => `<button data-split="s${i}" aria-pressed="${!i}">${esc(s.displayName)}</button>`).join("")}</div>` : "";
    // Stat titles from data/leaders, grouped: "2× AL HR leader · 2017, 2022".
    const byTitle = new Map();
    for (const [season, t] of titles || []) byTitle.set(t, [...(byTitle.get(t) || []), season]);
    const yr = (y) => (sport === "nba" ? `${y - 1}-${String(y).slice(2)}` : String(y));
    const titlePills = [...byTitle].sort((x, y) => y[1].length - x[1].length)
      .map(([t, ys]) => `<span title="${esc(ys.map(yr).join(", "))}">${ys.length > 1 ? `${ys.length}× ` : ""}${esc(t)} <b>${esc(ys.length > 3 ? `${yr(ys[0])}–${yr(ys[ys.length - 1])}` : ys.map(yr).join(", "))}</b></span>`).join("");
    const awards = (ov?.awards || []).slice(0, 12).map((w) => `<span>${esc(w.displayCount && w.displayCount !== "1x" ? `${w.displayCount} ` : "")}${esc(w.name)}</span>`).join("");

    const q = encodeURIComponent(`${name} ${sport.toUpperCase()} highlights`);
    const video = [
      ...(yt || []).map((v) => ({ yt: v.id, title: v.title, thumb: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`, src: "YouTube" })),
      ...vids.map((v) => ({ ...v, src: `ESPN · ${shortDate(v.date)}` })),
    ];
    const videoHTML = video.length
      ? `<div class="kbp-vids">${video.map((v) => `<button class="kbp-vid" ${v.mp4 ? `data-mp4="${esc(v.mp4)}"` : `data-yt="${esc(v.yt)}"`}>
          <div class="frame" style="background-image:url('${esc(v.thumb)}')"></div><div class="cap">${esc(v.title)}<small>${esc(v.src)}</small></div></button>`).join("")}</div>`
      : `<p class="kbp-empty">No clips on ESPN right now. YouTube has the rest.</p>`;

    // Career tables, one per ESPN category (averages, passing, batting…).
    const cats = (stats?.categories || []).filter((c) => c.statistics?.length);
    const teamAbbr = (slug) => stats?.teams?.[slug]?.abbreviation || "";
    const tables = cats.map((c, ci) => `<div class="kbp-tablewrap" data-for="c${ci}" ${ci ? "hidden" : ""}><table>
      <thead><tr><th>Season</th><th>Team</th>${c.labels.map((l) => `<th>${esc(l)}</th>`).join("")}</tr></thead>
      <tbody>${c.statistics.slice().reverse().map((r) => `<tr><td>${esc(r.season?.displayName)}</td><td>${esc(teamAbbr(r.teamSlug) || "")}</td>${r.stats.map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody>
      ${c.totals?.length ? `<tfoot><tr><td>Career</td><td></td>${c.totals.map((v) => `<td>${esc(v)}</td>`).join("")}</tr></tfoot>` : ""}
    </table></div>`).join("");
    const catTabs = cats.length > 1 ? `<div class="kbp-tabs">${cats.map((c, i) => `<button data-cat="c${i}" aria-pressed="${!i}">${esc(c.displayName)}</button>`).join("")}</div>` : "";

    // Last five games from the overview's game log.
    const gl = ov?.gameLog;
    const glStats = gl?.statistics?.[0];
    const games = (glStats?.events || []).slice(0, 6).map((ev) => {
      const e = gl.events?.[ev.eventId] || {};
      return `<tr><td>${esc(shortDate(e.gameDate))}</td><td>${esc(e.atVs || "")} ${esc(e.opponent?.abbreviation || "")}</td>
        <td class="${esc(e.gameResult)}">${esc(e.gameResult || "")} ${esc(e.score || "")}</td>${ev.stats.map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`;
    }).join("");

    const news = (ov?.news || []).filter((n) => n.type !== "Media" && https(n.links?.web?.href)).slice(0, 6);

    // Right-hand panel: the last few games at a glance and the latest headlines.
    const KEY = ["PTS", "REB", "AST", "C/ATT", "YDS", "TD", "INT", "CAR", "REC", "TOT", "SACK", "AB", "H", "HR", "RBI", "IP", "ER", "K", "BB"];
    const keyIdx = glStats ? (() => {
      const hit = KEY.map((k) => glStats.labels.indexOf(k)).filter((i) => i >= 0);
      return (hit.length ? hit : glStats.labels.map((_, i) => i)).slice(0, 4);
    })() : [];
    // A game where every key number is zero or blank gets no stat line; if all five are like that, one note says so.
    const recent = (glStats?.events || []).slice(0, 5);
    const quiet = (ev) => keyIdx.every((i) => blank(ev.stats[i]) || Number(String(ev.stats[i]).split("/")[0]) === 0);
    const allQuiet = recent.length > 0 && recent.every(quiet);
    const lastGames = recent.map((ev) => {
      const e = gl.events?.[ev.eventId] || {};
      return `<div class="kbp-g"><span class="d">${esc(shortDate(e.gameDate).replace(/, \d{4}$/, ""))}</span><span class="o">${esc(e.atVs || "")} ${esc(e.opponent?.abbreviation || "")}</span>
        <span class="res"><b class="${esc(e.gameResult || "")}">${esc(e.gameResult || "")}</b> ${esc(e.score || "")}</span>
        ${quiet(ev) ? "" : `<div class="ln">${keyIdx.map((i) => `<span>${esc(ev.stats[i])}<i>${esc(glStats.labels[i])}</i></span>`).join("")}</div>`}</div>`;
    }).join("") + (allQuiet ? `<p class="note">No ${esc(keyIdx.map((i) => glStats.labels[i]).join(", "))} in these games.</p>` : "");
    // Only fresh headlines up top; older ones still show in "In the news" below.
    const fresh = news.filter((n) => Date.now() - new Date(n.published || n.lastModified || 0) < 120 * 864e5);
    const side = [
      lastGames && `<div class="kbp-card"><h4>Last ${Math.min(5, glStats.events.length)} games<a href="#kbp-games">All ↓</a></h4>${lastGames}</div>`,
      fresh.length && `<div class="kbp-card"><h4>Latest</h4>${fresh.slice(0, 3).map((n) => `<a class="nw" href="${esc(https(n.links.web.href))}" target="_blank" rel="noopener">${esc(n.headline)}<small>${esc(shortDate(n.published || n.lastModified))}</small></a>`).join("")}</div>`,
    ].filter(Boolean).join("");

    return `
      <button class="kbp-x" aria-label="Close">×</button>
      <section class="kbp-band">
        <div class="kbp-band-in">
          <div class="kbp-big">${esc(a.jersey || "")}</div>
          <div class="kbp-info">
            <div class="kbp-kicker">${logo ? `<img src="${esc(logo)}" alt="">` : ""}${esc(sport.toUpperCase())}${team?.displayName || a.team?.displayName ? ` · ${esc(team?.displayName || a.team?.displayName)}` : ""}${a.position?.abbreviation ? ` · ${esc(a.position.abbreviation)}` : ""}${a.jersey ? ` #${esc(a.jersey)}` : ""}</div>
            <h1><span class="first">${esc(first)}</span><span>${esc(rest.join(" "))}</span></h1>
            ${a.college?.name ? window.kbCollegeHTML(a.college) : ""}
            <div class="kbp-pills">${facts.map(([k, v]) => `<span><b>${esc(k)}</b>${esc(v)}</span>`).join("")}</div>
          </div>
          <div class="kbp-photo">${head ? `<img class="${portrait ? "portrait" : ""}" src="${esc(head)}" alt="">` : logo ? `<img class="logo" src="${esc(logo)}" alt="">` : ""}</div>
        </div>
      </section>
      <section class="kbp-body${side ? "" : " one"}">
        <div class="kbp-main">
          ${splitTabs}${splitBlocks}
          ${lede ? `<p class="kbp-lede">${esc(lede)}</p>` : ""}
          ${awards ? `<div class="kbp-pills awards">${awards}</div>` : ""}
          ${titlePills ? `<div class="kbp-pills titles">${titlePills}</div>` : ""}
          <div class="kbp-cta">
            <a href="#kbp-video">▶ Highlights</a>
            ${wiki ? `<a class="ghost" href="#kbp-story">Their story</a>` : ""}
            <a class="ghost" href="compare.html?a=${sport}-${esc(a.id)}">⇄ Compare</a>
            ${team?.abbreviation && !location.pathname.endsWith("roster.html") ? `<a class="ghost" href="roster.html?league=${sport}&team=${esc(team.abbreviation.toLowerCase())}&player=${esc(a.id)}">See the ${esc(team.name || team.displayName)} roster</a>` : ""}
            <a class="ghost" href="${REF[sport]}${encodeURIComponent(name)}" target="_blank" rel="noopener">Sports-Reference</a>
          </div>
        </div>
        ${side ? `<aside class="kbp-side">${side}</aside>` : ""}
      </section>
      <section class="kbp-sec" id="kbp-video"><h2>Highlights<a href="https://www.youtube.com/results?search_query=${q}" target="_blank" rel="noopener">More on YouTube ↗</a></h2>${videoHTML}</section>
      ${wiki?.sections?.length ? `<section class="kbp-sec" id="kbp-story"><h2>The story<a href="${esc(wiki.url)}" target="_blank" rel="noopener">Wikipedia ↗</a></h2>
        <div class="kbp-story">${wiki.sections.map((s) => `<section>${s.heading ? `<h3>${esc(s.heading)}</h3>` : ""}${s.text.split(/\n+/).map((p) => `<p>${esc(p)}</p>`).join("")}</section>`).join("")}</div></section>` : ""}
      ${tables ? `<section class="kbp-sec"><h2>Career stats<a href="https://www.espn.com/${sport}/player/stats/_/id/${esc(a.id)}" target="_blank" rel="noopener">ESPN ↗</a></h2>${catTabs}${tables}</section>` : ""}
      ${games ? `<section class="kbp-sec" id="kbp-games"><h2>Recent games</h2><div class="kbp-tablewrap"><table><thead><tr><th>Date</th><th>Opp</th><th>Result</th>${glStats.labels.map((l) => `<th>${esc(l)}</th>`).join("")}</tr></thead><tbody>${games}</tbody></table></div></section>` : ""}
      ${news.length ? `<section class="kbp-sec"><h2>In the news</h2><div class="kbp-news">${news.map((n) => `<a href="${esc(https(n.links.web.href))}" target="_blank" rel="noopener">${esc(n.headline)}<small>${esc(shortDate(n.published || n.lastModified))}</small></a>`).join("")}</div></section>` : ""}
      <div class="kbp-foot">Bio from Wikipedia. Stats, clips and news from ESPN.</div>`;
  }

  // Shown while the profile loads: the photo and name the card already had.
  function previewHTML({ name, headshot }) {
    const [first, ...rest] = String(name || "").split(" ");
    const head = https(headshot);
    return `<button class="kbp-x" aria-label="Close">×</button>
      <section class="kbp-band"><div class="kbp-band-in">
        <div class="kbp-info"><h1><span class="first">${esc(first)}</span><span>${esc(rest.join(" "))}</span></h1><div class="kbp-spin" style="margin-top:28px"></div></div>
        <div class="kbp-photo">${head ? `<img class="${head.includes("mlbstatic") ? "portrait" : ""}" src="${esc(head)}" alt="">` : ""}</div>
      </div></section>`;
  }

  // Shared on every page, so it can't wait for the first profile to open.
  const kbcStyle = document.createElement("style");
  kbcStyle.textContent = `
  .bar { position: sticky; top: 0; z-index: 2147483001; background: var(--bg, #08090b); }
  .tabs { display: flex; align-items: center; gap: 22px; margin-left: 12px; }
  .tabs a { position: relative; color: #8a8f98; font: 600 14px Inter, sans-serif; text-decoration: none; padding: 6px 0; white-space: nowrap; }
  .tabs a:hover, .tabs a[aria-current="page"] { color: #fff; }
  .tabs a[aria-current="page"]::after { content: ""; position: absolute; left: 0; right: 0; bottom: -2px; height: 2px; border-radius: 2px; background: #ff5a1f; }
  .tabs a:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }
  .bar > .kbs { margin-left: auto; }
  .kb-q { box-sizing: border-box; width: 260px; background: #15171b url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='none' stroke='%238a8f98' stroke-width='2'%3E%3Ccircle cx='7' cy='7' r='5'/%3E%3Cpath d='m11 11 4 4'/%3E%3C/svg%3E") 12px center no-repeat; border: 1px solid #23262c; border-radius: 99px;
    padding: 9px 14px 9px 36px; color: #fff; font: 500 14px Inter, sans-serif; outline: none; }
  .kb-q:focus { border-color: #ff5a1f; }
  @media (max-width: 700px) {
    .bar:has(.kb-q) { flex-wrap: wrap; row-gap: 10px; }
    .tabs { gap: 15px; margin-left: 2px; } .tabs a { font-size: 13px; }
    .bar > .kbs:has(.kb-q) { order: 9; width: 100%; margin-left: 0; } .kb-q { width: 100%; }
  }
  .kbc { display: inline-flex; align-items: center; gap: 10px; margin: 4px 0 8px; padding: 6px 14px 6px 8px; border-radius: 10px;
    background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.1); max-width: 100%; }
  .kbc img { width: 28px; height: 28px; object-fit: contain; flex: none; }
  .kbc b { display: block; font: 700 22px/1 Oswald; text-transform: uppercase; letter-spacing: .03em; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .kbc.sm { padding: 0; background: none; border: 0; gap: 6px; margin: 0; }
  .kbc.sm img { width: 18px; height: 18px; padding: 0; background: none; }
  .kbc.sm b { font-size: inherit; }
`;
  document.head.appendChild(kbcStyle);

  // College as a title: ESPN's NCAA logo (same id as its college record) and the name in big type.
  window.kbCollegeLogo = (id) => (id ? `https://a.espncdn.com/i/teamlogos/ncaa/500/${encodeURIComponent(id)}.png` : "");
  window.kbCollegeHTML = (c, cls = "") => `<div class="kbc ${cls}">${c.id ? `<img src="${esc(window.kbCollegeLogo(c.id))}" alt="" loading="lazy" onerror="this.remove()">` : ""}<b>${esc(c.name)}</b></div>`;
  let collegeIds;
  window.kbCollegeIds = () => (collegeIds ||= fetch(new URL("data/colleges/_names.json", document.querySelector('script[src$="player.js"]').src))
    .then((r) => r.json()).then((m) => { const out = {}; for (const [id, n] of Object.entries(m)) if (n && !out[n]) out[n] = id; return out; }).catch(() => ({})));

  window.kbOpenPlayer = async function ({ sport, id, videos, color, from, preview }) {
    ensure();
    clearTimeout(hideTimer);
    lastFocus = document.activeElement;
    fromEl = from || null;
    root.style.setProperty("--kbp-team", color || "#e4572e");
    fitBelowBar();
    root.classList.remove("quiet");
    root.innerHTML = preview ? previewHTML(preview) : `<button class="kbp-x" aria-label="Close">×</button><div class="kbp-loading"><div class="kbp-spin"></div></div>`;
    resetInline();
    if (fromEl && !reduced()) {
      // Start as the card's own box, then open to full screen.
      Object.assign(root.style, { transition: "none", opacity: "1", transform: "none", clipPath: clipTo(fromEl) });
    }
    root.style.display = "block";
    root.scrollTop = 0;
    document.documentElement.style.overflow = "hidden";
    void root.offsetHeight; // commit the start state before animating
    if (fromEl && !reduced()) {
      root.style.transition = `clip-path .55s ${EASE}`;
      root.style.clipPath = "inset(0px 0px 0px 0px round 0px)";
    }
    root.classList.add("open");
    const mine = ++token;
    root.focus();
    const hash = `#p=${sport}-${id}`;
    pushed = location.hash !== hash;
    if (pushed) history.pushState(null, "", hash);

    const base = `https://site.web.api.espn.com/apis/common/v3/sports/${PATH[sport]}/athletes/${id}`;
    try {
      const [bio, ov, stats] = await Promise.all([get(base), get(`${base}/overview`).catch(() => null), get(`${base}/stats`).catch(() => null)]);
      const a = bio.athlete;
      const team = a.team;
      if (!color && window.kbAccent) root.style.setProperty("--kbp-team", kbAccent({ team }));
      const [wiki, vids, titles] = await Promise.all([
        wikipedia(a.displayName, sport).catch(() => null),
        clips(ov?.news).catch(() => []),
        fetch(`data/leaders/${sport}.json`).then((r) => (r.ok ? r.json() : {})).then((d) => (d[String(id)] || []).sort((x, y) => x[0] - y[0])).catch(() => []),
      ]);
      if (mine !== token || !root.classList.contains("open")) return;
      root.classList.toggle("quiet", !!preview);
      root.innerHTML = render({ sport, a, ov, stats, wiki, vids, yt: videos, team, titles });
      root.querySelectorAll('.kbp-cta a[href^="#kbp-"]').forEach((l) => l.addEventListener("click", (e) => {
        e.preventDefault();
        root.querySelector(l.getAttribute("href"))?.scrollIntoView({ behavior: "smooth" });
      }));
    } catch (err) {
      console.warn("know-ball player", err);
      root.innerHTML = `<button class="kbp-x" aria-label="Close">×</button><div class="kbp-loading"><p class="kbp-empty">Couldn't load this player from ESPN. Try again in a minute.</p></div>`;
    }
  };

  // Links like #p=nba-1966 open straight to a player.
  function fromHash() {
    const m = location.hash.match(/^#p=(nba|nfl|mlb)-(\d+)$/);
    if (m && !(root && root.classList.contains("open"))) window.kbOpenPlayer({ sport: m[1], id: m[2] });
  }
  addEventListener("hashchange", fromHash);
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", fromHash); else fromHash();
})();
