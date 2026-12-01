# Graph Report - C:/Users/artma/WebstormProjects/db  (2026-09-05)

## Corpus Check
- 125 files · ~1,501,018 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 674 nodes · 1593 edges · 31 communities (25 shown, 6 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 46 edges (avg confidence: 0.74)
- Token cost: 73,522 input · 0 output

## Community Hubs (Navigation)
- Durak Rules Engine and Table UI
- UniComp Archive Pages
- Amoebae Puzzle Engine
- Site Architecture Documentation
- MathNet Index Build Scripts
- Olympiad Database Admin
- Contest Setup and Sampling
- People Search and Folding
- Contest Attempt Storage
- Contest Problem Fetching
- Durak Room Store and API
- Durak Identity and Entry
- Landing Surface Scene
- Landing Sealife Animation
- Contest Timer and Markdown
- Landing Seafloor Decor
- Contest History Screen
- Contest Review Screen
- Landing Project Cards
- Landing Bubbles and RNG
- Landing Page Composition
- Theme Toggle and UniComp Layout
- Contest Layout and Attribution
- Database Navigation Shell
- Root Layout and Fonts
- Landing Banner Plane
- Contest Run Page
- Profile Mongoose Schema
- Durak Section Layout
- Next.js Configuration

## God Nodes (most connected - your core abstractions)
1. `apply()` - 24 edges
2. `RoomClient()` - 19 edges
3. `ContestRunner()` - 17 edges
4. `suitOf()` - 16 edges
5. `SetupScreen()` - 14 edges
6. `saveAttempt()` - 14 edges
7. `reconcile()` - 14 edges
8. `YearPage()` - 14 edges
9. `Card` - 14 edges
10. `COMPETITIONS` - 13 edges

## Surprising Connections (you probably didn't know these)
- `generateStaticParams()` --references--> `COMPETITIONS`  [EXTRACTED]
  app/unicomp/competitions/[slug]/[year]/page.tsx → lib/competitions.ts
- `generateMetadata()` --calls--> `getCompetition()`  [EXTRACTED]
  app/unicomp/competitions/[slug]/[year]/page.tsx → lib/competitions.ts
- `generateMetadata()` --calls--> `getCompetition()`  [EXTRACTED]
  app/unicomp/competitions/[slug]/[year]/results/page.tsx → lib/competitions.ts
- `generateMetadata()` --calls--> `getCompetition()`  [EXTRACTED]
  app/unicomp/competitions/[slug]/page.tsx → lib/competitions.ts
- `CompetitionsPage()` --calls--> `yearsFor()`  [EXTRACTED]
  app/unicomp/competitions/page.tsx → lib/problems.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Durak log-replay multiplayer architecture** — readme_append_only_action_log, readme_durak_reducer, readme_deterministic_replay, readme_rpush_ordering, readme_adaptive_polling, readme_lua_single_command_poll, readme_upstash_redis [EXTRACTED 1.00]
- **MathNet problem pipeline: crawl, index, fetch, render** — readme_mathnet_dataset, readme_huggingface_datasets_server, readme_build_mathnet_index_script, readme_contests_index_json, readme_contest_simulator, readme_katex_rendering [EXTRACTED 1.00]
- **No-account, client-side-only state pattern** — readme_localstorage_persistence, readme_contest_history, readme_amoebae, readme_persistent_timer [INFERRED 0.85]

## Communities (31 total, 6 thin omitted)

### Community 0 - "Durak Rules Engine and Table UI"
Cohesion: 0.05
Nodes (91): CardBack(), CardProps, PlayingCard(), SPOKEN_RANK, CAPS, DECK_SIZES, Props, THROW_IN (+83 more)

### Community 1 - "UniComp Archive Pages"
Cohesion: 0.06
Nodes (73): AboutPage(), host(), metadata, BrowsePage(), metadata, CompetitionsPage(), metadata, CompetitionPage() (+65 more)

### Community 2 - "Amoebae Puzzle Engine"
Cohesion: 0.08
Nodes (44): AmoebaeGame(), clampSize(), dailySeed(), GRADE_LABEL, neverChanges(), onClient(), onServer(), parseDifficulty() (+36 more)

### Community 3 - "Site Architecture Documentation"
Cohesion: 0.07
Nodes (46): Adaptive polling client (0.9s–15s backoff), Amoebae (/amoebae), Amoebae puzzle engine (app/amoebae/engine/), app/api/durak room endpoints (create, poll, append), Append-only action log in Redis, bentsa.eu personal website, Direct browser queries with public anon key, scripts/build-mathnet-index.ts (+38 more)

### Community 4 - "MathNet Index Build Scripts"
Cohesion: 0.10
Nodes (30): IndexProblemRow, MathNetIndex, MathNetIndexMeta, PROBLEM_TYPES, CACHE_DIR, main(), OUT_DIR, parseArgs() (+22 more)

### Community 5 - "Olympiad Database Admin"
Cohesion: 0.11
Nodes (18): addContest(), addProfiles(), addResults(), formatName(), names, namesToAdd, metadata, AdminBar() (+10 more)

### Community 6 - "Contest Setup and Sampling"
Cohesion: 0.10
Nodes (23): FacetOption, TopicCounts, fetchIndex(), LoadedIndex, loadIndex(), hashSeed(), mulberry32(), Rand (+15 more)

### Community 7 - "People Search and Folding"
Cohesion: 0.17
Nodes (25): PeopleSearch(), ProfileView(), CompetitionLabel, Appearance, byScore(), collect(), Contestant, dayTotal() (+17 more)

### Community 8 - "Contest Attempt Storage"
Cohesion: 0.21
Nodes (26): finishAttempt(), fetchImages(), getSessionImages(), attemptKey(), attemptSnapshots, deleteAttempt(), emit(), emptyMeta() (+18 more)

### Community 9 - "Contest Problem Fetching"
Cohesion: 0.11
Nodes (17): buildAttempt(), fetchContestProblems(), fetchProblemContent(), fetchRow(), imageCache, RawRowResponse, sleep(), StaleIndexError (+9 more)

### Community 10 - "Durak Room Store and API"
Cohesion: 0.24
Nodes (19): GET(), normalize(), noStore, POST(), mintCode(), POST(), append(), Command (+11 more)

### Community 11 - "Durak Identity and Entry"
Cohesion: 0.19
Nodes (16): Options(), Entry(), emit(), getPlayerName(), listeners, mintId(), playerId(), read() (+8 more)

### Community 12 - "Landing Surface Scene"
Cohesion: 0.14
Nodes (11): Buoy(), Chevron(), Fish(), Island(), Sailboat(), Flock(), GULLS, LeapingFish() (+3 more)

### Community 13 - "Landing Sealife Animation"
Cohesion: 0.14
Nodes (11): Jellyfish(), SmallFish(), TropicalFish(), Turtle(), Drifter, FAR_SWIMMERS, JELLIES, NEAR_SWIMMERS (+3 more)

### Community 14 - "Contest Timer and Markdown"
Cohesion: 0.21
Nodes (7): CountdownTimer(), MarkdownErrorBoundary, MathMarkdown(), formatClock(), normalizeTexDelimiters(), parseShareParams(), SharedPaper

### Community 15 - "Landing Seafloor Decor"
Cohesion: 0.24
Nodes (8): Chest(), Crab(), DecorProps, GULL_VARIANTS, GullVariant, Pebble(), Shell(), Starfish()

### Community 16 - "Contest History Screen"
Cohesion: 0.35
Nodes (8): HistoryScreen(), metadata, formatDate(), formatDuration(), getMetaSnapshot(), getServerMetaSnapshot(), subscribeStore(), SetupScreen()

### Community 17 - "Contest Review Screen"
Cohesion: 0.32
Nodes (4): buildShareLink(), emptySubscribe(), useHydrated(), metadata

### Community 18 - "Landing Project Cards"
Cohesion: 0.36
Nodes (3): Seaweed(), Project, PROJECTS

### Community 19 - "Landing Bubbles and RNG"
Cohesion: 0.43
Nodes (5): BubbleConfig, Bubbles(), makeBubbles(), mulberry32(), SchoolEl()

### Community 20 - "Landing Page Composition"
Cohesion: 0.29
Nodes (3): Seafloor(), SurfaceHero(), display

### Community 21 - "Theme Toggle and UniComp Layout"
Cohesion: 0.43
Nodes (4): metadata, read(), subscribe(), ThemeToggle()

### Community 24 - "Root Layout and Fonts"
Cohesion: 0.40
Nodes (3): geistMono, geistSans, metadata

### Community 25 - "Landing Banner Plane"
Cohesion: 0.50
Nodes (3): BannerPlane(), BANNER, Plane()

## Knowledge Gaps
- **125 isolated node(s):** `BubbleConfig`, `DecorProps`, `GULL_VARIANTS`, `GullVariant`, `BANNER` (+120 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **6 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `PROBLEM_TYPES` connect `MathNet Index Build Scripts` to `Contest Problem Fetching`, `Contest Setup and Sampling`?**
  _High betweenness centrality (0.002) - this node is a cross-community bridge._
- **Why does `StampedAction` connect `Durak Rules Engine and Table UI` to `Durak Room Store and API`?**
  _High betweenness centrality (0.002) - this node is a cross-community bridge._
- **Why does `RoomConfig` connect `Durak Rules Engine and Table UI` to `Durak Identity and Entry`?**
  _High betweenness centrality (0.002) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `ContestRunner()` (e.g. with `getMetaSnapshot()` and `getServerAttemptSnapshot()`) actually correct?**
  _`ContestRunner()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **Are the 4 inferred relationships involving `SetupScreen()` (e.g. with `getMetaSnapshot()` and `getServerAttemptSnapshot()`) actually correct?**
  _`SetupScreen()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **What connects `BubbleConfig`, `DecorProps`, `GULL_VARIANTS` to the rest of the system?**
  _125 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Durak Rules Engine and Table UI` be split into smaller, more focused modules?**
  _Cohesion score 0.054835651074589126 - nodes in this community are weakly interconnected._