"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Action, StampedAction } from "../engine/actions";
import { apply, deadlineOf, emptyState } from "../engine/reducer";
import type { GameState } from "../engine/types";

export type RoomStatus = "loading" | "live" | "offline" | "missing";

export interface Room {
  /** The game as everyone at the table sees it. */
  state: GameState;
  status: RoomStatus;
  /** Player ids seen polling recently. */
  online: Set<string>;
  /** `Date.now()` corrected onto the server's clock, for move timers. */
  serverNow: () => number;
  send: (action: Action) => void;
  /** True while a move of ours is on its way to the server. */
  sending: boolean;
  /** Deployed without Redis: rooms will not survive. Never set in dev. */
  ephemeral: boolean;
}

/** A player counts as connected if the server heard from them this recently. */
const ONLINE_WINDOW_MS = 12_000;

/**
 * How long to wait before the next poll.
 *
 * The table is quiet most of the time — someone is thinking, or the room is
 * sitting in the lobby waiting for a friend — so the interval backs off from
 * two-thirds of a second to five as nothing happens, and collapses again the
 * moment a card lands. A hidden tab drops to a slow keep-alive: it still needs
 * to hold its presence entry so the others do not see it drop out, but nobody
 * is looking at it.
 */
function pollDelay(msSinceChange: number, awaitingOwnMove: boolean): number {
  if (typeof document !== "undefined" && document.hidden) return 15_000;
  if (awaitingOwnMove) return 300;
  if (msSinceChange < 5_000) return 900;
  if (msSinceChange < 20_000) return 1_800;
  if (msSinceChange < 60_000) return 3_000;
  return 6_000;
}

interface PollResponse {
  seq: number;
  actions: StampedAction[];
  present: Record<string, number>;
  now: number;
  ephemeral?: boolean;
}

export function useRoom(code: string, me: string): Room {
  const [confirmed, setConfirmed] = useState<GameState>(emptyState);
  const [optimistic, setOptimistic] = useState<GameState | null>(null);
  const [status, setStatus] = useState<RoomStatus>("loading");
  const [present, setPresent] = useState<Record<string, number>>({});
  const [ephemeral, setEphemeral] = useState(false);

  // The polling loop owns these; nothing writes them during render.
  const stateRef = useRef<GameState>(confirmed);
  const seqRef = useRef(0);
  const offsetRef = useRef(0);
  const lastChangeRef = useRef(0);
  /** Sequence number our in-flight move landed at, or 0 when nothing is pending. */
  const pendingSeqRef = useRef(0);
  const pendingSinceRef = useRef(0);
  const wakeRef = useRef<() => void>(() => {});

  const serverNow = useCallback(() => Date.now() + offsetRef.current, []);

  /* ---------------------------------------------------------------- polling */

  useEffect(() => {
    if (!code || !me) return;
    lastChangeRef.current = Date.now();
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const schedule = () => {
      if (cancelled) return;
      const pending = pendingSeqRef.current > 0 || pendingSinceRef.current > 0;
      timer = setTimeout(tick, pollDelay(Date.now() - lastChangeRef.current, pending));
    };

    const tick = async () => {
      if (cancelled) return;
      try {
        const res = await fetch(
          `/api/durak/rooms/${encodeURIComponent(code)}?since=${seqRef.current}&me=${encodeURIComponent(me)}`,
          { cache: "no-store" },
        );
        if (cancelled) return;

        if (res.status === 404) {
          setStatus("missing");
          return; // a dead code will not come back to life; stop polling
        }
        if (!res.ok) throw new Error(`poll ${res.status}`);

        const body = (await res.json()) as PollResponse;
        if (cancelled) return;

        offsetRef.current = body.now - Date.now();
        setStatus("live");
        setPresent(body.present);
        setEphemeral(body.ephemeral === true);

        if (body.actions.length > 0) {
          let next = stateRef.current;
          for (const action of body.actions) next = apply(next, action);
          stateRef.current = next;
          seqRef.current = body.seq;
          lastChangeRef.current = Date.now();
          setConfirmed(next);

          // Our own move has come back round through the log — the guess we
          // were showing is now redundant.
          if (pendingSeqRef.current && body.seq >= pendingSeqRef.current) {
            pendingSeqRef.current = 0;
            pendingSinceRef.current = 0;
            setOptimistic(null);
          }
        } else if (
          pendingSinceRef.current &&
          Date.now() - pendingSinceRef.current > 4_000
        ) {
          // The move never landed. Fall back to the truth rather than leaving
          // a phantom card on the table.
          pendingSeqRef.current = 0;
          pendingSinceRef.current = 0;
          setOptimistic(null);
        }
      } catch {
        if (!cancelled) setStatus("offline");
      } finally {
        schedule();
      }
    };

    wakeRef.current = () => {
      if (timer) clearTimeout(timer);
      void tick();
    };

    void tick();

    const onWake = () => {
      if (!document.hidden) wakeRef.current();
    };
    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("focus", onWake);
    window.addEventListener("online", onWake);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("focus", onWake);
      window.removeEventListener("online", onWake);
    };
  }, [code, me]);

  /* ------------------------------------------------------------------ send */

  const send = useCallback(
    (action: Action) => {
      // Show the move immediately. The server decides the real order, and the
      // next poll replaces this guess with whatever actually happened.
      const guess = apply(stateRef.current, {
        ...action,
        seq: seqRef.current + 1,
        at: Date.now() + offsetRef.current,
      } as StampedAction);
      if (guess !== stateRef.current) setOptimistic(guess);
      pendingSinceRef.current = Date.now();

      void (async () => {
        try {
          const res = await fetch(`/api/durak/rooms/${encodeURIComponent(code)}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action }),
          });
          if (res.ok) {
            const { seq } = (await res.json()) as { seq: number };
            pendingSeqRef.current = seq;
          } else {
            pendingSeqRef.current = 0;
            pendingSinceRef.current = 0;
            setOptimistic(null);
          }
        } catch {
          pendingSeqRef.current = 0;
          pendingSinceRef.current = 0;
          setOptimistic(null);
        } finally {
          wakeRef.current();
        }
      })();
    },
    [code],
  );

  /* --------------------------------------------------------------- timeouts */

  const state = optimistic ?? confirmed;

  // Nobody's move can hang forever, but the player who ran out of time may be
  // the one who vanished — so every client watches the clock and any of them
  // can call it. Seats are staggered so they do not all fire at once, and the
  // reducer drops the duplicates.
  const seat = useMemo(
    () => state.players.findIndex((p) => p.id === me),
    [state.players, me],
  );
  useEffect(() => {
    const deadline = deadlineOf(state);
    if (deadline === null || state.phase !== "playing") return;
    const stagger = 600 + 350 * Math.max(0, seat);
    const wait = deadline + stagger - (Date.now() + offsetRef.current);
    const timer = setTimeout(() => send({ t: "timeout" }), Math.max(0, wait));
    return () => clearTimeout(timer);
  }, [state, seat, send]);

  /* ---------------------------------------------------------------- output */

  const online = useMemo(() => {
    const ids = new Set<string>();
    for (const [id, age] of Object.entries(present)) {
      if (age < ONLINE_WINDOW_MS) ids.add(id);
    }
    return ids;
  }, [present]);

  return {
    state,
    status,
    online,
    serverNow,
    send,
    sending: optimistic !== null,
    ephemeral,
  };
}
