import { bindings, defineConfig } from "cf/config";

export default defineConfig({
	worker: {
		name: "stratus",
		compatibilityDate: "2026-12-01",
		compatibilityFlags: [
			"nodejs_compat",
		],
		entrypoint: "worker/index.ts",
		// Public URL on <name>.<subdomain>.workers.dev, so the instance is reachable right after the 1-click deploy.
		workersDev: true,
		previewUrls: true,
		observability: {
			enabled: true,
		},
		assets: {
			notFoundHandling: "single-page-application",
			runWorkerFirst: [
				"/api/*",
			],
		},
		env: {
			// Sign-in sessions (the API token never reaches the browser). Provisioned automatically on deploy.
			SESSIONS: bindings.kv(),
		},
	},
});
