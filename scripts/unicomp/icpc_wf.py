# Fetch and transcribe ICPC World Finals problems.
#
# Two shapes of source, both listed in scripts/icpc_sources.json:
#
#   * 2025 onwards, one PDF per problem under worldfinals.icpc.global.
#   * 1991-2024, one PDF for the whole set, linked from
#     icpc.global/worldfinals/past-problems.
#
# Both carry a real text layer, and the typeset ones mark mathematics by font:
# prose is set in Nimbus/Times/Arial, while variables, relations and numerals
# inside maths are set in the Computer Modern faces (CMMI, CMR, CMSY, CMEX).
# That is what makes a faithful transcript possible without re-keying by hand:
# a run of CM spans is maths, everything else is prose. The sets printed before
# 2011 have no CM at all – their mathematics is plain ASCII in the body font –
# so they come through as prose, which is what they are.
#
# Superscripts matter more than they look. "2 <= n <= 10^7" flattens to
# "2 <= n <= 107" if you take the plain text layer, which silently changes the
# problem. Here a span smaller than its line and raised above the baseline is
# reconstructed as ^{...}, and a lowered one as _{...}.
#
# Usage:
#   python scripts/icpc_wf.py 2025 [outdir]        # one year
#   python scripts/icpc_wf.py all  [outdir]        # every year in the manifest
#
# Writes <outdir>/icpc-<year>-problems.json and <outdir>/icpc-<year>-transcripts.json,
# ready for scripts/merge_problems.js and scripts/merge_transcripts.js.
import io
import json
import os
import re
import sys
import urllib.request

import fitz
from PIL import Image, ImageOps

INDEX = "https://worldfinals.icpc.global/problems/%d/finals/index.html"
BASE = "https://worldfinals.icpc.global/problems/%d/finals/"
# The CDN in front of icpc.global refuses urllib's default Python user agent.
HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; unicomp-archive/1.0)"}


def get(url, timeout=60):
    req = urllib.request.Request(url, headers=HEADERS)
    return urllib.request.urlopen(req, timeout=timeout).read()

# Fonts that mean "this is mathematics", not prose.
MATH_FONTS = ("CMMI", "CMR", "CMSY", "CMEX", "CMBX", "CMTI", "MSBM", "MSAM")
MONO_FONTS = ("NimbusMonL", "Mono", "Courier", "Consolas", "CMTT")
BOLD_MARKERS = ("Bold", "-Medi", "Black", "Fett", "CMBX", "SanL-Bold")


def font_of(span):
    """Font name without the PDF subset prefix ("ABCDEF+Times" -> "Times")."""
    name = span["font"]
    return name.split("+", 1)[1] if "+" in name and len(name.split("+")[0]) == 6 else name

# What the CM faces hand us as Unicode, and the TeX that means the same thing.
TEX = {
    "≤": r"\le", "≥": r"\ge", "≠": r"\ne", "≈": r"\approx", "≡": r"\equiv",
    "×": r"\times", "·": r"\cdot", "÷": r"\div", "±": r"\pm", "∓": r"\mp",
    "−": "-", "–": "-", "∞": r"\infty", "∈": r"\in", "∉": r"\notin",
    "⊆": r"\subseteq", "⊂": r"\subset", "∪": r"\cup", "∩": r"\cap",
    "∅": r"\emptyset", "∑": r"\sum", "∏": r"\prod", "√": r"\sqrt",
    "∫": r"\int", "∂": r"\partial", "∇": r"\nabla", "∀": r"\forall",
    "∃": r"\exists", "→": r"\to", "←": r"\gets", "↔": r"\leftrightarrow",
    "⌊": r"\lfloor", "⌋": r"\rfloor", "⌈": r"\lceil", "⌉": r"\rceil",
    "≪": r"\ll", "≫": r"\gg", "⊕": r"\oplus", "⊗": r"\otimes",
    "α": r"\alpha", "β": r"\beta", "γ": r"\gamma", "δ": r"\delta",
    "ε": r"\varepsilon", "θ": r"\theta", "λ": r"\lambda", "μ": r"\mu",
    "π": r"\pi", "σ": r"\sigma", "τ": r"\tau", "φ": r"\varphi", "ω": r"\omega",
    "Δ": r"\Delta", "Σ": r"\Sigma", "Ω": r"\Omega", "Θ": r"\Theta",
    "…": r"\dots", "‥": r"\dots", "∼": r"\sim", "⋅": r"\cdot",
    "•": r"\bullet", "◦": r"\circ", "∘": r"\circ", "′": r"'", "″": r"''",
}
# Characters TeX would otherwise read as mark-up. Braces included: a brace
# inside a maths run is a set brace the paper printed, not TeX grouping.
ESCAPE = {
    "%": r"\%",
    "&": r"\&",
    "#": r"\#",
    "$": r"\$",
    "_": r"\_",
    "{": r"\{",
    "}": r"\}",
}


def is_math(span):
    return any(font_of(span).startswith(f) for f in MATH_FONTS)


def is_mono(span):
    return any(f in font_of(span) for f in MONO_FONTS)


def is_bold(span):
    return any(m in font_of(span) for m in BOLD_MARKERS) and not is_math(span)


def tex_for(text):
    # The CM faces build "≠" and friends as a relation plus a combining long
    # solidus (U+0338). TeX has no such accent, so fold the pair back into the
    # single relation it draws.
    text = (
        text.replace("=" + "̸", "≠")
        .replace("∉", "∉")
        .replace("≮", "≮")
        .replace("≯", "≯")
        .replace("̸", "")
    )
    out = []
    for ch in text:
        if ch in TEX:
            out.append(TEX[ch] + " ")
        elif ch in ESCAPE:
            out.append(ESCAPE[ch])
        else:
            out.append(ch)
    return "".join(out)


def math_run(spans):
    """Spans known to be one run of mathematics -> a TeX fragment."""
    base = max(s["size"] for s in spans)
    baseline = max(s["origin"][1] for s in spans if s["size"] >= base - 0.1)
    out = []
    pending = None  # ("^"|"_", [text])
    for s in spans:
        if not s["text"].strip():
            # Typeset spacing between terms; TeX will set its own, but keeping
            # it stops "2\le n" running together in the source.
            if out and not out[-1].endswith(" "):
                out.append(" ")
            continue
        text = tex_for(s["text"].strip())
        if not text:
            continue
        small = s["size"] < base - 0.5
        raised = s["origin"][1] < baseline - 0.5
        lowered = s["origin"][1] > baseline + 0.5
        kind = "^" if (small and raised) else "_" if (small and lowered) else None
        if kind:
            if pending and pending[0] == kind:
                pending[1].append(text)
            else:
                if pending:
                    out.append(f"{pending[0]}{{{''.join(pending[1])}}}")
                pending = (kind, [text])
            continue
        if pending:
            out.append(f"{pending[0]}{{{''.join(pending[1])}}}")
            pending = None
        out.append(text)
    if pending:
        out.append(f"{pending[0]}{{{''.join(pending[1])}}}")
    tex = re.sub(r"\s+", " ", "".join(out)).strip()
    # Drop combining marks, control chars, and Private Use Area glyphs – the
    # last are font-specific delimiter fragments (the three pieces of a big
    # brace, say) with no meaning once they leave their font. Whatever is left
    # empty flush_math skips, so a tall construct degrades rather than breaks.
    return strip_nonchars(tex)


def strip_nonchars(s):
    """
    Remove characters that carry no meaning outside their font: combining marks
    (the CM faces build a not-equals as a relation plus a combining solidus),
    control characters, and Private Use Area glyphs – the last are delimiter
    fragments such as the three pieces of a big brace. Whatever is left empty,
    flush_math skips, so a tall two-dimensional construct degrades rather than
    breaks.
    """
    keep = []
    for ch in s:
        o = ord(ch)
        if 0x300 <= o <= 0x36F or o < 0x20 or 0xE000 <= o <= 0xF8FF:
            continue
        keep.append(ch)
    return "".join(keep)


def flush_math(parts, run):
    """Close a maths run, keeping the spaces around it outside the $…$."""
    if not run:
        return
    tex = math_run(run)
    if tex:
        # A run often opens with the space that separated it from the prose,
        # sometimes as its own span and sometimes inside the first one.
        lead = " " if run[0]["text"][:1].isspace() else ""
        trail = " " if run[-1]["text"][-1:].isspace() else ""
        parts.append(f"{lead}${tex}${trail}")


def line_markdown(spans):
    """One typeset line -> markdown, with maths wrapped in $…$."""
    parts = []
    run = []
    for s in spans:
        if is_math(s):
            run.append(s)
            continue
        if run:
            flush_math(parts, run)
            run = []
        # A literal dollar in prose ("$100") would open a maths span.
        text = unligate(s["text"]).replace("$", r"\$")
        if is_bold(s) and text.strip():
            lead = " " if text.startswith(" ") else ""
            parts.append(f"{lead}**{text.strip()}**")
        else:
            parts.append(text)
    flush_math(parts, run)
    return re.sub(r"[ \t]+", " ", "".join(parts)).strip()


# Typographic ligatures the PDFs set as single glyphs – "de<ﬁ>ned", "shu<ﬄ>e".
LIGATURES = {
    "ﬀ": "ff", "ﬁ": "fi", "ﬂ": "fl", "ﬃ": "ffi", "ﬄ": "ffl",
    "ﬅ": "st", "ﬆ": "st", "Ĳ": "IJ", "ĳ": "ij", "œ": "oe", "Œ": "OE",
}
LIGATURE_RE = re.compile("|".join(map(re.escape, LIGATURES)))


def unligate(s):
    return LIGATURE_RE.sub(lambda m: LIGATURES[m.group()], s)


def collect_lines(doc):
    """Every typeset line on every page, with the furniture dropped."""
    lines = []
    for pno, page in enumerate(doc):
        height = page.rect.height
        for block in page.get_text("dict")["blocks"]:
            for line in block.get("lines", []):
                spans = line["spans"]
                # Whitespace is carried in spans of its own; dropping them is
                # what turns "The game is played" into "Thegameisplayed".
                inked = [s for s in spans if s["text"].strip()]
                if not inked:
                    continue
                y = inked[0]["origin"][1]
                raw = unligate("".join(s["text"] for s in spans).rstrip())
                text = raw.strip()
                # Running footer and page number.
                if y > height - 60 and (
                    "ICPC World Championship" in text or text.isdigit()
                ):
                    continue
                if text == "This page is intentionally left blank.":
                    continue
                bold = all(is_bold(s) for s in inked)
                lines.append(
                    {
                        "spans": spans,
                        "text": text,
                        # Kept unstripped: fixed-pitch art carries its layout in
                        # leading spaces.
                        "raw": raw,
                        "page": pno,
                        "top": line["bbox"][1],
                        "bottom": line["bbox"][3],
                        "x0": line["bbox"][0],
                        "x1": line["bbox"][2],
                        "y": y,
                        "x": inked[0]["origin"][0],
                        "size": max(s["size"] for s in inked),
                        "mono": all(is_mono(s) for s in inked),
                        # A section heading is bold, short, and a word – "Input",
                        # "Sample Output". A bold clause mid-sentence is longer;
                        # a bold figure label is a bare number or punctuation.
                        "heading": (
                            bold
                            and len(text) < 40
                            and bool(re.search(r"[A-Za-z]", text))
                            and not text[0].isdigit()
                        ),
                        "bold": bold,
                    }
                )
    return lines


# A problem heading, across three decades of house style: "Problem A",
# 'Problem "A"', "PROBLEM A", "Problem A: Title", and 1996's bare "Problem".
PROBLEM_HEAD = re.compile(
    # 2008 page 1 extracts as "TProblem A": a stray glyph in front of the
    # heading. One leading character is tolerated for that.
    r"^[A-Z]?(?:PROBLEM|Problem)\s*"
    r"(?:[“\"']?([A-Z])[”\"']?(?![A-Za-z])\s*[:.]?\s*)?"  # optional letter
    r"(.*)$"
)
SAMPLE = re.compile(r"^Sample (Input|Output)\s*(\d*)$", re.I)
CAPTION = re.compile(r"^Figure [^:]{1,20}:")
# Lines that identify the paper rather than a problem: contest banners,
# sponsor credits, page furniture.
BOILERPLATE = re.compile(
    r"(Programming Contest|ACM|ICPC|sponsored by|continued on reverse|"
    r"World Finals?|Page \d|^\d{1,3}$|intentionally left blank)",
    re.I,
)


# Structure that recurs precisely because every problem has it. Never furniture.
STRUCTURAL = re.compile(
    r"^(Sample|Input|Output|Interaction|Explanation|Figure|Problem|Time limit)\b",
    re.I,
)


def drop_boilerplate(lines, pages):
    """
    Strip the running header and footer.

    A problem set repeats its banner on every page. Rather than hard-code three
    decades of wording, drop any short line that recurs on a third of the pages
    and reads like paper furniture.
    """
    if pages < 4:
        return lines
    seen = {}
    for line in lines:
        if len(line["text"]) < 90:
            seen.setdefault(line["text"], set()).add(line["page"])
    repeated = {t for t, ps in seen.items() if len(ps) >= max(3, pages // 3)}
    return [
        l
        for l in lines
        if not (
            l["text"] in repeated
            and (BOILERPLATE.search(l["text"]) or len(l["text"]) < 30)
            # "Sample Input 1" recurs on a third of the pages because every
            # problem has one, and 1996 heads every page with a bare "Problem".
            # Structure is not furniture.
            and not STRUCTURAL.match(l["text"])
        )
    ]


def find_problems(lines):
    """
    Index of every problem heading in a combined set, with the letter printed
    beside it where the paper prints one.
    """
    heads = []
    for i, line in enumerate(lines):
        m = PROBLEM_HEAD.match(line["text"])
        if not m:
            continue
        letter, rest = m.group(1), m.group(2).strip()
        # "Problem" alone, or with the letter, starts a problem; a sentence
        # beginning "Problem solving is..." does not.
        if rest and not letter:
            continue
        if len(rest) > 40:
            continue
        # Headings are set larger or bolder than the body around them.
        if not (line["bold"] or line["size"] > 12):
            continue
        heads.append({"index": i, "letter": letter, "trailing": rest})
    return heads
# Top-level items are bulleted, nested ones dashed. The marker sometimes comes
# back from the PDF wrapped in the bold run that follows it.
ITEM = re.compile(r"^([•‣]|[––-]\s)")
ITEM_MARKUP = re.compile(r"^(\*\*)?\s*[•‣––-](\*\*)?\s*")


def figure_start(lines, idx):
    """
    Index of the first line belonging to the figure above a caption.

    Axis numbers and keys inside a drawing are real text, so they arrive as
    lines like "1 2 3 4 5" or "• contest" sitting between the last sentence and
    the caption. They are part of the picture, not of the statement: walk back
    over anything narrow or indented and stop at the first full-width line of
    prose.
    """
    i = idx
    while i > 0:
        prev = lines[i - 1]
        if prev["page"] != lines[idx]["page"]:
            break
        if prev["mono"] or prev["heading"]:
            break
        # A figure can sit in the middle of a list; its items are statement.
        if ITEM.match(prev["text"]):
            break
        # Labels inside a drawing are short. A line of body width is prose,
        # however it is indented.
        if prev["x1"] - prev["x0"] > 250:
            break
        i -= 1
    return i


def render_figure(doc, lines, start, idx, slug, imgdir, webroot):
    """
    Crop the artwork sitting above a "Figure n:" caption.

    Some figures are embedded rasters and some are drawn with vector operators,
    so rather than pull images out of the PDF this renders the band between the
    last line of prose and the caption – whatever is in it, at 2x.
    """
    caption = lines[idx]
    page = doc[caption["page"]]
    top = page.rect.y0
    if start > 0 and lines[start - 1]["page"] == caption["page"]:
        top = lines[start - 1]["bottom"]
    band = fitz.Rect(page.rect.x0, top + 2, page.rect.x1, caption["top"] - 2)
    if band.height < 20:
        return None
    pix = page.get_pixmap(clip=band, matrix=fitz.Matrix(2, 2), alpha=False)
    name = f"{slug}.webp"
    os.makedirs(imgdir, exist_ok=True)
    # PyMuPDF writes no WebP; Pillow does, and trims the page margins on the way.
    img = Image.open(io.BytesIO(pix.tobytes("png"))).convert("RGB")
    box = ImageOps.invert(img).getbbox()
    if box:
        img = img.crop((max(box[0] - 8, 0), max(box[1] - 8, 0), box[2] + 8, box[3] + 8))
    img.save(os.path.join(imgdir, name), "WEBP", quality=88, method=4)
    return {"src": f"{webroot}/{name}", "width": img.width, "height": img.height}


def mono_block(run):
    """
    A run of fixed-pitch lines -> a fenced block with its columns intact.

    Leading whitespace does not survive extraction, and the papers of the 1990s
    draw figures in ASCII, so indentation is recovered from where each line
    starts on the page rather than from its text.
    """
    # Where the leading spaces survived extraction, they are the layout.
    if any(l["raw"][:1].isspace() for l in run):
        out = [l["raw"] for l in run]
    else:
        left = min(l["x0"] for l in run)
        widths = [
            (l["x1"] - l["x0"]) / len(l["raw"]) for l in run if len(l["raw"]) > 3
        ]
        width = sorted(widths)[len(widths) // 2] if widths else 6.0
        out = [
            " " * max(int(round((l["x0"] - left) / width)), 0) + l["raw"]
            for l in run
        ]
    # A common indent on every line is margin, not structure.
    pad = min((len(l) - len(l.lstrip()) for l in out if l.strip()), default=0)
    return "```\n" + "\n".join(l[pad:] for l in out).rstrip() + "\n```"


def build_body(doc, lines, i, end, slug, imgdir, webroot):
    """Lines [i, end) of a problem -> markdown."""
    body = []

    # Figures: each caption owns the band of lines above it, which are the
    # picture's own labels rather than statement text.
    captions, furniture = {}, set()
    if imgdir:
        for k in range(i, end):
            if CAPTION.match(lines[k]["text"]):
                start = max(figure_start(lines, k), i)
                captions[k] = start
                furniture.update(range(start, k))

    # Body. Sample blocks are two columns of monospace under paired headings;
    # everything else is prose, joined into paragraphs by vertical gaps.
    para = []
    prev_y = None
    fig_no = 0
    bullet_x = None  # set while a list item is still taking continuation lines

    def flush():
        if para:
            body.append(" ".join(para))
            para.clear()

    while i < end:
        line = lines[i]
        m = SAMPLE.match(line["text"])
        if m:
            flush()
            kind, n = m.group(1).title(), m.group(2)
            suffix = f" {n}" if n else ""
            # Two layouts: input and output side by side under paired headings,
            # or one under the other with a heading each.
            j = i + 1
            paired = j < end and abs(lines[j]["y"] - line["y"]) < 2
            if paired:
                j += 1
            split = max(l["x"] for l in lines[i:j]) - 1
            left, right = [], []
            while j < end and lines[j]["mono"]:
                side = left if (not paired or lines[j]["x"] < split) else right
                side.append((lines[j]["y"], lines[j]["text"]))
                j += 1
            # Columns interleave in document order; each reads top to bottom.
            left = [t for _, t in sorted(left)]
            right = [t for _, t in sorted(right)]
            if paired:
                body.append(f"**Sample Input{suffix}**")
                body.append("```\n" + "\n".join(left).rstrip() + "\n```")
                body.append(f"**Sample Output{suffix}**")
                body.append("```\n" + "\n".join(right).rstrip() + "\n```")
            else:
                body.append(f"**Sample {kind}{suffix}**")
                body.append("```\n" + "\n".join(left).rstrip() + "\n```")
            i = j
            prev_y = None
            bullet_x = None
            continue

        if line["heading"]:
            flush()
            body.append(f"### {line['text']}")
            i += 1
            prev_y = None
            bullet_x = None
            continue

        if i in furniture:
            i += 1
            continue

        if i in captions:
            flush()
            fig_no += 1
            fig = render_figure(
                doc, lines, captions[i], i, f"{slug}-fig{fig_no}", imgdir, webroot
            )
            # Captions wrap; the continuation lines are part of the caption.
            parts = [line_markdown(line["spans"])]
            j, last_y = i + 1, line["y"]
            while (
                j < end
                and j not in captions
                and not lines[j]["heading"]
                and not lines[j]["mono"]
                and lines[j]["page"] == line["page"]
                and lines[j]["y"] - last_y < 16
            ):
                parts.append(line_markdown(lines[j]["spans"]))
                last_y = lines[j]["y"]
                j += 1
            # The caption already reads "**Figure 1:** …"; alt text takes no
            # markup, and the visible line should not double the bold.
            caption = " ".join(parts)
            plain = re.sub(r"\*+", "", caption).strip()
            if fig:
                body.append(f"![{plain}]({fig['src']})")
                body.append(f"*{plain}*")
            # A caption whose art had no renderable band (a reference to a table,
            # or a duplicate) is dropped rather than left floating.
            i = j
            prev_y = None
            bullet_x = None
            continue

        # Fixed-pitch text is data or a drawing – either way it is literal, and
        # reflowing it into a paragraph would destroy it. The papers before 2011
        # rarely label their samples, so this is what preserves them.
        if line["mono"]:
            flush()
            j = i
            while j < end and lines[j]["mono"]:
                j += 1
            body.append(mono_block(lines[i:j]))
            i = j
            prev_y = None
            bullet_x = None
            continue

        text = line_markdown(line["spans"])
        if ITEM.match(line["text"]):
            flush()
            # Dashed items are nested under the bullet above them.
            indent = "  " if not line["text"].startswith("•") else ""
            body.append(f"{indent}- " + ITEM_MARKUP.sub("", text, count=1).strip())
            bullet_x = line["x"]
            i += 1
            prev_y = line["y"]
            continue

        # A list item wraps onto lines indented past its bullet; those belong to
        # the item, not to a new paragraph.
        if (
            bullet_x is not None
            and line["x"] > bullet_x + 2
            and prev_y is not None
            and line["y"] - prev_y < 20
        ):
            body[-1] = f"{body[-1]} {text}"
            prev_y = line["y"]
            i += 1
            continue
        bullet_x = None

        # A gap wider than a line means a new paragraph.
        if prev_y is not None and line["y"] - prev_y > 16:
            flush()
        para.append(text)
        prev_y = line["y"]
        i += 1

    flush()
    return tidy("\n\n".join(body).strip())


def tidy(md):
    """
    Final cleanups on an assembled statement.

    A tall two-dimensional construct – a `cases` brace, a matrix – extracts as
    separate lines that this line-based reader cannot reassemble, leaving empty
    `$$ $$` where the brace was. An empty maths span stops KaTeX, so drop them;
    the pieces survive as inline fragments, which is degraded but not broken.
    """
    # Fenced blocks are literal – their spacing is data – so tidy only the prose
    # between them.
    out = []
    for k, part in enumerate(re.split(r"(```[\s\S]*?```)", md)):
        if k % 2 == 1:
            out.append(part)
            continue
        # Only the empty *display* form is safe to delete: an empty inline
        # "$ $" cannot be told from the gap between two spans ("$a$ $b$").
        part = re.sub(r"\$\$\s*\$\$", "", part)
        part = re.sub(r"[ \t]{2,}", " ", part)
        part = re.sub(r"\n[ \t]+", "\n", part)
        out.append(part)
    return re.sub(r"\n{3,}", "\n\n", "".join(out)).strip()


def parse(path, slug=None, imgdir=None, webroot=None):
    """One problem PDF (2025 onwards) -> {letter, title, time_limit, statement}."""
    doc = fitz.open(path)
    lines = collect_lines(doc)

    letter = title = time_limit = None
    i = 0
    # Header: "Problem B" / "Blackboard Game" / "Time limit: 1 second".
    while i < len(lines):
        text = lines[i]["text"]
        m = re.match(r"^Problem ([A-Z])$", text)
        if m and letter is None:
            letter, i = m.group(1), i + 1
            continue
        if letter and title is None:
            title, i = text, i + 1
            continue
        m = re.match(r"^Time limit: (.+)$", text)
        if m:
            time_limit, i = m.group(1), i + 1
            continue
        break

    return {
        "letter": letter,
        "title": title,
        "time_limit": time_limit,
        "statement": build_body(doc, lines, i, len(lines), slug, imgdir, webroot),
    }


def parse_set(path, year, imgdir=None, webroot=None):
    """A whole problem set (1991-2024) -> a list of problems in paper order."""
    doc = fitz.open(path)
    lines = drop_boilerplate(collect_lines(doc), doc.page_count)
    heads = find_problems(lines)
    out = []
    for n, head in enumerate(heads, start=1):
        i = head["index"]
        end = heads[n]["index"] if n < len(heads) else len(lines)
        # The title is whatever follows the heading – on the same line in some
        # years, on the next line in others. 2007 extracts as "Problem A+",
        # so trailing punctuation alone does not count as a title.
        title = head["trailing"]
        if not re.search(r"[A-Za-z0-9]{2}", title):
            title = ""
        if not title and i + 1 < end:
            title = lines[i + 1]["text"]
            i += 1
        slug = "icpc-%d-d1-p%d" % (year, n)
        out.append(
            {
                "letter": head["letter"],
                "title": title.strip(" .:"),
                "time_limit": None,
                "statement": build_body(
                    doc, lines, i + 1, end, slug, imgdir, webroot
                ),
            }
        )
    return out


def fetch(year, workdir):
    os.makedirs(workdir, exist_ok=True)
    index = get(INDEX % year).decode("utf-8")
    hrefs = re.findall(r'href="(problems/([A-Z])-[^"]+\.pdf)"', index)
    out = []
    for href, letter in hrefs:
        path = os.path.join(workdir, os.path.basename(href))
        if not os.path.exists(path):
            io.open(path, "wb").write(get(BASE % year + href, timeout=120))
        out.append((letter, path))
    return sorted(out)


def fetch_set(year, url, workdir):
    """Download one combined problem set."""
    os.makedirs(workdir, exist_ok=True)
    path = os.path.join(workdir, "%d.pdf" % year)
    if not os.path.exists(path):
        io.open(path, "wb").write(get(url, timeout=300))
    return path


def sources():
    here = os.path.dirname(os.path.abspath(__file__))
    return json.load(io.open(os.path.join(here, "icpc_sources.json"), encoding="utf-8"))


def record(year, number, p, slug):
    return {
        "competition": "icpc",
        "year": year,
        "day": 1,
        "number": number,
        # The letter the paper prints. It is not always the alphabet from A:
        # the 2022 set runs P to Z, and a few years skip a letter.
        "label": p["letter"],
        "points": None,
        "proposer": None,
        "title": p["title"],
        "time_limit": p["time_limit"],
        # The transcript is the statement; there is no crop and no extracted
        # text layer to fall back on, so these stay empty by design.
        "statement_text": "",
        "solution_text": "",
        "text_ok": True,
        "slug": slug,
    }


def run_year(year, outdir):
    """Transcribe one edition, from whichever source the organisers used."""
    imgdir = os.path.join(outdir, "problems")
    workdir = os.path.join(outdir, "icpc-pdf")
    src = sources()
    problems, transcripts = [], {}

    if str(year) in src["sets"]:
        path = fetch_set(year, src["sets"][str(year)], workdir)
        parsed = parse_set(path, year, imgdir=imgdir, webroot="/problems")
    else:
        # Published as one PDF per problem.
        parsed = []
        for letter, path in fetch(year, os.path.join(workdir, str(year))):
            slug = "icpc-%d-d1-p%d" % (year, ord(letter) - 64)
            parsed.append(parse(path, slug=slug, imgdir=imgdir, webroot="/problems"))

    for n, p in enumerate(parsed, start=1):
        slug = "icpc-%d-d1-p%d" % (year, n)
        problems.append(record(year, n, p, slug))
        transcripts[slug] = {"statement": p["statement"]}

    io.open(
        os.path.join(outdir, "icpc-%d-problems.json" % year), "w", encoding="utf-8"
    ).write(json.dumps(problems, ensure_ascii=False, indent=1))
    io.open(
        os.path.join(outdir, "icpc-%d-transcripts.json" % year), "w", encoding="utf-8"
    ).write(json.dumps(transcripts, ensure_ascii=False, indent=1))

    letters = "".join(p["label"] or "?" for p in problems)
    short = [p["slug"] for p in problems if len(transcripts[p["slug"]]["statement"]) < 400]
    print(
        f"{year}: {len(problems):2} problems [{letters}]"
        + (f"  SHORT: {', '.join(short)}" if short else ""),
        flush=True,
    )
    return problems


def main():
    outdir = sys.argv[2] if len(sys.argv) > 2 else "."
    if sys.argv[1] == "all":
        years = sorted(int(y) for y in sources()["sets"]) + [2025]
    else:
        years = [int(sys.argv[1])]
    for year in years:
        run_year(year, outdir)


if __name__ == "__main__":
    main()
