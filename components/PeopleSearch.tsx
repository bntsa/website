"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CompetitionLabel } from "@/lib/competitions";
import {
  dayTotal,
  foldIndex,
  isTeamEntry,
  profileFor,
  scoresByDay,
  rosterFor,
  rosterForQuery,
  searchPeople,
  searchUniversities,
  type Contestant,
  type FoldedIndex,
  type PeopleIndex,
  type PersonSummary,
  type Profile,
} from "@/lib/people";

/** `uni=*` means "every spelling my query matched", not one institution. */
const UNION = "*";
import { prizeClass } from "@/lib/results";

/**
 * Cross-year search over the mirrored standings. The index lives in public/ and
 * is fetched on demand, so none of the 4,700 rows land in the page bundle.
 */
export default function PeopleSearch({
  competitions,
}: {
  competitions: CompetitionLabel[];
}) {
  // Rows carry a competition slug; the label to print for it comes from here.
  const label = useMemo(() => {
    const byslug = new Map(competitions.map((c) => [c.slug, c]));
    return (slug: string): CompetitionLabel =>
      byslug.get(slug) ?? { slug, shortName: slug.toUpperCase(), scoring: "individual" };
  }, [competitions]);
  const router = useRouter();
  const params = useSearchParams();
  const urlQuery = params.get("who") ?? "";
  const urlUni = params.get("uni") ?? "";
  const urlPerson = params.get("person") ?? "";

  const [q, setQ] = useState(urlQuery);
  const [data, setData] = useState<FoldedIndex | null>(null);
  const [failed, setFailed] = useState(false);
  const requested = useRef(false);

  // The box owns the query while typing; the URL only overrides it when the
  // user navigates (back/forward, or a shared link). Adjusting state during
  // render is the supported way to react to that without an effect.
  const [syncedQuery, setSyncedQuery] = useState(urlQuery);
  if (urlQuery !== syncedQuery) {
    setSyncedQuery(urlQuery);
    setQ(urlQuery);
  }

  const active = q.trim().length >= 2 || urlUni !== "" || urlPerson !== "";
  const loading = active && !data && !failed;

  // Fetch the index the first time it is actually needed. A ref guards the
  // request so the state only ever changes from the async callbacks.
  useEffect(() => {
    if (!active || requested.current) return;
    requested.current = true;
    fetch("/people-index.json")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((json: PeopleIndex) => setData(foldIndex(json)))
      .catch(() => setFailed(true));
  }, [active]);

  /**
   * Typing rewrites the current entry – a history stack one step per keystroke
   * would be useless. Opening a person or a university is a real navigation and
   * pushes, so the browser's back button returns to the list that led there.
   */
  function push(
    next: { who?: string; uni?: string; person?: string },
    mode: "push" | "replace" = "replace",
  ) {
    const sp = new URLSearchParams();
    if (next.who) sp.set("who", next.who);
    if (next.uni) sp.set("uni", next.uni);
    if (next.person) sp.set("person", next.person);
    const qs = sp.toString();
    const url = qs ? `/unicomp/results?${qs}` : "/unicomp/results";
    if (mode === "push") router.push(url, { scroll: false });
    else router.replace(url, { scroll: false });
  }

  const openPerson = (name: string) =>
    push({ who: q.trim(), uni: urlUni || undefined, person: name }, "push");

  const roster = useMemo(() => {
    if (!data || !urlUni) return [];
    return urlUni === UNION ? rosterForQuery(data, q) : rosterFor(data, urlUni);
  }, [data, urlUni, q]);

  const profile = useMemo(
    () => (data && urlPerson ? profileFor(data, urlPerson) : null),
    [data, urlPerson],
  );
  const people = useMemo(
    () => (data && !urlUni ? searchPeople(data, q) : { hits: [], total: 0 }),
    [data, q, urlUni],
  );
  const schools = useMemo(
    () => (data && !urlUni ? searchUniversities(data, q) : { hits: [], total: 0 }),
    [data, q, urlUni],
  );

  return (
    <>
      <div className="people-search card">
        <label htmlFor="people-q" className="filter-label people-label">
          Find a person or university
        </label>
        <div className="people-row">
          <input
            id="people-q"
            type="search"
            autoComplete="off"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              push({ who: e.target.value.trim() });
            }}
            placeholder="Search contestants and universities by name"
            aria-label="Search contestants and universities by name"
          />
          {active ? (
            <button
              className="chip chip-clear"
              onClick={() => {
                setQ("");
                push({});
              }}
            >
              Clear
            </button>
          ) : null}
        </div>
        <p className="muted small people-hint">
          Searches every mirrored scoreboard, {data ? data.index.years[0] : 2015}–
          {data ? data.index.years.at(-1) : 2025}. Accents are ignored.
        </p>
      </div>

      {failed ? (
        <p className="muted">Could not load the results index. Try reloading.</p>
      ) : null}

      {!active ? null : loading ? (
        <p className="muted">Loading standings…</p>
      ) : !data ? null : urlPerson ? (
        profile ? (
          <ProfileView
            profile={profile}
            label={label}
            onBack={() => push({ who: q.trim(), uni: urlUni || undefined })}
          />
        ) : (
          <p className="muted empty">No contestant named “{urlPerson}” on file.</p>
        )
      ) : urlUni ? (
        <section className="section">
          <button className="back-link" onClick={() => push({ who: q.trim() })}>
            ← Back to results
          </button>
          <h2 className="section-title">
            {urlUni === UNION ? `Universities matching “${q.trim()}”` : urlUni}
          </h2>
          {roster.length ? (
            <p className="muted small">
              {roster.length} entr{roster.length === 1 ? "y" : "ies"} across{" "}
              {new Set(roster.map((r) => r.year)).size} edition
              {new Set(roster.map((r) => r.year)).size === 1 ? "" : "s"}
              {urlUni === UNION
                ? `, combining ${new Set(roster.map((r) => r.university)).size} spellings.`
                : "."}
            </p>
          ) : (
            <p className="muted empty">
              Nothing recorded under exactly this name. Institutions are spelled
              differently between years – try{" "}
              <button
                className="linkish"
                onClick={() => push({ who: urlUni.split(/[,(]/)[0].trim() })}
              >
                searching for it instead
              </button>
              .
            </p>
          )}
          <ContestantTable
            rows={roster}
            showUniversity={urlUni === UNION}
            label={label}
            onPick={openPerson}
          />
        </section>
      ) : (
        <>
          {schools.hits.length ? (
            <section className="section">
              <h2 className="sub-head">
                Universities{" "}
                <span className="muted count">
                  {schools.total > schools.hits.length
                    ? `${schools.hits.length} of ${schools.total}`
                    : schools.total}
                </span>
              </h2>
              {schools.total > 1 ? (
                <p className="muted small people-hint">
                  The organisers spell institutions differently from year to
                  year, so one university can appear under several names.{" "}
                  <button
                    className="linkish"
                    onClick={() => push({ who: q.trim(), uni: UNION }, "push")}
                  >
                    See all entries across these {schools.total} spellings →
                  </button>
                </p>
              ) : null}
              <ul className="uni-list">
                {schools.hits.map((u) => (
                  <li key={u.name}>
                    <button
                      className="card uni-row"
                      onClick={() => push({ who: q.trim(), uni: u.name }, "push")}
                    >
                      <span className="uni-name">{u.name}</span>
                      <span className="muted small uni-meta">
                        {u.entries} entr{u.entries === 1 ? "y" : "ies"} ·{" "}
                        {u.years.length} edition{u.years.length === 1 ? "" : "s"} (
                        {u.years[0]}–{u.years.at(-1)}) · {u.prizes} ranked prize
                        {u.prizes === 1 ? "" : "s"}
                      </span>
                      {u.best ? (
                        <span className="muted small uni-best">
                          Best: {u.best.name}, {u.best.total} pts in {u.best.year}
                        </span>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {people.hits.length ? (
            <section className="section">
              <h2 className="sub-head">
                Contestants{" "}
                <span className="muted count">
                  {people.total > people.hits.length
                    ? `${people.hits.length} of ${people.total}`
                    : people.total}
                </span>
              </h2>
              <PersonTable
                rows={people.hits}
                label={label}
                onPick={openPerson}
              />
            </section>
          ) : null}

          {data && !schools.hits.length && !people.hits.length ? (
            <p className="muted empty">
              No contestant or university matches “{q.trim()}”. Only the{" "}
              {data.index.years[0]}–{data.index.years.at(-1)} scoreboards are
              machine-readable; earlier years exist as PDFs only.
            </p>
          ) : null}
        </>
      )}
    </>
  );
}

/** One contestant's full record: every edition entered, marked problem by problem. */
function ProfileView({
  profile,
  label,
  onBack,
}: {
  profile: Profile;
  label: (slug: string) => CompetitionLabel;
  onBack: () => void;
}) {
  const editions = profile.entries.length;
  return (
    <section className="section">
      <button className="back-link" onClick={onBack}>
        ← Back to results
      </button>
      <h2 className="section-title">{profile.name}</h2>

      {profile.universities.length ? (
        <UniversityChips names={profile.universities} />
      ) : (
        <p className="muted small">University not recorded</p>
      )}

      {profile.universities.length > 1 ? (
        <p className="muted small profile-spellings">
          The organisers spell institutions differently from year to year, so
          these may well be one university rather than {profile.universities.length}.
          The entry for each edition below records the spelling as printed.
        </p>
      ) : null}

      <dl className="stats profile-stats">
        <div>
          <dt>Participations</dt>
          <dd>{editions}</dd>
        </div>
        {profile.individual ? (
          <>
            <div>
              <dt>Best IMC score</dt>
              <dd>{profile.individual.bestTotal}</dd>
            </div>
            <div>
              <dt>Best IMC finish</dt>
              <dd>{profile.individual.bestFinish}</dd>
            </div>
          </>
        ) : null}
        {profile.team ? (
          <>
            <div>
              <dt>Best ICPC team rank</dt>
              <dd>{profile.team.bestRank}</dd>
            </div>
            <div>
              <dt>ICPC Medals</dt>
              <dd>{profile.team.medals}</dd>
            </div>
          </>
        ) : null}
        <div>
          <dt>Ranked prizes</dt>
          <dd>{profile.rankedPrizes}</dd>
        </div>
      </dl>

      {profile.entries.map((e) => {
        const team = isTeamEntry(e);
        const days = scoresByDay(e);
        return (
        <article
          key={`${e.competition}-${e.year}-${e.pos}`}
          className="card entry"
        >
          <header className="entry-head">
            <Link
              href={`/unicomp/competitions/${e.competition}/${e.year}`}
              className="entry-year"
            >
              {label(e.competition).shortName} {e.year}
            </Link>
            <span className="entry-tags">
              <span className="pill">
                {e.pos ? (team ? `Rank ${e.pos}` : `Position ${e.pos}`) : "Unranked"}
              </span>
              <span className="pill">
                {team
                  ? `${e.total ?? "–"} solved`
                  : `${e.total ?? "–"} points`}
              </span>
              {e.prize ? (
                <span className={`prize ${prizeClass(e.prize)}`}>{e.prize}</span>
              ) : null}
            </span>
          </header>
          <p className="muted small entry-uni">
            {e.university || "–"}
            {team && e.team ? <span className="entry-team"> · {e.team}</span> : null}
          </p>

          {days.length ? (
            <div className="scoredays">
              {days.map((d) => {
                const subtotal = dayTotal(e, d.day);
                return (
                  <div className="scoreday" key={d.day ?? d.offset}>
                    {/* A single paper needs no caption; it would label the only row. */}
                    {days.length > 1 && d.day !== null ? (
                      <p className="scoreday-label">
                        Day {d.day}
                        {subtotal !== null ? (
                          <span className="scoreday-total"> · {subtotal} pts</span>
                        ) : null}
                      </p>
                    ) : null}
                    <div className="scorestrip">
                      {d.scores.map((s, j) => {
                        const i = d.offset + j;
                        const cls = `scorecell ${
                          s === 10 ? "full" : s === 0 || s === null ? "zero" : ""
                        }`;
                        const body = (
                          <>
                            <span className="scorecell-n">P{i + 1}</span>
                            <span className="scorecell-v">{s ?? "–"}</span>
                          </>
                        );
                        const slug = e.problemSlugs?.[i];
                        return slug ? (
                          <Link
                            key={i}
                            href={`/unicomp/problems/${slug}`}
                            className={cls}
                            title={`Problem ${i + 1} – open the statement`}
                          >
                            {body}
                          </Link>
                        ) : (
                          <span key={i} className={cls}>
                            {body}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
              {/* Only reached when the edition's problem slugs are unknown, so the
                  marks could not be split — the paper subtotals still belong here. */}
              {days.length === 1 &&
              days[0].day === null &&
              (e.day1 !== null || e.day2 !== null) ? (
                <p className="scoreday-label">
                  Day 1 · {e.day1 ?? "–"} pts
                  <span className="scoreday-total">
                    {" "}
                    · Day 2 · {e.day2 ?? "–"} pts
                  </span>
                </p>
              ) : null}
            </div>
          ) : null}

          <Link
            href={`/unicomp/competitions/${e.competition}/${e.year}/results`}
            className="muted small underline"
          >
            Full {label(e.competition).shortName} {e.year} scoreboard →
          </Link>
        </article>
        );
      })}

      <p className="muted small profile-caveat">
        Contestants are matched by the name printed on the scoreboard. No name
        repeats within a single edition, but two people sharing a name across
        different years would appear here as one – the university on each entry
        is the thing to check.
      </p>
    </section>
  );
}

/**
 * Every spelling an institution appears under, as chips: a wrapped list needs
 * no separators, which would otherwise strand a dot at the start of a line.
 */
function UniversityChips({ names }: { names: string[] }) {
  return (
    <ul className="cell-list cell-unis">
      {names.map((u) => (
        <li key={u}>{u}</li>
      ))}
    </ul>
  );
}

/**
 * Search hits: one row per contestant, not per entry. Both list columns wrap
 * rather than widening the table, since a nine-time entrant carries nine
 * editions and as many spellings of their university.
 */
function PersonTable({
  rows,
  label,
  onPick,
}: {
  rows: PersonSummary[];
  label: (slug: string) => CompetitionLabel;
  onPick: (name: string) => void;
}) {
  return (
    <div className="results-table card">
      <table>
        <thead>
          <tr>
            <th>Contestant</th>
            <th>Universities</th>
            <th>Competitions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.name}>
              <td>
                <button className="namelink" onClick={() => onPick(p.name)}>
                  {p.name}
                </button>
              </td>
              <td className="muted">
                {p.universities.length ? (
                  <UniversityChips names={p.universities} />
                ) : (
                  "–"
                )}
              </td>
              <td>
                <ul className="cell-list cell-years">
                  {p.editions.map((e) => (
                    <li key={`${e.competition}-${e.year}`}>
                      <Link
                        href={`/unicomp/competitions/${e.competition}/${e.year}/results`}
                        className="pill pill-link"
                      >
                        {label(e.competition).shortName} {e.year}
                      </Link>
                    </li>
                  ))}
                </ul>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ContestantTable({
  rows,
  showUniversity,
  label,
  onPick,
}: {
  rows: Contestant[];
  showUniversity: boolean;
  label: (slug: string) => CompetitionLabel;
  onPick: (name: string) => void;
}) {
  return (
    <div className="results-table card">
      <table>
        <thead>
          <tr>
            <th>Competition</th>
            <th className="num">#</th>
            <th>Contestant</th>
            {showUniversity ? <th>University</th> : <th>City</th>}
            <th className="num">Total</th>
            <th>Prize</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={`${r.year}-${r.name}-${i}`}>
              <td>
                <Link
                  href={`/unicomp/competitions/${r.competition}/${r.year}/results`}
                  className="strong nowrap"
                >
                  {label(r.competition).shortName} {r.year}
                </Link>
              </td>
              <td className="num muted">{r.pos}</td>
              <td className="nowrap">
                <button className="namelink" onClick={() => onPick(r.name)}>
                  {r.name}
                </button>
              </td>
              <td className="muted">{showUniversity ? r.university : r.city || "–"}</td>
              <td className="num strong">{r.total ?? "–"}</td>
              <td>
                {r.prize ? (
                  <span className={`prize ${prizeClass(r.prize)}`}>{r.prize}</span>
                ) : (
                  <span className="muted">–</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
