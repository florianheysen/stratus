# Contributing to Stratus

Thanks for your interest in Stratus. This guide covers how to report problems, propose changes and send a pull request.

## Before you start

- **Bugs:** search [existing issues](https://github.com/florianheysen/stratus/issues) first, then open a bug report with the steps to reproduce it.
- **Features:** open a feature request and describe the use case before writing code. Stratus aims to stay close to the Cloudflare API and to Kumo, so some ideas may fit better in the Cloudflare dashboard.
- **Security issues:** do not open a public issue. Follow [SECURITY.md](SECURITY.md).

## Set up

You need Node.js 22 or later and a Cloudflare account.

```bash
git clone https://github.com/<your-user>/stratus.git
cd stratus
npm install
npm run dev
```

Open http://localhost:5173 and connect with a Cloudflare API token created from the sign-in screen. Use a test account or narrow the token to test resources: the app acts on your real account.

## Make a change

1. Create a branch from `main`: `git checkout -b fix/short-description`.
2. Keep the change focused. One pull request per fix or feature.
3. Follow the existing code style:
   - TypeScript strict mode, no `any` unless it cannot be avoided.
   - UI built from [Kumo](https://github.com/cloudflare/kumo) components and Tailwind classes using Kumo tokens (`text-kumo-*`, `bg-kumo-*`).
   - Data access goes through the hooks in `src/lib/data.ts`. Call the Cloudflare API through `/api/cf/*`, never from the browser directly.
   - New permissions go in `PERMISSIONS` in `worker/index.ts`, and in the table in the README.
4. Run the checks:

   ```bash
   npm run typecheck
   npm run build
   ```

5. Check your change in the browser, in light and dark mode and at a mobile width.

## Commit messages

Write short, imperative subjects that say what changes, for example `Add R2 object deletion` or `Fix empty state on Logs`. Explain the why in the body when it isn't obvious.

## Pull requests

- Fill in the pull request template, link the issue and add screenshots for UI changes.
- CI runs the type check and the build. It must pass before review.
- A maintainer will review and may ask for changes. Small, focused pull requests are reviewed faster.

## Code of conduct

By taking part in this project you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
