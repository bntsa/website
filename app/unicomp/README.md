# UniComp

> UniComp lives inside the bentsa.eu site at `app/unicomp/` (served at `/unicomp`).
> Its data is in `data/`, its crops in `public/problems/`, its pipeline in
> `scripts/unicomp/`, and its shared components in `components/` and `lib/` at the
> repo root. It was previously a standalone project; that copy has been retired.

A browsable archive of problems, official solutions and results from
competitions for university students. Inspired by
[mathnet.mit.edu](https://mathnet.mit.edu/), but aimed at collegiate contests
rather than high-school olympiads.

Two competitions are on file:

- The **International Mathematics Competition for University Students (IMC)**,
  1994–2025 – 32 editions, 344 problems, every one with its official solution,
  plus mirrored individual and team standings.
- The **ICPC World Finals**, 1991–2025 – 35 editions, 358 problems transcribed
  from the organisers' problem sets, plus team standings for 1999–2025. Finals
  before 1991 are scans of the printed papers, too rough to transcribe, so each
  links its official PDF; standings before 1999 are not published in a form to
  mirror. The ICPC ranks teams, not individuals, by problems solved and penalty
  time – so its scoreboard is a team standing, not a per-problem table.

A contestant who competed in both – 74 people did, Gennady Korotkevich among
them – shows both competitions in one profile: their IMC papers marked problem
by problem, their ICPC finals as team placings with medals.

## Running it

```bash
npm install
npm run dev   # UniComp is served at /unicomp
```

Then open <http://localhost:3000>.

## How the site is laid out

| Route | What it shows |
| --- | --- |
| `/` | Landing page: contestant search, statistics, recent editions, sample problems |
| `/browse` | Explorer – keyword search over statements, filters by paper and decade |
| `/competitions` | Index of competitions in the dataset |
| `/competitions/[slug]` | Every edition of one competition, with hosts and scoreboard links |
| `/competitions/[slug]/[year]` | One edition's papers, statements inline |
| `/competitions/[slug]/[year]/results` | Individual scoreboard and team standings |
| `/problems/[slug]` | One problem, with the solution hidden behind a toggle |
| `/results` | Cross-year search for contestants and universities |
| `/about` | Data provenance and known gaps |

`/results` accepts `?who=` for a name query, `?uni=` to open one university's
roster (`?uni=*` unions every spelling the query matched), and `?person=` for a
single contestant's record across every edition they entered, marked problem by
problem.

A name query returns one row per contestant, not one per entry, carrying every
university they are on file under and every edition they sat. The edition index
itself lives on `/competitions`, which is where `/results` points for it.

Problem slugs are `<competition>-<year>-d<day>-p<number>`, e.g. `imc-2025-d1-p1`
or `icpc-2025-d1-p3`. Results are keyed `<competition>-<year>`. A year alone is
not unique once a second competition is on file, which is why both carry the
slug.

What a page prints comes from the competition's `format`: the ICPC has one
sitting and lettered problems, so its pages say "Problem C" and never "Day 1",
while the IMC's two-paper editions say both.

## Where the data comes from

Two JSON files under `data/` drive everything:

- **`problems.json`** – one record per problem: year, day, number, points,
  proposer, extracted statement/solution text, and the paths of the rendered
  crops.
- **`results.json`** – keyed `<competition>-<year>`. An IMC edition carries an
  individual scoreboard and a derived team ranking; an ICPC edition carries the
  team standings (rank, university, team name, three members, problems solved,
  penalty, medals). Both may also link official result files.

`public/people-index.json` is generated from `results.json` and `problems.json`
by `npm run unicomp:index` (which `prebuild` runs). It is a dictionary-encoded
flattening of every contestant row – IMC entrants with their per-problem marks,
ICPC team members with their team and placing – about 1 MB raw, ~230 KB gzipped,
fetched only when someone actually searches, so it never enters the page bundle.
A person is one row per edition regardless of competition, and the search folds
those rows by name, which is what puts an IMC paper and an ICPC final in the
same profile.

The builder also resolves each year's score columns to problem slugs, so the
marks on a contestant profile link to the right statements. Paper conventions
vary (day 2 restarts at problem 1 in 2016; 2020–22 ran four problems a day), and
the builder warns rather than guessing if the columns and problems disagree.

Everything else – routes, filters, statistics – is derived at build time.

### Two representations

**Every statement is real LaTeX** – all 344 of them, 1994–2025, hand-transcribed
into `data/transcripts.json` and typeset with KaTeX: selectable, copyable and
reflowing on small screens. The single exception is `2014-d1-p5`, whose
statement carries a diagram that the text cannot stand in for; it keeps its
crop. Solutions still render as a crop of the original page throughout.

Transcripts live in their own file rather than in `problems.json`, because that
file is regenerated from the PDF and would overwrite them. Validate them with:

```bash
node scripts/unicomp/check_transcripts.js
```

which compiles every formula through KaTeX and fails on anything it cannot
typeset. To add more, write a partial file keyed by slug and merge it:

```bash
node scripts/unicomp/merge_transcripts.js my-year.json
```

### Why anything is an image at all

The source is the official IMC problems-and-solutions collection, a 279-page
PDF assembled from three decades of separately typeset papers. Its layout is
wildly inconsistent: different LaTeX classes per era, one year imposed as a
two-up booklet, another rotated to landscape, several with fonts that carry no
usable character map.

Re-keying the mathematics into LaTeX risks silently corrupting problems – a lost
subscript changes what is being asked – so each statement and each solution is
also rendered as a crop of the original page at 2.5&times; scale, with the paper
made transparent and the ink black so a single image serves both the light and
dark themes. A text layer is extracted alongside for search, previews and screen
readers.

The crops are what a problem falls back to when it has no transcript, and they
remain the reference the transcripts were checked against: every statement was
transcribed by reading its crop, because the extracted text layer flattens
matrices, drops subscripts, and for 2014 is unusable outright. Solutions are
long and dense enough that they are still served as crops.

### Regenerating the dataset

The extraction pipeline lives in `scripts/unicomp/` and needs Python with
`pymupdf` and `pillow`:

```bash
PDF="path/to/IMC 1994 to 2025 with solutions.pdf"
python scripts/unicomp/extract.py "$PDF"              # -> problems_raw.json
python scripts/unicomp/render.py "$PDF" public/problems  # -> crops + problems.json
python scripts/unicomp/results_fetch.py               # mirrors imc-math.org.uk
python scripts/unicomp/results_build.py               # -> results.json
```

`extract.py` segments the PDF into problems and records the page rectangles for
each statement and solution; `render.py` turns those into WebP crops plus
`problems.json`; `results_fetch.py` downloads the official results pages and
`results_build.py` normalises them into `results.json`. Move the two JSON files
into `data/` when you are happy with them.

The ICPC needs none of that, because the organisers publish the problem sets
themselves. `scripts/unicomp/icpc_sources.json` lists every one – a PDF per finals from
[icpc.global/worldfinals/past-problems](https://icpc.global/worldfinals/past-problems),
with the pre-1991 scans kept separate:

```bash
python scripts/unicomp/icpc_wf.py all build/           # transcribe every year in the manifest
cp build/problems/*.webp public/problems/
for f in build/icpc-*-problems.json; do node scripts/unicomp/merge_problems.js "$f"; done
for f in build/icpc-*-transcripts.json; do node scripts/unicomp/merge_transcripts.js "$f"; done
node scripts/unicomp/check_transcripts.js              # every formula through KaTeX
```

`icpc_wf.py` reads the statements rather than cropping them, and copes with
three decades of house style: the 2025 finals publish one PDF per problem, the
rest one PDF per set, and the running banner that identifies each is dropped by
frequency rather than by hard-coded wording. From 2011 on the PDFs are set in
LaTeX, which marks mathematics by font – prose in Nimbus, maths in Computer
Modern – so a run of CM spans becomes `$…$`, and a span set smaller and raised
above the baseline becomes `^{…}`. That last part is not cosmetic: taken as
plain text, `10^7` in a constraint reads as `107`. Sample input and output are
recovered as monospace and emitted as fenced code (so the honeycomb ASCII art
of the 1999 set survives); figures are re-rendered from the page – some are
embedded images, some vector drawings – and their labels, which are real text
sitting inside the picture, are dropped from the prose. The papers before 2011
have no Computer Modern at all: their maths is ASCII in the body font, and comes
through as prose, which is what it is.

`check_transcripts.js` and the browser both skip fenced code, so a `$200.00` in
a sample block is never mistaken for a maths delimiter.

ICPC standings come from a third party – the ICPC does not publish them in a
mirror-able form, but the [Competitive Programming Hall of
Fame](https://cphof.org/) does, 1999 onwards:

```bash
python scripts/unicomp/icpc_standings.py               # -> merges icpc-<year> into data/results.json
node scripts/unicomp/build_people_index.js             # re-fold contestants, both competitions
```

`icpc_standings.py` reads one row per team – university, team name, three
members, problems solved, penalty, medals and championship titles – and merges
`icpc-<year>` entries into `results.json` without touching the IMC ones. The
member names are the reason this runs at all: `build_people_index.js` indexes
them as team appearances, so anyone who also sat the IMC is folded into a single
profile. Cash prizes are dropped; a study archive has no use for them. Only
team-scored competitions contribute team appearances to the index – the IMC's
derived team ranking is skipped there, or its entrants would be listed twice.

## Adding another competition

Add an entry to `COMPETITIONS` in `lib/competitions.ts` – including its
`format` – and problem records carrying `competition`, `year`, `day`, `number`
and a slug built from them. No page or component names a competition: every
heading, breadcrumb and link reads `shortName` and `slug` off that entry, and
`competitionForProblem(p)` resolves a problem to the competition that set it.

`format` is what stops a page saying something untrue about a contest it was not
written for:

| Field | Meaning | IMC | ICPC |
| --- | --- | --- | --- |
| `scoring` | who the standings rank | `individual` | `team` |
| `numbering` | how a problem is named | `number` | `letter` |
| `papers` | sittings per edition | `2` | `1` |

Client components take a `CompetitionLabel` (`{ slug, shortName }`) as a prop
rather than importing `COMPETITIONS`, which keeps the editions list out of the
browser bundle.

A problem record may also carry a `label` (the letter the paper prints, where
it differs from the position – ICPC 2022 ran P–Z) and a `title` (its name,
where the competition gives one); both fall back gracefully when absent. An
edition with no problems on file renders its header and says so – linking
`paperUrl` if the record has one – so a competition can be added before its
whole history is transcribed.

## Credit

The problems, solutions and standings belong to the organisers of each
competition archived here, the problem proposers named on each paper, and the
contestants. IMC results are mirrored from
[imc-math.org.uk](https://www.imc-math.org.uk/); ICPC World Finals problems come
from [icpc.global](https://icpc.global/) and are © ICPC Foundation; ICPC
standings are mirrored from the community-run
[Competitive Programming Hall of Fame](https://cphof.org/).
