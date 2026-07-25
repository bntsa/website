# Graph Report - .  (2026-07-25)

## Corpus Check
- Large corpus: 884 files · ~1,487,615 words. Semantic extraction will be expensive (many Claude tokens). Consider running on a subfolder.

## Summary
- 468 nodes · 1061 edges · 19 communities (15 shown, 4 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 20 edges (avg confidence: 0.7)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- UniComp Static Pages
- Contest History & Facets UI
- Problem Rendering & Index Loading
- Amoebae Puzzle Game
- People Search & Results
- DB Admin Table Management
- Landing Decor - Sky & Sea
- Landing Decor - Shore & Flock
- Landing Decor - Sealife
- Contest RNG & Sampling
- Landing Ocean Section & Projects
- Landing Bubbles & RNG
- Landing Page Composition
- UniComp Layout & Theme Toggle
- Contests Layout & Attribution
- DB Nav & Layout
- Root App Layout
- Contest Review Page
- DB Profile Schema

## God Nodes (most connected - your core abstractions)
1. `ContestRunner()` - 17 edges
2. `SetupScreen()` - 14 edges
3. `saveAttempt()` - 14 edges
4. `reconcile()` - 14 edges
5. `YearPage()` - 14 edges
6. `COMPETITIONS` - 13 edges
7. `getCompetition()` - 13 edges
8. `ReviewScreen()` - 12 edges
9. `Home()` - 12 edges
10. `resultsFor()` - 12 edges

## Surprising Connections (you probably didn't know these)
- `generateStaticParams()` --references--> `COMPETITIONS`  [EXTRACTED]
  app/unicomp/competitions/[slug]/[year]/page.tsx → lib/competitions.ts
- `generateMetadata()` --calls--> `getCompetition()`  [EXTRACTED]
  app/unicomp/competitions/[slug]/[year]/page.tsx → lib/competitions.ts
- `generateMetadata()` --calls--> `getCompetition()`  [EXTRACTED]
  app/unicomp/competitions/[slug]/[year]/results/page.tsx → lib/competitions.ts
- `ResultsPage()` --calls--> `prizeClass()`  [EXTRACTED]
  app/unicomp/competitions/[slug]/[year]/results/page.tsx → lib/results.ts
- `generateMetadata()` --calls--> `getCompetition()`  [EXTRACTED]
  app/unicomp/competitions/[slug]/page.tsx → lib/competitions.ts

## Import Cycles
- None detected.

## Communities (19 total, 4 thin omitted)

### Community 0 - "UniComp Static Pages"
Cohesion: 0.07
Nodes (67): AboutPage(), host(), metadata, BrowsePage(), metadata, CompetitionsPage(), metadata, CompetitionPage() (+59 more)

### Community 1 - "Contest History & Facets UI"
Cohesion: 0.06
Nodes (60): CountdownTimer(), FacetOption, TopicCounts, HistoryScreen(), metadata, buildAttempt(), finishAttempt(), buildShareLink() (+52 more)

### Community 2 - "Problem Rendering & Index Loading"
Cohesion: 0.06
Nodes (44): MarkdownErrorBoundary, MathMarkdown(), normalizeTexDelimiters(), fetchIndex(), LoadedIndex, loadIndex(), AttemptProblem, AttemptSummary (+36 more)

### Community 3 - "Amoebae Puzzle Game"
Cohesion: 0.08
Nodes (44): AmoebaeGame(), clampSize(), dailySeed(), GRADE_LABEL, neverChanges(), onClient(), onServer(), parseDifficulty() (+36 more)

### Community 4 - "People Search & Results"
Cohesion: 0.12
Nodes (31): metadata, ContestantTable(), PeopleSearch(), ProfileView(), ResultsTable(), CompetitionLabel, Appearance, byScore() (+23 more)

### Community 5 - "DB Admin Table Management"
Cohesion: 0.11
Nodes (18): addContest(), addProfiles(), addResults(), formatName(), names, namesToAdd, metadata, AdminBar() (+10 more)

### Community 6 - "Landing Decor - Sky & Sea"
Cohesion: 0.13
Nodes (12): BannerPlane(), Buoy(), Chevron(), Fish(), Island(), Sailboat(), LeapingFish(), BANNER (+4 more)

### Community 7 - "Landing Decor - Shore & Flock"
Cohesion: 0.21
Nodes (12): Chest(), Crab(), DecorProps, GULL_VARIANTS, GullVariant, Pebble(), Poof(), Seagull() (+4 more)

### Community 8 - "Landing Decor - Sealife"
Cohesion: 0.14
Nodes (11): Jellyfish(), SmallFish(), TropicalFish(), Turtle(), Drifter, FAR_SWIMMERS, JELLIES, NEAR_SWIMMERS (+3 more)

### Community 9 - "Contest RNG & Sampling"
Cohesion: 0.26
Nodes (11): hashSeed(), mulberry32(), Rand, randInt(), shuffle(), EMPTY_FILTERS, matchesFilters(), SampledPaper (+3 more)

### Community 10 - "Landing Ocean Section & Projects"
Cohesion: 0.36
Nodes (3): Seaweed(), Project, PROJECTS

### Community 11 - "Landing Bubbles & RNG"
Cohesion: 0.43
Nodes (5): BubbleConfig, Bubbles(), makeBubbles(), mulberry32(), SchoolEl()

### Community 12 - "Landing Page Composition"
Cohesion: 0.29
Nodes (3): Seafloor(), SurfaceHero(), display

### Community 13 - "UniComp Layout & Theme Toggle"
Cohesion: 0.43
Nodes (4): metadata, read(), subscribe(), ThemeToggle()

### Community 16 - "Root App Layout"
Cohesion: 0.40
Nodes (3): geistMono, geistSans, metadata

## Knowledge Gaps
- **89 isolated node(s):** `BubbleConfig`, `DecorProps`, `GULL_VARIANTS`, `GULLS`, `BANNER` (+84 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **4 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `PROBLEM_TYPES` connect `Problem Rendering & Index Loading` to `Contest History & Facets UI`?**
  _High betweenness centrality (0.005) - this node is a cross-community bridge._
- **Why does `COMPETITIONS` connect `UniComp Static Pages` to `People Search & Results`, `UniComp Layout & Theme Toggle`?**
  _High betweenness centrality (0.004) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `ContestRunner()` (e.g. with `getMetaSnapshot()` and `getServerAttemptSnapshot()`) actually correct?**
  _`ContestRunner()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **Are the 4 inferred relationships involving `SetupScreen()` (e.g. with `getMetaSnapshot()` and `getServerAttemptSnapshot()`) actually correct?**
  _`SetupScreen()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **What connects `BubbleConfig`, `DecorProps`, `GULL_VARIANTS` to the rest of the system?**
  _89 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `UniComp Static Pages` be split into smaller, more focused modules?**
  _Cohesion score 0.06687565308254964 - nodes in this community are weakly interconnected._
- **Should `Contest History & Facets UI` be split into smaller, more focused modules?**
  _Cohesion score 0.06414565826330532 - nodes in this community are weakly interconnected._