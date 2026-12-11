import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useParams } from "react-router";
import { Button, Select, cn, useKumoToastManager } from "@cloudflare/kumo";
import { ArrowClockwiseIcon, CopyIcon, PauseIcon, PlayIcon, XIcon } from "@phosphor-icons/react";
import { Skeleton } from "skullet/react";
import { useLogs, type LogLine } from "../lib/data";
import { SAMPLE_LOGS } from "../lib/samples";
import { ErrorState, Page, PageTitle, Toolbar } from "../components/ui";

const MINUTES: Record<string, number> = { "30m": 30, "1h": 60, "1d": 1440, "3d": 4320 };

const LEVELS = [
  { key: "info", label: "Info", dot: "bg-kumo-inactive" },
  { key: "warning", label: "Warning", dot: "bg-kumo-warning" },
  { key: "error", label: "Error", dot: "bg-kumo-danger" },
] as const;
const COLS = "grid-cols-[14px_150px_56px_60px_minmax(0,1fr)_70px_52px]";
const COLS_COMPACT = "grid-cols-[14px_92px_40px_48px_minmax(0,1fr)]";

function statusColor(s: number) {
  return s >= 500 ? "text-kumo-danger" : s >= 400 ? "text-kumo-warning" : "text-kumo-success";
}

export function LogsPage() {
  const { project } = useParams();
  const [q, setQ] = useState("");
  const [range, setRange] = useState("30m");
  const [live, setLive] = useState(true);
  const [levels, setLevels] = useState<string[]>(["info", "warning", "error"]);
  const [selected, setSelected] = useState<number | null>(null);
  const [needle, setNeedle] = useState("");
  useEffect(() => { const t = setTimeout(() => setNeedle(q.trim()), 400); return () => clearTimeout(t); }, [q]);
  const query = useLogs({ script: project, minutes: MINUTES[range] ?? 30, search: needle || undefined });
  const logs = useMemo(() => [...(query.data ?? [])].sort((a, b) => b.ts - a.ts), [query.data]);
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => query.refetch(), 5000);
    return () => clearInterval(t);
  }, [live, query.refetch]); // eslint-disable-line react-hooks/exhaustive-deps
  const scripts = useMemo(() => [...new Set(logs.map((l) => l.script).filter(Boolean))], [logs]);

  const rows = useMemo(
    () => logs.filter((l) => levels.includes(l.level) && `${l.path} ${l.status} ${l.host} ${l.method} ${l.message} ${l.script}`.toLowerCase().includes(q.toLowerCase())),
    [logs, q, levels],
  );
  const counts = useMemo(() => Object.fromEntries(LEVELS.map((l) => [l.key, logs.filter((x) => x.level === l.key).length])), [logs]);
  const sel = selected != null ? rows[selected] : null;
  const cols = sel ? COLS_COMPACT : COLS;
  const toggle = (list: string[], set: (v: string[]) => void, v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  return (
    <Page wide>
      <PageTitle
        title="Logs"
        docs="https://developers.cloudflare.com/workers/observability/logs/"
        description={project ? `Requests and console output for ${project}, from Workers Observability.` : "Requests and console output across your Workers, from Workers Observability."}
      />

      {/* Toolbar */}
      <Toolbar value={q} onChange={(v) => { setQ(v); setSelected(null); }} placeholder="Search messages, paths or status" className="mb-3 xl:mb-4">
        <div>
          <Select size="sm" className="w-full border-0 shadow-none ring-0 sm:w-40" value={range} onValueChange={(v) => setRange(String(v))} items={{ "30m": "Past 30 minutes", "1h": "Past hour", "1d": "Past day", "3d": "Past 3 days" }} />
        </div>
        <button onClick={() => setLive(!live)} className="justify-center gap-2 px-3 text-[13px] font-medium text-kumo-default hover:bg-kumo-tint">
          {live ? <><span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-kumo-success opacity-60" /><span className="relative inline-flex size-2 rounded-full bg-kumo-success" /></span> Live <PauseIcon className="text-kumo-subtle" /></> : <><PlayIcon /> Resume</>}
        </button>
        <button aria-label="Refresh" disabled={query.isFetching} onClick={() => query.refetch()} className="max-w-11 justify-center text-kumo-subtle hover:bg-kumo-tint hover:text-kumo-default disabled:opacity-60 sm:w-9">
          <ArrowClockwiseIcon className={query.isFetching ? "animate-spin" : undefined} />
        </button>
      </Toolbar>

      {/* Level chips (narrow screens; the filter rail replaces them on xl) */}
      <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0 xl:hidden">
        {LEVELS.map((l) => {
          const on = levels.includes(l.key);
          return (
            <button
              key={l.key}
              onClick={() => toggle(levels, setLevels, l.key)}
              aria-pressed={on}
              className={cn(
                "flex h-8 shrink-0 items-center gap-2 rounded-full px-3 text-[13px] ring-1 transition-colors",
                on ? "bg-kumo-base font-medium text-kumo-strong ring-kumo-line" : "text-kumo-subtle ring-kumo-hairline",
              )}
            >
              <span className={cn("size-2 rounded-full", l.dot, !on && "opacity-40")} /> {l.label}
              <span className="text-xs text-kumo-subtle tabular-nums">{counts[l.key]}</span>
            </button>
          );
        })}
      </div>

      <div className="grid gap-4 md:h-[calc(100vh-280px)] md:min-h-[480px] xl:grid-cols-[200px_minmax(0,1fr)]">
        {/* Filters */}
        <aside className="hidden flex-col gap-5 overflow-y-auto xl:flex">
          <FilterGroup title="Level">
            {LEVELS.map((l) => (
              <FilterItem key={l.key} checked={levels.includes(l.key)} onChange={() => toggle(levels, setLevels, l.key)} count={counts[l.key]}>
                <span className={cn("size-2 rounded-full", l.dot)} /> {l.label}
              </FilterItem>
            ))}
          </FilterGroup>
          {scripts.length > 1 && (
            <FilterGroup title="Workers">
              {scripts.map((name) => (
                <div key={name} className="flex h-8 items-center justify-between gap-2 rounded-md px-2 text-[13px] text-kumo-default">
                  <span className="truncate font-mono text-xs">{name}</span>
                  <span className="text-xs text-kumo-subtle tabular-nums">{logs.filter((l) => l.script === name).length}</span>
                </div>
              ))}
            </FilterGroup>
          )}
        </aside>

        {/* Table + detail */}
        <div className="flex min-h-0 overflow-hidden rounded-lg bg-kumo-base ring-1 ring-kumo-hairline">
          <div className="flex min-w-0 flex-1 flex-col">
            <div className={cn("hidden h-9 shrink-0 items-center gap-3 border-b md:grid border-kumo-hairline bg-kumo-elevated px-4 text-xs font-medium text-kumo-subtle", cols)}>
              <span /><span>Time</span><span>Status</span><span>Method</span><span>Request</span>
              {!sel && <><span className="text-right">Duration</span><span className="text-right">Region</span></>}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {query.error ? (
                <ErrorState error={query.error} onRetry={() => query.refetch()} className="m-4" />
              ) : (
                <Skeleton id={project ? "project:logs:events" : "logs:events"} data={query.data && rows} sample={SAMPLE_LOGS}>
                  {(rows) =>
                    rows.length === 0 ? (
                      <div className="px-6 py-16 text-center text-[13px] text-kumo-subtle">
                        {logs.length ? "No logs match these filters." : "No events in this period. Logs need Observability turned on in the project's Runtime settings."}
                      </div>
                    ) : (
                      rows.map((l, i) => <LogRow key={l.id} log={l} cols={cols} compact={!!sel} selected={selected === i} onClick={() => setSelected(selected === i ? null : i)} />)
                    )
                  }
                </Skeleton>
              )}
            </div>
            <div className="flex h-8 shrink-0 items-center border-t border-kumo-hairline bg-kumo-elevated px-4 text-xs text-kumo-subtle">
              <Skeleton loading={!query.data && !query.error}>
                <span className="tabular-nums">{query.data ? rows.length : SAMPLE_LOGS.length} of {query.data ? logs.length : SAMPLE_LOGS.length} events</span>
              </Skeleton>
              {live && <>&nbsp;· refreshing every 5 s</>}
            </div>
          </div>
          {sel && <Detail log={sel} onClose={() => setSelected(null)} />}
          {sel && <DetailSheet log={sel} onClose={() => setSelected(null)} />}
        </div>
      </div>
    </Page>
  );
}

function LogRow({ log, cols, compact, selected, onClick }: { log: LogLine; cols: string; compact: boolean; selected: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={cn("block w-full border-b border-kumo-hairline text-left last:border-b-0", selected ? "bg-kumo-tint" : "hover:bg-kumo-tint active:bg-kumo-tint")}
    >
      {/* Mobile: two-line row */}
      <span className="flex items-start gap-3 px-4 py-3 md:hidden">
        <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", LEVELS.find((x) => x.key === log.level)!.dot)} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 font-mono text-[13px]">
            <span className={cn("font-medium tabular-nums", statusColor(log.status))}>{log.status}</span>
            <span className="text-kumo-subtle">{log.method}</span>
            <span className="truncate text-kumo-strong">{log.path || log.message}</span>
          </span>
          <span className="mt-0.5 flex items-center gap-1.5 text-xs text-kumo-subtle tabular-nums">
            {log.time} <span aria-hidden>·</span> {log.duration} <span aria-hidden>·</span> {log.region}
          </span>
        </span>
      </span>
      <span className={cn("hidden h-8 items-center gap-3 px-4 font-mono text-xs md:grid", cols)}>
        <span className={cn("size-1.5 rounded-full", LEVELS.find((x) => x.key === log.level)!.dot)} />
        <span className="truncate text-kumo-subtle tabular-nums">{log.time}</span>
        <span className={cn("font-medium tabular-nums", statusColor(log.status))}>{log.status}</span>
        <span className="text-kumo-default">{log.method}</span>
        <span className="truncate text-kumo-default">{!compact && <span className="text-kumo-subtle">{log.host}</span>}{log.path || log.message}</span>
        {!compact && <><span className="text-right text-kumo-subtle tabular-nums">{log.duration}</span><span className="text-right text-kumo-subtle">{log.region}</span></>}
      </span>
    </button>
  );
}

function Detail({ log, onClose }: { log: LogLine; onClose: () => void }) {
  return (
    <aside className="hidden w-[340px] shrink-0 flex-col border-l border-kumo-hairline xl:flex">
      <div className="flex h-9 shrink-0 items-center gap-2 border-b border-kumo-hairline bg-kumo-elevated pr-1 pl-4">
        <span className={cn("font-mono text-xs font-medium", statusColor(log.status))}>{log.status}</span>
        <span className="truncate font-mono text-xs text-kumo-strong">{log.method} {log.path}</span>
        <Button size="xs" variant="ghost" shape="square" icon={XIcon} aria-label="Close" className="ml-auto" onClick={onClose} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <DetailBody log={log} />
      </div>
    </aside>
  );
}

/** Bottom sheet for narrow screens. */
function DetailSheet({ log, onClose }: { log: LogLine; onClose: () => void }) {
  useEffect(() => {
    if (window.matchMedia("(min-width: 1280px)").matches) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-40 xl:hidden" role="dialog" aria-modal="true" aria-label="Log details">
      <button aria-label="Close" onClick={onClose} className="animate-fade absolute inset-0 bg-black/40" />
      <div className="animate-sheet-up absolute inset-x-0 bottom-0 flex max-h-[85vh] flex-col rounded-t-2xl bg-kumo-base shadow-2xl ring-1 ring-kumo-hairline">
        <div className="flex justify-center pt-2 pb-1"><span className="h-1 w-9 rounded-full bg-kumo-line" /></div>
        <div className="flex items-center gap-2 border-b border-kumo-hairline pr-2 pb-2 pl-4">
          <span className={cn("font-mono text-sm font-medium", statusColor(log.status))}>{log.status}</span>
          <span className="truncate font-mono text-sm text-kumo-strong">{log.method} {log.path}</span>
          <button aria-label="Close" onClick={onClose} className="ml-auto flex size-10 items-center justify-center rounded-lg text-kumo-subtle active:bg-kumo-tint"><XIcon size={18} /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto pb-[max(16px,env(safe-area-inset-bottom))]">
          <DetailBody log={log} />
        </div>
      </div>
    </div>,
    document.body,
  );
}

function DetailBody({ log }: { log: LogLine }) {
  const toast = useKumoToastManager();
  const output = log.message || "(no console output)";
  return (
      <>
        <dl className="divide-y divide-kumo-hairline text-[13px]">
          {[
            ["Time", new Date(log.ts).toLocaleString()],
            ["Worker", log.script || "—"],
            ["Status", log.status ? String(log.status) : "—"],
            ["Host", log.host],
            ["Duration", log.duration],
            ["Region", log.region],
            ["Level", log.level],
          ].map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-4 px-4 py-2">
              <dt className="text-kumo-subtle">{k}</dt>
              <dd className="truncate font-mono text-xs text-kumo-default">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="border-t border-kumo-hairline p-4">
          <div className="mb-2 flex items-center justify-between text-xs font-medium text-kumo-subtle">
            Console output
            <button aria-label="Copy" onClick={() => { navigator.clipboard?.writeText(output); toast.add({ title: "Copied console output", variant: "info" }); }} className="rounded p-1 hover:bg-kumo-tint hover:text-kumo-default"><CopyIcon /></button>
          </div>
          <pre className="overflow-x-auto rounded-md bg-kumo-recessed p-3 font-mono text-xs leading-5 ring-1 ring-kumo-hairline">
            {output}
          </pre>
        </div>
      </>
  );
}

function FilterGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-1.5 px-2 text-xs font-medium text-kumo-subtle">{title}</legend>
      <div className="flex flex-col gap-0.5">{children}</div>
    </fieldset>
  );
}

function FilterItem({ checked, onChange, count, children }: { checked: boolean; onChange: () => void; count?: number; children: ReactNode }) {
  return (
    <label className="flex h-8 cursor-pointer items-center gap-2 rounded-md px-2 text-[13px] text-kumo-default hover:bg-kumo-tint">
      <input type="checkbox" checked={checked} onChange={onChange} className="size-3.5 accent-[var(--color-kumo-brand)]" />
      <span className="flex flex-1 items-center gap-2">{children}</span>
      {count != null && <span className="text-xs text-kumo-subtle tabular-nums">{count}</span>}
    </label>
  );
}
