import { useSyncExternalStore } from "react";
import { byId } from "./league.ts";

const key = "fantasy-hq-watchlist-v1";
function read(): string[] {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(ids)
      ? [...new Set(ids.filter((id) => byId.has(id)))]
      : [];
  } catch {
    return [];
  }
}
let current = read();
const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function useWatchlist() {
  return useSyncExternalStore(subscribe, () => current);
}
export function toggle(id: string) {
  current = current.includes(id)
    ? current.filter((x) => x !== id)
    : [...current, id];
  try {
    localStorage.setItem(key, JSON.stringify(current));
  } catch {
    /* Keep the session playable without storage. */
  }
  listeners.forEach((fn) => fn());
}
