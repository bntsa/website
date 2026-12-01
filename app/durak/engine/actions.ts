import type { Card } from "./cards";
import type { RoomConfig } from "./types";

/**
 * Everything that can happen in a room. A room *is* its action log: the server
 * only appends, and every client replays the log through `apply` to arrive at
 * the same state. That is what makes this safe without a server-side rules
 * engine — and it costs nothing here, because in open Durak there is no hidden
 * information to protect in the first place.
 */
export type Action =
  | { t: "create"; pid: string; name: string; seed: string; config: RoomConfig }
  | { t: "join"; pid: string; name: string }
  | { t: "rename"; pid: string; name: string }
  | { t: "leave"; pid: string }
  | { t: "config"; pid: string; config: RoomConfig }
  | { t: "start"; pid: string }
  | { t: "attack"; pid: string; card: Card }
  | { t: "defend"; pid: string; card: Card; slot: number }
  | { t: "transfer"; pid: string; card: Card }
  | { t: "take"; pid: string }
  | { t: "pass"; pid: string }
  | { t: "timeout" }
  | { t: "lobby"; pid: string };

/** An action as the server stored it: ordered, and stamped with server time. */
export type StampedAction = Action & { seq: number; at: number };
