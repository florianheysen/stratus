import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Button, DropdownMenu, Empty, LayerCard, Select, Tooltip, useKumoToastManager } from "@cloudflare/kumo";
import { useQueryClient } from "@tanstack/react-query";
import { Skeleton } from "skullet/react";
import { useActions } from "../components/actions";
import { ConsequenceList, useConfirm } from "../components/dialogs";
import {
  ArrowClockwiseIcon,
  ArrowUpRightIcon,
  ChartLineUpIcon,
  CopyIcon,
  CubeIcon,
  DatabaseIcon,
  DotsThreeIcon,
  PushPinIcon,
  PushPinSlashIcon,
  GlobeIcon,
  InfoIcon,
  PlusIcon,
  CalendarBlankIcon,
  UsersIcon,
} from "@phosphor-icons/react";
import { cf } from "../lib/cf";
import { usePinned } from "../lib/pins";
import { useAnalytics, useDomains, useProjects, useSubdomain, useTeam, type Project } from "../lib/data";
import { CopyField } from "../components/dialogs";
import { SAMPLE_PROJECTS } from "../lib/samples";
import { ErrorState, KeyValue, Page, PageTitle, Panel, ProjectIcon, StatusDot, Toolbar, WithRail, fmt } from "../components/ui";

export function AddNewMenu({ compact }: { compact?: boolean }) {
  const navigate = useNavigate();
  const actions = useActions();
  const { team } = useParams();
  const trigger = compact ? (
    <Button size="xs" variant="ghost" shape="square" icon={PlusIcon} aria-label="Add new" />
  ) : (
    <Button variant="primary" icon={PlusIcon}>Create project</Button>
  );
  return (
    <DropdownMenu>
      <DropdownMenu.Trigger render={trigger} />
      <DropdownMenu.Content className="min-w-48">
        <DropdownMenu.Item icon={CubeIcon} onClick={() => navigate(`/new?account=${team ?? ""}`)}>Project</DropdownMenu.Item>
        <DropdownMenu.Item icon={GlobeIcon} onClick={() => actions.open("addDomain")}>Domain</DropdownMenu.Item>
        <DropdownMenu.Item icon={DatabaseIcon} onClick={() => actions.open("createStore")}>Database</DropdownMenu.Item>
        <DropdownMenu.Item icon={UsersIcon} onClick={() => actions.open("createTeam")}>Account</DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu>
  );
}

const FREE_DAILY = 100_000;

export function ProjectsPage() {
  const { team: teamId } = useParams();
  const teamQ = useTeam();
  const team = teamQ.team;
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("modified");
  const projectsQ = useProjects();
  const domains = useDomains().data ?? [];
  const sub = useSubdomain().data;
  const usage = useAnalytics(1);
  const usageLoading = !usage.data && !usage.error;
  const projectCount = projectsQ.data?.length;

  const rows = useMemo(() => {
    if (!projectsQ.data) return undefined;
    const list = projectsQ.data.filter((p) => p.name.includes(q.toLowerCase()));
    return sort === "name" ? [...list].sort((a, b) => a.name.localeCompare(b.name)) : sort === "requests" ? [...list].sort((a, b) => (b.requests24h ?? 0) - (a.requests24h ?? 0)) : list;
  }, [projectsQ.data, q, sort]);

  const t = usage.data?.total;
  const usageRows = [
    { label: "Requests today", value: t?.requests ?? 0, max: FREE_DAILY },
    { label: "Errors today", value: t?.errors ?? 0, max: Math.max(1, t?.requests ?? 1) },
    { label: "Subrequests today", value: t?.subrequests ?? 0, max: FREE_DAILY * 5 },
  ];

  return (
    <Page wide>
      <WithRail
        rail={
          <>
            <LayerCard className="overflow-hidden">
              <LayerCard.Secondary className="flex items-center gap-1.5">
                <span className="text-[13px] font-medium text-kumo-strong">Usage</span>
                <Tooltip content="Workers free plan: 100,000 requests per day (UTC)" render={<InfoIcon size={13} className="text-kumo-subtle" />} />
                <span className="ml-auto text-xs text-kumo-subtle">Last 24 hours</span>
              </LayerCard.Secondary>
              <LayerCard.Primary className="p-0">
                <ul className="divide-y divide-kumo-hairline">
                  {usageRows.map((u) => (
                    <li key={u.label} className="flex items-center gap-3 px-4 py-2.5 text-[13px]">
                      <Ring pct={u.value / u.max} />
                      <span className="flex-1 text-kumo-default">{u.label}</span>
                      <Skeleton loading={usageLoading}>
                        <span className="text-xs text-kumo-subtle tabular-nums">{fmt(u.value)}</span>
                      </Skeleton>
                    </li>
                  ))}
                  <li className="flex items-center gap-3 px-4 py-2.5 text-[13px]">
                    <Ring pct={Math.min(1, (projectCount ?? 0) / 100)} />
                    <span className="flex-1 text-kumo-default">Workers</span>
                    <Skeleton loading={projectCount == null && !projectsQ.error}>
                      <span className="text-xs text-kumo-subtle tabular-nums">{projectCount ?? "—"}</span>
                    </Skeleton>
                  </li>
                </ul>
                <Link to={`/${teamId}/usage`} className="block border-t border-kumo-hairline px-4 py-2.5 text-[13px] text-kumo-link hover:bg-kumo-tint">View usage details</Link>
              </LayerCard.Primary>
            </LayerCard>
            <Panel title="Account details">
              <KeyValue
                rows={[
                  ["Account ID", <CopyField value={teamId ?? ""} className="min-w-0" />],
                  ["workers.dev", <Skeleton loading={sub === undefined}><span className="font-mono text-xs">{sub ? `${sub}.workers.dev` : "Not set up"}</span></Skeleton>],
                  ["Name", <Skeleton loading={teamQ.isPending}>{team?.name ?? "—"}</Skeleton>],
                ]}
              />
            </Panel>
          </>
        }
      >
        <PageTitle title="Projects" docs="https://developers.cloudflare.com/workers/" description="Every Worker in this Cloudflare account." actions={<AddNewMenu />} />

        <Toolbar value={q} onChange={setQ} placeholder="Search projects">
          <div>
            <Select size="sm" className="w-full border-0 shadow-none ring-0 sm:w-40" value={sort} onValueChange={(v) => setSort(String(v))} items={{ modified: "Last modified", name: "Name", requests: "Most requests" }} />
          </div>
          <button className="max-w-11 justify-center px-3 text-kumo-subtle hover:bg-kumo-tint hover:text-kumo-default disabled:opacity-60" aria-label="Refresh" disabled={projectsQ.isFetching} onClick={() => projectsQ.refetch()}>
            <ArrowClockwiseIcon className={projectsQ.isFetching ? "animate-spin" : undefined} />
          </button>
        </Toolbar>

        {projectsQ.error ? (
          <ErrorState error={projectsQ.error} onRetry={() => projectsQ.refetch()} />
        ) : (
          <Skeleton id="projects:list" data={rows} sample={SAMPLE_PROJECTS}>
            {(rows) =>
              rows.length === 0 ? (
                <LayerCard>
                  <LayerCard.Primary>
                    <Empty
                      icon={<CubeIcon size={40} className="text-kumo-inactive" />}
                      title={q ? "No projects found" : "No Workers yet"}
                      description={q ? `Nothing matches “${q}”.` : "Create your first project to deploy it on Cloudflare's network."}
                      contents={q ? <Button onClick={() => setQ("")}>Clear search</Button> : <Link to="/new"><Button variant="primary" icon={PlusIcon}>Create project</Button></Link>}
                    />
                  </LayerCard.Primary>
                </LayerCard>
              ) : (
                <ul className="flex flex-col gap-3">
                  {rows.map((p) => <ProjectRow key={p.id} p={p} team={teamId!} extraDomains={domains.filter((d) => d.project === p.name).map((d) => d.name)} />)}
                </ul>
              )
            }
          </Skeleton>
        )}
      </WithRail>
    </Page>
  );
}

function ProjectRow({ p, team, extraDomains }: { p: Project; team: string; extraDomains: string[] }) {
  const confirm = useConfirm();
  const toast = useKumoToastManager();
  const qc = useQueryClient();
  const primary = extraDomains[0] ?? p.domain;
  const pins = usePinned(team);
  const remove = () =>
    confirm({
      title: `Delete ${p.name}?`,
      description: "The Worker and all its versions are permanently deleted from your Cloudflare account.",
      danger: true,
      confirmLabel: "Delete project",
      typeToConfirm: p.name,
      body: <ConsequenceList items={["All versions and deployments", <><span className="font-mono">{primary}</span> stops serving</>, "Variables, secrets and bindings (the bound databases are kept)"]} />,
      onConfirm: async () => {
        await cf(`/accounts/${team}/workers/scripts/${p.name}`, { method: "DELETE", query: { force: true } });
        await qc.invalidateQueries({ queryKey: [team] });
      },
      success: { title: "Project deleted", description: `${p.name} was removed from your account.` },
    });
  return (
    <li>
      <LayerCard className="overflow-hidden transition-shadow hover:shadow-md">
        <LayerCard.Primary className="relative flex-row! items-center gap-3 py-3.5 pr-2 pl-4 sm:px-4 sm:py-3">
          <ProjectIcon name={p.name} size={28} />
          <div className="min-w-0 flex-1">
            <Link to={`/${team}/${p.name}`} className="text-[14px] font-medium text-kumo-strong after:absolute after:inset-0">
              {p.name}
            </Link>
            <div className="truncate text-[13px] text-kumo-subtle">
              <span className="underline decoration-kumo-hairline underline-offset-2">{primary}</span>
              {extraDomains.length > 0 && <span className="hidden sm:inline"> + {extraDomains.length} other domain{extraDomains.length > 1 ? "s" : ""}</span>}
              <span className="sm:hidden"> · {p.updated}</span>
            </div>
          </div>
          <StatusDot state={p.status} />
          <span className="hidden w-20 text-right text-[13px] text-kumo-subtle sm:block">{p.updated}</span>
          <div className="relative z-10">
            <DropdownMenu>
              <DropdownMenu.Trigger render={<Button size="sm" variant="ghost" shape="square" icon={DotsThreeIcon} aria-label={`${p.name} actions`} />} />
              <DropdownMenu.Content>
                <DropdownMenu.LinkItem href={`/${team}/${p.name}`}>Open project</DropdownMenu.LinkItem>
                <DropdownMenu.LinkItem href={`/${team}/${p.name}/settings`}>Settings</DropdownMenu.LinkItem>
                <DropdownMenu.Item icon={pins.isPinned(p.name) ? PushPinSlashIcon : PushPinIcon} onClick={() => pins.toggle(p.name)}>
                  {pins.isPinned(p.name) ? "Unpin from sidebar" : "Pin to sidebar"}
                </DropdownMenu.Item>
                <DropdownMenu.Item icon={CopyIcon} onClick={() => { navigator.clipboard?.writeText(`https://${primary}`); toast.add({ title: "URL copied", description: `https://${primary}`, variant: "info" }); }}>Copy URL</DropdownMenu.Item>
                <DropdownMenu.Separator />
                <DropdownMenu.Item variant="danger" onClick={remove}>Delete</DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu>
          </div>
        </LayerCard.Primary>
        <LayerCard.Secondary className="flex items-center gap-3 text-[13px] text-kumo-subtle sm:gap-4">
          <Link to={`/${team}/${p.name}/deployments`} className="flex items-center gap-1 hover:text-kumo-default">
            View deployments <ArrowUpRightIcon size={12} />
          </Link>
          <span className="hidden min-w-0 truncate md:block">· {p.handlers.length ? p.handlers.join(", ") : "no handlers"}{p.hasAssets ? " · static assets" : ""}</span>
          <span className="ml-auto flex items-center gap-1.5 tabular-nums"><ChartLineUpIcon /> {p.requests24h == null ? "—" : fmt(p.requests24h)} <span className="hidden sm:inline">requests</span></span>
          {p.compatibilityDate && <span className="hidden items-center gap-1.5 tabular-nums min-[380px]:flex"><CalendarBlankIcon /> {p.compatibilityDate}</span>}
        </LayerCard.Secondary>
      </LayerCard>
    </li>
  );
}

/** Circular usage indicator (Cloudflare usage rail). */
export function Ring({ pct }: { pct: number }) {
  const r = 6;
  const c = 2 * Math.PI * r;
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden className="-rotate-90">
      <circle cx="8" cy="8" r={r} fill="none" stroke="var(--color-kumo-hairline)" strokeWidth="2" />
      <circle cx="8" cy="8" r={r} fill="none" stroke="var(--color-kumo-brand)" strokeWidth="2" strokeDasharray={`${Math.max(0.06, Math.min(1, pct || 0)) * c} ${c}`} strokeLinecap="round" />
    </svg>
  );
}
