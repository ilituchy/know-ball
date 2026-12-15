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
            ds.append(f'<path transform="translate({x0 + x*s:.2f} {base}) scale({s:.5f} {-s:.5f})" stroke-width="{stroke / s:.1f}" d="{pen.getCommands()}"/>')
        x += g.width + track * upm
    return "".join(ds), (x - track * upm) * s

ORANGE, INK, BG = "#ff5a1f", "#0b0c0f", "#0b0c0f"
# The ball: seams are a vertical stem plus two arms, reading as a K.
def ball(cx, cy, r, fill=ORANGE, seam=INK, sw=None, cid="b"):
    sw = sw or r * 0.15
    k = r / 28
    p = lambda x, y: f"{cx + (x - 32) * k:.2f} {cy + (y - 32) * k:.2f}"
    return f'''<clipPath id="{cid}"><circle cx="{cx}" cy="{cy}" r="{r}"/></clipPath>
  <circle cx="{cx}" cy="{cy}" r="{r}" fill="{fill}"/>
  <g clip-path="url(#{cid})" fill="none" stroke="{seam}" stroke-width="{sw:.2f}" stroke-linecap="round">
    <path d="M{p(26,-2)} Q{p(14,32)} {p(26,66)}"/>
    <path d="M{p(20.2,33)} Q{p(38,31)} {p(50,-2)}"/>
    <path d="M{p(20.2,31)} Q{p(38,33)} {p(50,66)}"/>
  </g>'''

# Small mark: ball alone, and an app icon on a dark rounded square.
(OUT / "logo-mark.svg").write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">{ball(32,32,30)}</svg>\n')
(OUT / "icon.svg").write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="{BG}"/>{ball(32,32,22,cid="i")}</svg>\n')

# Full: ball + KNOW (outlined) BALL (solid), for dark and light backgrounds.
def full(ink, bg=None, name="logo-full.svg", stroke=1.7, track=0.02):
    h = 64; size = 52; base = 52
    know, wk = word("KNOW", size, 78, base, track, stroke)
    ballw, wb = word("BALL", size, 78 + wk + 14, base, track)
    w = 78 + wk + 14 + wb + 2
    rect = f'<rect width="{w:.0f}" height="{h}" fill="{bg}"/>' if bg else ""
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.0f} {h}">{rect}
  {ball(32,32,30, seam=bg or INK, cid="f")}
  <g fill="none" stroke="{ink}" stroke-linejoin="round">{know}</g>
  <g fill="{ink}">{ballw}</g>
</svg>\n'''
    (OUT / name).write_text(svg)
full("#ffffff", name="logo-full.svg")
full("#0b0c0f", name="logo-full-light.svg")
# For headers around 24-32px tall: a heavier outline and a little more letter space so KNOW stays readable.
full("#ffffff", name="logo-full-small.svg", stroke=3.4, track=0.05)
print(sorted(p.name for p in OUT.iterdir()))
