#!/usr/bin/env node
// Mobile playability regression: geometry, real touch input, and controls.
//
// 1. Geometry: no interactive chrome may cover the joystick (or the
//    hotbar / coach-mark), at all three phone viewports; hit-testing at
//    the stick's centre must land on the stick itself.
// 2. Feel: a touch-pointer drag on the joystick walks the character,
//    releases cleanly, and the tutorial step advances.
// 3. Buttons: hotbar slots, sprint and the contextual action button are
//    tappable (hit-test returns the control itself).
//
// Usage:  npm run build && node e2e/playability.mjs
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync, statSync } from "node:fs";
import { extname, join, normalize, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { ACRE } from "../Hugo-Project/static/js/metres.js";

const root = dirname(fileURLToPath(import.meta.url));
const site = resolve(root, "../Hugo-Project/public");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json; charset=utf-8",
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
  /* ambient libs */
}

const browser = await puppeteer.launch({
  args: chromium.args,
  executablePath: await chromium.executablePath(),
  headless: "shell",
  env: browserEnv,
});

const problems = [];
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

const VIEWPORTS = [
  [412, 915],
  [360, 800],
  [800, 360],
];

const page = await browser.newPage();
await page.setUserAgent(
  "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36",
);
page.on("pageerror", (e) => problems.push(`pageerror: ${String(e).slice(0, 300)}`));
page.on("console", (msg) => {
  if (msg.type() === "error") problems.push(`console: ${msg.text().slice(0, 200)}`);
});

await page.evaluateOnNewDocument(() => {
  try {
    localStorage.removeItem("atlas-tutorial-seen");
    localStorage.removeItem("atlas-title-seen");
  } catch {}
});

async function boot(w, h) {
  await page.setViewport({
    width: w,
    height: h,
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
  });
  await page.goto(`${base}/#/at/14.2184118,78.4068883`, {
    waitUntil: "domcontentloaded",
    timeout: 60_000,
  });
  await page.waitForFunction(
    () => window.atlasWalk && window.atlasWalk.snapshot().ready,
    { timeout: 180_000, polling: 500 },
  );
  await page.evaluate(() => document.getElementById("title-play")?.click());
  await sleep(2200);
}

// ---- geometry helper (runs inside the page) ------------------------------
const GEOMETRY = (showDoor = false, showPlace = false) => {
  const place = document.querySelector("#place-bar");
  const placeWasHidden = place?.hidden;
  if (showPlace && place) place.hidden = false;
  const door = document.querySelector("#use-door");
  const doorWasHidden = door?.hidden;
  const doorLabel = door?.querySelector("span");
  const oldLabel = doorLabel?.textContent;
  if (showDoor && door) { door.hidden = false; doorLabel.textContent = "Enter house"; }
  const joy = document.querySelector(".joystick");
  if (!joy) return { fail: "no joystick" };
  const jr = joy.getBoundingClientRect();
  if (jr.width < 90) return { fail: `joystick only ${Math.round(jr.width)}px` };
  const inter = (a, b) =>
    !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
  const area = (a, b) => {
    const w = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
    const h = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    return Math.round(w * h);
  };
  const cands = [
    "#hotbar",
    "#place-bar",
    "#tut-card",
    "#hop",
    "#pace",
    "#farm-act",
    "#inv-btn",
    ".walk-tip",
    "#use-door",
  ];
  const joyHits = [];
  for (const sel of cands) {
    const el = document.querySelector(sel);
    if (!el || el.hidden) continue;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") continue;
    if (cs.pointerEvents === "none") continue; // toasts etc. cannot block input
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (inter(jr, r)) joyHits.push(`${sel}(${area(jr, r)}px²)`);
  }
  // hotbar must also be free of the coach-mark / placement bar
  const hot = document.querySelector("#hotbar");
  const hotHits = [];
  if (hot && !hot.hidden) {
    const hr = hot.getBoundingClientRect();
    for (const sel of ["#tut-card", "#place-bar", ".walk-tip", "#farm-act", "#hop", "#pace", "#inv-btn", "#use-door"]) {
      const el = document.querySelector(sel);
      if (!el || el.hidden) continue;
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      const r = el.getBoundingClientRect();
      if (r.width && inter(hr, r)) hotHits.push(`${sel}(${area(hr, r)}px²)`);
    }
  }
  const cx = jr.left + jr.width / 2;
  const cy = jr.top + jr.height / 2;
  const topAtJoy = document.elementFromPoint(cx, cy);
  const joyOk = !!topAtJoy && (topAtJoy === joy || joy.contains(topAtJoy));
  // spot-check tappability of key buttons
  const taps = {};
  for (const el of document.querySelectorAll("#hotbar .hb-slot, #pace, #farm-act, #hop, #inv-btn")) {
    const sel = el.id ? `#${el.id}` : `#hotbar .hb-slot[data-tool=${el.dataset.tool}]`;
    if (!el || el.hidden) {
      taps[sel] = "absent";
      continue;
    }
    const r = el.getBoundingClientRect();
    if (!r.width) {
      taps[sel] = "zero";
      continue;
    }
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    taps[sel] = hit && (hit === el || el.contains(hit)) ? "ok" : `blocked by ${hit ? hit.tagName + "." + String(hit.className).slice(0, 30) : "nothing"}`;
  }
  if (showDoor && door) {
    const r = door.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    taps["#use-door"] = hit && (hit === door || door.contains(hit)) ? "ok" : `blocked by ${hit?.id || hit?.tagName || "nothing"}`;
    door.hidden = doorWasHidden; doorLabel.textContent = oldLabel;
  }
  if (showPlace && place) place.hidden = placeWasHidden;
  return {
    joy: [Math.round(jr.left), Math.round(jr.top), Math.round(jr.width), Math.round(jr.height)],
    joyHits,
    hotHits,
    joyOk,
    topAtJoy: topAtJoy ? topAtJoy.tagName + "." + String(topAtJoy.className).slice(0, 24) : null,
    taps,
  };
};

// ---- 1. geometry at every viewport --------------------------------------
for (const [w, h] of VIEWPORTS) {
  await step(`geometry ${w}×${h}: stick clear, chrome tappable`, async () => {
    if (w === 412 && h === 915) await boot(w, h);
    else {
      await page.setViewport({
        width: w,
        height: h,
        deviceScaleFactor: 1,
        isMobile: true,
        hasTouch: true,
      });
      await sleep(1200); // relayout
    }
    const r = await page.evaluate(GEOMETRY);
    assert(!r.fail, r.fail);
    assert(r.joyHits.length === 0, `chrome covers joystick: ${r.joyHits.join(", ")}`);
    assert(r.hotHits.length === 0, `covers hotbar: ${r.hotHits.join(", ")}`);
    assert(r.joyOk, `elementFromPoint(stick centre) = ${r.topAtJoy} (not the stick)`);
    assert(Object.keys(r.taps).length >= 9, `missing controls: ${JSON.stringify(r.taps)}`);
    for (const [sel, v] of Object.entries(r.taps)) {
      assert(v === "ok" || v === "absent", `${sel}: ${v}`);
    }
    console.log(
      `   stick ${r.joy[2]}px @${r.joy[0]},${r.joy[1]} clear ✓ hit=${r.topAtJoy} ✓ taps ${Object.entries(r.taps).map(([k, v]) => v).join("/")}`,
    );
  });
}

// Verify the mirrored controls as well, using the same layout class the setting uses.
for (const [w, h] of VIEWPORTS) {
  await step(`geometry ${w}×${h}: mirrored controls`, async () => {
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await page.evaluate(() => document.querySelector("#world").classList.add("left-handed"));
    await sleep(400);
    const r = await page.evaluate(GEOMETRY);
    assert(!r.fail, r.fail);
    assert(r.joyHits.length === 0, `chrome covers mirrored joystick: ${r.joyHits.join(", ")}`);
    assert(r.hotHits.length === 0, `covers hotbar: ${r.hotHits.join(", ")}`);
    assert(r.joyOk, `mirrored joystick centre blocked by ${r.topAtJoy}`);
    assert(Object.keys(r.taps).length >= 9, `missing controls: ${JSON.stringify(r.taps)}`);
    for (const [sel, v] of Object.entries(r.taps)) assert(v === "ok", `${sel}: ${v}`);
    console.log(`   mirrored stick @${r.joy[0]},${r.joy[1]} clear ✓`);
  });
}
await page.evaluate(() => document.querySelector("#world").classList.remove("left-handed"));

// Measure the contextual door button even when no door happens to be nearby.
for (const [w, h] of VIEWPORTS) {
  await step(`geometry ${w}×${h}: contextual door visible`, async () => {
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const r = await page.evaluate(GEOMETRY, true);
    assert(!r.fail, r.fail);
    assert(r.joyHits.length === 0, `door or chrome covers joystick: ${r.joyHits.join(", ")}`);
    assert(r.hotHits.length === 0, `door or chrome covers hotbar: ${r.hotHits.join(", ")}`);
    assert(r.joyOk, `joystick centre blocked by ${r.topAtJoy}`);
    for (const [sel, v] of Object.entries(r.taps)) assert(v === "ok", `${sel}: ${v}`);
  });
}

for (const [w, h] of VIEWPORTS) {
  await step(`geometry ${w}×${h}: placement controls visible`, async () => {
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const r = await page.evaluate(GEOMETRY, false, true);
    assert(!r.fail, r.fail);
    assert(r.joyHits.length === 0, `placement covers joystick: ${r.joyHits.join(", ")}`);
    assert(r.hotHits.length === 0, `placement covers hotbar: ${r.hotHits.join(", ")}`);
    assert(r.joyOk, `joystick centre blocked by ${r.topAtJoy}`);
    for (const [sel, v] of Object.entries(r.taps)) assert(v === "ok", `${sel}: ${v}`);
  });
}

// ---- back to primary viewport for the feel test -------------------------
await step("feel: real touch drag walks the character", async () => {
  await boot(412, 915);
  const before = await page.evaluate(() => {
    const m = window.atlasLife._motor();
    return { x: m.x, y: m.y };
  });
  const joy = await page.$(".joystick");
  assert(joy, "joystick element missing");
  const box = await joy.boundingBox();
  assert(box, "no bounding box");
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const tutBefore = await page.evaluate(
    () => document.querySelector("#tut-card b")?.textContent || "",
  );
  // CDP touch input exercises the mobile pointer path and real pointer capture.
  const cdp = await page.createCDPSession();
  const touch = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
  await page.evaluate(() => { window.__testPointerType = null; document.querySelector(".joystick").addEventListener("pointerdown", e => { window.__testPointerType = e.pointerType; }, { once: true }); });
  await touch("touchStart", cx, cy);
  for (let i = 1; i <= 6; i++) {
    await touch("touchMove", cx + i * 7, cy);
    await sleep(30);
  }
  await sleep(1100);
  const mid = await page.evaluate(() => {
    const m = window.atlasLife._motor();
    const stick = document.querySelector(".joystick b");
    const snap = window.atlasWalk.snapshot();
    return {
      x: m.x,
      y: m.y,
      input: snap.controls?.stick || [0, 0],
      stickMoved: !!(stick && stick.style.transform && stick.style.transform !== "none"),
      tracking: document.querySelector(".joystick")?.classList.contains("tracking"),
      pointerType: window.__testPointerType,
    };
  });
  await touch("touchEnd");
  await cdp.detach();
  await sleep(400);
  const after = await page.evaluate(() => ({
    stickReset: !document.querySelector(".joystick b")?.style.transform,
    trackingOff: !document.querySelector(".joystick")?.classList.contains("tracking"),
    tut: document.querySelector("#tut-card b")?.textContent || "",
    hidden: document.querySelector("#tut-card")?.hidden,
  }));
  // Motor coordinates are atlas units; convert them to metres.
  const dist = Math.hypot(mid.x - before.x, mid.y - before.y) * ACRE;
  assert(mid.pointerType === "touch", `expected touch pointer, got ${mid.pointerType}`);
  assert(mid.tracking, "joystick never entered tracking state during drag");
  assert(mid.stickMoved, "stick thumb did not translate during drag");
  assert(
    Math.abs(mid.input[0]) > 0.5,
    `game never ingested the drag (stick=${JSON.stringify(mid.input)})`,
  );
  assert(dist > 0.5, `walker only moved ${dist.toFixed(2)} m during the hold`);
  assert(after.stickReset && after.trackingOff, "stick did not reset on release");
  assert(
    after.tut !== tutBefore || after.hidden,
    `tutorial did not advance (still "${after.tut}")`,
  );
  console.log(
    `   moved ${dist.toFixed(2)} m ✓ stick reset ✓ tutorial "${tutBefore}" → "${after.tut || "(done)"}"`,
  );
});

await step("feel: hotbar + sprint buttons actually toggle", async () => {
  const slot = await page.$("#hotbar .hb-slot[aria-pressed=false]");
  assert(slot, "no hotbar slot");
  const before = await page.evaluate(
    () => document.querySelector("#hotbar .hb-slot")?.getAttribute("aria-pressed"),
  );
  await slot.click();
  await sleep(250);
  const after = await page.evaluate(() => {
    const on = [...document.querySelectorAll("#hotbar .hb-slot")].filter(
      (b) => b.getAttribute("aria-pressed") === "true",
    );
    return { count: on.length, tool: on[0]?.dataset.tool || null };
  });
  assert(after.count === 1, `aria-pressed slots after click: ${after.count}`);
  assert(before === "false" && await slot.evaluate(el => el.getAttribute("aria-pressed")) === "true", "hotbar selection did not change");
  // sprint toggle
  const pace = await page.$("#pace");
  if (pace) {
    await pace.click();
    await sleep(200);
    const sprint = await page.evaluate(
      () => document.getElementById("pace")?.getAttribute("aria-pressed"),
    );
    assert(sprint === "true", `sprint aria-pressed=${sprint}`);
    await pace.click(); // turn it back off
  }
  console.log(`   hotbar tool=${after.tool} ✓ sprint toggles ✓`);
});

await browser.close();
server.close();

console.log(`\n${passed} passed, ${failed} failed`);
if (problems.length) {
  console.log("\nProblems:");
  for (const p of problems) console.log("  · " + p);
}
if (failed || problems.length) {
  console.log("\nPLAYABILITY FAIL");
  process.exit(1);
}
console.log("\nPLAYABILITY PASS");
