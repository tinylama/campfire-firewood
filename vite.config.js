import { defineConfig } from "vite";

export default defineConfig({
  // Project Pages URL: https://tinylama.github.io/campfire-firewood/
  // Local `vite` still serves public/ at /. Static Pages deploy rewrites HTML paths.
  base: "/",
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    assetsInlineLimit: 0,
  },
});
