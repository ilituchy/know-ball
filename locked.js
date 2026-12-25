// Locked In: rank seven players by a stat, blind. Players show up one at a time and each one is
// locked into a slot before the next appears. Nothing is scored until all seven are placed.
//
// A puzzle is { title, sub, unit, items: [{ name, value, team, logo, img }] } with items in reveal
// order. The right order is worked out from the values (1 = most), so ties are never allowed.
// Hand-written puzzles go in CURATED under their date; every other day is built from the season
// files, which only change for the season in progress, so a past day stays the same forever.
(() => {
  const EPOCH = "2026-12-24";
  const SIZE = 7;
  const LEAGUE = { nba: "NBA", nfl: "NFL", mlb: "MLB" };
  const SPORTS = ["nba", "nfl", "mlb"];

  const CURATED = {
    "2026-12-24": {
      sport: "nba",
      title: "Career regular-season points",
      sub: "Retired NBA players",
      unit: "pts",
      source: "Basketball-Reference career totals",
      items: [
        { name: "Shaquille O'Neal", value: 28596, espn: 614 },
        { name: "Dirk Nowitzki", value: 31560, espn: 609 },
        { name: "Kobe Bryant", value: 33643, espn: 110 },
        { name: "Allen Iverson", value: 24368 },
        { name: "Wilt Chamberlain", value: 31419 },
        { name: "Michael Jordan", value: 32292 },
        { name: "Kareem Abdul-Jabbar", value: 38387 },
      ],
    },
  };

  // Season totals to rank by. last: the label shows up twice (per game, then total); take the total.
  const STATS = {
    nba: [
      { cat: "offensive", label: "PTS", last: true, name: "Total points", unit: "pts" },
      { cat: "general", label: "REB", name: "Total rebounds", unit: "reb" },
      { cat: "offensive", label: "AST", last: true, name: "Total assists", unit: "ast" },
      { cat: "offensive", label: "3PM", last: true, name: "Threes made", unit: "3PM", from: 2008 },
      { cat: "defensive", label: "BLK", last: true, name: "Total blocks", unit: "blk" },
      { cat: "defensive", label: "STL", last: true, name: "Total steals", unit: "stl" },
    ],
    nfl: [
      { cat: "passing", label: "YDS", name: "Passing yards", unit: "yds", pool: 24 },
      { cat: "passing", label: "TD", name: "Passing touchdowns", unit: "TD", pool: 24 },
      { cat: "rushing", label: "YDS", name: "Rushing yards", unit: "yds" },
      { cat: "receiving", label: "YDS", name: "Receiving yards", unit: "yds" },
      { cat: "receiving", label: "REC", name: "Receptions", unit: "rec" },
      { cat: "defensive", label: "SACK", name: "Sacks", unit: "sacks" },
    ],
    mlb: [
      { cat: "batting", label: "HR", name: "Home runs", unit: "HR" },
      { cat: "batting", label: "H", name: "Hits", unit: "H" },
      { cat: "batting", label: "RBI", name: "Runs batted in", unit: "RBI" },
      { cat: "batting", label: "SB", name: "Stolen bases", unit: "SB" },
      { cat: "pitching", label: "K", name: "Strikeouts (pitching)", unit: "K" },
      { cat: "pitching", label: "SV", name: "Saves", unit: "SV" },
    ],
  };

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const hash = (s) => { let h = 1779033703 ^ s.length; for (let k = 0; k < s.length; k++) { h = Math.imul(h ^ s.charCodeAt(k), 3432918353); h = (h << 13) | (h >>> 19); } return h >>> 0; };
  const seeded = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const shuffle = (r, list) => { const a = [...list]; for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; } return a; };
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const parse = (key) => { const [y, m, d] = key.split("-").map(Number); return new Date(y, m - 1, d); };
  const dayNo = (key) => Math.round((parse(key) - parse(EPOCH)) / 864e5) + 1;
  const addDays = (key, n) => { const d = parse(key); d.setDate(d.getDate() + n); return ymd(d); };
  const today = () => ymd(new Date());
  const pretty = (key) => parse(key).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  const fmt = (v) => (Number.isInteger(v) ? v.toLocaleString() : v.toFixed(1));
  const seasonName = (sport, y) => (sport === "nba" ? `${y - 1}-${String(y).slice(2)}` : String(y));
  const headshot = (sport, a) => (a.h === 1 ? `https://a.espncdn.com/i/headshots/${sport}/players/full/${a.i}.png` : a.h || "");

  // The team files only know today's names, so older seasons get the name the team had then.
  const OLD = {
    nfl: { LAR: [2015, "STL"], LV: [2019, "OAK"], LAC: [2016, "SD"] },
    mlb: { ATH: [2024, "OAK"], WSH: [2004, "MON"], MIA: [2011, "FLA"] },
    nba: { OKC: [2008, "SEA"], BKN: [2012, "NJ"], MEM: [2001, "VAN"] },
  };
  const then = (sport, t, year) => { const o = OLD[sport]?.[t.abbr]; return o && year <= o[0] ? { abbr: o[1], logo: "" } : t; };

  const cache = new Map();
  const getJSON = (path) => {
    if (!cache.has(path)) cache.set(path, fetch(path).then((r) => (r.ok ? r.json() : null)).catch(() => null));
    return cache.get(path);
  };

  // The newest season that was finished by this date (same rule as the main game).
  function lastSeason(sport, key) {
    const d = parse(key), y = d.getFullYear(), m = d.getMonth() + 1;
    if (sport === "nba") return m >= 7 ? y : y - 1;
    if (sport === "nfl") return m >= 3 ? y - 1 : y - 2;
    return m >= 11 ? y : y - 1;
  }

  function value(data, a, st) {
    const labels = data.labels[st.cat] || [];
    const i = st.last ? labels.lastIndexOf(st.label) : labels.indexOf(st.label);
    const v = a.s?.[st.cat]?.[i];
    return v == null ? NaN : parseFloat(String(v).replace(/,/g, ""));
  }

  // Five names from near the top and two from further down, all with different values.
  function choose(r, data, st) {
    const pool = data.athletes.filter((a) => a.t?.length && value(data, a, st) > 0)
      .sort((x, y) => value(data, y, st) - value(data, x, st)).slice(0, st.pool || 40);
    if (pool.length < 20) return null;
    const used = new Set();
    const out = [];
    const take = (list, n) => {
      for (const a of shuffle(r, list)) {
        if (out.length >= n) break;
        const v = value(data, a, st);
        if (used.has(v)) continue;
        used.add(v); out.push(a);
      }
    };
    take(pool.slice(0, 12), 5);
    take(pool.slice(12), SIZE);
    return out.length === SIZE ? out : null;
  }

  async function build(key) {
    const teams = (await getJSON("data/teams.json")) || {};
    const cur = CURATED[key];
    if (cur) {
      return { ...cur, items: cur.items.map((x) => ({ ...x, img: x.espn ? `https://a.espncdn.com/i/headshots/nba/players/full/${x.espn}.png` : "" })) };
    }
    const r = seeded(hash(`locked-in:${key}`));
    const sport = SPORTS[(dayNo(key) + SPORTS.length * 100) % SPORTS.length];
    const last = lastSeason(sport, key);
    for (let attempt = 0; attempt < 30; attempt++) {
      const st = STATS[sport][Math.floor(r() * STATS[sport].length)];
      const lo = Math.max(2000, st.from || 0);
      const year = lo + Math.floor(r() * (last - lo + 1));
      const data = await getJSON(`data/seasons/${sport}/${year}.json`);
      if (!data) continue;
      const picks = choose(r, data, st);
      if (!picks) continue;
      const byId = Object.fromEntries((teams[sport] || []).map((t) => [t.id, t]));
      return {
        sport,
        title: st.name,
        sub: `${seasonName(sport, year)} ${LEAGUE[sport]} season`,
        unit: st.unit,
        source: "ESPN season stats",
        items: picks.map((a) => {
          const ts = a.t.map((id) => byId[id]).filter(Boolean).map((t) => then(sport, t, year));
          return { name: a.n, value: value(data, a, st), img: headshot(sport, a), team: ts.map((t) => t.abbr).join(" / "), logo: ts[ts.length - 1]?.logo || "" };
        }),
      };
    }
    return null;
  }

  // ---------- Progress ----------
  const KEY = "kb-locked";
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || { days: {} }; } catch { return { days: {} }; } };
  const S = load();
  const save = () => localStorage.setItem(KEY, JSON.stringify(S));
  function streak() {
    let d = today(), n = 0;
    if (!S.days[d]?.done) d = addDays(d, -1);
    while (S.days[d]?.done) { n++; d = addDays(d, -1); }
    return n;
  }

  const rankOf = (items) => {
    const order = items.map((x, i) => i).sort((a, b) => items[b].value - items[a].value);
    const rank = []; order.forEach((idx, slot) => { rank[idx] = slot; });
    return rank; // rank[itemIndex] = correct slot
  };
  const square = (off) => (off === 0 ? "🟩" : off === 1 ? "🟨" : "⬛");
  // slots[s] = item index placed in slot s
  const squares = (p, slots) => { const rank = rankOf(p.items); return slots.map((idx, s) => square(Math.abs(rank[idx] - s))); };

  function kbLocked() {
    const root = document.getElementById("locked");
    let key = /^#\d{4}-\d\d-\d\d$/.test(location.hash) ? location.hash.slice(1) : today();
    if (key < EPOCH || key > today()) key = today();

    async function open(k) {
      key = k;
      root.innerHTML = `<p class="li-wait">Loading today's puzzle…</p>`;
      const p = await build(key);
      if (!p) { root.innerHTML = `<p class="li-wait">Couldn't load this puzzle. Try again in a bit.</p>`; return; }
      const rec = S.days[key];
      if (rec?.done) return finished(p, rec.slots, false);
      play(p, rec?.slots || Array(SIZE).fill(null));
    }

    const head = (p) => `
      <div class="li-head">
        <div class="li-kick">Locked In #${dayNo(key)} · ${esc(pretty(key))}</div>
        <h1>${esc(p.title)}</h1>
        <div class="li-sub">${esc(p.sub)} · <b>1 = most</b></div>
      </div>`;
    const face = (x, cls = "") => `<span class="li-face ${cls}">${x.img ? `<img src="${esc(x.img)}" alt="" loading="lazy" onerror="this.remove()">` : ""}<i>${esc(x.name.split(" ").map((w) => w[0]).slice(0, 2).join(""))}</i></span>`;
    const meta = (x) => (x.team ? `<small>${x.logo ? `<img src="${esc(x.logo)}" alt="">` : ""}${esc(x.team)}</small>` : "");

    function play(p, slots) {
      const placed = slots.filter((s) => s != null).length;
      if (placed === SIZE) return finished(p, slots, true);
      const next = placed; // items come in reveal order
      const x = p.items[next];
      root.innerHTML = `${head(p)}
        <div class="li-up" aria-live="polite">
          ${face(x, "big")}
          <div class="li-up-t"><div class="li-n">${next + 1} of ${SIZE}</div><div class="li-name">${esc(x.name)}</div>${meta(x)}</div>
        </div>
        <p class="li-hint">Tap a slot to lock ${esc(x.name.split(" ").slice(-1)[0])} in. You can't move it after.</p>
        <ol class="li-slots">${slots.map((idx, s) => idx == null
          ? `<li><button class="li-slot open" data-s="${s}"><b>${s + 1}</b><span>Lock in here</span></button></li>`
          : `<li><div class="li-slot taken"><b>${s + 1}</b>${face(p.items[idx])}<span>${esc(p.items[idx].name)}</span><em aria-label="locked">🔒</em></div></li>`).join("")}</ol>
        <p class="li-foot">${esc(p.items.length)} players, one at a time. Same puzzle for everyone today.</p>`;
      root.querySelectorAll("[data-s]").forEach((b) => b.addEventListener("click", () => {
        const s = +b.dataset.s;
        slots[s] = next;
        S.days[key] = { slots }; save();
        b.closest("li").classList.add("just");
        setTimeout(() => play(p, slots), 180);
      }));
    }

    function finished(p, slots, animate) {
      const rank = rankOf(p.items);
      const sq = squares(p, slots);
      if (!S.days[key]?.done) { S.days[key] = { slots, done: true, greens: sq.filter((q) => q === "🟩").length }; save(); }
      const correct = p.items.map((x, i) => i).sort((a, b) => p.items[b].value - p.items[a].value);
      const greens = sq.filter((q) => q === "🟩").length;
      const text = `Locked In #${dayNo(key)} · ${p.title}\n${sq.join("")}\nknowball.wiki/locked.html`;
      root.innerHTML = `${head(p)}
        <ol class="li-slots done${animate ? "" : " still"}">${slots.map((idx, s) => {
          const x = p.items[idx], off = Math.abs(rank[idx] - s), right = p.items[correct[s]];
          return `<li class="li-res ${off === 0 ? "g" : off === 1 ? "y" : "x"}" style="--d:${animate ? s * 0.55 : 0}s">
            <div class="li-slot"><b>${s + 1}</b>${face(x)}<span>${esc(x.name)}<small>${fmt(x.value)} ${esc(p.unit)} · really #${rank[idx] + 1}</small></span><em>${sq[s]}</em></div>
            ${off ? `<div class="li-right">#${s + 1} was ${esc(right.name)}, ${fmt(right.value)}</div>` : ""}
          </li>`;
        }).join("")}</ol>
        <div class="li-score${animate ? "" : " still"}" style="--d:${animate ? SIZE * 0.55 : 0}s">
          <div class="li-sq">${sq.join("")}</div>
          <p><b>${greens} of ${SIZE}</b> exact${greens === SIZE ? ". Perfect." : ""} · <b>${streak()}</b> day streak</p>
          <div class="li-btns"><button class="go" data-share>Share result</button>${key !== today() ? `<button class="ghost" data-today>Today's puzzle</button>` : ""}</div>
          <p class="li-src">Source: ${esc(p.source)}. Next puzzle at midnight.</p>
        </div>
        ${past()}`;
      root.querySelector("[data-share]").addEventListener("click", async (e) => {
        try {
          if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ text });
          else { await navigator.clipboard.writeText(text); e.target.textContent = "Copied"; }
        } catch { /* closed the share sheet */ }
      });
      root.querySelector("[data-today]")?.addEventListener("click", () => { history.replaceState(null, "", location.pathname); open(today()); });
      wirePast();
    }

    // Missed days can still be played once each.
    function past() {
      const days = [];
      for (let k = 1; k <= 14; k++) { const d = addDays(today(), -k); if (d < EPOCH) break; days.push(d); }
      if (!days.length) return "";
      return `<h2 class="li-h2">Past puzzles</h2><div class="li-past">${days.map((d) => {
        const r = S.days[d];
        return `<button data-day="${d}"><span>#${dayNo(d)}</span><small>${esc(parse(d).toLocaleDateString(undefined, { month: "short", day: "numeric" }))}</small><b>${r?.done ? `${r.greens}/${SIZE}` : "Play"}</b></button>`;
      }).join("")}</div>`;
    }
    function wirePast() {
      root.querySelectorAll("[data-day]").forEach((b) => b.addEventListener("click", () => {
        history.replaceState(null, "", `#${b.dataset.day}`); window.scrollTo(0, 0); open(b.dataset.day);
      }));
    }

    open(key);
  }

  window.kbLocked = kbLocked;
})();
