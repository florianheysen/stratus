import { LayerCard } from "@cloudflare/kumo";
import { Skeleton } from "skullet/react";
import { bytes, compact } from "../lib/cf";
import { useAnalytics, useProjects, useStores, useTeam, type Project, type Store } from "../lib/data";
import { SAMPLE_ANALYTICS, SAMPLE_PROJECTS, SAMPLE_STORES } from "../lib/samples";
import { ErrorState, Page, PageTitle, Spark } from "../components/ui";

type Row = { label: string; value: number; max: number; fmt: (n: number) => string; series?: number[]; note: string };
type Usage = { d: NonNullable<ReturnType<typeof useAnalytics>["data"]>; todayRequests: number; projects: Project[]; stores: Store[] };
const SAMPLE_USAGE: Usage = { d: SAMPLE_ANALYTICS, todayRequests: 1200, projects: SAMPLE_PROJECTS, stores: SAMPLE_STORES };

export function UsagePage() {
  const { team } = useTeam();
  const a = useAnalytics(30);
  const today = useAnalytics(1);
  const projectsQ = useProjects();
  const storesQ = useStores();
  const paid = !!team && !!team.plan && !/free/i.test(team.plan);

  // Only the 30-day analytics are required; the other queries fall back to zero/empty on error.
  const todayRequests = today.error ? 0 : today.data?.total.requests;
  const projects = projectsQ.error ? [] : projectsQ.data;
  const stores = storesQ.error ? [] : storesQ.data;
  const usage: Usage | undefined = a.data && todayRequests != null && projects && stores ? { d: a.data, todayRequests, projects, stores } : undefined;

  return (
    <Page>
      <PageTitle title="Usage" description={paid ? "Workers Paid. Exact charges are on your Cloudflare invoice." : "Workers Free. Requests reset every day at 00:00 UTC."} />
      {a.error ? (
        <ErrorState error={a.error} onRetry={() => a.refetch()} />
      ) : (
        <>
          <Skeleton id="usage:stats" data={usage} sample={SAMPLE_USAGE}>
            {(u) => <UsageStats {...u} plan={team?.plan} paid={paid} />}
          </Skeleton>
          <LayerCard className="overflow-hidden">
            <LayerCard.Secondary className="hidden md:grid grid-cols-[minmax(0,1.2fr)_minmax(0,1.6fr)_140px] items-center gap-6 text-xs font-medium text-kumo-subtle">
              <span>Resource</span>
              <span>Of limit</span>
              <span className="text-right">Last 30 days</span>
            </LayerCard.Secondary>
            <LayerCard.Primary className="p-0">
              <Skeleton id="usage:rows" data={usage} sample={SAMPLE_USAGE}>
                {(u) => <UsageRows {...u} paid={paid} />}
              </Skeleton>
            </LayerCard.Primary>
          </LayerCard>
        </>
      )}
    </Page>
  );
}

function UsageStats({ d, projects, stores, plan, paid }: Usage & { plan?: string; paid: boolean }) {
  return (
    <div className="mb-6 grid grid-cols-3 gap-2 sm:gap-4">
      {[
        ["Plan", paid ? "Paid" : "Free", plan || "Workers"],
        ["Requests · 30d", compact(d.total.requests), `${compact(d.total.subrequests)} subrequests`],
        ["Workers", String(projects.length), `${stores.length} stores`],
      ].map(([k, v, s]) => (
        <LayerCard key={k}>
          <LayerCard.Primary className="p-3 sm:p-4">
            <div className="truncate text-xs text-kumo-subtle">{k}</div>
            <div className="mt-1 text-[18px] font-semibold tracking-tight text-kumo-strong tabular-nums sm:text-[22px]">{v}</div>
            <div className="truncate text-xs text-kumo-subtle">{s}</div>
          </LayerCard.Primary>
        </LayerCard>
      ))}
    </div>
  );
}

function UsageRows({ d, todayRequests, stores, paid }: Usage & { paid: boolean }) {
  const d1 = stores.filter((s) => s.type === "D1").reduce((n, s) => n + (s.size ?? 0), 0);
  const pctFmt = (n: number) => `${((n / Math.max(1, d.total.requests)) * 100).toFixed(2)}%`;
  const rows: Row[] = [
    paid
      ? { label: "Requests (30 days)", value: d.total.requests, max: 10_000_000, fmt: compact, series: d.series.map((p) => p.requests), note: "10M included per month" }
      : { label: "Requests today", value: todayRequests, max: 100_000, fmt: compact, series: d.series.map((p) => p.requests), note: "Free plan: 100k per day" },
    { label: "Errors (30 days)", value: d.total.errors, max: Math.max(1, d.total.requests), fmt: (n) => `${compact(n)} (${pctFmt(n)})`, series: d.series.map((p) => p.errors), note: "of all requests" },
    { label: "D1 storage", value: d1, max: 5e9, fmt: bytes, note: paid ? "5 GB included" : "5 GB on Free" },
  ];

  return (
    <div>
      {rows.map((u) => {
        const pct = Math.min(100, (u.value / u.max) * 100);
        return (
          <div key={u.label} className="grid grid-cols-[minmax(0,1fr)_96px] items-center gap-x-4 gap-y-2.5 border-b md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.6fr)_140px] md:gap-6 border-kumo-hairline px-4 py-4 last:border-b-0">
            <div>
              <div className="text-[13px] font-medium text-kumo-strong">{u.label}</div>
              <div className="text-xs text-kumo-subtle tabular-nums">{u.fmt(u.value)} · {u.note}</div>
            </div>
            <div className="col-span-2 row-start-2 flex items-center gap-3 md:col-auto md:row-auto">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-kumo-recessed ring-1 ring-kumo-hairline" role="meter" aria-label={u.label} aria-valuenow={u.value} aria-valuemax={u.max}>
                <div className={pct > 90 ? "h-full rounded-full bg-kumo-danger" : "h-full rounded-full bg-kumo-brand"} style={{ width: `${u.value ? Math.max(1, pct) : 0}%` }} />
              </div>
              <span className="w-12 text-right text-xs text-kumo-subtle tabular-nums">{pct < 1 && u.value ? "<1" : Math.round(pct)}%</span>
            </div>
            <div className="col-start-2 row-start-1 -my-2 md:col-auto md:row-auto">{u.series && u.series.length > 1 ? <Spark data={u.series} height={32} /> : null}</div>
          </div>
        );
      })}
    </div>
  );
}
