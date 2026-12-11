export type DeploymentState = "Ready" | "Building" | "Error" | "Queued" | "Canceled";
export type Environment = "Production" | "Preview";
export type Framework = "Next.js" | "Astro" | "Vite" | "Remix" | "SvelteKit" | "Nuxt" | "Hono" | "Worker";

export const stateBadge: Record<DeploymentState, "success" | "warning" | "error" | "neutral" | "info"> = {
  Ready: "success",
  Building: "warning",
  Error: "error",
  Queued: "neutral",
  Canceled: "neutral",
};
