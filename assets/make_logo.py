"""Draws the Know Ball logo files in this folder (logo-mark, icon, logo-full*).

Needs fonttools and Oswald's variable font next to this script:
    pip install fonttools
    curl -L -o Oswald.ttf "https://github.com/google/fonts/raw/main/ofl/oswald/Oswald%5Bwght%5D.ttf"
    python make_logo.py
The PNGs (favicon-32, apple-touch-icon, og) are screenshots of these SVGs from headless Chrome.
"""
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen
import pathlib
OUT = pathlib.Path(__file__).resolve().parent
font = instantiateVariableFont(TTFont(pathlib.Path(__file__).with_name("Oswald.ttf")), {"wght": 700})
gs, cmap, upm = font.getGlyphSet(), font.getBestCmap(), font["head"].unitsPerEm

def word(text, size, x0, base, track=0.02, stroke=1.7):
    """Glyph outlines for text as one SVG path d, plus its width."""
    s = size / upm; x = 0; ds = []
    for ch in text:
        g = gs[cmap[ord(ch)]]
        pen = SVGPathPen(gs)
        g.draw(pen)
        if pen.getCommands():
            ds.append(f'<path transform="translate({x0 + x*s:.2f} {base}) scale({s:.5f} {-s:.5f})" d="{pen.getCommands()}"/>')
        x += g.width + track * upm
    return "".join(ds), (x - track * upm) * s

ORANGE, INK, BG = "#ff5a1f", "#0b0c0f", "#0b0c0f"
# The ball: its seam is a question mark, as in "do you know this guy?"
def ball(cx, cy, r, fill=ORANGE, seam=INK, cid="b"):
    k = r / 28
    p = lambda x, y: f"{cx + (x - 32) * k:.2f} {cy + (y - 32) * k:.2f}"
    return f'''<circle cx="{cx}" cy="{cy}" r="{r}" fill="{fill}"/>
  <path d="M{p(22.5,24)} A{9.5*k:.2f} {9.5*k:.2f} 0 1 1 {p(38.1,31.3)} Q{p(32,34)} {p(32,39.5)}" fill="none" stroke="{seam}" stroke-width="{5*k:.2f}" stroke-linecap="round"/>
  <circle cx="{cx}" cy="{cy + 15.5 * k:.2f}" r="{3.3*k:.2f}" fill="{seam}"/>'''

# Small mark: ball alone, and an app icon on a dark rounded square.
(OUT / "logo-mark.svg").write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">{ball(32,32,30)}</svg>\n')
(OUT / "icon.svg").write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="{BG}"/>{ball(32,32,23)}</svg>\n')

# Full: KNOW BALL in solid Oswald, with the ball standing in for the O.
def full(ink, bg=None, name="logo-full.svg", track=0.03):
    size, base = 52, 54
    cap = 0.81 * size                      # Oswald's cap height
    r = cap / 2 + 1                        # the ball sits a hair taller than the letters
    gap = 3
    kn, w1 = word("KN", size, 2, base, track, stroke=0)
    bx = 2 + w1 + gap + r
    w, w2 = word("W", size, bx + r + gap, base, track, stroke=0)
    x = bx + r + gap + w2 + size * 0.28
    bl, w3 = word("BALL", size, x, base, track, stroke=0)
    total = x + w3 + 2
    rect = f'<rect width="{total:.0f}" height="64" fill="{bg}"/>' if bg else ""
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {total:.0f} 64">{rect}
  <g fill="{ink}">{kn}{w}{bl}</g>
  {ball(round(bx, 2), round(base - cap / 2, 2), round(r, 2), seam=bg or INK)}
</svg>\n'''
    (OUT / name).write_text(svg)
full("#ffffff", name="logo-full.svg")
full("#0b0c0f", name="logo-full-light.svg")
# Header size: a little more letter space so it stays crisp at 24-32px tall.
full("#ffffff", name="logo-full-small.svg", track=0.05)
print(sorted(p.name for p in OUT.iterdir()))
