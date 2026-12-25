// Know Ball, the game. Cards come in three kinds:
//   college  a player and team, you fill in where they went to college.
//   who      team, season, position, college and a stat line; the photo starts blurred.
//   leader   "____ was the 2018 AL HR leader."
// Every day has four challenges, one per tier (Rookie, Pro, All-Star, Legend), each in a format
// (Classic, College Night, Blitz…). They come from a seed made of the date, so everyone gets the
// same cards and every past day can be played from the archive. Progress and coins live in this
// browser: a first play of a challenge is free and pays coins, a replay costs coins.
(() => {
  const NAMES = { college: "Name the college", who: "Name the player", leader: "Name the stat leader" };
  const LEAGUE = { nba: "NBA", nfl: "NFL", mlb: "MLB" };
  const ALL = ["nba", "nfl", "mlb"];
  const TYPES = ["college", "who", "leader"];
  // Earliest season per card kind; the harder tiers reach further back.
  const FIRST = { college: 2006, who: 2008, leader: 2000 };
  const FIRST_OLD = { college: 2000, who: 2003, leader: 1996 };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

  // ---------- Seeds ----------
  const hash = (s) => { let h = 1779033703 ^ s.length; for (let k = 0; k < s.length; k++) { h = Math.imul(h ^ s.charCodeAt(k), 3432918353); h = (h << 13) | (h >>> 19); } return h >>> 0; };
  const seeded = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = (r, list) => list[Math.floor(r() * list.length)];
  const shuffle = (r, list) => { const a = [...list]; for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; } return a; };

  const cache = new Map();
  const getJSON = (path) => {
    if (!cache.has(path)) cache.set(path, fetch(path).then((r) => (r.ok ? r.json() : null)).catch(() => null));
    return cache.get(path);
  };
  const seasonName = (sport, y) => (sport === "nba" ? `${y - 1}-${String(y).slice(2)}` : String(y));
  const headshot = (sport, a) => (a.h === 1 ? `https://a.espncdn.com/i/headshots/${sport}/players/full/${a.i}.png` : a.h || "");

  function col(data, a, cat, label, last = false) {
    const labels = data.labels[cat] || [];
    const i = last ? labels.lastIndexOf(label) : labels.indexOf(label);
    const v = a.s?.[cat]?.[i];
    return v == null ? null : parseFloat(String(v).replace(/,/g, ""));
  }

  // Each season's leaders in the counting stats. depth [a, b] takes from a× to b× of the usual list:
  // [0, 1] is the usual names, [0, .4] the stars, [1, 4] the deep cuts below them.
  function notable(sport, data, depth = [0, 1]) {
    const top = (cat, label, n, last) => data.athletes.filter((a) => a.t?.length && col(data, a, cat, label, last) > 0)
      .sort((x, y) => col(data, y, cat, label, last) - col(data, x, cat, label, last)).slice(Math.floor(n * depth[0]), Math.ceil(n * depth[1]));
    const lists = sport === "nba" ? [top("offensive", "PTS", 60, true)]
      : sport === "nfl" ? [top("passing", "YDS", 18), top("rushing", "YDS", 22), top("receiving", "YDS", 30), top("defensive", "SACK", 10)]
      : [top("batting", "H", 45), top("pitching", "K", 25)];
    const seen = new Set();
    return lists.flat().filter((a) => !seen.has(a.i) && seen.add(a.i));
  }

  function statLine(sport, data, a) {
    const f = (v, d = 0) => (v == null || Number.isNaN(v) ? "–" : v.toFixed(d));
    if (sport === "nba") {
      return `${f(col(data, a, "offensive", "PTS"), 1)} PTS · ${f(col(data, a, "general", "REB", true), 1)} REB · ${f(col(data, a, "offensive", "AST"), 1)} AST`;
    }
    if (sport === "nfl") {
      if (col(data, a, "passing", "YDS") > 500) return `${f(col(data, a, "passing", "YDS"))} pass yds · ${f(col(data, a, "passing", "TD"))} TD · ${f(col(data, a, "passing", "INT"))} INT`;
      if (col(data, a, "rushing", "YDS") > 300) return `${f(col(data, a, "rushing", "YDS"))} rush yds · ${f(col(data, a, "rushing", "TD"))} TD`;
      if (col(data, a, "receiving", "YDS") > 100) return `${f(col(data, a, "receiving", "REC"))} rec · ${f(col(data, a, "receiving", "YDS"))} yds · ${f(col(data, a, "receiving", "TD"))} TD`;
      return `${f(col(data, a, "defensive", "TOT"))} tackles · ${f(col(data, a, "defensive", "SACK"), 1)} sacks`;
    }
    if (col(data, a, "batting", "AB") > 100) return `${String(a.s.batting[data.labels.batting.indexOf("AVG")])} AVG · ${f(col(data, a, "batting", "HR"))} HR · ${f(col(data, a, "batting", "RBI"))} RBI`;
    return `${f(col(data, a, "pitching", "W"))}-${f(col(data, a, "pitching", "L"))} · ${String(a.s.pitching?.[data.labels.pitching.indexOf("ERA")] ?? "–")} ERA · ${f(col(data, a, "pitching", "K"))} K`;
  }

  const POS = { G: "guard", F: "forward", C: "center", PG: "point guard", SG: "shooting guard", SF: "small forward", PF: "power forward", QB: "quarterback", RB: "running back",
    WR: "wide receiver", TE: "tight end", FB: "fullback", DE: "defensive end", DT: "defensive tackle", LB: "linebacker", OLB: "linebacker", ILB: "linebacker", MLB: "linebacker",
    CB: "cornerback", S: "safety", FS: "safety", SS: "safety", SP: "starting pitcher", RP: "relief pitcher", P: "pitcher", "1B": "first baseman", "2B": "second baseman",
    "3B": "third baseman", LF: "left fielder", CF: "center fielder", RF: "right fielder", OF: "outfielder", DH: "designated hitter" };
  const aOrAn = (w) => (/^[aeiou]/i.test(w) ? "an" : "a");
  const posName = (sport, p) => (sport === "mlb" && p === "SS" ? "shortstop" : POS[p] || p || "player");

  // ---------- Tiers and formats ----------
  // boost: clues start as if you'd already missed that many times. fill: letters fill in once clues are at their fullest.
  const TIERS = [
    { id: "rookie", name: "Rookie", mult: 1, color: "#3ecf8e", tries: 3, boost: 1, fill: true, depth: [0, 0.4], recent: 10, blurb: "Stars from the last ten years, with a head start on clues." },
    { id: "pro", name: "Pro", mult: 2, color: "#4aa3ff", tries: 3, boost: 0, fill: true, depth: [0, 1], blurb: "The usual names. The third try fills in letters." },
    { id: "allstar", name: "All-Star", mult: 3, color: "#b57bff", tries: 3, boost: 0, fill: false, depth: [0, 2], old: true, blurb: "Deeper rosters, older seasons, no letters filled in." },
    { id: "legend", name: "Legend", mult: 5, color: "#f2c94c", tries: 2, boost: 0, fill: false, depth: [1, 4], old: true, blurb: "Deep cuts back to the '90s. Two tries a card." },
  ];
  const TIER = Object.fromEntries(TIERS.map((t) => [t.id, t]));
  const FORMATS = {
    classic: { name: "Classic", kinds: TYPES, cards: 10, secs: 120, blurb: "Ten cards of every kind in two minutes." },
    college: { name: "College Night", kinds: ["college"], cards: 10, secs: 120, blurb: "Ten players. Where did they play college ball?" },
    who: { name: "Who's That", kinds: ["who"], cards: 10, secs: 120, blurb: "Ten season lines. Name the player behind each one." },
    leader: { name: "Stat Sheet", kinds: ["leader"], cards: 10, secs: 120, blurb: "Ten league leaders. Name who led." },
    blitz: { name: "Blitz", kinds: TYPES, cards: 0, secs: 60, blurb: "One minute. As many cards as you can." },
    sudden: { name: "Sudden Death", kinds: TYPES, cards: 0, secs: 0, sudden: true, blurb: "No clock. Keep going until you miss a card." },
  };
  const POINTS = [3, 2, 1];
  const replayCost = (tier) => 25 * tier.mult;
  const SWEEP = 50; // bonus for finishing all four of a day
  const WELCOME = 100;

  // Days: #1 is EPOCH. Dates are the player's local calendar day.
  const EPOCH = "2026-10-01";
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const parse = (key) => { const [y, m, d] = key.split("-").map(Number); return new Date(y, m - 1, d); };
  const dayNo = (key) => Math.round((parse(key) - parse(EPOCH)) / 864e5) + 1;
  const addDays = (key, n) => { const d = parse(key); d.setDate(d.getDate() + n); return ymd(d); };
  const today = () => ymd(new Date());
  const pretty = (key, opts = { weekday: "short", month: "short", day: "numeric" }) => parse(key).toLocaleDateString(undefined, opts);

  // The newest season that was over by this date. Daily data refreshes only touch the season in
  // progress, so finished seasons keep a day's cards the same forever.
  function lastSeason(sport, key) {
    const d = parse(key), y = d.getFullYear(), m = d.getMonth() + 1;
    if (sport === "nba") return m >= 7 ? y : y - 1;
    if (sport === "nfl") return m >= 3 ? y - 1 : y - 2;
    return m >= 11 ? y : y - 1;
  }
  function seasons(sport, kind, tier, era, key) {
    const last = lastSeason(sport, key);
    let lo = (tier.old ? FIRST_OLD : FIRST)[kind], hi = last;
    if (tier.recent) lo = Math.max(lo, last - tier.recent + 1);
    if (era) { lo = Math.max(lo, era); hi = Math.min(hi, era + 9); }
    return [lo, hi];
  }

  function challengesFor(key) {
    const r = seeded(hash(`know-ball:${key}`));
    const formats = shuffle(r, Object.keys(FORMATS));
    return TIERS.map((tier, k) => {
      const format = FORMATS[formats[k]];
      const lr = r();
      const leagues = lr < 0.55 ? ALL : [["nba"], ["nfl"], ["mlb"]][Math.min(2, Math.floor((lr - 0.55) / 0.15))];
      const er = r();
      let era = er < 0.3 ? [2000, 2010, 2020][Math.floor(er / 0.1)] : null;
      if (era && !leagues.every((s) => format.kinds.every((kind) => { const [lo, hi] = seasons(s, kind, tier, era, key); return hi - lo >= 2; }))) era = null;
      return { id: `${key}/${tier.id}`, key, tier, fkey: formats[k], format, leagues, era };
    });
  }
  const findChallenge = (id) => { const [key, t] = String(id).split("/"); return /^\d{4}-\d\d-\d\d$/.test(key) && TIER[t] ? challengesFor(key).find((c) => c.tier.id === t) : null; };
  const detail = (c) => [c.leagues.length === 3 ? "All leagues" : LEAGUE[c.leagues[0]], c.era ? `${c.era}s` : "",
    c.format.cards ? `${c.format.cards} cards` : c.format.sudden ? "One miss ends it" : "Endless",
    c.format.secs ? `${Math.floor(c.format.secs / 60)}:${String(c.format.secs % 60).padStart(2, "0")}` : "No clock"].filter(Boolean).join(" · ");

  // ---------- Dealing ----------
  // A dealer hands out cards on demand, never repeating a player in a run. Calls run one after
  // another, so with a seeded r the same challenge deals the same cards in the same order.
  function dealer({ leagues, kinds = TYPES, tier = TIER.pro, era = null, key = today(), r = Math.random }) {
    const used = new Set();
    let order = [];
    const nextType = () => { if (!order.length) order = shuffle(r, kinds); return order.pop(); };
    let chain = Promise.resolve();
    return (n) => (chain = chain.then(() => deal({ leagues, tier, era, key, r, used, count: n, nextType })));
  }
  async function deal({ leagues, tier, era, key, r, used, count, nextType }) {
    const [teams, names, ...rest] = await Promise.all([getJSON("data/teams.json"), getJSON("data/colleges/_names.json"),
      ...leagues.flatMap((s) => [getJSON(`data/colleges/${s}.json`), getJSON(`data/leaders/${s}.json`)])]);
    const colleges = {}, leaders = {};
    leagues.forEach((s, i) => { colleges[s] = rest[i * 2] || {}; leaders[s] = rest[i * 2 + 1] || {}; });
    const collegeList = [...new Set(Object.values(names || {}).filter(Boolean))].sort();
    const collegeIds = {};
    for (const [id, n] of Object.entries(names || {})) if (n && !collegeIds[n]) collegeIds[n] = id;
    const rounds = [];
    let mode = nextType();
    for (let tries = 0; rounds.length < count && tries < count * 15; tries++) {
      const sport = pick(r, leagues);
      const [lo, hi] = seasons(sport, mode, tier, era, key);
      const season = lo + Math.floor(r() * (hi - lo + 1));
      const data = await getJSON(`data/seasons/${sport}/${season}.json`);
      if (!data) continue;
      let a, title = null;
      if (mode === "leader") {
        const titles = Object.entries(leaders[sport]).flatMap(([pid, list]) => list.filter(([y]) => y === season).map(([, t]) => [pid, t]));
        if (!titles.length) continue;
        const [pid, t] = pick(r, titles);
        a = data.athletes.find((x) => x.i === pid);
        title = t;
      } else {
        let pool = notable(sport, data, tier.depth);
        if (mode === "college") pool = pool.filter((x) => colleges[sport][x.i]);
        a = pick(r, pool);
      }
      if (!a || used.has(a.i) || !a.t?.length) continue;
      used.add(a.i);
      const team = (teams[sport] || []).find((t) => t.id === a.t[a.t.length - 1]) || {};
      const college = colleges[sport][a.i] || "";
      rounds.push({
        type: mode, sport, season, title, team, college, collegeId: collegeIds[college],
        id: a.i, name: a.n, pos: a.p, photo: headshot(sport, a), line: statLine(sport, data, a),
        answer: mode === "college" ? college : a.n,
        options: mode === "college" ? collegeList : [...new Set(data.athletes.map((x) => x.n))].sort(),
      });
      mode = nextType();
    }
    return rounds;
  }

  // ---------- Drawing a card ----------
  function blanks(answer, hint) {
    return `<span class="blank" aria-label="${answer.length} letters">${answer.split(" ").map((w) => `<span class="w">${[...w].map((c, k) =>
      !/[a-z0-9]/i.test(c) ? `<i class="p">${esc(c)}</i>` : hint && (k === 0 || k % 3 === 2) ? `<i class="rv">${esc(c)}</i>` : "<i></i>").join("")}</span>`).join("")}</span>`;
  }

  function prompt(q, hint, done) {
    const team = `<span class="tm">${q.team.logo ? `<img src="${esc(q.team.logo)}" alt="">` : ""}${esc(seasonName(q.sport, q.season))} ${esc(q.team.name || "")}</span>`;
    const ans = done ? `<span class="ans">${esc(q.answer)}</span>` : blanks(q.answer, hint);
    if (q.type === "college") return `<p class="q"><b>${esc(q.name)}</b>, ${esc(posName(q.sport, q.pos))} for the ${team}, played college ball at ${ans}.</p>`;
    if (q.type === "who") return `<p class="q">${ans} ${q.sport === "mlb" ? `was ${aOrAn(posName(q.sport, q.pos))}` : "played"} ${esc(posName(q.sport, q.pos))} for the ${team}.</p>`;
    const t = /^(AL|NL) /.test(q.title) ? q.title : `${LEAGUE[q.sport]} ${q.title.charAt(0).toLowerCase()}${q.title.slice(1)}`;
    const yr = esc(seasonName(q.sport, q.season));
    return /title$/.test(t) ? `<p class="q">${ans} won the ${yr} <b>${esc(t)}</b>.</p>` : `<p class="q">${ans} was the ${yr} <b>${esc(t)}</b>.</p>`;
  }

  // Clues get more generous with each miss (m counts misses plus the tier's head start).
  function clues(q, m, done) {
    const show = (n) => done || m >= n;
    const college = q.college ? `<div class="clue"><small>College</small>${kbCollegeHTML({ id: q.collegeId, name: q.college }, "sm")}</div>` : `<div class="clue"><small>College</small><b>None on record</b></div>`;
    const line = `<div class="clue"><small>${esc(seasonName(q.sport, q.season))} season</small><b>${esc(q.line)}</b></div>`;
    const letter = (s) => `<div class="clue"><small>Starts with</small><b>${esc(s[0])}</b></div>`;
    if (q.type === "college") return [line, show(1) && letter(q.college), show(2) && `<div class="clue"><small>Letters</small><b>${q.college.replace(/[^A-Za-z]/g, "").length}</b></div>`].filter(Boolean).join("");
    if (q.type === "who") return [line, college, show(1) && `<div class="clue"><small>Initials</small><b>${esc(q.name.split(" ").map((w) => w[0]).join(". "))}.</b></div>`].filter(Boolean).join("");
    return [show(0) && line, show(1) && `<div class="clue"><small>Team</small><b>${esc(q.team.name || "")}</b></div>`, show(2) && college].filter(Boolean).join("");
  }

  function photo(q, m, done) {
    if (!q.photo) return `<div class="ph hidden"><span>?</span></div>`;
    const blur = done ? 0 : q.type === "who" ? [22, 12, 5][m] ?? 0 : q.type === "leader" ? (m >= 2 ? 6 : null) : 0;
    if (blur == null) return `<div class="ph hidden"><span>?</span></div>`;
    return `<div class="ph${q.sport === "mlb" ? " mlb" : ""}"><img src="${esc(q.photo)}" alt="" style="filter: blur(${blur}px)${blur ? " brightness(.8)" : ""}"></div>`;
  }

  const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const SQUARE = ["🟩", "🟨", "🟧"];

  // ---------- A run ----------
  // cfg: { deal, first, tier, cards (0 = endless), secs (0 = no clock), sudden, label, onEnd(result), onProgress(score) }
  function run(root, cfg) {
    const tier = cfg.tier;
    const st = { deck: [], i: 0, misses: 0, guesses: [], log: [], score: 0, left: cfg.secs, busy: false, over: false };
    let timer = 0, dealing = null;
    const worth = () => POINTS[st.misses] * tier.mult;

    async function start(first) {
      root.innerHTML = `<div class="spin"></div>`;
      st.deck = await first;
      if (st.over) return;
      if (!st.deck.length) { root.innerHTML = `<p class="note">Couldn't deal cards right now. Try again in a moment.</p>`; return; }
      if (cfg.secs) { st.ends = Date.now() + cfg.secs * 1000; timer = setInterval(tick, 200); }
      draw();
    }
    function tick() {
      st.left = Math.max(0, Math.ceil((st.ends - Date.now()) / 1000));
      const t = root.querySelector(".clock");
      if (t) { t.textContent = clock(st.left); t.classList.toggle("low", st.left <= 10); }
      if (st.left <= 0) finish();
    }
    function topUp() {
      if (cfg.cards || dealing || st.deck.length - st.i >= 4) return;
      dealing = cfg.deal(5).then((more) => { st.deck.push(...more); dealing = null; if (!more.length) st.dry = true; });
    }
    function draw(flash) {
      if (st.over) return;
      const q = st.deck[st.i];
      if (!q) {
        if (cfg.cards || st.dry) return finish();
        root.innerHTML = `<div class="spin"></div>`; topUp(); (dealing || Promise.resolve()).then(() => draw()); return;
      }
      topUp();
      const done = flash === "good" || flash === "bad";
      const m = st.misses + tier.boost;
      const hint = tier.fill && m >= 2;
      const left = cfg.secs ? `<span class="clock${st.left <= 10 ? " low" : ""}">${clock(st.left)}</span>` : `<span class="clock">#${st.i + 1}</span>`;
      const count = cfg.cards ? `Card ${st.i + 1} of ${st.deck.length}` : "";
      root.style.setProperty("--team", q.team.color ? `#${q.team.color}` : tier.color);
      root.innerHTML = `
        <div class="hud">${left}<span class="kind"><em style="color:${tier.color}">${esc(cfg.label)}</em>${LEAGUE[q.sport]} · ${NAMES[q.type]}${count ? ` · ${count}` : ""}</span><span class="pts"><b>${st.score}</b> pts</span></div>
        <div class="card${flash ? ` ${flash}` : ""}">
          ${photo(q, m, done)}
          <div class="body">
            ${prompt(q, hint, done)}
            <div class="clues">${clues(q, m, done)}</div>
            ${flash === "good" ? `<p class="verdict good">+${st.lastPts} · ${["First try", "Second try", "Third try"][st.misses]}${tier.mult > 1 ? ` · ×${tier.mult}` : ""}</p>`
            : flash === "bad" ? `<p class="verdict bad">It was ${esc(q.answer)}.</p>`
            : `<form class="guess" autocomplete="off"><div class="field"><input name="g" placeholder="${q.type === "college" ? "Type a college" : "Type a player"}" aria-label="Your answer"><div class="sug" hidden></div></div>
                <button class="go">Guess</button></form>
                <div class="tries">${st.guesses.map((g) => `<span>✕ ${esc(g)}</span>`).join("")}<em>Try ${st.misses + 1} of ${tier.tries} · worth ${worth()}</em> <button type="button" class="link" data-skip>Skip</button> <button type="button" class="link" data-quit>End run</button></div>`}
          </div>
        </div>`;
      const form = root.querySelector(".guess");
      if (form) { suggest(form, q.options); form.g.focus(); }
    }
    function suggest(form, options) {
      const input = form.g, box = form.querySelector(".sug");
      let sel = -1, list = [];
      const paint = () => { box.innerHTML = list.map((o, k) => `<div class="${k === sel ? "on" : ""}" data-v="${esc(o)}">${esc(o)}</div>`).join(""); box.hidden = !list.length; };
      input.addEventListener("input", () => {
        const v = norm(input.value);
        const rank = (o) => (norm(o) === v ? 0 : norm(o).startsWith(v) ? 1 : 2);
        list = v.length < 2 ? [] : options.filter((o) => norm(o).startsWith(v) || norm(o).split(" ").some((w) => w.startsWith(v)))
          .sort((x, y) => rank(x) - rank(y) || x.length - y.length).slice(0, 7);
        sel = -1; paint();
      });
      input.addEventListener("keydown", (e) => {
        if (box.hidden) return;
        if (e.key === "ArrowDown") { e.preventDefault(); sel = (sel + 1) % list.length; paint(); }
        else if (e.key === "ArrowUp") { e.preventDefault(); sel = (sel + list.length - 1) % list.length; paint(); }
        else if (e.key === "Enter" && sel >= 0) { input.value = list[sel]; }
        else if (e.key === "Escape") box.hidden = true;
      });
      box.addEventListener("mousedown", (e) => { const d = e.target.closest("[data-v]"); if (d) { e.preventDefault(); input.value = d.dataset.v; box.hidden = true; form.requestSubmit(); } });
      form.addEventListener("submit", (e) => { e.preventDefault(); const g = input.value.trim(); if (g) guess(g); });
    }
    function guess(g) {
      if (st.busy || st.over) return;
      const q = st.deck[st.i];
      if (norm(g) === norm(q.answer)) return settle(worth(), "good");
      st.misses++; st.guesses.push(g);
      if (st.misses >= tier.tries) return settle(0, "bad");
      draw();
      root.querySelector(".card").animate([{ transform: "translateX(0)" }, { transform: "translateX(-8px)" }, { transform: "translateX(8px)" }, { transform: "translateX(0)" }], { duration: 260 });
    }
    // Right answers move on quickly; misses stay up a beat longer so you can read the answer.
    function settle(points, flash) {
      if (st.busy || st.over) return;
      const q = st.deck[st.i];
      st.busy = true;
      st.score += points; st.lastPts = points;
      st.log.push({ q, points, tri: points ? st.misses : -1 });
      cfg.onProgress?.(st.score);
      draw(flash);
      setTimeout(() => {
        if (st.over) return;
        if (cfg.sudden && !points) return finish();
        st.i++; st.misses = 0; st.guesses = []; st.busy = false;
        draw();
      }, flash === "good" ? 650 : 1500);
    }
    function finish() {
      if (st.over) return;
      st.over = true;
      clearInterval(timer);
      const squares = st.log.map((x) => (x.tri < 0 ? "⬛" : SQUARE[x.tri])).join("");
      cfg.onEnd({ score: st.score, log: st.log, squares, right: st.log.filter((x) => x.points).length, timeUp: cfg.secs > 0 && st.left <= 0 });
    }
    root.onclick = (e) => {
      if (st.over) return;
      if (e.target.closest("[data-skip]")) settle(0, "bad");
      if (e.target.closest("[data-quit]") && confirm("End this run now? What you've scored so far counts.")) finish();
    };
    start(cfg.first || cfg.deal(cfg.cards || 6));
    return { stop: () => { st.over = true; clearInterval(timer); } };
  }

  // ---------- Saved progress ----------
  // Kept in this browser (localStorage "kb-play"):
  // { coins, runs: { "2026-12-16/pro": { best, first, plays, on, live, cur } }, swept: { "2026-12-16": 1 } }
  const STORE = "kb-play";
  const fresh = () => ({ coins: WELCOME, runs: {}, swept: {} });
  let S;
  try { S = JSON.parse(localStorage.getItem(STORE)) || fresh(); } catch { S = fresh(); }
  S.runs ||= {}; S.swept ||= {};
  if (typeof S.coins !== "number") S.coins = WELCOME;
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(S)); } catch {} };

  // A run counts once it starts: leaving the page partway keeps what you'd scored.
  function settleRun(id, score) {
    const rec = S.runs[id];
    if (!rec) return { coins: 0, sweep: 0, firstTime: false };
    const firstTime = rec.first == null;
    rec.live = false;
    rec.best = Math.max(rec.best || 0, score);
    let coins = 0, sweep = 0;
    if (firstTime) { rec.first = score; coins = score; }
    const key = id.split("/")[0];
    if (!S.swept[key] && TIERS.every((t) => S.runs[`${key}/${t.id}`]?.first != null)) { S.swept[key] = 1; sweep = SWEEP; }
    S.coins += coins + sweep;
    save();
    return { coins, sweep, firstTime };
  }
  for (const [id, rec] of Object.entries(S.runs)) if (rec.live) settleRun(id, rec.cur || 0);

  // Days in a row with at least one of that day's challenges played on the day.
  const streak = () => {
    const played = new Set(Object.entries(S.runs).map(([id, r]) => [id.split("/")[0], r.on]).filter(([k, on]) => k === on).map(([k]) => k));
    let d = today(), n = 0;
    if (!played.has(d)) d = addDays(d, -1);
    while (played.has(d)) { n++; d = addDays(d, -1); }
    return n;
  };

  // ---------- The page ----------
  const coin = (n) => `<span class="coins"><i class="coin"></i>${n}</span>`;

  window.kbGame = function () {
    const hub = document.getElementById("hub"), root = document.getElementById("game");
    let leagues = JSON.parse(localStorage.getItem("kb-game-leagues") || '["nba","nfl","mlb"]');
    let shown = 14, current = null, lobbyC = null;
    const open = new Set();
    const freeBest = () => +localStorage.getItem("kb-game-best") || 0;
    const played = (c) => S.runs[c.id]?.first != null;

    function card(c) {
      const rec = S.runs[c.id];
      const status = played(c)
        ? `<span class="st done"><span><b>${rec.best}</b> pts</span><em>Replay ${coin(replayCost(c.tier))}</em></span>`
        : `<span class="st">Play<em>Free · earns coins</em></span>`;
      return `<button class="ch${played(c) ? " is-done" : ""}" style="--t:${c.tier.color}" data-ch="${c.id}">
        <span class="tier">${c.tier.name}<em>×${c.tier.mult}</em></span>
        <b>${esc(c.format.name)}</b>
        <small>${esc(detail(c))}</small>
        ${status}
      </button>`;
    }
    function dayRow(key) {
      const list = challengesFor(key);
      const n = list.filter(played).length;
      const pts = list.reduce((s, c) => s + (S.runs[c.id]?.best || 0), 0);
      const isOpen = open.has(key);
      return `<div class="day${isOpen ? " open" : ""}">
        <button class="day-h" data-day="${key}" aria-expanded="${isOpen}">
          <span class="dn">#${dayNo(key)}</span><span class="dd">${esc(pretty(key))}</span>
          <span class="pips">${list.map((c) => `<i style="--t:${c.tier.color}" class="${played(c) ? "on" : ""}" title="${c.tier.name}: ${esc(c.format.name)}"></i>`).join("")}</span>
          <span class="dp">${S.swept[key] ? '<b class="swept">Cleared</b> ' : ""}${n ? `${pts} pts` : `<span class="open-me">4 to play</span>`}</span>
        </button>
        ${isOpen ? `<div class="chs">${list.map(card).join("")}</div>` : ""}
      </div>`;
    }

    function showHub() {
      current?.stop(); current = null; lobbyC = null;
      root.innerHTML = ""; root.hidden = true; hub.hidden = false;
      if (location.hash) history.replaceState(null, "", location.pathname);
      const t = today();
      const days = [];
      for (let k = 1; k <= shown; k++) { const d = addDays(t, -k); if (d < EPOCH) break; days.push(d); }
      const more = addDays(t, -shown - 1) >= EPOCH;
      const runs = Object.values(S.runs);
      hub.innerHTML = `
        <div class="hub-top">
          <div><div class="kick">Daily #${dayNo(t)} · ${esc(pretty(t, { weekday: "long", month: "long", day: "numeric" }))}</div><h1>Know Ball</h1></div>
          <div class="wallet" title="Coins: earned the first time you finish a challenge, spent on replays">${coin(S.coins)}<small>coins</small></div>
        </div>
        <div class="stats"><span><b>${streak()}</b> day streak</span><span><b>${runs.filter((r) => r.first != null).length}</b> played</span><span><b>${runs.reduce((s, r) => s + (r.best || 0), 0)}</b> points</span></div>
        <a class="li-promo" href="locked.html"><span><b>Locked In</b><small>New daily game: rank seven players by a stat, one at a time. No take-backs.</small></span><span>Play →</span></a>
        <div class="chs today">${challengesFor(t).map(card).join("")}</div>
        <p class="rules">Harder tiers pay more: a right answer is 3, 2 or 1 points by try, times the tier. Your first play of a challenge is free and pays its score in coins. Replays cost coins and can only raise your best. Finish all four in a day for a ${coin(SWEEP)} bonus.</p>
        <div class="free">
          <div class="free-t"><b>Free play</b><small>Two minutes of Pro cards, no coins on the line.${freeBest() ? ` Your best: ${freeBest()}.` : ""}</small></div>
          <div id="leagues">${ALL.map((l) => `<button data-l="${l}" aria-pressed="${leagues.includes(l)}">${LEAGUE[l]}</button>`).join("")}</div>
          <button class="go" data-free>Play</button>
        </div>
        <h2>Past days</h2>
        <div class="days">${days.map(dayRow).join("")}</div>
        ${more ? `<button class="ghost more" data-more>Show more days</button>` : ""}`;
    }

    // The screen before a challenge: what it is, and the price if it's a replay. Cards start dealing here.
    function lobby(c) {
      current?.stop(); current = null;
      hub.hidden = true; root.hidden = false;
      history.replaceState(null, "", `#${c.id}`);
      window.scrollTo(0, 0);
      const rec = S.runs[c.id];
      const cost = replayCost(c.tier);
      const broke = played(c) && S.coins < cost;
      root.style.setProperty("--team", c.tier.color);
      root.onclick = null;
      root.innerHTML = `<div class="card end lobby" style="--t:${c.tier.color}"><div class="body">
        <button type="button" class="link back" data-hub>← All challenges</button>
        <p class="kick2">${c.key === today() ? "Today" : esc(pretty(c.key))} · #${dayNo(c.key)}</p>
        <p class="tier big-tier">${c.tier.name}<em>×${c.tier.mult}</em></p>
        <h2 class="fmt">${esc(c.format.name)}</h2>
        <p class="meta">${esc(detail(c))}</p>
        <p class="note">${esc(c.format.blurb)} ${esc(c.tier.blurb)}</p>
        <p class="note">${c.tier.tries} tries a card · ${POINTS.slice(0, c.tier.tries).map((p) => p * c.tier.mult).join(" / ")} points by try</p>
        ${played(c) ? `<p class="note">Your best: <b>${rec.best}</b>${rec.plays > 1 ? ` over ${rec.plays} plays` : ""}. A replay can raise it but doesn't pay coins.</p>` : ""}
        <div class="row">${played(c)
          ? `<button class="go big-go" data-begin ${broke ? "disabled" : ""}>Replay for ${coin(cost)}</button>`
          : `<button class="go big-go" data-begin>Start</button>`}</div>
        <p class="note">${broke ? `You have ${coin(S.coins)}. Play a challenge you haven't done yet to earn more.` : `You have ${coin(S.coins)}`}</p>
      </div></div>`;
      c.deal = dealer({ leagues: c.leagues, kinds: c.format.kinds, tier: c.tier, era: c.era, key: c.key, r: seeded(hash(`cards:${c.id}`)) });
      c.first = c.deal(c.format.cards || 6);
      lobbyC = c;
    }

    function begin(c) {
      const rec = S.runs[c.id];
      if (played(c)) {
        const cost = replayCost(c.tier);
        if (S.coins < cost) return;
        S.coins -= cost;
      }
      S.runs[c.id] = { ...(rec || {}), plays: (rec?.plays || 0) + 1, on: rec?.on || today(), live: true, cur: 0 };
      save();
      const label = `${c.tier.name} · ${c.format.name}`;
      current = run(root, {
        deal: c.deal, first: c.first, tier: c.tier, cards: c.format.cards, secs: c.format.secs, sudden: c.format.sudden, label,
        onProgress: (score) => { S.runs[c.id].cur = score; save(); },
        onEnd: (res) => {
          const prevBest = rec?.best || 0;
          const paid = settleRun(c.id, res.score);
          end(res, {
            title: res.timeUp ? "Time" : c.format.sudden && res.log.at(-1)?.points === 0 ? "Out" : "Done",
            line: `${res.right} right of ${res.log.length}${paid.firstTime ? "" : res.score > prevBest ? " · New best!" : ` · Best: ${prevBest}`}`,
            reward: paid.firstTime ? `+${coin(paid.coins)} earned${paid.sweep ? ` · +${coin(paid.sweep)} for clearing the day` : ""}` : "",
            text: `Know Ball #${dayNo(c.key)} · ${label}\n${res.score} pts ${res.squares}\nknowball.wiki/game.html#${c.id}`,
            again: c.id,
          });
        },
      });
    }

    function freePlay() {
      current?.stop();
      hub.hidden = true; root.hidden = false;
      window.scrollTo(0, 0);
      const tier = TIER.pro;
      current = run(root, {
        deal: dealer({ leagues, tier }), tier, cards: 0, secs: 120, label: "Free play",
        onEnd: (res) => {
          const prev = freeBest();
          if (res.score > prev) localStorage.setItem("kb-game-best", res.score);
          end(res, {
            title: res.timeUp ? "Time" : "Done", line: `${res.right} right of ${res.log.length}${res.score > prev ? (prev ? " · New best!" : "") : prev ? ` · Best: ${prev}` : ""}`,
            text: `Know Ball · Free play · ${res.score} pts in 2:00\n${res.squares}\nknowball.wiki/game.html`, free: true,
          });
        },
      });
    }

    function end(res, o) {
      current = null;
      root.style.setProperty("--team", "#ff5a1f");
      root.innerHTML = `<div class="card end"><div class="body">
        <p class="kick2">${esc(o.title)}</p>
        <p class="big">${res.score}<small> pts</small></p>
        <p class="sq">${res.squares}</p>
        <p class="note">${o.line}</p>
        ${o.reward ? `<p class="reward">${o.reward}</p>` : ""}
        <div class="row"><button class="go" data-hub>All challenges</button>${o.free ? `<button class="ghost" data-free>Play again</button>` : `<button class="ghost" data-ch="${o.again}">Replay</button>`}<button class="ghost" data-share>Copy score</button></div>
        <div class="recap">${res.log.map(({ q, points }, k) => `<button data-recap="${k}"><img src="${esc(q.photo)}" alt="">${esc(q.name)}<small>${esc(q.answer === q.name ? q.team.name : q.answer)}</small><span>${points ? `+${points}` : "–"}</span></button>`).join("")}</div>
      </div></div>`;
      root.querySelector("[data-share]").onclick = async (e) => {
        try { await navigator.clipboard.writeText(o.text); e.target.textContent = "Copied"; } catch { e.target.textContent = "Couldn't copy"; }
      };
      root.onclick = (e) => {
        const b = e.target.closest("[data-recap]");
        if (!b) return;
        const q = res.log[b.dataset.recap].q;
        kbOpenPlayer({ sport: q.sport, id: q.id, color: q.team.color ? `#${q.team.color}` : undefined, from: b, preview: { name: q.name, headshot: q.photo } });
      };
    }

    document.addEventListener("click", (e) => {
      const t = e.target;
      if (!hub.contains(t) && !root.contains(t)) return;
      const ch = t.closest("[data-ch]");
      if (ch) { const c = findChallenge(ch.dataset.ch); if (c) lobby(c); return; }
      if (t.closest("[data-begin]")) { if (lobbyC) { const c = lobbyC; lobbyC = null; begin(c); } return; }
      if (t.closest("[data-hub]")) return showHub();
      if (t.closest("[data-free]")) return freePlay();
      if (t.closest("[data-more]")) { shown += 14; return showHub(); }
      const day = t.closest("[data-day]");
      if (day) { const k = day.dataset.day; open.has(k) ? open.delete(k) : open.add(k); return showHub(); }
      const l = t.closest("#leagues button[data-l]")?.dataset.l;
      if (l) {
        const next = leagues.includes(l) ? leagues.filter((x) => x !== l) : ALL.filter((x) => x === l || leagues.includes(x));
        if (!next.length) return;
        leagues = next;
        localStorage.setItem("kb-game-leagues", JSON.stringify(next));
        hub.querySelectorAll("#leagues button").forEach((b) => b.setAttribute("aria-pressed", leagues.includes(b.dataset.l)));
      }
    });

    const fromHash = findChallenge(decodeURIComponent(location.hash.slice(1)));
    if (fromHash && fromHash.key <= today() && fromHash.key >= EPOCH) lobby(fromHash);
    else showHub();
  };
})();
