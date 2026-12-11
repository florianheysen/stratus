<div align="center">

<img src="public/logo-tile.svg" width="88" height="88" alt="Stratus logo" style="border-radius: 20px" />

# Stratus

**A deployment dashboard for Cloudflare Workers, in the style of Vercel, that runs entirely in your own Cloudflare account.**

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/florianheysen/stratus)

[![CI](https://github.com/florianheysen/stratus/actions/workflows/ci.yml/badge.svg)](https://github.com/florianheysen/stratus/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Built with Kumo](https://img.shields.io/badge/UI-Kumo-f38020.svg)](https://github.com/cloudflare/kumo)

</div>

---

Stratus gives your Workers the project-centric dashboard you know from Vercel: projects, deployments, rollbacks, domains, storage, environment variables, logs, analytics and firewall rules, all in one place. It is built with [Kumo](https://github.com/cloudflare/kumo), Cloudflare's design system, and talks to the Cloudflare API with a token that never leaves your account.

- **One click to install.** The Deploy button copies the repo to your GitHub and deploys it on your Cloudflare account.
- **No setup.** No environment variable, no OAuth app, no database to create.
- **Yours only.** Each copy is self-hosted. There is no central server and no third party in the loop.

## Contents

- [Features](#features)
- [Quick start](#quick-start)
- [How it works](#how-it-works)
- [Permissions](#permissions)
- [Security](#security)
- [Local development](#local-development)
- [Project structure](#project-structure)
- [Limitations](#limitations)
- [Contributing](#contributing)
- [License](#license)

## Features

| Area | What you can do |
| --- | --- |
| **Projects** | List every Worker with its status, URL, domains, handlers and last deployment. Create one from a template or a blank Worker. |
| **Deployments** | Browse versions, see which one is live, redeploy, roll back or promote any version. |
| **Analytics & Usage** | Requests, errors, subrequests and CPU time (p50/p99) per account or per Worker, from Workers Analytics. |
| **Logs** | Live requests and console output from Workers Observability, with level filters and search. |
| **Domains** | Custom domains, routes and `workers.dev` URLs per project. |
| **Storage** | D1 databases (with a SQL console), R2 buckets and KV namespaces. Bind them to a Worker in one click. |
| **Settings** | Variables and secrets, bindings, cron triggers, compatibility date and flags, Smart Placement, observability. |
| **Firewall** | WAF custom rules per zone: create, enable, disable, delete. |
| **Team** | Members and roles, billing, account API tokens, account name. |

Light and dark themes, a mobile layout and a <kbd>Ctrl</kbd> <kbd>K</kbd> search are included.

## Quick start

1. **Deploy.** Click **Deploy to Cloudflare** above and follow the steps. Cloudflare creates the repo in your GitHub, provisions the KV namespace that stores sessions, and deploys the Worker with a public `workers.dev` URL.
2. **Create your token.** Open your Stratus URL and click **Create token on Cloudflare**. The token form opens with every permission already selected: click **Continue to summary**, then **Create Token**, and copy it.
3. **Connect.** Paste the token into Stratus and click **Connect**.

That's it. Every push to your copy of the repo redeploys Stratus automatically through Workers Builds.

> [!TIP]
> To update to the latest version, pull the changes from this repository into your copy (for example `git pull https://github.com/florianheysen/stratus main`) and push.

## How it works

```
Browser ──▶ Stratus Worker (your account)
             ├─ static assets   the React app
             ├─ /api/auth/*     sign-in, session cookie
             └─ /api/cf/*       proxy ──▶ api.cloudflare.com/client/v4
                                  ▲
                        token read from KV (SESSIONS)
```

A single Worker serves the single-page app and a small [Hono](https://hono.dev) API:

- `POST /api/auth/token` verifies the pasted token with Cloudflare, stores it in the `SESSIONS` KV namespace and sets an HttpOnly session cookie. The token is never sent back to the browser.
- `/api/cf/*` and `/api/graphql` forward requests to the Cloudflare API with the session's token.

How Stratus maps to Cloudflare:

| Stratus | Cloudflare |
| --- | --- |
| Team | Account |
| Project | Worker script |
| Deployment | Worker version (live = part of the latest deployment) |
| Redeploy / Rollback / Promote | New deployment of that version at 100% |
| Domains | Workers custom domains and routes |
| Storage | D1 databases, R2 buckets, KV namespaces and their bindings |
| Variables | `plain_text` / `json` bindings and Worker secrets |
| Analytics / Usage | GraphQL `workersInvocationsAdaptive` |
| Logs | Workers Observability telemetry |
| Firewall | Zone rulesets, phase `http_request_firewall_custom` |

## Permissions

The **Create token on Cloudflare** button opens a Cloudflare [API token template URL](https://developers.cloudflare.com/fundamentals/api/how-to/account-owned-token-template/) built from the `PERMISSIONS` list in [`worker/index.ts`](worker/index.ts):

| Scope | Edit | Read |
| --- | --- | --- |
| All accounts | Workers Scripts, Workers KV Storage, Workers R2 Storage, D1, Account Settings, API Tokens | Account Analytics, Billing, Workers Observability, Workers Tail |
| All zones | Workers Routes, Firewall Services, Zone WAF | Zone, DNS, Analytics |
| User | | User Details, Memberships |

You can narrow the token on the Cloudflare form (specific accounts or zones, IP filtering, an expiry date) or remove entries from `PERMISSIONS` in your copy. A screen that lacks a permission says so instead of failing silently.

## Security

- The token is stored only in **your** Worker's KV namespace, keyed by a random 256-bit session ID. The browser holds the session ID in an `HttpOnly`, `Secure`, `SameSite=Lax` cookie.
- Requests that change data must carry an `x-stratus` header, which blocks cross-site form posts.
- Signing out deletes the session. Revoke the token itself anytime in **My Profile → API Tokens** on Cloudflare.
- Anyone who can open your Stratus URL sees the sign-in screen, and nothing else without a valid token. To restrict access to the URL itself, put it behind [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/applications/).

Found a vulnerability? Please report it privately: see [SECURITY.md](SECURITY.md).

## Local development

Requirements: Node.js 22 or later and a Cloudflare account.

```bash
git clone https://github.com/florianheysen/stratus.git
cd stratus
npm install
npm run dev
```

Open http://localhost:5173 and connect with an API token, as in production. The Vite dev server runs the Worker locally with a local KV namespace.

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the app and the Worker locally |
| `npm run typecheck` | Type-check the app and the Worker |
| `npm run build` | Build for production |
| `npm run deploy` | Build and deploy with the [Cloudflare CLI](https://developers.cloudflare.com/cf/) (run `npx cf login` once first) |

## Project structure

```
cloudflare.config.ts    Worker configuration: name, assets, KV binding, workers.dev
worker/index.ts         API: sign-in, sessions, Cloudflare API proxy
src/
  main.tsx, router.tsx  App entry and routes
  lib/data.ts           Data hooks (TanStack Query) over the Cloudflare API
  lib/cf.ts             API client and formatting helpers
  components/           Shell, navigation, dialogs and shared UI
  routes/               One file per screen
```

Stack: [React 19](https://react.dev), [React Router](https://reactrouter.com), [TanStack Query](https://tanstack.com/query), [Tailwind CSS 4](https://tailwindcss.com), [Kumo](https://github.com/cloudflare/kumo), [Phosphor icons](https://phosphoricons.com), [Hono](https://hono.dev), [Vite](https://vite.dev) with the [Cloudflare Vite plugin](https://developers.cloudflare.com/workers/vite-plugin/).

## Limitations

- **Git import** happens in the Cloudflare dashboard (linked from *Create a project*). Builds then show up in Stratus as deployments.
- **Account deletion, payment methods and managed WAF rules** are linked to the Cloudflare dashboard.
- **Pages projects** are not listed; Stratus covers Workers.

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) to get started, and open an issue before large changes.

## License

[MIT](LICENSE)

Stratus is an independent project. It is not affiliated with, endorsed by or sponsored by Cloudflare or Vercel. Cloudflare and Vercel are trademarks of their respective owners.
