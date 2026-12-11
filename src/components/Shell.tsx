import { useEffect, useMemo, useState, type ComponentType } from "react";
import { Link, Outlet, useLocation, useNavigate, useParams } from "react-router";
import { Badge, Button, Dialog, DropdownMenu, Tooltip, cn } from "@cloudflare/kumo";
import { Skeleton } from "skullet/react";
import {
  ArrowLeftIcon,
  BellIcon,
  BookOpenIcon,
  CaretRightIcon,
  CaretUpDownIcon,
  ChartLineIcon,
  CheckIcon,
  ClockCounterClockwiseIcon,
  CubeIcon,
  DatabaseIcon,
  GaugeIcon,
  GearSixIcon,
  GlobeIcon,
  HouseIcon,
  LifebuoyIcon,
  ListBulletsIcon,
  MagnifyingGlassIcon,
  MoonIcon,
  PushPinSlashIcon,
  PlusIcon,
  RocketLaunchIcon,
  ShieldCheckIcon,
  SidebarSimpleIcon,
  SignOutIcon,
  SunIcon,
  TerminalWindowIcon,
  UserIcon,
  UsersIcon,
} from "@phosphor-icons/react";
import { useDeployments, useMe, useProjects, useTeams } from "../lib/data";
import { usePinned } from "../lib/pins";
import { ActionsProvider, useActions } from "./actions";
import { ConfirmProvider } from "./dialogs";
import { Avatar, Logo, ProjectIcon } from "./ui";
import { MobileHeader, useTeamName } from "./MobileNav";

type Icon = ComponentType<{ size?: number; className?: string }>;
interface NavItem {
  label: string;
  icon?: Icon;
  to: string;
  exact?: boolean;
  badge?: string;
}
interface NavSection {
  label?: string;
  items: NavItem[];
}

function useMode() {
  const [mode, setMode] = useState(() => document.documentElement.dataset.mode ?? "light");
  useEffect(() => {
    document.documentElement.dataset.mode = mode;
    localStorage.setItem("mode", mode);
  }, [mode]);
  return [mode, () => setMode((m) => (m === "dark" ? "light" : "dark"))] as const;
}

export function Shell() {
  return (
    <ConfirmProvider>
      <ActionsProvider>
        <ShellInner />
      </ActionsProvider>
    </ConfirmProvider>
  );
}

function ShellInner() {
  const { team: teamSlug = "", project } = useParams();
  const projectsQ = useProjects();
  const pins = usePinned(teamSlug);
  const { prune } = pins;
  useEffect(() => { if (projectsQ.data) prune(projectsQ.data.map((p) => p.name)); }, [projectsQ.data, prune]);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("sidebar") === "collapsed");
  const [searchOpen, setSearchOpen] = useState(false);
  const [mode, toggleMode] = useMode();

  useEffect(() => localStorage.setItem("sidebar", collapsed ? "collapsed" : "open"), [collapsed]);
  useEffect(() => { if (teamSlug) localStorage.setItem("account", teamSlug); }, [teamSlug]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const t = `/${teamSlug}`;
  const sections: NavSection[] = project
    ? [
        { items: [{ label: "All projects", icon: ArrowLeftIcon, to: t, exact: true }] },
        {
          label: project,
          items: [
            { label: "Overview", icon: HouseIcon, to: `${t}/${project}`, exact: true },
            { label: "Deployments", icon: RocketLaunchIcon, to: `${t}/${project}/deployments` },
            { label: "Analytics", icon: ChartLineIcon, to: `${t}/${project}/analytics` },
            { label: "Logs", icon: ListBulletsIcon, to: `${t}/${project}/logs` },
            { label: "Domains", icon: GlobeIcon, to: `${t}/${project}/domains` },
            { label: "Storage", icon: DatabaseIcon, to: `${t}/${project}/storage` },
            { label: "Settings", icon: GearSixIcon, to: `${t}/${project}/settings` },
          ],
        },
      ]
    : [
        {
          items: [
            { label: "Overview", icon: HouseIcon, to: t, exact: true },
            { label: "Recents", icon: ClockCounterClockwiseIcon, to: `${t}/recents` },
          ],
        },
        {
          label: "Build",
          items: [
            { label: "Projects", icon: CubeIcon, to: `${t}/projects` },
            { label: "Deployments", icon: RocketLaunchIcon, to: `${t}/deployments` },
            { label: "Storage", icon: DatabaseIcon, to: `${t}/storage` },
          ],
        },
        {
          label: "Observe",
          items: [
            { label: "Logs", icon: ListBulletsIcon, to: `${t}/logs` },
            { label: "Analytics", icon: ChartLineIcon, to: `${t}/analytics`, badge: "New" },
          ],
        },
        {
          label: "Connect",
          items: [
            { label: "Domains", icon: GlobeIcon, to: `${t}/domains` },
            { label: "Firewall", icon: ShieldCheckIcon, to: `${t}/firewall` },
          ],
        },
        {
          label: "Manage team",
          items: [
            { label: "Usage", icon: GaugeIcon, to: `${t}/usage` },
            { label: "Members", icon: UsersIcon, to: `${t}/settings/members` },
            { label: "Settings", icon: GearSixIcon, to: `${t}/settings` },
          ],
        },
      ];

  return (
    <div className="flex min-h-screen bg-kumo-canvas">
      <aside
        className={cn(
          "sticky top-0 z-20 hidden h-screen shrink-0 flex-col border-r lg:flex border-kumo-hairline bg-kumo-canvas transition-[width] duration-200",
          collapsed ? "w-[60px]" : "w-[260px]",
        )}
      >
        <TeamSwitcher teamSlug={teamSlug} collapsed={collapsed} />
        <div className="px-3 pb-2">
          <button
            onClick={() => setSearchOpen(true)}
            className={cn(
              "flex h-8 w-full items-center gap-2 rounded-lg border border-kumo-hairline bg-kumo-base text-[13px] text-kumo-subtle shadow-xs transition-colors duration-150 hover:border-kumo-line hover:text-kumo-default active:bg-kumo-tint active:duration-0 outline-none focus-visible:ring-2 focus-visible:ring-kumo-focus/50",
              collapsed ? "justify-center px-0" : "px-2.5",
            )}
            aria-label="Quick search"
          >
            <MagnifyingGlassIcon size={14} />
            {!collapsed && (
              <>
                <span className="flex-1 text-left">Quick search…</span>
                <kbd className="font-sans text-[11px] text-kumo-inactive">Ctrl K</kbd>
              </>
            )}
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="Main">
          {sections.map((s, i) => (
            <div key={i} className={cn(i > 0 && "mt-4")}>
              {s.label && !collapsed && <div className="truncate px-3 pb-1.5 text-xs font-medium text-kumo-subtle">{s.label}</div>}
              {s.label && collapsed && <div className="mx-3 mb-2 border-t border-kumo-hairline" />}
              <ul className="flex flex-col gap-0.5">
                {s.items.map((item) => (
                  <li key={item.to + item.label}>
                    <NavLink item={item} collapsed={collapsed} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {!project && !collapsed && (
            <div className="group/pins mt-4">
              <div className="px-3 pb-1.5 text-xs font-medium text-kumo-subtle">Pinned projects</div>
              {pins.pinned.length === 0 ? (
                <p className="truncate px-3 py-1 text-xs text-kumo-inactive opacity-0 transition-opacity duration-150 group-hover/pins:opacity-100">Pin from a project’s ⋯ menu</p>
              ) : (
                <ul className="flex flex-col gap-0.5">
                  {pins.pinned.map((name) => (
                    <li key={name} className="group relative">
                      <Link to={`${t}/${name}`} className="flex h-[34px] items-center gap-2.5 rounded-lg pr-9 pl-3 text-[13px] font-medium text-kumo-default transition-colors duration-150 hover:bg-kumo-tint hover:text-kumo-strong active:bg-kumo-recessed active:duration-0 outline-none focus-visible:ring-2 focus-visible:ring-kumo-focus/50">
                        <ProjectIcon name={name} size={16} />
                        <span className="truncate">{name}</span>
                      </Link>
                      <Tooltip
                        content="Unpin"
                        side="right"
                        render={
                          <button
                            aria-label={`Unpin ${name}`}
                            onClick={() => pins.toggle(name)}
                            className="absolute top-1/2 right-1.5 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-kumo-subtle opacity-0 transition-opacity duration-150 hover:bg-kumo-recessed hover:text-kumo-strong group-hover:opacity-100 focus-visible:opacity-100 outline-none focus-visible:ring-2 focus-visible:ring-kumo-focus/50"
                          >
                            <PushPinSlashIcon size={14} />
                          </button>
                        }
                      />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </nav>
        <div className="flex items-center gap-1 border-t border-kumo-hairline p-2">
          <Tooltip
            content={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            side="right"
            render={<Button size="sm" variant="ghost" shape="square" icon={SidebarSimpleIcon} aria-label="Toggle sidebar" onClick={() => setCollapsed(!collapsed)} />}
          />
          {!collapsed && (
            <a href="https://developers.cloudflare.com/workers/" target="_blank" rel="noreferrer" className="ml-auto flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-kumo-subtle transition-colors duration-150 hover:bg-kumo-tint hover:text-kumo-default active:bg-kumo-recessed outline-none focus-visible:ring-2 focus-visible:ring-kumo-focus/50">
              <BookOpenIcon size={14} /> Docs
            </a>
          )}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <MobileHeader sections={sections} onSearch={() => setSearchOpen(true)} mode={mode} onToggleMode={toggleMode} />
        <TopBar mode={mode} toggleMode={toggleMode} />
        <main className="min-w-0 flex-1">
          <Outlet />
        </main>
        <footer className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 border-t border-kumo-hairline px-6 py-5 pb-[max(20px,env(safe-area-inset-bottom))] text-xs text-kumo-subtle">
          {[
            ["Support", "https://developers.cloudflare.com/support/"],
            ["System Status", "https://www.cloudflarestatus.com/"],
            ["Changelog", "https://developers.cloudflare.com/changelog/"],
            ["Docs", "https://developers.cloudflare.com/workers/"],
          ].map(([l, href]) => (
            <a key={l} href={href} target="_blank" rel="noreferrer" className="hover:text-kumo-default">{l}</a>
          ))}
          <span>© 2026 Stratus</span>
        </footer>
      </div>

      <QuickSearch open={searchOpen} onOpenChange={setSearchOpen} teamSlug={teamSlug} />
    </div>
  );
}

function NavLink({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  const { pathname } = useLocation();
  const active = item.exact ? pathname === item.to : pathname === item.to || pathname.startsWith(item.to + "/");
  const Icon = item.icon;
  const link = (
    <Link
      to={item.to}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group/nav relative flex h-[34px] items-center gap-2.5 rounded-lg text-[13px] font-medium transition-[background-color,color,box-shadow] duration-150 ease-out active:duration-0 outline-none focus-visible:ring-2 focus-visible:ring-kumo-focus/50",
        collapsed ? "justify-center px-0" : "px-3",
        active
          ? "bg-kumo-recessed text-kumo-strong shadow-[inset_0_0_0_1px_var(--color-kumo-hairline)]"
          : "text-kumo-default hover:bg-kumo-tint hover:text-kumo-strong active:bg-kumo-recessed",
      )}
    >
      {active && !collapsed && <span aria-hidden className="absolute top-1/2 -left-3 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-kumo-brand" />}
      {Icon && <Icon size={16} className={cn("shrink-0 transition-colors duration-150", active ? "text-kumo-strong" : "text-kumo-subtle group-hover/nav:text-kumo-default")} />}
      {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
      {!collapsed && item.badge && <Badge variant="beta">{item.badge}</Badge>}
    </Link>
  );
  return collapsed ? <Tooltip content={item.label} side="right" render={link} /> : link;
}

function TeamSwitcher({ teamSlug, collapsed }: { teamSlug: string; collapsed: boolean }) {
  const navigate = useNavigate();
  const actions = useActions();
  const teams = useTeams().data ?? [];
  const team = useTeamName(teamSlug);
  return (
    <div className="flex h-[58px] shrink-0 items-center px-3">
      <DropdownMenu>
        <DropdownMenu.Trigger
          render={
            <button className={cn("flex w-full items-center gap-2.5 rounded-lg py-1.5 text-left transition-colors duration-150 hover:bg-kumo-tint active:bg-kumo-recessed active:duration-0 data-[popup-open]:bg-kumo-tint outline-none focus-visible:ring-2 focus-visible:ring-kumo-focus/50", collapsed ? "justify-center px-0" : "px-2")}>
              <Logo />
              {!collapsed && (
                <>
                  <Skeleton id="shell:account" loading={team.loading} className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-kumo-strong">{team.name}</span>
                  </Skeleton>
                  <CaretUpDownIcon size={14} className="shrink-0 text-kumo-subtle" />
                </>
              )}
            </button>
          }
        />
        <DropdownMenu.Content align="start" className="min-w-64">
          <DropdownMenu.Group>
            <DropdownMenu.Label>Accounts</DropdownMenu.Label>
            {teams.map((t) => (
              <DropdownMenu.Item key={t.slug} onClick={() => navigate(`/${t.slug}`)} icon={<Avatar name={t.name} size={18} />}>
                <span className="flex-1">{t.name}</span>
                <Badge variant={t.plan === "Enterprise" ? "blue" : "neutral"} className="mr-1">{t.plan}</Badge>
                {t.slug === teamSlug ? <CheckIcon /> : <span className="w-4" />}
              </DropdownMenu.Item>
            ))}
          </DropdownMenu.Group>
          <DropdownMenu.Separator />
          <DropdownMenu.Item icon={PlusIcon} onClick={() => actions.open("createTeam")}>Add account</DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu>
    </div>
  );
}

function TopBar({ mode, toggleMode }: { mode: string; toggleMode: () => void }) {
  const navigate = useNavigate();
  const actions = useActions();
  const { team = "" } = useParams();
  const me = useMe().data;
  const user = { name: me?.user.name || me?.user.email?.split("@")[0] || "You", email: me?.user.email ?? "" };
  return (
    <header className="sticky top-0 z-10 hidden h-[58px] shrink-0 items-center gap-2 bg-kumo-canvas/85 px-4 backdrop-blur lg:flex lg:px-6">
      <Crumbs />
      <div className="ml-auto flex items-center gap-1">
        <Button size="sm" variant="ghost" icon={TerminalWindowIcon} className="hidden md:inline-flex" onClick={() => actions.open("cli")}>CLI</Button>
        <Button size="sm" variant="ghost" icon={LifebuoyIcon} className="hidden md:inline-flex" onClick={() => actions.open("support")}>Support</Button>
        <Tooltip content="Notifications" render={<Button size="sm" variant="ghost" shape="square" icon={BellIcon} aria-label="Notifications" />} />
        <Tooltip
          content={mode === "dark" ? "Light mode" : "Dark mode"}
          render={<Button size="sm" variant="ghost" shape="square" icon={mode === "dark" ? SunIcon : MoonIcon} aria-label="Toggle theme" onClick={toggleMode} />}
        />
        <DropdownMenu>
          <DropdownMenu.Trigger render={<button aria-label="Account" className="ml-1 rounded-full ring-kumo-focus focus-visible:ring-2"><Avatar name={user.name} size={28} /></button>} />
          <DropdownMenu.Content className="min-w-60">
            <div className="flex items-center gap-3 px-2 py-2">
              <Avatar name={user.name} size={32} />
              <div className="min-w-0">
                <div className="truncate text-[13px] font-medium text-kumo-strong">{user.name}</div>
                <div className="truncate text-xs text-kumo-subtle">{user.email}</div>
              </div>
            </div>
            <DropdownMenu.Separator />
            <DropdownMenu.Item icon={HouseIcon} onClick={() => navigate("/")}>Dashboard</DropdownMenu.Item>
            <DropdownMenu.Item icon={UserIcon} onClick={() => actions.open("account")}>Account settings</DropdownMenu.Item>
            <DropdownMenu.Item icon={TerminalWindowIcon} onClick={() => navigate(`/${team}/settings/tokens`)}>API tokens</DropdownMenu.Item>
            <DropdownMenu.Separator />
            <DropdownMenu.Item icon={SignOutIcon} variant="danger" onClick={actions.logout}>Log out</DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu>
      </div>
    </header>
  );
}

/** Header breadcrumbs: Team › Project ⌄ › Environment ⌄ (mirrors "Workers & Pages › marketing › Production"). */
function Crumbs() {
  const { team = "", project, deployment } = useParams();
  const teamObj = useTeamName(team);
  const projects = useProjects().data ?? [];
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const page = pathname.split("/").filter(Boolean)[project ? 2 : 1];
  const pageLabel = pathname.startsWith("/new") ? "New project" : page ? page.replace(/-/g, " ").replace(/^\w/, (c) => c.toUpperCase()) : project ? undefined : "Overview";
  const sep = <CaretRightIcon size={12} className="shrink-0 text-kumo-inactive" />;

  return (
    <nav className="flex min-w-0 items-center gap-1.5 text-[13px]" aria-label="Breadcrumb">
      <Skeleton id="shell:breadcrumb-account" loading={teamObj.loading} className="min-w-0">
        <Link to={`/${team}`} className="flex items-center gap-1.5 truncate rounded-md px-1.5 py-1 text-kumo-subtle transition-colors duration-150 hover:bg-kumo-tint hover:text-kumo-strong active:bg-kumo-recessed active:duration-0 outline-none focus-visible:ring-2 focus-visible:ring-kumo-focus/50">
          <Avatar name={teamObj.name} size={16} /> {teamObj.name}
        </Link>
      </Skeleton>
      {project && (
        <>
          {sep}
          <DropdownMenu>
            <DropdownMenu.Trigger
              render={
                <button className="flex items-center gap-1 rounded-md px-1.5 py-1 font-medium text-kumo-strong transition-colors duration-150 hover:bg-kumo-tint active:bg-kumo-recessed active:duration-0 data-[popup-open]:bg-kumo-tint outline-none focus-visible:ring-2 focus-visible:ring-kumo-focus/50">
                  {project} <CaretUpDownIcon size={12} className="text-kumo-subtle" />
                </button>
              }
            />
            <DropdownMenu.Content align="start" className="min-w-56">
              <DropdownMenu.Group>
                <DropdownMenu.Label>Projects</DropdownMenu.Label>
                {projects.map((p) => (
                  <DropdownMenu.Item key={p.id} icon={<ProjectIcon name={p.name} size={16} />} onClick={() => navigate(`/${team}/${p.name}`)}>
                    <span className="flex-1">{p.name}</span>
                    {p.name === project && <CheckIcon />}
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.Group>
              <DropdownMenu.Separator />
              <DropdownMenu.Item icon={PlusIcon} onClick={() => navigate("/new")}>New project</DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu>
          {sep}
          <span className="flex items-center gap-1.5 rounded-md px-1.5 py-1 text-kumo-default">
            <GlobeIcon size={14} className="text-kumo-subtle" /> Production
          </span>
        </>
      )}
      {!project && pageLabel && (
        <>
          {sep}
          <span className="truncate font-medium text-kumo-strong">{pageLabel}</span>
        </>
      )}
      {deployment && (
        <>
          {sep}
          <span className="truncate font-mono text-xs text-kumo-strong">{deployment.slice(4, 13)}</span>
        </>
      )}
    </nav>
  );
}

/* ───────────────────────── Quick search (Ctrl K) ───────────────────────── */

function QuickSearch({ open, onOpenChange, teamSlug }: { open: boolean; onOpenChange: (o: boolean) => void; teamSlug: string }) {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [index, setIndex] = useState(0);
  const projects = useProjects().data ?? [];
  const deployments = useDeployments().data ?? [];

  const results = useMemo(() => {
    const t = `/${teamSlug}`;
    const all = [
      ...projects.map((p) => ({ group: "Projects", label: p.name, hint: p.domain, to: `${t}/${p.name}`, icon: <ProjectIcon name={p.name} size={18} /> })),
      ...deployments.slice(0, 6).map((d) => ({ group: "Deployments", label: d.url, hint: d.commitMessage, to: `${t}/${d.project}/deployments/${d.id}`, icon: <RocketLaunchIcon size={16} className="text-kumo-subtle" /> })),
      ...[
        ["Deployments", `${t}/deployments`],
        ["Logs", `${t}/logs`],
        ["Analytics", `${t}/analytics`],
        ["Domains", `${t}/domains`],
        ["Usage", `${t}/usage`],
        ["Team settings", `${t}/settings`],
        ["New project", "/new"],
      ].map(([label, to]) => ({ group: "Go to", label, hint: "", to, icon: <CaretRightIcon size={14} className="text-kumo-subtle" /> })),
    ];
    const s = q.toLowerCase();
    return all.filter((r) => !s || r.label.toLowerCase().includes(s) || r.hint.toLowerCase().includes(s)).slice(0, 12);
  }, [q, teamSlug, projects, deployments]);

  useEffect(() => setIndex(0), [q, open]);
  useEffect(() => {
    if (!open) setQ("");
  }, [open]);

  const go = (to: string) => {
    onOpenChange(false);
    navigate(to);
  };

  let lastGroup = "";
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog size="lg" className="overflow-hidden p-0">
        <Dialog.Title className="sr-only">Quick search</Dialog.Title>
        <div className="flex items-center gap-2 border-b border-kumo-hairline px-4">
          <MagnifyingGlassIcon className="text-kumo-subtle" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setIndex((i) => Math.min(i + 1, results.length - 1)); }
              if (e.key === "ArrowUp") { e.preventDefault(); setIndex((i) => Math.max(i - 1, 0)); }
              if (e.key === "Enter" && results[index]) go(results[index].to);
            }}
            placeholder="Search projects, deployments, pages…"
            className="h-12 flex-1 bg-transparent text-sm text-kumo-default outline-none placeholder:text-kumo-placeholder"
          />
          <kbd className="hidden rounded border border-kumo-hairline px-1.5 py-0.5 text-[11px] text-kumo-subtle sm:block">Esc</kbd>
        </div>
        <ul className="max-h-[60dvh] overflow-y-auto p-2 sm:max-h-[360px]" role="listbox">
          {results.length === 0 && <li className="px-3 py-8 text-center text-[13px] text-kumo-subtle">No results for “{q}”</li>}
          {results.map((r, i) => {
            const header = r.group !== lastGroup ? r.group : null;
            lastGroup = r.group;
            return (
              <li key={r.group + r.label}>
                {header && <div className="px-2 pt-2 pb-1 text-xs font-medium text-kumo-subtle">{header}</div>}
                <button
                  role="option"
                  aria-selected={i === index}
                  onMouseEnter={() => setIndex(i)}
                  onClick={() => go(r.to)}
                  className={cn("flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left sm:py-2", i === index && "bg-kumo-tint")}
                >
                  <span className="flex w-5 justify-center">{r.icon}</span>
                  <span className="truncate text-[13px] font-medium text-kumo-strong">{r.label}</span>
                  {r.hint && <span className="truncate text-xs text-kumo-subtle">{r.hint}</span>}
                </button>
              </li>
            );
          })}
        </ul>
        <div className="hidden items-center gap-4 border-t border-kumo-hairline bg-kumo-elevated px-4 py-2 text-[11px] text-kumo-subtle sm:flex">
          <span>↑↓ Navigate</span>
          <span>↵ Open</span>
          <span className="ml-auto">Stratus</span>
        </div>
      </Dialog>
    </Dialog.Root>
  );
}
