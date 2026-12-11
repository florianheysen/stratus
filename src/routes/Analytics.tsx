import { useState } from "react";
import { useParams } from "react-router";
import { LayerCard, Select, Tabs, cn } from "@cloudflare/kumo";
import { compact } from "../lib/cf";
import { useAnalytics } from "../lib/data";
import { AreaChart, ErrorState, LoadingRows, Page, PageTitle, Panel } from "../components/ui";

type Metric = "requests" | "errors" | "subrequests";

export function AnalyticsPage() {
  const { project } = useParams();
  const [range, setRange] = useState("7");
  const [metric, setMetric] = useState<Metric>("requests");
  const q = useAnalytics(Number(range), project);
  const d = q.data;
  const errorRate = d && d.total.requests ? (d.total.errors / d.total.requests) * 100 : 0;
  const stats: { key: Metric | "cpu"; label: string; value: string; hint?: string }[] = d
    ? [
        { key: "requests", label: "Requests", value: compact(d.total.requests) },
        { key: "errors", label: "Errors", value: compact(d.total.errors), hint: `${errorRate.toFixed(2)}% error rate` },
        { key: "subrequests", label: "Subrequests", value: compact(d.total.subrequests) },
        { key: "cpu", label: "CPU time p50", value: `${(d.cpuP50 / 1000).toFixed(1)} ms`, hint: `p99 ${(d.cpuP99 / 1000).toFixed(1)} ms` },
      ]
    : [];
  const scripts = d ? Object.entries(d.perScript).sort((a, b) => b[1].requests - a[1].requests).slice(0, 8) : [];

  return (
    <Page>
      <PageTitle
        title="Analytics"
        docs="https://developers.cloudflare.com/workers/observability/metrics-and-analytics/"
        description={project ? `Invocations of ${project}, from Workers Analytics.` : "Invocations of every Worker in this account, from Workers Analytics."}
        actions={<Select className="w-40" value={range} onValueChange={(v) => setRange(String(v))} items={{ "1": "Last 24 hours", "7": "Last 7 days", "30": "Last 30 days" }} />}
      />
      {q.isLoading ? (
        <LoadingRows rows={4} />
      ) : q.error ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : (
        d && (
          <>
            <LayerCard className="overflow-hidden">
              <LayerCard.Secondary className="px-0 py-2">
                <div className="grid grid-cols-2 divide-kumo-hairline md:grid-cols-4 md:divide-x">
                  {stats.map((s) => (
                    <button
                      key={s.key}
                      disabled={s.key === "cpu"}
                      onClick={() => s.key !== "cpu" && setMetric(s.key)}
                      className={cn("px-4 py-3 text-left transition-colors disabled:cursor-default", metric === s.key ? "bg-kumo-base" : "enabled:hover:bg-kumo-tint")}
                    >
                      <div className="text-xs text-kumo-subtle">{s.label}</div>
                      <div className="mt-0.5 text-[22px] font-semibold tracking-tight text-kumo-strong tabular-nums">{s.value}</div>
                      {s.hint && <div className="text-xs text-kumo-subtle">{s.hint}</div>}
                    </button>
                  ))}
                </div>
              </LayerCard.Secondary>
              <LayerCard.Primary>
                <div className="mb-3 flex justify-end">
                  <Tabs size="sm" value={metric} onValueChange={(v) => setMetric(v as Metric)} tabs={[{ value: "requests", label: "Requests" }, { value: "errors", label: "Errors" }, { value: "subrequests", label: "Subrequests" }]} />
                </div>
                {d.series.length > 1 ? (
                  <AreaChart data={d.series.map((p) => p[metric])} labels={d.series.filter((_, i, a) => a.length <= 8 || i % Math.ceil(a.length / 7) === 0).map((p) => p.day)} />
                ) : (
                  <div className="flex h-40 items-center justify-center text-[13px] text-kumo-subtle">{compact(d.total[metric])} {metric} in the last 24 hours</div>
                )}
              </LayerCard.Primary>
            </LayerCard>

            {!project && (
              <div className="mt-6 grid gap-6 lg:grid-cols-2">
                <BarList title="Top Workers by requests" unit="Requests" rows={scripts.map(([k, v]) => [k, v.requests])} />
                <BarList title="Top Workers by errors" unit="Errors" rows={scripts.filter(([, v]) => v.errors > 0).sort((a, b) => b[1].errors - a[1].errors).map(([k, v]) => [k, v.errors])} />
              </div>
            )}
          </>
        )
      )}
    </Page>
  );
}

function BarList({ title, unit, rows }: { title: string; unit: string; rows: [string, number][] }) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return (
    <Panel title={title} actions={<span className="text-xs text-kumo-subtle">{unit}</span>}>
      {rows.length === 0 ? (
        <div className="px-4 py-8 text-center text-[13px] text-kumo-subtle">Nothing to show for this period.</div>
      ) : (
        <ul className="flex flex-col gap-1 p-2">
          {rows.map(([k, v]) => (
            <li key={k} className="relative flex h-8 items-center justify-between rounded-md px-2 text-[13px]">
              <span className="absolute inset-y-0 left-0 rounded-md bg-kumo-brand/10" style={{ width: `${(v / max) * 100}%` }} />
              <span className="relative truncate font-mono text-xs text-kumo-default">{k}</span>
              <span className="relative text-kumo-subtle tabular-nums">{v.toLocaleString("en-US")}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
