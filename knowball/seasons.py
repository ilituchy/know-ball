"""Build data/seasons/<sport>/<season>.json: every player's teams and stat totals for one season.

ESPN's season stats come in pages of about 14 MB, far too heavy for the roster page to pull
just to show one team. This keeps only what the page uses, a few hundred KB per season.

    python -m knowball.seasons --sport nfl --season 2010
    python -m knowball.seasons --sport nfl --current        # the season ESPN calls current
    python -m knowball.seasons --sport nfl --from 1995      # every season up to current
"""
from __future__ import annotations

import argparse
import json
import pathlib

from .http import get_json

ROOT = pathlib.Path(__file__).resolve().parent.parent
PATHS = {"nba": "basketball/nba", "nfl": "football/nfl", "mlb": "baseball/mlb"}
STATS = "https://site.web.api.espn.com/apis/common/v3/sports/{path}/statistics/byathlete?season={season}&seasontype=2&limit=1000&isqualified=false&page={page}"


def current_season(sport: str) -> int:
    d = get_json(f"https://site.api.espn.com/apis/site/v2/sports/{PATHS[sport]}/teams/1/roster")
    return int(d["season"]["year"])


def empty(values: list | None) -> bool:
    """A category with nothing in it, like a kicker's passing line."""
    return not values or all(v in ("-", "0", "0.0", "", None) for v in values)


def slim(sport: str, season: int) -> dict:
    data = slim_one(sport, season, "")
    if sport == "mlb":
        # ESPN's default MLB list is batters only; pitchers come from a second list.
        pitchers = slim_one(sport, season, "&category=pitching")
        by_id = {a["i"]: a for a in data["athletes"]}
        for a in pitchers["athletes"]:
            if a["i"] in by_id:
                by_id[a["i"]]["s"].update(a["s"])
            else:
                data["athletes"].append(a)
        data["labels"].update(pitchers["labels"])
    return data


def slim_one(sport: str, season: int, extra: str) -> dict:
    path = PATHS[sport]
    url = lambda page: STATS.format(path=path, season=season, page=page) + extra
    first = get_json(url(1))
    pages = [first] + [
        get_json(url(p))
        for p in range(2, (first.get("pagination") or {}).get("pages", 1) + 1)
    ]
    # Page 1 can come without pagination; keep asking until a page is empty.
    p = len(pages) + 1
    while pages[-1].get("athletes") and len(pages[-1]["athletes"]) >= 1000:
        pages.append(get_json(url(p)))
        p += 1

    labels = {c["name"]: c.get("labels", []) for c in first.get("categories", [])}
    athletes, seen = [], set()
    for page in pages:
        for row in page.get("athletes", []):
            a = row["athlete"]
            pid = str(a["id"])
            if pid in seen:
                continue
            seen.add(pid)
            # Without a "teams" list ESPN's teamId is the player's latest team, not this season's,
            # so leave those off past rosters (a handful a season) rather than misplace them.
            teams = [str(t["id"]) for t in a.get("teams", [])]
            head = (a.get("headshot") or {}).get("href", "")
            # Most headshots follow ESPN's standard path; 1 means "the standard one".
            standard = f"https://a.espncdn.com/i/headshots/{sport}/players/full/{pid}.png"
            athletes.append({
                "i": pid,
                "n": a.get("displayName", ""),
                "p": (a.get("position") or {}).get("abbreviation", ""),
                "h": 1 if head == standard else head,
                "t": teams,
                "s": {c["name"]: c["totals"] for c in row.get("categories", []) if not empty(c.get("totals"))},
            })
    return {"sport": sport, "season": season, "labels": labels, "athletes": athletes}


def write(sport: str, season: int) -> pathlib.Path:
    data = slim(sport, season)
    out = ROOT / "data" / "seasons" / sport / f"{season}.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False))
    print(f"{sport} {season}: {len(data['athletes'])} players, {out.stat().st_size // 1024} KB")
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--sport", required=True, choices=PATHS)
    ap.add_argument("--season", type=int)
    ap.add_argument("--current", action="store_true")
    ap.add_argument("--from", dest="start", type=int)
    args = ap.parse_args()
    if args.season:
        write(args.sport, args.season)
    if args.current or args.start:
        now = current_season(args.sport)
        for y in range(args.start or now, now + 1):
            try:
                write(args.sport, y)
            except Exception as e:  # one bad season shouldn't stop the rest
                print(f"{args.sport} {y}: skipped ({e})")


if __name__ == "__main__":
    main()
