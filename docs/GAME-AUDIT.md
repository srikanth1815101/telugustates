# Game audit — Phase 0

**Build:** commit `2e3d3cf` (`arena/40b813ab-telugustates`), Hugo 0.147.8, static
output `Hugo-Project/public`.
**Date:** 2026-11-28.
**Method:** this environment has no Android device, so the audit combines

1. **two real-phone screenshots** taken by the owner (marked *phone*),
2. **nine emulated-phone captures** from `e2e/audit-shots.mjs` — headless
   Chromium + SwiftShader, mobile UA and touch, at the three master-prompt
   viewports: **412×915**, **360×800**, **800×360 (landscape)** — written to
   `docs/audit/`,
3. **code reading** of `Hugo-Project/static/js/` (100 modules) and the Hugo
   layouts.

Reproduce with: `npm run build && node e2e/audit-shots.mjs`.
Screens that do not exist (inventory, journal, market, pause, loading,
title) cannot be captured — their absence *is* a finding.

---

## 1. Screenshot inventory

| File | Viewport | Shows |
|---|---|---|
| `00-title-game-412x915.png` | 412×915 | **In-game title screen** (Phase 1): logo, loading bar, Play, settings/credits/language over the live world |
| `01-title-home-412x915.png` | 412×915 | Home page: header nav, hero card, treasury metrics, regional map teaser — a **website**, not a title screen |
| `02-hud-walk-412x915.png` | 412×915 | Walking HUD in daylight: rupee/day status chips, sprite-icon hotbar, right-side action stack, joystick |
| `03-market-screen-412x915.png` | 412×915 | **Market screen** (Phase 1): tab bar, item icons, trend arrows, Go actions (baseline `9b25ab3` had the cream "Life" modal) |
| `04-sow-context-412x915.png` | 412×915 | After sowing: contextual button `Growing 0/4`, quest-complete banner + toast, rupee counter tween |
| `05-vehicle-spawn-412x915.png` | 412×915 | Buggy spawned — **landed upside-down**, wheels pointing up, player beside it |
| `06-vehicle-rider-412x915.png` | 412×915 | Drive mode engaged: player **standing on the chassis** (no seat, no sit pose) |
| `07-hud-walk-360x800.png` | 360×800 | Same HUD at the smaller portrait size |
| `08-hud-landscape-800x360.png` | 800×360 | Landscape HUD (hotbar shifts left of the action row) |
| `09-inventory-landscape-800x360.png` | 800×360 | Inventory grid in landscape |
| *phone* `phone-01-buggy.jpg` | real device | Buggy wedged into a signboard, wheels oversized and detached, player standing on it in a **jump pose** (arms up) |
| *phone* `phone-02-life-panel.jpg` | real device | Life panel as the player saw it before Phase 1: cream modal, monospace headers, `Go` buttons, no art |

> Baseline (pre-Phase-1) copies of `02`/`03`/`09` are in git history at
> commit `9b25ab3`.

Emoji note: `02`/`04` show **blank glyph slots** where icons should be — the
HUD relies on emoji (`🎒 🌱 🏃`), which headless Chromium (and some Android
WebView builds) do not render. Icons must become SVG.

---

## 2. Findings against the master prompt's acceptance criteria

### A. Vehicle — "works" but does not feel like a vehicle

*Evidence: both phone shots, `05`, `06`, `07`.*

- **No enter/exit.** The only interaction is a menu toggle
  (`Drive (joystick)`) that snaps the walker onto the chassis every frame.
  There is no seat node, no approach-and-sit move, no exit, no free-spot
  search, no camera change, no vehicle HUD (speed/fuel), no engine sound.
- **Character never sits.** The walker keeps its standing/jump pose on top
  of the buggy (phone shot: arms up mid-jump). No drive/sit animation state
  exists (no `AnimationMixer` anywhere in game code — the character is
  procedurally posed).
- **Model is a placeholder.** Chassis = one box (1.1×0.4×2.3), wheels =
  four untextured black cylinders that read as oversized because the body
  is smaller than the wheel diameter (0.68 m). No hub, no axles, no
  steering visual, wheels do not spin or steer.
- **Spawn is unreliable.** `05` shows the buggy flipped upside-down after
  being dropped 0.9 m above the terrain; the phone shot shows it jammed
  into a signboard. Rapier `DynamicRayCastVehicleController` settles it
  only sometimes.
- Physics underneath are real (4 raycast wheels, suspension, engine,
  steering — `check-physics` green), so the gap is **presentation and
  interaction, not simulation**.

### B. UI feels like a website

*Evidence: `01`, `03`, `09`, phone Life-panel shot, `02`.*

- **Life panel is a web modal**: cream card, `<b>Life</b>` + `×`,
  monospace uppercase section headers, text rows with white `Go` pills
  (`Buy 2 cotton @ ₹69 [Go]`), text chips (`fence ₹2`). No icons, no item
  art, no price trend arrows, no press feedback, no count badges.
- **HUD is button-shaped, not game-shaped**: rounded dark-green circles
  (website aesthetic), emoji glyphs (blank in headless), no status cluster
  (rupees/day/stamina never visible outside the menu), no hotbar, no
  world-space prompt bubble above interactables.
- **Minimap is a square** with no compass ring, no player arrow styling,
  no points of interest; **time/weather is a plain text chip**
  (`Sim 12:30 · Clearing`) instead of icon + clock.
- **Screens vs popups:** inventory, journal, market, map, pause, loading,
  credits-as-screen do not exist. Existing surfaces are: the Life modal,
  a `world-sheet` settings drawer (season/light/weather/quality — good
  bones), `#room-notice` toasts, an APK update banner.
- **Feedback:** toasts exist for stage/catch/quest events (added in the
  playability pass) but there are no press animations, haptics, coin
  counters, or quest banners.

### C. Placeholder art everywhere

- Placed structures and animals are boxes/cylinders from
  `life-meshes.js` (explicitly "visual primitives… no art assets needed").
- The buggy is boxes (above). No GLB pipeline: no `gltf-transform`, no
  meshopt/KTX2, no CI validation of models, no `MISSING-ASSETS.md`.
- Crops change colour on the acre grid; there are no growth-stage models.
- The player character is a decent low-poly figure with walk/run/jump
  poses (procedural), but has no tool-use, fish, or sit animations.
- Bright spot: the terrain/world itself (hills, grass tufts, village
  houses, signboards) reads as a coherent low-poly style — the gap is
  **props, vehicles, characters-on-props, and every UI icon**.

### D. Home page and site are ordinary web pages

*Evidence: `01`.*

- Home = header nav + hero card + "Find my home" Instagram form + World
  Treasury counters + district directory. It is a clean **marketing site**,
  not a game title: no live 3D backdrop, no logo-as-title, no
  Play/Continue, no loading progress bar, no language/credits entry as
  part of a title flow.
- Inner pages (districts, houses, economy) share the same card language —
  no in-game Atlas treatment yet.

### E. "Buttons run code, but it is not fun"

- The loops exist (sow→water→tend→harvest, fish, build, buy/sell, quests
  with rewards) and are now *visible* (playability pass `2e3d3cf`), but:
  no sound on actions beyond an ambient mixer, no pickup bursts, no
  economy feedback (rupee count only inside the menu), the market is a
  text list, quests are a text list, and the vehicle — the most
  game-looking object — is broken to interact with.
- No PWA manifest or service worker was found (APK + update banner exist),
  so the **offline-after-first-load** constraint is not yet met for web.

### What already exists and should be reused (do not rebuild)

| Asset | Where | Reuse for |
|---|---|---|
| EN/తెలుగు message system (`data-msg`) | `messages.js` + layouts | every new UI string |
| SVG icon helper + sprite partial | `icon()` in world.js, `layouts/partials/icons.html` | replacing emoji (add game-mechanic icons) |
| Self-hosted OFL fonts: Manrope, Fraunces, NotoTelugu | `static/fonts/` + `atlas.css` | ART-DIRECTION typography (Telugu coverage already solved) |
| Settings sheet (season/light/weather/quality, language, credits link) | `world-sheet` | pause/settings screen base |
| Quality tier system + budgets checks | `quality.js`, `tools/check-budget.mjs` | performance targets |
| Ambient audio mixer | `soundscape.js` | base for SFX layer (Howler later) |
| `LICENSES.json` (134 entries) + `library/CREDITS.html` | `static/assets/`, library | Credits screen generation |
| Checks + Playwright e2e | `Hugo-Project/tools/` (21), `e2e/smoke.mjs`, `e2e/audit-shots.mjs` | gate every phase |
| i18n fonts, safe-area CSS, toasts, contextual `#farm-act` | atlas.css / world.js | HUD redesign |

---

## 3. Prioritised fix list

### P0 — vertical-slice blockers (must be visibly fixed in screenshots)

1. **Vehicle interaction done properly** (master Phase 3): model with
   named nodes (`chassis/wheel_*/seat/steering`), wheels sized from the
   model, enter prompt → smooth seat attach + sit pose, exit to a raycast
   free spot, vehicle HUD (speed), flip-safe spawn (spawn upright on
   ground; no drop), camera spring-arm, engine sound by RPM.
2. **HUD system** (master Phase 1): status cluster (rupees + day/weather
   icons), round minimap with compass, one contextual action button
   (SVG icon + label), tool hotbar, world-space prompt bubbles; kill
   emoji-as-icons; 48 dp targets, safe-area insets.
3. **Screens, not modals**: rebuild Life content as tabbed screens —
   Market (grid + trend arrows + item art), Build (ghost preview, rotate,
   validity tint, cost chip), Quests (journal rows), Inventory (grid) —
   on a shared component kit (panel/tab/slot/toast) with press animation.
4. **Title screen** (master Phase 0.4 + 1): live golden-hour 3D backdrop
   with slow orbit, logo, Play/Continue, Settings, Credits, language
   toggle, loading bar with real tile progress + tips; keep the crawlable
   fallback (existing markup stays for SEO in a `noscript`/reduced path).
5. **Icon set**: pick Lucide (ISC) as primary UI family, fill gameplay
   gaps from Kenney Game Icons (CC0), recoloured to the palette; sprite it.

### P1 — the slice must feel alive

6. Item art pipeline: bake icons from the 3D models (offscreen render →
   WebP) at build time; CI check that every inventory kind has an icon.
7. Feedback pass: press/haptic on every button, animated coin counter,
   quest-complete banner, pickup toasts with icons, build ghost preview.
8. Sound: Howler + CC0 SFX (Kenney audio / Freesound CC0 filter), engine
   loop, footsteps by surface; record in `LICENSES.json`.
9. Market stall as a physical interactable with vendor NPC opening the
   buy/sell screen; prices from `economy.js` with trend arrows.
10. First-run tutorial as guided prompts (contextual bubble on the exact
    interactable) instead of the quest text list.

### P2 — after the slice feels right

11. GLB pipeline: gltf-transform (meshopt + KTX2), CI validation
    (node names, scale, tri budget, licence entry), `MISSING-ASSETS.md`
    for gaps (charpoy, bullock cart, mud well, auto-rickshaw…).
12. Character animation state machine (idle/walk/run/jump/sit/tool/fish)
    on `AnimationMixer`; retarget a rigged CC0 character.
13. Other vehicles (tractor, bicycle, boat, bullock cart), livestock
    polish, Ink dialogue/journal, fishing tension mini-game.
14. PWA (manifest + service worker, offline after first load), Android
    WebView pass, golden screenshots at all three viewports, on-device
    perf (30 fps mid-range target), accessibility pass.

---

## 4. Vertical-slice scope (targets for Phases 1–3)

**One slice, polished:** *title → walk → sow to harvest → sell → drive.*

In scope:

- Title screen (live 3D backdrop, Play/Continue, settings, credits,
  language) and a real loading screen.
- HUD: status cluster, round minimap, contextual action button, hotbar
  (hoe/seeds/watering can/sickle/rod/hammer), joystick + keyboard.
- One vehicle: the **buggy** — enter, drive (touch + keyboard), exit,
  speed HUD, flip-safe spawn, dust feedback.
- Farming end-to-end on the existing acre: sow → water → tend (stage
  models as simple GLBs or harmonised primitives) → harvest burst →
  pickups into a grid inventory.
- One market screen reachable from a physical stall, selling the harvest
  with trend arrows and animated coin feedback.
- First-run tutorial quest (`first-sowing`) delivered as guided prompts.
- Settings sheet (existing) promoted to pause screen; Credits generated
  from `LICENSES.json`.

Explicitly out of scope until the slice feels right: other vehicles,
fishing polish, livestock pens expansion, building mode polish, Ink
dialogue, music, district/economy web pages re-skin.

**Definition of done for the slice** (checked in screenshots at all three
viewports): the five acceptance criteria in §2 are each visibly fixed;
`npm run build`, all 21 `tools/check-*.mjs`, `e2e/smoke.mjs` and
`e2e/audit-shots.mjs` green; performance no worse than `check-budget`
budgets; every new asset in `LICENSES.json`.

---

# Phase 5 — after-shots & re-audit (2026-11-28)

**Build:** commit at Phase 5 on `arena/40b813ab-telugustates`.
**Method:** same three viewports; new gates
`node e2e/slices.mjs` (10/10), `node e2e/a11y.mjs` (6/6),
`e2e/smoke.mjs` (PASS), `tools/run-all.mjs` (ALL CHECKS PASS).
Shots refreshed in `docs/audit/` (11 files, including
`10-settings-character-412x915.png`).

## 1. The five complaints — status

| # | Complaint (Phase 0) | Status | Evidence |
|---|---|---|---|
| 1 | Buggy enter/sit/exit | **Fixed (Phase 3)** | `06-vehicle-rider` — camera springs behind the buggy, character hidden, seated pose, wheels spin; `slices` step 3 enters, drives (speed chip), exits |
| 2 | Website UI (modals, Go pills, monospace, emoji) | **Fixed (Phases 1+4)** | `03-market`, `09-inventory`, `10-settings` — full-height screens with **bottom tab bar**, dark-green sheets, gold-on-green chips; a11y check asserts body font is not monospace; no emoji anywhere in game chrome |
| 3 | Primitive placeholder art | **Fixed (Phase 2+4)** | baked GLB models + item icons (52 models), Quaternius characters (21 GLBs), market stall + vendor; `check-assets` green |
| 4 | Home page instead of a title screen | **Fixed (Phase 1)** | `00-title-game` — logo, loading bar, Play, settings/credits/language over the live 3D world |
| 5 | Not fun (no feedback/sound/quests) | **Fixed (Phases 1+4)** | toasts, quest banner, haptics, engine audio + dust, pickups, guided tutorial (`02-hud-walk` shows STEP 1/5 coach mark), trend-arrow market |

## 2. User redirect items — status

| Requirement | Status | Evidence |
|---|---|---|
| Entire UI in Android-game style | **Done** | after-shots: bottom tabs, fullscreen sheet, HUD chips, hotbar gold active slot, gradient actions |
| Settings → edit character, next/previous over men & women | **Done** | `10-settings-character` — CHARACTER stage with gold ◀ ▶ arrows over 21 pack characters + classic man/woman; `slices` step 6 swaps skins |
| Quaternius Ultimate Modular Characters/Women | **Done (CC0)** | 21 GLBs + icons, LICENSES.json entries, importer in `tools/import-characters.mjs` |
| CGTrader Cars-41 / Farm-160 / Farm-330 per licence | **Pending download** | licence verified + recorded in `MISSING-ASSETS.md`; downloads require an account the sandbox cannot create |
| Proximity action buttons (Enter near car, …) | **Done** | contextual `#farm-act` + action rail; drive flow in `slices` step 3 |
| On enter: character hidden, camera on car, proper controls | **Done** | `06-vehicle-rider` + slices (speed chip, drive input, exit restores walker) |
| Visible character performs the matching action | **Done** | `avatar-skins` plays the Interact clip at sow/water/harvest/fish/chop hooks |

## 3. New gates & measurements

- **`e2e/slices.mjs` — 10/10:** farming sow→water→grow→harvest (ragi ×5),
  fishing cast→bite→reel (carp 1.4 kg), vehicle spawn→enter→drive→exit,
  build ghost→confirm, market offers + bottom tabs, carousel swap,
  tutorial advance, credits 244 rows / 6 licence groups, Android
  geometry, **service-worker offline reload boots the world**.
- **`e2e/a11y.mjs` — 6/6:** lang/title/manifest, 15 controls named,
  alt text, live regions, tablist + aria-modal, 12 targets ≥44 px,
  labelled selects/slider, reduced-motion + focus-visible, toast
  aria-live=polite.
- **Perf (`?perf=1`, tier 0):** village 95 draws / 175 k tris (p50
  333 ms under SwiftShader), river 46 / 85 k, coast 36 / 106 k —
  within the tier-0 budget; software-GL fps (2–3) is a harness
  artefact, not a device number (`e2e/artifacts/perf-report.json`).
- **PWA:** `manifest.webmanifest` + `sw.js` (stale-while-revalidate,
  same-origin only) registered from `entry.js` — closes Phase-0 finding
  14's offline half; `slices` proves an offline reload.

## 4. Known gaps carried forward

1. CGTrader packs await an account-gated download (see MISSING-ASSETS).
2. `npm run typecheck` remains red on pre-existing core modules
   (`ai/economy/physics/…`) — untouched by this branch, filed as debt.
3. On-device (real mid-range phone) fps still to be measured; harness
   budgets (draws/tris) stand in until then.

## Joystick playability follow-up (2026-11-28)

A phone hit-test reproduced the reported issue: the 68 px stick sat beneath
and intersected the hotbar, so its centre hit a tool instead of the joystick.
The HUD now uses a larger joystick and separate portrait lanes, with a compact
landscape row. The mirrored layout and the contextual door action also have
separate positions; the portrait tool bar is a 3×2 grid to avoid the action
buttons. The updated screenshots in `docs/audit/` show the resulting HUD.

`npm run test:play` adds 14 automated checks: joystick and all visible main
control hit targets at 412×915, 360×800 and 800×360, the same layouts mirrored,
and the contextual door and placement controls at those sizes. A Chromium touch-pointer drag
checks stick input, character movement, release/reset and tutorial progress;
other checks exercise tool selection and sprint. The final battery passed:
build, all checks, smoke, slices (10/10), accessibility (6/6), playability
(14/14), and screenshot capture. `npm run typecheck` remains red (227 existing
errors); actual on-device playability and frame rate have not been measured.


## Game lobby and garage follow-up

The home route now opens a game lobby rather than the community web page.
The atlas remains available through Community; deep links continue to work.
Farm and Garage launch directly into dedicated tabs, while Settings → Leave
returns to the lobby. In the world, farm tool selection now affects the
contextual action. The garage offers a buggy, CC0 sedan, and CC0 tractor;
spawning replaces the active vehicle. These use a shared driving rig, and
the tractor does not yet implement ploughing. The requested CGTrader packs
have not been imported; see `MISSING-ASSETS.md`.

`npm run test:lobby` covers the default lobby, mobile layouts, language
toggle, actual sowing, spawning and entering all three models, touch-driving
the sedan, returning to the lobby, and accessing the community atlas. New
audit screenshots 11–15 show the lobby, game menus and sedan. This is automated
Chromium testing, not a physical Android device or APK release validation.

## Driving controls and character follow-up

A Rapier reproduction confirmed that positive throttle moved toward the
vehicle's rear and that the on-screen steering sign was reversed. Driving
now uses the joystick for steering (its vertical axis still works), plus
hold-to-use Gas, Brake and Reverse pedals. The unrelated farming bar is
hidden while driving. The camera follows the car's direction unless the
player is actively looking around. The vehicle rig constrains pitch and roll
for stability; it therefore does not yet simulate realistic body lean on
slopes. Acceleration, steering at speed, and reverse speed are limited.

The pack-avatar transform is now updated from the current frame rather than
the previous frame, the procedural avatar is hidden while driving, and
concurrent skin loads discard stale selections. `check-driving.mjs` tests
forward/reverse direction, left/right steering, braking, and upright stability
on flat and sloped terrain. The lobby test exercises the on-screen pedals,
phone layouts, and avatar retention. These are automated browser/simulation
checks, not proof of flicker-free behaviour on every Android device.

## Netlify mobile follow-up

The Netlify deployment served revision `28c58b080742`, so the earlier
lobby and driving work was present on the server. This does not establish
which version a particular browser displayed. A service-worker probe did
reproduce a mixed deployment: after a stylesheet changed, the first reload
still used the previous CSS while the entry JS was network-first. Stylesheets
now revalidate network-first with an offline cache fallback, and the worker
cache version is bumped. `npm run test:sw` exercises first-reload updates and
an offline reload.

A separate Rapier probe showed that using actual scene coordinates near
230 km causes severe float quantization: an otherwise identical flat-ground
3-second drive covered ~20.1 m versus ~25.5 m near the origin. Vehicle
physics now uses a local origin while rendering and APIs use scene positions;
the terrain sample maps between those frames. The raycast vehicle is updated
on each fixed physics tick, spawn height samples its actual destination, and
heightfield tiles stream as it moves. `check-driving` checks the same run at
15–144 fps and at atlas-scale coordinates; the lobby test also checks the
scene-to-local relationship. These are automated checks, not proof of natural
handling, Android performance, or a complete game redesign.

## Acre mode and driving-control work in progress

The farming hotbar is now hidden until the player selects Farm on the acre
of the resident selected on this device. The mode automatically ends when
leaving that acre or entering a vehicle. This is a **local UI rule**, not
account authentication: the existing username lookup does not prove that a
person owns a social account, and the underlying client-side APIs are not an
access-control boundary. Farming now uses metre-correct interaction distances
in atlas coordinates and preserves growth time and water reserve in saved
records. Crop plots save and restore in separate IndexedDB slots for each
locally selected resident; switching residents does not carry plots across.
This does not protect data against a user selecting somebody else's name.
Legacy crops from the old shared save are not automatically migrated because
the old slot does not identify their owner. Inventory and the other life-sim
systems still use the shared device-local slot. Crop exports include the
selected resident identifier and only restore onto a matching selection.

In vehicles, the joystick is replaced by separate hold-to-steer arrows and
reverse/accelerate buttons. The year and unrelated walking chrome are hidden
while driving. Each locally selected resident has a device-local tank; fuel
drains under power, an empty tank prevents propulsion, and the garage refills
it free. `test:car-mode` checks guest visibility, proximity entry, fuel,
reverse and left/right travel using simultaneous browser touch, exit, and
normal/mirrored phone layouts. `test:farm-mode` checks farming opt-in, sowing,
resident switching, reloading, leaving the acre, and phone layouts.

The user approved device-local selection rather than verified identity for
now. A single Quaternius NormalCar1 (CC0) appears near the selected resident's
house; garage purchases and the earlier buggy/Kenney vehicles were removed.
The car is incorporated in application JavaScript rather than offered as a
standalone model download, but client-side content cannot be made immune to
extraction. A raycast probe found a parking position obstructed by village
scenery; candidate positions now check for clearance. Another probe found that
the mirrored GLB's zero-alpha masked materials made it invisible in Three.js;
the conversion fixes alpha, with an asset test to catch regressions.

Still outstanding: actual ownership authentication, broader visual/gameplay
redesign and physical Android playability. The supplied CGTrader pack is not
shipped; the user approved Quaternius as an alternative. The reference images
are visual targets, not representations of the current game. Screenshots and
browser tests are not a physical device or APK release test.

### Validation status (latest changes)

Build, `test:checks`, smoke, slices (10/10), accessibility (6/6),
playability (14/14), lobby, farm mode, car mode, service-worker and audit
screenshots passed in headless Chromium. Typecheck remains record-only: 226
errors, matching the prior baseline. These checks do not establish performance
or controls on a physical Android device. Vehicle position resets near home on
re-entry; obstacle avoidance for driving remains incomplete.


## Drive car and new game UI follow-up

The supplied `car_a01_002` and texture atlas are incorporated into the loader;
the original FBX and RAR are not in the public build. Four wheel meshes are
separated and use dedicated steering pivots, signed Rapier wheel rotation,
and visual suspension travel. Vehicle-only terrain uses a 1 m grid, versus the
previous 15.625 m grid. A flat-ground rig probe measures the settled body
offset; the browser test compares all four tyre bottoms with the actual home
surface. A swept, three-disc footprint stops the chassis against streamed
solids and houses and allows backing away. These are approximations: the
chassis remains locked upright and obstacle coverage follows streamed world
collision data, not a complete physics scene.

The lobby now has a full-screen village backdrop, play and game tabs; Farm,
Garage and Character panels use a green/gold game presentation. New users
start with the CC0 MakeHuman male using Quaternius motion clips, with existing
selections retained. Its authored +Z forward axis is corrected to match the
walk motor's -Z heading. Generated lobby art and car/character preview images
are marked as such and are not evidence of game-world visual fidelity. The
existing world is still stylized and does not reproduce the reference art.
Device-local selection is not proof of ownership. The branch is not an Android
release: physical Android performance, control feel, model loading, install and
upgrade remain to be checked. Do not call the full redesign finished based on
headless tests or screenshots alone.

## Automatic loading and reference-style screens

The home route now immediately presents an illustrated loading screen and
starts the world without a click. Once ready, the player can open the lobby;
the internal preload route is removed from the URL so reloading the home page
repeats this flow. Explicit world deep links and the performance harness retain
their previous entry behavior. There is a retry path if startup fails. The
world HUD has a lobby button, and the community atlas is returned to paper mode
before it is shown.

The lobby uses a full-body image of the selected preset, real wallet balance,
and buttons for the implemented screens. Character and garage are full-screen
layouts; the character controls choose and save the available presets, not
independent hair or clothing parts. The farm palette selects the existing
plant/water/harvest tools (the contextual action performs the operation), and
the driving HUD has a real brake in addition to reverse, steering, and gas.
The inventory screen now renders the actual item/count pairs.

These are **reference-inspired, not exact replicas**. The reference images are
concept art, not available 3D scene or modular character assets: the playable
world remains stylized, there is no reference-matching customizable character,
and the garage does not implement the upgrades or condition systems shown in
the picture. The later vehicle-catalogue follow-up adds the supplied vehicles. The full-body lobby figure is a still
preview, not a live 3D avatar. Physical Android/Brave performance and visual
fidelity have not been validated, and a branch push is not proof of a website
or APK release.

## Vehicle catalogue, coasting and rendering follow-up

Twelve grouped cars, trucks and tractors from the supplied FBX are incorporated
in one lazy-loaded, meshopt-compressed game module. The garage shows rendered
previews and saves a device-local selection. Guests and residents can use the
free temporary test-drive button without selecting a home; the test vehicle
remains parked until another vehicle is selected or the world is left. A selected resident's persistent vehicle is replaced near
their home; all variants use their own wheel positions and radii.
The named window surfaces use a translucent glossy material; brake and turn
lenses respond to driving input. Extra truck and trailer wheels rotate about
separate pivots. Attached implements and trailers remain rigid, not articulated,
and only four raycast wheels physically support each vehicle.

Releasing throttle no longer engages the parked hold or an implicit wheel
brake. Low rock tops stream into the vehicle physics world; taller rocks and
houses use the swept footprint collision gate. The driving camera targets the
whole vehicle and no longer advances the walking motor while seated. Mobile
rendering has a higher pixel floor and antialiasing. These improve the reported
issues but have not been measured on a physical Android phone, and the higher
render resolution may affect frame rate on weak devices. Device-local resident
selection remains an interim feature, not authenticated ownership.

`npm run test:vehicles` selects and touch-drives every supplied variant in
Chromium, checks window material and wheel contacts, and checks extra-wheel
rotation; `check-vehicle-rocks` exercises a real Rapier wheel over a low rock.
The car browser test samples character visibility, canvas resolution, parked
camera motion, and the brake/turn lights. These are not a substitute for an
installed-APK, real-handset, long-distance road and obstacle playtest.

### Reference-inspired gameplay follow-up (branch work)

The opening uses an AI-assisted edit of the user-provided reference. Milestones
cover initial routing, scene/assets and saved state, not byte-counted downloads;
other terrain and assets stream later. The lobby and world are inspired by the
screens, not pixel-exact replicas. Rights to the supplied reference art have not
been independently verified.

An active walking bookmark, resident home, or guest spawn is selected on start.
A full-state geographic relief map has zoom and pan and shows the player and
current-session vehicle with a direct-line bearing and distance, not turn-by-turn
road navigation. A parked vehicle position is not restored between world sessions.

The garage now supports local ownership and buying, progression locks, free
test drives, paint tint and three paid engine upgrades. Paint multiplies the
shared atlas rather than isolating body panels. The default car is owned and
prices/progression are local game rules, not account entitlements. Device-local
resident selection is not authenticated ownership.

The avatar screen has a 3D preview, colours, and same-gender modular garments
and compatible hairstyles for Quaternius models. The realistic and classic rigs
cannot use those modular parts, and compatible meshes can have small animated
seams because the original models do not all share identical bind poses.
Houses have per-resident roof and wall colours, roof styles, compound-wall
finishes and optional visual-only benches, potted plants and lanterns. These
are fixed cosmetic choices, not a general furniture placement system. The
farming tools add prepared soil, crop choice and a fertilizer bonus; fishing has
an optional purchasable bait that shortens waits. Resource counters display actual
inventory quantities and wallet balance; they are not hunger or thirst meters.
Life inventory, economy, quest, fishing and building data are restored from the
local save, with queued snapshots to avoid out-of-order ordinary writes.

Browser automation and unit checks are not substitutes for an installed APK,
physical Android/Brave testing, exhaustive art review or long-distance vehicle
and obstacle testing. The higher mobile resolution/antialiasing can affect
performance on weaker phones. An earlier branch revision was deployed; the
subsequent startup and visual follow-up has not been deployed.

The repository's TypeScript check is not currently clean (`npm run typecheck`
reported 232 diagnostics after the visual follow-up versus 244 at commit `a05f33d`); the existing check script uses
`@ts-check` in parts of a primarily JavaScript codebase. A synthetic web-payload
archive verified 6,683 built files and 30,749 local links; it was not a signed
APK and does not establish installability on a device.

## Startup and interface follow-up

The initial splash is the first body element, and the old community page is
kept out of view until the lobby overlay is ready. The community page remains
available through its lobby control. The portrait garage preview is contained
within its own stage; landscape garage filters, stage, carousel, and details
use separate grid areas. Lobby, settings, inventory and customization chrome
use a shared dark-teal, wood and gold palette. The garage and character scenes
are AI-generated backgrounds derived from user-supplied references; their
underlying reference rights have not been independently verified.

These changes are not an exact recreation of the references. The backgrounds
are illustrations and the supplied vehicle and avatar models, world geometry,
lighting, props and animations differ significantly from the mockups. Portrait
screens necessarily rearrange the landscape compositions. Pixel-accurate,
interactive parity would require suitable authored 3D models, environments,
animations and layered UI artwork, plus visual review on real target devices.

## Reference-art and model-preview follow-up

The lobby and game panels use scalable wood/teal, gold and parchment plaque
art with live English/Telugu text. Landscape garage puts its filters, vehicle,
carousel and customizations in separate regions; portrait rearranges them so
the controls remain touchable. The selected actor is rendered in the lobby
and character screen from an isolated clone of the in-world model; the
realistic male uses its higher-detail 45,000-triangle LOD0 in the world and
preview. Vehicle, character and
house preview cameras fit the model bounds, resize with the viewport and use
up to 2x device pixel ratio with a two-megapixel cap. Preview scenes are
static and disposed when closed. The older statement about a still lobby
figure no longer applies when a model preview loads; an image is retained as
a fallback. Other underlying game assets are unchanged. The more detailed in-world avatar
may cost performance on low-tier devices.

The mockups are flattened images, and these redrawn plaques, system icon paths,
licensed fonts and generated backgrounds are not pixel-identical artwork. The
full 3D world and vehicle meshes also remain the ones actually shipped. The
reference rightsholders and generated-background derivative rights remain
unverified. Android hardware performance and real-device display still need
verification; the test browser uses software rendering.
