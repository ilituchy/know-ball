# Know Ball

A new under-the-radar player every day, so you can actually know ball. Covers
the NBA, NFL and MLB.

Each day's page has the player's background, basics, numbers, last five games,
highlights, and recent news.

## How it works

1. `.github/workflows/daily.yml` runs every morning.
2. `knowball/generate.py` rotates through each league's teams. It skips players
   it has already featured, anyone past a career stat cutoff for their position,
   and anyone whose Wikipedia lead mentions a major honor like the Pro Bowl or
   an All-Star selection. It also needs a Wikipedia article, so the page has a
   real story.
3. Each run builds today and tomorrow, because GitHub's scheduled runs often
   start hours late. Pages land in `data/<sport>/<date>.json`, with
   `history.json` beside them and `latest.json` pointing at the newest page that
   isn't in the future.
4. `ha/know-ball-card.js` loads today's dated page for each league, falling back
   to `latest.json`, and renders it in Home Assistant.

Stats vary by position, so a player with none (an offensive lineman, say) gets
a page without the numbers section.

Sources: ESPN's public JSON endpoints, Wikipedia, and YouTube search. All three
are unofficial or best-effort. If YouTube can't be read, the page falls back to
a search link.

## Run it

Python 3.9 or newer, no dependencies.

```bash
python3 -m knowball.generate --sport nba
```

```bash
python3 -m unittest discover -s tests -t .
```

Add `--force` to rebuild days that already exist, or `--date YYYY-MM-DD` to
build only that day.

## Add a sport

1. Add a row to `knowball/sports.py`, with a `StatView` for each kind of player
   whose stat columns differ.
2. Add its key to the `sport` matrix in `.github/workflows/daily.yml`.
3. Add the key to the card's `sports` list, or to `DEFAULT_SPORTS` in
   `ha/know-ball-card.js`.

## Home Assistant

The card lives at `/config/www/know-ball-card.js`, loaded as the Lovelace
resource `/local/know-ball-card.js?v=N`. Bump `N` after each upload.

```yaml
type: custom:know-ball-card
sports: [nba, nfl, mlb]
```

The card shows a tile per league. Tapping one opens that player's full page, and
"All leagues" goes back.

## Website

`index.html` at the repo root is served by GitHub Pages at https://knowball.wiki. It loads the same card as Home Assistant (`ha/know-ball-card.js`) with a small stand-in for HA's `<ha-card>`, so the site and the dashboard always show the same three players.

## Rosters

`roster.html` shows any NBA, NFL or MLB team as a zoomable tree (team → unit → position group → player cards) back to 1995. The current season comes from ESPN's live roster, with active, injured and practice-squad status. Past seasons come from ESPN's league-wide season stats, which list every team a player suited up for. `data/teams.json` is a saved copy of ESPN's team lists, because that endpoint blocks browsers.

The page reads a few files built from ESPN, so it never pulls ESPN's 14 MB season pages itself:

- `data/seasons/<sport>/<season>.json`: every player's teams and stat totals for a season (`python -m knowball.seasons`). MLB merges ESPN's separate batting and pitching lists.
- `data/leaders/<sport>.json`: each season's stat leaders, such as "AL ERA leader" (`python -m knowball.leaders`). NBA per-game titles need 70% of games; MLB rate titles need 2.7 at-bats or 1 inning per team game.
- `data/colleges/<sport>.json`: each player's college (`python -m knowball.colleges`, which only looks up new players).
- `data/standings/<sport>.json`: each team-season's record, playoff finish and head coach and GM (`python -m knowball.standings`). Records come from ESPN's standings. The finish is the round of the team's last playoff game, from ESPN's daily scoreboards, or from the Wikipedia season article for NFL seasons before 2000. Coaches come from the Wikipedia season article's infobox.

The daily workflow refreshes the current season and all three files. A card turns gold, silver or orange only for what the player won in the season on screen: gold for MVP-level awards, silver for other major awards, orange for stat titles. The profile lists all of them.

## Compare and games

- `compare.html?a=nba-3975&b=nba-1966` puts two players side by side: bio, college, honors and career numbers, with the better number marked. Every profile has a Compare button that opens it with that player filled in.
- `game.html` is a fill-in-the-blank game (`games.js`) built from the season, college and leader files. Each of its five daily cards asks for a player, a college or a season's stat leader. Everyone gets the same five each day, and New set deals a random five. The old `game-*.html` pages redirect to it.

## Logo

`assets/` holds the mark (a ball whose seams form a K), the full wordmark, the icons and the link-preview image. `assets/make_logo.py` redraws the SVGs.
