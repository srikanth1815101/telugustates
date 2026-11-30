// game-models — lazy GLB loader for the procedural model pipeline
// (tools/make-models.mjs). Templates load in the background the first
// time the world boots; renderers keep using primitives until a model
// arrives, then swap on the next sync frame. Failures degrade forever
// to the primitive art (never block the game on an asset).
// @ts-check

/** name → THREE.Group | null (null = failed) once settled. */
const ready = new Map();
/** name → in-flight Promise<Group | null>. */
const inflight = new Map();
let loaderPromise = null;

function url(rel) {
  const base =
    (document.querySelector('meta[name="asset-base"]')?.getAttribute("content") ||
      "/") + rel;
  return new URL(base, location.href).href;
}

/** Kick off GLTFLoader + meshopt; resolves when the module is ready. */
function ensureLoader() {
  if (!loaderPromise) {
    loaderPromise = (async () => {
      const [gltf, meshopt] = await Promise.all([
        import(/* @vite-ignore */ url("vendor/jsm/loaders/GLTFLoader.js")),
        import(/* @vite-ignore */ url("vendor/jsm/libs/meshopt_decoder.module.js")),
      ]);
      const loader = new gltf.GLTFLoader();
      loader.setMeshoptDecoder(meshopt.MeshoptDecoder);
      return loader;
    })().catch((e) => {
      console.warn("[models] loader unavailable:", e.message);
      return null;
    });
  }
  return loaderPromise;
}

/**
 * Load a model by name (no extension). Resolves to the template
 * THREE.Group, or null when the asset is missing/failed. Safe to call
 * repeatedly — concurrent callers share one request.
 * @param {string} name
 * @returns {Promise<THREE.Group | null>}
 */
export function loadGameModel(name) {
  if (ready.has(name)) return Promise.resolve(ready.get(name) ?? null);
  const pending = inflight.get(name);
  if (pending) return pending;
  const p = (async () => {
    let result = null;
    const loader = await ensureLoader();
    if (loader) {
      try {
        const gltf = await loader.loadAsync(url(`assets/models/${name}.glb`));
        gltf.scene.updateMatrixWorld(true);
        // Convention: Group.animations carries the clips (avatar-skins).
        gltf.scene.animations = gltf.animations || [];
        result = gltf.scene;
      } catch (e) {
        console.warn("[models]", name, "failed:", e && e.message);
        result = null;
      }
    }
    ready.set(name, result);
    inflight.delete(name);
    return result;
  })();
  inflight.set(name, p);
  return p;
}

/**
 * Synchronous template lookup for render loops: Group when loaded,
 * null when failed or still in flight.
 * @param {string} name
 */
export function modelTemplate(name) {
  return ready.get(name) ?? null;
}

/**
 * Start loading a batch; resolves when every name has settled.
 * @param {string[]} names
 */
export function preloadGameModels(names) {
  return Promise.all(names.map(loadGameModel));
}

// The licensed car is incorporated in the application bundle, not exposed as a
// standalone GLB URL. This deters casual downloading, not reverse engineering.
import { VEHICLES, DEFAULT_VEHICLE } from "./vehicle-catalog.js";
const vehiclePromises = new Map();
/** @type {Promise<any> | null} */
let vehicleAtlasPromise = null;
/** @param {string} embeddedDriveAtlas */
async function vehicleAtlas(embeddedDriveAtlas) {
  if (!vehicleAtlasPromise) vehicleAtlasPromise = (async () => {
    const T = await import("../vendor/three.module.min.js");
    const texture = await new T.TextureLoader().loadAsync(`data:image/jpeg;base64,${embeddedDriveAtlas}`);
    texture.flipY = false;
    texture.colorSpace = T.SRGBColorSpace;
    return texture;
  })().catch(error => { vehicleAtlasPromise = null; throw error; });
  return vehicleAtlasPromise;
}
export function loadDriveVehicle(id = DEFAULT_VEHICLE) {
  if (!VEHICLES.some(vehicle => vehicle.id === id)) return Promise.reject(new Error("Unknown vehicle"));
  if (!vehiclePromises.has(id)) {
    const promise = (async () => {
      const [loader, data] = await Promise.all([ensureLoader(), import("./drive-vehicle-data.js")]);
      if (!loader) throw new Error("GLTF loader unavailable");
      const bytes = Uint8Array.from(atob((/** @type {Record<string,string>} */ (data.embeddedDriveVehicles))[id]), c => c.charCodeAt(0));
      const [gltf, atlas] = await Promise.all([loader.parseAsync(bytes.buffer, ""), vehicleAtlas(data.embeddedDriveAtlas)]);
      gltf.scene.traverse((/** @type {any} */ object) => {
        if (object.isMesh && object.material?.name === "paint and trim") {
          object.material.map = atlas;
          object.material.needsUpdate = true;
        }
      });
      return gltf.scene;
    })().catch(e => { vehiclePromises.delete(id); throw e; });
    vehiclePromises.set(id, promise);
  }
  return vehiclePromises.get(id);
}
export const loadDefaultCar = () => loadDriveVehicle(DEFAULT_VEHICLE);

// CC0 MakeHuman body and separately retargeted Quaternius animations. KTX2
// textures need support detection against the actual game renderer.
/** @type {Promise<any> | null} */
let realisticPromise = null;
/** @param {any} renderer */
export function loadRealisticMale(renderer) {
  if (!realisticPromise) realisticPromise = (async () => {
    const [gltf, ktx] = await Promise.all([
      import(/* @vite-ignore */ url("vendor/jsm/loaders/GLTFLoader.js")),
      import(/* @vite-ignore */ url("vendor/jsm/loaders/KTX2Loader.js")),
    ]);
    const transcode = new ktx.KTX2Loader().setTranscoderPath(url("vendor/jsm/libs/basis/"));
    transcode.detectSupport(renderer);
    const loader = new gltf.GLTFLoader().setKTX2Loader(transcode);
    try {
      const [body, motion] = await Promise.all([
        loader.loadAsync(url("assets/human/player_base.glb")),
        loader.loadAsync(url("assets/human/player_anims_cc0.glb")),
      ]);
      /** @type {Record<string, string>} */
      const names = { idle: "Idle", walk: "Walk", run: "Run", crouch_idle: "Interact" };
      body.scene.animations = motion.animations.filter((/** @type {any} */ c) => names[c.name]).map((/** @type {any} */ c) => {
        const copy = c.clone(); copy.name = names[c.name]; return copy;
      });
      if (body.scene.animations.length !== 4) throw new Error("missing locomotion clips");
      body.scene.traverse((/** @type {any} */ o) => {
        // Full-detail body is used in the world as well as in previews.
        if (/^player_LOD[123]$/.test(o.name)) o.visible = false;
      });
      return body.scene;
    } finally { transcode.dispose(); }
  })().catch(e => { realisticPromise = null; throw e; });
  return realisticPromise;
}
