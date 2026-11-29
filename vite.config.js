// Vite builds static/js/entry.js (and its dynamic imports) into
// Hugo-Project/static/dist/ as plain ESM. Hugo picks /dist/entry.js when it
// exists and falls back to the unbundled /js/entry.js otherwise, so the
// repository always stays servable with no build step at all.
//
// Constraints that must never be broken:
//  * Runtime stays offline: no CDN, no bare-specifier imports that need an
//    import map — every dependency lives in static/vendor/ (see LICENSES.json).
//  * Emitted JS must sit exactly ONE directory deep (dist/*.js, no nesting):
//    grid.js computes the asset root as new URL("../", import.meta.url), which
//    resolves to the site root only from /dist/.
//  * output entry file keeps the fixed name entry.js (the Hugo template looks
//    for exactly that file).
import { defineConfig } from "vite";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";

const root = import.meta.dirname;
// Stamp the exact source revision into the lobby so a phone screenshot can
// identify which build it is running. Hosted builders may provide GITHUB_SHA;
// source archives without Git remain usable and are explicitly marked unknown.
let revision = process.env.GITHUB_SHA || process.env.COMMIT_REF || "";
if (!revision) {
  try { revision = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim(); }
  catch { revision = "unknown"; }
}
revision = /^[0-9a-f]{7,40}$/i.test(revision) ? revision.slice(0, 12) : "unknown";
try {
  if (execFileSync("git", ["status", "--porcelain", "--untracked-files=normal"], { cwd: root, encoding: "utf8" }).trim()) revision += "+changes";
} catch { /* A source archive has no Git working tree to inspect. */ }

export default defineConfig({
  // Relative base: every emitted chunk/asset URL resolves against the
  // importing module, so dynamic imports land in /dist/ wherever the page
  // lives (/, /houses/x/, …) instead of the site root.
  base: "./",
  define: { __GAME_REVISION__: JSON.stringify(revision) },
  publicDir: false,
  resolve: {
    alias: {
      // Single Three.js instance for libs that import the bare "three" id.
      three: resolve(root, "Hugo-Project/static/vendor/three.module.min.js"),
    },
  },
  build: {
    outDir: resolve(root, "Hugo-Project/static/dist"),
    emptyOutDir: true,
    target: "es2022",
    sourcemap: true,
    assetsDir: "",
    rollupOptions: {
      input: resolve(root, "Hugo-Project/static/js/entry.js"),
      output: {
        format: "es",
        entryFileNames: "entry.js",
        chunkFileNames: "[name]-[hash].js",
        manualChunks: undefined,
      },
    },
    chunkSizeWarningLimit: 1500,
  },
});
