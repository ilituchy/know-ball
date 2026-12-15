"""Build data/colleges/<sport>.json: {player id: college} for every player in data/seasons.

The season stats have no college, and the roster cards show it big, so this looks each player
up once in ESPN's core athlete record (a few KB) and keeps the answer. Only new players are
fetched on later runs.

    python -m knowball.colleges --sport nfl
"""
from __future__ import annotations

import argparse
import concurrent.futures as cf
import json
import pathlib
import time
import urllib.error

from .http import get_json

ROOT = pathlib.Path(__file__).resolve().parent.parent
LEAGUES = {"nba": "basketball/leagues/nba", "nfl": "football/leagues/nfl", "mlb": "baseball/leagues/mlb"}
NONE = ""  # looked up, no college on record (international, straight from high school…)


def fetch(url: str) -> dict | None:
    for attempt in range(6):
        try:
            return get_json(url)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            time.sleep(3 * (attempt + 1))  # ESPN answers 999 when it wants us to slow down
        except Exception:
            time.sleep(3 * (attempt + 1))
    return None


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--sport", required=True, choices=LEAGUES)
    ap.add_argument("--workers", type=int, default=6)
    args = ap.parse_args()
    sport = args.sport

    out = ROOT / "data" / "colleges" / f"{sport}.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    known: dict[str, str] = json.loads(out.read_text()) if out.exists() else {}
    names_path = ROOT / "data" / "colleges" / "_names.json"
    names: dict[str, str] = json.loads(names_path.read_text()) if names_path.exists() else {}

    ids = set()
    for f in (ROOT / "data" / "seasons" / sport).glob("*.json"):
        ids |= {a["i"] for a in json.loads(f.read_text())["athletes"] if a["t"]}
    todo = sorted(ids - known.keys())
    print(f"{sport}: {len(known)} known, {len(todo)} to look up")

    def college_id(pid: str) -> tuple[str, str | None]:
        d = fetch(f"https://sports.core.api.espn.com/v2/sports/{LEAGUES[sport]}/athletes/{pid}")
        if d is None:
            return pid, None
        ref = (d.get("college") or {}).get("$ref", "")
        return pid, ref.split("/colleges/")[1].split("?")[0] if "/colleges/" in ref else NONE

    def save() -> None:
        out.write_text(json.dumps(known, separators=(",", ":"), sort_keys=True))
        names_path.write_text(json.dumps(names, separators=(",", ":"), sort_keys=True))

    done = 0
    with cf.ThreadPoolExecutor(args.workers) as ex:
        for pid, cid in ex.map(college_id, todo):
            done += 1
            if cid is None:
                continue  # failed; try again next run
            if cid and cid not in names:
                c = fetch(f"https://sports.core.api.espn.com/v2/colleges/{cid}") or {}
                names[cid] = c.get("shortDisplayName") or c.get("name") or c.get("displayName") or ""
            known[pid] = names.get(cid, "") if cid else NONE
            if done % 500 == 0:
                save()
                print(f"  {done}/{len(todo)}")
    save()
    print(f"{sport}: {sum(1 for v in known.values() if v)} with a college, of {len(known)}")


if __name__ == "__main__":
    main()
