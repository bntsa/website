/**
 * Room storage for Durak.
 *
 * A room is an append-only list of actions plus a small presence hash. Nothing
 * else is persisted: every client replays the list through the pure reducer to
 * get the game state, so the store never has to understand the rules, and two
 * clients acting at once can never lose a write — `RPUSH` decides the order and
 * both replicas replay it the same way.
 *
 * Upstash Redis (added through the Vercel marketplace) is the backing store in
 * production, reached over its REST API so it works from a serverless function
 * with no connection pooling. With no credentials configured the module falls
 * back to a per-process Map, which is enough for `next dev` and single-node
 * hosting but will not survive Vercel's serverless instances.
 */

import type { Action, StampedAction } from "@/app/durak/engine/actions";

/** Rooms evaporate a day after their last action. */
const TTL_SECONDS = 24 * 60 * 60;
const logKey = (code: string) => `durak:log:${code}`;
const seenKey = (code: string) => `durak:seen:${code}`;

/* -------------------------------------------------------------------------- */
/* upstash rest transport                                                      */
/* -------------------------------------------------------------------------- */

/**
 * The Vercel marketplace integration and the standalone Upstash integration
 * inject different names for the same pair of values, so accept both.
 */
function credentials(): { url: string; token: string } | null {
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ""), token };
}

export function isPersistent(): boolean {
  return credentials() !== null;
}

type Command = (string | number)[];

/** Run commands in one round trip. Upstash returns one result per command. */
async function pipeline(commands: Command[]): Promise<unknown[]> {
  const creds = credentials();
  if (!creds) throw new Error("no redis credentials");
  const res = await fetch(`${creds.url}/pipeline`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${creds.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(commands),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`redis ${res.status}: ${await res.text().catch(() => "")}`);
  }
  const body = (await res.json()) as { result?: unknown; error?: string }[];
  return body.map((entry) => {
    if (entry.error) throw new Error(`redis: ${entry.error}`);
    return entry.result;
  });
}

/* -------------------------------------------------------------------------- */
/* in-memory fallback                                                          */
/* -------------------------------------------------------------------------- */

interface MemRoom {
  log: string[];
  seen: Map<string, number>;
  expires: number;
}

/**
 * Survives the module reloads that `next dev` does on every edit — without the
 * globalThis stash, saving a file would silently empty every open room.
 */
const memory: Map<string, MemRoom> = ((
  globalThis as unknown as { __durakRooms?: Map<string, MemRoom> }
).__durakRooms ??= new Map());

function memRoom(code: string, create: boolean): MemRoom | null {
  const now = Date.now();
  for (const [key, room] of memory) if (room.expires < now) memory.delete(key);
  let room = memory.get(code) ?? null;
  if (!room && create) {
    room = { log: [], seen: new Map(), expires: now + TTL_SECONDS * 1000 };
    memory.set(code, room);
  }
  if (room) room.expires = now + TTL_SECONDS * 1000;
  return room;
}

/* -------------------------------------------------------------------------- */
/* public api                                                                  */
/* -------------------------------------------------------------------------- */

export interface RoomSlice {
  /** Total actions in the log — the client's next `since`. */
  seq: number;
  /** Actions numbered strictly above the requested `since`. */
  actions: StampedAction[];
  /** Player id → ms since that player was last seen polling. */
  present: Record<string, number>;
}

/**
 * Hard ceiling on a room's log. A full game runs to a few hundred actions, so
 * this is only ever hit by a client stuck in a loop or someone hammering the
 * endpoint; the room freezes rather than growing without bound.
 */
export const MAX_LOG = 20_000;

/** `append` returns this when the room's log has hit its ceiling. */
export const LOG_FULL = -1;
/** `append` returns this when the room does not exist (and must not be created). */
export const NO_ROOM = -2;

/**
 * Existence check, ceiling check and write, atomically. Splitting these into
 * separate round trips would both cost three times as much on a metered Redis
 * and leave races between the checks and the write.
 */
const APPEND_SCRIPT = `
local len = redis.call('LLEN', KEYS[1])
if len == 0 and ARGV[4] ~= '1' then return -2 end
if len >= tonumber(ARGV[2]) then return -1 end
local n = redis.call('RPUSH', KEYS[1], ARGV[1])
redis.call('EXPIRE', KEYS[1], ARGV[3])
return n
`;

/**
 * Append one action, returning the sequence number it took (or `LOG_FULL` /
 * `NO_ROOM`). RPUSH decides the ordering, so two players moving at the same
 * instant can never overwrite each other — both moves land, and every client
 * replays them in the same order.
 *
 * `create` opens a room; everything else refuses to resurrect a dead code.
 */
export async function append(code: string, action: Action): Promise<number> {
  const at = Date.now();
  const payload = JSON.stringify({ ...action, at });
  const opensRoom = action.t === "create";

  if (!isPersistent()) {
    const room = memRoom(code, opensRoom);
    if (!room) return NO_ROOM;
    if (room.log.length >= MAX_LOG) return LOG_FULL;
    room.log.push(payload);
    return room.log.length;
  }

  const [seq] = (await pipeline([
    [
      "EVAL",
      APPEND_SCRIPT,
      1,
      logKey(code),
      payload,
      MAX_LOG,
      TTL_SECONDS,
      opensRoom ? "1" : "0",
    ],
  ])) as [number];
  return seq;
}

/** Does this room exist yet? Used to reject joins on a stale link. */
export async function exists(code: string): Promise<boolean> {
  if (!isPersistent()) return memRoom(code, false) !== null;
  const [len] = (await pipeline([["LLEN", logKey(code)]])) as [number];
  return len > 0;
}

/**
 * Refresh the caller's presence and read the new actions — one script, one
 * billed command.
 *
 * This is the hot path: every player in every open room runs it several times a
 * second. Done as a pipeline of HSET + EXPIRE + LRANGE + HGETALL it cost four
 * commands a tick, which is the difference between a metered Redis lasting
 * months and lasting days.
 */
const POLL_SCRIPT = `
if ARGV[2] ~= '' then
  redis.call('HSET', KEYS[2], ARGV[2], ARGV[3])
  redis.call('EXPIRE', KEYS[2], ARGV[4])
end
return { redis.call('LRANGE', KEYS[1], tonumber(ARGV[1]), -1), redis.call('HGETALL', KEYS[2]) }
`;

/**
 * Fetch everything after `since`, and mark `me` as present in the same trip.
 * Clients call this on every poll, so it has to stay a single round trip.
 */
export async function poll(
  code: string,
  since: number,
  me: string | null,
): Promise<RoomSlice> {
  const now = Date.now();

  if (!isPersistent()) {
    const room = memRoom(code, false);
    if (!room) return { seq: 0, actions: [], present: {} };
    if (me) room.seen.set(me, now);
    const present: Record<string, number> = {};
    for (const [id, ts] of room.seen) present[id] = now - ts;
    return {
      seq: room.log.length,
      actions: room.log
        .slice(since)
        .map((s, i) => ({ ...(JSON.parse(s) as StampedAction), seq: since + i + 1 })),
      present,
    };
  }

  const [result] = (await pipeline([
    [
      "EVAL",
      POLL_SCRIPT,
      2,
      logKey(code),
      seenKey(code),
      since,
      me ?? "",
      now,
      TTL_SECONDS,
    ],
  ])) as [[string[], string[]]];
  const [raw, seenRaw] = result;

  const actions = raw.map((entry, i) => ({
    // LRANGE from `since` means the first item is action number since + 1.
    ...(JSON.parse(entry) as StampedAction),
    seq: since + i + 1,
  }));

  const present: Record<string, number> = {};
  // Redis renders a hash as a flat [field, value, …] array.
  for (let i = 0; i + 1 < seenRaw.length; i += 2) {
    present[seenRaw[i]] = now - Number(seenRaw[i + 1]);
  }

  return { seq: since + actions.length, actions, present };
}
