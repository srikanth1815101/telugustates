# Architecture

**Telugu States — Atlas** is a static, offline-first 3D game-world site
(GitHub Pages / any static host) that also ships inside an Android
WebView APK. There is no server: every system runs in the browser from
files fetched once and cached.

Reproduce everything with:

```sh
npm run build          # vite → Hugo-Project/static/dist, hugo → Hugo-Project/public
npm run test:checks    # Hugo-Project/tools/run-all.mjs (24 checks)
node e2e/smoke.mjs     # boot, physics, post-FX, perf harness, no 404s/CDN
node e2e/slices.mjs    # every gameplay slice end-to-end + PWA offline
node e2e/a11y.mjs      # structural accessibility pass
node e2e/audit-shots.mjs  # golden screenshots at 3 phone viewports
```

## 1. Build & delivery

| Stage | Tool | Output |
|---|---|---|
| JS bundle | Vite (`vite build`) | `Hugo-Project/static/dist/entry.js` + code-split chunks (`world`, `game-ui`, physics, …) |
| Site | Hugo 0.147.8 (`hugo --source Hugo-Project --minify`) | `Hugo-Project/public/` — the deployable artifact |
| Checks | `tools/run-all.mjs` | content, budgets, physics, motion, slices, assets, … all green in CI |
| APK | GitHub workflow | bundles `public/` in a WebView; the same files the web build serves |

Rules that shape every decision:

- **Static only** — no APIs, no websockets, no multiplayer.
- **No runtime CDN** — `e2e/smoke.mjs` fails on any cross-origin request.
- **Offline after first load** — `static/sw.js` is a ~60-line
  stale-while-revalidate cache (same-origin GET only) registered from
  `js/entry.js`; `manifest.webmanifest` makes it installable. Chosen over
  Workbox to keep the dependency surface at zero.
- **Licences** — only CC0 / MIT / Apache-2.0 / BSD / ISC / OFL / CC-BY
  (credited). Every bundled file is listed in
  `static/assets/LICENSES.json`, which `tools/check-assets.mjs` verifies
  and the in-game **Credits** screen renders.

## 2. Runtime layout (game)

```
entry.js ── soundscape, public-home, service worker
   └─ #/:at/<lon>,<lat> hash route boots
        world.js ── scene, tiles, camera, input, save, UI glue
          ├─ life core (async ready): farming, fishing, economy,
          │    inventory, quests, building, livestock, vehicles
          ├─ physics.js (Rapier, streamed heightfield) + vehicles.js
          ├─ game-ui.js ── title, HUD, hotbar, screens, tutorial,
          │                credits, toasts, i18n runtime
          ├─ avatar-skins.js ── Quaternius GLB clip swap over walker
          └─ game-models.js ── baked GLB meshes (structures, stalls…)
```

Key contracts:

- `window.atlasLife` — the life core (`ready()`, `farming`, `fishing`,
  `enterVehicle/exitVehicle/drive`, `setAvatar/getAvatar`,
  `_placeBegin/_placeConfirm`, …). E2E drives this API directly.
- `window.__gameUI` — HUD/screens API (`openScreen`, `openCredits`,
  `setSpeed`, `tutEvent`, `toast`).
- `window.__avatarSkins` — e2e hook for the skin module.
- Prefs/save: `localStorage` keys `atlas-field-v5` (skin, walker,
  season…), `atlas-title-seen`, `atlas-tutorial-seen`; world save via the
  existing save.js snapshot (format changes need owner approval).

## 3. Assets

- **Procedural GLBs** — `tools/model-spec.mjs` declares every mesh;
  `tools/make-models.mjs` bakes them + item icons;
  `tools/check-assets.mjs` enforces budgets (8 000 tris / 696 320 B for
  characters, 65 536 B otherwise) and that each file has a LICENSES entry.
- **Characters** — `tools/import-characters.mjs` pulls the CC0
  Quaternius Ultimate Modular Men/Women (21 rigged GLBs via the Ducz
  mirror), keeps Idle/Walk/Run/Interact, strips normals → welds →
  simplifies to the tri budget, re-meshopts, bakes 192 px icons, and
  rewrites LICENSES.json. Source clone lives in `tools/_quaternius/`
  (git-ignored, re-cloned on demand).
- **Pending** — CGTrader Cars-41 / Farm-160 / Farm-330 are recorded in
  `docs/MISSING-ASSETS.md` with licence text and a replacement procedure;
  downloads need an account the sandbox does not have.

## 4. UI system

Phase 1 established the game surface; Phase 4 converted it to an
**Android-game look**: full-height screens with a bottom tab bar,
fullscreen dark-green Settings sheet, gold-on-green HUD chips, raised
hotbar slot, gradient action buttons, game title screen over the live 3D
backdrop. No web modals, pills, monospace or emoji remain on the game
surface. All strings flow through `content/languages/{en,te}.md`
(466 keys each) via the `t()` runtime.

## 5. Performance

- **Quality tiers** — `Governor`/`deviceTier` pick low/medium/high from
  device signals; `?tier=` forces one. Tier 0 (phone) keeps draw calls
  ≤ ~100 and triangles ≤ ~200 k at the audited spots (measured medians:
  village 95 / 175 k, river 46 / 85 k, coast 36 / 106 k —
  `e2e/artifacts/perf-report.json`).
- **Perf harness** — `?perf=1` samples three spots (p50/p95 frame time,
  draws, triangles) inside `e2e/smoke.mjs`. Headless SwiftShader runs at
  2–3 fps by nature; budgets are judged on draws/tris, not software fps.

## 6. Testing gates

| Gate | Command | Covers |
|---|---|---|
| Checks | `npm run test:checks` | content, budgets, physics, motion, assets, slices-of-world… (24) |
| Smoke | `node e2e/smoke.mjs` | boot at 3 spots, Rapier heightfields, post stack, perf harness, **zero 404s, zero external calls** |
| Slices | `node e2e/slices.mjs` | farm → fish → drive → build → market → carousel → tutorial → credits → Android geometry → **offline reload** |
| A11y | `node e2e/a11y.mjs` | names, alt, tablist/dialog semantics, 44 px targets, labels, reduced-motion, focus-visible |
| Golden shots | `node e2e/audit-shots.mjs` | 11 shots × 412×915 / 360×800 / 800×360 → `docs/audit/` |

`npm run typecheck` (tsc) is **red on core pre-existing modules**
(`ai.js`, `economy.js`, `physics.js`, … — untouched by the phase work);
it predates this branch and is tracked as technical debt, not a gate.

## 7. Reuse before building (one-liners)

| Need | Reused instead of new |
|---|---|
| Farm/fish/trade/build slices | pre-existing `farming.js`, `fishing.js`, `economy.js`, `building.js` — Phase 4/5 only added UI + e2e over them |
| Coach-mark tutorial | existing `t()` i18n + toast stack + plain DOM — no tour library |
| Credits screen | `LICENSES.json` already maintained by `check-assets` — rendered with ~60 lines, no CMS |
| Offline shell | hand-rolled `sw.js` (60 lines) rather than Workbox — zero new deps |
| A11y audit | DOM/CSS assertions in Puppeteer rather than axe-core — offline, no dep |
| Character pipeline | `make-models`/`check-assets` budget chain + vendored gltf-transform — importer only adds clip-keep + weld/simplify |
| Icon sprite | Phase 1 `sprite.svg` — carousel/HUD reuse `ico()` everywhere |

## 8. Known gaps

1. CGTrader vehicle/farm packs pending download (licence verified).
2. `tsc` red on legacy modules (see §6).
3. Service worker cache is stale-while-revalidate: a returning player may
   briefly see the previous bundle until the refresh lands (banner flow
   exists for the APK).
