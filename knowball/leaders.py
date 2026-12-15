"""Build data/leaders/<sport>.json: {player id: [[season, "ERA leader"], ...]} from data/seasons.

Each season's statistical leaders, so a roster card can say "HR leader" for the year shown and a
profile can list every title. Ties all count.

    python -m knowball.leaders            # all three leagues
"""
from __future__ import annotations

import json
import pathlib
from collections import defaultdict

ROOT = pathlib.Path(__file__).resolve().parent.parent

# (title, category, column, higher is better, qualifier) — columns index ESPN's labels, which
# repeat in places: NBA "offensive" lists per-game values first and season totals after.
BOARDS = {
    "nba": [
        # Per game from season totals over games played: ESPN's per-game columns are rounded,
        # which makes ties out of near misses.
        ("Scoring leader", "offensive", (12, "games"), True, "games"),
        ("Rebounding leader", "general", (9, "games"), True, "games"),
        ("Assists leader", "offensive", (19, "games"), True, "games"),
        ("Steals leader", "defensive", (2, "games"), True, "games"),
        ("Blocks leader", "defensive", (3, "games"), True, "games"),
        ("3-point leader", "offensive", 15, True, None),
    ],
    "nfl": [
        ("Passing yards leader", "passing", 3, True, None),
        ("Passing TD leader", "passing", 7, True, None),
        ("Rushing yards leader", "rushing", 1, True, None),
        ("Rushing TD leader", "rushing", 5, True, None),
        ("Receptions leader", "receiving", 0, True, None),
        ("Receiving yards leader", "receiving", 2, True, None),
        ("Receiving TD leader", "receiving", 4, True, None),
        ("Sack leader", "defensive", 3, True, None),
        ("Interceptions leader", "defensiveinterceptions", 0, True, None),
        ("Tackles leader", "defensive", 2, True, None),
    ],
    "mlb": [
        ("batting title", "batting", 4, True, "at_bats"),
        ("HR leader", "batting", 7, True, None),
        ("RBI leader", "batting", 8, True, None),
        ("hits leader", "batting", 3, True, None),
        ("stolen base leader", "batting", 12, True, None),
        ("ERA leader", "pitching", 3, False, "innings"),
        ("wins leader", "pitching", 4, True, None),
        ("strikeout leader", "pitching", 13, True, None),
        ("saves leader", "pitching", 6, True, None),
    ],
}

# MLB titles are won per league. ESPN team ids; Milwaukee moved to the NL in 1998, Houston to the AL in 2013.
AL = {"1", "2", "3", "4", "5", "6", "7", "9", "10", "11", "12", "13", "14", "30"}


def mlb_league(team_id: str, season: int) -> str:
    if team_id == "8":
        return "AL" if season <= 1997 else "NL"
    if team_id == "18":
        return "AL" if season >= 2013 else "NL"
    return "AL" if team_id in AL else "NL"


def num(v) -> float | None:
    try:
        return float(str(v).replace(",", ""))
    except ValueError:
        return None


def innings(v) -> float:
    # "200.1" means 200 and one out.
    whole, _, outs = str(v).replace(",", "").partition(".")
    return float(whole or 0) + (int(outs or 0) / 3)


def season_leaders(sport: str, d: dict) -> dict[str, list[str]]:
    rows = d["athletes"]
    col = lambda a, cat, i: (a["s"].get(cat) or [None] * (i + 1))[i] if len(a["s"].get(cat) or []) > i else None
    max_games = max((num(col(a, *(("general", 0) if sport != "mlb" else ("batting", 0)))) or 0 for a in rows), default=0)
    if sport == "mlb":
        max_games = max(max_games, max((num(col(a, "pitching", 0)) or 0) for a in rows))
        # Team games: the most any batter played, near enough (162, or 60 in 2020).
        team_games = max((num(col(a, "batting", 0)) or 0) for a in rows)

    def qualifies(a, rule) -> bool:
        if rule == "games":
            return (num(col(a, "general", 0)) or 0) >= 0.7 * max_games
        if rule == "at_bats":
            return (num(col(a, "batting", 1)) or 0) >= 2.7 * team_games
        if rule == "innings":
            return innings(col(a, "pitching", 8) or 0) >= 1.0 * team_games
        return True

    out: dict[str, list[str]] = defaultdict(list)
    groups = {"": rows}
    if sport == "mlb":
        groups = defaultdict(list)
        for a in rows:
            if a["t"]:
                groups[mlb_league(a["t"][0], d["season"])].append(a)
    for prefix, group in groups.items():
        for title, cat, i, high, rule in BOARDS[sport]:
            def value(a):
                if isinstance(i, tuple):
                    total, gp = num(col(a, cat, i[0])), num(col(a, "general", 0))
                    return total / gp if total is not None and gp else None
                return num(col(a, cat, i))

            vals = [(value(a), a) for a in group if a["t"] and qualifies(a, rule)]
            vals = [(v, a) for v, a in vals if v is not None and (v > 0 or not high)]
            if not vals:
                continue
            best = (max if high else min)(v for v, _ in vals)
            for v, a in vals:
                if v == best:
                    name = f"{prefix} {title}" if prefix else title
                    out[a["i"]].append(name[0].upper() + name[1:])
    return out


def main() -> None:
    for sport in BOARDS:
        result: dict[str, list] = defaultdict(list)
        for f in sorted((ROOT / "data" / "seasons" / sport).glob("*.json")):
            d = json.loads(f.read_text())
            for pid, titles in season_leaders(sport, d).items():
                result[pid] += [[d["season"], t] for t in titles]
        out = ROOT / "data" / "leaders" / f"{sport}.json"
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(result, separators=(",", ":"), sort_keys=True))
        print(f"{sport}: {sum(len(v) for v in result.values())} titles, {out.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
