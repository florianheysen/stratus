# Stratus

A Vercel-style deployment dashboard that runs 100% on Cloudflare, built with [Kumo](https://github.com/cloudflare/kumo), Cloudflare's design system.

> Runs entirely in your own Cloudflare account. Every screen reads and writes your real account through the Cloudflare API: Workers, versions and deployments, custom domains, D1/R2/KV, variables and secrets, cron triggers, members, account API tokens, analytics, logs and WAF rules.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/florianheysen/stratus)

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

One Worker serves the SPA and `/api/*` (Hono). `/api/auth/token` checks the API token you paste with Cloudflare, then keeps it server-side in the `SESSIONS` KV namespace, keyed by an HttpOnly cookie. The browser never sees it again. `/api/cf/*` and `/api/graphql` proxy to `api.cloudflare.com` with the session's token.

## Self-hosting in one click

1. Click **Deploy to Cloudflare**. Cloudflare copies the repo to your GitHub, creates the KV namespace and deploys the Worker on your account.
2. Open your Stratus URL and click **Create token on Cloudflare**. The token form opens with every permission Stratus needs already selected. Click **Continue to summary**, then **Create Token**, and copy it.
3. Paste the token into Stratus and click **Connect**.

That's it: no environment variable, no OAuth app, no server run by anyone else. The token stays in your own Worker, and you can revoke it anytime in **My Profile → API Tokens**.

### Permissions requested

The link is a Cloudflare [API token template URL](https://developers.cloudflare.com/fundamentals/api/how-to/account-owned-token-template/), built in [`worker/index.ts`](worker/index.ts) (`PERMISSIONS`):

| Scope | Permissions |
| --- | --- |
| All accounts | Workers Scripts, Workers KV Storage, Workers R2 Storage, D1, Account Settings, API Tokens (edit) · Account Analytics, Billing, Workers Observability, Workers Tail (read) |
| All zones | Workers Routes, Firewall Services, Zone WAF (edit) · Zone, DNS, Analytics (read) |
| User | User Details, Memberships (read) |

Remove a line from `PERMISSIONS` to give Stratus less access; the screen that needs it will say so.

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
