# -*- coding: utf-8 -*-
"""Normalise the mirrored IMC results pages into one schema.

Machine-readable results exist on imc-math.org.uk for 2015 onwards; earlier
years are published only as scanned/typeset PDFs and are linked, not parsed.
"""
import io, json, os, re, sys, html as htmlmod

sys.stdout.reconfigure(encoding="utf-8")
RAW = "results_raw"
BASE = "https://www.imc-math.org.uk"


def txt(s):
    s = re.sub(r"<br\s*/?>", "\n", s, flags=re.I)
    s = re.sub(r"<[^>]+>", "", s)
    s = htmlmod.unescape(s).replace("\xa0", " ")
    return re.sub(r"[ \t]+", " ", s).strip()


def rows_of(t):
    return re.findall(r"<tr[^>]*>(.*?)</tr>", t, re.S)


def cells_of(r):
    return [txt(c) for c in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", r, re.S)]


def find_results_table(h):
    """The individual-results table is the one whose header row has Pos + Sum."""
    for m in re.finditer(r"<table[^>]*>(.*?)</table>", h, re.S):
        rs = rows_of(m.group(1))
        if not rs:
            continue
        head = cells_of(rs[0])
        if "Pos" in head and "Sum" in head:
            return head, rs[1:]
    return None, []


def num(v):
    v = v.strip()
    if not v or v in {"-", "–"}:
        return None
    try:
        return float(v) if "." in v else int(v)
    except ValueError:
        return None


def parse_individual(h):
    head, rs = find_results_table(h)
    if not head:
        return None
    idx = {name: i for i, name in enumerate(head)}
    pcols = [c for c in head if re.fullmatch(r"P\d+", c)]
    out = []
    for r in rs:
        c = cells_of(r)
        if len(c) < len(head) - 1:
            continue
        while len(c) < len(head):
            c.append("")

        def cell(name):
            i = idx.get(name)
            return c[i].strip() if i is not None and i < len(c) else ""

        pos = cell("Pos").rstrip(".")
        if not pos and not cell("Family name"):
            continue
        out.append({
            "pos": pos,
            "first": cell("First name"),
            "family": cell("Family name"),
            "university": cell("University"),
            "city": cell("City"),
            "scores": [num(cell(p)) for p in pcols],
            "day1": num(cell("Day1") or cell("D1")),
            "day2": num(cell("Day2") or cell("D2")),
            "total": num(cell("Sum")),
            "prize": cell("Prize"),
        })
    return {"problems": pcols, "rows": out}


def parse_teams_modern(h):
    out = []
    for b in re.findall(r'<tr class="tresult">(.*?)</tr>', h, re.S):
        scores = re.findall(r'<td class="tresultscore">(.*?)</td>', b, re.S)
        name = re.search(r"<h2>(.*?)</h2>", b, re.S)
        members = []
        for nm in re.findall(r'<div class="tresultname">(.*?)</div>', b, re.S):
            raw = txt(nm)
            note = re.search(r"\(([^)]*)\)\s*$", raw)
            members.append({
                "name": re.sub(r"\s*\([^)]*\)\s*$", "", raw).strip(),
                "note": (note.group(1) if note else "").replace(" points", ""),
            })
        out.append({
            "rank": txt(scores[0]).rstrip(".") if scores else "",
            "name": txt(name.group(1)) if name else "",
            "score": txt(scores[-1]).replace(" points", "") if len(scores) > 1 else "",
            "members": members,
        })
    return out


def parse_teams_table(h):
    for m in re.finditer(r"<table[^>]*>(.*?)</table>", h, re.S):
        rs = rows_of(m.group(1))
        if len(rs) < 2:
            continue
        head = [x.lower() for x in cells_of(rs[0])]
        if not any("team" in x for x in head):
            continue
        out = []
        for r in rs[1:]:
            c = cells_of(r)
            if len(c) < 4:
                continue
            members = []
            for part in re.findall(r"([^,()\n]+\([^)]*\))", c[2]):
                raw = part.strip()
                note = re.search(r"\(([^)]*)\)\s*$", raw)
                members.append({
                    "name": re.sub(r"\s*\([^)]*\)\s*$", "", raw).strip(),
                    "note": note.group(1) if note else "",
                })
            out.append({"rank": c[0].rstrip("."), "name": c[1],
                        "score": c[3], "members": members})
        if out:
            return out
    return []


def read(path):
    p = os.path.join(RAW, path)
    return io.open(p, encoding="utf-8", errors="replace").read() if os.path.exists(p) else ""


# PDF-only years: link out rather than invent a table.
PDF_RESULTS = {
    1994: [("Results", "/imc1994/results1994.pdf")],
    1995: [("Results", "/imc1995/results1995.pdf")],
    1996: [("Results", "/imc1996/results1996.pdf")],
    1997: [("Results", "/imc1997/results1997.pdf")],
    2005: [("Prize table", "/imc2005/prize_table.htm")],
    2006: [("Individual results", "/imc2006/results2006.htm"),
           ("Team results", "/imc2006/IMC06team.htm")],
    2007: [("Individual results", "/imc2007/results2007.htm"),
           ("Team results", "/imc2007/results2007teams.htm")],
    2008: [("Individual results", "/imc2008/results2008.htm"),
           ("Team results", "/imc2008/results2008teams.htm")],
    2009: [("Individual results", "/imc2009/IMC2009-FinalScores-Individual.pdf"),
           ("Team results", "/imc2009/IMC2009-FinalScores-Teams.pdf")],
    2010: [("Individual results", "/imc2010/imc2010-scores.pdf"),
           ("Team results", "/imc2010/TeamScores2010.pdf")],
    2011: [("Individual results", "/imc2011/final_scores_2011.pdf"),
           ("Team results", "/imc2011/imc2011-teamscontest.pdf")],
    2012: [("Individual results", "/imc2012/IMC2012FinalResults.pdf"),
           ("Team results", "/imc2012/IMC2012TeamResults.pdf")],
    2013: [("Individual results", "/imc2013/IMC2013FinalResults.pdf"),
           ("Team results", "/imc2013/IMC2013TeamResults.pdf")],
}

data = {}
for year in range(1994, 2026):
    entry = {"individual": None, "teams": [], "links": [], "sources": {}}
    if year >= 2020:
        ih, th = read("ind_%d.html" % year), read("team_%d.html" % year)
        entry["individual"] = parse_individual(ih)
        entry["teams"] = parse_teams_modern(th)
        entry["sources"] = {
            "individual": "%s/?act=results&by=sum&year=%d" % (BASE, year),
            "teams": "%s/?act=teams&year=%d" % (BASE, year),
        }
    elif year >= 2015:
        ih, th = read("mid_ind_%d.html" % year), read("mid_team_%d.html" % year)
        entry["individual"] = parse_individual(ih)
        entry["teams"] = parse_teams_table(th)
        item = "byteam" if year == 2019 else "teams"
        entry["sources"] = {
            "individual": "%s/?year=%d&section=results&item=bysum" % (BASE, year),
            "teams": "%s/?year=%d&section=results&item=%s" % (BASE, year, item),
        }
    for label, href in PDF_RESULTS.get(year, []):
        entry["links"].append({"label": label, "href": BASE + href})
    if not entry["individual"] and not entry["links"]:
        entry["links"] = []
    data[year] = entry
    n = len(entry["individual"]["rows"]) if entry["individual"] else 0
    print(year, "individual", n, "teams", len(entry["teams"]), "links", len(entry["links"]))

io.open("results.json", "w", encoding="utf-8").write(json.dumps(data, ensure_ascii=False))
print("written", os.path.getsize("results.json") // 1024, "KB")
