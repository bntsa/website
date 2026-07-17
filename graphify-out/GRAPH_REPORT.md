# Graph Report - db  (2026-07-17)

## Corpus Check
- 76 files · ~26,247 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 430 nodes · 769 edges · 33 communities (13 shown, 20 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 18 edges (avg confidence: 0.77)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `55eaaa70`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Landing Page Decor
- Admin Table Import Tool
- NPM Dependencies
- TypeScript Compiler Config
- Dev Tooling Dependencies
- Ocean Scene Animation
- Boilerplate README & Branding
- TS Reference Libs
- Admin Layout & Navbar
- Main App Layout & Nav
- Root App Layout
- Main Page & Search
- Profile Schema
- Default Icon Assets
- ESLint Config
- Next.js Config
- PostCSS Config
- generator.ts
- AmoebaeGame.tsx
- README.md
- Vercel Triangle Logo
- app/page.tsx
- create-next-app
- Geist Font
- Learn Next.js Tutorial
- next/font
- Next.js Documentation
- Next.js GitHub Repository
- Vercel Platform (Deployment)
- layout.tsx
- page.tsx
- page.tsx
- page.tsx

## God Nodes (most connected - your core abstractions)
1. `ContestRunner()` - 17 edges
2. `compilerOptions` - 16 edges
3. `SetupScreen()` - 14 edges
4. `saveAttempt()` - 14 edges
5. `reconcile()` - 14 edges
6. `ReviewScreen()` - 12 edges
7. `loadMeta()` - 10 edges
8. `subscribeStore()` - 9 edges
9. `attempt()` - 8 edges
10. `generateRegions()` - 8 edges

## Surprising Connections (you probably didn't know these)
- `Next.js Wordmark Logo` --references--> `Next.js`  [INFERRED]
  public/next.svg → README.md
- `Vercel Triangle Logo` --references--> `Vercel`  [INFERRED]
  public/vercel.svg → README.md
- `normalize()` --references--> `PROBLEM_TYPES`  [EXTRACTED]
  scripts/mathnet/normalize.ts → app/contests/lib/types.ts
- `File Icon (document/page glyph)` --semantically_similar_to--> `Globe Icon`  [INFERRED] [semantically similar]
  public/file.svg → public/globe.svg
- `File Icon (document/page glyph)` --semantically_similar_to--> `Window Icon (browser window glyph)`  [INFERRED] [semantically similar]
  public/file.svg → public/window.svg

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Default create-next-app Icon Assets** — public_file_file_icon, public_globe_globe_icon, public_window_window_icon [INFERRED 0.75]
- **Next.js/Vercel Branding and Documentation** — readme_next_js, readme_vercel, public_next_next_js_logo, public_vercel_vercel_logo [INFERRED 0.80]

## Communities (33 total, 20 thin omitted)

### Community 0 - "Landing Page Decor"
Cohesion: 0.05
Nodes (39): BubbleConfig, Bubbles(), makeBubbles(), BannerPlane(), Buoy(), Chest(), Chevron(), Crab() (+31 more)

### Community 1 - "Admin Table Import Tool"
Cohesion: 0.10
Nodes (20): addContest(), addProfiles(), addResults(), formatName(), names, namesToAdd, geistMono, geistSans (+12 more)

### Community 2 - "NPM Dependencies"
Cohesion: 0.10
Nodes (21): katex, mongoose, motion, next, dependencies, katex, mongoose, motion (+13 more)

### Community 3 - "TypeScript Compiler Config"
Cohesion: 0.06
Nodes (30): ./*, dom, dom.iterable, esnext, **/*.mts, .next/dev/types/**/*.ts, next-env.d.ts, .next/types/**/*.ts (+22 more)

### Community 4 - "Dev Tooling Dependencies"
Cohesion: 0.07
Nodes (27): eslint, eslint-config-next, devDependencies, eslint, eslint-config-next, tailwindcss, @tailwindcss/postcss, @types/mongoose (+19 more)

### Community 5 - "Ocean Scene Animation"
Cohesion: 0.10
Nodes (48): CountdownTimer(), FacetOption, TopicCounts, HistoryScreen(), finishAttempt(), buildShareLink(), formatClock(), formatDate() (+40 more)

### Community 7 - "TS Reference Libs"
Cohesion: 0.06
Nodes (46): MarkdownErrorBoundary, MathMarkdown(), buildAttempt(), normalizeTexDelimiters(), fetchIndex(), LoadedIndex, loadIndex(), AttemptProblem (+38 more)

### Community 8 - "Admin Layout & Navbar"
Cohesion: 0.24
Nodes (12): hashSeed(), mulberry32(), Rand, randInt(), shuffle(), EMPTY_FILTERS, filterPool(), matchesFilters() (+4 more)

### Community 10 - "Root App Layout"
Cohesion: 0.40
Nodes (3): geistMono, geistSans, metadata

### Community 11 - "Main Page & Search"
Cohesion: 0.31
Nodes (7): fetchContestProblems(), fetchProblemContent(), fetchRow(), imageCache, RawRowResponse, sleep(), StaleIndexError

### Community 13 - "Default Icon Assets"
Cohesion: 0.67
Nodes (3): File Icon (document/page glyph), Globe Icon, Window Icon (browser window glyph)

### Community 17 - "generator.ts"
Cohesion: 0.10
Nodes (39): AmoebaeGame(), clampSize(), dailySeed(), GRADE_LABEL, parseDifficulty(), REGION_COLORS, SaveV1, SIZES (+31 more)

### Community 19 - "README.md"
Cohesion: 0.50
Nodes (3): Deploy on Vercel, Getting Started, Learn More

## Knowledge Gaps
- **135 isolated node(s):** `BubbleConfig`, `DecorProps`, `Swimmer`, `FAR_SWIMMERS`, `NEAR_SWIMMERS` (+130 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **20 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `dependencies` connect `NPM Dependencies` to `Dev Tooling Dependencies`?**
  _High betweenness centrality (0.008) - this node is a cross-community bridge._
- **Why does `PROBLEM_TYPES` connect `TS Reference Libs` to `Ocean Scene Animation`?**
  _High betweenness centrality (0.006) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `ContestRunner()` (e.g. with `getMetaSnapshot()` and `getServerAttemptSnapshot()`) actually correct?**
  _`ContestRunner()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **Are the 4 inferred relationships involving `SetupScreen()` (e.g. with `getMetaSnapshot()` and `getServerAttemptSnapshot()`) actually correct?**
  _`SetupScreen()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **What connects `BubbleConfig`, `DecorProps`, `Swimmer` to the rest of the system?**
  _135 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Landing Page Decor` be split into smaller, more focused modules?**
  _Cohesion score 0.05376972530683811 - nodes in this community are weakly interconnected._
- **Should `Admin Table Import Tool` be split into smaller, more focused modules?**
  _Cohesion score 0.1036036036036036 - nodes in this community are weakly interconnected._