import { useEffect, useLayoutEffect, useRef, useState, type ComponentType } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { Badge, DropdownMenu, cn } from "@cloudflare/kumo";
import { Skeleton } from "skullet/react";
import {
  BookOpenIcon,
  CaretRightIcon,
  CaretUpDownIcon,
  CheckIcon,
  LifebuoyIcon,
  ListIcon,
  MagnifyingGlassIcon,
  MoonIcon,
  PlusIcon,
  SignOutIcon,
  SunIcon,
  TerminalWindowIcon,
  UserIcon,
  XIcon,
} from "@phosphor-icons/react";
import { useMe, useProjects, useTeams } from "../lib/data";
import { usePinned } from "../lib/pins";
import { SAMPLE_PROJECTS, SAMPLE_TEAM } from "../lib/samples";
import { useActions } from "./actions";
import { Avatar, Logo, ProjectIcon } from "./ui";

type Icon = ComponentType<{ size?: number; className?: string }>;
export interface MobileNavItem {
  label: string;
  icon?: Icon;
  to: string;
  exact?: boolean;
  badge?: string;
}
export interface MobileNavSection {
  label?: string;
  items: MobileNavItem[];
}

function isActive(pathname: string, item: MobileNavItem) {
  return item.exact ? pathname === item.to : pathname === item.to || pathname.startsWith(item.to + "/");
}

/** The one item to highlight: the most specific match, so /settings/members lights Members, not Settings too. */
export function activeItem<T extends MobileNavItem>(pathname: string, items: T[]): T | undefined {
  return items.filter((i) => isActive(pathname, i)).sort((a, b) => b.to.length - a.to.length)[0];
}

/**
 * Mobile chrome (< lg): a 56px bar with team / project switchers, search and menu,
 * plus a swipeable row of section tabs underneath.
 */
export function MobileHeader({
  sections,
  onSearch,
  mode,
  onToggleMode,
}: {
  sections: MobileNavSection[];
  onSearch: () => void;
  mode: string;
  onToggleMode: () => void;
}) {
  const { team: teamSlug = "", project } = useParams();
  const teams = useTeams().data ?? [];
  const projects = useProjects().data ?? [];
  const team = useTeamName(teamSlug);
  const navigate = useNavigate();
  const actions = useActions();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  // Tabs: every destination of the current scope, minus the "back" link.
  const tabs = sections.flatMap((s) => s.items).filter((i) => i.label !== "All projects" && i.label !== "Recents" && i.label !== "Members");

  return (
    <>
      <header className="sticky top-0 z-10 border-b border-kumo-hairline bg-kumo-canvas/90 backdrop-blur-md lg:hidden">
        <div className="flex h-14 items-center gap-1 pr-2 pl-3">
          <Link to={`/${teamSlug}`} aria-label="Home" className="mr-1 shrink-0 rounded-md p-1 transition-transform duration-150 active:scale-95 outline-none focus-visible:ring-2 focus-visible:ring-kumo-focus/50">
            <Logo size={24} />
          </Link>
          <Slash />
          <DropdownMenu>
            <DropdownMenu.Trigger
              render={
                <button className="flex min-w-0 items-center gap-1.5 rounded-md px-1.5 py-1.5 text-[14px] font-medium text-kumo-strong transition-colors duration-150 hover:bg-kumo-tint active:bg-kumo-recessed active:duration-0 data-[popup-open]:bg-kumo-tint outline-none focus-visible:ring-2 focus-visible:ring-kumo-focus/50">
                  <Skeleton id="mobile:account" loading={team.loading} className="min-w-0">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <Avatar name={team.name} size={20} />
                      <span className={cn("truncate", project && "sr-only")}>{team.name}</span>
                    </span>
                  </Skeleton>
                  <CaretUpDownIcon size={12} className="shrink-0 text-kumo-subtle" />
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
          {project && (
            <>
              <Slash />
              <DropdownMenu>
                <DropdownMenu.Trigger
                  render={
                    <button className="flex min-w-0 items-center gap-1.5 rounded-md px-1.5 py-1.5 text-[14px] font-medium text-kumo-strong transition-colors duration-150 hover:bg-kumo-tint active:bg-kumo-recessed active:duration-0 data-[popup-open]:bg-kumo-tint outline-none focus-visible:ring-2 focus-visible:ring-kumo-focus/50">
                      <span className="truncate">{project}</span>
                      <CaretUpDownIcon size={12} className="shrink-0 text-kumo-subtle" />
                    </button>
                  }
                />
                <DropdownMenu.Content align="start" className="min-w-60">
                  <DropdownMenu.Group>
                    <DropdownMenu.Label>Projects</DropdownMenu.Label>
                    {projects.map((p) => (
                      <DropdownMenu.Item key={p.id} icon={<ProjectIcon name={p.name} size={16} />} onClick={() => navigate(`/${teamSlug}/${p.name}`)}>
                        <span className="flex-1">{p.name}</span>
                        {p.name === project && <CheckIcon />}
                      </DropdownMenu.Item>
                    ))}
                  </DropdownMenu.Group>
                  <DropdownMenu.Separator />
                  <DropdownMenu.Item icon={PlusIcon} onClick={() => navigate("/new")}>New project</DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu>
            </>
          )}
          <div className="ml-auto flex shrink-0 items-center">
            <IconButton label="Search" onClick={onSearch}><MagnifyingGlassIcon size={20} /></IconButton>
            <IconButton label="Open menu" onClick={() => setMenuOpen(true)}><ListIcon size={20} /></IconButton>
          </div>
        </div>
        <ScopeTabs tabs={tabs} pathname={pathname} />
      </header>
      <MobileMenu
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        sections={sections}
        onSearch={() => { setMenuOpen(false); onSearch(); }}
        mode={mode}
        onToggleMode={onToggleMode}
      />
    </>
  );
}

/** The current account's name, with a realistic stand-in while accounts load. */
export function useTeamName(slug: string) {
  const q = useTeams();
  const key = `account-name:${slug}`;
  const real = q.data?.find((t) => t.slug === slug)?.name;
  // The last name seen stands in while loading, so the skeleton has the real width.
  useEffect(() => { if (real) localStorage.setItem(key, real); }, [key, real]);
  const name = real ?? (q.isLoading ? localStorage.getItem(key) ?? SAMPLE_TEAM.name : "Account");
  return { name, loading: q.isLoading };
}

function Slash() {
  return <svg width="16" height="16" viewBox="0 0 16 16" className="shrink-0 text-kumo-line" aria-hidden><path d="M10.5 2.5 5.5 13.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" /></svg>;
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button aria-label={label} onClick={onClick} className="flex size-10 items-center justify-center rounded-lg text-kumo-default transition-colors duration-150 hover:bg-kumo-tint active:bg-kumo-recessed active:duration-0 outline-none focus-visible:ring-2 focus-visible:ring-kumo-focus/50">
      {children}
    </button>
  );
}

/** Horizontally scrolling tabs; the active one is kept in view and underlined. */
function ScopeTabs({ tabs, pathname }: { tabs: MobileNavItem[]; pathname: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ l: false, r: true });
  const [bar, setBar] = useState<{ x: number; w: number } | null>(null);
  const onScroll = () => {
    const el = ref.current;
    if (el) setEdges({ l: el.scrollLeft > 4, r: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  };
  const active = [...tabs].reverse().find((t) => isActive(pathname, t));
  useLayoutEffect(() => {
    const measure = () => {
      const label = ref.current?.querySelector<HTMLElement>('[aria-current="page"] [data-label]');
      const link = label?.parentElement;
      // Hidden on desktop (display: none) → nothing to measure.
      if (!label || !link || !label.offsetWidth) return setBar(null);
      setBar({ x: link.offsetLeft + label.offsetLeft, w: label.offsetWidth });
    };
    measure();
    // Re-measure when tab widths change (web font swap, resize).
    const ro = new ResizeObserver(measure);
    ref.current?.querySelectorAll("[data-label]").forEach((el) => ro.observe(el));
    document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, [pathname, tabs.length]);
  useEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>('[aria-current="page"]');
    el?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
    const t = setTimeout(onScroll, 400);
    return () => clearTimeout(t);
  }, [pathname]);
  return (
    <div className="relative">
      <nav ref={ref} onScroll={onScroll} aria-label="Sections" className="no-scrollbar relative flex h-11 snap-x scroll-px-2 items-stretch overflow-x-auto pr-8 pl-1">
        {tabs.map((t) => {
          const on = t === active;
          return (
            <Link
              key={t.to + t.label}
              to={t.to}
              aria-current={on ? "page" : undefined}
              className={cn(
                "group/tab relative flex shrink-0 snap-start items-center px-1 text-[14px] whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-kumo-focus/50 focus-visible:ring-inset",
                on ? "font-medium text-kumo-strong" : "text-kumo-subtle",
              )}
            >
              <span
                data-label
                className={cn(
                  "rounded-md px-2 py-1.5 transition-[background-color,color] duration-150 group-active/tab:duration-0",
                  !on && "group-hover/tab:bg-kumo-tint group-hover/tab:text-kumo-default group-active/tab:bg-kumo-recessed group-active/tab:text-kumo-strong",
                )}
              >
                {t.label}
              </span>
            </Link>
          );
        })}
        {/* Underline that slides to the active tab. */}
        {bar && (
          <span
            aria-hidden
            className="pointer-events-none absolute bottom-0 left-0 h-0.5 rounded-full bg-kumo-strong transition-[transform,width] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none"
            style={{ width: bar.w - 16, transform: `translateX(${bar.x + 8}px)` }}
          />
        )}
      </nav>
      {/* Edge fades hint that the row scrolls. */}
      <span className={cn("pointer-events-none absolute inset-y-0 left-0 w-6 bg-gradient-to-r from-kumo-canvas to-transparent transition-opacity", edges.l ? "opacity-100" : "opacity-0")} />
      <span className={cn("pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-kumo-canvas to-transparent transition-opacity", edges.r ? "opacity-100" : "opacity-0")} />
    </div>
  );
}

/** Full-screen menu sheet. */
function MobileMenu({
  open,
  onClose,
  sections,
  onSearch,
  mode,
  onToggleMode,
}: {
  open: boolean;
  onClose: () => void;
  sections: MobileNavSection[];
  onSearch: () => void;
  mode: string;
  onToggleMode: () => void;
}) {
  const { pathname } = useLocation();
  const me = useMe().data;
  const user = { name: me?.user.name || me?.user.email?.split("@")[0] || "You", email: me?.user.email ?? "" };
  const { team: teamSlug = "", project } = useParams();
  const projectsQ = useProjects();
  const { pinned } = usePinned(teamSlug);
  const projectCount = projectsQ.data?.length ?? (projectsQ.isLoading ? SAMPLE_PROJECTS.length : 0);
  const team = useTeamName(teamSlug);
  const actions = useActions();

  useEffect(() => { onClose(); }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Menu" className="animate-sheet fixed inset-0 z-40 flex flex-col bg-kumo-canvas lg:hidden">
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-kumo-hairline pr-2 pl-4">
        <Logo size={24} />
        <span className="text-[15px] font-semibold text-kumo-strong">Stratus</span>
        <button aria-label="Close menu" onClick={onClose} className="ml-auto flex size-10 items-center justify-center rounded-lg text-kumo-default transition-colors duration-150 hover:bg-kumo-tint active:bg-kumo-recessed active:duration-0 outline-none focus-visible:ring-2 focus-visible:ring-kumo-focus/50">
          <XIcon size={20} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-[max(24px,env(safe-area-inset-bottom))]">
        <button onClick={onSearch} className="flex h-11 w-full items-center gap-2.5 rounded-xl bg-kumo-base px-3.5 text-[15px] text-kumo-subtle ring-1 ring-kumo-hairline transition-colors duration-150 hover:ring-kumo-line active:bg-kumo-tint active:duration-0 outline-none focus-visible:ring-2 focus-visible:ring-kumo-focus/50">
          <MagnifyingGlassIcon size={18} /> Search…
        </button>

        <Link to={`/${teamSlug}/settings`} className="mt-4 flex items-center gap-3 rounded-xl bg-kumo-base p-3 ring-1 ring-kumo-hairline transition-colors duration-150 hover:bg-kumo-tint active:bg-kumo-recessed active:duration-0 outline-none focus-visible:ring-2 focus-visible:ring-kumo-focus/50">
          <Skeleton id="mobile:account-card" loading={team.loading || projectsQ.isLoading} className="min-w-0 flex-1">
            <div className="flex items-center gap-3">
              <Avatar name={team.name} size={36} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[15px] font-medium text-kumo-strong">{team.name}</div>
                <div className="text-[13px] text-kumo-subtle">{projectCount} project{projectCount === 1 ? "" : "s"}</div>
              </div>
            </div>
          </Skeleton>
          <CaretRightIcon size={14} className="text-kumo-inactive" />
        </Link>

        {(() => { const current = activeItem(pathname, sections.flatMap((s) => s.items)); return sections.map((s, i) => (
          <MenuGroup key={i} title={s.label}>
            {s.items.map((item) => (
              <MenuRow key={item.to + item.label} to={item.to} icon={item.icon} active={item === current} badge={item.badge}>
                {item.label}
              </MenuRow>
            ))}
          </MenuGroup>
        )); })()}

        {!project && pinned.length > 0 && (
          <MenuGroup title="Pinned projects">
            {pinned.map((name) => (
              <MenuRow key={name} to={`/${teamSlug}/${name}`} leading={<ProjectIcon name={name} size={20} />}>
                {name}
              </MenuRow>
            ))}
          </MenuGroup>
        )}

        <MenuGroup title="Preferences">
          <div className="flex h-12 items-center gap-3 px-3.5">
            {mode === "dark" ? <MoonIcon size={18} className="text-kumo-subtle" /> : <SunIcon size={18} className="text-kumo-subtle" />}
            <span className="flex-1 text-[15px] text-kumo-default">Theme</span>
            <div className="flex rounded-lg bg-kumo-recessed p-0.5 ring-1 ring-kumo-hairline">
              {(["light", "dark"] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => mode !== m && onToggleMode()}
                  aria-pressed={mode === m}
                  className={cn("h-8 rounded-md px-3 text-[13px] font-medium capitalize transition-[background-color,color,box-shadow] duration-150 outline-none focus-visible:ring-2 focus-visible:ring-kumo-focus/50", mode === m ? "bg-kumo-base text-kumo-strong shadow-xs ring-1 ring-kumo-line" : "text-kumo-subtle hover:text-kumo-default active:bg-kumo-base/60")}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </MenuGroup>

        <MenuGroup title="Account">
          <div className="flex items-center gap-3 px-3.5 py-3">
            <Avatar name={user.name} size={32} />
            <div className="min-w-0">
              <div className="truncate text-[15px] font-medium text-kumo-strong">{user.name}</div>
              <div className="truncate text-[13px] text-kumo-subtle">{user.email}</div>
            </div>
          </div>
          <MenuRow onClick={() => { onClose(); actions.open("account"); }} icon={UserIcon}>Account settings</MenuRow>
          <MenuRow to={`/${teamSlug}/settings/tokens`} icon={TerminalWindowIcon}>API tokens</MenuRow>
          <MenuRow onClick={() => { onClose(); actions.open("cli"); }} icon={TerminalWindowIcon}>CLI</MenuRow>
          <MenuRow href="https://developers.cloudflare.com/workers/" icon={BookOpenIcon}>Docs</MenuRow>
          <MenuRow onClick={() => { onClose(); actions.open("support"); }} icon={LifebuoyIcon}>Support</MenuRow>
          <MenuRow onClick={() => { onClose(); actions.logout(); }} icon={SignOutIcon} danger>Log out</MenuRow>
        </MenuGroup>

        <p className="mt-6 text-center text-xs text-kumo-inactive">© 2026 Stratus · Runs on Cloudflare</p>
      </div>
    </div>,
    document.body,
  );
}

function MenuGroup({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      {title && <h2 className="mb-2 px-1 text-[13px] font-medium text-kumo-subtle">{title}</h2>}
      <div className="divide-y divide-kumo-hairline overflow-hidden rounded-xl bg-kumo-base ring-1 ring-kumo-hairline">{children}</div>
    </section>
  );
}

function MenuRow({
  to,
  href,
  icon: Icon,
  leading,
  active,
  badge,
  danger,
  onClick,
  children,
}: {
  onClick?: () => void;
  to?: string;
  href?: string;
  icon?: Icon;
  leading?: React.ReactNode;
  active?: boolean;
  badge?: string;
  danger?: boolean;
  children: React.ReactNode;
}) {
  const inner = (
    <>
      {leading ?? (Icon && <Icon size={18} className={danger ? "text-kumo-danger" : active ? "text-kumo-strong" : "text-kumo-subtle"} />)}
      <span className={cn("flex-1 truncate text-[15px]", danger ? "text-kumo-danger" : active ? "font-medium text-kumo-strong" : "text-kumo-default")}>{children}</span>
      {badge && <Badge variant="beta">{badge}</Badge>}
      {active && <span aria-hidden className="absolute inset-y-2.5 left-0 w-[3px] rounded-r-full bg-kumo-brand" />}
      {!danger && <CaretRightIcon size={14} className={active ? "text-kumo-subtle" : "text-kumo-inactive"} />}
    </>
  );
  const cls = cn("relative flex h-12 items-center gap-3 px-3.5 transition-colors duration-150 hover:bg-kumo-tint active:bg-kumo-recessed active:duration-0 outline-none focus-visible:ring-2 focus-visible:ring-kumo-focus/50 focus-visible:ring-inset", active && "bg-kumo-tint");
  if (onClick) return <button type="button" onClick={onClick} className={cn(cls, "w-full text-left")}>{inner}</button>;
  return href ? (
    <a href={href} target="_blank" rel="noreferrer" className={cls}>{inner}</a>
  ) : (
    <Link to={to ?? "/"} aria-current={active ? "page" : undefined} className={cls}>{inner}</Link>
  );
}
