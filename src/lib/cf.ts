/** Thin client for the Cloudflare API, through the Stratus Worker proxy (/api/cf/*). */

export class CfError extends Error {
  status: number;
  codes: number[];
  constructor(message: string, status: number, codes: number[] = []) {
    super(message);
    this.status = status;
    this.codes = codes;
  }
}

export interface CfEnvelope<T> {
  success: boolean;
  result: T;
  errors?: { code: number; message: string }[];
  messages?: unknown[];
  result_info?: { page?: number; per_page?: number; total_pages?: number; count?: number; total_count?: number; cursor?: string; cursors?: { after?: string } };
}

type Init = Omit<RequestInit, "body"> & { body?: unknown; query?: Record<string, string | number | boolean | undefined> };

/** Fires when any call comes back 401, so the app can return to the sign-in screen. */
export const onUnauthorized = new EventTarget();

async function raw<T>(url: string, init: Init = {}): Promise<CfEnvelope<T>> {
  const { body, query, headers, ...rest } = init;
  const u = new URL(url, location.origin);
  for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined && v !== "") u.searchParams.set(k, String(v));
  const h = new Headers(headers);
  h.set("x-stratus", "1");
  let payload: BodyInit | undefined;
  if (body instanceof FormData || typeof body === "string" || body instanceof Blob) payload = body as BodyInit;
  else if (body !== undefined) {
    payload = JSON.stringify(body);
    h.set("content-type", "application/json");
  }
  const res = await fetch(u, { ...rest, headers: h, body: payload, credentials: "same-origin" });
  if (res.status === 401) onUnauthorized.dispatchEvent(new Event("401"));
  const text = await res.text();
  let json: CfEnvelope<T> | undefined;
  try {
    json = text ? JSON.parse(text) : undefined;
  } catch {
    if (!res.ok) throw new CfError(text.slice(0, 200) || res.statusText, res.status);
    return { success: true, result: text as unknown as T };
  }
  if (!res.ok || json?.success === false) {
    const errs = json?.errors ?? [];
    const msg = errs.map((e) => e.message).join(" · ") || `Request failed (${res.status})`;
    throw new CfError(friendly(msg, res.status), res.status, errs.map((e) => e.code));
  }
  return json ?? ({ success: true, result: undefined } as CfEnvelope<T>);
}

function friendly(msg: string, status: number) {
  if (status === 403 || /authentication error|not authorized|forbidden/i.test(msg))
    return `${msg}. Your API token is missing the permission for this action. Create a new token from the Stratus link.`;
  return msg;
}

/** Calls api.cloudflare.com/client/v4{path} and returns `result`. */
export async function cf<T>(path: string, init?: Init): Promise<T> {
  return (await raw<T>(`/api/cf${path}`, init)).result;
}

/** Same, but returns the whole envelope (for pagination info). */
export const cfRaw = <T,>(path: string, init?: Init) => raw<T>(`/api/cf${path}`, init);

/** Follows page-based pagination until everything is loaded (capped). */
export async function cfAll<T>(path: string, init: Init = {}, perPage = 50, maxPages = 20): Promise<T[]> {
  const out: T[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const r = await raw<T[]>(`/api/cf${path}`, { ...init, query: { ...init.query, page, per_page: perPage } });
    out.push(...(r.result ?? []));
    const info = r.result_info;
    if (!info || !r.result?.length) break;
    if (info.total_pages ? page >= info.total_pages : (r.result.length < perPage)) break;
  }
  return out;
}

export async function graphql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  const res = await fetch("/api/graphql", {
    method: "POST",
    headers: { "content-type": "application/json", "x-stratus": "1" },
    body: JSON.stringify({ query, variables }),
  });
  if (res.status === 401) onUnauthorized.dispatchEvent(new Event("401"));
  const j = (await res.json()) as { data?: T; errors?: { message: string }[] | null };
  if (j.errors?.length) throw new CfError(j.errors.map((e) => e.message).join(" · "), res.status);
  return j.data as T;
}

/* ───────────── Formatting helpers shared by screens ───────────── */

export function ago(iso?: string | number | null): string {
  if (!iso) return "—";
  const t = typeof iso === "number" ? iso : Date.parse(iso);
  if (Number.isNaN(t)) return "—";
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d}d ago`;
  return new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric", year: d > 300 ? "numeric" : undefined });
}

export function bytes(n?: number | null): string {
  if (n == null) return "—";
  const u = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v < 10 && i ? v.toFixed(1) : Math.round(v)} ${u[i]}`;
}

export const compact = (n?: number | null) => (n == null ? "—" : Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n));
