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

### Open Durak — `/durak`

The Russian card game **Durak**, played with every hand face up — nobody is guessing what anyone holds, so the game becomes purely about tempo and the order you spend your cards in.

**Playing:** open a table on `/durak` and you get a five-character party code (and a `/durak/room/<code>` link) to send round. Two to six players, on phones, tablets or laptops. The host sets the house rules before dealing:

| Option | Choices | Default |
| --- | --- | --- |
| Deck | 20, 24, 36 or 52 cards | 36 |
| Throw-ins | attacker only / attacker + the defender's other neighbour / everyone | neighbours |
| Cards per attack | 4, 5, 6, 8 or uncapped | 6 |
| Time per move | off, 15s, 30s, 60s, 2min | off |
| Show the draw pile | the whole stock face up, in the order it will be drawn | **off** |
| Passing on (*perevod*) | bounce an untouched attack to the next player | off |

Running out of time never stalls a table: the attacker's lowest card is led for them, or the defender takes.

**How the multiplayer works.** A room is nothing but an **append-only log of actions** in Redis. The server never knows the rules — it only appends and hands back the tail. Every client replays the log through the same pure reducer (`app/durak/engine/reducer.ts`) to reach byte-identical state, with the shuffle driven by a seed fixed when the room was created.

That is what makes the whole thing safe without server-side validation, and it is only affordable because the cards are open in the first place: there is no hidden information to protect. Concurrency falls out for free — `RPUSH` decides the order, and every replica drops an illegal move identically, so two players acting at the same instant can never desynchronise.

Clients **poll adaptively**: every ~0.9s just after a card lands, backing off to 6s while the table is quiet and 15s in a hidden tab, and waking instantly on focus or after one of your own moves. Moves are applied optimistically and reconciled on the next poll. Presence, the action tail and the room's TTL are all refreshed by a **single Redis command** per poll (a Lua script), which is what keeps a metered Redis affordable.

### Frame Window — `/gd`

How precise does each click in a Geometry Dash level have to be? Enter a level ID (or paste level data) and the page measures, for every input, the range of 240 Hz physics ticks it could land on and still finish the level.

- **Download:** `/api/gd/level/[id]` fetches the level from RobTop's servers (server-side, since the endpoint has no CORS and rejects browser user agents), un-gzips the level string and caches it for an hour. `/gd?id=…` links start the analysis straight away. RobTop's Cloudflare setup answers 403 to hosting providers, VPNs and Cloudflare Workers alike (it filters by network) but accepts home connections, so the server can fetch through `scripts/gd/home-relay.mjs` running on a computer at home, reached privately over Tailscale: set `GD_PROXY_URL` to the relay's Tailscale address and `GD_PROXY_KEY` to the key in `~/.gd-relay-key` on the home machine. Without it (or while the home machine is off) the page asks for a `.gmd` file instead, which it also accepts directly.
- **Search** (`app/gd/engine/search.ts`, in a Web Worker): from the first tick, both inputs are tried on every tick for every live state; identical states merge. Cube, ball and wave stay exact. Ship, UFO and swing have a continuous vertical speed, so when a tick has more than 1,000 states (2,500 with *Thorough search*), one state per small (y, speed) cell is kept and the rest are set aside — preferring states that continue an unbroken input, and among those the ones reached with the fewest input changes, so smooth flying lineages survive (otherwise in random order, which keeps narrow passages from being starved). The cap is shared fairly between forms (mode and size), so the few states that just took a portal aren't thinned out by the many that flew past it. A backwards pass marks which states can still finish.
- **Route:** a backwards pass over the graph scores, for every state and held input, the easiest way to the finish: the sum over its input changes of log(chance a player with ~12 ms timing spread hits it, judged by how many ticks either side would also work), minus small costs per click, per tick (so it keeps the level's pace instead of dodging speed portals), per tick of holding a tap (nobody holds a cube through twenty auto-jumps unless it helps), per tick of a ship resting on a surface (sliding along the ground or riding a slope is legal, but players fly clear), plus a small bonus per mode or size portal taken as a tie-breaker (with dual mode and the wave's block rules simulated, the physics itself funnels the route through the level's portals; a large bonus made it chase optional ones). Bonuses earned on the way count wherever the walk compares options, or it would keep deferring the portal. The walk plays the level by exact simulation following those scores, so it takes the comfortable way round an obstacle and flies the ship in long arcs rather than threading the first narrow gap it meets. Every tick the exact state is matched to the graph — along real edges while it is on them, otherwise to the nearest kept state with the same flags — and it backtracks around knife edges. If it gets stuck it re-searches the last second and a half from scratch with exact states only, and as a last resort follows the best route over real graph edges, which always replays. Finally, short bursts (a press and release a few ticks apart that only nudged the walk back onto the graph) are removed where moving a neighbouring input rejoins the same trajectory, clusters of wave inputs are re-searched exactly for the fewest input changes that land on the same state, and tap releases are moved as early as they can go, as a player would let go.
- **Windows:** each input's window is re-measured by exact simulation: move that one input to tick *t*, hold until the route's next input, and check the level is still finishable. Windows that lean on set-aside states are marked ≈. The summary counts inputs whose window fits in one frame at 30, 60 and 240 Hz.
- **Physics** (`app/gd/engine/physics.ts`) is a re-implementation using the community's reverse-engineered constants (OpenGD, gd-simulate): cube, ship, ball, UFO and wave closely (the ship uses gd-simulate's factors fitted to a real 2.2 trace); robot, spider, swing, slopes and dash orbs approximately. Slopes are solid all round: the sloped face catches an icon arriving from the open side (a ship that lands on one keeps no slope speed, as in the game), flyers slide along overhead slopes, and the flat legs act like block faces. Blocks kill only through the inner hitbox (30% of the icon). The wave never lands on or slides along blocks and slopes, only the corridor floor and ceiling, unless it is inside a D block (id 1755); touching one with its 3-unit inner hitbox kills it. The wave always travels at 45° (2:1 when mini), whatever the speed. Portals set GD 2.2's corridors: 10 blocks for ship, UFO, wave and swing, 8 for the ball, 9 for the spider, centred on the portal and snapped to the block grid. Ball and spider fall with 0.6× gravity and the robot with 0.9×, and collision blocks (id 1816) are passable, as in the game.
- **Dual mode** is simulated with both icons: the dual portal (or a dual level start) adds a second icon with opposite gravity and mirrored speed; both take the same input and their own portals, either dying ends the run, and they share one corridor (10 blocks if either flies, otherwise 9, centred on the dual portal). A mode portal that leaves both icons in the same mode puts the one that took it on the other's opposite gravity, and a gravity portal, orb or pad that flips one flips the other the opposite way (unless an options trigger unlinks them). Options triggers can also disable either icon's controls. The spider teleports as in 2.2: it looks for a surface under the front half of the icon, lands on a hazard if one is in the way, and drifts onto the surface rather than standing on it at once. The search keys, prunes and matches states on both icons, and the view draws both. **Two-player levels** (each icon on its own button) that start dual and never toggle it are analysed as two separate single-icon runs, since GD links nothing between two-player icons beyond their corridor; their inputs are marked P1 and P2.
- **Fallbacks:** if no route exists, the worker re-runs with a wider search (2,500 states per tick), then with hazard hitboxes shrunk by 1, 2 and 3 units, and the page says which it needed. Shrinking covers spots where this re-implementation is off by a fraction of a unit. Triggers, platformer levels and objects newer than 2.1 are not simulated, and the page says when a level uses them.
- **Hitboxes** come from `app/gd/engine/objectTable.ts`, generated by `scripts/gd/build_object_table.js` from the gdclone and OpenGD object tables.

A typical 1–2 minute level takes 15–90 s in the browser. Checked end to end: 1st level (128: 18 inputs, none tighter than 11 ticks), THE LIGHTNING ROAD (55520: 62 inputs) and Nine Circles (4284013, ~16M states: about 100 inputs, 15 frame-perfect at 30 Hz and 6 at 60 Hz; players count about 28 and 0 — the simulator lacks its dual and trigger sections, which the route rides past).

## Development

### Durak multiplayer storage

Durak rooms live in **Upstash Redis**, added through the Vercel marketplace (*Storage → Upstash → Redis*). Vercel injects the credentials automatically; the code accepts either naming scheme:

```
KV_REST_API_URL / KV_REST_API_TOKEN            # Vercel marketplace integration
UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN   # standalone Upstash integration
```

Pull them locally with `vercel env pull .env.local` if you want to test against the real store.

**With no credentials set, rooms fall back to an in-process `Map`.** That is fine for `npm run dev` and any single long-running Node host, but on Vercel's serverless runtime consecutive requests need not reach the same instance, so tables would vanish at random — a production deployment in that state shows a warning banner inside every room.

Rooms expire 24 hours after their last action.

### Testing the Durak rules engine

```
npx tsx scripts/durak-fuzz.ts 4000
```

Plays random legal games across every combination of deck size, throw-in rule, attack cap and *perevod* setting, asserting that no position ever locks up with no legal move available and that no card is ever lost or duplicated.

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
app/durak/        Open Durak (engine/ rules reducer, net/ polling client, components/, room/)
app/api/durak/    room endpoints: create, poll, append action
lib/durak/        Redis-backed room log + action validation
app/gd/           Frame Window (engine/ level parser, physics, search, stats, worker; LevelView canvas)
app/api/gd/       level download + decode proxy
scripts/          maintenance scripts, run with npx tsx
public/contests/  generated MathNet problem index (committed)
```


## Credits

- Contest problems from the [MathNet dataset](https://huggingface.co/datasets/ShadenA/MathNet) by ShadenA, licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Fonts: Geist, Geist Mono and Baloo 2 via `next/font`.
- Geometry Dash object hitboxes derived from [opstic/gdclone](https://github.com/opstic/gdclone) (MPL-2.0) and [Open-GD/OpenGD](https://github.com/Open-GD/OpenGD); physics constants from OpenGD and [gd-simulate](https://github.com/seanlnge/gd-simulate). Geometry Dash is © RobTop Games; levels are downloaded from its public servers on demand.
