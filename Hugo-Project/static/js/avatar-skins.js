// avatar-skins — Quaternius Ultimate Modular character skins (CC0,
// tools/import-characters.mjs). When prefs.skin names a pack character,
// the skinned GLB with its Idle/Walk/Run/Interact clips replaces the
// procedural walker; the mixer crossfades locomotion by motor speed and
// plays one-shot action clips (sow, harvest, trade…). Loading is lazy:
// only the chosen skin ever downloads, and failures fall back to the
// classic walker forever.
// @ts-check
import { loadGameModel, loadRealisticMale } from "./game-models.js";
import { applyAppearance, readAppearance } from "./avatar-appearance.js";
import { prepareWardrobe, applyWardrobe } from "./avatar-wardrobe.js";

// Imported characters face +Z. The walk motor's heading faces -Z at yaw 0.
/** @param {number} yaw */
export const modelFacingYaw = yaw => yaw + Math.PI;

const IDLE = "Idle";
const WALK = "Walk";
const RUN = "Run";
const ACT = "Interact";

/**
 * @param {THREE.Scene} scene
 * @param {typeof import("../vendor/three.module.min.js")} T
 * @param {any} renderer
 */
export function createAvatarSkins(scene, T, renderer) {
  /** @type {THREE.Group | null} */
  let root = null;
  /** @type {THREE.AnimationMixer | null} */
  let mixer = null;
  /** @type {Record<string, THREE.AnimationAction>} */
  let actions = {};
  let current = "";
  let locomotion = "";
  let actUntil = 0;
  let requestVersion = 0;

  /**
   * Swap the active skin. `id` "" returns to the classic walker.
   * @param {string} id
   * @returns {Promise<boolean>} false = load failed (keep previous)
   */
  async function set(id) {
    const want = id || "";
    const version = ++requestVersion;
    if (want === current) return true;
    let g = null;
    if (want) {
      try { g = want === "real_male" ? await loadRealisticMale(renderer) : await loadGameModel(want); }
      catch (e) { console.warn("[avatar]", e); return false; }
      if (!g || version !== requestVersion) return false;
    }
    if (version !== requestVersion) return false;
    const wardrobe = g ? await prepareWardrobe(want) : null;
    if (version !== requestVersion) return false;
    if (root) {
      scene.remove(root);
      mixer?.stopAllAction();
    }
    root = null;
    mixer = null;
    actions = {};
    locomotion = "";
    actUntil = 0;
    current = want;
    if (!g) return true;
    // loadGameModel caches one Group per name — a skin is only ever in
    // the scene once (single local player).
    mixer = new T.AnimationMixer(g);
    for (const clip of g.animations || []) {
      actions[clip.name] = mixer.clipAction(clip);
    }
    const idle = actions[IDLE] || Object.values(actions)[0];
    idle?.reset().fadeIn(0.12).play();
    locomotion = IDLE;
    root = g;
    applyWardrobe(g, wardrobe);
    applyAppearance(g, readAppearance());
    // A newly loaded skin has no current world transform yet. Keep it hidden
    // until update() applies both the transform and the driving/room state.
    g.visible = false;
    scene.add(g);
    return true;
  }

  /**
   * @param {number} dt seconds
   * @param {{x:number,y:number,z:number,yaw:number,speed:number,hidden:boolean}} s
   */
  function update(dt, s) {
    if (!root || !mixer) return;
    mixer.update(dt);
    root.position.set(s.x, s.y, s.z);
    root.rotation.y = modelFacingYaw(s.yaw);
    root.visible = !s.hidden;
    if (actUntil > 0) {
      actUntil -= dt;
      if (actUntil <= 0 && actions[IDLE]) {
        for (const k of Object.keys(actions)) actions[k].fadeOut(0.2);
        actions[IDLE].reset().fadeIn(0.2).play();
        locomotion = IDLE;
      }
      return;
    }
    const want = s.speed > 3.4 ? RUN : s.speed > 0.25 ? WALK : IDLE;
    if (want !== locomotion && actions[want]) {
      for (const k of Object.keys(actions)) actions[k].fadeOut(0.18);
      actions[want].reset().fadeIn(0.18).play();
      locomotion = want;
    }
  }

  /**
   * One-shot action clip — the character performs the mechanic it just
   * triggered (Interact plays for sow/harvest/trade/fish…).
   * @param {string} [name]
   * @param {number} [dur]
   */
  function playAction(name = ACT, dur = 1.1) {
    if (!mixer) return false;
    const a = actions[name] || actions[ACT];
    if (!a) return false;
    for (const k of Object.keys(actions)) actions[k].fadeOut(0.1);
    a.reset();
    a.setLoop(T.LoopOnce, 1);
    a.clampWhenFinished = true;
    a.fadeIn(0.1).play();
    actUntil = dur;
    locomotion = "";
    return true;
  }

  return {
    set,
    update,
    playAction,
    updateAppearance() { applyAppearance(root, readAppearance()); },
    async updateWardrobe() {
      const version = ++requestVersion, selected = current, actor = root;
      const wardrobe = await prepareWardrobe(selected);
      if (version !== requestVersion || actor !== root || !actor) return false;
      applyWardrobe(actor, wardrobe);
      applyAppearance(actor, readAppearance());
      return true;
    },
    get appearanceRoot() { return root; },
    hide() { if (root) root.visible = false; },
    get active() {
      return !!root;
    },
    get id() {
      return current;
    },
    get visible() {
      return !!root?.visible;
    },
  };
}
