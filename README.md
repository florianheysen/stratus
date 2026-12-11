<div align="center">

<img src="public/logo-tile.svg" width="88" height="88" alt="Stratus logo" />

# Stratus

**Leave Vercel. Keep the experience.**

The dashboard you love, on top of Cloudflare Workers.<br />
One click to deploy, 30 seconds to connect.

[![Deploy to Cloudflare Workers](https://raw.githubusercontent.com/florianheysen/deploy-buttons/refs/heads/main/svgs/deploy-cloudflare-worker.svg)](https://deploy.workers.cloudflare.com/?url=https://github.com/florianheysen/stratus)

</div>

![Projects](docs/screenshots/projects.png)

## Why Stratus

Cloudflare is fast, affordable and generous, but its dashboard is built for infrastructure teams. Plenty of developers stay on Vercel for one reason: it's easy to use.

Stratus takes that reason away.

- **Familiar from the first click**: projects, deployments, domains, logs and analytics, laid out the way you already know.
- **Ready in 30 seconds**: deploy in one click, paste one token. No environment variable, no OAuth app, nothing to configure.
- **Yours**: it runs in your own Cloudflare account, on the free plan. Your token never leaves your Worker.

## Features

- **Projects and deployments**: every Worker with a live screenshot of its site, its versions, rollbacks and domains.
- **Analytics and logs**: requests, errors, CPU time and live logs.
- **Storage**: D1 (with a SQL console), R2 and KV, bound in one click.
- **Settings**: variables, secrets, cron triggers, firewall rules and team members.

<p>
  <img src="docs/screenshots/project.png" alt="Project overview" width="49%" />
  <img src="docs/screenshots/analytics.png" alt="Analytics" width="49%" />
</p>

## Get started in 30 seconds

1. Click **Deploy to Cloudflare Workers** above.
2. Open your Stratus URL and click **Create token on Cloudflare**: the permissions are already selected.
3. Paste the token and click **Connect**.

That's it. Every Worker in your account shows up, ready to manage.

![Sign in](docs/screenshots/sign-in.png)

## Develop

```bash
npm install
npm run dev
```

See [CONTRIBUTING.md](CONTRIBUTING.md) to contribute and [SECURITY.md](SECURITY.md) to report a vulnerability.

## License

[MIT](LICENSE). Not affiliated with Cloudflare or Vercel.
