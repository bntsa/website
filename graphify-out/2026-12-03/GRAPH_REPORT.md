# Graph Report - db  (2026-12-02)

## Corpus Check
- 150 files · ~1,311,996 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1102 nodes · 2209 edges · 107 communities (50 shown, 57 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 38 edges (avg confidence: 0.71)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `fbc0594e`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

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
- cards.ts
- Profile Mongoose Schema
- Durak Section Layout
- Contest Problem Tabs
- Next.js Configuration
- devDependencies
- dependencies
- sampling.ts
- icpc_standings.py
- results_build.py
- hf.ts
- UniComp
- check_transcripts.js
- extract.py
- results_fetch.py
- scripts
- merge_problems.js
- package.json
- merge_transcripts.js
- render.py
- page.tsx
- page.tsx
- eslint.config.mjs
- page.tsx
- postcss.config.mjs
- Adaptive polling client (0.9s–15s backoff)
- Amoebae (/amoebae)
- Amoebae puzzle engine (app/amoebae/engine/)
- app/api/durak room endpoints (create, poll, append)
- Append-only action log in Redis
- Direct browser queries with public anon key
- scripts/build-mathnet-index.ts
- Local-only contest attempt history
- Contest share link (/contests?p=…&t=…)
- Contest Simulator (/contests)
- public/contests/index.json problem index
- /db/admin CSV upload with column auto-guessing
- Deterministic client-side replay with seeded shuffle
- scripts/durak-fuzz.ts rules fuzzer
- Durak house rules (deck size, throw-ins, attack cap, timer, open stock, perevod)
- Pure Durak reducer (app/durak/engine/reducer.ts)
- Guaranteed unique solution generation
- HuggingFace datasets-server /rows API
- In-process Map room-store fallback
- KaTeX LaTeX rendering of solutions
- app/_landing projects.ts catalog
- lib/durak Redis-backed room log + action validation
- localStorage client-side persistence
- Single Redis Lua command per poll
- MathNet dataset (ShadenA, CC BY 4.0)
- MathNet page cache (scripts/.cache/mathnet/)
- Move-timeout auto-play (lowest card led / defender takes)
- Fonts via next/font (Geist, Geist Mono, Baloo 2)
- Next.js App Router + React + TypeScript + CSS Modules stack
- Olympiad Profile Database (/db)
- Open Durak (/durak)
- Open-hands (all cards face up) game design
- Optimistic move application and reconciliation
- Five-character party code room join
- Reload-surviving contest timer
- Problem pool outdated detection
- Dual Redis credential naming (KV_REST_API_* / UPSTASH_REDIS_REST_*)
- 24-hour room TTL
- RPUSH-decided move ordering
- Seeded deterministic generation and share links (?seed, ?n, ?d)
- Supabase Auth password gate
- Supabase Postgres (profiles, comps, results)
- Upstash Redis room storage
- Vercel deployment
- level.ts
- LevelView.tsx
- durak-fuzz.ts
- format.ts
- StateMap
- Options.tsx
- build_object_table.js
- route.ts
- deploy.sh
- useRoom.ts
- page.tsx
- mongoose

## God Nodes (most connected - your core abstractions)
1. `apply()` - 24 edges
2. `RoomClient()` - 19 edges
3. `analyse()` - 18 edges
4. `ContestRunner()` - 17 edges
5. `suitOf()` - 16 edges
6. `compilerOptions` - 16 edges
7. `SetupScreen()` - 14 edges
8. `saveAttempt()` - 14 edges
9. `reconcile()` - 14 edges
10. `Card` - 14 edges

## Surprising Connections (you probably didn't know these)
- `sleep()` --indirect_call--> `r()`  [INFERRED]
  app/contests/lib/hf.ts → scripts/gd/build_object_table.js
- `useContestClock()` --indirect_call--> `r()`  [INFERRED]
  app/contests/run/ContestRunner.tsx → scripts/gd/build_object_table.js
- `RoomClient()` --indirect_call--> `card()`  [INFERRED]
  app/durak/room/[code]/RoomClient.tsx → lib/durak/validate.ts
- `LevelView()` --indirect_call--> `r()`  [INFERRED]
  app/gd/LevelView.tsx → scripts/gd/build_object_table.js
- `analyse()` --indirect_call--> `r()`  [INFERRED]
  app/gd/engine/search.ts → scripts/gd/build_object_table.js

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Durak log-replay multiplayer architecture** — readme_append_only_action_log, readme_durak_reducer, readme_deterministic_replay, readme_rpush_ordering, readme_adaptive_polling, readme_lua_single_command_poll, readme_upstash_redis [EXTRACTED 1.00]
- **MathNet problem pipeline: crawl, index, fetch, render** — readme_mathnet_dataset, readme_huggingface_datasets_server, readme_build_mathnet_index_script, readme_contests_index_json, readme_contest_simulator, readme_katex_rendering [EXTRACTED 1.00]
- **No-account, client-side-only state pattern** — readme_localstorage_persistence, readme_contest_history, readme_amoebae, readme_persistent_timer [INFERRED 0.85]

## Communities (107 total, 57 thin omitted)

### Community 0 - "Durak Rules Engine and Table UI"
Cohesion: 0.12
Nodes (21): CardProps, Props, ROLE_CLASS, ROLE_LABEL, Action, Card, Suit, AttackCap (+13 more)

### Community 1 - "UniComp Archive Pages"
Cohesion: 0.06
Nodes (73): AboutPage(), host(), metadata, BrowsePage(), metadata, CompetitionsPage(), metadata, CompetitionPage() (+65 more)

### Community 2 - "Amoebae Puzzle Engine"
Cohesion: 0.08
Nodes (41): AmoebaeGame(), clampSize(), dailySeed(), GRADE_LABEL, neverChanges(), onClient(), onServer(), parseDifficulty() (+33 more)

### Community 3 - "Site Architecture Documentation"
Cohesion: 0.14
Nodes (13): Amoebae — `/amoebae`, bentsa.eu, Contest Simulator — `/contests`, Credits, Development, Durak multiplayer storage, Frame Window — `/gd`, Olympiad Profile Database — `/db` (+5 more)

### Community 4 - "MathNet Index Build Scripts"
Cohesion: 0.11
Nodes (29): IndexProblemRow, MathNetIndexMeta, PROBLEM_TYPES, CACHE_DIR, main(), OUT_DIR, parseArgs(), ROOT (+21 more)

### Community 5 - "Olympiad Database Admin"
Cohesion: 0.11
Nodes (18): addContest(), addProfiles(), addResults(), formatName(), names, namesToAdd, metadata, AdminBar() (+10 more)

### Community 6 - "Contest Setup and Sampling"
Cohesion: 0.10
Nodes (24): FacetOption, TopicCounts, fetchIndex(), LoadedIndex, loadIndex(), hashSeed(), mulberry32(), Rand (+16 more)

### Community 7 - "People Search and Folding"
Cohesion: 0.17
Nodes (25): PeopleSearch(), ProfileView(), CompetitionLabel, Appearance, byScore(), collect(), Contestant, dayTotal() (+17 more)

### Community 8 - "Contest Attempt Storage"
Cohesion: 0.29
Nodes (16): attemptKey(), attemptSnapshots, deleteAttempt(), emit(), emptyMeta(), hasStorage(), isQuotaError(), listeners (+8 more)

### Community 9 - "Contest Problem Fetching"
Cohesion: 0.11
Nodes (14): MarkdownErrorBoundary, MathMarkdown(), buildAttempt(), normalizeTexDelimiters(), parseShareParams(), SharedPaper, Attempt, AttemptProblem (+6 more)

### Community 10 - "Durak Room Store and API"
Cohesion: 0.26
Nodes (18): GET(), normalize(), noStore, POST(), mintCode(), POST(), append(), Command (+10 more)

### Community 11 - "Durak Identity and Entry"
Cohesion: 0.13
Nodes (21): SeatRole, legalAttacks(), onTheClock(), Entry(), emit(), getPlayerName(), listeners, mintId() (+13 more)

### Community 12 - "Landing Surface Scene"
Cohesion: 0.13
Nodes (12): BannerPlane(), Buoy(), Chevron(), Fish(), Island(), Sailboat(), LeapingFish(), BANNER (+4 more)

### Community 13 - "Landing Sealife Animation"
Cohesion: 0.14
Nodes (11): Jellyfish(), SmallFish(), TropicalFish(), Turtle(), Drifter, FAR_SWIMMERS, JELLIES, NEAR_SWIMMERS (+3 more)

### Community 14 - "Contest Timer and Markdown"
Cohesion: 0.08
Nodes (44): build_body(), collect_lines(), drop_boilerplate(), fetch(), fetch_set(), figure_start(), find_problems(), flush_math() (+36 more)

### Community 15 - "Landing Seafloor Decor"
Cohesion: 0.21
Nodes (11): Chest(), Crab(), DecorProps, GULL_VARIANTS, GullVariant, Pebble(), Poof(), Seagull() (+3 more)

### Community 16 - "Contest History Screen"
Cohesion: 0.35
Nodes (8): HistoryScreen(), metadata, formatDate(), formatDuration(), getMetaSnapshot(), getServerMetaSnapshot(), subscribeStore(), SetupScreen()

### Community 17 - "Contest Review Screen"
Cohesion: 0.22
Nodes (15): CountdownTimer(), finishAttempt(), buildShareLink(), formatClock(), fetchImages(), getSessionImages(), getAttemptSnapshot(), getServerAttemptSnapshot() (+7 more)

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
Cohesion: 0.06
Nodes (30): ./*, dom, dom.iterable, esnext, **/*.mts, .next/dev/types/**/*.ts, next-env.d.ts, .next/types/**/*.ts (+22 more)

### Community 26 - "cards.ts"
Cohesion: 0.17
Nodes (20): CardBack(), PlayingCard(), SPOKEN_RANK, Seat(), Stock(), TableCloth(), TableProps, buildDeck() (+12 more)

### Community 29 - "Contest Problem Tabs"
Cohesion: 0.10
Nodes (16): comps, fs, kb, out, path, prizeIndex, prizes, problems (+8 more)

### Community 31 - "devDependencies"
Cohesion: 0.11
Nodes (19): eslint, eslint-config-next, devDependencies, eslint, eslint-config-next, tailwindcss, @tailwindcss/postcss, @types/mongoose (+11 more)

### Community 32 - "dependencies"
Cohesion: 0.11
Nodes (19): katex, motion, next, dependencies, katex, motion, next, react (+11 more)

### Community 34 - "icpc_standings.py"
Cohesion: 0.26
Nodes (12): get(), main(), medal_of(), members_of(), parse_team_cell(), parse_year(), Tags stripped, entities decoded, whitespace collapsed., Names linked as /profile/icpc:<name>, in printed order. (+4 more)

### Community 35 - "results_build.py"
Cohesion: 0.35
Nodes (9): cells_of(), find_results_table(), num(), parse_individual(), parse_teams_modern(), parse_teams_table(), The individual-results table is the one whose header row has Pos + Sum., rows_of() (+1 more)

### Community 37 - "UniComp"
Cohesion: 0.20
Nodes (9): Adding another competition, Credit, How the site is laid out, Regenerating the dataset, Running it, Two representations, UniComp, Where the data comes from (+1 more)

### Community 38 - "check_transcripts.js"
Cohesion: 0.22
Nodes (4): data, fs, katex, path

### Community 39 - "extract.py"
Cohesion: 0.22
Nodes (6): merge_baselines(), Remove running heads and page numbers so they never land inside a crop.      M, Ordered list of logical pages: (pdf_page_index, fitz.Rect window)., Words split into one-per-line (2014 Type3 font) -> rejoin by baseline., strip_furniture(), units_for_year()

### Community 40 - "results_fetch.py"
Cohesion: 0.44
Nodes (7): cells_of(), mid_individual(), mid_teams(), modern_individual(), modern_teams(), rows_of(), txt()

### Community 41 - "scripts"
Cohesion: 0.25
Nodes (8): scripts, build, dev, lint, prebuild, start, unicomp:check, unicomp:index

### Community 42 - "merge_problems.js"
Cohesion: 0.25
Nodes (7): bySlug, counts, current, fs, path, sorted, target

### Community 43 - "package.json"
Cohesion: 0.29
Nodes (6): name, overrides, postcss, sharp, private, version

### Community 44 - "merge_transcripts.js"
Cohesion: 0.29
Nodes (5): current, fs, path, sorted, target

### Community 45 - "render.py"
Cohesion: 0.33
Nodes (6): clamp(), Stack the slices vertically into a single transparent-background WebP., Shrink [y0,y1] padding so it never crosses a neighbouring text line., Merge a problem's line rects into one clip rect per source page., render(), slices_for()

### Community 46 - "page.tsx"
Cohesion: 0.05
Nodes (76): Mode, applyOrb(), applyPad(), canonicalize(), clampFall(), clampFly(), colCache, collide() (+68 more)

### Community 47 - "page.tsx"
Cohesion: 0.30
Nodes (20): rankOf(), activePlayers(), apply(), boutLimit(), boutSettled(), canAttack(), canPass(), canTake() (+12 more)

### Community 95 - "level.ts"
Cohesion: 0.15
Nodes (16): ALL_TRIGGERS_LOW, EXTRA_BOXES, GRAVITY_PORTALS, Kind, MODE_PORTALS, NOT_SOLID, num(), ORBS (+8 more)

### Community 96 - "LevelView.tsx"
Cohesion: 0.15
Nodes (14): Level, LevelObject, OrbType, PadType, Graph, Ghost, LevelView(), lowerBound() (+6 more)

### Community 97 - "durak-fuzz.ts"
Cohesion: 0.29
Nodes (11): hashSeed(), mulberry32(), Rand, beats(), canDefend(), coverableSlots(), games, legalMoves() (+3 more)

### Community 98 - "format.ts"
Cohesion: 0.18
Nodes (20): Analyzer(), decodePasted(), fmtOdds(), GraphInfo, Meta, Phase, Progress, unwrapGmd() (+12 more)

### Community 99 - "StateMap"
Cohesion: 0.27
Nodes (8): fetchContestProblems(), fetchProblemContent(), fetchRow(), imageCache, RawRowResponse, sleep(), StaleIndexError, ProblemContent

### Community 100 - "Options.tsx"
Cohesion: 0.21
Nodes (9): CAPS, DECK_SIZES, Options(), Props, THROW_IN, TIMERS, DeckSize, maxPlayersFor() (+1 more)

### Community 101 - "build_object_table.js"
Cohesion: 0.20
Nodes (9): summarise(), counts, fs, gd, [gdPath, ogPath], og, path, r() (+1 more)

### Community 102 - "route.ts"
Cohesion: 0.31
Nodes (9): decodeLevelString(), DEMON, DIFFICULTY, direct(), download(), GET(), LENGTH, parseResponse() (+1 more)

### Community 104 - "useRoom.ts"
Cohesion: 0.33
Nodes (8): StampedAction, deadlineOf(), emptyState(), pollDelay(), PollResponse, RoomStatus, useRoom(), RoomSlice

## Knowledge Gaps
- **303 isolated node(s):** `BubbleConfig`, `DecorProps`, `GULL_VARIANTS`, `GULLS`, `BANNER` (+298 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **57 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `r()` connect `build_object_table.js` to `LevelView.tsx`, `UniComp Archive Pages`, `StateMap`, `MathNet Index Build Scripts`, `page.tsx`, `Contest Review Screen`?**
  _High betweenness centrality (0.233) - this node is a cross-community bridge._
- **Why does `analyse()` connect `page.tsx` to `build_object_table.js`?**
  _High betweenness centrality (0.162) - this node is a cross-community bridge._
- **Why does `MemRoom` connect `page.tsx` to `Durak Room Store and API`?**
  _High betweenness centrality (0.159) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `analyse()` (e.g. with `.key()` and `r()`) actually correct?**
  _`analyse()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Are the 4 inferred relationships involving `ContestRunner()` (e.g. with `getMetaSnapshot()` and `getServerAttemptSnapshot()`) actually correct?**
  _`ContestRunner()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **What connects `BubbleConfig`, `DecorProps`, `GULL_VARIANTS` to the rest of the system?**
  _303 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Durak Rules Engine and Table UI` be split into smaller, more focused modules?**
  _Cohesion score 0.1225071225071225 - nodes in this community are weakly interconnected._