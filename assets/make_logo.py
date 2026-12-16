"""Draws the Know Ball logo files in this folder (logo-mark, icon, logo-full*).

The logo is an outline basketball next to a heavy lowercase "knowball", with "ball" in orange.
Needs fonttools and Inter's variable font next to this script:
    pip install fonttools
    curl -L -o Inter.ttf "https://github.com/google/fonts/raw/main/ofl/inter/Inter%5Bopsz%2Cwght%5D.ttf"
    python make_logo.py
The PNGs (favicon-32, apple-touch-icon, og) are screenshots of these SVGs from headless Chrome.
"""
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen
import pathlib
OUT = pathlib.Path(__file__).resolve().parent
font = instantiateVariableFont(TTFont(pathlib.Path(__file__).with_name("Inter.ttf")), {"wght": 900, "opsz": 32})
gs, cmap, upm = font.getGlyphSet(), font.getBestCmap(), font["head"].unitsPerEm
ORANGE, INK = "#ff5a1f", "#0b0c0f"


def word(text, size, x0, base, track):
    """Glyph outlines for text as SVG paths, its width, and its ink top/bottom (y down)."""
    s = size / upm; x = 0; ds = []; top = bot = None
    for ch in text:
        g = gs[cmap[ord(ch)]]
        pen = SVGPathPen(gs); g.draw(pen)
        b = BoundsPen(gs); g.draw(b)
        if b.bounds:
            top = max(top or 0, b.bounds[3]); bot = min(bot or 0, b.bounds[1])
        if pen.getCommands():
            ds.append(f'<path transform="translate({x0 + x * s:.2f} {base}) scale({s:.5f} {-s:.5f})" d="{pen.getCommands()}"/>')
        x += g.width + track * upm
    return "".join(ds), (x - track * upm) * s, base - top * s, base - bot * s


def ball(cx, cy, r, color, cid, w=None):
    """An outline basketball: rim, a cross through the middle, and two side seams."""
    w = w or r * 0.16
    ri = r - w / 2
    p = lambda dx, dy: f"{cx + dx * ri:.2f} {cy + dy * ri:.2f}"
    return f'''<clipPath id="{cid}"><circle cx="{cx}" cy="{cy}" r="{ri:.2f}"/></clipPath>
  <g fill="none" stroke="{color}" stroke-width="{w:.2f}">
    <circle cx="{cx}" cy="{cy}" r="{ri:.2f}"/>
    <g clip-path="url(#{cid})"><path d="M{p(0, -1.2)} L{p(0, 1.2)} M{p(-1.2, 0)} L{p(1.2, 0)}"/>
      <path d="M{p(-0.72, -1)} Q{p(-0.16, 0)} {p(-0.72, 1)} M{p(0.72, -1)} Q{p(0.16, 0)} {p(0.72, 1)}"/></g>
  </g>'''


svg = lambda vb, body: f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}">{body}</svg>\n'
# The mark alone (orange on clear) and the app icon (white ball on an orange rounded square).
(OUT / "logo-mark.svg").write_text(svg("0 0 64 64", ball(32, 32, 30, ORANGE, "m", w=5)))
(OUT / "icon.svg").write_text(svg("0 0 64 64", f'<rect width="64" height="64" rx="15" fill="{ORANGE}"/>' + ball(32, 32, 20, "#ffffff", "i", w=4)))


def full(ink, name, track=-0.055):
    size, base = 46, 47
    know, w1, top, bot = word("know", size, 0, base, track)
    # Ball spans the tall letters (k, b, l), a touch bigger so it reads as round next to them.
    r = (base - top) / 2 + 2
    cy = base - (base - top) / 2
    gap = size * 0.2
    x0 = 2 + 2 * r + gap
    know, w1, _, _ = word("know", size, x0, base, track)
    ballw, w2, _, _ = word("ball", size, x0 + w1 + track * size, base, track)
    total = x0 + w1 + track * size + w2 + 2
    body = ball(round(2 + r, 2), round(cy, 2), round(r, 2), ORANGE, "w") + f'<g fill="{ink}">{know}</g><g fill="{ORANGE}">{ballw}</g>'
    (OUT / name).write_text(svg(f"0 0 {total:.0f} 64", body))


full("#ffffff", "logo-full.svg")
full(INK, "logo-full-light.svg")
# Header size: a little less tight so it stays crisp at 24-32px tall.
full("#ffffff", "logo-full-small.svg", track=-0.035)
print(sorted(p.name for p in OUT.iterdir()))
