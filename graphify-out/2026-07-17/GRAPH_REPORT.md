# Graph Report - db  (2026-07-14)

## Corpus Check
- 42 files · ~10,829 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 234 nodes · 326 edges · 29 communities (14 shown, 15 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 4 edges (avg confidence: 0.74)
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

## God Nodes (most connected - your core abstractions)
1. `compilerOptions` - 16 edges
2. `attempt()` - 8 edges
3. `formatName()` - 7 edges
4. `include` - 7 edges
5. `generateRegions()` - 6 edges
6. `shuffle()` - 6 edges
7. `countSolutions()` - 6 edges
8. `randomSolve()` - 6 edges
9. `addProfiles()` - 6 edges
10. `addResults()` - 6 edges

## Surprising Connections (you probably didn't know these)
- `Next.js Wordmark Logo` --references--> `Next.js`  [INFERRED]
  public/next.svg → README.md
- `Vercel Triangle Logo` --references--> `Vercel`  [INFERRED]
  public/vercel.svg → README.md
- `File Icon (document/page glyph)` --semantically_similar_to--> `Globe Icon`  [INFERRED] [semantically similar]
  public/file.svg → public/globe.svg
- `File Icon (document/page glyph)` --semantically_similar_to--> `Window Icon (browser window glyph)`  [INFERRED] [semantically similar]
  public/file.svg → public/window.svg
- `Puzzle` --references--> `Grade`  [EXTRACTED]
  app/amoebae/engine/generator.ts → app/amoebae/engine/grader.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Default create-next-app Icon Assets** — public_file_file_icon, public_globe_globe_icon, public_window_window_icon [INFERRED 0.75]
- **Next.js/Vercel Branding and Documentation** — readme_next_js, readme_vercel, public_next_next_js_logo, public_vercel_vercel_logo [INFERRED 0.80]

## Communities (29 total, 15 thin omitted)

### Community 0 - "Landing Page Decor"
Cohesion: 0.11
Nodes (20): BannerPlane(), Buoy(), Chest(), Chevron(), Crab(), DecorProps, Fish(), Island() (+12 more)

### Community 1 - "Admin Table Import Tool"
Cohesion: 0.17
Nodes (16): addContest(), addProfiles(), addResults(), formatName(), names, namesToAdd, Auth(), getHeaders() (+8 more)

### Community 2 - "NPM Dependencies"
Cohesion: 0.09
Nodes (21): mongoose, motion, next, dependencies, mongoose, motion, next, react (+13 more)

### Community 3 - "TypeScript Compiler Config"
Cohesion: 0.10
Nodes (21): ./*, dom, dom.iterable, esnext, compilerOptions, allowJs, esModuleInterop, incremental (+13 more)

### Community 4 - "Dev Tooling Dependencies"
Cohesion: 0.11
Nodes (19): eslint, eslint-config-next, devDependencies, eslint, eslint-config-next, tailwindcss, @tailwindcss/postcss, @types/mongoose (+11 more)

### Community 5 - "Ocean Scene Animation"
Cohesion: 0.22
Nodes (7): BubbleConfig, Bubbles(), makeBubbles(), Seaweed(), Project, PROJECTS, mulberry32()

### Community 7 - "TS Reference Libs"
Cohesion: 0.20
Nodes (9): **/*.mts, .next/dev/types/**/*.ts, next-env.d.ts, .next/types/**/*.ts, node_modules, **/*.ts, **/*.tsx, exclude (+1 more)

### Community 8 - "Admin Layout & Navbar"
Cohesion: 0.33
Nodes (4): geistMono, geistSans, metadata, AdminBar()

### Community 10 - "Root App Layout"
Cohesion: 0.40
Nodes (3): geistMono, geistSans, metadata

### Community 13 - "Default Icon Assets"
Cohesion: 0.67
Nodes (3): File Icon (document/page glyph), Globe Icon, Window Icon (browser window glyph)

### Community 17 - "generator.ts"
Cohesion: 0.18
Nodes (21): attempt(), carve(), Difficulty, Grade, gradePuzzle(), solveWithSingles(), generateRegions(), isConnected() (+13 more)

### Community 18 - "AmoebaeGame.tsx"
Cohesion: 0.18
Nodes (12): AmoebaeGame(), clampSize(), dailySeed(), GRADE_LABEL, REGION_COLORS, SaveV1, SIZES, generatePuzzle() (+4 more)

### Community 19 - "README.md"
Cohesion: 0.50
Nodes (3): Deploy on Vercel, Getting Started, Learn More

## Knowledge Gaps
- **92 isolated node(s):** `BubbleConfig`, `DecorProps`, `waveBack`, `waveMid`, `waveFront` (+87 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **15 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `devDependencies` connect `Dev Tooling Dependencies` to `NPM Dependencies`?**
  _High betweenness centrality (0.020) - this node is a cross-community bridge._
- **Why does `compilerOptions` connect `TypeScript Compiler Config` to `TS Reference Libs`?**
  _High betweenness centrality (0.014) - this node is a cross-community bridge._
- **What connects `BubbleConfig`, `DecorProps`, `waveBack` to the rest of the system?**
  _92 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Landing Page Decor` be split into smaller, more focused modules?**
  _Cohesion score 0.10574712643678161 - nodes in this community are weakly interconnected._
- **Should `NPM Dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.09090909090909091 - nodes in this community are weakly interconnected._
- **Should `TypeScript Compiler Config` be split into smaller, more focused modules?**
  _Cohesion score 0.09523809523809523 - nodes in this community are weakly interconnected._
- **Should `Dev Tooling Dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.10526315789473684 - nodes in this community are weakly interconnected._