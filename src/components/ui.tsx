import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { Link, useParams } from "react-router";
import { Badge, LayerCard, Loader, cn } from "@cloudflare/kumo";
import { ArrowRightIcon, ArrowUpRightIcon, GitBranchIcon, GitCommitIcon, GithubLogoIcon, GlobeIcon } from "@phosphor-icons/react";
import { stateBadge, type DeploymentState, type Framework } from "../data/types";
import { compact } from "../lib/cf";

/* ───────────────────────── Brand ───────────────────────── */

export function Logo({ size = 22 }: { size?: number }) {
  return (
    <img src="/logo.svg" width={size} height={size} alt="" aria-hidden draggable={false} className="shrink-0 select-none" />
  );
}

const hues = [24, 200, 140, 280, 340, 50];
export function Avatar({ name, size = 24, className }: { name: string; size?: number; className?: string }) {
  const h = hues[name.charCodeAt(0) % hues.length];
  return (
    <span
      className={cn("inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold text-white", className)}
      style={{ width: size, height: size, fontSize: Math.max(9, size * 0.42), background: `linear-gradient(135deg, hsl(${h} 75% 58%), hsl(${h + 35} 75% 45%))` }}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

const fwColor: Record<Framework, string> = {
  "Next.js": "#0a0a0a",
  Astro: "#ff5d01",
  Vite: "#646cff",
  Remix: "#3992ff",
  SvelteKit: "#ff3e00",
  Nuxt: "#00c16a",
  Hono: "#e36002",
  Worker: "#f6821f",
};
export function FrameworkIcon({ framework, size = 32 }: { framework: Framework; size?: number }) {
  return (
    <span
      title={framework}
      className="inline-flex shrink-0 items-center justify-center rounded-lg font-semibold text-white ring-1 ring-black/5"
      style={{ width: size, height: size, background: fwColor[framework], fontSize: size * 0.42 }}
    >
      {framework[0]}
    </span>
  );
}

/**
 * Project icon: the site's favicon, like a browser tab, fetched and cached by the Worker.
 * Until it loads, and for Workers without a site or an icon, a stand-in shows: the Worker mark for projects,
 * or a globe (the browsers' default) where the icon stands for a domain (`fallback="globe"`).
 * `plain` draws the letter tile instead, for things that aren't deployed projects (templates).
 */
export function ProjectIcon({ name, size = 32, plain = false, fallback = "worker" }: { name: string; size?: number; plain?: boolean; fallback?: "worker" | "globe" }) {
  const acc = useParams().team ?? "";
  // Skeleton sample rows ("sample-project-…") aren't real Workers: no request for them.
  const src = !plain && /^[a-f0-9]{32}$/.test(acc) && name && !name.startsWith("sample-project") ? `/api/favicon?${new URLSearchParams({ acc, name, v: "2" })}` : undefined;
  const [state, setState] = useState<"loading" | "ready" | "none">(src && loadedIcons.has(src) ? "ready" : "loading");
  if (plain) return <LetterTile name={name} size={size} />;
  return (
    <span title={name} className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      {state !== "ready" && (fallback === "globe" ? <GlobeIcon size={size} weight="regular" className="text-kumo-subtle" aria-hidden /> : <WorkerMark size={size} />)}
      {src && state !== "none" && (
        <img
          key={src}
          src={src}
          alt=""
          width={size}
          height={size}
          draggable={false}
          onLoad={() => { loadedIcons.add(src); setState("ready"); }}
          onError={() => setState("none")}
          className={cn("absolute inset-0 h-full w-full select-none rounded-[3px] object-contain", state !== "ready" && "opacity-0")}
        />
      )}
    </span>
  );
}
/** Default project icon: the Workers mark, outlined in the text colour (as in Cloudflare's dashboard). */
function WorkerMark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.25} strokeLinejoin="round" aria-hidden className="shrink-0 text-kumo-subtle">
      <path d="M8.6 4.5h2.9L7.2 12l4.3 7.5H8.6L4.3 12z" />
      <path d="M12.4 4.5h2.9l4.4 7.5-4.4 7.5h-2.9l4.3-7.5z" />
      <path d="M10.1 7l2.9 5-2.9 5" />
    </svg>
  );
}
/** Icons already loaded in this tab: draw them at once, without the globe flashing first. */
const loadedIcons = new Set<string>();

function LetterTile({ name, size }: { name: string; size: number }) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return (
    <span
      title={name}
      className="inline-flex shrink-0 items-center justify-center rounded-lg font-semibold text-white ring-1 ring-black/5"
      style={{ width: size, height: size, fontSize: size * 0.42, background: `linear-gradient(135deg, hsl(${h} 70% 55%), hsl(${(h + 30) % 360} 70% 42%))` }}
    >
      {name[0]?.toUpperCase()}
    </span>
  );
}

/* ───────────────────────── Status ───────────────────────── */

export function StatusBadge({ state }: { state: DeploymentState }) {
  return (
    <Badge variant={stateBadge[state]} appearance="dot">
      {state}
    </Badge>
  );
}

/** Small status dot used inside dense rows (Cloudflare's "● Ready"). */
export function StatusDot({ state, label = true }: { state: DeploymentState; label?: boolean }) {
  const color = { Ready: "bg-kumo-success", Building: "bg-kumo-warning animate-pulse", Error: "bg-kumo-danger", Queued: "bg-kumo-inactive", Canceled: "bg-kumo-inactive" }[state];
  return (
    <span className="inline-flex items-center gap-2 text-[13px] text-kumo-default">
      <span className={cn("size-2 shrink-0 rounded-full", color)} aria-label={label ? undefined : state} role={label ? undefined : "img"} />
      {label && state}
    </span>
  );
}

/* ───────────────────────── Layout ───────────────────────── */

/** Page container — content sits on the canvas, cards are white. */
export function Page({ children, className, wide }: { children: ReactNode; className?: string; wide?: boolean }) {
  return <div className={cn("animate-in mx-auto w-full px-4 pt-5 pb-12 sm:px-6 lg:px-8 lg:pt-6 lg:pb-16", wide ? "max-w-[1440px]" : "max-w-[1200px]", className)}>{children}</div>;
}

/** Cloudflare-style page title: H1 + "View docs" pill + description, actions on the right. */
export function PageTitle({ title, description, docs, actions }: { title: ReactNode; description?: ReactNode; docs?: string; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3 lg:mb-6 lg:gap-4">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-[20px] font-semibold lg:text-[22px] tracking-[-0.01em] text-kumo-strong">{title}</h1>
          {docs && (
            <a
              href={docs}
              target="_blank"
              rel="noreferrer"
              className="rounded-full border border-kumo-hairline bg-kumo-base px-2 py-0.5 text-xs font-medium text-kumo-default hover:bg-kumo-tint"
            >
              View docs
            </a>
          )}
        </div>
        {description && <p className="mt-1 text-[14px] text-kumo-subtle lg:text-[13px]">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Two columns: main + 340px right rail (Workers & Pages layout). */
export function WithRail({ children, rail }: { children: ReactNode; rail: ReactNode }) {
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0">{children}</div>
      <aside className="flex flex-col gap-4 xl:sticky xl:top-[74px]">{rail}</aside>
    </div>
  );
}

/** Card with a gray header strip: title, optional pill and → link (Cloudflare "Metrics · Last 24 hours →"). */
export function Panel({
  title,
  pill,
  to,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title: ReactNode;
  pill?: ReactNode;
  to?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <LayerCard className={cn("overflow-hidden", className)}>
      <LayerCard.Secondary className="flex min-h-14 items-center gap-2">
        <span className="text-[13px] font-medium text-kumo-strong">{title}</span>
        {pill && <span className="rounded-md bg-kumo-recessed px-1.5 py-0.5 text-xs text-kumo-subtle ring-1 ring-kumo-hairline">{pill}</span>}
        <span className="ml-auto flex items-center gap-1">
          {actions}
          {to && (
            <Link to={to} aria-label={`Open ${typeof title === "string" ? title : ""}`} className="-mr-2 flex size-9 items-center justify-center rounded-md text-kumo-subtle hover:bg-kumo-tint hover:text-kumo-default lg:mr-0 lg:size-auto lg:p-1">
              <ArrowRightIcon />
            </Link>
          )}
        </span>
      </LayerCard.Secondary>
      <LayerCard.Primary className={cn("p-0", bodyClassName)}>{children}</LayerCard.Primary>
    </LayerCard>
  );
}

/** Label / value rows used in rail cards ("Account ID   94c4…"). */
export function KeyValue({ rows }: { rows: [ReactNode, ReactNode][] }) {
  return (
    <dl className="divide-y divide-kumo-hairline text-[13px]">
      {rows.map(([k, v], i) => (
        <div key={i} className="flex items-center justify-between gap-4 px-4 py-2.5">
          <dt className="shrink-0 text-kumo-subtle">{k}</dt>
          <dd className="min-w-0 truncate text-right text-kumo-default">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Segmented tab strip rendered as links (Cloudflare worker detail tabs). */
export function NavTabs({ items, active }: { items: { label: string; to: string; key: string }[]; active: string }) {
  return (
    <nav className="inline-flex h-9 items-center gap-0.5 rounded-lg bg-kumo-recessed p-0.5 ring-1 ring-kumo-hairline" aria-label="Sections">
      {items.map((t) => (
        <Link
          key={t.key}
          to={t.to}
          aria-current={active === t.key ? "page" : undefined}
          className={cn(
            "flex h-8 items-center rounded-md px-2.5 text-[13px] font-medium transition-[background-color,color,box-shadow] duration-150 ease-out active:duration-0 outline-none focus-visible:ring-2 focus-visible:ring-kumo-focus/50",
            active === t.key
              ? "bg-kumo-base text-kumo-strong shadow-xs ring-1 ring-kumo-line"
              : "text-kumo-subtle hover:bg-kumo-base/60 hover:text-kumo-default active:bg-kumo-base active:text-kumo-strong",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

export function GitMeta({ branch, commit, message, repo, compact }: { branch: string; commit?: string; message?: string; repo?: string; compact?: boolean }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1 text-[13px] text-kumo-subtle", compact && "gap-0.5")}>
      {repo && (
        <span className="flex items-center gap-1.5">
          <GithubLogoIcon className="shrink-0" /> <span className="truncate">{repo}</span>
        </span>
      )}
      <span className="flex items-center gap-1.5">
        <GitBranchIcon className="shrink-0" /> <span className="truncate font-mono text-xs">{branch}</span>
      </span>
      {message && (
        <span className="flex min-w-0 items-center gap-1.5">
          <GitCommitIcon className="shrink-0" />
          {commit && <span className="font-mono text-xs">{commit}</span>}
          <span className="truncate text-kumo-default">{message}</span>
        </span>
      )}
    </div>
  );
}

export function ExternalLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={cn("inline-flex items-center gap-1 text-kumo-default hover:underline", className)}>
      {children} <ArrowUpRightIcon className="shrink-0 text-kumo-subtle" size={12} />
    </a>
  );
}

/** Metric tile: label, big number, delta and an area sparkline at the bottom (Cloudflare "Invocations 11.03k ↗ 42.9%"). */
export function Metric({ label, value, delta, data, color = "var(--color-kumo-brand)", lowerIsBetter }: { label: string; value: string; delta?: string; data: number[]; color?: string; lowerIsBetter?: boolean }) {
  const down = delta?.startsWith("-");
  const good = lowerIsBetter ? down : !down;
  return (
    <div className="flex min-w-0 flex-col">
      <div className="px-4 pt-3 text-xs text-kumo-subtle">{label}</div>
      <div className="flex flex-wrap items-baseline gap-x-2 px-4 pt-0.5">
        <span className="text-[20px] font-semibold sm:text-[22px] tracking-tight text-kumo-strong tabular-nums">{value}</span>
        {delta && <span className={cn("text-xs font-medium", good ? "text-kumo-success" : "text-kumo-danger")}>{down ? "↘" : "↗"} {delta.replace("-", "")}</span>}
      </div>
      <Spark data={data} color={color} />
    </div>
  );
}

export function Spark({ data, color = "var(--color-kumo-brand)", height = 44 }: { data: number[]; color?: string; height?: number }) {
  const w = 300;
  const max = Math.max(...data) * 1.1 || 1;
  const pts = data.map((v, i) => [(i / (data.length - 1)) * w, height - (v / max) * height] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const id = `g${Math.round(data[0] * 1000)}${data.length}`;
  return (
    <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" className="mt-2 block w-full" style={{ height }} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.22" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${w},${height} L0,${height} Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Bigger area chart with gridlines for Analytics. */
export function AreaChart({ data, labels, height = 220 }: { data: number[]; labels: string[]; height?: number }) {
  const w = 800;
  const peak = Math.max(0, ...data);
  const step = peak > 5000 ? 500 : peak > 50 ? 10 : 1;
  const max = Math.max(step, Math.ceil((peak * 1.15) / step) * step);
  const pts = data.map((v, i) => [(i / (data.length - 1)) * w, height - (v / max) * height] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  return (
    <div className="relative pl-10">
      <div className="pointer-events-none absolute inset-y-0 left-0 flex w-10 flex-col justify-between pb-6 text-[11px] text-kumo-subtle tabular-nums">
        {[...ticks].reverse().map((t) => (
          <span key={t}>{compact(max * t)}</span>
        ))}
      </div>
      <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" className="block w-full" style={{ height }} aria-hidden>
        <defs>
          <linearGradient id="area-main" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--color-kumo-brand)" stopOpacity="0.2" />
            <stop offset="1" stopColor="var(--color-kumo-brand)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <line key={t} x1="0" x2={w} y1={height * t} y2={height * t} stroke="var(--color-kumo-hairline)" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
        ))}
        <path d={`${line} L${w},${height} L0,${height} Z`} fill="url(#area-main)" />
        <path d={line} fill="none" stroke="var(--color-kumo-brand)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="mt-2 flex justify-between text-[11px] text-kumo-subtle">
        {labels.map((l, i) => (
          <span key={i}>{l}</span>
        ))}
      </div>
    </div>
  );
}

/** Settings section (Cloudflare worker settings): H2 + optional switcher + action, then a card. */
export function Section({ id, title, description, toolbar, action, children, danger }: { id?: string; title: string; description?: ReactNode; toolbar?: ReactNode; action?: ReactNode; children: ReactNode; danger?: boolean }) {
  return (
    <section id={id} className="scroll-mt-40 lg:scroll-mt-32">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h2 className={cn("text-base font-medium", danger ? "text-kumo-danger" : "text-kumo-strong")}>{title}</h2>
        {toolbar}
        {action && <div className="ml-auto">{action}</div>}
      </div>
      {description && <p className="-mt-1 mb-3 text-[13px] text-kumo-subtle">{description}</p>}
      <LayerCard className={cn("overflow-hidden", danger && "ring-kumo-danger/40")}>
        <LayerCard.Primary className="p-0">{children}</LayerCard.Primary>
      </LayerCard>
    </section>
  );
}

/** Row inside a settings card: label + description on the left, control on the right. */
export function SettingRow({ label, description, children }: { label: ReactNode; description?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b border-kumo-hairline px-4 py-3.5 last:border-b-0 sm:px-5 sm:py-3">
      <div className="min-w-0 max-w-xl flex-1 basis-[200px]">
        <div className="text-[13px] font-medium text-kumo-strong">{label}</div>
        {description && <div className="mt-0.5 text-[13px] text-kumo-subtle">{description}</div>}
      </div>
      {children && <div className="flex shrink-0 items-center gap-2 max-sm:has-[.w-64,.w-56]:w-full max-sm:[&_.w-56]:w-full max-sm:[&_.w-64]:w-full">{children}</div>}
    </div>
  );
}

/** Right-hand "on this page" navigation for long settings pages. */
export function OnThisPage({ items }: { items: { id: string; label: string; danger?: boolean }[] }) {
  const active = useActiveSection(items.map((i) => i.id));
  return (
    <nav className="hidden flex-col gap-0.5 border-l border-kumo-hairline xl:flex" aria-label="On this page">
      <div className="mb-1 pl-3 text-xs font-medium text-kumo-subtle">On this page</div>
      {items.map((i) => (
        <a
          key={i.id}
          href={`#${i.id}`}
          aria-current={active === i.id ? "location" : undefined}
          className={cn(
            "-ml-px rounded-r-md border-l py-1 pl-3 text-[13px] transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-kumo-focus/50",
            active === i.id ? "border-kumo-strong font-medium text-kumo-strong" : "border-transparent text-kumo-subtle hover:border-kumo-line hover:text-kumo-default",
            i.danger && (active === i.id ? "border-kumo-danger text-kumo-danger" : "text-kumo-danger hover:text-kumo-danger"),
          )}
        >
          {i.label}
        </a>
      ))}
    </nav>
  );
}

export function IconTile({ icon: Icon }: { icon: ComponentType<{ size?: number; className?: string }> }) {
  return (
    <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-kumo-recessed text-kumo-default ring-1 ring-kumo-hairline">
      <Icon size={16} />
    </span>
  );
}

export function fmt(n: number) {
  if (n >= 1_000_000) return `${+(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${+(n / 1_000).toFixed(1)}k`;
  return String(n);
}

export function wave(seed: number, n = 24, base = 40, amp = 30) {
  return Array.from({ length: n }, (_, i) => Math.max(2, base + amp * Math.sin(seed + i / 2.3) + amp * 0.6 * Math.sin(seed * 3 + i * 1.7) + (i % 5 === 0 ? amp : 0)));
}

/**
 * Grouped toolbar (Cloudflare style): search | filters… in one 36px strip on desktop;
 * on mobile the search takes a full row and the filters share the row below.
 */
export function Toolbar({ value, onChange, placeholder, children, className }: { value: string; onChange: (v: string) => void; placeholder: string; children?: ReactNode; className?: string }) {
  return (
    <div className={cn("mb-4 flex flex-col overflow-hidden rounded-lg border border-kumo-hairline bg-kumo-base shadow-xs sm:h-9 sm:flex-row", className)}>
      <label className="flex h-11 min-w-0 flex-1 items-center gap-2 px-3 sm:h-auto">
        <svg width="14" height="14" viewBox="0 0 256 256" className="shrink-0 text-kumo-subtle" aria-hidden><path fill="currentColor" d="m229.66 218.34-50.07-50.06a88.11 88.11 0 1 0-11.31 11.31l50.06 50.07a8 8 0 0 0 11.32-11.32ZM40 112a72 72 0 1 1 72 72 72.08 72.08 0 0 1-72-72Z" /></svg>
        <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="h-full w-full min-w-0 bg-transparent text-[13px] outline-none placeholder:text-kumo-placeholder" />
      </label>
      {children && <div className="flex h-10 divide-x divide-kumo-hairline border-t border-kumo-hairline sm:h-auto sm:border-t-0 sm:border-l [&>*]:flex [&>*]:min-w-0 [&>*]:flex-1 [&>*]:items-center sm:[&>*]:flex-none">{children}</div>}
    </div>
  );
}

/** Which section is under the sticky header (shared by OnThisPage and JumpChips). */
function useActiveSection(ids: string[]) {
  const [active, setActive] = useState(ids[0]);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      // The last section whose top has passed under the sticky header wins.
      const line = window.innerWidth >= 1024 ? 140 : 180;
      let current = ids[0];
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= line) current = id;
      }
      // At the very bottom, the last section is the current one.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) current = ids[ids.length - 1];
      setActive(current);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); cancelAnimationFrame(frame); };
  }, [ids.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  return active;
}

/** Narrow-screen version of "On this page": a sticky, swipeable row of section chips. */
export function JumpChips({ items }: { items: { id: string; label: string; danger?: boolean }[] }) {
  const active = useActiveSection(items.map((i) => i.id));
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[aria-current="location"]')?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [active]);
  return (
    <nav ref={ref} aria-label="Sections" className="no-scrollbar sticky top-[101px] z-[4] -mx-4 -mb-4 -mt-1 flex gap-2 overflow-x-auto bg-kumo-canvas/90 px-4 py-2 backdrop-blur-md sm:-mx-6 sm:px-6 xl:hidden">
      {items.map((i) => {
        const on = active === i.id;
        return (
          <a
            key={i.id}
            href={`#${i.id}`}
            aria-current={on ? "location" : undefined}
            className={cn(
              "flex h-8 shrink-0 items-center rounded-full px-3 text-[13px] whitespace-nowrap ring-1 transition-[background-color,color,box-shadow] duration-200 active:scale-[0.97] active:duration-0 outline-none focus-visible:ring-2 focus-visible:ring-kumo-focus/50",
              on
                ? i.danger
                  ? "bg-kumo-danger/10 font-medium text-kumo-danger ring-kumo-danger/40"
                  : "bg-kumo-contrast font-medium text-kumo-inverse ring-kumo-contrast"
                : cn("ring-kumo-hairline hover:bg-kumo-tint active:bg-kumo-recessed", i.danger ? "text-kumo-danger" : "text-kumo-default"),
            )}
          >
            {i.label}
          </a>
        );
      })}
    </nav>
  );
}

/* ───────────────────────── Query states ───────────────────────── */

/**
 * A button label that keeps its width while busy: the label stays in place (invisible)
 * and the spinner sits on top, so the button never resizes.
 */
export function BusyLabel({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <span className="relative inline-grid place-items-center">
      <span className={cn("col-start-1 row-start-1 inline-flex items-center gap-1.5", busy && "invisible")}>{children}</span>
      {busy && <span className="col-start-1 row-start-1 inline-flex"><Loader size="sm" /></span>}
    </span>
  );
}

export function ErrorState({ error, onRetry, className }: { error: unknown; onRetry?: () => void; className?: string }) {
  const msg = error instanceof Error ? error.message : String(error);
  const scope = /scope|authentication error|not authorized|forbidden/i.test(msg);
  return (
    <div role="alert" className={cn("flex flex-col items-center gap-2 rounded-lg bg-kumo-base px-6 py-10 text-center ring-1 ring-kumo-hairline", className)}>
      <div className="text-[14px] font-medium text-kumo-strong">{scope ? "Stratus can't access this yet" : "Couldn't load this"}</div>
      <p className="max-w-md text-[13px] text-kumo-subtle break-words">{msg}</p>
      <div className="mt-2 flex gap-2">
        {onRetry && <button onClick={onRetry} className="h-8 rounded-lg px-3 text-[13px] font-medium text-kumo-default ring-1 ring-kumo-line hover:bg-kumo-tint">Try again</button>}
        {scope && <a href="/login?reconnect=1" className="flex h-8 items-center rounded-lg bg-kumo-brand px-3 text-[13px] font-medium text-white hover:opacity-90">Sign in again</a>}
      </div>
    </div>
  );
}
