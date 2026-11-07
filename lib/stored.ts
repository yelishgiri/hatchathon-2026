"use client";

import { createContext, useCallback, useContext, useSyncExternalStore } from "react";

// The engagement the pages show, so saved work is kept per town rather than shared.
export const EngagementId = createContext("magnolia");

const caches = new Map<string, unknown>();
const listeners = new Map<string, Set<() => void>>();

function read<T>(key: string, fallback: T): T {
  if (!caches.has(key)) {
    try {
      const raw = localStorage.getItem(key);
      caches.set(key, raw ? JSON.parse(raw) : fallback);
    } catch {
      caches.set(key, fallback);
    }
  }
  return caches.get(key) as T;
}

function write(key: string, value: unknown) {
  caches.set(key, value);
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private windows can block storage; the work still holds for this visit.
  }
  listeners.get(key)?.forEach((l) => l());
}

// A value kept in this browser under `auditbridge:<engagement>:<name>`. Renders the
// fallback on the server and updates every component that reads the same key.
export function useStoredValue<T>(name: string, fallback: T): [T, (value: T) => void] {
  const key = `auditbridge:${useContext(EngagementId)}:${name}`;
  const subscribe = useCallback(
    (l: () => void) => {
      const set = listeners.get(key) ?? new Set();
      set.add(l);
      listeners.set(key, set);
      const onStorage = (e: StorageEvent) => {
        if (e.key === key) {
          caches.delete(key);
          l();
        }
      };
      window.addEventListener("storage", onStorage);
      return () => {
        set.delete(l);
        window.removeEventListener("storage", onStorage);
      };
    },
    [key],
  );
  const value = useSyncExternalStore(
    subscribe,
    () => read(key, fallback),
    () => fallback,
  );
  const set = useCallback((v: T) => write(key, v), [key]);
  return [value, set];
}
