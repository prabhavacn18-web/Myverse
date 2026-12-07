// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { loadEnv, type Plugin } from "vite";

/**
 * Exposes non-`VITE_` server secrets (e.g. GEMINI_API_KEY) to server functions
 * during local `vite dev`. Vite only surfaces `VITE_`-prefixed vars, so without
 * this the AI assistant server function could not read a locally stored key.
 * Values are assigned to `process.env` only — never injected into the client
 * bundle. In production, secrets come from the hosting platform instead.
 */
function serverEnvPlugin(): Plugin {
  return {
    name: "bodyverse:server-env",
    config(_config, env) {
      const loaded = loadEnv(env.mode, process.cwd(), "");
      for (const [key, value] of Object.entries(loaded)) {
        if (process.env[key] === undefined) process.env[key] = value;
      }
    },
  };
}

export default defineConfig({
  plugins: [serverEnvPlugin()],
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
