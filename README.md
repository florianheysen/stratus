# Stratus

A Vercel-style deployment dashboard that runs 100% on Cloudflare, built with [Kumo](https://github.com/cloudflare/kumo), Cloudflare's design system.

> Sign in with your Cloudflare account (OAuth). Every screen reads and writes your real account through the Cloudflare API: Workers, versions and deployments, custom domains, D1/R2/KV, variables and secrets, cron triggers, members, account API tokens, analytics, logs and WAF rules.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/<YOUR_GITHUB_USER>/stratus)

Replace `<YOUR_GITHUB_USER>` once the repo is pushed to GitHub (it must be public). The button forks the repo into the visitor's GitHub account, then builds and deploys it on their Cloudflare account. Cloudflare reads `cloudflare.config.ts` and provisions any D1/R2/KV bindings declared there automatically.

## How it works

| Stratus | Cloudflare |
| --- | --- |
| Team | Account |
| Project | Worker script |
| Deployment | Worker version (live = in the latest deployment) |
| Redeploy / Rollback / Promote | `POST /workers/scripts/{name}/deployments` at 100% |
| Domains | Workers custom domains |
| Storage | D1 databases, R2 buckets, KV namespaces (+ bindings) |
| Variables | `plain_text` / `json` bindings and Worker secrets |
| Analytics / Usage | GraphQL `workersInvocationsAdaptive` |
| Logs | Workers Observability telemetry query |
| Firewall | Zone WAF custom rules (`http_request_firewall_custom`) |

One Worker serves the SPA and `/api/*` (Hono). `/api/auth/*` runs the OAuth device flow (public client, no secret, no redirect URL). Tokens are kept server-side in the `SESSIONS` KV namespace, keyed by an HttpOnly cookie, and refreshed automatically. The browser never sees them. `/api/cf/*` and `/api/graphql` proxy to `api.cloudflare.com` with the session's token.

## Self-hosting in one click

1. Click **Deploy to Cloudflare**. Cloudflare forks the repo, creates the KV namespace and deploys the Worker on your account.
2. Open your Stratus URL and click **Continue with Cloudflare**. A Cloudflare tab asks you to approve access; click Allow. Stratus continues on its own.

That's it: no API token, no environment variable, no OAuth client to create.

### How sign-in works without per-instance setup

Every copy of Stratus runs on its own URL, so a classic OAuth redirect would need each URL registered on the OAuth app. Stratus uses the OAuth **device authorization grant** instead: it has no redirect URL, so one public OAuth app (no client secret) serves every self-hosted instance. Its ID and scopes live in [`worker/oauth.ts`](worker/oauth.ts) and ship with the code. Each user's tokens stay in their own Worker's KV.

### For the maintainer (once)

1. Create the Stratus OAuth app in the Cloudflare dashboard (**Manage account → OAuth clients**): public client, device code grant, the scopes Stratus needs plus `offline_access`.
2. Put its client ID and scope ids in `worker/oauth.ts` and push.
3. Ask Cloudflare to make the app public. Until then, only members of your account can sign in with it.

## Not supported (yet)

- Importing a Git repository: Workers Builds is connected from the Cloudflare dashboard (linked from *Create a project*). Builds then show up as versions here.
- Deleting an account, changing payment methods, managed WAF rules: linked to the Cloudflare dashboard.

## Develop

```bash
npm install
npm run dev        # http://localhost:5173
npm run build
npm run deploy     # cf deploy (needs `npx cf login` first)
```
