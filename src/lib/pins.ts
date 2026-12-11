// Pinned projects live only in this browser (localStorage), one list per account.
import { useCallback, useSyncExternalStore } from "react";

const EVENT = "stratus:pins";
const key = (team: string) => `pinned:${team}`;
const EMPTY: string[] = [];
const cache = new Map<string, { raw: string | null; list: string[] }>();

function read(team: string): string[] {
  const raw = localStorage.getItem(key(team));
  const hit = cache.get(team);
  if (hit && hit.raw === raw) return hit.list; // stable reference for useSyncExternalStore
  let list = EMPTY;
  try {
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) list = parsed.filter((n): n is string => typeof n === "string");
  } catch {
    /* ignore a corrupt value */
  }
  cache.set(team, { raw, list });
  return list;
}

function write(team: string, list: string[]) {
  if (list.length) localStorage.setItem(key(team), JSON.stringify(list));
  else localStorage.removeItem(key(team));
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb); // other tabs
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export function usePinned(team: string | undefined) {
  const pinned = useSyncExternalStore(subscribe, () => (team ? read(team) : EMPTY), () => EMPTY);
  const isPinned = useCallback((name: string) => pinned.includes(name), [pinned]);
  const toggle = useCallback(
    (name: string) => {
      if (!team) return;
      const list = read(team);
      write(team, list.includes(name) ? list.filter((n) => n !== name) : [...list, name]);
    },
    [team],
  );
  /** Replaces the order (drag and drop). */
  const setOrder = useCallback((list: string[]) => { if (team) write(team, list); }, [team]);
  /** Drops names whose project no longer exists. */
  const prune = useCallback(
    (existing: string[]) => {
      if (!team) return;
      const list = read(team);
      const kept = list.filter((n) => existing.includes(n));
      if (kept.length !== list.length) write(team, kept);
    },
    [team],
  );
  return { pinned, isPinned, toggle, prune, setOrder };
}
