// Shared loader for the design prototypes: today's page for each league.
const KB_BASE = "https://raw.githubusercontent.com/ilituchy/know-ball/main/data";
const KB_SPORTS = ["nba", "nfl", "mlb"];
const kbToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });

async function kbLoad() {
  const stamp = Math.floor(Date.now() / 3.6e6);
  const pages = await Promise.all(
    KB_SPORTS.map(async (s) => {
      try {
        let r = await fetch(`${KB_BASE}/${s}/${kbToday()}.json?t=${stamp}`);
        if (!r.ok) r = await fetch(`${KB_BASE}/${s}/latest.json?t=${stamp}`);
        return r.ok ? r.json() : null;
      } catch {
        return null;
      }
    })
  );
  return pages.filter(Boolean);
}

const kbEsc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const kbColor = (d) => (/^[0-9a-f]{6}$/i.test(d.team?.color || "") ? `#${d.team.color}` : "#e4572e");

// Wikipedia's opening sentence repeats the name and team; start from what comes after it.
function kbBlurb(d, max = 260) {
  const secs = d.background?.sections || [];
  let text = secs.map((s) => s.text).join(" ");
  const first = text.indexOf(". ");
  if (first > 0 && first < 260) text = text.slice(first + 2);
  return text.length > max ? text.slice(0, text.lastIndexOf(" ", max)) + "…" : text;
}

function kbSeason(d) {
  const row = d.stats?.rows?.[0];
  if (!row) return [];
  return d.stats.labels.map((l, i) => ({ label: l, value: row.values[i] })).slice(0, 5);
}

// A readable team color: very dark or very light ESPN colors get a fallback.
function kbAccent(d) {
  const hex = (d.team?.color || "").toLowerCase();
  if (!/^[0-9a-f]{6}$/.test(hex)) return "#e4572e";
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum < 0.12 || lum > 0.9 ? "#e4572e" : `#${hex}`;
}
