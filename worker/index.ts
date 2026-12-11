import { Hono, type Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";

/**
 * Stratus backend: one Worker that
 *  - signs the user in with a Cloudflare API token they create from a pre-filled
 *    Cloudflare page (no OAuth app, no relay, no environment variable),
 *  - keeps that token server-side in KV (the browser only holds an opaque session id),
 *  - proxies /api/cf/* to https://api.cloudflare.com/client/v4/* with it.
 */

const API = "https://api.cloudflare.com/client/v4";
const SESSION_COOKIE = "stratus_sid";
const SESSION_TTL = 60 * 60 * 24 * 30; // 30 days

/** Permissions pre-selected on the Cloudflare "Create token" page (user token template URL). */
const PERMISSIONS = [
  { key: "workers_scripts", type: "edit" },
  { key: "workers_kv_storage", type: "edit" },
  { key: "workers_routes", type: "edit" },
  { key: "workers_r2", type: "edit" },
  { key: "d1", type: "edit" },
  { key: "account_settings", type: "edit" },
  { key: "account_analytics", type: "read" },
  { key: "account_api_tokens", type: "edit" },
  { key: "billing", type: "read" },
  { key: "zone", type: "read" },
  { key: "dns", type: "read" },
  { key: "analytics", type: "read" },
  { key: "firewall_services", type: "edit" },
  // Not in Cloudflare's documented short-key table; confirmed pre-selected on the dashboard form (2026-12-11):
  { key: "zone_waf", type: "edit" }, // Firewall page (rulesets API)
  { key: "workers_observability", type: "read" }, // Logs page
  { key: "workers_tail", type: "read" },
  { key: "user_details", type: "read" }, // name/email in the menu
  { key: "memberships", type: "read" },
];
export const TOKEN_URL =
  "https://dash.cloudflare.com/profile/api-tokens?permissionGroupKeys=" +
  encodeURIComponent(JSON.stringify(PERMISSIONS)) +
  "&accountId=*&zoneId=all&name=" +
  encodeURIComponent("Stratus");

type Bindings = Env;

interface Session {
  access_token: string;
  refresh_token?: string;
  expires_at: number; // epoch ms
  scope?: string;
  user: { id?: string; email?: string; name?: string };
  created_at: number;
  owner?: string; // account Stratus is deployed in, checked when the session was opened
}

type C = Context<{ Bindings: Bindings }>;

const app = new Hono<{ Bindings: Bindings }>().basePath("/api");

/* ───────────── helpers ───────────── */

const b64url = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const randomString = (n = 32) => b64url(crypto.getRandomValues(new Uint8Array(n)));
const secure = (c: C) => new URL(c.req.url).protocol === "https:";

async function loadSession(c: C): Promise<{ id: string; s: Session } | null> {
  const id = getCookie(c, SESSION_COOKIE);
  if (!id) return null;
  const s = await c.env.SESSIONS.get<Session>(`s:${id}`, "json");
  if (!s) return null;
  // Sessions opened before the instance was locked, or for another account, no longer count.
  if (!isLocal(new URL(c.req.url).hostname)) {
    const owner = await knownOwner(c);
    if (!s.owner || (owner && s.owner !== owner)) return null;
  }
  return { id, s };
}

/* ───────────── owner lock ─────────────
 * Stratus is public on its URL, so a token alone isn't enough: it must see the Cloudflare account
 * this Worker is deployed in. That account is found from the hostname, with no configuration:
 * <script>.<subdomain>.workers.dev belongs to the account whose workers.dev subdomain matches,
 * any other hostname to the account that owns its zone. Found once, then kept in KV. */

const OWNER_KEY = "owner:account";
let ownerCache: string | undefined;
const isLocal = (host: string) => host === "localhost" || host === "127.0.0.1" || host.endsWith(".localhost");

async function knownOwner(c: C): Promise<string | null> {
  if (isLocal(new URL(c.req.url).hostname)) return null;
  ownerCache ??= (await c.env.SESSIONS.get(OWNER_KEY)) ?? undefined;
  return ownerCache ?? null;
}

async function findOwner(c: C, token: string, accounts: { id: string }[]): Promise<string | null> {
  const known = await knownOwner(c);
  if (known) return known;
  const host = new URL(c.req.url).hostname;
  const labels = host.split(".");
  const sub = host.endsWith(".workers.dev") && labels.length >= 4 ? labels[labels.length - 3] : null;
  let found: string | undefined;
  if (sub) {
    for (const a of accounts) {
      if ((await cfGet<{ subdomain: string }>(token, `/accounts/${a.id}/workers/subdomain`)).result?.subdomain === sub) { found = a.id; break; }
    }
  } else {
    // Custom domain or route: the zone serving this hostname, from the most specific name up.
    for (let i = 0; i < labels.length - 1 && !found; i++) {
      const zone = await cfGet<{ name: string; account: { id: string } }[]>(token, `/zones?name=${encodeURIComponent(labels.slice(i).join("."))}`);
      found = zone.result?.[0]?.account?.id;
    }
  }
  if (!found) return null;
  await c.env.SESSIONS.put(OWNER_KEY, found);
  ownerCache = found;
  return found;
}

const saveSession = (c: C, id: string, s: Session) => c.env.SESSIONS.put(`s:${id}`, JSON.stringify(s), { expirationTtl: SESSION_TTL });

/** API tokens don't refresh: the token is valid until the user revokes it or it expires. */
async function accessToken(_c: C, sess: { id: string; s: Session }, force = false): Promise<string | null> {
  if (force) return null;
  return sess.s.expires_at > Date.now() ? sess.s.access_token : null;
}

const unauthorized = (c: C) => c.json({ success: false, errors: [{ code: 401, message: "Not signed in" }] }, 401);

async function cfGet<T>(token: string, path: string): Promise<{ ok: boolean; status: number; result?: T; message?: string }> {
  const r = await fetch(`${API}${path}`, { headers: { authorization: `Bearer ${token}` } });
  const j = (await r.json().catch(() => ({}))) as { success?: boolean; result?: T; errors?: { message: string }[] };
  return { ok: r.ok && j.success !== false, status: r.status, result: j.result, message: j.errors?.[0]?.message };
}

/* ───────────── auth ───────────── */

app.get("/health", (c) => c.json({ ok: true }));

/** Where the SPA sends users to create their token. */
app.get("/auth/config", (c) => c.json({ mode: "token", tokenUrl: TOKEN_URL }));

/** Validates a pasted API token and opens a session. */
app.post("/auth/token", async (c) => {
  if (c.req.header("x-stratus") !== "1") return c.json({ error: "bad_request" }, 400);
  const body = (await c.req.json().catch(() => ({}))) as { token?: string };
  const token = (body.token ?? "").trim();
  if (!/^[A-Za-z0-9_\-]{30,200}$/.test(token)) return c.json({ error: "invalid", detail: "That doesn't look like a Cloudflare API token." }, 400);

  const verify = await cfGet<{ id: string; status: string; expires_on?: string }>(token, "/user/tokens/verify");
  if (!verify.ok || verify.result?.status !== "active") {
    return c.json({ error: "invalid", detail: verify.message ?? "Cloudflare didn't accept this token." }, 401);
  }
  const accounts = await cfGet<{ id: string; name: string }[]>(token, "/accounts?per_page=50");
  if (!accounts.ok || !accounts.result?.length) {
    return c.json({ error: "no_account", detail: "The token works but can't see any account. Create it from the Stratus link so the permissions are pre-selected." }, 403);
  }
  // Only tokens that can see the account Stratus runs in may sign in (local development excepted).
  let owner: string | undefined;
  if (!isLocal(new URL(c.req.url).hostname)) {
    owner = (await findOwner(c, token, accounts.result)) ?? undefined;
    if (!owner || !accounts.result.some((a) => a.id === owner)) {
      return c.json({ error: "not_owner", detail: "This token can't see the Cloudflare account this Stratus is deployed in. Create the token from that account." }, 403);
    }
  }
  // Display name: the user's profile if the token may read it, else the first account.
  const me = await cfGet<{ id: string; email: string; first_name?: string; last_name?: string }>(token, "/user");
  const user: Session["user"] = me.ok && me.result
    ? { id: me.result.id, email: me.result.email, name: [me.result.first_name, me.result.last_name].filter(Boolean).join(" ") || undefined }
    : { name: accounts.result[0].name };

  const id = randomString(32);
  const expires = verify.result.expires_on ? Date.parse(verify.result.expires_on) : Date.now() + 10 * 365 * 864e5;
  await saveSession(c, id, { access_token: token, expires_at: expires, user, created_at: Date.now(), owner });
  setCookie(c, SESSION_COOKIE, id, { httpOnly: true, secure: secure(c), sameSite: "Lax", path: "/", maxAge: SESSION_TTL });
  return c.json({ ok: true });
});

app.get("/auth/me", async (c) => {
  const sess = await loadSession(c);
  if (!sess) return unauthorized(c);
  const token = await accessToken(c, sess);
  if (!token) return unauthorized(c);
  return c.json({ user: sess.s.user, scope: [], expires_at: sess.s.expires_at });
});

app.post("/auth/logout", async (c) => {
  const sess = await loadSession(c);
  if (sess) await c.env.SESSIONS.delete(`s:${sess.id}`);
  deleteCookie(c, SESSION_COOKIE, { path: "/" });
  return c.json({ ok: true });
});

/* ───────────── API proxy ───────────── */

async function proxy(c: C, upstream: string) {
  const sess = await loadSession(c);
  if (!sess) return unauthorized(c);

  // Reject cross-site writes: the session cookie is SameSite=Lax, and this blocks the rest.
  if (c.req.method !== "GET" && c.req.header("x-stratus") !== "1") {
    return c.json({ success: false, errors: [{ code: 403, message: "Missing x-stratus header" }] }, 403);
  }

  const body = ["GET", "HEAD"].includes(c.req.method) ? undefined : await c.req.arrayBuffer();
  const send = async (token: string) => {
    const headers = new Headers({ authorization: `Bearer ${token}` });
    const ct = c.req.header("content-type");
    if (ct) headers.set("content-type", ct);
    headers.set("accept", c.req.header("accept") ?? "application/json");
    return fetch(upstream, { method: c.req.method, headers, body });
  };

  let token = await accessToken(c, sess);
  if (!token) return unauthorized(c);
  let res = await send(token);
  if (res.status === 401 && sess.s.refresh_token) {
    token = await accessToken(c, sess, true);
    if (!token) return unauthorized(c);
    res = await send(token);
  }
  const out = new Headers();
  for (const h of ["content-type", "content-disposition", "cf-ray"]) {
    const v = res.headers.get(h);
    if (v) out.set(h, v);
  }
  out.set("cache-control", "no-store");
  return new Response(res.body, { status: res.status, headers: out });
}

app.all("/cf/*", async (c) => {
  const url = new URL(c.req.url);
  const path = url.pathname.replace(/^\/api\/cf/, "");
  if (!/^\/[A-Za-z0-9_\-./:%@]*$/.test(path) || path.includes("..")) return c.json({ success: false, errors: [{ message: "Bad path" }] }, 400);
  return proxy(c, `${API}${path}${url.search}`);
});

app.post("/graphql", (c) => proxy(c, `${API}/graphql`));

/* ───────────── screenshots ───────────── */

/**
 * Public hostname of a project, resolved from the user's own account (never taken from the client).
 *  - production: its first custom domain, else its workers.dev URL if enabled.
 *  - version:    that version's preview URL, if preview URLs are on.
 */
async function siteHost(token: string, acc: string, name: string, target: "production" | "version", version = ""): Promise<string | undefined> {
  const [domains, scriptSub, accSub] = await Promise.all([
    target === "production" ? cfGet<{ hostname: string; service: string }[]>(token, `/accounts/${acc}/workers/domains?service=${encodeURIComponent(name)}`) : null,
    cfGet<{ enabled: boolean; previews_enabled: boolean }>(token, `/accounts/${acc}/workers/scripts/${encodeURIComponent(name)}/subdomain`),
    cfGet<{ subdomain: string }>(token, `/accounts/${acc}/workers/subdomain`),
  ]);
  const sub = accSub.result?.subdomain;
  if (target === "production") {
    return domains?.result?.find((d) => d.service === name)?.hostname ?? (scriptSub.result?.enabled && sub ? `${name}.${sub}.workers.dev` : undefined);
  }
  return scriptSub.result?.previews_enabled && sub ? `${version.slice(0, 8)}-${name}.${sub}.workers.dev` : undefined;
}

/** Headers for images we serve from a user's site: never run as a page on Stratus' origin (SVG can carry scripts). */
const IMAGE_SAFETY = { "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox" };

const SHOT_TTL = 60 * 60 * 24 * 30; // keep a capture 30 days
const SHOT_FAIL_TTL = 60 * 15; // don't retry a failing site for 15 minutes

/**
 * Screenshot of a project's site, like Vercel's deployment previews.
 *  - target=production: the project's first custom domain, else its workers.dev URL.
 *  - target=version:    that version's preview URL.
 * One capture per version, cached in KV, so a page view costs no browser time.
 * The URL is resolved here from the user's own account: the client can't ask for arbitrary sites.
 */
app.get("/screenshot", async (c) => {
  const sess = await loadSession(c);
  if (!sess) return unauthorized(c);
  const token = await accessToken(c, sess);
  if (!token) return unauthorized(c);

  const { acc = "", name = "", v = "", target = "production" } = c.req.query();
  if (!/^[a-f0-9]{32}$/.test(acc) || !/^[A-Za-z0-9_-]{1,63}$/.test(name) || !/^[A-Za-z0-9-]{8,64}$/.test(v) || !["production", "version"].includes(target)) {
    return c.json({ error: "bad_request" }, 400);
  }
  const noShot = (status: number, reason: string) => c.json({ error: reason }, status as 404, { "cache-control": "no-store" });

  const key = `shot:${acc}:${name}:${target}:${v}`;
  const cached = await c.env.SESSIONS.getWithMetadata<{ type: string }>(key, "arrayBuffer");
  if (cached.value) {
    return new Response(cached.value, { headers: { "content-type": cached.metadata?.type ?? "image/jpeg", "cache-control": "private, max-age=31536000, immutable", ...IMAGE_SAFETY } });
  }
  if (await c.env.SESSIONS.get(`${key}:fail`)) return noShot(404, "unavailable");
  if (!c.env.BROWSER) return noShot(404, "no_browser");

  const host = await siteHost(token, acc, name, target as "production" | "version", v);
  if (!host) return noShot(404, "no_public_url");

  const res = await c.env.BROWSER.quickAction("screenshot", {
    url: `https://${host}`,
    viewport: { width: 1280, height: 800 },
    // "load" + a short pause rather than network idle: sites that keep polling would burn the free plan's browser minutes.
    gotoOptions: { waitUntil: "load", timeout: 15_000 },
    waitForTimeout: 1_000,
    bestAttempt: true,
    screenshotOptions: { type: "jpeg", quality: 80 },
  }).catch(() => null);

  if (!res || !res.ok || !res.headers.get("content-type")?.startsWith("image/")) {
    // 429 = the plan's browser limit: try again on the next visit. Anything else: the site didn't render.
    if (res?.status !== 429) await c.env.SESSIONS.put(`${key}:fail`, "1", { expirationTtl: SHOT_FAIL_TTL });
    return noShot(res?.status === 429 ? 503 : 404, res?.status === 429 ? "busy" : "unavailable");
  }
  const type = res.headers.get("content-type") ?? "image/jpeg";
  const img = await res.arrayBuffer();
  await c.env.SESSIONS.put(key, img, { expirationTtl: SHOT_TTL, metadata: { type } });
  return new Response(img, { headers: { "content-type": type, "cache-control": "private, max-age=31536000, immutable", ...IMAGE_SAFETY } });
});

/* ───────────── favicons ───────────── */

const FAV_TTL = 60 * 60 * 24; // re-read a site's icon once a day
const FAV_NONE_TTL = 60 * 60; // a site without one (or not up yet): look again within the hour
const FAV_MAX = 200 * 1024;

/** Finds a site's icon the way browsers do: <link rel="icon">, then apple-touch-icon, then /favicon.ico. */
async function findFavicon(host: string): Promise<{ bytes: ArrayBuffer; type: string } | null> {
  const ua = { "user-agent": "Mozilla/5.0 (compatible; Stratus)" };
  const page = await fetch(`https://${host}/`, { headers: { ...ua, accept: "text/html" }, signal: AbortSignal.timeout(5000) }).catch(() => null);
  const base = page?.url || `https://${host}/`;
  const found: { href: string; score: number }[] = [];
  if (page?.ok && page.headers.get("content-type")?.includes("text/html")) {
    await new HTMLRewriter()
      .on("link[rel][href]", {
        element(el) {
          const rel = (el.getAttribute("rel") ?? "").toLowerCase().split(/\s+/);
          const href = el.getAttribute("href") ?? "";
          if (!href || href.startsWith("data:")) return;
          const svg = (el.getAttribute("type") ?? "").includes("svg") || /\.svg(\?|$)/i.test(href);
          const size = parseInt(el.getAttribute("sizes") ?? "", 10) || 0;
          if (rel.includes("icon")) found.push({ href, score: svg ? 300 : size >= 32 ? 200 + Math.min(size, 99) : 100 + size });
          else if (rel.includes("apple-touch-icon")) found.push({ href, score: 50 });
        },
      })
      .transform(page)
      .arrayBuffer();
  } else await page?.body?.cancel();
  const urls = [...found.sort((a, b) => b.score - a.score).map((f) => f.href), "/favicon.ico"];
  for (const href of urls.slice(0, 4)) {
    let url: URL;
    try { url = new URL(href, base); } catch { continue; }
    if (url.protocol !== "https:") continue;
    const r = await fetch(url, { headers: ua, signal: AbortSignal.timeout(5000) }).catch(() => null);
    if (!r?.ok) { await r?.body?.cancel(); continue; }
    const ct = (r.headers.get("content-type") ?? "").split(";")[0].trim();
    const type = ct.startsWith("image/") ? ct : /\.ico$/i.test(url.pathname) ? "image/x-icon" : "";
    const bytes = await r.arrayBuffer();
    if (type && bytes.byteLength > 0 && bytes.byteLength <= FAV_MAX) return { bytes, type };
  }
  return null;
}

/** A project's favicon, cached a day in KV (an hour when it has none). 404 when it has none: the UI then shows a globe, like browsers. */
app.get("/favicon", async (c) => {
  const sess = await loadSession(c);
  if (!sess) return unauthorized(c);
  const token = await accessToken(c, sess);
  if (!token) return unauthorized(c);
  const { acc = "", name = "" } = c.req.query();
  if (!/^[a-f0-9]{32}$/.test(acc) || !/^[A-Za-z0-9_-]{1,63}$/.test(name)) return c.json({ error: "bad_request" }, 400);

  const key = `favicon:${acc}:${name}`;
  const send = (bytes: ArrayBuffer, type: string) =>
    new Response(bytes, { headers: { "content-type": type, "cache-control": "private, max-age=21600", ...IMAGE_SAFETY } });
  const none = () => c.json({ error: "no_favicon" }, 404, { "cache-control": "private, max-age=3600" });

  const cached = await c.env.SESSIONS.getWithMetadata<{ type: string }>(key, "arrayBuffer");
  if (cached.value) return cached.metadata?.type ? send(cached.value, cached.metadata.type) : none();

  const host = await siteHost(token, acc, name, "production");
  // A Worker can't fetch its own workers.dev URL: Stratus' icon is right here.
  if (host === new URL(c.req.url).host) return c.redirect("/favicon.svg?v=2", 302);
  const icon = host ? await findFavicon(host) : null;
  // An empty value marks "no icon", so we don't look again for a day either.
  await c.env.SESSIONS.put(key, icon?.bytes ?? new ArrayBuffer(0), { expirationTtl: icon ? FAV_TTL : FAV_NONE_TTL, metadata: icon ? { type: icon.type } : {} });
  return icon ? send(icon.bytes, icon.type) : none();
});

app.notFound((c) => c.json({ success: false, errors: [{ code: 404, message: "Not found" }] }, 404));

export default { fetch: app.fetch } satisfies ExportedHandler<Bindings>;
