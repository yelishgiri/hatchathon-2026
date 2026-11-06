"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CornerDownLeftIcon, SparklesIcon } from "lucide-react";
import { Kbd } from "@/components/ui/kbd";

export function AskBar() {
  const ref = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === "/" && !["INPUT", "TEXTAREA"].includes(t.tagName)) {
        e.preventDefault();
        ref.current?.focus();
      }
    };
    const onClick = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest("[data-ask-trigger]")) ref.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onClick);
    };
  }, []);

  // The ledger has its own question box, so a second one would compete with it.
  if (pathname === "/ledger") return null;

  return (
    <div className="pointer-events-none sticky bottom-0 z-10 px-6 pt-4 pb-6 md:px-10">
      <form
        className="border-rule-strong bg-card focus-within:border-blue pointer-events-auto mx-auto flex h-12 max-w-[560px] items-center gap-3 rounded-full border px-5 shadow-[0_1px_2px_rgba(13,17,23,.05),0_10px_28px_-14px_rgba(13,17,23,.25)]"
        onSubmit={(e) => {
          e.preventDefault();
          const q = ref.current?.value.trim();
          if (q) router.push(`/ledger?q=${encodeURIComponent(q)}`);
        }}
      >
        <SparklesIcon className="text-blue size-4 shrink-0" strokeWidth={1.75} />
        <label className="sr-only" htmlFor="ask">
          Ask the ledger
        </label>
        <input
          id="ask"
          ref={ref}
          name="q"
          autoComplete="off"
          placeholder="Ask the ledger, like “payments to Riverbend”"
          className="placeholder:text-faint h-full flex-1 bg-transparent text-[15px] outline-none"
        />
        <Kbd className="hidden sm:inline-flex">/</Kbd>
        <button
          type="submit"
          aria-label="Ask"
          className="text-muted-foreground hover:text-foreground"
        >
          <CornerDownLeftIcon className="size-4" />
        </button>
      </form>
    </div>
  );
}
