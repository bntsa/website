/**
 * Shape-checking for anything a browser posts into a room's log.
 *
 * The rules engine already refuses illegal *moves*, and with open cards there
 * is nothing to cheat at anyway — but a malformed action is a different matter,
 * because every player replays the same log. One bad record would break the
 * room for everyone, so nothing reaches the log until it parses cleanly here.
 */

import type { Action } from "@/app/durak/engine/actions";
import { SUITS, type DeckSize, type Suit } from "@/app/durak/engine/cards";
import {
  DEFAULT_CONFIG,
  MAX_PLAYERS,
  type AttackCap,
  type RoomConfig,
  type ThrowInRule,
} from "@/app/durak/engine/types";

const DECK_SIZES: DeckSize[] = [20, 24, 36, 52];
const THROW_IN: ThrowInRule[] = ["attacker", "neighbours", "all"];
const ATTACK_CAPS: AttackCap[] = [4, 5, 6, 8, "hand"];
export const MOVE_SECONDS = [0, 15, 30, 60, 120] as const;

const NAME_MAX = 18;
const CARD_RE = /^(?:[2-9]|1[0-4])[SHDC]$/;

type Obj = Record<string, unknown>;

function str(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const trimmed = v.trim().slice(0, max);
  return trimmed.length > 0 ? trimmed : null;
}

function card(v: unknown): string | null {
  return typeof v === "string" && CARD_RE.test(v) ? v : null;
}

/** Player ids are minted client-side, so pin down their shape here. */
export function playerId(v: unknown): string | null {
  return typeof v === "string" && /^[a-z0-9]{6,32}$/.test(v) ? v : null;
}

/** Clamp an arbitrary object into a valid config, falling back per field. */
export function parseConfig(raw: unknown): RoomConfig {
  const o = (raw ?? {}) as Obj;
  const pickFrom = <T>(options: readonly T[], value: unknown, fallback: T): T =>
    (options as readonly unknown[]).includes(value) ? (value as T) : fallback;

  return {
    deckSize: pickFrom(DECK_SIZES, o.deckSize, DEFAULT_CONFIG.deckSize),
    openDeck: typeof o.openDeck === "boolean" ? o.openDeck : DEFAULT_CONFIG.openDeck,
    throwIn: pickFrom(THROW_IN, o.throwIn, DEFAULT_CONFIG.throwIn),
    attackCap: pickFrom(ATTACK_CAPS, o.attackCap, DEFAULT_CONFIG.attackCap),
    allowTransfer:
      typeof o.allowTransfer === "boolean" ? o.allowTransfer : DEFAULT_CONFIG.allowTransfer,
    moveSeconds: pickFrom(MOVE_SECONDS, o.moveSeconds, DEFAULT_CONFIG.moveSeconds),
  };
}

/** Null when the payload is not a well-formed action. */
export function parseAction(raw: unknown): Action | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Obj;
  const pid = playerId(o.pid);

  switch (o.t) {
    case "create": {
      const name = str(o.name, NAME_MAX);
      const seed = str(o.seed, 32);
      if (!pid || !name || !seed) return null;
      return { t: "create", pid, name, seed, config: parseConfig(o.config) };
    }
    case "join":
    case "rename": {
      const name = str(o.name, NAME_MAX);
      if (!pid || !name) return null;
      return { t: o.t, pid, name };
    }
    case "leave":
    case "start":
    case "take":
    case "pass":
    case "lobby":
      return pid ? { t: o.t, pid } : null;
    case "config":
      return pid ? { t: "config", pid, config: parseConfig(o.config) } : null;
    case "attack":
    case "transfer": {
      const c = card(o.card);
      if (!pid || !c) return null;
      return { t: o.t, pid, card: c };
    }
    case "defend": {
      const c = card(o.card);
      const slot = o.slot;
      if (!pid || !c) return null;
      if (typeof slot !== "number" || !Number.isInteger(slot) || slot < 0 || slot >= MAX_PLAYERS * 6) {
        return null;
      }
      return { t: "defend", pid, card: c, slot };
    }
    case "timeout":
      return { t: "timeout" };
    default:
      return null;
  }
}

export function isSuit(v: unknown): v is Suit {
  return typeof v === "string" && (SUITS as string[]).includes(v);
}
