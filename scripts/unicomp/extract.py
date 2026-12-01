# -*- coding: utf-8 -*-
"""Segment the IMC 1994-2025 PDF into individual problems.

Writes problems_raw.json: one record per problem with year, day, number, points,
proposer, extracted statement/solution text, and the page rectangles needed to
render pixel-perfect crops.
"""
import fitz, re, sys, io, json

sys.stdout.reconfigure(encoding="utf-8")
PDF = sys.argv[1] if len(sys.argv) > 1 else "IMC 1994 to 2025 with solutions.pdf"
doc = fitz.open(PDF)

# 1-indexed inclusive PDF page range per competition year.
YEAR_PAGES = [
    (1994, 1, 9), (1995, 10, 20), (1996, 21, 35), (1997, 36, 48),
    (1998, 49, 55), (1999, 56, 61), (2000, 62, 69), (2001, 70, 78),
    (2002, 79, 87), (2003, 88, 95), (2004, 96, 102), (2005, 103, 110),
    (2006, 111, 117), (2007, 118, 124), (2008, 125, 128), (2009, 129, 136),
    (2010, 137, 144), (2011, 145, 150), (2012, 151, 158), (2013, 159, 165),
    (2014, 166, 175), (2015, 176, 183), (2016, 184, 192), (2017, 193, 201),
    (2018, 202, 208), (2019, 209, 217), (2020, 218, 228), (2021, 229, 236),
    (2022, 237, 245), (2023, 246, 255), (2024, 256, 266), (2025, 267, 279),
]

# 2008 is imposed as a 2-up booklet: each landscape sheet holds two logical
# pages side by side.  (pdf page 1-indexed, "L"/"R") in reading order.
BOOKLET_2008 = [(125, "R"), (126, "L"), (126, "R"), (125, "L"),
                (127, "R"), (128, "L"), (128, "R"), (127, "L")]

BOLDISH = re.compile(r"(BX|Bold|bold|Type3)")
RE_PROBLEM = re.compile(r"^\s*Problem\s*(\d{1,2})\s*[.,]")
RE_BARE = re.compile(r"^\s*(\d{1,2})\s*\.(\s|$)")
RE_SOLUTION = re.compile(
    r"^\s*(Solutions?\b|Hint\b|First\s+solution\b|Short\s+solutions?\b)")

# Three problems in the source have no "Solution." marker at all; split them on
# the first line of the solution instead.
SOLUTION_OVERRIDES = {
    (2000, 1, 2): "Short solution",
    (2000, 1, 3): "Let C = AB",
    (2003, 1, 5): "B. We shall prove",
}
RE_POINTS = re.compile(r"[\(\[](\d{1,3})\s*points?[\)\]]")
RE_PROPOSER = re.compile(r"\(\s*[Pp]roposed\s+by\s+([^)]*)\)")
DAY2 = re.compile(r"(secondday|day2\b)", re.I)
DAY1 = re.compile(r"(firstday|day1\b)", re.I)
RUNNING_HEAD = re.compile(
    r"(International|INTERNATIONAL|IMC\s*\d|IMC\d|Competition|COMPETITION|"
    r"Blagoevgrad|Plovdiv|Keszthely|Cluj|Skopje|Odessa|Budapest|Prague)")


def units_for_year(year, p0, p1):
    """Ordered list of logical pages: (pdf_page_index, fitz.Rect window)."""
    if year == 2008:
        out = []
        for pno, side in BOOKLET_2008:
            page = doc[pno - 1]
            r = page.rect
            mid = (r.x0 + r.x1) / 2
            out.append((pno - 1, fitz.Rect(r.x0, r.y0, mid, r.y1) if side == "L"
                        else fitz.Rect(mid, r.y0, r.x1, r.y1)))
        return out
    return [(p, doc[p].rect) for p in range(p0 - 1, p1)]


def unit_lines(pno, window):
    page = doc[pno]
    rm = page.rotation_matrix
    out = []
    for b in page.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            spans = l["spans"]
            if not spans:
                continue
            text = "".join(s["text"] for s in spans)
            if not text.strip():
                continue
            r = fitz.Rect(l["bbox"]) * rm
            cx = (r.x0 + r.x1) / 2
            if not (window.x0 - 1 <= cx <= window.x1 + 1):
                continue
            # The 2014 Type 3 font reports a degenerate box sitting on the
            # baseline, so the glyphs themselves fall outside it. Remember the
            # baseline; the real extent is restored once lines are merged.
            baseline = r.y0 if r.height < 1.0 else None
            out.append({"page": pno, "rect": r, "text": text,
                        "baseline": baseline,
                        "bold": bool(BOLDISH.search(spans[0]["font"]))})
    out.sort(key=lambda d: (round(d["rect"].y0, 1), d["rect"].x0))
    return out


# Ascent and descent to assume for a Type 3 line whose box is degenerate.
T3_ASCENT, T3_DESCENT = 10.0, 3.5


def merge_baselines(lines, tol=2.5):
    """Words split into one-per-line (2014 Type3 font) -> rejoin by baseline."""
    merged, cur = [], None
    for l in lines:
        if cur is not None and abs(l["rect"].y0 - cur["rect"].y0) < tol:
            cur["text"] = cur["text"].rstrip() + " " + l["text"].lstrip()
            cur["rect"] = cur["rect"] | l["rect"]
            cur["bold"] = cur["bold"] or l["bold"]
            if l["baseline"] is not None:
                cur["baseline"] = min(cur["baseline"] or l["baseline"], l["baseline"])
        else:
            if cur is not None:
                merged.append(cur)
            cur = dict(l)
    if cur is not None:
        merged.append(cur)
    for row in merged:
        b = row["baseline"]
        if b is not None:
            r = row["rect"]
            row["rect"] = fitz.Rect(r.x0, min(r.y0, b - T3_ASCENT),
                                    r.x1, max(r.y1, b + T3_DESCENT))
    return merged


NUMERIC = re.compile(r"[ivxlcIVXLC\d]{1,4}")


def strip_furniture(lines, window):
    """Remove running heads and page numbers so they never land inside a crop.

    Margins vary a lot across the collection -- the 1994-96 papers park the
    folio a third of the way down the top margin -- so the rule is positional
    within the unit rather than a fixed distance from the paper edge.
    """
    keep = []
    for i, l in enumerate(lines):
        t = l["text"].strip()
        edge = i < 2 or i >= len(lines) - 2
        if edge and NUMERIC.fullmatch(t):
            continue
        unspaced = re.sub(r"\s+", "", t)
        is_day_header = DAY1.search(unspaced) or DAY2.search(unspaced)
        if i < 2 and not is_day_header and RUNNING_HEAD.search(t) and len(t) < 90:
            continue
        keep.append(l)
    return keep


def normalize(t):
    for a, b in (("ﬀ", "ff"), ("ﬁ", "fi"), ("ﬂ", "fl"), ("ﬃ", "ffi"), ("ﬄ", "ffl")):
        t = t.replace(a, b)
    t = re.sub(r"[ \t]+", " ", t)
    return t.strip()


# The 2014 pages embed a Type3 font whose glyphs carry no usable encoding: the
# extracted text is shredded mid-word ("whi h", "b e") and drops every "c".
# Those problems are served as page images only, with no text layer.
TEXT_BROKEN_YEARS = {2014}


problems = []
for year, p0, p1 in YEAR_PAGES:
    units = units_for_year(year, p0, p1)
    stream = []          # flat line stream with unit index
    unit_windows = []
    for ui, (pno, win) in enumerate(units):
        ls = unit_lines(pno, win)
        if year == 2014:
            ls = merge_baselines(ls)
        ls = strip_furniture(ls, win)
        for l in ls:
            l["unit"] = ui
        unit_windows.append(win)
        stream.extend(ls)

    # day-change events, keyed by position in the stream
    day_at = {}
    for i, l in enumerate(stream):
        # 2014's shredded font turns "Day 2," into "Da y 2," -> compare unspaced
        t = re.sub(r"\s+", "", l["text"].strip())
        if len(t) < 60:
            if DAY2.search(t):
                day_at[i] = 2
            elif DAY1.search(t):
                day_at[i] = 1

    marks = []
    day = 1
    expected = 1
    last_i = -1
    for i, l in enumerate(stream):
        for k, v in list(day_at.items()):
            if last_i < k <= i:
                day = v
        m = RE_PROBLEM.match(l["text"])
        if not m and year == 2014:
            # merged Type3 lines occasionally carry a stray math fragment first
            m = re.search(r"\bProblem\s*(\d{1,2})\s*[.,]", l["text"][:24])
        if not m and (l["bold"] or year in (1999, 2003, 2004, 2000)):
            m = RE_BARE.match(l["text"])
        if not m:
            continue
        n = int(m.group(1))
        boundary = any(last_i < k <= i and v == 2 for k, v in day_at.items())
        ok = (n == expected) or (n == 1 and (boundary or not marks))
        if not ok:
            continue
        marks.append((i, n, day))
        expected = n + 1
        last_i = i

    for k, (i, n, d) in enumerate(marks):
        j = marks[k + 1][0] if k + 1 < len(marks) else len(stream)
        body = stream[i:j]
        cut = len(body)
        for bi, l in enumerate(body):
            if bi and RE_SOLUTION.match(l["text"]):
                cut = bi
                break
        if cut == len(body):
            prefix = SOLUTION_OVERRIDES.get((year, d, n))
            if prefix:
                for bi, l in enumerate(body):
                    if bi and l["text"].lstrip().startswith(prefix):
                        cut = bi
                        break
        # Split geometrically rather than by stream position. Lines are ordered
        # by their top edge, so a fraction sitting on the "Solution." line can
        # sort ahead of it and drag the solution into the statement's crop.
        # Anything that reaches down to the solution's first line belongs to it.
        if cut < len(body):
            head = body[cut]
            u0, y0 = head["unit"], head["rect"].y0
            stmt = [x for x in body[:cut] if x["unit"] < u0
                    or x["rect"].y1 <= y0 + 2]
            keep = {id(x) for x in stmt}
            sol = [x for x in body if id(x) not in keep]
        else:
            stmt, sol = body, []
        st = normalize("\n".join(x["text"] for x in stmt))
        so = normalize("\n".join(x["text"] for x in sol))
        pm = RE_POINTS.search(st)
        pr = RE_PROPOSER.search(st.replace("\n", " "))
        problems.append({
            "year": year, "day": d, "number": n,
            "points": int(pm.group(1)) if pm else None,
            "proposer": normalize(pr.group(1)) if pr else None,
            "statement_text": st,
            "solution_text": so,
            "text_ok": year not in TEXT_BROKEN_YEARS,
            "stmt": [[x["unit"], x["page"], [round(v, 2) for v in x["rect"]]] for x in stmt],
            "sol": [[x["unit"], x["page"], [round(v, 2) for v in x["rect"]]] for x in sol],
            "units": [[pno, [round(v, 2) for v in w]] for pno, w in units],
        })

    seq = [(p["day"], p["number"]) for p in problems if p["year"] == year]
    print(year, len(seq), seq)

io.open("problems_raw.json", "w", encoding="utf-8").write(json.dumps(problems, ensure_ascii=False))
print("total", len(problems))
