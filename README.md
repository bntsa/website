# bentsa.eu

Personal website made mostly using Claude Fable 5. Built with [Next.js](https://nextjs.org) (App Router), React, TypeScript and CSS Modules; deployed on [Vercel](https://vercel.com).

## What's on the site

### Olympiad Profile Database — `/db`

Look up people's results from international science olympiads in one place.

- Search a name on `/db` to open its profile page with every recorded contest result.
- Data lives in a Supabase Postgres database (`profiles`, `comps`, `results` tables) queried directly from the browser with the public anon key.
- `/db/admin` is a password-gated (Supabase Auth) data-entry area where contest result sheets are uploaded as CSV; column meanings are auto-guessed and can be corrected before insert.

### Amoebae — `/amoebae`

Sudoku with amoeba-shaped regions instead of boxes. Every puzzle is generated in the browser with a **guaranteed unique solution**:

- Choose a grid size (4–9) and difficulty; the seeded generator (`app/amoebae/engine/`) partitions the grid into amoebas, solves it exactly, and grades the clue set.
- Supports notes, undo, keyboard play, a shareable *Daily* puzzle, and share links that reproduce any puzzle via `?seed`, `?n`, `?d`.
- Progress autosaves to `localStorage`.

### Contest Simulator — `/contests`

Practise for maths olympiads with timed mock papers built from the [MathNet dataset](https://huggingface.co/datasets/ShadenA/MathNet) (~26,700 English problems from 900+ competitions — IMO, APMO, national olympiads and more).

**How to use it:**

1. **Build a paper** on `/contests`: filter the pool by country, competition, topic and problem type, then pick 1–8 problems and a time limit. An optional seed makes the same filters reproduce the same paper.
2. **Race the clock** on the contest screen: navigate problems, flag the tricky ones, and type your working into the notes panel (autosaved locally). The timer survives reloads — closing the tab does not stop the contest.
3. **Review** when you finish (or time runs out): official solutions and final answers are revealed next to your notes, with figures and full LaTeX rendering (KaTeX).
4. **Share** a paper: the review screen's *Copy share link* button produces a `/contests?p=…&t=…` URL that gives a friend the exact same problems and time limit.
5. **History** keeps your past attempts in this browser's `localStorage` — nothing leaves your device. There are no accounts and (for now) no grading; comparing your work against the official solutions is the point.

Problem text is fetched on demand from the HuggingFace datasets-server API; only a compact problem index (`public/contests/index.json`) ships with the site.

## Development



### Rebuilding the contest problem index

`scripts/build-mathnet-index.ts` crawls the MathNet dataset through the HuggingFace `/rows` API, filters to English/untagged problems, normalizes competition names, and writes `public/contests/index.json` + `index-meta.json`.

- Pages are cached in `scripts/.cache/mathnet/` (gitignored), so re-runs after tweaking filters take seconds; a cold full crawl takes a while because HuggingFace rate-limits and the script politely waits out the 429s.
- If the dataset gets a new revision, the app detects the mismatch at contest start ("problem pool outdated") — rerun with `--refetch`.
- `--limit N` builds a partial index for testing (do not commit it), `--delay ms` tunes request pacing.

## Repository layout

```
app/_landing/     landing page scene, project cards (projects.ts is the catalog)
app/db/           Olympiad Profile Database (Supabase client, search, admin upload)
app/amoebae/      Amoebae game + pure-TS puzzle engine (generator, solver, grader, rng)
app/contests/     Contest Simulator (setup / run / review / history + lib/ + components/)
scripts/          maintenance scripts, run with npx tsx
public/contests/  generated MathNet problem index (committed)
```


## Credits

- Contest problems from the [MathNet dataset](https://huggingface.co/datasets/ShadenA/MathNet) by ShadenA, licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Fonts: Geist, Geist Mono and Baloo 2 via `next/font`.
