# Build results.json for IMC years where machine-readable HTML results exist.
import io, os, re, json, time, sys, urllib.request, html as htmlmod
sys.stdout.reconfigure(encoding="utf-8")

UA = {"User-Agent": "Mozilla/5.0 (compatible; imc-archive-builder/1.0)"}
OUT = "results_raw"
os.makedirs(OUT, exist_ok=True)
BASE = "https://www.imc-math.org.uk"


def get(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 500:
        return io.open(path, encoding="utf-8", errors="replace").read()
    req = urllib.request.Request(url, headers=UA)
    for a in range(3):
        try:
            with urllib.request.urlopen(req, timeout=90) as r:
                data = r.read().decode("utf-8", "replace")
            io.open(path, "w", encoding="utf-8").write(data)
            time.sleep(0.8)
            return data
        except Exception as e:
            print("   retry", a, e)
            time.sleep(3)
    return ""


def txt(s):
    s = re.sub(r"<br\s*/?>", "\n", s, flags=re.I)
    s = re.sub(r"<[^>]+>", "", s)
    s = htmlmod.unescape(s).replace("\xa0", " ").replace("–", "-")
    return re.sub(r"[ \t]+", " ", s).strip()


def rows_of(table_html):
    return re.findall(r"<tr[^>]*>(.*?)</tr>", table_html, re.S)


def cells_of(row_html):
    return [txt(c) for c in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", row_html, re.S)]


# ---------- modern (2020-2025) ----------
def modern_individual(h):
    m = re.search(r'<table class="invidresults">(.*?)</table>', h, re.S)
    if not m:
        return None
    rs = rows_of(m.group(1))
    if not rs:
        return None
    head = cells_of(rs[0])
    out = []
    for r in rs[1:]:
        prize = re.search(r'<td class="[a-z_]*prize[a-z_]*">(.*?)</td>', r, re.S)
        c = cells_of(r)
        c = [x for x in c]
        if len(c) < 5:
            continue
        out.append(c)
    return {"columns": head, "rows": out}


def modern_teams(h):
    out = []
    for b in re.findall(r'<tr class="tresult">(.*?)</tr>', h, re.S):
        scores = re.findall(r'<td class="tresultscore">(.*?)</td>', b, re.S)
        name = re.search(r"<h2>(.*?)</h2>", b, re.S)
        members = []
        for nm, un in re.findall(
                r'<div class="tresultname">(.*?)</div>\s*<div class="tresultuniv">(.*?)</div>', b, re.S):
            raw = txt(nm)
            note = re.search(r"\(([^)]*)\)\s*$", raw)
            members.append({"name": re.sub(r"\s*\([^)]*\)\s*$", "", raw).strip(),
                            "note": note.group(1) if note else ""})
        out.append({"rank": txt(scores[0]) if scores else "",
                    "name": txt(name.group(1)) if name else "",
                    "score": txt(scores[-1]) if len(scores) > 1 else "",
                    "members": members})
    return out


# ---------- 2015-2019 ----------
def mid_individual(h):
    i = h.find('class="reshead"')
    if i < 0:
        return None
    j = h.rfind("<table", 0, i)
    k = h.find("</table>", i)
    tbl = h[j:k]
    rs = rows_of(tbl)
    head = cells_of(rs[0])
    out = [cells_of(r) for r in rs[1:] if len(cells_of(r)) >= 5]
    return {"columns": head, "rows": out}


def mid_teams(h):
    i = h.lower().find("team results</h3>")
    if i < 0:
        i = h.find("<h3>")
    j = h.find("<table", i)
    k = h.find("</table>", j)
    if j < 0:
        return []
    rs = rows_of(h[j:k])
    out = []
    for r in rs[1:]:
        c = cells_of(r)
        if len(c) < 4:
            continue
        members = []
        for line in c[2].split("\n"):
            for part in re.findall(r"([^,()]+\([^)]*\))", line):
                raw = part.strip()
                note = re.search(r"\(([^)]*)\)\s*$", raw)
                members.append({"name": re.sub(r"\s*\([^)]*\)\s*$", "", raw).strip(),
                                "note": note.group(1) if note else ""})
        out.append({"rank": c[0], "name": c[1], "score": c[3], "members": members})
    return out


data = {}
notes = {}

for y in range(2020, 2026):
    print("modern", y)
    h = get("%s/?act=results&by=sum&year=%d" % (BASE, y), "%s/ind_%d.html" % (OUT, y))
    t = get("%s/?act=teams&year=%d" % (BASE, y), "%s/team_%d.html" % (OUT, y))
    data[y] = {"individual": modern_individual(h), "teams": modern_teams(t)}

for y in range(2015, 2020):
    print("mid", y)
    h = get("%s/?year=%d&section=results&item=bysum" % (BASE, y), "%s/mid_ind_%d.html" % (OUT, y))
    item = "byteam" if y == 2019 else "teams"
    t = get("%s/?year=%d&section=results&item=%s" % (BASE, y, item), "%s/mid_team_%d.html" % (OUT, y))
    data[y] = {"individual": mid_individual(h), "teams": mid_teams(t)}

for y in data:
    ind = data[y]["individual"]
    print(y, "ind", len(ind["rows"]) if ind else 0, "teams", len(data[y]["teams"]))

io.open("results.json", "w", encoding="utf-8").write(json.dumps(data, ensure_ascii=False, indent=1))
print("written")
