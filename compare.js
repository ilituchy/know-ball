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

  // One row: each side's number, the label between, and a split bar under the label showing who has more.
  // Sides keep fixed colors (orange left, cyan right) so two blue teams never blur together.
  function row(label, va, vb, lower = false, full = "") {
    const blank = (v) => v == null || v === "" || v === "--" || v === "-";
    if (blank(va) && blank(vb)) return "";
    const na = num(va), nb = num(vb);
    let win = "";
    if (na != null && nb != null && na !== nb) win = (na > nb) !== lower ? "a" : "b";
    let share = 50;
    if (na != null && nb != null && Math.abs(na) + Math.abs(nb) > 0) share = (Math.abs(na) / (Math.abs(na) + Math.abs(nb))) * 100;
    if (lower && na != null && nb != null) share = 100 - share;
    const bar = na != null && nb != null ? `<div class="split${win ? "" : " even"}"><b style="width:${share.toFixed(1)}%"></b><i></i></div>` : "";
    return `<div class="r${win ? ` w-${win}` : ""}">
      <div class="v a">${esc(blank(va) ? "–" : va)}</div>
      <div class="mid"><div class="l"${full ? ` tabindex="0" data-tip="${esc(full)}"` : ""}>${esc(label)}${lower ? '<span class="lo" title="Lower is better">↓</span>' : ""}</div>${bar}</div>
      <div class="v b">${esc(blank(vb) ? "–" : vb)}</div>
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

  // ---------- Stats view: career by default, or any season on either side ----------
  const view = { mode: "stats", season: { a: "career", b: "career" }, cat: null };
  const cats = (d) => Object.fromEntries((d.stats?.categories || []).filter((c) => c.totals?.length && c.name !== "miscellaneous").map((c) => [c.name, c]));
  const lowerFor = (cat, label) => Object.entries(LOWER).some(([k, re]) => cat.includes(k) && re.test(label));

  function seasonsOf(d) {
    const ys = new Set();
    for (const c of Object.values(cats(d))) for (const r of c.statistics || []) if (r.season?.year) ys.add(r.season.year);
    return [...ys].sort((x, y) => y - x);
  }
  const seasonLabel = (sport, y) => (sport === "nba" ? `${y - 1}-${String(y).slice(2)}` : String(y));

  // One season's line in a category. A player traded mid-season has a row per team: take the bigger one.
  function line(c, season) {
    if (season === "career") {
      const w = c.labels.indexOf("WAR");
      if (w < 0 || num(c.totals[w]) != null) return c.totals;
      const vals = (c.statistics || []).map((r) => num(r.stats[w])).filter((v) => v != null);
      return vals.length ? c.totals.map((v, i) => (i === w ? vals.reduce((t, x) => t + x, 0).toFixed(1) : v)) : c.totals;
    }
    const rows = (c.statistics || []).filter((r) => String(r.season?.year) === String(season));
    if (!rows.length) return null;
    return rows.sort((x, y) => (num(y.stats[0]) || 0) - (num(x.stats[0]) || 0))[0].stats;
  }

  function picker(slot, d) {
    const cur = view.season[slot];
    return `<label class="sel ${slot}"><span>${esc(d.a.lastName || d.a.displayName)}</span><select data-season="${slot}">
      <option value="career"${cur === "career" ? " selected" : ""}>Career</option>
      ${seasonsOf(d).map((y) => `<option value="${y}"${String(cur) === String(y) ? " selected" : ""}>${esc(seasonLabel(d.sport, y))} season</option>`).join("")}
    </select></label>`;
  }

  function statsView(a, b) {
    if (a.sport !== b.sport) return { main: `<p class="note">${esc(a.a.displayName)} and ${esc(b.a.displayName)} play different sports, so their numbers don't line up. Switch to Bio &amp; honors.</p>`, ctl: "" };
    const ca = cats(a), cb = cats(b);
    const names = Object.keys(ca).filter((n) => cb[n]);
    const controls = `<div class="grp"><h4>Season</h4>${picker("a", a)}${picker("b", b)}</div>`;
    if (!names.length) return { main: shared(a, b), ctl: controls };
    if (!names.includes(view.cat)) view.cat = names[0];
    const n = view.cat, x = ca[n], y = cb[n];
    const lx = line(x, view.season.a), ly = line(y, view.season.b);
    const tag = (slot, d) => (view.season[slot] === "career" ? "Career" : seasonLabel(d.sport, view.season[slot]));
    const rows = x.labels.map((l, j) => {
      const k = y.labels.indexOf(l);
      // ESPN sends the full name and a one-line description for every abbreviation.
      const full = [x.displayNames?.[j], x.descriptions?.[j]].filter(Boolean).join(" · ");
      return k < 0 ? "" : row(l, lx ? lx[j] : null, ly ? ly[k] : null, lowerFor(n, l), full);
    }).join("");
    const missing = [!lx && `${a.a.displayName} has no ${x.displayName.toLowerCase()} line for ${tag("a", a)}`, !ly && `${b.a.displayName} has no ${y.displayName.toLowerCase()} line for ${tag("b", b)}`].filter(Boolean);
    const catList = names.length > 1 ? `<div class="grp"><h4>Stats</h4><div class="cats">${names.map((m) => `<button data-cat="${esc(m)}" aria-pressed="${m === n}">${esc(ca[m].displayName || m)}</button>`).join("")}</div></div>` : "";
    return { ctl: controls + catList, main: `
      <div class="rows"><div class="r head"><div class="v a">${esc(tag("a", a))}</div><div class="l">${esc(x.displayName || n)}</div><div class="v b">${esc(tag("b", b))}</div></div>${rows}</div>
      ${missing.length ? `<p class="note">${esc(missing.join(". "))}.</p>` : ""}` };
  }

  // A pitcher and a hitter have no table in common, but WAR, games and seasons still line up.
  function common(d, season) {
    const all = Object.values(cats(d));
    const pickRows = (c) => (c.statistics || []).filter((r) => season === "career" || String(r.season?.year) === String(season));
    const first = all[0];
    const gp = first ? pickRows(first).reduce((t, r) => t + (num(r.stats[first.labels.indexOf("GP")]) || 0), 0) : null;
    const warCat = all.find((c) => c.labels.includes("WAR"));
    let war = null;
    if (warCat) {
      const i = warCat.labels.indexOf("WAR");
      const vals = pickRows(warCat).map((r) => num(r.stats[i])).filter((v) => v != null);
      if (vals.length) war = vals.reduce((t, v) => t + v, 0).toFixed(1);
    }
    const seasons = first ? new Set(pickRows(first).map((r) => r.season?.year)).size : null;
    return { war, gp: gp || null, seasons };
  }

  function shared(a, b) {
    const x = common(a, view.season.a), y = common(b, view.season.b);
    const tag = (slot, d) => (view.season[slot] === "career" ? "Career" : seasonLabel(d.sport, view.season[slot]));
    const rows = [x.war != null || y.war != null ? row("WAR", x.war, y.war) : "", row("Games", x.gp, y.gp),
      view.season.a === "career" && view.season.b === "career" ? row("Seasons", x.seasons, y.seasons) : ""].join("");
    return `<div class="rows"><div class="r head"><div class="v a">${esc(tag("a", a))}</div><div class="l">What they share</div><div class="v b">${esc(tag("b", b))}</div></div>${rows}</div>
      <p class="note">${a.sport === "mlb" ? "One pitches and one hits, so the rest of their numbers don't line up. WAR puts them on the same scale." : "They play different positions, so the rest of their numbers don't line up."}</p>`;
  }

  function bioView(a, b) {
    const ba = bio(a), bb = bio(b);
    return `<section class="sec"><h3>Bio</h3><div class="rows bio">${Object.keys(ba).filter((k) => ba[k] || bb[k]).map((k) => row(k, ba[k], bb[k], false).replace(/<div class="split[^"]*">.*?<\/div>/s, "")).join("")}</div></section>
      <section class="sec"><h3>Honors</h3><div class="pills"><div>${honors(a)}</div><div>${honors(b)}</div></div></section>`;
  }

  function body() {
    const a = slots.a, b = slots.b;
    const el = document.getElementById("body");
    if (!a?.a || !b?.a) {
      el.innerHTML = a?.a || b?.a ? `<p class="note">Pick a second player to see them side by side.</p>` : "";
      return;
    }
    // The table goes first; everything that changes it sits in a panel on the right.
    const sv = view.mode === "stats" ? statsView(a, b) : { main: bioView(a, b), ctl: "" };
    el.innerHTML = `<div class="cmp">
      <div class="main">${sv.main}</div>
      <aside class="ctl"><div class="seg" role="tablist">
        <button data-view="stats" aria-pressed="${view.mode === "stats"}">Stats</button><button data-view="bio" aria-pressed="${view.mode === "bio"}">Bio &amp; honors</button></div>
        ${sv.ctl}</aside></div>`;
    // Bio rows compare words, not numbers: no winner marks there.
    el.querySelectorAll(".rows.bio .v.win").forEach((v) => v.classList.remove("win"));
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
    view.season[slot] = "career";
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

  document.addEventListener("change", (e) => {
    const sel = e.target.closest("select[data-season]");
    if (sel) { view.season[sel.dataset.season] = sel.value; body(); }
  });
  document.addEventListener("click", (e) => {
    const open = e.target.closest("[data-open]");
    if (open) {
      const d = slots[open.dataset.open];
      kbOpenPlayer({ sport: d.sport, id: d.id, color: color(d), from: open.closest(".side"), preview: { name: d.a.displayName, headshot: d.a.headshot?.href } });
    }
    const tab = e.target.closest("[data-cat]");
    if (tab) { view.cat = tab.dataset.cat; body(); }
    const v = e.target.closest("[data-view]");
    if (v) { view.mode = v.dataset.view; body(); }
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
