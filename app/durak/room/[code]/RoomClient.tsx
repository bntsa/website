"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PlayingCard } from "../../components/Card";
import { Options } from "../../components/Options";
import { Seat, type SeatRole } from "../../components/Seat";
import { Stock, TableCloth } from "../../components/Table";
import { SUIT_GLYPH, sortHand, suitOf, type Card } from "../../engine/cards";
import {
  canAttack,
  canPass,
  canTake,
  canTransfer,
  coverableSlots,
  deadlineOf,
  legalAttacks,
  maxPlayersFor,
  onTheClock,
} from "../../engine/reducer";
import { MIN_PLAYERS, type RoomConfig } from "../../engine/types";
import { getPlayerName, setPlayerName, suggestName, usePlayerId } from "../../net/identity";
import { useRoom } from "../../net/useRoom";
import styles from "../../durak.module.css";

/**
 * Re-render on a timer, but only while something is actually counting down.
 * An untimed game does no work at all here.
 */
function useTick(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

export default function RoomClient({ code }: { code: string }) {
  const me = usePlayerId();
  const { state, status, online, serverNow, send, ephemeral } = useRoom(code, me);
  const [selected, setSelected] = useState<Card | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const joinedRef = useRef(false);

  const player = state.players.find((p) => p.id === me) ?? null;
  const seated = player !== null;

  /* ------------------------------------------------------------- joining */

  useEffect(() => {
    if (joinedRef.current || status !== "live" || !me) return;
    if (!state.seed || state.phase !== "lobby") return;
    if (state.players.some((p) => p.id === me)) return;
    if (state.players.length >= maxPlayersFor(state.config.deckSize)) return;
    joinedRef.current = true;
    const name = getPlayerName() || suggestName();
    setPlayerName(name);
    send({ t: "join", pid: me, name });
  }, [status, me, state.seed, state.phase, state.players, state.config.deckSize, send]);

  /* -------------------------------------------------------------- timers */

  const deadline = deadlineOf(state);
  const now = useTick(deadline !== null);
  const clockFor = useCallback(
    (pid: string): number | null => {
      if (deadline === null || !onTheClock(state).includes(pid)) return null;
      const left = deadline - (now + (serverNow() - Date.now()));
      return left / (state.config.moveSeconds * 1000);
    },
    [deadline, state, now, serverNow],
  );
  const secondsLeft =
    deadline === null ? null : Math.max(0, Math.ceil((deadline - serverNow()) / 1000));

  /* --------------------------------------------------------------- moves */

  const iDefend = seated && state.defenderId === me && !state.taking;
  const myHand = useMemo(
    () => (player ? sortHand(state.hands[me] ?? [], state.trumpSuit) : []),
    [player, state.hands, state.trumpSuit, me],
  );
  const attackable = useMemo(
    () => new Set(seated ? legalAttacks(state, me) : []),
    [state, me, seated],
  );
  // A selection only ever means something while the card is still in hand.
  // Deriving it rather than clearing it in an effect means a card played from
  // under us (or picked up by the defender) simply stops being highlighted.
  const held = selected !== null && myHand.includes(selected) ? selected : null;

  const targets = useMemo(
    () => (held && iDefend ? coverableSlots(state, held) : []),
    [held, iDefend, state],
  );

  const playCard = useCallback(
    (card: Card) => {
      if (!seated) return;
      if (iDefend) {
        const slots = coverableSlots(state, card);
        const transferable = canTransfer(state, me, card);
        if (slots.length === 1 && !transferable) {
          setSelected(null);
          send({ t: "defend", pid: me, card, slot: slots[0] });
          return;
        }
        if (slots.length === 0 && transferable) {
          setSelected(null);
          send({ t: "transfer", pid: me, card });
          return;
        }
        if (slots.length > 0 || transferable) {
          setSelected((c) => (c === card ? null : card));
          return;
        }
      }
      if (canAttack(state, me, card)) {
        setSelected(null);
        send({ t: "attack", pid: me, card });
      }
    },
    [seated, iDefend, state, me, send],
  );

  const cover = useCallback(
    (slot: number) => {
      if (!held) return;
      setSelected(null);
      send({ t: "defend", pid: me, card: held, slot });
    },
    [held, me, send],
  );

  /* ---------------------------------------------------------- share link */

  const copy = useCallback(async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(null), 1600);
    } catch {
      setCopied(null);
    }
  }, []);

  const shareUrl =
    typeof window === "undefined" ? "" : `${window.location.origin}/durak/room/${code}`;

  /* --------------------------------------------------------------- shell */

  if (status === "missing") {
    return (
      <div className={styles.shell}>
        <Header code={code} />
        <div className={styles.centred}>
          <h1 className={styles.sectionTitle}>No table with that code</h1>
          <p className={styles.sectionHint}>
            The party may have finished, or the code was mistyped. Tables are kept
            for a day after the last card.
          </p>
          <Link href="/durak" className={`${styles.btn} ${styles.btnPrimary}`}>
            Back to the front door
          </Link>
        </div>
      </div>
    );
  }

  if (status === "loading" || !state.seed) {
    return (
      <div className={styles.shell}>
        <Header code={code} />
        <div className={styles.centred}>
          <p className={styles.sectionHint}>Finding the table…</p>
        </div>
      </div>
    );
  }

  /* --------------------------------------------------------------- lobby */

  if (state.phase === "lobby") {
    const isHost = state.hostId === me;
    const seats = maxPlayersFor(state.config.deckSize);
    const canStart = state.players.length >= MIN_PLAYERS && state.players.length <= seats;

    return (
      <div className={styles.shell}>
        <Header code={code} status={status} ephemeral={ephemeral} />
        <div className={styles.roomBody}>
          <div className={styles.roomInner}>
            <section className={`${styles.panel} ${styles.card2}`}>
              <h2 className={styles.sectionTitle}>Party code</h2>
              <p className={styles.sectionHint}>Anyone with this can sit down.</p>
              <div className={styles.codeBox}>
                <span className={styles.codeValue}>{code}</span>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnGhost}`}
                  onClick={() => copy(code, "code")}
                >
                  {copied === "code" ? "Copied" : "Copy code"}
                </button>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnGhost}`}
                  onClick={() => copy(shareUrl, "link")}
                >
                  {copied === "link" ? "Copied" : "Copy link"}
                </button>
              </div>

              <h3 className={styles.sectionTitle} style={{ marginTop: "1.2rem" }}>
                At the table ({state.players.length}/{seats})
              </h3>
              <ul className={styles.playerList}>
                {state.players.map((p) => (
                  <li
                    key={p.id}
                    className={`${styles.playerRow} ${p.id === me ? styles.playerYou : ""}`}
                  >
                    <span
                      className={`${styles.seatDot} ${online.has(p.id) ? "" : styles.seatDotAway}`}
                    />
                    <span className={styles.seatName}>{p.name}</span>
                    {p.id === state.hostId && <span className={styles.tag}>Host</span>}
                    {p.id === me && <span className={styles.tag}>You</span>}
                  </li>
                ))}
              </ul>

              {!seated && (
                <p className={styles.notice}>
                  The table is full — you can watch, but you will not be dealt in.
                </p>
              )}

              <div style={{ display: "flex", gap: "0.5rem", marginTop: "1.1rem", flexWrap: "wrap" }}>
                {isHost ? (
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnPrimary}`}
                    disabled={!canStart}
                    onClick={() => send({ t: "start", pid: me })}
                  >
                    {canStart ? "Deal" : `Waiting for ${MIN_PLAYERS - state.players.length} more`}
                  </button>
                ) : (
                  <span className={styles.chip}>Waiting for the host to deal…</span>
                )}
                {seated && (
                  <LeaveButton onLeave={() => send({ t: "leave", pid: me })} />
                )}
              </div>
            </section>

            <section className={`${styles.panel} ${styles.card2}`}>
              <h2 className={styles.sectionTitle}>House rules</h2>
              <p className={styles.sectionHint}>
                {isHost
                  ? "Change anything before you deal."
                  : "Only the host can change these."}
              </p>
              <Options
                value={state.config}
                onChange={(config: RoomConfig) => send({ t: "config", pid: me, config })}
                disabled={!isHost}
                seated={state.players.length}
              />
            </section>
          </div>
        </div>
      </div>
    );
  }

  /* ---------------------------------------------------------------- game */

  const others = state.players.filter((p) => p.id !== me);
  const roleOf = (pid: string): SeatRole => {
    if (state.finished.includes(pid)) return "out";
    if (pid === state.defenderId) return "defend";
    if (state.passed.includes(pid)) return "passed";
    if (pid === state.attackerId) return "attack";
    return null;
  };

  const iAmOnTheClock = seated && onTheClock(state).includes(me);
  const iCanTake = seated && canTake(state, me);
  const iCanPass = seated && canPass(state, me);
  const selectedTransfers = held !== null && seated && canTransfer(state, me, held);

  let prompt: string;
  if (!seated) {
    prompt = "You are watching this game.";
  } else if (state.finished.includes(me)) {
    prompt = "You are out — sit back and enjoy it.";
  } else if (state.defenderId === me) {
    prompt = state.taking
      ? "You are taking — waiting for the last throw-ins."
      : state.table.length === 0
        ? "You are defending. Waiting for the attack."
        : targets.length > 0
          ? "Tap the attack you want to cover."
          : state.table.some((p) => !p.defence)
            ? "Cover the attack, or take it."
            : "Covered. Waiting for the attackers.";
  } else if (state.taking && state.defenderId) {
    prompt = `${state.players.find((p) => p.id === state.defenderId)?.name} is taking — throw in what you can.`;
  } else if (me === state.attackerId && state.table.length === 0) {
    prompt = "Your attack. Play a card.";
  } else if (attackable.size > 0) {
    prompt = "You can throw in.";
  } else {
    prompt = "Waiting for the others.";
  }

  const emptyHint =
    state.attackerId === me
      ? "Your lead — play a card from your hand."
      : `Waiting for ${state.players.find((p) => p.id === state.attackerId)?.name ?? "the attacker"} to lead.`;

  return (
    <div className={`${styles.shell} ${styles.room}`}>
      <Header
        code={code}
        status={status}
        ephemeral={ephemeral}
        trump={SUIT_GLYPH[state.trumpSuit]}
        onLeave={seated ? () => send({ t: "leave", pid: me }) : undefined}
      />

      <div className={styles.board}>
        <div className={styles.seats}>
          {others.map((p) => (
            <Seat
              key={p.id}
              player={p}
              hand={state.hands[p.id] ?? []}
              trump={state.trumpSuit}
              role={roleOf(p.id)}
              online={online.has(p.id)}
              clock={clockFor(p.id)}
            />
          ))}
          <ul className={styles.feed}>
            {state.feed
              .slice(-14)
              .reverse()
              .map((entry) => (
                <li key={entry.id} className={styles.feedLine}>
                  {entry.text}
                </li>
              ))}
          </ul>
        </div>

        <div className={styles.centre}>
          <Stock state={state} />
          <TableCloth
            state={state}
            targets={targets}
            onCover={cover}
            emptyHint={emptyHint}
          />
        </div>
      </div>

      <div className={styles.mine}>
        <div className={styles.mineHead}>
          <span className={`${styles.prompt} ${iAmOnTheClock ? "" : styles.promptMuted}`}>
            {prompt}
          </span>
          {secondsLeft !== null && iAmOnTheClock && (
            <span className={`${styles.chip} ${secondsLeft <= 5 ? styles.chipWarn : ""}`}>
              {secondsLeft}s
            </span>
          )}
          <div className={styles.mineActions}>
            {selectedTransfers && (
              <button
                type="button"
                className={styles.btn}
                onClick={() => {
                  const card = held as Card;
                  setSelected(null);
                  send({ t: "transfer", pid: me, card });
                }}
              >
                Pass it on
              </button>
            )}
            {iCanTake && (
              <button
                type="button"
                className={`${styles.btn} ${styles.btnDanger}`}
                onClick={() => send({ t: "take", pid: me })}
              >
                Take
              </button>
            )}
            {iCanPass && (
              <button
                type="button"
                className={`${styles.btn} ${styles.btnPrimary}`}
                onClick={() => send({ t: "pass", pid: me })}
              >
                Done
              </button>
            )}
          </div>
        </div>

        {seated ? (
          <div className={`${styles.fan} ${styles.myFan}`}>
            {myHand.map((card) => {
              const isTrump = suitOf(card) === state.trumpSuit;
              const usable =
                attackable.has(card) ||
                (iDefend &&
                  (coverableSlots(state, card).length > 0 || canTransfer(state, me, card)));
              return (
                <PlayingCard
                  key={card}
                  card={card}
                  trump={isTrump}
                  playable={usable && held !== card}
                  muted={!usable}
                  selected={held === card}
                  onClick={() => playCard(card)}
                />
              );
            })}
            {myHand.length === 0 && (
              <p className={styles.spectating}>Your hand is empty.</p>
            )}
          </div>
        ) : (
          <p className={styles.spectating}>Watching — every hand is face up anyway.</p>
        )}
      </div>

      {state.phase === "over" && (
        <GameOver
          loserName={state.players.find((p) => p.id === state.loserId)?.name ?? null}
          iLost={state.loserId === me}
          canReturn={seated && !state.left.includes(me)}
          autoReturn={state.hostId === me}
          onReturn={() => send({ t: "lobby", pid: me })}
        />
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function Header({
  code,
  status,
  trump,
  ephemeral,
  onLeave,
}: {
  code: string;
  status?: string;
  trump?: string;
  ephemeral?: boolean;
  onLeave?: () => void;
}) {
  return (
    <>
      {ephemeral && (
        <p className={styles.statusLine}>
          This deployment has no Redis configured — tables here can vanish at any
          moment. Add an Upstash Redis integration and redeploy.
        </p>
      )}
      {status === "offline" && (
        <p className={styles.statusLine}>
          Lost touch with the table — trying to reconnect.
        </p>
      )}
      <header className={styles.topbar}>
        <Link href="/durak" className={styles.brand}>
          Open <span>Durak</span>
        </Link>
        <span className={`${styles.chip} ${styles.chipStrong}`}>{code}</span>
        {trump && (
          <span className={styles.chip}>
            Trump <strong style={{ color: "var(--brass)" }}>{trump}</strong>
          </span>
        )}
        <div className={styles.topbarSpacer} />
        {onLeave && <LeaveButton onLeave={onLeave} />}
      </header>
    </>
  );
}

/** Leaving mid-game folds your hand, so it takes a second press to confirm. */
function LeaveButton({ onLeave }: { onLeave: () => void }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const id = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(id);
  }, [armed]);

  return (
    <button
      type="button"
      className={`${styles.btn} ${styles.btnGhost} ${armed ? styles.btnDanger : ""}`}
      onClick={() => (armed ? onLeave() : setArmed(true))}
    >
      {armed ? "Really leave?" : "Leave"}
    </button>
  );
}

/** How long the result stays up before the host sends everyone back to the lobby. */
const RESULT_MS = 6000;

function GameOver({
  loserName,
  iLost,
  canReturn,
  autoReturn,
  onReturn,
}: {
  loserName: string | null;
  iLost: boolean;
  canReturn: boolean;
  autoReturn: boolean;
  onReturn: () => void;
}) {
  // One client (the host) drives the automatic return so the log is not filled
  // with duplicates; anyone else can still press the button, and a duplicate
  // lobby action is a no-op in the reducer.
  // The callback is a fresh closure every render and the poll re-renders
  // constantly, so it lives in a ref — otherwise the timer would restart forever.
  const returnRef = useRef(onReturn);
  useEffect(() => {
    returnRef.current = onReturn;
  });
  useEffect(() => {
    if (!autoReturn || !canReturn) return;
    const id = setTimeout(() => returnRef.current(), RESULT_MS);
    return () => clearTimeout(id);
  }, [autoReturn, canReturn]);

  return (
    <div className={styles.overlay}>
      <div className={styles.overlayCard}>
        <div className={styles.vineRule} aria-hidden="true" />
        <h2
          className={`${styles.overlayTitle} ${iLost ? styles.overlayLoser : styles.overlayWin}`}
        >
          {loserName === null
            ? "A drawn game"
            : iLost
              ? "You are the durak"
              : `${loserName} is the durak`}
        </h2>
        <p className={styles.overlayText}>
          {loserName === null
            ? "Everyone went out on the same bout — nobody wears it."
            : iLost
              ? "Left holding the cards."
              : "Out clean."}
          {canReturn && " Heading back to the lobby…"}
        </p>
        <div className={styles.overlayActions}>
          {canReturn && (
            <button
              type="button"
              className={`${styles.btn} ${styles.btnPrimary}`}
              onClick={onReturn}
            >
              Back to lobby
            </button>
          )}
          <Link href="/durak" className={styles.btn}>
            Leave
          </Link>
        </div>
        <div className={styles.vineRule} aria-hidden="true" />
      </div>
    </div>
  );
}
