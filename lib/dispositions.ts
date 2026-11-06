"use client";

import { useCallback, useSyncExternalStore } from "react";

// Kept in this browser until there is a server to save to, so a refresh doesn't lose
// work. The workpaper export sends them to the engine.
export const DISPOSITIONS = [
  { key: "1", status: "Cleared", hint: "Explained, no issue" },
  { key: "2", status: "Proposed adjustment", hint: "Book an entry" },
  { key: "3", status: "Report as finding", hint: "Goes in the report" },
  { key: "4", status: "Passed", hint: "Immaterial" },
] as const;

export type Status = "Open" | (typeof DISPOSITIONS)[number]["status"];
export type Disposition = { status: Status; note: string };
type Store = Record<string, Disposition>;

const KEY = "auditbridge:magnolia:dispositions:v1";
const listeners = new Set<() => void>();
let cache: Store | null = null;
const EMPTY: Store = {};

function read(): Store {
  if (cache) return cache;
  try {
    cache = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Store;
  } catch {
    cache = {};
  }
  return cache;
}

function write(next: Store) {
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private windows can block storage; the work still holds for this visit.
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = null;
      l();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

export function useDispositions() {
  const map = useSyncExternalStore(subscribe, read, () => EMPTY);

  const statusOf = useCallback((ref: string): Status => map[ref]?.status ?? "Open", [map]);
  const noteOf = useCallback((ref: string): string => map[ref]?.note ?? "", [map]);

  const set = useCallback((ref: string, status: Status) => {
    const cur = read();
    write({ ...cur, [ref]: { status, note: cur[ref]?.note ?? "" } });
  }, []);

  const setMany = useCallback((refs: string[], status: Status) => {
    const cur = { ...read() };
    for (const r of refs) cur[r] = { status, note: cur[r]?.note ?? "" };
    write(cur);
  }, []);

  const setNote = useCallback((ref: string, note: string) => {
    const cur = read();
    write({ ...cur, [ref]: { status: cur[ref]?.status ?? "Open", note } });
  }, []);

  const reset = useCallback(() => write({}), []);

  return { map, statusOf, noteOf, set, setMany, setNote, reset };
}
