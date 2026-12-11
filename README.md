<div align="center">

<img src="public/logo-tile.svg" width="88" height="88" alt="Stratus logo" />

# Stratus

A Vercel-style dashboard for your Cloudflare Workers.<br />
Self-hosted in your own Cloudflare account, in one click.

[![Deploy to Cloudflare Workers](https://raw.githubusercontent.com/florianheysen/deploy-buttons/refs/heads/main/svgs/deploy-cloudflare-worker.svg)](https://deploy.workers.cloudflare.com/?url=https://github.com/florianheysen/stratus)

</div>

![Projects](docs/screenshots/projects.png)

## Features

- **Projects and deployments**: every Worker, its versions, rollbacks and domains.
- **Analytics and logs**: requests, errors, CPU time and live logs.
- **Storage**: D1 (with a SQL console), R2 and KV, bound in one click.
- **Settings**: variables, secrets, cron triggers, firewall rules and team members.

<p>
  <img src="docs/screenshots/project.png" alt="Project overview" width="49%" />
  <img src="docs/screenshots/analytics.png" alt="Analytics" width="49%" />
</p>

## Get started

1. Click **Deploy to Cloudflare Workers** above.
2. Open your Stratus URL and click **Create token on Cloudflare**: the permissions are already selected.
3. Paste the token and click **Connect**.

No environment variable, no OAuth app. Your token stays in your own Worker.

![Sign in](docs/screenshots/sign-in.png)

## Develop

```bash
npm install
npm run dev
```

See [CONTRIBUTING.md](CONTRIBUTING.md) to contribute and [SECURITY.md](SECURITY.md) to report a vulnerability.

## License

[MIT](LICENSE). Not affiliated with Cloudflare or Vercel.
