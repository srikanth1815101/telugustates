#!/usr/bin/env node
// Phase 5 accessibility pass: structural a11y checks on the live game UI
// at a phone viewport (names, labels, semantics, touch targets, motion).
// No external auditors — everything asserted here is a DOM/CSS fact.
//
// Usage:  npm run build && node e2e/a11y.mjs
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync, statSync } from "node:fs";
import { extname, join, normalize, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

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
page.on("pageerror", (e) => problems.push(`pageerror: ${String(e).slice(0, 300)}`));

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

await page.goto(`${base}/#/at/14.2184118,78.4068883`, {
  waitUntil: "domcontentloaded",
  timeout: 60_000,
});
await page.waitForFunction(
  () => window.atlasWalk && window.atlasWalk.snapshot().ready,
  { timeout: 180_000, polling: 500 },
);

await step("document: language + landmarks", async () => {
  const r = await page.evaluate(() => ({
    lang: document.documentElement.lang,
    hasMain: !!document.querySelector("main, #world"),
    title: document.title.length > 0,
    viewport: !!document.querySelector('meta[name="viewport"]'),
    themeColor: !!document.querySelector('meta[name="theme-color"]'),
    manifest: !!document.querySelector('link[rel="manifest"]'),
  }));
  assert(r.lang && /^[a-z]{2}/.test(r.lang), `lang="${r.lang}"`);
  assert(r.hasMain, "no main landmark / #world");
  assert(r.title, "no document title");
  assert(r.viewport, "no viewport meta");
  assert(r.themeColor, "no theme-color meta");
  assert(r.manifest, "no web app manifest link");
  console.log(`   lang=${r.lang} ✓ title ✓ viewport ✓ manifest ✓`);
});

await page.evaluate(() => document.getElementById("title-play")?.click());
await sleep(1000);

await step("game chrome: every control has an accessible name", async () => {
  const r = await page.evaluate(() => {
    const nameOf = (el) =>
      (
        el.getAttribute("aria-label") ||
        el.getAttribute("title") ||
        el.textContent ||
        ""
      ).trim();
    const scoped = [
      "#hotbar button",
      "#act-rail button",
      "#game-status button",
      ".pace-panel button",
      "#world .world-top button",
      ".joystick",
      "#farm-act",
    ];
    const missing = [];
    let checked = 0;
    for (const sel of scoped) {
      for (const el of document.querySelectorAll(sel)) {
        if (el.hidden || el.closest("[hidden]")) continue;
        checked++;
        if (!nameOf(el)) missing.push(sel + " → " + el.outerHTML.slice(0, 80));
      }
    }
    const imgsNoAlt = [...document.querySelectorAll("img")].filter(
      (i) => i.getAttribute("alt") === null,
    ).length;
    const liveRegions = document.querySelectorAll(
      '[aria-live="polite"], [role="status"], [role="alert"]',
    ).length;
    const required = ["#world-menu", "#world-lobby", "#hop", "#pace", ".joystick"]
      .filter(sel => { const el=document.querySelector(sel); return !el || el.hidden || !nameOf(el); });
    return { checked, missing, imgsNoAlt, liveRegions, required };
  });
  // A guest has no farm, inventory or vehicle actions; test the mandatory
  // walking controls rather than requiring a fixed count of optional actions.
  assert(r.checked >= 8 && r.required.length === 0, `missing walking controls: ${JSON.stringify(r)}`);
  assert(r.missing.length === 0, `unnamed: ${r.missing.join(" | ")}`);
  assert(r.imgsNoAlt === 0, `${r.imgsNoAlt} imgs without alt`);
  assert(r.liveRegions >= 1, "no live region for toasts/status");
  console.log(
    `   ${r.checked} controls named ✓ imgs alt ✓ ${r.liveRegions} live region(s) ✓`,
  );
});

await step("screens: tabs semantics + dialog labels", async () => {
  await page.evaluate(() => window.__gameUI.openScreen("market"));
  await sleep(500);
  const r = await page.evaluate(() => {
    const tabs = document.querySelector("#game-screens .gs-tabs");
    const panel = document.querySelector("#game-screens .gs-panel");
    const selected = tabs?.querySelectorAll('[aria-selected="true"]').length;
    const buttons = [...(tabs?.querySelectorAll("button") || [])];
    const unnamed = buttons.filter(
      (b) => !(b.getAttribute("aria-label") || b.textContent || "").trim(),
    ).length;
    return {
      roleTablist: tabs?.getAttribute("role") === "tablist",
      selected,
      total: buttons.length,
      unnamed,
      dialog:
        panel?.getAttribute("role") === "dialog" &&
        panel?.getAttribute("aria-modal") === "true" &&
        !!panel?.getAttribute("aria-label"),
      closeNamed: !!(
        document.getElementById("gs-close")?.getAttribute("aria-label") ||
        document.getElementById("gs-close")?.textContent
      ).trim(),
    };
  });
  assert(r.roleTablist, "tabs lack role=tablist");
  assert(r.selected === 1, `selected tabs: ${r.selected}`);
  assert(r.unnamed === 0, `${r.unnamed} unnamed tab buttons`);
  assert(r.dialog, "screen panel is not a labelled aria-modal dialog");
  assert(r.closeNamed, "close button unnamed");
  await page.evaluate(() => window.__gameUI.closeScreens());
  console.log(
    `   tablist ✓ ${r.total} tabs (${r.selected} selected, all named) ✓ aria-modal ✓`,
  );
});

await step("touch targets: ≥44 px for primary controls", async () => {
  await sleep(300);
  const r = await page.evaluate(() => {
    const sels = [
      "#hotbar .hb-slot",
      "#act-rail button",
      "#farm-act",
      ".pace-panel button",
      "#world .world-btn",
      "#world .world-top button",
    ];
    const small = [];
    let checked = 0;
    for (const sel of sels) {
      for (const el of document.querySelectorAll(sel)) {
        if (el.hidden || el.closest("[hidden]")) continue;
        const b = el.getBoundingClientRect();
        if (b.width === 0) continue;
        checked++;
        if (b.width < 44 || b.height < 44)
          small.push(`${sel} ${Math.round(b.width)}×${Math.round(b.height)}`);
      }
    }
    return { checked, small };
  });
  assert(r.checked >= 5, `only ${r.checked} targets measured`);
  assert(r.small.length === 0, `under 44px: ${r.small.join(", ")}`);
  console.log(`   ${r.checked} targets all ≥44×44 ✓`);
});

await step("settings sheet: labels + carousel controls", async () => {
  await page.evaluate(() => document.getElementById("world-menu")?.click());
  await sleep(600);
  const r = await page.evaluate(() => {
    const selects = [...document.querySelectorAll(".world-sheet select")];
    const unlabelled = selects.filter((s) => {
      const id = s.id;
      const lab = id ? document.querySelector(`label[for="${id}"]`) : null;
      const wrap = s.closest("label");
      return !lab && !wrap && !s.getAttribute("aria-label");
    }).length;
    const arrows = [...document.querySelectorAll(".char-carousel .cc-arrow")];
    const arrowNames = arrows.filter(
      (a) => (a.getAttribute("aria-label") || "").trim().length > 0,
    ).length;
    const slider = document.querySelector("#orbit-distance");
    return {
      selects: selects.length,
      unlabelled,
      arrows: arrows.length,
      arrowNames,
      sliderLabelled: !!(
        slider &&
        (slider.getAttribute("aria-label") ||
          slider.closest("label") ||
          document.querySelector(`label[for="${slider.id}"]`))
      ),
      sheetLabelled: !!document
        .querySelector(".world-sheet .sheet-head strong")
        ?.textContent.trim(),
    };
  });
  assert(r.unlabelled === 0, `${r.unlabelled} unlabelled selects`);
  assert(r.arrows >= 2 && r.arrowNames === r.arrows, "carousel arrows unnamed");
  assert(r.sliderLabelled, "orbit slider unlabelled");
  assert(r.sheetLabelled, "sheet head has no title");
  await page.evaluate(() => document.getElementById("hide-sheet")?.click());
  await sleep(300);
  console.log(
    `   ${r.selects} selects labelled ✓ ${r.arrowNames}/${r.arrows} arrows named ✓ slider ✓`,
  );
});

await step("motion + focus preferences honoured", async () => {
  const r = await page.evaluate(() => {
    const css = [...document.querySelectorAll("style")]
      .map((s) => s.textContent || "")
      .join("\n");
    let sheets = "";
    for (const s of document.styleSheets) {
      try {
        sheets += [...s.cssRules].map((r) => r.cssText).join("\n");
      } catch {
        /* cross-origin sheet — not ours */
      }
    }
    const all = css + "\n" + sheets;
    return {
      reducedMotion: /prefers-reduced-motion:\s*reduce/.test(all),
      focusVisible: /:focus-visible/.test(all),
      liveToast: !!document.getElementById("toast-stack"),
      toastLive:
        document.getElementById("toast-stack")?.getAttribute("aria-live") ===
        "polite",
    };
  });
  assert(r.reducedMotion, "no prefers-reduced-motion block");
  assert(r.focusVisible, "no :focus-visible styling");
  assert(r.toastLive, "toast stack not aria-live=polite");
  console.log(
    `   reduced-motion ✓ focus-visible ✓ toast aria-live=${r.toastLive ? "polite" : "no"} ✓`,
  );
});

await browser.close();
server.close();

console.log(`\n${passed} passed, ${failed} failed`);
if (problems.length) {
  console.log("\nProblems:");
  for (const p of problems) console.log("  · " + p);
}
if (failed || problems.length) {
  console.log("\nA11Y FAIL");
  process.exit(1);
}
console.log("\nA11Y PASS");
