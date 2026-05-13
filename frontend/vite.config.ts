import { readFileSync, readdirSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import wasm from "vite-plugin-wasm";
import topLevelAwait from "vite-plugin-top-level-await";
import { nodePolyfills } from "vite-plugin-node-polyfills";

const __dirname = dirname(fileURLToPath(import.meta.url));
// Compiled Compact artifact directory produced by `npm run compile:contract`.
const managedDir = resolve(__dirname, "../contract/src/managed/notebook");

export default defineConfig({
  plugins: [
    react(),
    // Provides browser-compatible polyfills for Node.js built-ins (events,
    // buffer, process) that level-based private state provider needs.
    nodePolyfills(),
    wasm(),
    topLevelAwait({
      promiseExportName: "__tla",
      promiseImportName: (i) => `__tla_${i}`,
    }),
    // Serve ZK key material (keys/, zkir/) from the compiled contract artifacts
    // so FetchZkConfigProvider can fetch them at {origin}/keys/{circuit}.verifier
    // and {origin}/zkir/{circuit}.bzkir during both dev and production builds.
    {
      name: "midnight-zk-assets",
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const match = (req.url ?? "").match(/^\/(keys|zkir)\/([^?#]+)$/);
          if (match) {
            const [, subdir, rawName] = match;
            // Use basename to strip any path-traversal sequences (e.g. "../")
            // before resolving, so requests cannot escape managedDir.
            const filename = basename(rawName);
            try {
              const data = readFileSync(resolve(managedDir, subdir, filename));
              res.setHeader("Content-Type", "application/octet-stream");
              res.end(data);
              return;
            } catch {
              // file not found; fall through to next middleware
            }
          }
          next();
        });
      },
      generateBundle() {
        for (const subdir of ["keys", "zkir"]) {
          try {
            for (const file of readdirSync(resolve(managedDir, subdir))) {
              this.emitFile({
                type: "asset",
                fileName: `${subdir}/${file}`,
                source: readFileSync(resolve(managedDir, subdir, file)),
              });
            }
          } catch {
            // compiled artifacts not present yet; skip silently
          }
        }
      },
    },
    // compact-runtime@0.15+ re-exports from onchain-runtime-v3. When the
    // pre-bundler sees that import, keep the module non-external so rolldown
    // can inline it with native top-level-await support instead of failing.
    {
      name: "midnight-wasm-resolver",
      resolveId(source, importer) {
        if (
          source === "@midnight-ntwrk/onchain-runtime-v3" &&
          importer?.includes("@midnight-ntwrk/compact-runtime")
        ) {
          return { id: source, external: false, moduleSideEffects: true };
        }
        return null;
      },
    },
  ],
  server: {
    port: 3000,
    proxy: {
      "/api": {
        target: "http://localhost:3001",
        changeOrigin: true,
      },
    },
    fs: { allow: [".."] },
  },
  optimizeDeps: {
    // Vite 8 uses rolldown for pre-bundling. Declaring native TLA support lets
    // rolldown bundle WASM modules that use top-level await without errors.
    rolldownOptions: {
      platform: "browser",
    },
    // Pre-bundle compact-runtime so its named exports (checkRuntimeVersion,
    // ContractState, etc.) are available via namespace imports in managed code.
    include: ["@midnight-ntwrk/compact-runtime"],
    // Exclude raw WASM packages; they are served directly and handled by the
    // wasm and top-level-await plugins at runtime.
    exclude: [
      "@midnight-ntwrk/onchain-runtime-v3",
      "@midnight-ntwrk/ledger",
      "@midnight-ntwrk/zswap",
    ],
  },
  build: {
    target: "esnext",
    commonjsOptions: {
      ignoreDynamicRequires: true,
      transformMixedEsModules: true,
    },
  },
  resolve: {
    extensions: [".mjs", ".js", ".ts", ".jsx", ".tsx", ".json", ".wasm"],
    mainFields: ["browser", "module", "main"],
  },
});
