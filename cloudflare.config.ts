import { bindings, defineConfig } from "cf/config";

export default defineConfig({
	worker: {
		name: "stratus",
		compatibilityDate: "2026-12-01",
		compatibilityFlags: [
			"nodejs_compat",
		],
		entrypoint: "worker/index.ts",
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
