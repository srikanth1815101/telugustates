// Import the Quaternius Ultimate Modular Men/Women character packs
// (CC0) as game-ready GLB skins: clone the GitHub mirror if missing,
// keep {Idle, Walk, Run, Interact, Wave}, meshopt-compress, bake a
// portrait icon, and record both files in LICENSES.json.
//   node Hugo-Project/tools/import-characters.mjs
// @ts-check
import { createServer } from "node:http";
import { readFile, writeFile, mkdir, access } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join, extname, normalize } from "node:path";
import { execFileSync } from "node:child_process";
import { NodeIO } from "@gltf-transform/core";
import { dedup, prune, meshopt, resample, simplify, weld, normals } from "@gltf-transform/functions";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import { CHARACTERS, MODELS, BUDGET } from "./model-spec.mjs";

const here = new URL(".", import.meta.url).pathname;
const root = join(here, "..", "..");
const staticRoot = join(root, "Hugo-Project", "static");
const modelDir = join(staticRoot, "assets", "models");
const iconDir = join(staticRoot, "assets", "icons");
const LICENSES = join(staticRoot, "assets", "LICENSES.json");
const SRC = process.env.CHAR_SRC || join(here, "_quaternius");
const MIRROR = "https://github.com/LuanDucate/Ducz.CharacterCreator.git";
const KEEP = new Set(["Idle", "Walk", "Run", "Interact"]);
const PORT = 4588;

const sha = (buf) => createHash("sha256").update(buf).digest("hex");
const exists = (p) => access(p).then(() => true, () => false);

async function ensureSource() {
  if (await exists(join(SRC, "public", "models", "Male", "Farmer.glb"))) return;
  console.log("cloning mirror →", SRC);
  execFileSync("git", ["clone", "--depth", "1", MIRROR, SRC], { stdio: "inherit" });
}

/* Portrait icon: load each final GLB in headless Chromium, frame the
 * bust, render 192px PNG (same idea as make-models' bakeIcon). */
function harnessHtml(names) {
  return `<!doctype html><html><head><meta charset="utf-8">
<script type="importmap">{"imports":{"three":"/vendor/three.module.min.js"}}</script>
</head><body><script type="module">
import * as THREE from "three";
import { GLTFLoader } from "/vendor/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "/vendor/jsm/libs/meshopt_decoder.module.js";
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const NAMES = ${JSON.stringify(names)};
const out = [];
for (const name of NAMES) {
  try {
    const gltf = await loader.loadAsync("/assets/models/" + name + ".glb");
    const obj = gltf.scene;
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    const size = box.getSize(new THREE.Vector3());
    const ctr = box.getCenter(new THREE.Vector3());
    const scene = new THREE.Scene();
    scene.add(obj);
    scene.add(new THREE.HemisphereLight(0xfff6e0, 0x4c8b3f, 1.2));
    const dir = new THREE.DirectionalLight(0xffffff, 1.5);
    dir.position.set(2, 3, 2);
    scene.add(dir);
    // Bust framing: look at chest height from the front (+z of model).
    const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 60);
    const focus = new THREE.Vector3(ctr.x, box.min.y + size.y * 0.72, ctr.z);
    const dist = size.y * 1.6;
    cam.position.set(focus.x + dist * 0.35, focus.y + dist * 0.25, focus.z + dist);
    cam.lookAt(focus);
    const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    r.setPixelRatio(1); r.setSize(192, 192, false);
    r.setClearColor(0x000000, 0);
    r.render(scene, cam);
    const url = r.domElement.toDataURL("image/png");
    r.dispose();
    out.push({ name, icon: url.split(",")[1] });
  } catch (e) {
    out.push({ name, error: String(e && e.message || e) });
  }
}
window.__ICONS__ = out;
document.body.dataset.done = "1";
</script></body></html>`;
}

const MIME = { ".html": "text/html", ".js": "text/javascript", ".glb": "model/gltf-binary",
  ".png": "image/png", ".json": "application/json", ".svg": "image/svg+xml" };

async function main() {
  await ensureSource();
  await mkdir(modelDir, { recursive: true });
  await mkdir(iconDir, { recursive: true });

  await MeshoptEncoder.ready;
  if (MeshoptSimplifier.ready) await MeshoptSimplifier.ready;
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ "meshopt.encoder": MeshoptEncoder });

  const names = Object.keys(CHARACTERS);
  const today = new Date().toISOString().slice(0, 10);
  let failed = 0;
  const records = [];

  for (const [name, spec] of Object.entries(CHARACTERS)) {
    const srcPath = join(SRC, "public", "models", spec.src);
    const glb = await readFile(srcPath);
    const doc = await io.readBinary(glb);
    // keep only the gameplay clips (dispose everything else)
    for (const anim of doc.getRoot().listAnimations()) {
      if (!KEEP.has(anim.getName() || "")) anim.dispose();
    }
    const countTris = (buf) => {
      const j = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString("utf8"));
      let t = 0;
      for (const mesh of j.meshes ?? [])
        for (const prim of mesh.primitives ?? []) {
          if (prim.indices != null) t += j.accessors[prim.indices].count / 3;
          else if (prim.attributes?.POSITION != null)
            t += j.accessors[prim.attributes.POSITION].count / 3;
        }
      return t;
    };
    await doc.transform(dedup(), prune(), resample());
    let tris = countTris(Buffer.from(await io.writeBinary(doc)));
    // Heavy models (crowns, armour): strip the split normals/UVs so weld
    // can merge vertices, simplify to budget, then rebuild smooth normals.
    if (tris > BUDGET.character) {
      for (const m of doc.getRoot().listMeshes())
        for (const prim of m.listPrimitives()) {
          prim.setAttribute("NORMAL", null);
          prim.setAttribute("TEXCOORD_0", null);
          prim.setAttribute("TEXCOORD_1", null);
        }
      await doc.transform(weld());
      for (const error of [0.004, 0.01, 0.02, 0.05]) {
        if (tris <= BUDGET.character) break;
        const ratio = Math.max(0.3, (BUDGET.character / tris) * 0.95);
        await doc.transform(
          simplify({ simplifier: MeshoptSimplifier, ratio, error }),
        );
        tris = countTris(Buffer.from(await io.writeBinary(doc)));
      }
      await doc.transform(normals({ mode: "smooth" }));
    }
    await doc.transform(meshopt({ encoder: MeshoptEncoder }));
    const final = Buffer.from(await io.writeBinary(doc));
    tris = countTris(final);
    if (tris > BUDGET.character) {
      console.error(`✗ ${name}: ${tris} tris > ${BUDGET.character}`);
      failed++;
    }
    if (final.length > 696320) {
      console.error(`✗ ${name}: ${final.length} B > 680 kB`);
      failed++;
    }
    await writeFile(join(modelDir, `${name}.glb`), final);
    records.push({ name, sha: sha(final), bytes: final.length, tris: Math.round(tris) });
    console.log(`  ${name.padEnd(18)} ${String(Math.round(tris)).padStart(5)} tris  ${String(final.length).padStart(7)} B  meshopt`);
  }

  // ---- portrait icons (headless Chromium) ----
  const server = createServer(async (req, res) => {
    try {
      const path = (req.url || "/").split("?")[0];
      if (path === "/__chars.html") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        return void res.end(harnessHtml(names));
      }
      const f = normalize(join(staticRoot, decodeURIComponent(path)));
      if (!f.startsWith(staticRoot)) throw new Error("nope");
      res.writeHead(200, { "content-type": MIME[extname(f)] || "application/octet-stream" });
      res.end(await readFile(f));
    } catch {
      res.writeHead(404); res.end("no");
    }
  });
  await new Promise((r) => server.listen(PORT, "0.0.0.0", r));
  const chromium = (await import("@sparticuz/chromium")).default;
  const puppeteer = (await import("puppeteer-core")).default;
  const browser = await puppeteer.launch({
    executablePath: await chromium.executablePath(),
    args: [...chromium.args, "--enable-unsafe-swiftshader"],
    headless: "shell",
    protocolTimeout: 300000,
  });
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error("[harness]", e.message));
  await page.goto(`http://127.0.0.1:${PORT}/__chars.html`, { waitUntil: "load", timeout: 120000 });
  await page.waitForFunction("window.__ICONS__ && window.__ICONS__.length", { timeout: 180000 });
  const icons = await page.evaluate(() => window.__ICONS__);
  await browser.close();
  server.close();

  for (const ic of icons) {
    if (ic.error) { console.error(`✗ icon ${ic.name}: ${ic.error}`); failed++; continue; }
    const buf = Buffer.from(ic.icon, "base64");
    await writeFile(join(iconDir, `${ic.name}.png`), buf);
    const rec = records.find((r) => r.name === ic.name);
    if (rec) rec.iconSha = sha(buf);
  }

  // ---- LICENSES.json: replace char_* entries ----
  const lic = JSON.parse(await readFile(LICENSES, "utf8"));
  lic.files = lic.files.filter(
    (e) => !String(e.file).startsWith("assets/models/char_")
      && !String(e.file).startsWith("assets/icons/char_"),
  );
  for (const rec of records) {
    lic.files.push({
      file: `assets/models/${rec.name}.glb`,
      name: rec.name,
      author: "Quaternius (quaternius.com)",
      source: `Ultimate Modular pack via github.com/LuanDucate/Ducz.CharacterCreator (${MIRROR})`,
      license: "CC0-1.0",
      sha256: rec.sha,
      verified_on: today,
    });
    lic.files.push({
      file: `assets/icons/${rec.name}.png`,
      name: `${rec.name}.png`,
      author: "Telugu States by CSRGO project",
      source: "tools/import-characters.mjs (baked portrait render)",
      license: "CC0-1.0",
      sha256: rec.iconSha || "",
      verified_on: today,
    });
  }
  await writeFile(LICENSES, JSON.stringify(lic, null, 1) + "\n");

  if (failed) {
    console.error(`import-characters: ${failed} problem(s)`);
    process.exit(1);
  }
  console.log(`import-characters: ${records.length} characters + icons + LICENSES OK`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
