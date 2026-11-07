"use client";

import { useCallback } from "react";
import { useStoredValue } from "./stored";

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

const EMPTY: Store = {};

export function useDispositions() {
  const [map, save] = useStoredValue<Store>("dispositions:v1", EMPTY);

  const statusOf = useCallback((ref: string): Status => map[ref]?.status ?? "Open", [map]);
  const noteOf = useCallback((ref: string): string => map[ref]?.note ?? "", [map]);

  const set = useCallback(
    (ref: string, status: Status) =>
      save({ ...map, [ref]: { status, note: map[ref]?.note ?? "" } }),
    [map, save],
  );
  const setMany = useCallback(
    (refs: string[], status: Status) =>
      save({
        ...map,
        ...Object.fromEntries(refs.map((r) => [r, { status, note: map[r]?.note ?? "" }])),
      }),
    [map, save],
  );
  const setNote = useCallback(
    (ref: string, note: string) =>
      save({ ...map, [ref]: { status: map[ref]?.status ?? "Open", note } }),
    [map, save],
  );
  const reset = useCallback(() => save(EMPTY), [save]);

  return { map, statusOf, noteOf, set, setMany, setNote, reset };
}
