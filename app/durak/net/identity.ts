"use client";

import { useSyncExternalStore } from "react";

/**
 * Who you are at the table, kept in localStorage.
 *
 * There are no accounts here. A player is a random id minted once per browser
 * and remembered, which is what lets you close the tab, come back to the same
 * room link and pick up your own hand instead of joining as a stranger.
 *
 * Reads go through `useSyncExternalStore` rather than an effect, matching the
 * pattern the contest simulator uses — the react-hooks rules this repo lints
 * with forbid the setState-in-effect version.
 */

const ID_KEY = "durak:pid";
const NAME_KEY = "durak:name";

const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Another tab renaming you should show up here too.
  const onStorage = (e: StorageEvent) => {
    if (e.key === NAME_KEY || e.key === ID_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* private browsing — the id just won't survive a reload */
  }
}

function mintId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(9));
  return Array.from(bytes, (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 18);
}

/**
 * A fallback id for the render that happens before we can touch storage. Kept
 * module-level so the snapshot stays referentially stable between renders,
 * which is what `useSyncExternalStore` demands.
 */
let cachedId: string | null = null;

export function playerId(): string {
  if (cachedId) return cachedId;
  if (typeof window === "undefined") return "";
  let id = read(ID_KEY);
  if (!id || !/^[a-z0-9]{6,32}$/.test(id)) {
    id = mintId();
    write(ID_KEY, id);
  }
  cachedId = id;
  return id;
}

export function setPlayerName(name: string) {
  write(NAME_KEY, name.trim().slice(0, 18));
  emit();
}

export function getPlayerName(): string {
  return read(NAME_KEY) ?? "";
}

/** The stored display name, or "" before hydration. */
export function usePlayerName(): string {
  return useSyncExternalStore(
    subscribe,
    () => read(NAME_KEY) ?? "",
    () => "",
  );
}

/** The stable player id, or "" during SSR. */
export function usePlayerId(): string {
  return useSyncExternalStore(
    subscribe,
    playerId,
    () => "",
  );
}

/** Pleasant defaults so nobody is forced to invent a name to start playing. */
const SUGGESTIONS = [
  "Fox", "Sable", "Rook", "Vera", "Mishka", "Kestrel", "Yuri", "Pike",
  "Marta", "Osip", "Lark", "Nadia", "Grisha", "Wren", "Zoya", "Bear",
];

export function suggestName(): string {
  return SUGGESTIONS[Math.floor(Math.random() * SUGGESTIONS.length)];
}
