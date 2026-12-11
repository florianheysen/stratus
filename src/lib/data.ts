/**
 * Data layer: maps Cloudflare resources onto Stratus concepts.
 *   Team        = Cloudflare account          (/accounts)
 *   Project     = Worker script               (/accounts/:id/workers/scripts)
 *   Deployment  = Worker version              (/workers/scripts/:name/versions + /deployments)
 *   Domain      = Worker custom domain        (/accounts/:id/workers/domains)
 *   Storage     = D1 databases, R2 buckets, KV namespaces
 *   Env vars    = plain_text / secret_text bindings of the Worker
 */
import { QueryClient, useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useParams } from "react-router";
import { ago, cf, cfAll, cfRaw, CfError, graphql } from "./cf";
import type { DeploymentState, Environment } from "../data/types";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: (n, e) => !(e instanceof CfError && [400, 401, 403, 404].includes(e.status)) && n < 2,
    },
  },
});

/* ───────────── Session ───────────── */

export interface Me {
  user: { id?: string; email?: string; name?: string };
  scope: string[];
}

export const useMe = () =>
  useQuery<Me | null>({
    queryKey: ["me"],
    queryFn: async () => {
      const r = await fetch("/api/auth/me", { credentials: "same-origin" });
      if (r.status === 401) return null;
      if (!r.ok) throw new Error(`Session check failed (${r.status})`);
      return r.json();
    },
    staleTime: 5 * 60_000,
    retry: 1,
  });

const EVENT_HANDLERS = new Set(["fetch", "scheduled", "queue", "email", "tail", "trace", "alarm", "test"]);

export const useAuthConfig = () =>
  useQuery<{ mode: "token"; tokenUrl: string }>({
    queryKey: ["auth-config"],
    queryFn: () => fetch("/api/auth/config").then((r) => r.json()),
    staleTime: Infinity,
  });

export function initials(name?: string, email?: string) {
  const src = name || email?.split("@")[0] || "?";
  const parts = src.split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? "")).toUpperCase();
}

/* ───────────── Accounts (teams) ───────────── */

export interface Team {
  slug: string; // account id
  id: string;
  name: string;
  plan: string;
}

export const useTeams = () =>
  useQuery({
    queryKey: ["accounts"],
    queryFn: async (): Promise<Team[]> => {
      const accounts = await cfAll<{ id: string; name: string; type?: string; settings?: unknown }>("/accounts");
      return accounts.map((a) => ({ slug: a.id, id: a.id, name: a.name, plan: a.type === "enterprise" ? "Enterprise" : "Account" }));
    },
    staleTime: 5 * 60_000,
  });

/** Current account id from the URL (/:team/...). */
export function useAccountId() {
  return useParams().team ?? "";
}

export function useTeam() {
  const id = useAccountId();
  const q = useTeams();
  return { ...q, team: q.data?.find((t) => t.id === id), accountId: id };
}

/* ───────────── Workers (projects) ───────────── */

export interface Project {
  id: string;
  name: string;
  domain: string;
  created: string;
  modified: string;
  updated: string;
  status: DeploymentState;
  usageModel?: string;
  compatibilityDate?: string;
  handlers: string[];
  hasAssets: boolean;
  requests24h?: number;
  lastMessage?: string;
}

interface RawScript {
  id: string;
  tag?: string;
  created_on: string;
  modified_on: string;
  usage_model?: string;
  compatibility_date?: string;
  handlers?: string[];
  has_assets?: boolean;
  has_modules?: boolean;
  last_deployed_from?: string;
}

export const useSubdomain = () => {
  const acc = useAccountId();
  return useQuery({
    queryKey: [acc, "subdomain"],
    queryFn: () => cf<{ subdomain: string }>(`/accounts/${acc}/workers/subdomain`).then((r) => r.subdomain).catch(() => ""),
    enabled: !!acc,
    staleTime: Infinity,
  });
};

export const workersDev = (name: string, sub?: string) => (sub ? `${name}.${sub}.workers.dev` : `${name}.workers.dev`);

export function useProjects() {
  const acc = useAccountId();
  const sub = useSubdomain();
  const req = useRequests24h();
  const q = useQuery({
    queryKey: [acc, "scripts"],
    queryFn: () => cf<RawScript[]>(`/accounts/${acc}/workers/scripts`),
    enabled: !!acc,
  });
  const data: Project[] | undefined = q.data
    ?.map((s) => ({
      id: s.tag ?? s.id,
      name: s.id,
      domain: workersDev(s.id, sub.data),
      created: s.created_on,
      modified: s.modified_on,
      updated: ago(s.modified_on),
      status: "Ready" as DeploymentState,
      usageModel: s.usage_model,
      compatibilityDate: s.compatibility_date,
      handlers: (s.handlers ?? []).filter((h) => EVENT_HANDLERS.has(h)),
      hasAssets: !!s.has_assets,
      requests24h: req.data?.[s.id] ?? (req.isSuccess ? 0 : undefined),
    }))
    .sort((a, b) => Date.parse(b.modified) - Date.parse(a.modified));
  return { ...q, data };
}

export function useProject(name?: string) {
  const q = useProjects();
  return { ...q, project: q.data?.find((p) => p.name === name) };
}

/** Requests over the last 24h, per script (GraphQL Analytics). */
export function useRequests24h() {
  const acc = useAccountId();
  return useQuery({
    queryKey: [acc, "req24h"],
    enabled: !!acc,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const now = new Date();
      const since = new Date(now.getTime() - 24 * 3600_000);
      const d = await graphql<{ viewer: { accounts: { workersInvocationsAdaptive: { sum: { requests: number }; dimensions: { scriptName: string } }[] }[] } }>(
        `query($a:String!,$s:Time!,$u:Time!){viewer{accounts(filter:{accountTag:$a}){workersInvocationsAdaptive(limit:1000,filter:{datetime_geq:$s,datetime_leq:$u}){sum{requests}dimensions{scriptName}}}}}`,
        { a: acc, s: since.toISOString(), u: now.toISOString() },
      );
      const out: Record<string, number> = {};
      for (const r of d.viewer.accounts[0]?.workersInvocationsAdaptive ?? []) out[r.dimensions.scriptName] = (out[r.dimensions.scriptName] ?? 0) + r.sum.requests;
      return out;
    },
  });
}

/* ───────────── Versions & deployments ───────────── */

export interface Deployment {
  id: string; // version id
  number?: number;
  project: string;
  url: string;
  environment: Environment;
  state: DeploymentState;
  source: string;
  branch: string;
  commit: string;
  commitMessage: string;
  author: string;
  createdAt: string;
  created: string;
  current?: boolean;
  percentage?: number;
  tag?: string;
}

interface RawVersion {
  id: string;
  number?: number;
  metadata?: { created_on?: string; modified_on?: string; source?: string; author_email?: string; author_id?: string; hasPreview?: boolean };
  annotations?: Record<string, string>;
}
interface RawDeployment {
  id: string;
  created_on: string;
  source?: string;
  strategy?: string;
  author_email?: string;
  annotations?: Record<string, string>;
  versions: { version_id: string; percentage: number }[];
}

const sourceLabel: Record<string, string> = {
  wrangler: "Wrangler",
  api: "API",
  dash: "Dashboard",
  dash_template: "Template",
  quick_editor: "Quick editor",
  playground: "Playground",
  workersci: "Workers Builds",
  terraform: "Terraform",
};

async function loadVersions(acc: string, script: string, sub: string) {
  const [versions, deps] = await Promise.all([
    cfRaw<{ items: RawVersion[] }>(`/accounts/${acc}/workers/scripts/${script}/versions`, { query: { per_page: 50 } }).then((r) => r.result?.items ?? []),
    cf<{ deployments: RawDeployment[] }>(`/accounts/${acc}/workers/scripts/${script}/deployments`).then((r) => r.deployments ?? []).catch(() => [] as RawDeployment[]),
  ]);
  const latest = [...deps].sort((a, b) => Date.parse(b.created_on) - Date.parse(a.created_on))[0];
  const live = new Map(latest?.versions.map((v) => [v.version_id, v.percentage]) ?? []);
  const everDeployed = new Set(deps.flatMap((d) => d.versions.map((v) => v.version_id)));
  return versions.map((v): Deployment => {
    const created = v.metadata?.created_on ?? v.metadata?.modified_on ?? "";
    const src = v.metadata?.source ?? "";
    const msg = v.annotations?.["workers/message"];
    const trig = v.annotations?.["workers/triggered_by"] ?? "";
    const pct = live.get(v.id);
    return {
      id: v.id,
      number: v.number,
      project: script,
      url: sub ? `${v.id.slice(0, 8)}-${script}.${sub}.workers.dev` : "",
      environment: everDeployed.has(v.id) ? "Production" : "Preview",
      state: "Ready",
      source: sourceLabel[src] ?? src,
      branch: v.annotations?.["workers/tag"] ?? (sourceLabel[src] ?? (src || "—")),
      commit: v.id.slice(0, 7),
      commitMessage: msg || (trig ? trig.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()) : "New version"),
      author: v.metadata?.author_email ?? "—",
      createdAt: created,
      created: ago(created),
      current: pct !== undefined,
      percentage: pct,
      tag: v.annotations?.["workers/tag"],
    };
  });
}

export function useDeployments(project?: string) {
  const acc = useAccountId();
  const sub = useSubdomain();
  const projects = useProjects();
  const names = project ? [project] : (projects.data ?? []).slice(0, 12).map((p) => p.name);
  return useQuery({
    queryKey: [acc, "versions", project ?? "*", names.join(",")],
    enabled: !!acc && sub.isFetched && (!!project || projects.isSuccess),
    queryFn: async () => {
      const lists = await Promise.all(names.map((n) => loadVersions(acc, n, sub.data ?? "").catch(() => [] as Deployment[])));
      return lists.flat().sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    },
  });
}

/** Deploy one version at 100% (used for promote, redeploy and rollback). */
export function useDeployVersion() {
  const acc = useAccountId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ project, versionId, message }: { project: string; versionId: string; message?: string }) =>
      cf(`/accounts/${acc}/workers/scripts/${project}/deployments`, {
        method: "POST",
        body: { strategy: "percentage", versions: [{ version_id: versionId, percentage: 100 }], annotations: message ? { "workers/message": message } : undefined },
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: [acc] }),
  });
}

/* ───────────── Script settings, bindings, env vars ───────────── */

export interface Binding {
  name: string;
  type: string;
  text?: string;
  json?: unknown;
  id?: string;
  namespace_id?: string;
  bucket_name?: string;
  database_id?: string;
  service?: string;
  class_name?: string;
  [k: string]: unknown;
}

export interface ScriptSettings {
  bindings: Binding[];
  compatibility_date?: string;
  compatibility_flags?: string[];
  usage_model?: string;
  logpush?: boolean;
  observability?: { enabled?: boolean; head_sampling_rate?: number; logs?: { enabled?: boolean; invocation_logs?: boolean } };
  placement?: { mode?: string };
  tail_consumers?: { service: string }[];
}

export function useScriptSettings(project?: string) {
  const acc = useAccountId();
  return useQuery({
    queryKey: [acc, "settings", project],
    enabled: !!acc && !!project,
    queryFn: () => cf<ScriptSettings>(`/accounts/${acc}/workers/scripts/${project}/settings`),
  });
}

/** PATCH script settings (multipart, as the API requires). */
export async function patchSettings(acc: string, project: string, settings: Partial<ScriptSettings>) {
  const fd = new FormData();
  fd.append("settings", new Blob([JSON.stringify(settings)], { type: "application/json" }));
  return cf<ScriptSettings>(`/accounts/${acc}/workers/scripts/${project}/settings`, { method: "PATCH", body: fd });
}

/** Rewrites bindings: keeps everything as-is ("inherit") except the ones we pass explicitly. */
export function mergeBindings(current: Binding[], change: { upsert?: Binding; remove?: string }) {
  const out: Binding[] = [];
  for (const b of current) {
    if (b.name === change.remove || b.name === change.upsert?.name) continue;
    out.push(b.type === "plain_text" || b.type === "json" ? b : { name: b.name, type: "inherit" });
  }
  if (change.upsert) out.push(change.upsert);
  return out;
}

export const envTypes = ["plain_text", "secret_text", "json"];

export function useInvalidate() {
  const acc = useAccountId();
  const qc = useQueryClient();
  return (...key: unknown[]) => qc.invalidateQueries({ queryKey: [acc, ...key] as QueryKey });
}

/* ───────────── Custom domains ───────────── */

export interface Domain {
  id: string;
  name: string;
  project: string;
  zoneId: string;
  zoneName: string;
  environment?: string;
  status: "Valid Configuration" | "Invalid Configuration" | "Pending Verification";
}

export function useDomains() {
  const acc = useAccountId();
  return useQuery({
    queryKey: [acc, "domains"],
    enabled: !!acc,
    queryFn: async () => {
      const r = await cf<{ id: string; hostname: string; service: string; zone_id: string; zone_name: string; environment?: string }[]>(`/accounts/${acc}/workers/domains`);
      return r.map(
        (d): Domain => ({ id: d.id, name: d.hostname, project: d.service, zoneId: d.zone_id, zoneName: d.zone_name, environment: d.environment, status: "Valid Configuration" }),
      );
    },
  });
}

export interface Zone {
  id: string;
  name: string;
  status: string;
  plan?: { name: string };
  name_servers?: string[];
}

export function useZones() {
  const acc = useAccountId();
  return useQuery({
    queryKey: [acc, "zones"],
    enabled: !!acc,
    queryFn: () => cfAll<Zone>(`/zones`, { query: { "account.id": acc } }),
  });
}

/** Finds the zone a hostname belongs to (longest matching suffix). */
export function zoneFor(hostname: string, zones: Zone[]) {
  const h = hostname.toLowerCase().replace(/\.$/, "");
  return zones.filter((z) => h === z.name || h.endsWith("." + z.name)).sort((a, b) => b.name.length - a.name.length)[0];
}

export async function attachDomain(acc: string, hostname: string, service: string, zones: Zone[]) {
  const zone = zoneFor(hostname, zones);
  if (!zone) throw new CfError(`No zone in this account matches ${hostname}. Add the domain to Cloudflare first.`, 400);
  return cf(`/accounts/${acc}/workers/domains`, { method: "PUT", body: { hostname, service, zone_id: zone.id, environment: "production" } });
}

/* ───────────── Storage ───────────── */

export interface Store {
  id: string;
  name: string;
  type: "D1" | "R2" | "KV";
  size?: number;
  detail?: string;
  created?: string;
  region?: string;
}

export function useStores() {
  const acc = useAccountId();
  return useQuery({
    queryKey: [acc, "stores"],
    enabled: !!acc,
    queryFn: async () => {
      const [d1, r2, kv] = await Promise.all([
        cfAll<{ uuid: string; name: string; created_at?: string; file_size?: number; num_tables?: number; running_in_region?: string }>(`/accounts/${acc}/d1/database`).catch(() => []),
        cf<{ buckets: { name: string; creation_date?: string; location?: string }[] }>(`/accounts/${acc}/r2/buckets`).then((r) => r.buckets ?? []).catch(() => []),
        cfAll<{ id: string; title: string }>(`/accounts/${acc}/storage/kv/namespaces`, {}, 100).catch(() => []),
      ]);
      const out: Store[] = [
        ...d1.map((d) => ({ id: d.uuid, name: d.name, type: "D1" as const, size: d.file_size, detail: d.num_tables != null ? `${d.num_tables} tables` : undefined, created: d.created_at, region: d.running_in_region })),
        ...r2.map((b) => ({ id: b.name, name: b.name, type: "R2" as const, created: b.creation_date, region: b.location })),
        ...kv.map((n) => ({ id: n.id, name: n.title, type: "KV" as const })),
      ];
      return out;
    },
  });
}

export async function createStore(acc: string, type: Store["type"], name: string, opts: { location?: string } = {}) {
  if (type === "D1") return cf(`/accounts/${acc}/d1/database`, { method: "POST", body: { name, primary_location_hint: opts.location } });
  if (type === "R2") return cf(`/accounts/${acc}/r2/buckets`, { method: "POST", body: { name, locationHint: opts.location } });
  return cf(`/accounts/${acc}/storage/kv/namespaces`, { method: "POST", body: { title: name } });
}

export async function deleteStore(acc: string, s: Store) {
  if (s.type === "D1") return cf(`/accounts/${acc}/d1/database/${s.id}`, { method: "DELETE" });
  if (s.type === "R2") return cf(`/accounts/${acc}/r2/buckets/${s.id}`, { method: "DELETE" });
  return cf(`/accounts/${acc}/storage/kv/namespaces/${s.id}`, { method: "DELETE" });
}

export function bindingFor(s: Store, name: string): Binding {
  if (s.type === "D1") return { type: "d1", name, id: s.id };
  if (s.type === "R2") return { type: "r2_bucket", name, bucket_name: s.name };
  return { type: "kv_namespace", name, namespace_id: s.id };
}

export function storeOfBinding(b: Binding, stores: Store[]) {
  if (b.type === "d1") return stores.find((s) => s.type === "D1" && (s.id === b.id || s.id === b.database_id));
  if (b.type === "r2_bucket") return stores.find((s) => s.type === "R2" && s.name === b.bucket_name);
  if (b.type === "kv_namespace") return stores.find((s) => s.type === "KV" && s.id === b.namespace_id);
}

/* ───────────── Members & tokens ───────────── */

export interface Member {
  id: string;
  email: string;
  name: string;
  status: string;
  roles: { id: string; name: string }[];
}

export function useMembers() {
  const acc = useAccountId();
  return useQuery({
    queryKey: [acc, "members"],
    enabled: !!acc,
    queryFn: async () => {
      const r = await cfAll<{ id: string; status: string; user: { email: string; first_name?: string; last_name?: string }; roles?: { id: string; name: string }[] }>(
        `/accounts/${acc}/members`,
      );
      return r.map((m): Member => ({
        id: m.id,
        email: m.user.email,
        name: [m.user.first_name, m.user.last_name].filter(Boolean).join(" ") || m.user.email.split("@")[0],
        status: m.status,
        roles: m.roles ?? [],
      }));
    },
  });
}

export function useRoles() {
  const acc = useAccountId();
  return useQuery({
    queryKey: [acc, "roles"],
    enabled: !!acc,
    staleTime: Infinity,
    queryFn: () => cfAll<{ id: string; name: string; description: string }>(`/accounts/${acc}/roles`),
  });
}

export interface ApiToken {
  id: string;
  name: string;
  status: string;
  issued_on?: string;
  last_used_on?: string;
  expires_on?: string;
  policies?: { permission_groups: { id: string; name?: string }[] }[];
}

export function useTokens() {
  const acc = useAccountId();
  return useQuery({
    queryKey: [acc, "tokens"],
    enabled: !!acc,
    queryFn: () => cfAll<ApiToken>(`/accounts/${acc}/tokens`),
  });
}

export function usePermissionGroups() {
  const acc = useAccountId();
  return useQuery({
    queryKey: [acc, "permgroups"],
    enabled: !!acc,
    staleTime: Infinity,
    queryFn: () => cfAll<{ id: string; name: string; scopes: string[] }>(`/accounts/${acc}/tokens/permission_groups`, {}, 1000, 3),
  });
}

/* ───────────── Analytics ───────────── */

export interface DayPoint {
  day: string;
  date: string;
  requests: number;
  errors: number;
  subrequests: number;
}

export function useAnalytics(days: number, script?: string) {
  const acc = useAccountId();
  return useQuery({
    queryKey: [acc, "analytics", days, script ?? "*"],
    enabled: !!acc,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const until = new Date();
      const since = new Date(until.getTime() - days * 86400_000);
      const d = await graphql<{
        viewer: {
          accounts: {
            workersInvocationsAdaptive: {
              sum: { requests: number; errors: number; subrequests: number };
              quantiles?: { cpuTimeP50: number; cpuTimeP99: number };
              dimensions: { date: string; scriptName: string };
            }[];
          }[];
        };
      }>(
        `query($a:String!,$s:Time!,$u:Time!,$f:AccountWorkersInvocationsAdaptiveFilter_InputObject){viewer{accounts(filter:{accountTag:$a}){workersInvocationsAdaptive(limit:10000,filter:$f,orderBy:[date_ASC]){sum{requests errors subrequests}quantiles{cpuTimeP50 cpuTimeP99}dimensions{date scriptName}}}}}`,
        {
          a: acc,
          s: since.toISOString(),
          u: until.toISOString(),
          f: { datetime_geq: since.toISOString(), datetime_leq: until.toISOString(), ...(script ? { scriptName: script } : {}) },
        },
      );
      const rows = d.viewer.accounts[0]?.workersInvocationsAdaptive ?? [];
      const byDay = new Map<string, DayPoint>();
      for (let i = days - 1; i >= 0; i--) {
        const dt = new Date(until.getTime() - i * 86400_000).toISOString().slice(0, 10);
        byDay.set(dt, { date: dt, day: new Date(dt + "T00:00:00Z").toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" }), requests: 0, errors: 0, subrequests: 0 });
      }
      const perScript: Record<string, { requests: number; errors: number }> = {};
      let cpuP50 = 0;
      let cpuP99 = 0;
      for (const r of rows) {
        const p = byDay.get(r.dimensions.date);
        if (p) {
          p.requests += r.sum.requests;
          p.errors += r.sum.errors;
          p.subrequests += r.sum.subrequests;
        }
        const s = (perScript[r.dimensions.scriptName] ??= { requests: 0, errors: 0 });
        s.requests += r.sum.requests;
        s.errors += r.sum.errors;
        cpuP50 = Math.max(cpuP50, r.quantiles?.cpuTimeP50 ?? 0);
        cpuP99 = Math.max(cpuP99, r.quantiles?.cpuTimeP99 ?? 0);
      }
      const series = [...byDay.values()];
      const total = series.reduce((a, p) => ({ requests: a.requests + p.requests, errors: a.errors + p.errors, subrequests: a.subrequests + p.subrequests }), { requests: 0, errors: 0, subrequests: 0 });
      return { series, total, perScript, cpuP50, cpuP99 };
    },
  });
}

/* ───────────── Logs (Workers Observability) ───────────── */

export interface LogLine {
  id: string;
  ts: number;
  time: string;
  status: number;
  method: string;
  host: string;
  path: string;
  duration: string;
  region: string;
  level: "info" | "warning" | "error";
  script: string;
  message: string;
}

export function useLogs(opts: { script?: string; minutes: number; search?: string }) {
  const acc = useAccountId();
  return useQuery({
    queryKey: [acc, "logs", opts.script ?? "*", opts.minutes, opts.search ?? ""],
    enabled: !!acc,
    staleTime: 10_000,
    queryFn: async () => {
      const to = Date.now();
      const from = to - opts.minutes * 60_000;
      const filters: { key: string; operation: string; type: string; value: string }[] = [];
      if (opts.script) filters.push({ key: "$metadata.service", operation: "eq", type: "string", value: opts.script });
      const r = await cf<{ events?: { events?: Record<string, any>[] } }>(`/accounts/${acc}/workers/observability/telemetry/query`, {
        method: "POST",
        body: {
          queryId: "stratus-logs",
          timeframe: { from, to },
          view: "events",
          limit: 200,
          parameters: { filters, needle: opts.search ? { value: opts.search, isRegex: false, matchCase: false } : undefined },
        },
      });
      return (r.events?.events ?? []).map((e, i): LogLine => {
        const md = e.$metadata ?? {};
        const w = e.$workers ?? {};
        const req = w.event?.request ?? {};
        const res = w.event?.response ?? {};
        let host = "";
        let path = md.url ?? "";
        try {
          const u = new URL(req.url ?? md.url ?? "");
          host = u.host;
          path = u.pathname + u.search;
        } catch {}
        const status = Number(res.status ?? md.statusCode ?? 0);
        const lvl = String(md.level ?? "").toLowerCase();
        const level: LogLine["level"] = lvl === "error" || status >= 500 || w.outcome === "exception" ? "error" : lvl === "warn" || lvl === "warning" || status >= 400 ? "warning" : "info";
        const ts = Number(e.timestamp ?? md.timestamp ?? Date.now());
        return {
          id: md.id ?? `${ts}-${i}`,
          ts,
          time: new Date(ts).toLocaleTimeString(undefined, { hour12: false }),
          status,
          method: req.method ?? md.method ?? (md.trigger ? String(md.trigger).split(" ")[0] : "—"),
          host,
          path: path || md.message || "",
          duration: w.wallTimeMs != null ? `${Math.round(w.wallTimeMs)}ms` : md.duration != null ? `${Math.round(md.duration)}ms` : "—",
          region: md.region ?? w.event?.rayId?.split("-")[1] ?? (req.cf?.colo as string) ?? "—",
          level,
          script: w.scriptName ?? md.service ?? "",
          message: md.message ?? md.error ?? "",
        };
      });
    },
  });
}

/* ───────────── Firewall (WAF custom rules, per zone) ───────────── */

export interface WafRule {
  id: string;
  description?: string;
  expression: string;
  action: string;
  enabled: boolean;
  last_updated?: string;
}

export function useWafRules(zoneId?: string) {
  return useQuery({
    queryKey: ["waf", zoneId],
    enabled: !!zoneId,
    queryFn: async () => {
      try {
        const rs = await cf<{ id: string; rules?: WafRule[] }>(`/zones/${zoneId}/rulesets/phases/http_request_firewall_custom/entrypoint`);
        return { rulesetId: rs.id, rules: rs.rules ?? [] };
      } catch (e) {
        if (e instanceof CfError && e.status === 404) return { rulesetId: undefined, rules: [] as WafRule[] };
        throw e;
      }
    },
  });
}

export async function addWafRule(zoneId: string, rulesetId: string | undefined, rule: Omit<WafRule, "id">) {
  if (rulesetId) return cf(`/zones/${zoneId}/rulesets/${rulesetId}/rules`, { method: "POST", body: rule });
  return cf(`/zones/${zoneId}/rulesets/phases/http_request_firewall_custom/entrypoint`, { method: "PUT", body: { rules: [rule] } });
}

/* ───────────── New project (upload a Worker) ───────────── */

export async function uploadWorker(acc: string, name: string, code: string, vars: Record<string, string> = {}) {
  const fd = new FormData();
  fd.append(
    "metadata",
    new Blob(
      [
        JSON.stringify({
          main_module: "index.js",
          compatibility_date: "2026-12-01",
          compatibility_flags: ["nodejs_compat"],
          observability: { enabled: true },
          bindings: Object.entries(vars).map(([k, v]) => ({ type: "plain_text", name: k, text: v })),
          annotations: { "workers/message": "Created with Stratus" },
        }),
      ],
      { type: "application/json" },
    ),
  );
  fd.append("index.js", new Blob([code], { type: "application/javascript+module" }), "index.js");
  await cf(`/accounts/${acc}/workers/scripts/${name}`, { method: "PUT", body: fd });
  // Expose it on workers.dev (+ preview URLs).
  await cf(`/accounts/${acc}/workers/scripts/${name}/subdomain`, { method: "POST", body: { enabled: true, previews_enabled: true } }).catch(() => {});
}

export const templates = [
  {
    id: "hello",
    name: "Hello World",
    description: "A minimal Worker that answers every request.",
    code: `export default {\n  async fetch(request, env) {\n    return new Response("Hello from Stratus!", { headers: { "content-type": "text/plain" } });\n  },\n};\n`,
  },
  {
    id: "json-api",
    name: "JSON API",
    description: "A tiny router returning JSON, with a /health endpoint.",
    code: `export default {\n  async fetch(request) {\n    const url = new URL(request.url);\n    if (url.pathname === "/health") return Response.json({ ok: true });\n    return Response.json({ path: url.pathname, method: request.method, colo: request.cf?.colo, time: new Date().toISOString() });\n  },\n};\n`,
  },
  {
    id: "landing",
    name: "Landing page",
    description: "Serves a single HTML page from the edge.",
    code: `const html = \`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Deployed with Stratus</title><style>body{font-family:system-ui;display:grid;place-items:center;min-height:100vh;margin:0;background:#0b0b0c;color:#fafafa}h1{font-weight:600;letter-spacing:-.02em}</style></head><body><main><h1>It works.</h1><p>Deployed on Cloudflare Workers with Stratus.</p></main></body></html>\`;\nexport default {\n  async fetch() {\n    return new Response(html, { headers: { "content-type": "text/html;charset=utf-8" } });\n  },\n};\n`,
  },
  {
    id: "redirect",
    name: "Redirects",
    description: "Edge redirects driven by a map.",
    code: `const redirects = { "/docs": "https://developers.cloudflare.com/workers/", "/gh": "https://github.com" };\nexport default {\n  async fetch(request) {\n    const { pathname } = new URL(request.url);\n    const to = redirects[pathname];\n    return to ? Response.redirect(to, 302) : new Response("Not found", { status: 404 });\n  },\n};\n`,
  },
];

export const validWorkerName = (n: string) => /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(n);
