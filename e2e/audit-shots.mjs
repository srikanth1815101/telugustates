#!/usr/bin/env node
// Phase 0 audit: phone-sized screenshots of the current build.
//
// Captures the screens the master prompt asks for (title/home, HUD while
// walking, Life panel, sowing context, vehicle spawn and riding) at
// 412x915, 360x800 and 800x360 (landscape) with a mobile UA + touch.
// Screens that do not exist yet (inventory, market, journal…) are absent
// by definition and are recorded as findings in docs/GAME-AUDIT.md.
//
// Usage:  npm run build && node e2e/audit-shots.mjs
// Output: docs/audit/*.png
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { existsSync, statSync } from "node:fs";
import { extname, join, normalize, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const site = resolve(root, "../Hugo-Project/public");
const out = resolve(root, "../docs/audit");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
  ".ico": "image/x-icon",
  ".webp": "image/webp",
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

// Same NSS/NSPR shim as smoke.mjs (sparticuz targets Amazon Linux).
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
  /* fall back to ambient libraries */
}

const browser = await puppeteer.launch({
  args: [
    ...chromium.args,
    "--enable-unsafe-swiftshader",
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--ignore-gpu-blocklist",
    "--autoplay-policy=no-user-gesture-required",
  ],
  executablePath: await chromium.executablePath(),
  env: browserEnv,
  headless: true,
  protocolTimeout: 300_000,
});

const problems = [];
const note = (m) => console.log(`  · ${m}`);

const page = await browser.newPage();
// Boot the audit with a pack character equipped (Quaternius CC0 farmer)
// so the walking shots exercise avatar-skins.js, not the classic walker.
await page.evaluateOnNewDocument(() => {
  try {
    localStorage.setItem(
      "atlas-field-v5",
      JSON.stringify({ skin: "char_m_farmer" }),
    );
  } catch {}
});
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

await mkdir(out, { recursive: true });
const shot = async (name) => {
  const file = join(out, name);
  await page.screenshot({ path: file });
  note(name);
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// --- 1. title / home at the primary phone size ----------------------------
console.log("\n== title/home 412x915");
await page.goto(`${base}/`, { waitUntil: "networkidle0", timeout: 60_000 });
await page.waitForSelector("#district-grid > *", { timeout: 30_000 });
await shot("01-title-home-412x915.png");

// --- 2. world HUD while walking -------------------------------------------
console.log("\n== world boots (hash route, no perf harness)");
await page.goto(`${base}/#/at/14.2184118,78.4068883`, {
  waitUntil: "domcontentloaded",
  timeout: 60_000,
});
await page.waitForFunction(
  () => window.atlasWalk && window.atlasWalk.snapshot().ready,
  { timeout: 180_000, polling: 500 },
);
// The sim clock boots at night (00:27); force daylight so the audit shots
// show the world, not a dark frame.
await page.evaluate(() => {
  const sel = document.getElementById("light");
  if (sel) {
    sel.value = "day";
    sel.dispatchEvent(new Event("change", { bubbles: true }));
  }
});
// Capture the in-game title screen before dismissing it.
await shot("00-title-game-412x915.png");
await page.evaluate(() => document.getElementById("title-play")?.click());
await sleep(700);
// wait for the chosen skin GLB to finish loading (falls back silently)
await page
  .waitForFunction(() => window.__avatarSkins?.active === true, {
    timeout: 30_000,
    polling: 500,
  })
  .catch(() => problems.push("avatar skin never became active"));
await sleep(2500); // let the first frames settle
await shot("02-hud-walk-412x915.png");

// --- 3. Market screen ------------------------------------------------------
console.log("\n== market screen");
await page.evaluate(() => window.__gameUI?.openScreen("market"));
await sleep(600);
await shot("03-market-screen-412x915.png");
await page.evaluate(() => window.__gameUI?.closeScreens());
await sleep(300);

// --- 3b. Settings sheet with the character carousel ------------------------
console.log("\n== settings character carousel");
await page.evaluate(() => document.getElementById("world-menu")?.click());
await sleep(900);
await shot("10-settings-character-412x915.png");
await page.evaluate(() => document.getElementById("hide-sheet")?.click());
await sleep(400);

// Farming-mode screenshots are captured by test:farm-mode using a selected
// resident and the actual on-acre opt-in flow, rather than sowing via an API.

// --- 5. resident car near home ----------------------------------------------
console.log("\n== resident car near home");
const resident = JSON.parse(await readFile(join(site, "catalog.json"), "utf8")).houses.find(h => h.court?.gate);
await page.evaluate(id => {
  localStorage.setItem("atlas-resident-id-v1",id);
  localStorage.setItem("atlas-tutorial-seen","1");
}, resident.u);
// Use the actual home route, which streams the correct local terrain.
await page.goto(`${base}/?audit=car#/u/${resident.u}`, {waitUntil:"domcontentloaded",timeout:60000});
await page.waitForFunction(() => window.atlasWalk?.snapshot?.()?.ready && window.atlasLife?._place && window.__gameUI, {timeout:180000});
await page.evaluate(() => {
  window.__gameUI.dismissTitle();
  const sel=document.getElementById("light"); if(sel) { sel.value="day"; sel.dispatchEvent(new Event("change",{bubbles:true})); }
});
await page.waitForFunction(() => window.atlasLife?.hasResident && !!window.atlasLife._vehicle, {timeout:120000});
await page.evaluate(() => {
  const L=window.atlasLife, r=L._vehicle.rig, p=r.position(), q=r.rotation();
  const fx=2*(q.x*q.z+q.w*q.y), fz=1-2*(q.x*q.x+q.y*q.y);
  const [x,y]=L._unscene(p.x-fx*2.8,p.z-fz*2.8);
  L._place(x,y,L._ground(x,y));
});
await page.waitForFunction(() => document.querySelector('#farm-act')?.dataset.key==='game.drive', {timeout:30000});
await sleep(1500);
await shot("05-vehicle-spawn-412x915.png");

// --- 6. enter through the proximity prompt ----------------------------------
console.log("\n== vehicle ride");
await page.click('#farm-act');
await page.waitForFunction(() => window.atlasLife._drive, {timeout:30000});
await sleep(2000);
await shot("06-vehicle-rider-412x915.png");
await page.evaluate(() => window.atlasLife.exitVehicle());

// --- 7. 360x800 portrait ---------------------------------------------------
console.log("\n== 360x800");
await page.setViewport({
  width: 360,
  height: 800,
  deviceScaleFactor: 1,
  isMobile: true,
  hasTouch: true,
});
await sleep(1200);
await shot("07-hud-walk-360x800.png");

// --- 8/9. 800x360 landscape: HUD + panel ----------------------------------
console.log("\n== 800x360 landscape");
await page.setViewport({
  width: 800,
  height: 360,
  deviceScaleFactor: 1,
  isMobile: true,
  hasTouch: true,
});
await sleep(1200);
await shot("08-hud-landscape-800x360.png");
await page.evaluate(() => window.__gameUI?.openScreen("inventory"));
await sleep(600);
await shot("09-inventory-landscape-800x360.png");

await browser.close();
server.close();

console.log(`\nScreenshots written to docs/audit/`);
if (problems.length) {
  console.log(`\n${problems.length} page problem(s) observed:`);
  for (const p of [...new Set(problems)].slice(0, 12)) console.log(`  ! ${p}`);
  process.exitCode = 0; // audit still succeeded; findings feed GAME-AUDIT.md
}
