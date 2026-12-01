# -*- coding: utf-8 -*-
"""Render pixel-perfect crops of every IMC problem statement and solution.

Each crop is written as a WebP with an alpha channel: the glyphs are pure black
and the paper is fully transparent, so the page can tint them for light or dark
mode with a CSS filter instead of shipping two copies.
"""
import fitz, io, json, os, sys
from PIL import Image

sys.stdout.reconfigure(encoding="utf-8")
PDF = sys.argv[1] if len(sys.argv) > 1 else "IMC 1994 to 2025 with solutions.pdf"
OUT = sys.argv[2] if len(sys.argv) > 2 else "public/problems"
ZOOM = 2.5
PAD_Y = 4.0      # max pt of breathing room above/below a slice
GAP = 12         # px inserted between slices that came from different pages

doc = fitz.open(PDF)
os.makedirs(OUT, exist_ok=True)
problems = json.load(io.open("problems_raw.json", encoding="utf-8"))

# Rebuild each year's line stream so a crop can be clamped against whatever sits
# immediately above and below it -- otherwise a slice picks up the ascenders of
# the next paragraph.
years = {}
for p in problems:
    stream = years.setdefault(p["year"], [])
    for kind in ("stmt", "sol"):
        for ui, pno, r in p[kind]:
            stream.append((ui, pno, r))

# One horizontal window per year keeps every crop the same width, so stacked
# images line up and scale identically in the page.
xwin = {}
for year, stream in years.items():
    lo, hi = 1e9, -1e9
    for ui, pno, r in stream:
        ux0 = None
        lo, hi = min(lo, r[0]), max(hi, r[2])
    xwin[year] = (lo, hi)

# express the window relative to each unit's own left edge
unit_x0 = {}
for p in problems:
    for ui, (pno, w) in enumerate(p["units"]):
        unit_x0[(p["year"], ui)] = w[0]

xrel = {}
for year, stream in years.items():
    lo, hi = 1e9, -1e9
    for ui, pno, r in stream:
        ux0 = unit_x0[(year, ui)]
        lo, hi = min(lo, r[0] - ux0), max(hi, r[2] - ux0)
    xrel[year] = (max(0.0, lo - 6), hi + 6)

# index every line of a year so neighbours can be looked up
line_index = {}
for year, stream in years.items():
    line_index[year] = {}
    for i, (ui, pno, r) in enumerate(stream):
        line_index[year].setdefault(ui, []).append((r[1], r[3]))
    for ui in line_index[year]:
        line_index[year][ui].sort()


def clamp(year, ui, y0, y1):
    """Shrink [y0,y1] padding so it never crosses a neighbouring text line."""
    rows = line_index[year][ui]
    top, bot = y0 - PAD_Y, y1 + PAD_Y
    for a, b in rows:
        if b <= y0 + 0.5 and b > top:
            top = b + 0.5
        if a >= y1 - 0.5 and a < bot:
            bot = a - 0.5
    # Never let a neighbour clip into the slice's own glyphs: overlapping
    # boxes (inline fractions, sub/superscripts) can push the bound inwards.
    return min(top, y0), max(bot, y1)


def slices_for(entry, units, year):
    """Merge a problem's line rects into one clip rect per source page."""
    lo, hi = xrel[year]
    groups = []
    for ui, pno, r in entry:
        if groups and groups[-1][0] == ui:
            g = groups[-1]
            g[2] = min(g[2], r[1])
            g[3] = max(g[3], r[3])
        else:
            groups.append([ui, pno, r[1], r[3]])
    out = []
    for ui, pno, y0, y1 in groups:
        ux0, uy0, ux1, uy1 = units[ui][1]
        top, bot = clamp(year, ui, y0, y1)
        clip = fitz.Rect(ux0 + lo, max(uy0, top), min(ux1, ux0 + hi), min(uy1, bot))
        if clip.height > 1 and clip.width > 1:
            out.append((pno, clip))
    return out


def render(slices, path):
    """Stack the slices vertically into a single transparent-background WebP."""
    tiles = []
    for pno, clip in slices:
        pix = doc[pno].get_pixmap(matrix=fitz.Matrix(ZOOM, ZOOM), clip=clip,
                                  colorspace=fitz.csGRAY, alpha=False)
        tiles.append(Image.frombytes("L", (pix.width, pix.height), pix.samples))
    if not tiles:
        return None
    w = max(t.width for t in tiles)
    h = sum(t.height for t in tiles) + GAP * (len(tiles) - 1)
    sheet = Image.new("L", (w, h), 255)
    y = 0
    for t in tiles:
        sheet.paste(t, (0, y))
        y += t.height + GAP
    alpha = sheet.point(lambda v: 255 - v)          # paper -> transparent
    out = Image.merge("LA", (Image.new("L", sheet.size, 0), alpha))
    out.save(path, "WEBP", lossless=True, quality=100, method=4)
    return sheet.size


index = []
for i, p in enumerate(problems):
    slug = "%d-d%d-p%d" % (p["year"], p["day"], p["number"])
    rec = {k: p[k] for k in ("year", "day", "number", "points", "proposer",
                             "statement_text", "solution_text", "text_ok")}
    rec["slug"] = slug
    for kind, key in (("stmt", "statement"), ("sol", "solution")):
        sl = slices_for(p[kind], p["units"], p["year"])
        size = render(sl, os.path.join(OUT, "%s-%s.webp" % (slug, key)))
        if size:
            rec[key + "_image"] = {"src": "/problems/%s-%s.webp" % (slug, key),
                                   "width": size[0], "height": size[1]}
    index.append(rec)
    if i % 60 == 0:
        print(i, slug, flush=True)

io.open("problems.json", "w", encoding="utf-8").write(
    json.dumps(index, ensure_ascii=False))
total = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT))
print("problems:", len(index), "images:", len(os.listdir(OUT)),
      "bytes: %.1f MB" % (total / 1e6))
