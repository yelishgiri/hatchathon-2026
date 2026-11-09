"use client";

import { useRef, useState } from "react";
import {
  DownloadIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
  LoaderIcon,
  RotateCcwIcon,
  UploadIcon,
  XIcon,
} from "lucide-react";
import { refreshEngagement } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const ROLES = {
  ledger: "General ledger",
  statements: "Bank statement",
  vendors: "Vendor list",
  employees: "Employee list",
  budget: "Adopted budget",
} as const;
type Role = keyof typeof ROLES;
type Picked = { file: File; role: Role };

// Clerks name files plainly, so the name is a good first guess. PDFs are statements; the
// first spreadsheet that isn't a vendor, employee or budget list is the ledger.
function guess(file: File, taken: Picked[]): Role {
  const n = file.name.toLowerCase();
  if (n.endsWith(".pdf")) return "statements";
  if (/vendor|supplier/.test(n)) return "vendors";
  if (/employee|payroll|staff/.test(n)) return "employees";
  if (/budget/.test(n)) return "budget";
  if (/bank|statement/.test(n)) return "statements";
  return taken.some((p) => p.role === "ledger") ? "statements" : "ledger";
}

export function EngagementUpload({ isDemo }: { isDemo: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<Picked[]>([]);
  const [dragging, setDragging] = useState(false);
  const [state, setState] = useState<"idle" | "running" | "resetting">("idle");
  const [error, setError] = useState("");

  const add = (list: FileList | null) => {
    if (!list) return;
    setFiles((cur) => {
      const next = [...cur];
      for (const file of Array.from(list)) next.push({ file, role: guess(file, next) });
      return next;
    });
    setError("");
  };

  const ledgers = files.filter((f) => f.role === "ledger").length;
  const single: Role[] = ["ledger", "vendors", "employees", "budget"];
  const duplicate = single.find((r) => files.filter((f) => f.role === r).length > 1);

  const finish = () => refreshEngagement();

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    for (const p of files) form.append(p.role, p.file);
    setState("running");
    setError("");
    try {
      const res = await fetch("/api/engagement", { method: "POST", body: form });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(
          typeof body?.detail === "string" ? body.detail : "The engine couldn't read the files.",
        );
      }
    } catch (err) {
      setError(
        err instanceof TypeError
          ? "The audit engine isn't running. Start it with npm run dev, then try again."
          : (err as Error).message,
      );
      setState("idle");
      return;
    }
    // Outside the try: the action redirects, and that must not be caught as an error.
    await finish();
  };

  const reset = async () => {
    setState("resetting");
    await fetch("/api/engagement", { method: "DELETE" }).catch(() => null);
    await finish();
  };

  return (
    <div className="grid grid-cols-1 gap-4 px-4 lg:px-6 @4xl/main:grid-cols-[1fr_340px]">
      <Card className="rounded-[10px] shadow-none">
        <CardHeader>
          <CardTitle className="font-title text-lg">Client Files</CardTitle>
          <CardDescription>
            A QuickBooks Desktop general ledger export or any CSV or Excel ledger, plus PDF bank
            statements. Vendor, employee and budget files turn on more tests.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form id="engagement" onSubmit={submit} className="flex flex-col gap-5">
            <div className="grid gap-4 @2xl/main:grid-cols-[1fr_180px_180px]">
              <Field label="Client">
                <Input name="client" required minLength={2} placeholder="Town of Pine Hill" />
              </Field>
              <Field label="State">
                <Input name="state" defaultValue="Mississippi" />
              </Field>
              <Field label="Fiscal year end">
                <Input name="fy_end" type="date" required defaultValue="2026-09-30" />
              </Field>
            </div>

            <button
              type="button"
              onClick={() => input.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                add(e.dataTransfer.files);
              }}
              className={cn(
                "flex flex-col items-center gap-2 rounded-[10px] border border-dashed px-6 py-10 text-center transition-colors",
                dragging ? "border-blue bg-blue/5" : "hover:bg-muted/40",
              )}
            >
              <UploadIcon className="text-muted-foreground size-6" />
              <span className="font-medium">Drop files here, or choose them</span>
              <span className="text-muted-foreground text-sm">
                CSV, Excel and PDF. Each file is sorted by its name; change any that are wrong.
              </span>
            </button>
            <input
              ref={input}
              type="file"
              multiple
              accept=".csv,.xlsx,.xls,.pdf"
              className="sr-only"
              onChange={(e) => {
                add(e.target.files);
                e.target.value = "";
              }}
            />

            {files.length > 0 && (
              <ul className="divide-y rounded-[10px] border">
                {files.map((p, i) => (
                  <li
                    key={`${p.file.name}-${i}`}
                    className="flex items-center gap-3 px-4 py-2.5 text-sm"
                  >
                    {p.file.name.toLowerCase().endsWith(".pdf") ? (
                      <FileTextIcon className="text-muted-foreground size-4 shrink-0" />
                    ) : (
                      <FileSpreadsheetIcon className="text-muted-foreground size-4 shrink-0" />
                    )}
                    <span className="min-w-0 flex-1 truncate">{p.file.name}</span>
                    <span className="text-muted-foreground tabular-nums">
                      {(p.file.size / 1024).toFixed(0)} KB
                    </span>
                    <label className="sr-only" htmlFor={`role-${i}`}>
                      What this file is
                    </label>
                    <select
                      id={`role-${i}`}
                      value={p.role}
                      onChange={(e) =>
                        setFiles((cur) =>
                          cur.map((f, j) => (j === i ? { ...f, role: e.target.value as Role } : f)),
                        )
                      }
                      className="bg-card h-8 rounded-md border px-2 text-sm"
                    >
                      {Object.entries(ROLES).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      aria-label={`Remove ${p.file.name}`}
                      onClick={() => setFiles((cur) => cur.filter((_, j) => j !== i))}
                    >
                      <XIcon />
                    </Button>
                  </li>
                ))}
              </ul>
            )}

            {error && (
              <p className="bg-risk-wash text-risk rounded-lg px-3 py-2.5 text-sm">{error}</p>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="submit"
                disabled={state !== "idle" || ledgers !== 1 || Boolean(duplicate)}
              >
                {state === "running" ? <LoaderIcon className="animate-spin" /> : <UploadIcon />}
                {state === "running" ? "Running the tests" : "Run the audit tests"}
              </Button>
              <span className="text-muted-foreground text-sm">
                {ledgers === 0
                  ? "Add the general ledger to continue."
                  : ledgers > 1
                    ? "Mark only one file as the general ledger."
                    : duplicate
                      ? `Mark only one file as the ${ROLES[duplicate].toLowerCase()}.`
                      : `${files.length} ${files.length === 1 ? "file" : "files"} ready.`}
              </span>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="h-fit rounded-[10px] shadow-none">
        <CardHeader>
          <CardTitle className="font-title text-lg">What Happens Next</CardTitle>
        </CardHeader>
        <CardContent className="text-muted-foreground flex flex-col gap-3 text-sm leading-relaxed">
          <p>
            The engine runs all eleven tests and reconciles each bank account whose statement ends
            in the same four digits as a cash account in the ledger.
          </p>
          <p>
            Every page then shows this client. Dispositions are kept separately for each client, so
            the demo&apos;s review is untouched.
          </p>
          <p>The files stay on this machine. The engine holds one client at a time.</p>
          <p>
            No client files yet? Try it with the demo town&apos;s ledger, bank statements and lists.
          </p>
          <Button
            variant="outline"
            className="bg-card w-fit"
            nativeButton={false}
            render={<a href="/api/sample-files" download />}
          >
            <DownloadIcon />
            Download sample files
          </Button>
          {!isDemo && (
            <Button
              type="button"
              variant="outline"
              className="bg-card mt-1 w-fit"
              onClick={reset}
              disabled={state !== "idle"}
            >
              {state === "resetting" ? <LoaderIcon className="animate-spin" /> : <RotateCcwIcon />}
              Back to the Magnolia Springs demo
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">{label}</span>
      {children}
    </label>
  );
}
