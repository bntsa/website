import { useSyncExternalStore } from "react";

const emptySubscribe = () => () => {};

// false during SSR and the hydration render, true afterwards — the sanctioned
// way to gate client-only reads without a setState-in-effect.
export function useHydrated(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}
