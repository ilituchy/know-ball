// Fill-in-the-blank game: kbGame() runs a two-minute round of cards, each one of three kinds:
//   college  a player and team, you fill in where they went to college.
//   who      team, season, position, college and a stat line; the photo starts blurred.
//   leader   "____ was the 2018 AL HR leader."
// A run is two minutes: right answers move straight on, and points go 3/2/1 by try.
(() => {
  const NAMES = { college: "Name the college", who: "Name the player", leader: "Name the stat leader" };
  const LEAGUE = { nba: "NBA", nfl: "NFL", mlb: "MLB" };
  const TRIES = 3;
  const FIRST = { college: 2006, who: 2008, leader: 2000 };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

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
  // Deals cards on demand for a timed run: deal(n) adds n more, never repeating a player in the run.
  function dealer(leagues) {
    const r = Math.random;
    const used = new Set();
    let order = [];
    return (n) => deal(leagues, r, used, n, () => {
      if (!order.length) order = [...TYPES].sort(() => r() - 0.5);
      return order.pop();
    });
  }
  async function deal(leagues, r, used, count, nextType) {
    const [teams, names, ...rest] = await Promise.all([getJSON("data/teams.json"), getJSON("data/colleges/_names.json"),
      ...leagues.flatMap((s) => [getJSON(`data/colleges/${s}.json`), getJSON(`data/leaders/${s}.json`)])]);
    const colleges = {}, leaders = {};
    leagues.forEach((s, i) => { colleges[s] = rest[i * 2] || {}; leaders[s] = rest[i * 2 + 1] || {}; });
    const collegeList = [...new Set(Object.values(names || {}).filter(Boolean))].sort();
    const collegeIds = {};
    for (const [id, n] of Object.entries(names || {})) if (n && !collegeIds[n]) collegeIds[n] = id;
    const now = new Date().getFullYear();
    const rounds = [];
    let mode = nextType();
    for (let tries = 0; rounds.length < count && tries < count * 12; tries++) {
      const sport = pick(r, leagues);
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
      mode = nextType();
    }
    return rounds;
  }

  // ---------- Drawing ----------
  // On the last try, some letters fill in: each word's first letter and about one in three after it.
  function blanks(answer, hint) {
    return `<span class="blank" aria-label="${answer.length} letters">${answer.split(" ").map((w) => `<span class="w">${[...w].map((c, k) =>
      !/[a-z0-9]/i.test(c) ? `<i class="p">${esc(c)}</i>` : hint && (k === 0 || k % 3 === 2) ? `<i class="rv">${esc(c)}</i>` : "<i></i>").join("")}</span>`).join("")}</span>`;
  }

  function prompt(mode, q, misses, done) {
    const team = `<span class="tm">${q.team.logo ? `<img src="${esc(q.team.logo)}" alt="">` : ""}${esc(seasonName(q.sport, q.season))} ${esc(q.team.name || "")}</span>`;
    const ans = done ? `<span class="ans">${esc(q.answer)}</span>` : blanks(q.answer, misses >= 2);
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
    if (!q.photo) return `<div class="ph hidden"><span>?</span></div>`;
    const blur = done ? 0 : mode === "who" ? [22, 12, 5][misses] ?? 0 : mode === "leader" ? (misses >= 2 ? 6 : null) : 0;
    if (blur == null) return `<div class="ph hidden"><span>?</span></div>`;
    return `<div class="ph${q.sport === "mlb" ? " mlb" : ""}"><img src="${esc(q.photo)}" alt="" style="filter: blur(${blur}px)${blur ? " brightness(.8)" : ""}"></div>`;
  }

  const RUN = 120; // seconds
  const POINTS = [3, 2, 1]; // by try

  window.kbGame = function () {
    const root = document.getElementById("game");
    const state = { leagues: JSON.parse(localStorage.getItem("kb-game-leagues") || '["nba","nfl","mlb"]'), deck: [], i: 0, misses: 0, guesses: [], log: [], score: 0, left: RUN, timer: 0, busy: false };
    let deal;
    const best = () => +localStorage.getItem("kb-game-best") || 0;

    function intro() {
      clearInterval(state.timer);
      root.style.setProperty("--team", "#ff5a1f");
      root.innerHTML = `<div class="card end"><div class="body">
        <p class="big">2:00</p>
        <p class="note">Name the player, their college or the stat leader. Three tries a card: 3 points first try, 2 second, 1 third. The third try fills in part of the answer.</p>
        <div class="row"><button class="go big-go" data-start>Start</button></div>
        ${best() ? `<p class="note">Your best: <b>${best()}</b></p>` : ""}
      </div></div>`;
      deal = dealer(state.leagues);
      state.ready = deal(6);
    }

    async function start() {
      root.innerHTML = `<div class="spin"></div>`;
      const first = await state.ready;
      Object.assign(state, { deck: first, i: 0, misses: 0, guesses: [], log: [], score: 0, left: RUN, busy: false });
      if (!state.deck.length) { root.innerHTML = `<p class="note">Couldn't deal cards right now. Try again in a moment.</p>`; return; }
      state.ends = Date.now() + RUN * 1000;
      clearInterval(state.timer);
      state.timer = setInterval(tick, 200);
      draw();
    }

    function tick() {
      state.left = Math.max(0, Math.ceil((state.ends - Date.now()) / 1000));
      const t = root.querySelector(".clock");
      if (t) { t.textContent = clock(state.left); t.classList.toggle("low", state.left <= 15); }
      if (state.left <= 0) finish();
    }
    const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

    // Keep a few cards ahead so the next one is always ready.
    function topUp() {
      if (state.deck.length - state.i < 4 && !state.dealing) {
        state.dealing = deal(5).then((more) => { state.deck.push(...more); state.dealing = null; });
      }
    }

    function draw(flash) {
      const q = state.deck[state.i];
      if (!q) { root.innerHTML = `<div class="spin"></div>`; (state.dealing || Promise.resolve()).then(() => draw()); return; }
      topUp();
      const done = flash === "good" || flash === "bad";
      root.style.setProperty("--team", q.team.color ? `#${q.team.color}` : "#ff5a1f");
      root.innerHTML = `
        <div class="hud"><span class="clock${state.left <= 15 ? " low" : ""}">${clock(state.left)}</span><span class="kind">${LEAGUE[q.sport]} · ${NAMES[q.type]}</span><span class="pts"><b>${state.score}</b> pts</span></div>
        <div class="card${flash ? ` ${flash}` : ""}">
          ${photo(q.type, q, state.misses, done)}
          <div class="body">
            ${prompt(q.type, q, state.misses, done)}
            <div class="clues">${clues(q.type, q, state.misses, done)}</div>
            ${flash === "good" ? `<p class="verdict good">+${POINTS[state.misses]} · ${["First try", "Second try", "Third try"][state.misses]}</p>`
            : flash === "bad" ? `<p class="verdict bad">It was ${esc(q.answer)}.</p>`
            : `<form class="guess" autocomplete="off"><div class="field"><input name="g" placeholder="${q.type === "college" ? "Type a college" : "Type a player"}" aria-label="Your answer"><div class="sug" hidden></div></div>
                <button class="go">Guess</button></form>
                <div class="tries">${state.guesses.map((g) => `<span>✕ ${esc(g)}</span>`).join("")}<em>Try ${state.misses + 1} of ${TRIES} · worth ${POINTS[state.misses]}</em> <button type="button" class="link" data-skip>Skip</button></div>`}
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
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const g = input.value.trim();
        if (g) guess(g);
      });
    }

    function guess(g) {
      if (state.busy || state.left <= 0) return;
      const q = state.deck[state.i];
      if (norm(g) === norm(q.answer)) return settle(POINTS[state.misses], "good");
      state.misses++; state.guesses.push(g);
      if (state.misses >= TRIES) return settle(0, "bad");
      draw();
      root.querySelector(".card").animate([{ transform: "translateX(0)" }, { transform: "translateX(-8px)" }, { transform: "translateX(8px)" }, { transform: "translateX(0)" }], { duration: 260 });
    }

    // Right answers move on quickly; misses stay up a beat longer so you can read the answer.
    function settle(points, flash) {
      const q = state.deck[state.i];
      state.busy = true;
      state.score += points;
      state.log.push({ q, points });
      draw(flash);
      setTimeout(() => {
        if (state.left <= 0) return;
        state.i++; state.misses = 0; state.guesses = []; state.busy = false;
        draw();
      }, flash === "good" ? 650 : 1500);
    }

    function finish() {
      clearInterval(state.timer);
      if (state.finished === state.ends) return;
      state.finished = state.ends;
      const prev = best();
      if (state.score > prev) localStorage.setItem("kb-game-best", state.score);
      const right = state.log.filter((x) => x.points).length;
      const squares = state.log.map((x) => ["⬛", "🟨", "🟧", "🟩"][x.points]).join("");
      const text = `Know Ball · ${state.score} pts in 2:00\n${squares}\nknowball.wiki/game.html`;
      root.style.setProperty("--team", "#ff5a1f");
      root.innerHTML = `<div class="card end"><div class="body">
        <p class="kick2">Time</p>
        <p class="big">${state.score}<small> pts</small></p>
        <p class="sq">${squares}</p>
        <p class="note">${right} right of ${state.log.length} card${state.log.length === 1 ? "" : "s"}${state.score > prev ? (prev ? " · New best!" : "") : prev ? ` · Best: ${prev}` : ""}</p>
        <div class="row"><button class="go" data-start>Play again</button><button class="ghost" data-share>Copy score</button></div>
        <div class="recap">${state.log.map(({ q, points }, k) => `<button data-recap="${k}"><img src="${esc(q.photo)}" alt="">${esc(q.name)}<small>${esc(q.answer === q.name ? q.team.name : q.answer)}</small><span>${points ? `+${points}` : "–"}</span></button>`).join("")}</div>
      </div></div>`;
      root.querySelector("[data-share]").onclick = async (e) => {
        try { await navigator.clipboard.writeText(text); e.target.textContent = "Copied"; } catch { e.target.textContent = "Couldn't copy"; }
      };
      deal = dealer(state.leagues);
      state.ready = deal(6);
    }

    root.addEventListener("click", (e) => {
      if (e.target.closest("[data-start]")) start();
      if (e.target.closest("[data-skip]")) settle(0, "bad");
      const open = e.target.closest("[data-recap]");
      if (open) {
        const q = state.log[open.dataset.recap].q;
        kbOpenPlayer({ sport: q.sport, id: q.id, color: q.team.color ? `#${q.team.color}` : undefined, from: open, preview: { name: q.name, headshot: q.photo } });
      }
    });

    // League chips: change before a run starts.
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
      paintChips(); intro();
    });
    paintChips();
    intro();
  };
})();
