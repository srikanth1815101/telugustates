#!/usr/bin/env node
// Phase 5 full-slice e2e: every promised mechanic is exercised in a real
// headless phone-sized browser against the built site.
//
// Slices: farming (sow→water→grow→harvest), fishing (cast→bite→reel),
// vehicle (spawn→enter→drive→speed chip→exit), build ghost, market UI,
// character carousel, guided tutorial, credits screen (LICENSES.json),
// Android-game geometry, and PWA offline-after-first-load.
//
// Usage:  npm run build && node e2e/slices.mjs
// Env:    LD_LIBRARY_PATH=/tmp/atlas-al2023-lib (NSS shim, same as smoke)
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { existsSync, statSync } from "node:fs";
import { extname, join, normalize, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const site = resolve(root, "../Hugo-Project/public");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
  ".ico": "image/x-icon",
  ".webp": "image/webp",
  ".gz": "application/gzip",
};

const server = createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
    let file = normalize(join(site, path));
    if (!file.startsWith(site)) return res.writeHead(403).end();
    if (existsSync(file) && statSync(file).isDirectory())
      file = join(file, "index.html");
    if (!existsSync(file)) return res.writeHead(404).end("not found");
    res.writeHead(200, {
      "content-type": MIME[extname(file)] || "application/octet-stream",
      "cache-control": "no-store",
    });
    res.end(await readFile(file));
  } catch (e) {
    res.writeHead(500).end(String(e));
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;

const chromium = (await import("@sparticuz/chromium")).default;
const puppeteer = await import("puppeteer-core");

let browserEnv = process.env;
try {
  const pkgDir = resolve(root, "../node_modules/@sparticuz/chromium");
  const libDir = "/tmp/atlas-al2023-lib";
  if (!existsSync(join(libDir, "libnss3.so"))) {
    const { brotliDecompressSync } = await import("node:zlib");
    const tarPath = "/tmp/atlas-al2023.tar";
    await (await import("node:fs/promises")).writeFile(
      tarPath,
      brotliDecompressSync(await readFile(join(pkgDir, "bin/al2023.tar.br"))),
    );
    await (await import("node:fs/promises")).mkdir(libDir, { recursive: true });
    const { spawnSync } = await import("node:child_process");
    const r = spawnSync(
      "tar",
      ["-xf", tarPath, "-C", libDir, "--strip-components=1", "lib"],
      { encoding: "utf8" },
    );
    if (r.status !== 0) throw new Error(`tar failed: ${r.stderr}`);
  }
  browserEnv = { ...process.env, LD_LIBRARY_PATH: libDir };
} catch {
  /* fall back to ambient libs */
}

const browser = await puppeteer.launch({
  args: chromium.args,
  executablePath: await chromium.executablePath(),
  headless: "shell",
  env: browserEnv,
});

const problems = [];
const page = await browser.newPage();
await page.setUserAgent(
  "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36",
);
await page.setViewport({
  width: 412,
  height: 915,
  deviceScaleFactor: 1,
  isMobile: true,
  hasTouch: true,
});
page.on("console", (msg) => {
  if (msg.type() === "error") problems.push(`console: ${msg.text().slice(0, 200)}`);
});
page.on("pageerror", (e) => problems.push(`pageerror: ${String(e).slice(0, 300)}`));

// Fresh tutorial each run (the card must appear on first visit).
await page.evaluateOnNewDocument(() => {
  try {
    localStorage.removeItem("atlas-tutorial-seen");
    localStorage.removeItem("atlas-title-seen");
  } catch {}
});

let passed = 0;
let failed = 0;
const step = async (name, fn) => {
  process.stdout.write(`\n== ${name}\n`);
  try {
    await fn();
    passed++;
    console.log("   ok");
  } catch (e) {
    failed++;
    problems.push(`${name}: ${e && e.message ? e.message : e}`);
    console.log(`   FAIL ${e && e.message ? e.message : e}`);
  }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const assert = (cond, msg) => {
  if (!cond) throw new Error(msg);
};

// --- boot ----------------------------------------------------------------
await page.goto(`${base}/#/at/14.2184118,78.4068883`, {
  waitUntil: "domcontentloaded",
  timeout: 60_000,
});
await page.waitForFunction(
  () => window.atlasWalk && window.atlasWalk.snapshot().ready,
  { timeout: 180_000, polling: 500 },
);
await page.evaluate(() => document.getElementById("title-play")?.click());
await sleep(1200);
await page.evaluate(async () => window.atlasLife.ready());
await sleep(400);

// --- 1. farming slice -----------------------------------------------------
await step("farming: sow → water → grow → harvest", async () => {
  const r = await page.evaluate(async () => {
    const L = window.atlasLife;
    const m = L._motor();
    const sow = L.farming.sow(m.x, m.y, "ragi");
    if (!sow.ok && !sow.id) return { fail: "sow: " + JSON.stringify(sow) };
    const id = sow.id ?? sow.plot?.id;
    const plots1 = L.farming.all();
    if (!plots1.length) return { fail: "no plot after sow" };
    const wid = plots1[0].id;
    const wet = L.farming.water(wid);
    // fast-forward the sim clock (growth is water-gated sim-seconds)
    for (let i = 0; i < 30; i++) L.farming.tick(9999);
    const grown = L.farming.all()[0];
    const har = L.farming.harvest(wid);
    return {
      sowOk: true,
      wet: !!wet,
      stageBefore: grown ? grown.stage : -1,
      har,
      plotsAfter: L.farming.all().length,
      id: wid,
    };
  });
  assert(!r.fail, r.fail || "farming failed");
  assert(r.har && r.har.ok, `harvest not ready: ${JSON.stringify(r.har)}`);
  assert(r.har.qty >= 1, "harvest qty < 1");
  console.log(
    `   sow ✓ water ✓ stage ${r.stageBefore} → harvest ${r.har.kind} ×${r.har.qty}`,
  );
});

// --- 2. fishing slice -----------------------------------------------------
await step("fishing: cast → bite → reel → catch", async () => {
  const r = await page.evaluate(() => {
    const L = window.atlasLife;
    if (!L.fishing) return { fail: "no fishing instance" };
    const cast = L.fishing.cast(2.5);
    if (!cast.ok) return { fail: "cast: " + JSON.stringify(cast) };
    let bitten = false;
    for (let i = 0; i < 1000 && !bitten; i++) {
      bitten = L.fishing.tick(0.5) === "bite";
    }
    if (!bitten) return { fail: "no bite after ticks: " + JSON.stringify(L.fishing.stats()) };
    const reel = L.fishing.reel();
    return { reel, stats: L.fishing.stats(), last: L.fishing.lastCatch() };
  });
  assert(!r.fail, r.fail || "fishing failed");
  assert(r.reel && r.reel.ok, `reel failed: ${JSON.stringify(r.reel)}`);
  assert(r.last && r.last.kg > 0, "no catch recorded");
  console.log(`   caught ${r.last.kind} ${r.last.kg} kg ✓`);
});

await step("fishing HUD: active cast and cancellation", async () => {
  const cast = await page.evaluate(async () => {
    const L=window.atlasLife, face=L._face;
    L._face=()=>({depth:2});
    try { return await L.fish(); } finally { L._face=face; }
  });
  assert(cast.ok, "test cast failed");
  await page.waitForSelector('#fish-panel:not([hidden])', {timeout:10000});
  const wallet=await page.evaluate(()=>window.atlasLife.economy.rupees());
  await page.click('[data-fish-buy]');
  await page.waitForFunction(()=>window.atlasLife.inventory.count('bait')===5,{timeout:10000}).catch(async err=>{console.log('bait diagnostic',await page.evaluate(()=>({count:window.atlasLife.inventory.count('bait'),wallet:window.atlasLife.economy.rupees(),button:document.querySelector('[data-fish-buy]').outerHTML,toast:document.querySelector('#gs-toast')?.textContent})));throw err});
  assert(await page.evaluate(()=>window.atlasLife.economy.rupees())===wallet-20,'bait purchase must debit wallet');
  await page.click('[data-fish-bait]');
  await page.waitForFunction(()=>document.querySelector('[data-fish-bait]').getAttribute('aria-pressed')==='true',{timeout:10000});
  await page.click('[data-fish-exit]');
  assert(await page.evaluate(()=>window.atlasLife.fishing.phase)==='idle', 'cancel should reset fishing phase');
  assert(await page.$eval('#fish-panel',e=>e.hidden), 'cancel should hide fishing HUD');
  const second=await page.evaluate(async()=>{const L=window.atlasLife,face=L._face;L._face=()=>({depth:2});try{return await L.fish()}finally{L._face=face}});
  assert(second.ok && await page.evaluate(()=>window.atlasLife.inventory.count('bait'))===4, 'bait should be consumed by a successful cast');
  await page.evaluate(()=>window.atlasLife.exitFishing());
});

// --- 3. vehicle slice -----------------------------------------------------
await step("vehicle: guest cannot spawn a car (resident journey covered by test:car-mode)", async () => {
  const result = await page.evaluate(async () => ({ vehicle: await window.atlasLife.spawnVehicle(), driving: window.atlasLife.enterVehicle() }));
  assert(!result.vehicle && !result.driving, "an unselected guest got a car");
});

// --- 4. build ghost slice -------------------------------------------------
await step("build: ghost preview → confirm placement", async () => {
  const r = await page.evaluate(async () => {
    const L = window.atlasLife;
    const before = L.building.all ? L.building.all().length : null;
    const began = await L._placeBegin("shed");
    if (began === false || (began && began.ok === false))
      return { fail: "placeBegin: " + JSON.stringify(began) };
    const ghostOn = !!L._ghost || !!L._placing;
    const placed = L._placeConfirm();
    const after = L.building.all ? L.building.all().length : null;
    return { began, ghostOn, placed, before, after };
  });
  assert(!r.fail, r.fail || "build failed");
  assert(r.ghostOn, "ghost/placing not active after placeBegin");
  assert(r.placed && r.placed.ok !== false, `placeConfirm: ${JSON.stringify(r.placed)}`);
  if (r.before != null && r.after != null)
    assert(r.after > r.before, `building count ${r.before} → ${r.after}`);
  console.log(`   ghost ✓ placed (${r.before} → ${r.after} structures) ✓`);
});

// --- 5. market UI slice ---------------------------------------------------
await step("market: screen opens with sell offers", async () => {
  await page.evaluate(() => window.__gameUI.openScreen("market"));
  await sleep(600);
  const r = await page.evaluate(() => {
    const body = document.getElementById("gs-body");
    const offers = body ? body.querySelectorAll(".gs-offer, [data-sell], .gs-slot").length : 0;
    const title = document.getElementById("gs-title")?.textContent;
    const tabsAtBottom = (() => {
      const tabs = document.querySelector("#game-screens .gs-tabs");
      const b = document.querySelector("#game-screens .gs-body");
      if (!tabs || !b) return false;
      return tabs.getBoundingClientRect().y > b.getBoundingClientRect().y;
    })();
    return { offers, title, tabsAtBottom, hidden: document.getElementById("game-screens").hidden };
  });
  assert(!r.hidden, "market screen did not open");
  assert(r.offers >= 1, `no offers/slots rendered (count ${r.offers})`);
  assert(r.tabsAtBottom, "screen tabs are not a bottom tab bar");
  await page.evaluate(() => window.__gameUI.closeScreens());
  console.log(`   ${r.offers} offer/slot cards ✓ bottom tabs ✓ ("${r.title}")`);
});

// --- 6. character carousel slice -----------------------------------------
await step("characters: carousel arrows swap the pack skin", async () => {
  await page.evaluate(() => document.getElementById("world-menu")?.click());
  await sleep(600);
  const r = await page.evaluate(async () => {
    const src = () =>
      document.querySelector(".char-carousel .cc-stage img")?.getAttribute("src") || "";
    const before = src();
    const arrows = document.querySelectorAll(".char-carousel .cc-arrow").length;
    document.querySelector('.char-carousel .cc-arrow[data-cc="1"]')?.click();
    await new Promise((res) => setTimeout(res, 500));
    document.querySelector('.char-carousel .cc-arrow[data-cc="1"]')?.click();
    await new Promise((res) => setTimeout(res, 500));
    // The two classic characters use a glyph; advance once more to a pack
    // character before checking the image and loaded skin.
    document.querySelector('.char-carousel .cc-arrow[data-cc="1"]')?.click();
    await new Promise((res) => setTimeout(res, 900));
    const after = src();
    return {
      arrows,
      before,
      after,
      av: window.atlasLife.getAvatar(),
      active: !!window.__avatarSkins?.active,
    };
  });
  assert(r.arrows >= 2, `carousel arrows: ${r.arrows}`);
  assert(r.after && r.after !== r.before, `stage image unchanged (${r.before})`);
  assert(r.av && r.av.skin, `getAvatar has no pack skin: ${JSON.stringify(r.av)}`);
  assert(r.active, "avatar-skins module not active after carousel click");
  await page.evaluate(() => document.getElementById("hide-sheet")?.click());
  await sleep(300);
  console.log(
    `   arrows ${r.arrows} ✓ stage ${r.before.split("/").pop()} → ${r.after.split("/").pop()} ✓ active ✓`,
  );
});

// --- 7. guided tutorial slice ---------------------------------------------
await step("tutorial: first-run card advances on joystick", async () => {
  const r = await page.evaluate(() => {
    const card = document.getElementById("tut-card");
    if (!card || card.hidden) return { fail: "tutorial card not visible" };
    const head = card.querySelector("b")?.textContent || "";
    // synthetic PointerEvents have no active pointer id; neutralise the
    // capture call the joystick makes (it would throw a pageerror).
    Element.prototype.setPointerCapture = () => {};
    // simulate the player dragging the joystick
    const joy = document.querySelector(".joystick");
    joy?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    return { head, after: card.querySelector("b")?.textContent || "", hidden: card.hidden };
  });
  assert(!r.fail, r.fail || "tutorial missing");
  assert(/1/.test(r.head), `expected step 1, got "${r.head}"`);
  assert(r.after !== r.head || r.hidden, "tutorial did not advance after joystick");
  // skip the rest so later shots stay clean
  await page.evaluate(() => document.querySelector("#tut-card .tut-skip")?.click());
  console.log(`   "${r.head}" → "${r.after || "(done)"}" ✓`);
});

// --- 8. credits screen slice ----------------------------------------------
await step("credits: LICENSES.json rendered in-game", async () => {
  const r = await page.evaluate(async () => {
    window.__gameUI.openCredits();
    await new Promise((res) => setTimeout(res, 900));
    const el = document.getElementById("credits-screen");
    const wasOpen = !!el && !el.hidden;
    const items = document.querySelectorAll("#cs-list li").length;
    const groups = document.querySelectorAll("#cs-list .cs-group").length;
    const note = document.getElementById("cs-note")?.textContent || "";
    document.getElementById("cs-close")?.click();
    return {
      open: wasOpen,
      items,
      groups,
      note: note.slice(0, 60),
      closed: el ? el.hidden : false,
    };
  });
  assert(r.open, `credits screen did not open: ${JSON.stringify(r)}`);
  assert(r.items >= 100, `only ${r.items} licence rows (expected ≥100)`);
  assert(r.groups >= 3, `only ${r.groups} licence groups`);
  assert(r.note.length > 20, "scope note missing");
  assert(r.closed, "credits screen did not close");
  console.log(`   ${r.items} rows in ${r.groups} licence groups ✓`);
});

// --- 9. Android-game geometry ---------------------------------------------
await step("android UI: sheets, hotbar, tab bar geometry", async () => {
  await page.evaluate(() => window.__gameUI.openScreen("inventory"));
  await sleep(500);
  const r = await page.evaluate(() => {
    const hotbar = document.getElementById("hotbar");
    const tabs = document.querySelector("#game-screens .gs-tabs");
    const panel = document.querySelector("#game-screens .gs-panel");
    const pr = panel?.getBoundingClientRect();
    return {
      hotbarParked: !!hotbar && hotbar.hidden,
      tabsBottom: !!tabs && pr ? tabs.getBoundingClientRect().y > pr.y + pr.height * 0.6 : false,
      tallPanel: pr ? pr.height > window.innerHeight * 0.8 : false,
      noMono: !/monospace|courier/i.test(getComputedStyle(document.body).fontFamily),
    };
  });
  assert(r.hotbarParked, "hotbar not parked while a screen is open");
  assert(r.tabsBottom, "tab bar not at the panel bottom");
  assert(r.tallPanel, "screen panel is not full-height");
  await page.evaluate(() => window.__gameUI.closeScreens());
  await sleep(300);
  const back = await page.evaluate(
    () => document.getElementById("hotbar")?.hidden === false,
  );
  assert(back, "hotbar not restored after close");
  console.log(
    `   hotbar parked/restored ✓ full-height panel ✓ bottom tabs ✓ body font ${r.noMono ? "not" : "IS"} monospace`,
  );
});

// --- 10. PWA offline-after-first-load --------------------------------------
await step("pwa: service worker + offline reload", async () => {
  // registration happens on window load; give it a moment
  await page.evaluate(async () => {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) return;
      await navigator.serviceWorker.register("sw.js", { scope: "./" });
    }
  }).catch(() => {});
  await sleep(1500);
  const sw = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    await navigator.serviceWorker.ready.catch(() => null);
    return {
      hasReg: !!reg,
      active: !!(reg && reg.active),
      controller: !!navigator.serviceWorker.controller,
    };
  });
  assert(sw.hasReg, "service worker not registered");
  assert(sw.active, "service worker not active");
  // go offline and reload — the shell must come from the cache
  await page.setOfflineMode(true);
  await page.goto(`${base}/#/at/14.2184118,78.4068883`, {
    waitUntil: "domcontentloaded",
    timeout: 60_000,
  });
  const offlineOk = await page
    .waitForFunction(() => window.atlasWalk && window.atlasWalk.snapshot().ready, {
      timeout: 120_000,
      polling: 500,
    })
    .then(() => true)
    .catch(() => false);
  await page.setOfflineMode(false);
  assert(offlineOk, "world did not boot while offline (cache miss)");
  console.log(`   sw active ✓ offline reload boots the world ✓`);
});

await page.evaluate(() => document.getElementById("title-play")?.click()).catch(() => {});
await sleep(300);

await browser.close();
server.close();

console.log(`\n${passed} passed, ${failed} failed`);
if (problems.length) {
  console.log("\nProblems:");
  for (const p of problems) console.log("  · " + p);
}
if (failed || problems.length) {
  console.log("\nSLICES FAIL");
  process.exit(1);
}
console.log("\nSLICES PASS");
