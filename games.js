// Fill-in-the-blank game: kbGame() deals five cards, each one of three kinds:
//   college  "Campus Call": a player and team, you fill in where they went to college.
//   who      "Who's That": team, season, position, college and a stat line; the photo starts blurred.
//   leader   "Stat Title": "____ was the 2018 AL HR leader."
// Everyone gets the same five cards each day; "New set" deals a fresh random five.
(() => {
  const NAMES = { college: "Name the college", who: "Name the player", leader: "Name the stat leader" };
  const LEAGUE = { nba: "NBA", nfl: "NFL", mlb: "MLB" };
  const ROUNDS = 5, TRIES = 3;
  const FIRST = { college: 2006, who: 2008, leader: 2000 };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });

  // Seeded random numbers, so a given day deals the same rounds to everyone.
  function rng(seed) {
    let h = 1779033703 ^ seed.length;
    for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    return () => {
      h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909);
      return ((h ^= h >>> 16) >>> 0) / 4294967296;
    };
  }
  const pick = (r, list) => list[Math.floor(r() * list.length)];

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

  // The players people have heard of: each season's leaders in the counting stats.
  function notable(sport, data) {
    const top = (cat, label, n, last) => data.athletes.filter((a) => a.t?.length && col(data, a, cat, label, last) > 0)
      .sort((x, y) => col(data, y, cat, label, last) - col(data, x, cat, label, last)).slice(0, n);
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
    "3B": "third baseman", SS_: "shortstop", LF: "left fielder", CF: "center fielder", RF: "right fielder", OF: "outfielder", DH: "designated hitter" };
  const posName = (sport, p) => (sport === "mlb" && p === "SS" ? "shortstop" : POS[p] || p || "player");

  // ---------- Dealing rounds ----------
  const TYPES = ["college", "who", "leader"];
  async function deal(leagues, seed) {
    const r = rng(seed);
    const [teams, names, ...rest] = await Promise.all([getJSON("data/teams.json"), getJSON("data/colleges/_names.json"),
      ...leagues.flatMap((s) => [getJSON(`data/colleges/${s}.json`), getJSON(`data/leaders/${s}.json`)])]);
    const colleges = {}, leaders = {};
    leagues.forEach((s, i) => { colleges[s] = rest[i * 2] || {}; leaders[s] = rest[i * 2 + 1] || {}; });
    const collegeList = [...new Set(Object.values(names || {}).filter(Boolean))].sort();
    const collegeIds = {};
    for (const [id, n] of Object.entries(names || {})) if (n && !collegeIds[n]) collegeIds[n] = id;
    const now = new Date().getFullYear();
    const rounds = [], used = new Set();
    // Every kind shows up at least once in five, in a different order each day.
    const order = [...TYPES, ...TYPES].map((t) => [r(), t]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
    for (let tries = 0; rounds.length < ROUNDS && tries < 60; tries++) {
      const sport = leagues[rounds.length % leagues.length];
      const mode = order[rounds.length];
      const season = FIRST[mode] + Math.floor(r() * (now - FIRST[mode]));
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
        let pool = notable(sport, data);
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
    }
    return rounds;
  }

  // ---------- Drawing ----------
  function blanks(answer) {
    return `<span class="blank" aria-label="${answer.length} letters">${answer.split(" ").map((w) => `<span class="w">${[...w].map((c) => (/[a-z0-9]/i.test(c) ? "<i></i>" : `<i class="p">${esc(c)}</i>`)).join("")}</span>`).join("")}</span>`;
  }

  function prompt(mode, q, misses, done) {
    const team = `<span class="tm">${q.team.logo ? `<img src="${esc(q.team.logo)}" alt="">` : ""}${esc(seasonName(q.sport, q.season))} ${esc(q.team.name || "")}</span>`;
    const ans = done ? `<span class="ans">${esc(q.answer)}</span>` : blanks(q.answer);
    if (mode === "college") {
      return `<p class="q"><b>${esc(q.name)}</b>, ${esc(posName(q.sport, q.pos))} for the ${team}, played college ball at ${ans}.</p>`;
    }
    if (mode === "who") {
      return `<p class="q">${ans} played ${esc(posName(q.sport, q.pos))} for the ${team}.</p>`;
    }
    const t = /^(AL|NL) /.test(q.title) ? q.title : `${LEAGUE[q.sport]} ${q.title.charAt(0).toLowerCase()}${q.title.slice(1)}`;
    const yr = esc(seasonName(q.sport, q.season));
    return /title$/.test(t) ? `<p class="q">${ans} won the ${yr} <b>${esc(t)}</b>.</p>` : `<p class="q">${ans} was the ${yr} <b>${esc(t)}</b>.</p>`;
  }

  // Clues get more generous with each miss.
  function clues(mode, q, misses, done) {
    const show = (n) => done || misses >= n;
    const college = q.college ? `<div class="clue"><small>College</small>${kbCollegeHTML({ id: q.collegeId, name: q.college }, "sm")}</div>` : `<div class="clue"><small>College</small><b>None on record</b></div>`;
    const line = `<div class="clue"><small>${esc(seasonName(q.sport, q.season))} season</small><b>${esc(q.line)}</b></div>`;
    const letter = (s) => `<div class="clue"><small>Starts with</small><b>${esc(s[0])}</b></div>`;
    if (mode === "college") {
      return [line, show(1) && letter(q.college), show(2) && `<div class="clue"><small>Letters</small><b>${q.college.replace(/[^A-Za-z]/g, "").length}</b></div>`].filter(Boolean).join("");
    }
    if (mode === "who") {
      return [line, college, show(1) && `<div class="clue"><small>Initials</small><b>${esc(q.name.split(" ").map((w) => w[0]).join(". "))}.</b></div>`].filter(Boolean).join("");
    }
    return [show(0) && line, show(1) && `<div class="clue"><small>Team</small><b>${esc(q.team.name || "")}</b></div>`, show(2) && college].filter(Boolean).join("");
  }

  function photo(mode, q, misses, done) {
    if (!q.photo) return "";
    const blur = done ? 0 : mode === "who" ? [22, 12, 5][misses] ?? 0 : mode === "leader" ? (misses >= 2 ? 6 : null) : 0;
    if (blur == null) return `<div class="ph hidden"><span>?</span></div>`;
    return `<div class="ph${q.sport === "mlb" ? " mlb" : ""}"><img src="${esc(q.photo)}" alt="" style="filter: blur(${blur}px)${blur ? " brightness(.8)" : ""}"></div>`;
  }

  window.kbGame = function () {
    const root = document.getElementById("game");
    const store = "kb-game";
    const state = { leagues: JSON.parse(localStorage.getItem("kb-game-leagues") || '["nba","nfl","mlb"]'), seed: "", rounds: [], i: 0, misses: 0, results: [], guesses: [] };

    async function start(practice) {
      state.seed = practice ? `${Math.random()}` : `${today}-mix-${state.leagues.join("")}`;
      state.practice = practice;
      root.innerHTML = `<div class="spin"></div>`;
      const saved = !practice && JSON.parse(localStorage.getItem(store) || "null");
      state.rounds = await deal(state.leagues, state.seed);
      Object.assign(state, saved?.seed === state.seed ? { i: saved.i, results: saved.results, misses: 0, guesses: [] } : { i: 0, results: [], misses: 0, guesses: [] });
      draw();
    }

    function save() {
      if (!state.practice) localStorage.setItem(store, JSON.stringify({ seed: state.seed, i: state.i, results: state.results }));
    }

    function draw() {
      if (!state.rounds.length) { root.innerHTML = `<p class="note">Couldn't deal a game right now. Try again in a moment.</p>`; return; }
      if (state.i >= state.rounds.length) return finish();
      const q = state.rounds[state.i];
      const done = state.results[state.i] != null;
      root.style.setProperty("--team", q.team.color ? `#${q.team.color}` : "#ff5a1f");
      root.innerHTML = `
        <div class="progress">${state.rounds.map((_, k) => `<span class="${k === state.i ? "on " : ""}${["", "s0", "s1", "s2", "s3"][(state.results[k] ?? -1) + 1]}"></span>`).join("")}<em>${state.i + 1} / ${state.rounds.length} · ${LEAGUE[q.sport]} · ${NAMES[q.type]}</em></div>
        <div class="card">
          ${photo(q.type, q, state.misses, done)}
          <div class="body">
            ${prompt(q.type, q, state.misses, done)}
            <div class="clues">${clues(q.type, q, state.misses, done)}</div>
            ${done ? `<p class="verdict ${state.results[state.i] ? "good" : "bad"}">${state.results[state.i] ? ["", "Got it on the last try.", "Got it on the second try.", "Got it first try."][state.results[state.i]] : `The answer was ${esc(q.answer)}.`}</p>
              <div class="row"><button class="go" data-next>${state.i + 1 < state.rounds.length ? "Next →" : "See score"}</button><button class="ghost" data-open>Open ${esc(q.name.split(" ").slice(-1)[0])}'s profile</button></div>`
            : `<form class="guess" autocomplete="off"><div class="field"><input name="g" placeholder="${q.type === "college" ? "Type a college" : "Type a player"}" aria-label="Your answer" autofocus><div class="sug" hidden></div></div>
                <button class="go">Guess</button></form>
                <div class="tries">${state.guesses.map((g) => `<span>✕ ${esc(g)}</span>`).join("")}<em>${TRIES - state.misses} ${TRIES - state.misses === 1 ? "try" : "tries"} left</em> <button type="button" class="link" data-give>Give up</button></div>`}
          </div>
        </div>`;
      const form = root.querySelector(".guess");
      if (form) suggest(form, q.options);
      root.querySelector("input")?.focus();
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
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const g = input.value.trim();
        if (!g) return;
        guess(g);
      });
    }

    function guess(g) {
      const q = state.rounds[state.i];
      if (norm(g) === norm(q.answer)) { state.results[state.i] = TRIES - state.misses; }
      else {
        state.misses++; state.guesses.push(g);
        if (state.misses >= TRIES) state.results[state.i] = 0;
      }
      save(); draw();
      if (state.results[state.i] == null) root.querySelector(".card").animate([{ transform: "translateX(0)" }, { transform: "translateX(-8px)" }, { transform: "translateX(8px)" }, { transform: "translateX(0)" }], { duration: 260 });
    }

    function finish() {
      const score = state.results.reduce((a, b) => a + (b || 0), 0), max = state.rounds.length * TRIES;
      const squares = state.results.map((x) => ["⬛", "🟥", "🟨", "🟩"][x || 0]).join("");
      const text = `Know Ball ${state.practice ? "(practice)" : today}\n${squares} ${score}/${max}\nknowball.wiki`;
      root.style.setProperty("--team", "#ff5a1f");
      root.innerHTML = `<div class="card end"><div class="body">
        <p class="big">${score}<small>/${max}</small></p><p class="sq">${squares}</p>
        <p class="note">${score >= 13 ? "You know ball." : score >= 9 ? "Solid. Not bad at all." : score >= 5 ? "Some of these were tough." : "Rough one. Tomorrow's another day."}</p>
        <div class="row"><button class="go" data-share>Copy result</button><button class="ghost" data-new>New set</button></div>
        <div class="recap">${state.rounds.map((q, k) => `<button data-recap="${k}"><img src="${esc(q.photo)}" alt="">${esc(q.name)}<small>${esc(q.answer === q.name ? q.team.name : q.answer)}</small><span>${["⬛", "🟥", "🟨", "🟩"][state.results[k] || 0]}</span></button>`).join("")}</div>
      </div></div>`;
      root.querySelector("[data-share]").onclick = async (e) => {
        try { await navigator.clipboard.writeText(text); e.target.textContent = "Copied"; } catch { e.target.textContent = "Couldn't copy"; }
      };
    }

    root.addEventListener("click", (e) => {
      if (e.target.closest("[data-next]")) { state.i++; state.misses = 0; state.guesses = []; save(); draw(); }
      if (e.target.closest("[data-give]")) { state.results[state.i] = 0; save(); draw(); }
      if (e.target.closest("[data-new]")) start(true);
      const open = e.target.closest("[data-open], [data-recap]");
      if (open) {
        const q = state.rounds[open.dataset.recap ?? state.i];
        kbOpenPlayer({ sport: q.sport, id: q.id, color: q.team.color ? `#${q.team.color}` : undefined, from: open.closest(".card"), preview: { name: q.name, headshot: q.photo } });
      }
    });

    // League chips
    const chips = document.getElementById("leagues");
    const paintChips = () => chips.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", state.leagues.includes(b.dataset.l)));
    chips.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-l]");
      if (!b) return;
      const l = b.dataset.l;
      const next = state.leagues.includes(l) ? state.leagues.filter((x) => x !== l) : [...state.leagues, l].sort((x, y) => "nbanflmlb".indexOf(x) - "nbanflmlb".indexOf(y));
      if (!next.length) return;
      state.leagues = next;
      localStorage.setItem("kb-game-leagues", JSON.stringify(next));
      paintChips(); start(false);
    });
    paintChips();
    document.getElementById("new")?.addEventListener("click", () => start(true));
    start(false);
  };
})();
