import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { cloudflare } from "@cloudflare/vite-plugin";

export default defineConfig({
  // persistState: false avoids SQLITE_CANTOPEN on very long Windows paths; re-enable once D1/KV bindings exist.
  plugins: [react(), tailwindcss(), cloudflare({ persistState: false })],
});
