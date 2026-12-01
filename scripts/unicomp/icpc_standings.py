# -*- coding: utf-8 -*-
"""Scrape ICPC World Finals standings and merge them into data/results.json.

The standings live on the Competitive Programming Hall of Fame
(cphof.org/standings/icpc/<year>), 1999 onwards. Each row is one team: its
university, its self-chosen team name, three named members, how many problems it
solved, its penalty time, and any medal, regional-championship title or prize
money. Members are the point of this for us – feeding their names into the
people index is what lets someone who competed in both the ICPC and the IMC show
both in one profile.

Results are keyed "icpc-<year>", the same scheme lib/results.ts reads, and are
merged in without disturbing the IMC entries already there.

Usage: python scripts/icpc_standings.py [firstYear] [lastYear]   (default 1999 2025)
"""
import html as htmlmod
import io
import json
import os
import re
import sys
import time
import urllib.request

BASE = "https://cphof.org/standings/icpc/%d"
HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; unicomp-archive/1.0)"}
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")


def get(url):
    req = urllib.request.Request(url, headers=HEADERS)
    return urllib.request.urlopen(req, timeout=60).read().decode("utf-8", "replace")


def text(fragment):
    """Tags stripped, entities decoded, whitespace collapsed."""
    s = re.sub(r"<[^>]+>", " ", fragment)
    return re.sub(r"\s+", " ", htmlmod.unescape(s)).strip()


def medal_of(cell):
    m = re.search(r"/(gold|silver|bronze)\.svg", cell)
    return m.group(1) if m else ""


def members_of(cell):
    """Names linked as /profile/icpc:<name>, in printed order."""
    out = []
    for enc in re.findall(r'href="/profile/icpc:([^"]+)"', cell):
        out.append(htmlmod.unescape(urllib.parse.unquote(enc)).strip())
    return out


def parse_team_cell(cell):
    """"University (Team name): a, b, c" -> (university, team name)."""
    uni = re.search(r'href="/university/([^"]+)"', cell)
    university = (
        htmlmod.unescape(urllib.parse.unquote(uni.group(1))).strip() if uni else ""
    )
    # The nickname is parenthesised right after the university link.
    nick = re.search(r"\(([^)]*)\):", text(cell))
    return university, (nick.group(1).strip() if nick else "")


def standings_rows(html):
    """The one table whose rows carry /profile/ links."""
    for tbl in re.findall(r"<table[^>]*>(.*?)</table>", html, re.S):
        if "/profile/" not in tbl:
            continue
        rows = re.findall(r"<tr[^>]*>(.*?)</tr>", tbl, re.S)
        return [r for r in rows if "/profile/" in r]
    return []


def parse_year(year):
    rows = standings_rows(get(BASE % year))
    teams = []
    for r in rows:
        cells = re.findall(r"<td[^>]*>(.*?)</td>", r, re.S)
        if len(cells) < 6:
            continue
        rank_cell, country_cell, team_cell, score, penalty, prize_cell = cells[:6]
        university, nick = parse_team_cell(team_cell)
        members = members_of(team_cell)
        if not members:
            continue
        # Prize cell stacks title lines and the cash award; keep the words, drop
        # the money – it does not belong in a study archive.
        prize_lines = [
            text(x)
            for x in re.findall(r"<div[^>]*>(.*?)</div>", prize_cell, re.S)
            if text(x) and not text(x).startswith("$")
        ]
        teams.append(
            {
                "rank": text(rank_cell),
                "country": text(country_cell),
                "university": university,
                "teamName": nick,
                "score": text(score),
                "penalty": text(penalty),
                "medal": medal_of(rank_cell),
                "prize": "; ".join(prize_lines),
                "members": [{"name": m, "note": ""} for m in members],
                # `name` is what the shared Team renderer keys on.
                "name": university,
            }
        )
    return teams


def main():
    import urllib.parse  # noqa: F401  (used by helpers above)

    first = int(sys.argv[1]) if len(sys.argv) > 1 else 1999
    last = int(sys.argv[2]) if len(sys.argv) > 2 else 2025

    target = os.path.join(ROOT, "data", "results.json")
    data = json.load(io.open(target, encoding="utf-8"))

    for year in range(first, last + 1):
        try:
            teams = parse_year(year)
        except Exception as e:  # noqa: BLE001
            print(year, "FAILED", e, flush=True)
            continue
        data["icpc-%d" % year] = {
            "individual": None,
            "teams": teams,
            "links": [],
            "sources": {"teams": BASE % year},
        }
        medals = sum(1 for t in teams if t["medal"])
        print("%d: %d teams, %d medals" % (year, len(teams), medals), flush=True)
        time.sleep(0.5)

    io.open(target, "w", encoding="utf-8").write(json.dumps(data, ensure_ascii=False))
    print("results.json:", os.path.getsize(target) // 1024, "KB")


if __name__ == "__main__":
    import urllib.parse

    main()
