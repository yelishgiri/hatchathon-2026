"use client";

import { useEffect, useState } from "react";
import { Kbd } from "@/components/ui/kbd";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

const GROUPS: { title: string; items: [string[], string][] }[] = [
  {
    title: "Anywhere",
    items: [
      [["/"], "Ask the ledger"],
      [["?"], "Show these shortcuts"],
    ],
  },
  {
    title: "Exceptions",
    items: [
      [["J"], "Next exception"],
      [["K"], "Previous exception"],
      [["Enter"], "Open details"],
      [["X"], "Select for bulk action"],
      [["F"], "Search exceptions"],
      [["Esc"], "Close details"],
    ],
  },
  {
    title: "In the detail panel",
    items: [
      [["1"], "Cleared"],
      [["2"], "Proposed adjustment"],
      [["3"], "Report as finding"],
      [["4"], "Passed"],
    ],
  },
];

export function ShortcutsSheet() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const show = () => setOpen(true);
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === "?" && !["INPUT", "TEXTAREA"].includes(t.tagName)) setOpen((o) => !o);
    };
    window.addEventListener("auditbridge:shortcuts", show);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("auditbridge:shortcuts", show);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent side="right" className="w-[380px]">
        <SheetHeader>
          <SheetTitle className="font-title text-lg">Keyboard Shortcuts</SheetTitle>
          <SheetDescription>Review a whole engagement without touching the mouse.</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-6 px-4 pb-6">
          {GROUPS.map((g) => (
            <section key={g.title}>
              <h3 className="text-sm font-semibold">{g.title}</h3>
              <ul className="mt-2 divide-y rounded-lg border">
                {g.items.map(([keys, label]) => (
                  <li key={label} className="flex items-center justify-between px-3 py-2 text-sm">
                    <span>{label}</span>
                    <span className="flex gap-1">
                      {keys.map((k) => (
                        <Kbd key={k}>{k}</Kbd>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}
