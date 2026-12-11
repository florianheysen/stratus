import { useState } from "react";
import { Skeleton } from "skullet/react";
import { Link, useNavigate, useParams } from "react-router";
import { Banner, Button, DropdownMenu, LayerCard, Select, useKumoToastManager } from "@cloudflare/kumo";
import { FormDialog, OptionCards } from "../components/dialogs";
import { ArrowClockwiseIcon, CaretRightIcon, ClockCounterClockwiseIcon, DotsThreeIcon, GlobeIcon, InfoIcon, MagnifyingGlassIcon, PlusIcon } from "@phosphor-icons/react";
import { compact } from "../lib/cf";
import { useAnalytics, useDeployments, useDomains, useProjects } from "../lib/data";
import { SAMPLE_ANALYTICS, SAMPLE_DEPLOYMENTS, SAMPLE_DOMAINS, SAMPLE_PROJECTS } from "../lib/samples";
import { Metric, Page, ProjectIcon } from "../components/ui";
import { AddNewMenu } from "./TeamOverview";

export function Home() {
  const { team } = useParams();
  const navigate = useNavigate();
  const [bannerOpen, setBannerOpenState] = useState(() => localStorage.getItem("banner") !== "off");
  const setBannerOpen = (v: boolean) => { setBannerOpenState(v); localStorage.setItem("banner", v ? "on" : "off"); };
  const [range, setRange] = useState("7");
  const [charts, setChartsState] = useState<string[]>(() => {
    try { const v = JSON.parse(localStorage.getItem("home-charts") ?? "null"); if (Array.isArray(v)) return v.filter((l) => allCharts.some((c) => c.label === l)); } catch {}
    return allCharts.slice(0, 4).map((c) => c.label);
  });
  const setCharts = (f: (c: string[]) => string[]) => setChartsState((c) => { const n = f(c); localStorage.setItem("home-charts", JSON.stringify(n)); return n; });
  // Errors fall back to an empty list: the home columns are a summary, each list page shows the error.
  const projectsQ = useProjects();
  const domainsQ = useDomains();
  const deploymentsQ = useDeployments();
  const projects = projectsQ.error ? [] : projectsQ.data;
  const domains = domainsQ.error ? [] : domainsQ.data;
  const deployments = deploymentsQ.error ? [] : deploymentsQ.data;
  const stats = useAnalytics(Number(range));
  const [adding, setAdding] = useState(false);
  const [pick, setPick] = useState("");
  const toast = useKumoToastManager();
  const available = allCharts.filter((c) => !charts.includes(c.label));
  const t = `/${team}`;

  return (
    <Page>
      {bannerOpen && (
        <div className="relative mb-6 lg:mb-8">
          <Banner
            icon={<InfoIcon />}
            title="Free plan, powered by Cloudflare"
            description="Static assets are served free and unlimited. Workers get 100k requests per day, D1 5 GB and R2 10 GB, with no credit card."
            action={<Button size="sm" variant="ghost" onClick={() => setBannerOpen(false)}>Dismiss</Button>}
          />
        </div>
      )}

      <div className="mx-auto flex max-w-[760px] flex-col items-center gap-4 py-4 text-center lg:gap-5 lg:py-6">
        <Link to="/new" className="inline-flex items-center gap-2 rounded-full border border-kumo-hairline bg-kumo-base px-3 py-1 text-[13px] text-kumo-default shadow-xs hover:bg-kumo-tint">
          <span className="sm:hidden">Deploy a Worker in one click</span><span className="hidden sm:inline">Deploy a new Worker from a template in one click</span> <CaretRightIcon size={12} />
        </Link>
        <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.02em] text-kumo-strong sm:text-[32px]">Ready when you are.</h1>
        <button
          onClick={() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true }))}
          className="flex h-11 w-full items-center gap-3 rounded-xl border border-kumo-hairline bg-kumo-base px-4 text-left text-sm text-kumo-subtle shadow-sm hover:border-kumo-line"
        >
          <MagnifyingGlassIcon />
          <span className="flex-1 truncate">Search projects, deployments and domains</span>
          <kbd className="hidden rounded border border-kumo-hairline px-1.5 py-0.5 text-[11px] sm:block">Ctrl K</kbd>
        </button>
      </div>

      <div className="mt-4 grid gap-8 md:mt-6 md:grid-cols-3 md:gap-6">
        <ListColumn title="Projects" count={projects?.length} to={`${t}/projects`} action={<AddNewMenu compact />}>
          <Skeleton id="home:projects" data={projects} sample={SAMPLE_PROJECTS}>
            {(projects) => (
              <ul className="divide-y divide-kumo-hairline">
                {projects.length === 0 && <li className="py-3 text-[13px] text-kumo-subtle">No Workers yet.</li>}
                {projects.slice(0, 5).map((p) => (
                  <Row key={p.id} to={`${t}/${p.name}`} icon={<ProjectIcon name={p.name} size={18} />} label={p.name} />
                ))}
              </ul>
            )}
          </Skeleton>
        </ListColumn>
        <ListColumn title="Domains" count={domains?.length} to={`${t}/domains`}>
          <Skeleton id="home:domains" data={domains} sample={SAMPLE_DOMAINS}>
            {(domains) => (
              <ul className="divide-y divide-kumo-hairline">
                {domains.slice(0, 5).map((d) => (
                  <Row key={d.id} to={`${t}/${d.project}`} icon={<GlobeIcon size={16} className="text-kumo-subtle" />} label={d.name} />
                ))}
                {domains.length === 0 && <li className="py-3 text-[13px] text-kumo-subtle">No custom domains yet.</li>}
              </ul>
            )}
          </Skeleton>
        </ListColumn>
        <ListColumn title="Recents">
          <Skeleton id="home:recents" data={deployments} sample={SAMPLE_DEPLOYMENTS.slice(0, 5)}>
            {(deployments) => (
              <ul className="divide-y divide-kumo-hairline">
                {deployments.slice(0, 5).map((d) => (
                  <Row
                    key={d.id}
                    to={`${t}/${d.project}/deployments/${d.id}`}
                    icon={<ClockCounterClockwiseIcon size={16} className="text-kumo-subtle" />}
                    label={
                      <>
                        <span className="text-kumo-subtle">{d.project} / </span>
                        {d.current ? "Live" : d.id.slice(0, 8)}
                      </>
                    }
                  />
                ))}
              </ul>
            )}
          </Skeleton>
        </ListColumn>
      </div>

      <div className="mt-10 mb-3 flex items-center gap-2 lg:mt-12">
        <h2 className="text-base font-medium text-kumo-strong">Analytics</h2>
        <div className="ml-auto flex items-center gap-2">
          <Select size="sm" className="w-36 sm:w-40" value={range} onValueChange={(v) => setRange(String(v))} items={{ "1": "Last 24 hours", "7": "Last 7 days", "30": "Last 30 days" }} />
          <Button size="sm" shape="square" icon={PlusIcon} aria-label="Add chart" className="hidden sm:inline-flex" disabled={available.length === 0} onClick={() => { setPick(available[0]?.label ?? ""); setAdding(true); }} />
          <Button size="sm" shape="square" icon={ArrowClockwiseIcon} aria-label="Refresh" onClick={() => stats.refetch()} disabled={stats.isFetching} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {charts.map((l) => allCharts.find((c) => c.label === l)!).map((m) => (
          <LayerCard key={m.label} className="overflow-hidden">
            <LayerCard.Primary className="relative p-0">
              <div className="absolute top-2 right-2">
                <DropdownMenu>
                  <DropdownMenu.Trigger render={<Button size="xs" variant="ghost" shape="square" icon={DotsThreeIcon} aria-label="Chart options" />} />
                  <DropdownMenu.Content>
                    <DropdownMenu.Item onClick={() => navigate(`${t}/analytics`)}>View details</DropdownMenu.Item>
                    <DropdownMenu.Item
                      onClick={() => {
                        setCharts((c) => c.filter((x) => x !== m.label));
                        toast.add({ title: "Chart removed", description: `${m.label} · add it back with +`, variant: "info" });
                      }}
                    >
                      Remove from home
                    </DropdownMenu.Item>
                  </DropdownMenu.Content>
                </DropdownMenu>
              </div>
              {stats.error ? (
                <Metric label={m.label} value="—" data={[]} color={m.color} lowerIsBetter={m.lowerIsBetter} />
              ) : (
                <Skeleton id={`home:chart:${m.label}`} data={stats.data} sample={SAMPLE_ANALYTICS}>
                  {(s) => <Metric label={m.label} value={m.value(s)} data={m.series(s)} color={m.color} lowerIsBetter={m.lowerIsBetter} />}
                </Skeleton>
              )}
            </LayerCard.Primary>
          </LayerCard>
        ))}
        {charts.length === 0 && (
          <button onClick={() => { setPick(available[0].label); setAdding(true); }} className="col-span-full flex h-28 items-center justify-center gap-2 rounded-xl text-[13px] text-kumo-subtle ring-1 ring-kumo-hairline ring-dashed transition-colors hover:bg-kumo-tint hover:text-kumo-default">
            <PlusIcon /> Add a chart
          </button>
        )}
      </div>
      <FormDialog
        open={adding}
        onOpenChange={setAdding}
        size="lg"
        icon={PlusIcon}
        title="Add chart"
        description="Pin a metric to your home page. It covers every Worker in this account."
        submitLabel="Add chart"
        canSubmit={!!pick}
        onSubmit={() => { setCharts((c) => [...c, pick]); toast.add({ title: "Chart added", description: pick, variant: "success" }); }}
      >
        <OptionCards value={pick} onChange={setPick} options={available.map((c) => ({ value: c.label, title: c.label, description: c.description }))} />
      </FormDialog>
    </Page>
  );
}

type Stats = NonNullable<ReturnType<typeof useAnalytics>["data"]>;
const allCharts: { label: string; description: string; value: (s: Stats) => string; series: (s: Stats) => number[]; color?: string; lowerIsBetter?: boolean }[] = [
  { label: "Requests", description: "Every request that ran a Worker", value: (s) => compact(s.total.requests), series: (s) => s.series.map((d) => d.requests) },
  { label: "Errors", description: "Invocations that threw or exceeded a limit", value: (s) => compact(s.total.errors), series: (s) => s.series.map((d) => d.errors), color: "var(--color-kumo-danger)", lowerIsBetter: true },
  { label: "Subrequests", description: "fetch() calls made by your Workers", value: (s) => compact(s.total.subrequests), series: (s) => s.series.map((d) => d.subrequests), color: "var(--color-kumo-info)" },
  { label: "Error rate", description: "Errors divided by requests", value: (s) => (s.total.requests ? ((s.total.errors / s.total.requests) * 100).toFixed(2) + "%" : "0%"), series: (s) => s.series.map((d) => (d.requests ? d.errors / d.requests : 0)), color: "var(--color-kumo-warning)", lowerIsBetter: true },
  { label: "CPU time (p50)", description: "Median CPU time per invocation", value: (s) => `${(s.cpuP50 / 1000).toFixed(2)} ms`, series: (s) => s.series.map((d) => d.requests), color: "var(--color-kumo-warning)", lowerIsBetter: true },
  { label: "CPU time (p99)", description: "Slowest 1% of invocations", value: (s) => `${(s.cpuP99 / 1000).toFixed(2)} ms`, series: (s) => s.series.map((d) => d.requests), color: "var(--color-kumo-warning)", lowerIsBetter: true },
];

/** `count` is shown when `to` is set; undefined there means it's still loading. */
function ListColumn({ title, count, to, action, children }: { title: string; count?: number; to?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="mb-1 flex h-8 items-center gap-2 border-b border-kumo-hairline pb-1">
        {to ? (
          <Link to={to} className="flex items-center gap-1.5 text-[13px] font-medium text-kumo-subtle hover:text-kumo-default">
            {title}
            <Skeleton loading={count == null}>
              <span className="rounded-md bg-kumo-recessed px-1.5 text-xs tabular-nums ring-1 ring-kumo-hairline">{count ?? 0}</span>
            </Skeleton>
            <CaretRightIcon size={12} />
          </Link>
        ) : (
          <span className="text-[13px] font-medium text-kumo-subtle">{title}</span>
        )}
        <span className="ml-auto">{action}</span>
      </div>
      {children}
    </div>
  );
}

function Row({ to, icon, label, trailing }: { to: string; icon: React.ReactNode; label: React.ReactNode; trailing?: React.ReactNode }) {
  return (
    <li>
      <Link to={to} className="group flex h-11 items-center gap-3 rounded-md px-1 text-[13px] text-kumo-strong hover:bg-kumo-tint">
        <span className="flex w-5 justify-center">{icon}</span>
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {trailing}
        <CaretRightIcon size={12} className="text-kumo-inactive group-hover:text-kumo-default" />
      </Link>
    </li>
  );
}
