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

const basePath = process.env["VITE_BASE_PATH"] || "/";
const isStaticBuild = basePath !== "/";

export default defineConfig({
  ...(isStaticBuild ? { nitro: false } : {}),
  vite: {
    base: basePath,
  },
  tanstackStart: {
    ...(!isStaticBuild
      ? {
          // Use the SSR error wrapper for deployments with a server runtime.
          server: { entry: "server" },
        }
      : {}),
    ...(isStaticBuild
      ? {
          spa: {
            enabled: true,
            maskPath: "/",
            prerender: { outputPath: "/_shell", crawlLinks: false },
          },
          prerender: { enabled: true, crawlLinks: false },
        }
      : {}),
  },
});
