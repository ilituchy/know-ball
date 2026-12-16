// Two players side by side: compare.html?a=nba-3975&b=nba-1966. Each side has its own search.
(() => {
  const PATH = { nba: "basketball/nba", nfl: "football/nfl", mlb: "baseball/mlb" };
  const LEAGUE = { nba: "NBA", nfl: "NFL", mlb: "MLB" };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const https = (u) => (u ? String(u).replace(/^http:/, "https:") : "");
  // Where a smaller number is the better one, by ESPN category.
  const LOWER = { pitching: /^(L|H|ER|HR|BB|ERA|WHIP|BS)$/, batting: /^(SO|CS)$/, averages: /^(TO|PF)$/, totals: /^(TO|PF)$/,
    passing: /^(INT|SACK|SYL)$/, rushing: /^(FUM|LST)$/, receiving: /^(FUM|LST)$/ };

  const slots = { a: null, b: null };
  const cache = new Map();
  const leaders = {};

  function parseSlot(v) {
    const m = String(v || "").match(/^(nba|nfl|mlb)-(\d+)$/);
    return m ? { sport: m[1], id: m[2] } : null;
  }

  async function load({ sport, id }) {
    const key = `${sport}-${id}`;
    if (cache.has(key)) return cache.get(key);
    const base = `https://site.web.api.espn.com/apis/common/v3/sports/${PATH[sport]}/athletes/${id}`;
    const get = (u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    leaders[sport] ||= get(`data/leaders/${sport}.json`).then((d) => d || {});
    const p = Promise.all([get(base), get(`${base}/overview`), get(`${base}/stats`), leaders[sport]]).then(([bio, ov, stats, lead]) => {
      if (!bio?.athlete) throw new Error("not found");
      return { sport, id, a: bio.athlete, ov, stats, titles: (lead[id] || []).slice().sort((x, y) => x[0] - y[0]) };
    });
    cache.set(key, p);
    return p;
  }

  function color(d) {
    const c = d?.a?.team?.color;
    return c ? `#${c}` : "#e4572e";
  }

  function sideHTML(slot, d) {
    const label = slot === "a" ? "first" : "second";
    const search = `<input class="search" type="search" placeholder="${d ? "Swap for another player" : `Search the ${label} player`}" aria-label="Search the ${label} player">`;
    if (!d) return `<div class="glow"></div>${search}<div class="empty">Pick any NBA, NFL or MLB player.</div>`;
    if (d === "loading") return `<div class="glow"></div>${search}<div class="empty"><div class="spin"></div></div>`;
    if (d === "error") return `<div class="glow"></div>${search}<div class="empty">Couldn't load that player from ESPN.</div>`;
    const a = d.a;
    const [first, ...rest] = String(a.displayName).split(" ");
    const head = https(a.headshot?.href);
    const logo = https(a.team?.logos?.[0]?.href || a.team?.logo);
    return `<div class="glow"></div>${search}
      <div class="who">
        <div class="ph${head.includes("mlbstatic") ? " portrait" : ""}" style="${head ? `background-image:url('${esc(head)}')` : ""}"></div>
        <div>
          <div class="team">${logo ? `<img src="${esc(logo)}" alt="">` : ""}${esc(a.team?.displayName || "Free agent / retired")}<span class="lg">${LEAGUE[d.sport]}</span></div>
          <h2><span class="first">${esc(first)}</span><span>${esc(rest.join(" "))}</span></h2>
          ${a.college?.name ? kbCollegeHTML(a.college) : ""}
          <div><button class="open" data-open="${slot}">Full profile →</button></div>
        </div>
      </div>`;
  }

  function num(v) {
    if (v == null) return null;
    const s = String(v).replace(/,/g, "");
    // "made-attempted" like 8.4-17.9: compare the makes.
    const n = parseFloat(s);
    return Number.isFinite(n) ? n : null;
  }

  // One row: label in the middle, values out to each side, a bar under each, the better one lit.
  function row(label, va, vb, lower = false) {
    const na = num(va), nb = num(vb);
    let win = "";
    if (na != null && nb != null && na !== nb) win = (na > nb) !== lower ? "a" : "b";
    const max = Math.max(Math.abs(na || 0), Math.abs(nb || 0)) || 1;
    const w = (n) => (n == null ? 0 : Math.max(3, (Math.abs(n) / max) * 100));
    const ca = color(slots.a), cb = color(slots.b);
    return `<div class="r">
      <div class="v a${win === "a" ? " win" : ""}" style="--c:${ca}">${esc(va ?? "–")}</div>
      <div class="l">${esc(label)}</div>
      <div class="v b${win === "b" ? " win" : ""}" style="--c:${cb}">${esc(vb ?? "–")}</div>
      ${na != null || nb != null ? `<div class="bars"><span style="--c:${ca}"><b style="width:${w(na)}%"></b></span><span style="--c:${cb}"><b style="width:${w(nb)}%"></b></span></div>` : ""}
    </div>`;
  }

  function bio(d) {
    const a = d.a;
    const draft = a.displayDraft || (d.sport === "mlb" ? null : "Undrafted");
    return {
      Position: a.position?.displayName,
      Age: a.age,
      Height: a.displayHeight,
      Weight: a.displayWeight,
      Experience: a.displayExperience || (a.experience?.years != null ? `${a.experience.years} yrs` : null),
      Drafted: draft,
      Born: a.displayBirthPlace || [a.birthPlace?.city, a.birthPlace?.state || a.birthPlace?.country].filter(Boolean).join(", "),
    };
  }

  function honors(d) {
    const aw = (d.ov?.awards || []).map((w) => `<span>${esc(w.displayCount && w.displayCount !== "1x" ? `${w.displayCount} ` : "")}${esc(w.name)}</span>`);
    const by = new Map();
    for (const [, t] of d.titles) by.set(t, (by.get(t) || 0) + 1);
    const ti = [...by].sort((x, y) => y[1] - x[1]).map(([t, n]) => `<span class="t">▲ ${n > 1 ? `${n}× ` : ""}${esc(t)}</span>`);
    return [...aw, ...ti].join("") || `<em>No major honors on record</em>`;
  }

  // Career lines from ESPN's stats, category by category, for categories both players have.
  function career(a, b) {
    const cats = (d) => Object.fromEntries((d.stats?.categories || []).filter((c) => c.totals?.length).map((c) => [c.name, c]));
    const ca = cats(a), cb = cats(b);
    const names = Object.keys(ca).filter((n) => cb[n] && n !== "miscellaneous");
    if (!names.length) return "";
    const tab = (n, i) => `<button data-cat="${esc(n)}" aria-pressed="${!i}">${esc(ca[n].displayName || n)}</button>`;
    const block = (n, i) => {
      const x = ca[n], y = cb[n];
      const rows = x.labels.map((l, j) => {
        const k = y.labels.indexOf(l);
        return k < 0 ? "" : row(l, x.totals[j], y.totals[k], LOWER[n]?.test(l));
      }).join("");
      return `<div class="rows" data-for="${esc(n)}" ${i ? "hidden" : ""}>${rows}</div>`;
    };
    return `<section class="sec"><h3>Career numbers</h3>${names.length > 1 ? `<div class="tabs">${names.map(tab).join("")}</div>` : ""}${names.map(block).join("")}</section>`;
  }

  function body() {
    const a = slots.a, b = slots.b;
    const el = document.getElementById("body");
    if (!a?.a || !b?.a) {
      el.innerHTML = a?.a || b?.a ? `<p class="note">Pick a second player to see them side by side.</p>` : "";
      return;
    }
    const ba = bio(a), bb = bio(b);
    el.innerHTML = `
      <section class="sec"><h3>Bio</h3><div class="rows">${Object.keys(ba).filter((k) => ba[k] || bb[k]).map((k) => row(k, ba[k], bb[k], false).replace(/<div class="bars">.*?<\/div>/s, "")).join("")}</div></section>
      <section class="sec"><h3>Honors</h3><div class="pills"><div>${honors(a)}</div><div>${honors(b)}</div></div></section>
      ${a.sport === b.sport ? career(a, b) : `<p class="note">${esc(a.a.displayName)} and ${esc(b.a.displayName)} play different sports, so their career numbers don't line up. Bio and honors above.</p>`}`;
    // Bio rows compare words, not numbers: no winner dots there.
    el.querySelectorAll(".sec:first-child .v.win").forEach((v) => v.classList.remove("win"));
  }

  function draw(slot) {
    const el = document.querySelector(`.side[data-slot="${slot}"]`);
    const d = slots[slot];
    el.style.setProperty("--team", d?.a ? color(d) : "#2a2d33");
    el.innerHTML = sideHTML(slot, d);
    kbSearch(el.querySelector(".search"), { onPick: (r) => choose(slot, { sport: r.sport, id: r.id }) });
  }

  async function choose(slot, ref, push = true) {
    if (!ref) { slots[slot] = null; draw(slot); body(); return; }
    slots[slot] = "loading";
    draw(slot);
    if (push) {
      const u = new URL(location.href);
      u.searchParams.set(slot, `${ref.sport}-${ref.id}`);
      history.replaceState(null, "", u);
    }
    try { slots[slot] = await load(ref); } catch { slots[slot] = "error"; }
    draw(slot);
    if (slots.a?.a || slots.b?.a) {
      document.title = `Know Ball · ${[slots.a?.a?.displayName, slots.b?.a?.displayName].filter(Boolean).join(" vs ")}`;
    }
    body();
  }

  document.addEventListener("click", (e) => {
    const open = e.target.closest("[data-open]");
    if (open) {
      const d = slots[open.dataset.open];
      kbOpenPlayer({ sport: d.sport, id: d.id, color: color(d), from: open.closest(".side"), preview: { name: d.a.displayName, headshot: d.a.headshot?.href } });
    }
    const tab = e.target.closest("[data-cat]");
    if (tab) {
      const sec = tab.closest(".sec");
      sec.querySelectorAll("[data-cat]").forEach((b) => b.setAttribute("aria-pressed", b === tab));
      sec.querySelectorAll(".rows[data-for]").forEach((r) => (r.hidden = r.dataset.for !== tab.dataset.cat));
    }
  });

  const q = new URLSearchParams(location.search);
  for (const slot of ["a", "b"]) {
    const ref = parseSlot(q.get(slot));
    if (ref) choose(slot, ref, false);
    else draw(slot);
  }
  body();
  // Coming from a profile with one player: put the cursor in the other search.
  if (parseSlot(q.get("a")) && !parseSlot(q.get("b"))) setTimeout(() => document.querySelector('.side[data-slot="b"] .search')?.focus(), 300);
})();
