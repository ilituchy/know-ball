// Scores ticker pinned to the bottom of the page: live games first, then upcoming, then finals, for NBA, NFL and MLB.
(() => {
  const LEAGUES = [["NBA", "basketball/nba"], ["NFL", "football/nfl"], ["MLB", "baseball/mlb"]];
  const ORDER = { in: 0, pre: 1, post: 2 };
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const style = document.createElement("style");
  style.textContent = `
  .tk { position: sticky; bottom: 0; z-index: 50; display: flex; align-items: stretch; height: 44px; background: #0d0f12; border-top: 1px solid #1c1f24; overflow: hidden; }
  .tk-live { flex: none; display: flex; align-items: center; gap: 8px; padding: 0 16px; font: 700 12px Inter; letter-spacing: .14em; text-transform: uppercase; color: #ff3b3b;
    background: #0d0f12; border-right: 1px solid #1c1f24; position: relative; z-index: 1; }
  .tk-live::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: currentColor; }
  .tk-live.on::before { animation: tk-blink 1.4s infinite; }
  .tk-live:not(.on) { color: #8a8f98; }
  @keyframes tk-blink { 50% { opacity: .2; } }
  .tk-view { flex: 1; min-width: 0; overflow: hidden; display: flex; align-items: center; }
  .tk-track { display: inline-flex; align-items: center; white-space: nowrap; animation: tk-roll var(--tk-dur, 60s) linear infinite; }
  .tk:hover .tk-track { animation-play-state: paused; }
  @keyframes tk-roll { to { transform: translateX(-50%); } }
  .tk-lg { font: 700 13px Oswald; letter-spacing: .08em; color: #8a8f98; padding: 3px 8px; margin: 0 10px 0 26px; border: 1px solid #23262c; border-radius: 6px; }
  .tk-g { display: inline-flex; align-items: center; gap: 7px; padding: 0 16px; color: #c9ccd2; text-decoration: none; font: 500 13px Inter; font-variant-numeric: tabular-nums;
    border-right: 1px solid #1c1f24; }
  .tk-g:hover { color: #fff; }
  .tk-g img { width: 18px; height: 18px; object-fit: contain; }
  .tk-g b { font: 600 13px Inter; color: #fff; }
  .tk-g .lose { color: #6d727a; }
  .tk-g .st { color: #8a8f98; font-size: 12px; margin-left: 4px; }
  .tk-g.in .st { color: #ff5c5c; font-weight: 600; }
  .tk-none { color: #8a8f98; font-size: 13px; padding: 0 20px; }
  @media (prefers-reduced-motion: reduce) { .tk-track { animation: none; } .tk-view { overflow-x: auto; } }`;
  document.head.appendChild(style);

  const bar = document.createElement("div");
  bar.className = "tk";
  bar.setAttribute("role", "region");
  bar.setAttribute("aria-label", "Scores");
  bar.innerHTML = `<div class="tk-live">Live</div><div class="tk-view"><div class="tk-track"></div></div>`;
  document.body.appendChild(bar);
  const track = bar.querySelector(".tk-track");
  const label = bar.querySelector(".tk-live");
  let shownIds = "";

  const when = (iso) => {
    const d = new Date(iso);
    const t = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    return d.toDateString() === new Date().toDateString() ? t : `${d.toLocaleDateString([], { weekday: "short" })} ${t}`;
  };

  function game(e) {
    const c = e.competitions?.[0] || {};
    const away = c.competitors?.find((t) => t.homeAway === "away") || {};
    const home = c.competitors?.find((t) => t.homeAway === "home") || {};
    const state = e.status?.type?.state || "pre";
    const status = state === "pre" ? when(e.date) : state === "post" ? (e.status.type.shortDetail || "Final").replace(/^Final\/?/, "Final ").trim() : e.status.type.shortDetail;
    const side = (t, other) => {
      const lose = state === "post" && Number(t.score) < Number(other.score);
      return `${t.team?.logo ? `<img src="${esc(t.team.logo)}" alt="" loading="lazy">` : ""}<span class="${lose ? "lose" : ""}">${esc(t.team?.abbreviation)}${state === "pre" ? "" : ` <b class="${lose ? "lose" : ""}">${esc(t.score)}</b>`}</span>`;
    };
    const link = e.links?.find((l) => /gamecast|summary/i.test(l.text || l.rel?.join(" ") || ""))?.href || e.links?.[0]?.href || "";
    return { id: e.id, state, html: `<a class="tk-g ${state}" data-id="${esc(e.id)}" ${/^https:/.test(link) ? `href="${esc(link)}" target="_blank" rel="noopener"` : ""}>${side(away, home)}<span>@</span>${side(home, away)}<span class="st">${esc(status)}</span></a>` };
  }

  async function load() {
    const boards = await Promise.all(LEAGUES.map(([name, path]) =>
      fetch(`https://site.api.espn.com/apis/site/v2/sports/${path}/scoreboard`).then((r) => (r.ok ? r.json() : null)).catch(() => null)
        .then((d) => ({ name, games: (d?.events || []).map(game).sort((a, b) => ORDER[a.state] - ORDER[b.state]) }))));
    const live = boards.some((b) => b.games.some((g) => g.state === "in"));
    label.classList.toggle("on", live);
    const ids = boards.map((b) => b.games.map((g) => g.id).join(",")).join("|");
    const html = boards.filter((b) => b.games.length).map((b) => `<span class="tk-lg">${b.name}</span>${b.games.map((g) => g.html).join("")}`).join("");
    if (!html) { track.innerHTML = `<span class="tk-none">No games today.</span>`; track.style.animation = "none"; shownIds = ""; return; }
    if (ids === shownIds) {
      // Same games: swap scores in place so the scroll doesn't jump.
      const fresh = document.createElement("div");
      fresh.innerHTML = html;
      fresh.querySelectorAll(".tk-g").forEach((g) => track.querySelectorAll(`.tk-g[data-id="${g.dataset.id}"]`).forEach((old) => { old.className = g.className; old.innerHTML = g.innerHTML; }));
      return;
    }
    shownIds = ids;
    track.style.animation = "";
    track.innerHTML = html + html;
    requestAnimationFrame(() => track.style.setProperty("--tk-dur", `${Math.max(30, track.scrollWidth / 2 / 60)}s`));
  }

  load();
  setInterval(() => { if (!document.hidden) load(); }, 60000);
})();
