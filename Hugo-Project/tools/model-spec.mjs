// Shared spec for the procedural GLB pipeline: which models exist, what
// nodes they must expose, and their triangle budgets. Used by both
// make-models.mjs (build) and check-assets.mjs (CI).
// @ts-check

/** cat → triangle budget per model (master prompt Phase 2 budgets). */
export const BUDGET = {
  character: 8000, // skinned + animated (Quaternius CC0) — see CHARACTERS
  vehicle: 3000,
  building: 4000,
  prop: 500,
  animal: 800,
  tool: 300,
  item: 360,
  crop: 800, // four growth stages share one GLB (≈4 props)
};

/**
 * Imported character skins (Quaternius Ultimate Modular Men/Women, CC0).
 * key → source GLB inside the mirror checkout (tools/import-characters.mjs
 * clones github.com/LuanDucate/Ducz.CharacterCreator when missing).
 * The importer keeps {Idle, Walk, Run, Interact, Wave}, meshopt-compresses
 * and bakes a portrait icon for each.
 */
export const CHARACTERS = {
  char_m_adventurer: { src: "Male/Adventurer.glb", pack: "Ultimate Modular Men" },
  char_m_beach: { src: "Male/Beach.glb", pack: "Ultimate Modular Men" },
  char_m_casual: { src: "Male/Casual_2.glb", pack: "Ultimate Modular Men" },
  char_m_hoodie: { src: "Male/Casual_Hoodie.glb", pack: "Ultimate Modular Men" },
  char_m_farmer: { src: "Male/Farmer.glb", pack: "Ultimate Modular Men" },
  char_m_king: { src: "Male/King.glb", pack: "Ultimate Modular Men" },
  char_m_punk: { src: "Male/Punk.glb", pack: "Ultimate Modular Men" },
  char_m_spacesuit: { src: "Male/Spacesuit.glb", pack: "Ultimate Modular Men" },
  char_m_suit: { src: "Male/Suit.glb", pack: "Ultimate Modular Men" },
  char_m_swat: { src: "Male/Swat.glb", pack: "Ultimate Modular Men" },
  char_m_worker: { src: "Male/Worker.glb", pack: "Ultimate Modular Men" },
  char_f_adventurer: { src: "Female/Adventurer.glb", pack: "Ultimate Modular Women" },
  char_f_casual: { src: "Female/Casual.glb", pack: "Ultimate Modular Women" },
  char_f_formal: { src: "Female/Formal.glb", pack: "Ultimate Modular Women" },
  char_f_medieval: { src: "Female/Medieval.glb", pack: "Ultimate Modular Women" },
  char_f_punk: { src: "Female/Punk.glb", pack: "Ultimate Modular Women" },
  char_f_scifi: { src: "Female/SciFi.glb", pack: "Ultimate Modular Women" },
  char_f_soldier: { src: "Female/Soldier.glb", pack: "Ultimate Modular Women" },
  char_f_suit: { src: "Female/Suit.glb", pack: "Ultimate Modular Women" },
  char_f_witch: { src: "Female/Witch.glb", pack: "Ultimate Modular Women" },
  char_f_worker: { src: "Female/Worker.glb", pack: "Ultimate Modular Women" },
};

/**
 * name → { cat, required nodes, crop stages? }
 * `required` nodes must exist as named nodes in the GLB (they are looked
 * up at runtime for wheel spin/steer and crop stage visibility).
 */
export const MODELS = {
  // vehicle — wheel nodes sit on the physics axle positions (x ±0.78,
  // z ±1.05, front = +z) so visuals line up with the raycast wheels.
  buggy: {
    cat: "vehicle",
    required: [
      "chassis",
      "hood",
      "seat",
      "steering",
      "wheel_fl",
      "wheel_fr",
      "wheel_rl",
      "wheel_rr",
    ],
  },
  // buildings / props
  fence: { cat: "prop", required: ["fence"] },
  cot: { cat: "building", required: ["cot"] },
  shed: { cat: "building", required: ["shed"] },
  well: { cat: "building", required: ["well"] },
  threshing: { cat: "prop", required: ["threshing"] },
  stall: { cat: "building", required: ["stall"] },
  // animals
  cow: { cat: "animal", required: ["cow"] },
  goat: { cat: "animal", required: ["goat"] },
  chicken: { cat: "animal", required: ["chicken"] },
  // tools (hand + baked hotbar art)
  hoe: { cat: "tool", required: ["hoe"] },
  sickle: { cat: "tool", required: ["sickle"] },
  rod: { cat: "tool", required: ["rod"] },
  hammer: { cat: "tool", required: ["hammer"] },
  can: { cat: "tool", required: ["can"] },
  seeds: { cat: "tool", required: ["seeds"] },
  // crops — stage0..stage3 children toggled at runtime
  crop_ragi: { cat: "crop", required: ["stage0", "stage1", "stage2", "stage3"] },
  crop_paddy: { cat: "crop", required: ["stage0", "stage1", "stage2", "stage3"] },
  crop_chilli: { cat: "crop", required: ["stage0", "stage1", "stage2", "stage3"] },
  crop_vegetable: {
    cat: "crop",
    required: ["stage0", "stage1", "stage2", "stage3"],
  },
  crop_cotton: { cat: "crop", required: ["stage0", "stage1", "stage2", "stage3"] },
  char_m_adventurer: { cat: "character", required: ["CharacterArmature"] },
  char_m_beach: { cat: "character", required: ["CharacterArmature"] },
  char_m_casual: { cat: "character", required: ["CharacterArmature"] },
  char_m_hoodie: { cat: "character", required: ["CharacterArmature"] },
  char_m_farmer: { cat: "character", required: ["CharacterArmature"] },
  char_m_king: { cat: "character", required: ["CharacterArmature"] },
  char_m_punk: { cat: "character", required: ["CharacterArmature"] },
  char_m_spacesuit: { cat: "character", required: ["CharacterArmature"] },
  char_m_suit: { cat: "character", required: ["CharacterArmature"] },
  char_m_swat: { cat: "character", required: ["CharacterArmature"] },
  char_m_worker: { cat: "character", required: ["CharacterArmature"] },
  char_f_adventurer: { cat: "character", required: ["CharacterArmature"] },
  char_f_casual: { cat: "character", required: ["CharacterArmature"] },
  char_f_formal: { cat: "character", required: ["CharacterArmature"] },
  char_f_medieval: { cat: "character", required: ["CharacterArmature"] },
  char_f_punk: { cat: "character", required: ["CharacterArmature"] },
  char_f_scifi: { cat: "character", required: ["CharacterArmature"] },
  char_f_soldier: { cat: "character", required: ["CharacterArmature"] },
  char_f_suit: { cat: "character", required: ["CharacterArmature"] },
  char_f_witch: { cat: "character", required: ["CharacterArmature"] },
  char_f_worker: { cat: "character", required: ["CharacterArmature"] },
  // marketable items — these double as the baked inventory icons
  item_paddy: { cat: "item", required: ["item_paddy"] },
  item_rice: { cat: "item", required: ["item_rice"] },
  item_ragi: { cat: "item", required: ["item_ragi"] },
  item_chilli: { cat: "item", required: ["item_chilli"] },
  item_cotton: { cat: "item", required: ["item_cotton"] },
  item_fish: { cat: "item", required: ["item_fish"] },
  item_milk: { cat: "item", required: ["item_milk"] },
  item_egg: { cat: "item", required: ["item_egg"] },
  item_vegetable: { cat: "item", required: ["item_vegetable"] },
  item_seeds: { cat: "item", required: ["item_seeds"] },
};

/** Inventory kind → baked icon/model name (icons come from these). */
export const KIND_MODEL = {
  paddy: "item_paddy",
  rice: "item_rice",
  ragi: "item_ragi",
  chilli: "item_chilli",
  cotton: "item_cotton",
  fish: "item_fish",
  milk: "item_milk",
  egg: "item_egg",
  vegetable: "item_vegetable",
  seeds: "item_seeds",
};

/** Inventory kind → world crop model (growth stages on the plot). */
export const CROP_MODEL = {
  ragi: "crop_ragi",
  paddy: "crop_paddy",
  chilli: "crop_chilli",
  vegetable: "crop_vegetable",
  cotton: "crop_cotton",
};
