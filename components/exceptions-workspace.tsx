"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  type ColumnDef,
  type RowSelectionState,
  type SortingState,
  type VisibilityState,
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import {
  ArrowDownIcon,
  ArrowUpDownIcon,
  ArrowUpIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  CircleMinusIcon,
  Columns3Icon,
  EllipsisVerticalIcon,
  FileTextIcon,
  FlagIcon,
  PencilLineIcon,
  LoaderIcon,
  SearchIcon,
  ShieldAlertIcon,
  SparklesIcon,
  XIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ExceptionsChart } from "@/components/exceptions-chart";
import { Money } from "@/components/marks";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Kbd } from "@/components/ui/kbd";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DISPOSITIONS, useDispositions, type Status } from "@/lib/dispositions";
import { triageOrder, type Evidence, type Finding, type Flagged } from "@/lib/format";

/* ------------------------------------------------------------------ dispositions */
export function StatusIcon({ s }: { s: Status }) {
  if (s === "Cleared") return <CircleCheckIcon className="fill-positive text-white" />;
  if (s === "Proposed adjustment") return <PencilLineIcon className="text-blue" />;
  if (s === "Report as finding") return <FlagIcon className="text-risk" />;
  if (s === "Passed") return <CircleMinusIcon className="text-muted-foreground" />;
  return <CircleDashedIcon className="text-muted-foreground" />;
}

const SEV_RANK = { High: 0, Medium: 1, Low: 2 } as const;

// Signal bars, like a priority icon: three for High, two for Medium, one for Low. Only the
// bars carry color, so a column of severities stays calm to read.
function Severity({ level }: { level: Finding["severity"] }) {
  const lit = 3 - SEV_RANK[level];
  const color = level === "High" ? "bg-risk" : level === "Medium" ? "bg-warn" : "bg-faint";
  return (
    <span className="inline-flex items-center gap-2">
      <span className="flex h-3 items-end gap-[2px]" aria-hidden>
        {[0.45, 0.72, 1].map((h, i) => (
          <span
            key={h}
            className={cn("w-[3px] rounded-[1px]", i < lit ? color : "bg-[rgb(15_23_42/0.12)]")}
            style={{ height: `${h * 100}%` }}
          />
        ))}
      </span>
      {level}
    </span>
  );
}

type View = "all" | "high" | "fraud" | "open" | "done";

function fmtDate(d: string) {
  if (!d) return "";
  return new Date(d + "T00:00:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

// The page header is a server component, so its "Review exceptions" button reaches the table
// through a window event rather than shared state.
export const START_REVIEW_EVENT = "auditbridge:start-review";

/* ------------------------------------------------------------------ component */
export function ExceptionsWorkspace({
  findings,
  monthly,
  flagged,
  showChart = true,
  pageSize = 10,
}: {
  findings: Finding[];
  monthly: { month: string; amount: number }[];
  flagged?: Flagged;
  showChart?: boolean;
  pageSize?: number;
}) {
  const ordered = useMemo(() => triageOrder(findings), [findings]);
  const [view, setView] = useState<View>("all");
  const [area, setArea] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const { statusOf, noteOf, set: setDisposition, setMany, setNote } = useDispositions();
  const [cursor, setCursor] = useState(0);
  const [openRef, setOpenRef] = useState<string | null>(null);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [selection, setSelection] = useState<RowSelectionState>({});
  const [visibility, setVisibility] = useState<VisibilityState>({});
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize });
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get("ref");
    if (ref && ordered.some((f) => f.ref === ref)) {
      // ?ref= is read after mount so the page can stay statically prerendered.
      setOpenRef(ref);
    }
  }, [ordered]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ordered.filter((f) => {
      const s = statusOf(f.ref);
      if (view === "high" && f.severity !== "High") return false;
      if (view === "fraud" && !f.fraud) return false;
      if (view === "open" && s !== "Open") return false;
      if (view === "done" && s === "Open") return false;
      if (area && f.area !== area) return false;
      if (!q) return true;
      return [f.ref, f.headline, f.subject, f.test, f.area].some((x) =>
        x.toLowerCase().includes(q),
      );
    });
  }, [ordered, view, area, query, statusOf]);

  const columns = useMemo<ColumnDef<Finding>[]>(
    () => [
      {
        id: "select",
        header: ({ table }) => (
          <Checkbox
            aria-label="Select all"
            checked={table.getIsAllPageRowsSelected()}
            indeterminate={table.getIsSomePageRowsSelected()}
            onCheckedChange={(v) => table.toggleAllPageRowsSelected(!!v)}
          />
        ),
        cell: ({ row }) => (
          <span onClick={(e) => e.stopPropagation()} className="flex">
            <Checkbox
              aria-label={`Select ${row.original.ref}`}
              checked={row.getIsSelected()}
              onCheckedChange={(v) => row.toggleSelected(!!v)}
            />
          </span>
        ),
        enableSorting: false,
        enableHiding: false,
        size: 40,
      },
      {
        id: "exception",
        accessorFn: (f) => f.headline,
        header: "Exception",
        enableHiding: false,
        cell: ({ row: { original: f } }) => (
          <span className="flex min-w-0 items-center gap-2" title={f.subject}>
            <span className="text-muted-foreground w-14 shrink-0 tabular-nums">{f.ref}</span>
            <span className="truncate font-medium">{f.headline}</span>
            {f.fraud && (
              <span className="text-muted-foreground ml-auto inline-flex shrink-0 items-center gap-1 pl-2 text-[13px]">
                <ShieldAlertIcon className="size-3.5" />
                Potential fraud
              </span>
            )}
          </span>
        ),
      },
      {
        accessorKey: "area",
        header: "Area",
        size: 150,
        cell: ({ getValue }) => <span className="text-muted-foreground">{getValue<string>()}</span>,
      },
      {
        accessorKey: "severity",
        header: "Severity",
        size: 100,
        sortingFn: (a, b) => SEV_RANK[a.original.severity] - SEV_RANK[b.original.severity],
        cell: ({ row: { original: f } }) => <Severity level={f.severity} />,
      },
      {
        accessorKey: "date",
        header: "Date",
        size: 116,
        cell: ({ getValue }) => {
          const d = fmtDate(getValue<string>());
          return (
            <span className="text-muted-foreground whitespace-nowrap tabular-nums">
              {d || "Full year"}
            </span>
          );
        },
      },
      {
        accessorKey: "amount",
        header: () => <span className="block text-right">Amount</span>,
        size: 120,
        cell: ({ getValue }) => {
          const v = getValue<number>();
          return (
            <span className="block text-right tabular-nums">
              {v > 0 ? (
                <Money value={v} centsClassName="text-inherit" />
              ) : (
                <span className="text-muted-foreground">None</span>
              )}
            </span>
          );
        },
      },
      {
        id: "status",
        accessorFn: (f) => statusOf(f.ref),
        header: "Status",
        size: 196,
        cell: ({ getValue }) => {
          const s = getValue<Status>();
          return (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap [&_svg]:size-4 [&_svg]:translate-y-px">
              <StatusIcon s={s} />
              {s}
            </span>
          );
        },
      },
      {
        id: "actions",
        enableSorting: false,
        enableHiding: false,
        size: 44,
        cell: ({ row: { original: f } }) => (
          <span onClick={(e) => e.stopPropagation()} className="flex justify-end">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-muted-foreground size-8 opacity-0 group-hover/row:opacity-100 group-data-[active]/row:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100"
                  />
                }
              >
                <EllipsisVerticalIcon />
                <span className="sr-only">Actions for {f.ref}</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem onClick={() => setOpenRef(f.ref)}>Open details</DropdownMenuItem>
                <DropdownMenuSeparator />
                {DISPOSITIONS.map((d) => (
                  <DropdownMenuItem key={d.status} onClick={() => setDisposition(f.ref, d.status)}>
                    {d.status}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setDisposition(f.ref, "Open")}>
                  Reopen
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </span>
        ),
      },
    ],
    [statusOf, setDisposition],
  );

  // TanStack Table isn't React Compiler compatible yet; skipping this component is fine.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: filtered,
    columns,
    state: { sorting, rowSelection: selection, columnVisibility: visibility, pagination },
    onSortingChange: setSorting,
    onRowSelectionChange: setSelection,
    onColumnVisibilityChange: setVisibility,
    onPaginationChange: setPagination,
    getRowId: (f) => f.ref,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    autoResetPageIndex: false,
  });

  // J/K move through every filtered row, turning pages as needed, not just the visible page.
  const all = table.getPrePaginationRowModel().rows.map((r) => r.original);
  const pageStart = pagination.pageIndex * pagination.pageSize;
  const done = findings.filter((f) => statusOf(f.ref) !== "Open").length;
  const open = openRef ? (findings.find((f) => f.ref === openRef) ?? null) : null;
  const selectedRefs = Object.keys(selection).filter((k) => selection[k]);

  const moveTo = useCallback(
    (i: number, openIt = false) => {
      const clamped = Math.max(0, Math.min(i, all.length - 1));
      setCursor(clamped);
      setPagination((p) => ({ ...p, pageIndex: Math.floor(clamped / p.pageSize) }));
      if (openIt) setOpenRef(all[clamped]?.ref ?? null);
    },
    [all],
  );

  const dispositionAndAdvance = useCallback(
    (ref: string, s: Status) => {
      setDisposition(ref, s);
      // Straight to the next open exception, so the auditor never goes back to the list.
      const idx = all.findIndex((r) => r.ref === ref);
      const nextIdx = all.findIndex((r, j) => j > idx && statusOf(r.ref) === "Open");
      if (nextIdx >= 0) moveTo(nextIdx, true);
      else setOpenRef(null);
    },
    [all, moveTo, setDisposition, statusOf],
  );

  const startReview = useCallback(() => {
    setView("all");
    setArea(null);
    const i = ordered.findIndex((r) => statusOf(r.ref) === "Open");
    if (i >= 0) setOpenRef(ordered[i].ref);
  }, [ordered, statusOf]);

  useEffect(() => {
    window.addEventListener(START_REVIEW_EVENT, startReview);
    return () => window.removeEventListener(START_REVIEW_EVENT, startReview);
  }, [startReview]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (
        ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName) ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey
      ) {
        if (e.key === "Escape") (t as HTMLInputElement).blur();
        return;
      }
      if (t.closest("[role=menu],[role=listbox]")) return;
      if (e.key === "j" || e.key === "ArrowDown") {
        e.preventDefault();
        moveTo(cursor + 1, !!open);
      } else if (e.key === "k" || e.key === "ArrowUp") {
        e.preventDefault();
        moveTo(cursor - 1, !!open);
      } else if (e.key === "Enter" && all[cursor]) {
        setOpenRef(all[cursor].ref);
      } else if (e.key === "x" && all[cursor]) {
        const ref = all[cursor].ref;
        setSelection((s) => ({ ...s, [ref]: !s[ref] }));
      } else if (e.key === "Escape") {
        setOpenRef(null);
      } else if (e.key === "f") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (open) {
        const d = DISPOSITIONS.find((x) => x.key === e.key);
        if (d) dispositionAndAdvance(open.ref, d.status);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cursor, all, open, moveTo, dispositionAndAdvance]);

  const counts: Record<View, number> = {
    all: findings.length,
    high: findings.filter((f) => f.severity === "High").length,
    fraud: findings.filter((f) => f.fraud).length,
    open: findings.length - done,
    done,
  };
  const views: { id: View; label: string }[] = [
    { id: "all", label: "All" },
    { id: "high", label: "High severity" },
    { id: "fraud", label: "Potential fraud indicators" },
    { id: "open", label: "Open" },
    { id: "done", label: "Dispositioned" },
  ];
  const resetPage = () => setPagination((p) => ({ ...p, pageIndex: 0 }));

  return (
    <>
      {showChart && flagged && (
        <div className="px-4 lg:px-6">
          <ExceptionsChart
            flagged={flagged}
            monthly={monthly}
            area={area}
            onArea={(a) => {
              setArea(a);
              resetPage();
            }}
          />
        </div>
      )}

      <Tabs
        value={view}
        onValueChange={(v) => {
          setView(v as View);
          resetPage();
        }}
        className="w-full flex-col justify-start gap-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 lg:px-6">
          <TabsList className="bg-[rgb(15_23_42/0.05)]">
            {views.map((v) => (
              <TabsTrigger key={v.id} value={v.id}>
                {v.label}
                <span className="text-muted-foreground font-normal tabular-nums">
                  {counts[v.id]}
                </span>
              </TabsTrigger>
            ))}
          </TabsList>
          <div className="flex items-center gap-2">
            {area && (
              <Button variant="outline" size="sm" onClick={() => setArea(null)}>
                {area}
                <XIcon data-icon="inline-end" />
              </Button>
            )}
            <label className="border-input bg-background focus-within:border-ring flex h-8 w-48 items-center gap-2 rounded-lg border px-2.5 text-sm lg:w-60">
              <SearchIcon className="text-muted-foreground size-4" />
              <span className="sr-only">Search exceptions</span>
              <input
                ref={searchRef}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  resetPage();
                }}
                placeholder="Search exceptions"
                className="placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent outline-none"
              />
              <Kbd>F</Kbd>
            </label>
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="outline" size="sm" />}>
                <Columns3Icon data-icon="inline-start" />
                <span className="hidden lg:inline">Columns</span>
                <ChevronDownIcon data-icon="inline-end" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-40">
                {table
                  .getAllColumns()
                  .filter((c) => c.getCanHide())
                  .map((c) => (
                    <DropdownMenuCheckboxItem
                      key={c.id}
                      className="capitalize"
                      checked={c.getIsVisible()}
                      onCheckedChange={(v) => c.toggleVisibility(!!v)}
                    >
                      {c.id}
                    </DropdownMenuCheckboxItem>
                  ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <div className="relative flex flex-col gap-4 px-4 lg:px-6">
          {selectedRefs.length > 0 && (
            <div className="bg-muted/50 flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-sm">
              <span className="font-medium">{selectedRefs.length} selected</span>
              <span className="bg-border mx-1 h-4 w-px" />
              {DISPOSITIONS.map((d) => (
                <Button
                  key={d.status}
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setMany(selectedRefs, d.status);
                    setSelection({});
                  }}
                >
                  {d.status}
                </Button>
              ))}
              <Button
                variant="ghost"
                size="sm"
                className="text-muted-foreground ml-auto"
                onClick={() => setSelection({})}
              >
                Clear selection
              </Button>
            </div>
          )}

          <div className="bg-card overflow-hidden rounded-[10px] border">
            <Table className="min-w-[960px] table-fixed">
              <colgroup>
                {table.getVisibleLeafColumns().map((c) => (
                  <col
                    key={c.id}
                    style={{ width: c.id === "exception" ? undefined : c.getSize() }}
                  />
                ))}
              </colgroup>
              <TableHeader className="bg-muted sticky top-0 z-10">
                {table.getHeaderGroups().map((hg) => (
                  <TableRow key={hg.id} className="hover:bg-transparent">
                    {hg.headers.map((h) => {
                      const dir = h.column.getIsSorted();
                      return (
                        <TableHead
                          key={h.id}
                          className={cn("first:pl-3", h.column.id === "status" && "pl-6")}
                        >
                          {h.column.getCanSort() ? (
                            <button
                              onClick={h.column.getToggleSortingHandler()}
                              className={cn(
                                "hover:text-foreground inline-flex items-center gap-1",
                                h.column.id === "amount" && "w-full justify-end",
                              )}
                            >
                              {flexRender(h.column.columnDef.header, h.getContext())}
                              {dir === "asc" ? (
                                <ArrowUpIcon className="size-3.5" />
                              ) : dir === "desc" ? (
                                <ArrowDownIcon className="size-3.5" />
                              ) : (
                                <ArrowUpDownIcon className="size-3.5 opacity-30" />
                              )}
                            </button>
                          ) : (
                            flexRender(h.column.columnDef.header, h.getContext())
                          )}
                        </TableHead>
                      );
                    })}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody>
                {table.getRowModel().rows.length ? (
                  table.getRowModel().rows.map((row, i) => {
                    const idx = pageStart + i;
                    return (
                      <TableRow
                        key={row.id}
                        data-state={row.getIsSelected() ? "selected" : undefined}
                        data-active={idx === cursor || openRef === row.original.ref || undefined}
                        onClick={() => {
                          setCursor(idx);
                          setOpenRef(row.original.ref);
                        }}
                        onMouseEnter={() => setCursor(idx)}
                        className={cn(
                          "group/row h-12 cursor-pointer",
                          idx === cursor && "bg-muted/50",
                          openRef === row.original.ref && "bg-blue/10 hover:bg-blue/10",
                        )}
                      >
                        {row.getVisibleCells().map((cell) => (
                          <TableCell
                            key={cell.id}
                            className={cn(
                              "overflow-hidden first:pl-3",
                              cell.column.id === "status" && "pl-6",
                            )}
                          >
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </TableCell>
                        ))}
                      </TableRow>
                    );
                  })
                ) : (
                  <TableRow>
                    <TableCell
                      colSpan={columns.length}
                      className="text-muted-foreground h-24 text-center"
                    >
                      No exceptions match. Clear the search or pick another view.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          <div className="flex items-center justify-between px-1">
            <div className="text-muted-foreground hidden flex-1 items-center gap-3 text-sm lg:flex">
              <span className="tabular-nums">
                {done} of {findings.length} dispositioned
              </span>
              <span className="bg-muted h-1.5 w-24 overflow-hidden rounded-full">
                <span
                  className="bg-positive block h-full transition-[width]"
                  style={{ width: `${(done / findings.length) * 100}%` }}
                />
              </span>
            </div>
            {table.getPageCount() > 1 && (
              <div className="flex w-full items-center gap-8 lg:w-fit">
                <div className="hidden items-center gap-2 lg:flex">
                  <span className="text-sm font-medium">Rows per page</span>
                  <Select
                    value={`${pagination.pageSize}`}
                    onValueChange={(v) => v && setPagination({ pageIndex: 0, pageSize: Number(v) })}
                    items={[10, 20, 50].map((n) => ({ label: `${n}`, value: `${n}` }))}
                  >
                    <SelectTrigger size="sm" className="w-20" aria-label="Rows per page">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent side="top">
                      <SelectGroup>
                        {[10, 20, 50].map((n) => (
                          <SelectItem key={n} value={`${n}`}>
                            {n}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex w-fit items-center justify-center text-sm font-medium tabular-nums">
                  Page {pagination.pageIndex + 1} of {Math.max(1, table.getPageCount())}
                </div>
                <div className="ml-auto flex items-center gap-2 lg:ml-0">
                  <Button
                    variant="outline"
                    size="icon"
                    className="hidden size-8 lg:flex"
                    onClick={() => table.setPageIndex(0)}
                    disabled={!table.getCanPreviousPage()}
                  >
                    <span className="sr-only">First page</span>
                    <ChevronsLeftIcon />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    className="size-8"
                    onClick={() => table.previousPage()}
                    disabled={!table.getCanPreviousPage()}
                  >
                    <span className="sr-only">Previous page</span>
                    <ChevronLeftIcon />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    className="size-8"
                    onClick={() => table.nextPage()}
                    disabled={!table.getCanNextPage()}
                  >
                    <span className="sr-only">Next page</span>
                    <ChevronRightIcon />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    className="hidden size-8 lg:flex"
                    onClick={() => table.setPageIndex(table.getPageCount() - 1)}
                    disabled={!table.getCanNextPage()}
                  >
                    <span className="sr-only">Last page</span>
                    <ChevronsRightIcon />
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </Tabs>

      {open && (
        <DetailPanel
          key={open.ref}
          finding={open}
          status={statusOf(open.ref)}
          note={noteOf(open.ref)}
          onNote={(n) => setNote(open.ref, n)}
          onClose={() => setOpenRef(null)}
          onDisposition={(s) => dispositionAndAdvance(open.ref, s)}
        />
      )}
    </>
  );
}

/* ------------------------------------------------------------------ detail panel */
function DetailPanel({
  finding: f,
  status,
  note,
  onNote,
  onClose,
  onDisposition,
}: {
  finding: Finding;
  status: Status;
  note: string;
  onNote: (n: string) => void;
  onClose: () => void;
  onDisposition: (s: Status) => void;
}) {
  const gl = f.evidence.filter((e) => e.kind === "GL").map(parseGL);
  const [clerk, setClerk] = useState<{ state: "idle" | "loading" | "done" | "off"; text: string }>({
    state: "idle",
    text: "",
  });
  const explain = async () => {
    setClerk({ state: "loading", text: "" });
    try {
      const res = await fetch("/api/explain", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ref: f.ref, audience: "clerk" }),
      });
      const body = await res.json();
      if (res.ok && body.ai) setClerk({ state: "done", text: body.text });
      else setClerk({ state: "off", text: typeof body.detail === "string" ? body.detail : "" });
    } catch {
      setClerk({ state: "off", text: "The audit engine isn't running." });
    }
  };
  const other = f.evidence.filter((e) => e.kind !== "GL");

  return (
    <aside
      aria-label={`Exception ${f.ref}`}
      className="bg-background fixed inset-y-0 right-0 z-30 flex w-full max-w-[600px] flex-col border-l shadow-[-24px_0_48px_-24px_rgba(0,0,0,.18)]"
    >
      <header className="flex items-start gap-3 border-b px-6 py-5">
        <div className="min-w-0 flex-1">
          <p className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <span className="tabular-nums">{f.ref}</span>
            <span className="text-foreground">
              <Severity level={f.severity} />
            </span>
            {f.fraud && (
              <span className="inline-flex items-center gap-1">
                <ShieldAlertIcon className="size-3.5" />
                Potential fraud indicator
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 [&_svg]:size-3.5">
              <StatusIcon s={status} />
              {status}
            </span>
          </p>
          <h2 className="font-title mt-3 text-xl leading-snug text-pretty">{f.headline}</h2>
          <p className="text-muted-foreground mt-1 text-sm text-pretty">{f.subject}</p>
        </div>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
          <XIcon />
        </Button>
      </header>

      <div className="flex-1 overflow-y-auto px-6 py-5">
        <dl className="grid grid-cols-3 gap-4 rounded-lg border p-4 text-sm">
          <Meta
            k="Amount"
            v={
              f.amount > 0 ? (
                <Money value={f.amount} className="font-semibold" centsClassName="text-inherit" />
              ) : (
                "None"
              )
            }
          />
          <Meta k="Assertion" v={f.assertion} />
          <Meta k="Test" v={f.test} />
        </dl>

        <p className="mt-5 text-sm leading-relaxed">{f.explanation}</p>

        <section className="mt-4">
          {clerk.state === "done" ? (
            <div className="bg-blue/5 border-blue/20 rounded-lg border p-4">
              <h3 className="text-blue flex items-center gap-1.5 text-sm font-semibold">
                <SparklesIcon className="size-4" />
                For the Town Clerk
              </h3>
              <p className="mt-2 text-sm leading-relaxed">{clerk.text}</p>
              <p className="text-muted-foreground mt-3 text-xs">
                Reworded by Claude from the facts above. No numbers were added or changed.
              </p>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                className="bg-card"
                onClick={explain}
                disabled={clerk.state === "loading"}
              >
                {clerk.state === "loading" ? (
                  <LoaderIcon className="animate-spin" data-icon="inline-start" />
                ) : (
                  <SparklesIcon className="text-blue" data-icon="inline-start" />
                )}
                Explain for the town clerk
              </Button>
              {clerk.state === "off" && (
                <span className="text-muted-foreground text-sm">
                  {clerk.text || "Plain-English rewrites are unavailable right now."}
                </span>
              )}
            </div>
          )}
        </section>

        {other.length > 0 && (
          <section className="mt-6">
            <h3 className="text-sm font-semibold">Source records</h3>
            <ul className="mt-2 divide-y rounded-lg border">
              {other.map((e, i) => (
                <li key={i} className="flex gap-3 px-3 py-2.5 text-sm">
                  <FileTextIcon className="text-muted-foreground mt-0.5 size-4 shrink-0" />
                  <span className="min-w-0">
                    <span className="text-muted-foreground block">{e.ref}</span>
                    <span className="block">{e.detail}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {gl.length > 0 && (
          <section className="mt-6">
            <h3 className="text-sm font-semibold">Ledger lines</h3>
            <div className="mt-2 overflow-hidden rounded-lg border">
              <Table className="text-[13px]">
                <TableHeader className="bg-muted">
                  <TableRow className="hover:bg-transparent">
                    {["Row", "Date", "Entry", "Account"].map((h) => (
                      <TableHead key={h} className="h-8">
                        {h}
                      </TableHead>
                    ))}
                    <TableHead className="h-8 text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {gl.map((r, i) => (
                    <TableRow key={i} className="tabular-nums" title={r.memo}>
                      <TableCell className="text-blue">{r.row}</TableCell>
                      <TableCell className="text-muted-foreground">{r.date}</TableCell>
                      <TableCell className="max-w-[170px] truncate">{r.entry}</TableCell>
                      <TableCell className="text-muted-foreground">{r.account}</TableCell>
                      <TableCell className="text-right">
                        {r.debit || r.credit}
                        <span className="text-muted-foreground ml-1.5">
                          {r.debit ? "Dr" : "Cr"}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <p className="text-muted-foreground mt-2 text-xs">
              Row numbers point to general_ledger.csv as received.
            </p>
          </section>
        )}
      </div>

      <footer className="border-t px-6 py-4">
        <label className="block">
          <span className="text-sm font-semibold">Workpaper note</span>
          <textarea
            value={note}
            onChange={(e) => onNote(e.target.value)}
            rows={2}
            placeholder="What you did and concluded. Saves as you type."
            className="bg-background placeholder:text-muted-foreground focus:border-ring mt-2 w-full resize-none rounded-lg border px-3 py-2 text-sm outline-none"
          />
        </label>
        <p className="mt-3 text-sm font-semibold">Disposition</p>
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          {DISPOSITIONS.map((d) => (
            <button
              key={d.key}
              onClick={() => onDisposition(d.status)}
              aria-pressed={status === d.status}
              className={cn(
                "hover:bg-muted/50 flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left",
                status === d.status && "border-foreground bg-muted",
              )}
            >
              <Kbd>{d.key}</Kbd>
              <span className="min-w-0">
                <span className="block text-sm font-medium">{d.status}</span>
                <span className="text-muted-foreground block text-xs">{d.hint}</span>
              </span>
            </button>
          ))}
        </div>
      </footer>
    </aside>
  );
}

function Meta({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className="mt-1 text-pretty">{v}</dd>
    </div>
  );
}

// The engine writes ledger evidence as
// "02/10/2026 Check #10275 Longleaf Fuel | 10-1010 Dr 0.00 Cr 1,386.42 | Inv #4471".
function parseGL(e: Evidence) {
  const row = e.ref.match(/row (\d+)/)?.[1] ?? "";
  const [head = "", acct = "", memo = ""] = e.detail.split(" | ");
  const date = head.slice(0, 5);
  const entry = head.slice(11);
  const m = acct.match(/^(\S+) Dr ([\d,.]+) Cr ([\d,.]+)/);
  const nz = (s?: string) => (s && s !== "0.00" ? s : "");
  return { row, date, entry, memo, account: m?.[1] ?? acct, debit: nz(m?.[2]), credit: nz(m?.[3]) };
}
