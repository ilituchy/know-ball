"""Build data/standings/<sport>.json: every team's record, playoff finish and staff, per season.

    {season: {team id: {"n": name that season, "r": "64-18", "f": "Lost East Finals", "champ": true,
                        "staff": [["Head coach", "Flip Saunders"], ["General manager", "Joe Dumars"]]}}}

- Records come from ESPN's standings, one call per season.
- The finish is the round of the team's last postseason game, from ESPN's daily scoreboards.
  The winner of the season's last game is the champion.
- Head coach (or manager), general manager and owner come from the infobox of the Wikipedia
  article for that team-season ("2010 Arizona Cardinals season"), fetched 50 at a time.

    python -m knowball.standings --sport nba [--season 2006 | --current]
"""
from __future__ import annotations

import argparse
import concurrent.futures as cf
import datetime as dt
import json
import pathlib
import re
import urllib.parse

from .colleges import fetch
from .http import get_json
from .seasons import PATHS, current_season

ROOT = pathlib.Path(__file__).resolve().parent.parent
FIRST = 1995
SITE = "https://site.api.espn.com/apis/site/v2/sports/{path}/scoreboard?{q}"
TITLE = {"nba": "NBA Finals", "mlb": "World Series", "nfl": "Super Bowl"}


def records(sport: str, season: int) -> dict:
    d = fetch(f"https://site.api.espn.com/apis/v2/sports/{PATHS[sport]}/standings?season={season}") or {}
    out = {}

    def conf_of(name: str) -> str:
        for k, v in (("American League", "AL"), ("National League", "NL"), ("American Football", "AFC"), ("National Football", "NFC"),
                     ("AFC", "AFC"), ("NFC", "NFC"), ("East", "East"), ("West", "West")):
            if k in name:
                return v
        return ""

    def walk(node, conf="", top=True):
        conf = conf or ("" if top else conf_of(node.get("name", "")))  # the root is the league itself
        for e in (node.get("standings") or {}).get("entries", []):
            st = {s["name"]: s.get("displayValue") for s in e.get("stats", [])}
            rec = st.get("overall") or "-".join(x for x in (st.get("wins"), st.get("losses")) if x)
            if sport == "nfl" and st.get("ties") not in (None, "0"):
                rec = f"{st.get('wins')}-{st.get('losses')}-{st.get('ties')}"
            out[e["team"]["id"]] = {"n": e["team"]["displayName"], "r": rec, "conf": conf}
        for ch in node.get("children", []):
            walk(ch, conf, False)

    walk(d)
    return out


def days(sport: str, season: int) -> list[str]:
    if sport == "mlb":
        a, b = dt.date(season, 9, 27), dt.date(season, 11, 6)
    elif season == 2020:
        a, b = dt.date(2020, 8, 14), dt.date(2020, 10, 13)
    elif season == 2021:
        a, b = dt.date(2021, 5, 17), dt.date(2021, 7, 22)
    elif season == 1999:
        a, b = dt.date(1999, 5, 7), dt.date(1999, 6, 27)
    else:
        a, b = dt.date(season, 4, 10), dt.date(season, 6, 25)
    return [(a + dt.timedelta(n)).strftime("%Y%m%d") for n in range((b - a).days + 1)]


def postseason_games(sport: str, season: int) -> list[dict]:
    if sport == "nfl":
        queries = [f"dates={season}&seasontype=3&week={w}" for w in range(1, 6)]
    else:
        queries = [f"dates={d}" for d in days(sport, season)]
    games = []
    with cf.ThreadPoolExecutor(6) as ex:
        for d in ex.map(lambda q: fetch(SITE.format(path=PATHS[sport], q=q)) or {}, queries):
            for e in d.get("events", []):
                if e.get("season", {}).get("type") != 3 or e.get("season", {}).get("year") != season:
                    continue
                c = e["competitions"][0]
                if not (c.get("status", {}).get("type", {}).get("completed")):
                    continue
                note = " ".join(n.get("headline", "") for n in c.get("notes", []))
                games.append({"date": e["date"], "round": round_name(sport, note),
                              "teams": [(x["team"]["id"], bool(x.get("winner"))) for x in c["competitors"]]})
    games.sort(key=lambda g: g["date"])
    return games


def round_name(sport: str, note: str) -> str:
    n = re.sub(r"\s*-\s*Game\s*\d+.*$", "", note, flags=re.I).strip()
    u = n.upper()
    if sport == "mlb":
        if "WORLD SERIES" in u:
            return "World Series"
        for k in ("ALCS", "NLCS", "ALDS", "NLDS"):
            if k in u:
                return k
        if "WILD CARD" in u:
            return ("AL " if u.startswith("AL") else "NL " if u.startswith("NL") else "") + "Wild Card"
    if sport == "nba":
        if "PLAY-IN" in u or "PLAY IN" in u:
            return "Play-In"
        conf = "East " if "EAST" in u else "West " if "WEST" in u else ""
        if "SEMI" in u:
            return f"{conf}Semifinals"
        if "1ST ROUND" in u or "FIRST ROUND" in u:
            return f"{conf}1st Round"
        if conf and "FINAL" in u:
            return f"{conf}Finals"
        if "FINAL" in u:
            return "NBA Finals"
    if sport == "nfl":
        if "SUPER BOWL" in u:
            return "Super Bowl"
        if "CHAMPIONSHIP" in u:
            return ("AFC " if "AFC" in u else "NFC " if "NFC" in u else "") + "Championship"
        if "DIVISION" in u:
            return "Divisional Round"
        if "WILD" in u:
            return "Wild Card"
    return n.title() if n else ""


def finishes(sport: str, season: int, teams: dict) -> dict:
    games = postseason_games(sport, season)
    if not games:
        return {}
    last: dict[str, tuple[str, bool]] = {}
    opponents: dict[str, list[str]] = {}
    for g in games:
        ids = [t for t, _ in g["teams"]]
        for tid, won in g["teams"]:
            last[tid] = (g["round"], won)
            if g["round"] != "Play-In":
                opp = [o for o in ids if o != tid][0]
                if opp not in opponents.setdefault(tid, []):
                    opponents[tid].append(opp)
    if sport == "nba":
        names = ["1st Round", "Conf. Semifinals", "Conf. Finals", "NBA Finals"]
        for tid, (rnd, won) in last.items():
            if rnd != "Play-In" and opponents.get(tid):
                last[tid] = (names[min(len(opponents[tid]), 4) - 1], won)
        final_round = "NBA Finals"
        games[-1]["round"] = final_round
    final = games[-1]
    out = {}
    for tid, (rnd, won) in last.items():
        if (tid, True) in final["teams"] and final["round"] in ("", TITLE[sport]):
            out[tid] = {"f": f"Won {TITLE[sport]}", "champ": True}
        elif (tid, False) in final["teams"] and final["round"] in ("", TITLE[sport]):
            conf = teams.get(tid, {}).get("conf", "")
            won = f"{conf} pennant" if sport == "mlb" and conf else f"{conf} champions" if conf else "Conference champions"
            out[tid] = {"f": f"Lost {TITLE[sport]}", "runnerup": True, "won": won}
        else:
            out[tid] = {"f": f"Lost {rnd}" if rnd else "Made playoffs"}
    return out


# ---------- Wikipedia staff ----------
FIELDS = {
    "Head coach": ("coach", "head[ _]?coach(?:es)?", "coaches"),
    "Manager": ("managers", "manager"),
    "General manager": ("general[ _]managers?", "gm"),
}


def season_label(sport: str, season: int) -> str:
    return f"{season - 1}–{str(season)[2:]}" if sport == "nba" else str(season)


def infobox_value(text: str, keys: tuple[str, ...]) -> list[str]:
    for k in keys:
        m = re.search(rf"^\s*\|\s*{k}\s*=(.*)$", text, re.M | re.I)
        if not m or not m.group(1).strip():
            continue
        v = re.sub(r"<ref[^>]*/>|<ref.*?</ref>|<!--.*?-->", "", m.group(1))
        names = [x.split("|")[-1].strip() for x in re.findall(r"\[\[([^\]]+)\]\]", v)]
        if not names:
            names = [s.strip() for s in re.split(r"<br\s*/?>", re.sub(r"\{\{[^}]*\}\}|'''?", "", v)) if s.strip()]
        names = [re.sub(r"\s*\(.*?\)\s*$", "", n) for n in names if not re.match(r"^(File|Image):", n)]
        if names:
            return names[:3]
    return []


def staff(sport: str, season: int, teams: dict) -> dict:
    titles = {f"{season_label(sport, season)} {t['n']} season": tid for tid, t in teams.items()}
    out = {}
    names = list(titles)
    for i in range(0, len(names), 50):
        q = urllib.parse.urlencode({"action": "query", "prop": "revisions", "rvprop": "content", "rvslots": "main",
                                    "titles": "|".join(names[i:i + 50]), "redirects": 1, "format": "json", "formatversion": 2})
        try:
            d = get_json(f"https://en.wikipedia.org/w/api.php?{q}")
        except Exception:
            continue
        back = {r["to"]: r["from"] for r in d["query"].get("redirects", [])}
        back.update({n["to"]: n["from"] for n in d["query"].get("normalized", [])})
        for p in d["query"].get("pages", []):
            if "revisions" not in p:
                continue
            title = p["title"]
            while title in back and title not in titles:
                title = back[title]
            tid = titles.get(title)
            if not tid:
                continue
            text = p["revisions"][0]["slots"]["main"]["content"]
            text = text[: text.find("\n==")] if "\n==" in text else text
            rows = []
            for role, keys in FIELDS.items():
                for n in infobox_value(text, keys):
                    rows.append([role, n])
            out[tid] = {"staff": rows, "playoffs": wiki_finish(sport, text)}
    return out


def wiki_finish(sport: str, text: str) -> dict:
    """The infobox's playoffs line, for seasons ESPN has no postseason games for (NFL before 2000)."""
    m = re.search(r"^\s*\|\s*(?:playoffs|postseason)\s*=(.*)$", text, re.M | re.I)
    if not m:
        return {}
    steps = re.findall(r"(Won|Lost)'*\s*\[\[([^\]]+)\]\]", m.group(1))
    if not steps:
        return {}
    result, link = steps[-1]
    rnd = round_name(sport, link.split("|")[-1])
    if rnd == TITLE[sport]:
        return {"f": f"Won {rnd}", "champ": True} if result == "Won" else {"f": f"Lost {rnd}", "runnerup": True}
    return {"f": f"{result} {rnd}"} if result == "Lost" else {}


def build(sport: str, season: int) -> dict:
    teams = records(sport, season)
    espn = finishes(sport, season, teams)
    for tid, f in espn.items():
        if tid in teams:
            teams[tid].update(f)
    for tid, w in staff(sport, season, teams).items():
        if w["staff"]:
            teams[tid]["staff"] = w["staff"]
        if not espn and w["playoffs"]:
            teams[tid].update(w["playoffs"])
            if w["playoffs"].get("runnerup"):
                conf = teams[tid].get("conf", "")
                teams[tid]["won"] = f"{conf} champions" if conf else "Conference champions"
    return teams


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--sport", required=True, choices=PATHS)
    ap.add_argument("--season", type=int)
    ap.add_argument("--current", action="store_true")
    args = ap.parse_args()
    out = ROOT / "data" / "standings" / f"{args.sport}.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    data = json.loads(out.read_text()) if out.exists() else {}
    now = current_season(args.sport)
    seasons = [args.season] if args.season else [now] if args.current else range(FIRST, now + 1)
    for s in seasons:
        teams = build(args.sport, s)
        if teams:
            data[str(s)] = teams
            champ = next((t["n"] for t in teams.values() if t.get("champ")), "-")
            print(f"{args.sport} {s}: {len(teams)} teams, {sum('staff' in t for t in teams.values())} with staff, champion {champ}", flush=True)
            out.write_text(json.dumps(data, separators=(",", ":"), sort_keys=True, ensure_ascii=False))


if __name__ == "__main__":
    main()
