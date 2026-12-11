// Sample data Skullet renders (unseen) to measure skeletons that match the real layout.
// Shapes only: values are placeholders, never shown to the user.
import type { ApiToken, Binding, DayPoint, Deployment, Domain, LogLine, Member, Project, ScriptSettings, Store, Team, WafRule, Zone } from "./data";

const iso = "2026-01-01T00:00:00.000Z";
const many = <T,>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));

export const SAMPLE_PROJECT: Project = {
  id: "sample", name: "sample-project", domain: "sample-project.example.workers.dev", created: iso, modified: iso, updated: "2d ago",
  status: "Ready", compatibilityDate: "2026-01-01", handlers: ["fetch"], hasAssets: true, requests24h: 1200,
};
export const SAMPLE_PROJECTS: Project[] = many(5, (i) => ({ ...SAMPLE_PROJECT, id: `p${i}`, name: `sample-project-${i}` }));

export const SAMPLE_DEPLOYMENT: Deployment = {
  id: "00000000-0000-0000-0000-000000000000", number: 12, project: "sample-project", url: "sample-project.example.workers.dev",
  environment: "Production", state: "Ready", source: "Wrangler", branch: "main", commit: "0000000", commitMessage: "Version upload",
  author: "someone@example.com", createdAt: iso, created: "3d ago", percentage: 100,
};
export const SAMPLE_DEPLOYMENTS: Deployment[] = many(6, (i) => ({ ...SAMPLE_DEPLOYMENT, id: `0000000${i}-0000-0000-0000-000000000000`, current: i === 0 }));

export const SAMPLE_BINDING: Binding = { name: "SAMPLE_BINDING", type: "kv_namespace", namespace_id: "0000" };
export const SAMPLE_SETTINGS: ScriptSettings = {
  bindings: many(3, (i) => ({ ...SAMPLE_BINDING, name: `SAMPLE_${i}` })),
  compatibility_date: "2026-01-01", compatibility_flags: ["nodejs_compat"], usage_model: "standard", logpush: false,
  observability: { enabled: true, head_sampling_rate: 1, logs: { enabled: true, invocation_logs: true } }, placement: { mode: "off" }, tail_consumers: [],
};

export const SAMPLE_DOMAINS: Domain[] = many(3, (i) => ({
  id: `d${i}`, name: `app${i}.example.com`, project: "sample-project", zoneId: "z", zoneName: "example.com", environment: "production", status: "Valid Configuration",
}));
export const SAMPLE_ZONES: Zone[] = many(3, (i) => ({ id: `z${i}`, name: `example${i}.com`, status: "active", plan: { name: "Free Website" }, name_servers: ["a.ns.example.com", "b.ns.example.com"] }));
export const SAMPLE_STORES: Store[] = many(3, (i) => ({ id: `s${i}`, name: `sample-store-${i}`, type: (["D1", "R2", "KV"] as const)[i % 3], size: 1024 * 64, created: iso, region: "WEUR" }));
export const SAMPLE_MEMBERS: Member[] = many(3, (i) => ({ id: `m${i}`, email: `member${i}@example.com`, name: "Sample Member", status: "accepted", roles: [{ id: "r", name: "Administrator" }] }));
export const SAMPLE_TOKENS: ApiToken[] = many(2, (i) => ({ id: `t${i}`, name: `Sample token ${i}`, status: "active", issued_on: iso, last_used_on: iso }));
export const SAMPLE_WAF: WafRule[] = many(2, (i) => ({ id: `w${i}`, description: "Block sample traffic", expression: '(ip.src.country eq "XX")', action: "block", enabled: true, last_updated: iso }));
export const SAMPLE_TEAM: Team = { slug: "0".repeat(32), id: "0".repeat(32), name: "Sample account", plan: "" };

export const SAMPLE_DAYS: DayPoint[] = many(7, (i) => ({ day: `Day ${i + 1}`, date: iso, requests: 1000 + i * 100, errors: 0, subrequests: 400 }));
export const SAMPLE_ANALYTICS = { series: SAMPLE_DAYS, total: { requests: 11500, errors: 0, subrequests: 4400 }, perScript: {} as Record<string, { requests: number; errors: number }>, cpuP50: 11.6, cpuP99: 1040.1 };

export const SAMPLE_LOGS: LogLine[] = many(8, (i) => ({
  id: `l${i}`, ts: 0, time: "12:00:00.000", status: 200, method: "GET", host: "example.com", path: "/sample/path", duration: "12ms", region: "CDG", level: "info", script: "sample-project", message: "Sample log message",
}));
