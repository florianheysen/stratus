import { useState } from "react";
import { Link, useParams } from "react-router";
import { Badge, Button, DropdownMenu, LayerCard, Pagination, Select, useKumoToastManager } from "@cloudflare/kumo";
import { ArrowClockwiseIcon, ArrowSquareOutIcon, ArrowUUpLeftIcon, CopyIcon, DotsThreeIcon, GitBranchIcon, RocketLaunchIcon } from "@phosphor-icons/react";
import { Skeleton } from "skullet/react";
import { useDeployments, type Deployment } from "../lib/data";
import { SAMPLE_DEPLOYMENTS } from "../lib/samples";
import { Avatar, BusyLabel, ErrorState, Page, PageTitle, StatusDot, Toolbar } from "../components/ui";
import { useActions } from "../components/actions";

const PER_PAGE = 10;

export function DeploymentsPage() {
  const { team, project } = useParams();
  const toast = useKumoToastManager();
  const actions = useActions();
  const depsQ = useDeployments(project);
  const [q, setQ] = useState("");
  const [env, setEnv] = useState("all");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);

  const matches = (d: Deployment) =>
    (!project || d.project === project) &&
    (env === "all" || d.environment === env) &&
    (status === "all" || (status === "live" ? d.current : !d.current)) &&
    (q === "" || `${d.id} ${d.branch} ${d.commitMessage} ${d.author} ${d.project}`.toLowerCase().includes(q.toLowerCase()));
  const rows = depsQ.data?.filter(matches);
  const sample = project ? SAMPLE_DEPLOYMENTS.map((d) => ({ ...d, project })) : SAMPLE_DEPLOYMENTS;
  const reset = () => setPage(1);

  return (
    <Page>
      <PageTitle
        title="Deployments"
        docs="https://developers.cloudflare.com/workers/configuration/versions-and-deployments/"
        description={project ? "Every upload creates a version. Production serves the versions of the latest deployment." : "Versions of your most recent Workers."}
        actions={<Button icon={ArrowClockwiseIcon} disabled={depsQ.isFetching} onClick={() => depsQ.refetch()}><BusyLabel busy={depsQ.isFetching}>Refresh</BusyLabel></Button>}
      />

      <Toolbar value={q} onChange={(v) => { setQ(v); reset(); }} placeholder="Filter by version, message or author">
        <div>
          <Select size="sm" className="w-full border-0 shadow-none ring-0 sm:w-40" value={env} onValueChange={(v) => { setEnv(String(v)); reset(); }} items={{ all: "All versions", Production: "Deployed", Preview: "Never deployed" }} />
        </div>
        <div>
          <Select size="sm" className="w-full border-0 shadow-none ring-0 sm:w-32" value={status} onValueChange={(v) => { setStatus(String(v)); reset(); }} items={{ all: "Live or not", live: "Live now", idle: "Not live" }} />
        </div>
      </Toolbar>

      <LayerCard className="overflow-hidden">
        <LayerCard.Secondary className={`hidden items-center md:grid gap-3 text-xs font-medium text-kumo-subtle ${project ? "grid-cols-[minmax(0,1.3fr)_110px_minmax(0,1.6fr)_150px_36px]" : "grid-cols-[minmax(0,1.3fr)_110px_minmax(0,1fr)_minmax(0,1.6fr)_150px_36px]"}`}>
          <span>Deployment</span>
          <span>Status</span>
          {!project && <span>Project</span>}
          <span>Source</span>
          <span>Created</span>
          <span />
        </LayerCard.Secondary>
        <LayerCard.Primary className="p-0">
          {depsQ.error ? (
            <ErrorState error={depsQ.error} onRetry={() => depsQ.refetch()} className="m-4" />
          ) : (
            <Skeleton id={`deployments:${project ?? "all"}`} data={depsQ.data} sample={sample}>
              {(deployments) => {
                const pageRows = deployments.filter(matches).slice((page - 1) * PER_PAGE, page * PER_PAGE);
                return pageRows.length === 0 ? (
                  <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
                    <RocketLaunchIcon size={28} className="text-kumo-inactive" />
                    <div className="text-[13px] font-medium text-kumo-strong">{deployments.length ? "No versions match these filters" : "No versions yet"}</div>
                    <Button size="sm" onClick={() => { setQ(""); setEnv("all"); setStatus("all"); }}>Clear filters</Button>
                  </div>
                ) : (
                  <ul className="divide-y divide-kumo-hairline">
                    {pageRows.map((d) => (
                      <li key={d.id} className="group relative">
                        {/* Mobile: two-line row, whole row tappable */}
                        <Link to={`/${team}/${d.project}/deployments/${d.id}`} className="flex items-start gap-3 px-4 py-3.5 active:bg-kumo-tint md:hidden">
                          <span className="mt-1.5"><StatusDot state={d.state} label={false} /></span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-[15px] font-medium text-kumo-strong">{project ? d.commitMessage : d.project}</span>
                              {d.current && <Badge variant="blue">{d.percentage === 100 ? "Current" : `${d.percentage}%`}</Badge>}
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 text-[13px] text-kumo-subtle">
                              <span className={d.environment === "Production" ? "text-kumo-default" : undefined}>{d.environment}</span>
                              <span aria-hidden>·</span>
                              <GitBranchIcon size={12} className="shrink-0" />
                              <span className="truncate font-mono text-xs">{d.branch}</span>
                            </div>
                            {!project && <div className="mt-0.5 truncate text-[13px] text-kumo-subtle">{d.commitMessage}</div>}
                          </div>
                          <div className="shrink-0 text-right text-[13px] text-kumo-subtle">
                            <div>{d.created}</div>
                            <div className="mt-0.5 font-mono text-xs">{d.id.slice(0, 8)}</div>
                          </div>
                        </Link>
                      <div className={`hidden items-center gap-3 px-4 py-3 text-[13px] group-hover:bg-kumo-tint md:grid ${project ? "grid-cols-[minmax(0,1.3fr)_110px_minmax(0,1.6fr)_150px_36px]" : "grid-cols-[minmax(0,1.3fr)_110px_minmax(0,1fr)_minmax(0,1.6fr)_150px_36px]"}`}>
                        <div className="min-w-0">
                          <Link to={`/${team}/${d.project}/deployments/${d.id}`} className="font-mono text-xs font-medium text-kumo-strong after:absolute after:inset-0">
                            {d.id.slice(0, 8)}{d.number ? <span className="ml-1.5 font-sans font-normal text-kumo-subtle">v{d.number}</span> : null}
                          </Link>
                          <div className="mt-1 flex flex-wrap items-center gap-1">
                            <span className="rounded-md px-1.5 py-px text-[11px] text-kumo-subtle ring-1 ring-kumo-hairline">{d.environment}</span>
                            {d.current && <Badge variant="blue">{d.percentage === 100 ? "Current" : `Live ${d.percentage}%`}</Badge>}
                          </div>
                        </div>
                        <div>
                          <StatusDot state={d.state} />
                          <div className="mt-1 pl-4 text-xs text-kumo-subtle">{d.source}</div>
                        </div>
                        {!project && <div className="truncate font-medium text-kumo-default">{d.project}</div>}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5"><GitBranchIcon className="shrink-0 text-kumo-subtle" /> <span className="truncate font-mono text-xs">{d.branch}</span></div>
                          <div className="mt-1 truncate text-xs text-kumo-subtle">{d.commitMessage}</div>
                        </div>
                        <div className="flex items-center gap-1.5 text-kumo-subtle">
                          <Avatar name={d.author} size={18} />
                          <span className="truncate">{d.created} by {d.author}</span>
                        </div>
                        <div className="relative z-10">
                          <DropdownMenu>
                            <DropdownMenu.Trigger render={<Button size="sm" variant="ghost" shape="square" icon={DotsThreeIcon} aria-label="Deployment actions" />} />
                            <DropdownMenu.Content className="min-w-48">
                              {d.url && <DropdownMenu.LinkItem href={`https://${d.url}`} target="_blank"><ArrowSquareOutIcon /> Visit preview</DropdownMenu.LinkItem>}
                              <DropdownMenu.Item icon={CopyIcon} onClick={() => { navigator.clipboard?.writeText(d.id); toast.add({ title: "Version ID copied", description: d.id, variant: "success" }); }}>Copy version ID</DropdownMenu.Item>
                              {d.current && <DropdownMenu.Item icon={ArrowClockwiseIcon} onClick={() => actions.open("redeploy", { deployment: d })}>Redeploy</DropdownMenu.Item>}
                              {d.environment === "Production" && !d.current && (
                                <DropdownMenu.Item icon={ArrowUUpLeftIcon} onClick={() => actions.open("rollback", { project: d.project, target: d })}>Instant Rollback</DropdownMenu.Item>
                              )}
                              {d.environment === "Preview" && (
                                <DropdownMenu.Item icon={RocketLaunchIcon} onClick={() => actions.open("promote", { deployment: d })}>Promote to Production</DropdownMenu.Item>
                              )}
                            </DropdownMenu.Content>
                          </DropdownMenu>
                        </div>
                      </div>
                      </li>
                    ))}
                  </ul>
                );
              }}
            </Skeleton>
          )}
        </LayerCard.Primary>
      </LayerCard>
      <div className="mt-4 flex justify-end">
        <Skeleton loading={!rows && !depsQ.error}>
          <Pagination page={page} setPage={setPage} perPage={PER_PAGE} totalCount={rows?.length ?? 0} />
        </Skeleton>
      </div>
    </Page>
  );
}
