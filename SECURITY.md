# Security policy

## Supported versions

Stratus is self-hosted and updated from the `main` branch. Security fixes land on `main`; update your copy to get them.

## Reporting a vulnerability

Please do not report security issues in public issues, discussions or pull requests.

Report them privately through GitHub: open the **Security** tab of this repository and select **Report a vulnerability**. Include:

- what the issue is and its impact,
- the steps to reproduce it,
- the version (commit) you tested.

You can expect a first reply within 7 days. Once the issue is confirmed, we will work on a fix, credit you if you wish, and publish an advisory when the fix is available.

## Scope

In scope: the Stratus Worker (`worker/`), the session handling, the Cloudflare API proxy and the web app (`src/`).

Out of scope: vulnerabilities in Cloudflare's platform or API (report them to [Cloudflare](https://www.cloudflare.com/disclosure/)), and issues that need an attacker to already hold a valid API token for your account.

## How Stratus handles your token

- The API token is stored only in the `SESSIONS` KV namespace of your own Worker, under a random session ID.
- The browser only holds that session ID, in an `HttpOnly`, `Secure`, `SameSite=Lax` cookie.
- Requests that change data require an `x-stratus` header, which blocks cross-site form posts.
- Signing out deletes the session. Revoke the token in your Cloudflare profile to invalidate it completely.
