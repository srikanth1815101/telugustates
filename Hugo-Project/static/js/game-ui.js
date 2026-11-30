// Game UI system (Phase 1): HUD status cluster, hotbar, toasts, quest
// banner, tabbed screens (inventory / journal / market / build), title
// screen, gesture blocking and haptics. Presentation only — every rule
// lives in the life-sim modules; this file talks to them through
// globalThis.atlasLife and the interaction bus.
// @ts-check
import { url } from "./grid.js";
import { msg } from "./messages.js";
import { KIND_MODEL, CHARACTERS } from "./model-spec.mjs";
import { VEHICLES } from "./vehicle-catalog.js";
import { APPEARANCE_PARTS, APPEARANCE_PALETTE } from "./avatar-appearance.js";
import { VEHICLE_PAINTS, UPGRADE_COSTS } from "./vehicle-customization.js";
import { HOUSE_PALETTES, HOUSE_SHAPES, HOUSE_OPTIONS } from "./house-customization.js";
import { WARDROBE, wardrobeGender } from "./avatar-wardrobe.js";

const SPRITE = url("icons/sprite.svg");
const ico = (id, cls = "ico") =>
  `<svg class="${cls}" aria-hidden="true"><use href="${SPRITE}#ico-${id}"></use></svg>`;

/**
 * Item icon: the baked 128px render of the item's GLB when one exists,
 * layered over the sprite glyph (the img removes itself if the PNG is
 * missing, leaving the sprite visible).
 * @param {string} kind
 */
const itemIcon = (kind) => {
  const spr = ico(KIND_ICON[kind] ?? "package");
  const model = KIND_MODEL[kind];
  if (!model) return spr;
  return `<span class="gs-i gs-baked">${spr}<img src="${url(
    `assets/icons/${model}.png`,
  )}" alt="" onerror="this.remove()"></span>`;
};

/** Inventory kind → sprite id. */
const KIND_ICON = {
  paddy: "wheat",
  rice: "wheat",
  ragi: "wheat",
  wheat: "wheat",
  chilli: "carrot",
  cotton: "package",
  vegetable: "carrot",
  seeds: "sow",
  fish: "fish",
  milk: "milk",
  egg: "egg",
  hay: "threshing",
  wood: "package",
  fodder: "wheat",
};

const TOOLS = [
  { id: "hoe", icon: "hoe", key: "game.tHoe" },
  { id: "seeds", icon: "sow", key: "game.tSeeds" },
  { id: "water", icon: "water", key: "game.tWater" },
  { id: "sickle", icon: "harvest", key: "game.tSickle" },
  { id: "rod", icon: "rod", key: "game.tRod" },
  { id: "hammer", icon: "build", key: "game.tHammer" },
];

const TABS = [
  { id: "character", icon: "walk", key: "menu.character" },
  { id: "house", icon: "home", key: "menu.house" },
  { id: "farm", icon: "sow", key: "hud.farm" },
  { id: "garage", icon: "buggy", key: "hud.garage" },
  { id: "inventory", icon: "backpack", key: "hud.inventory" },
  { id: "journal", icon: "journal", key: "hud.journal" },
  { id: "market", icon: "store", key: "hud.market" },
  { id: "build", icon: "build", key: "hud.build" },
];

const t = (id, args) => {
  try {
    return msg(id, args);
  } catch {
    return id;
  }
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Autoload runs before the first user gesture; Chrome blocks vibration then.
/** @param {number | number[]} pattern */
const vibrate = pattern => { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(pattern); };

/**
 * @param {HTMLElement} host #world section
 */
export function initGameUI(host) {
  if (document.getElementById("game-status")) return globalThis.__gameUI;

  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.append(style);

  host.insertAdjacentHTML(
    "beforeend",
    `<div id="game-status" hidden>
       <div id="hud-resources" aria-label="Player resources">
         <span class="gs-chip" id="hud-rupees" title="${t("hud.rupees")}">${ico("rupee")}<b>0</b></span>
         <span class="gs-chip" id="hud-food" title="Food in inventory">${ico("wheat")}<b>0</b></span>
         <span class="gs-chip" id="hud-water" title="Water in inventory">${ico("water")}<b>0</b></span>
         <span class="gs-chip" id="hud-gold" title="Gold in inventory">${ico("coins")}<b>0</b></span>
       </div>
       <span class="gs-chip" id="hud-day">${ico("calendar")}<b>—</b></span>
       <span class="gs-chip" id="hud-speed" hidden title="km/h">${ico("gauge")}<b>0</b><i>km/h</i></span>
       <span class="gs-chip" id="hud-fuel" hidden>${ico("fuel")}<b>100</b><i>%</i></span>
     </div>
     <div id="hotbar" hidden role="toolbar" aria-label="${t("hud.tools")}"></div>
     <div id="toast-stack" aria-live="polite"></div>
     <div id="quest-banner" hidden role="status"></div>
     <div id="title-screen" hidden>
       <div class="ts-card">
         <div class="ts-mark">${ico("compass", "ts-logo")}<span>Telugu&nbsp;States</span></div>
         <p class="ts-sub">${t("game.sub")}</p>
         <div class="ts-load"><i id="ts-bar"></i></div>
         <p class="ts-tip" id="ts-tip">${t("game.loading")}</p>
         <button type="button" id="title-play" class="ts-play" disabled>${ico("play")}<span>${t("game.play")}</span></button>
         <div class="ts-row">
           <button type="button" id="ts-settings" class="ts-icon" aria-label="${t("game.settings")}">${ico("settings")}</button>
           <button type="button" id="ts-credits" class="ts-icon" aria-label="${t("game.credits")}">${ico("info")}</button>
           <button type="button" id="ts-lang" class="ts-lang" data-lang-trigger>EN / తెలుగు</button>
         </div>
       </div>
     </div>
     <div id="game-screens" hidden>
       <div class="gs-panel" role="dialog" aria-modal="true" aria-label="${t("hud.hub")}">
         <header class="gs-head">
           <button type="button" id="gs-lobby" class="gs-lobby">${ico("home")} <span>Lobby</span></button><b id="gs-title">${t("hud.inventory")}</b>
           <button type="button" id="gs-close" class="gs-x" aria-label="${t("hud.closeMenu")}">${ico("close")}</button>
         </header>
         <nav class="gs-tabs" role="tablist"></nav>
         <div class="gs-body" id="gs-body"></div>
       </div>
     </div>
     <div id="credits-screen" hidden>
       <div class="cs-card" role="dialog" aria-modal="true" aria-label="${t("game.credits")}">
         <header class="cs-head">
           <b>${t("game.credits")}</b>
           <button type="button" id="cs-close" class="gs-x" aria-label="${t("hud.closeMenu")}">${ico("close")}</button>
         </header>
         <div class="cs-body">
           <p class="cs-note" id="cs-note"></p>
           <div id="cs-list"><p class="gs-empty">${t("credits.loading")}</p></div>
         </div>
       </div>
     </div>`,
  );

  // ---- sprite is referenced externally; nothing to inline ---------------

  const $ = (sel) => host.querySelector(sel);
  const statusEl = /** @type {HTMLElement} */ ($("#game-status"));
  const hotbar = /** @type {HTMLElement} */ ($("#hotbar"));
  const toastStack = /** @type {HTMLElement} */ ($("#toast-stack"));
  const banner = /** @type {HTMLElement} */ ($("#quest-banner"));
  const title = /** @type {HTMLElement} */ ($("#title-screen"));
  const screens = /** @type {HTMLElement} */ ($("#game-screens"));
  const body = /** @type {HTMLElement} */ ($("#gs-body"));
  const tabsEl = /** @type {HTMLElement} */ ($(".gs-tabs"));

  // ---- hotbar ------------------------------------------------------------
  hotbar.innerHTML = TOOLS.map(
    (tool) =>
      `<button type="button" class="hb-slot" data-tool="${tool.id}" aria-pressed="false" aria-label="${t(tool.key)}" title="${t(tool.key)}">${ico(tool.icon)}</button>`,
  ).join("");
  let tool = "seeds";
  const setTool = (id) => {
    tool = id;
    for (const el of hotbar.querySelectorAll(".hb-slot"))
      el.setAttribute(
        "aria-pressed",
        String((/** @type {HTMLElement} */ (el).dataset.tool) === id),
      );
    host.querySelectorAll("[data-farm-select]").forEach(el => el.setAttribute("aria-pressed", String((/** @type {HTMLElement} */ (el)).dataset.farmSelect === id)));
    vibrate(8);
  };
  hotbar.addEventListener("click", (e) => {
    const btn = /** @type {HTMLElement|null} */ (
      e.target.closest("[data-tool]")
    );
    if (!btn) return;
    if (btn.dataset.tool === "hammer") openScreen("build");
    else setTool(btn.dataset.tool);
  });
  setTool("seeds");

  // Each held control owns its pointer until release/cancel. Steering and
  // throttle support two simultaneous touches, unlike the walking joystick.
  const steering = document.createElement("div");
  steering.id = "drive-steering";
  steering.hidden = true;
  steering.setAttribute("role", "group");
  steering.setAttribute("aria-label", t("drive.steer"));
  steering.innerHTML = `<button type="button" data-pedal="left" aria-label="${t("drive.left")}">${ico("next")}<span>${t("drive.left")}</span></button><span class="drive-wheel" aria-hidden="true">${ico("wheel")}</span><button type="button" data-pedal="right" aria-label="${t("drive.right")}">${ico("next")}<span>${t("drive.right")}</span></button>`;
  const pedals = document.createElement("div");
  pedals.id = "drive-pedals";
  pedals.hidden = true;
  pedals.setAttribute("role", "group");
  pedals.setAttribute("aria-label", t("drive.controls"));
  pedals.innerHTML = `<button type="button" data-pedal="reverse" aria-label="${t("drive.reverse")}">${ico("next")}<span>${t("drive.reverse")}</span></button><button type="button" data-pedal="brake" aria-label="Brake">${ico("pause")}<span>Brake</span></button><button type="button" data-pedal="forward" aria-label="${t("drive.accelerate")}">${ico("next")}<span>${t("drive.accelerate")}</span></button>`;
  host.append(steering, pedals);
  const heldPedals = new Map();
  const keyboardPedals = new Set();
  const clearPedals = () => { heldPedals.clear(); keyboardPedals.clear(); };
  for (const btn of /** @type {NodeListOf<HTMLButtonElement>} */ (host.querySelectorAll("#drive-steering button, #drive-pedals button"))) {
    btn.addEventListener("pointerdown", e => {
      e.preventDefault();
      heldPedals.set(e.pointerId, btn.dataset.pedal);
      btn.setPointerCapture(e.pointerId);
    });
    for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
      btn.addEventListener(event, e => { heldPedals.delete((/** @type {PointerEvent} */ (e)).pointerId); });
    btn.addEventListener("keydown", e => {
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); keyboardPedals.add(btn.dataset.pedal); }
    });
    btn.addEventListener("keyup", e => {
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); keyboardPedals.delete(btn.dataset.pedal); }
    });
    btn.addEventListener("blur", () => keyboardPedals.delete(btn.dataset.pedal));
  }
  host.querySelector("#world-menu")?.addEventListener("click", clearPedals);
  window.addEventListener("blur", clearPedals);
  document.addEventListener("visibilitychange", () => { if (document.hidden) clearPedals(); });
  /** @param {boolean} flag */
  const setDriving = flag => {
    clearPedals();
    host.classList.toggle("driving", !!flag);
    steering.hidden = pedals.hidden = !flag;
  };
  const driveInput = () => {
    const values = new Set([...heldPedals.values(), ...keyboardPedals]);
    return {
      throttle: Number(values.has("forward")) - Number(values.has("reverse")),
      steer: Number(values.has("right")) - Number(values.has("left")),
      brake: Number(values.has("brake")),
    };
  };

  const farmToggle = document.createElement("button");
  farmToggle.type = "button";
  farmToggle.id = "farm-toggle";
  farmToggle.hidden = true;
  $(".pace-panel")?.append(farmToggle);
  let farmContext = "";
  /** @param {boolean} allowed @param {boolean} active */
  const setFarmContext = (allowed, active) => {
    const state = `${!!allowed}:${!!active}:${document.documentElement.lang}`;
    if (state === farmContext) return;
    farmContext = state;
    host.classList.toggle("farming-mode", !!active);
    farmToggle.hidden = !allowed;
    farmPanel.hidden = !active;
    farmToggle.setAttribute("aria-pressed", String(!!active));
    const label = t(active ? "farm.exitMode" : "farm.enterMode");
    farmToggle.setAttribute("aria-label", label);
    farmToggle.title = label;
    farmToggle.innerHTML = ico(active ? "exit" : "sow");
  };
  farmToggle.addEventListener("click", () => {
    const L = /** @type {any} */ (globalThis).atlasLife;
    const active = L?.setFarmMode?.(!L.farmMode);
    setFarmContext(!!L?.canFarm, !!active);
  });

  // The reference-style farm palette selects the existing tools; the nearby
  // contextual button performs the action at the player's current plot.
  const farmPanel = document.createElement("div");
  farmPanel.id = "farm-panel";
  farmPanel.hidden = true;
  farmPanel.setAttribute("role", "toolbar");
  farmPanel.setAttribute("aria-label", t("hud.farm"));
  farmPanel.innerHTML = [["hoe","hoe","game.plough"],["seeds","sow","game.tSeeds"],["water","water","game.tWater"],["fertilizer","sow","game.fertilize"],["sickle","harvest","game.tSickle"]].map(([id,icon,key]) =>
    `<button type="button" data-farm-select="${id}" aria-pressed="${id === tool}">${ico(icon)}<span>${t(key)}</span></button>`).join("") +
    `<label class="farm-crop-label"><span>${document.documentElement.lang==='te'?'పంట':'Crop'}</span><select aria-label="Crop" id="farm-crop-select">${["ragi","paddy","chilli","cotton","vegetable"].map(id=>`<option value="${id}">${id}</option>`).join("")}</select></label>`;
  host.append(farmPanel);
  const farmCropSelect = /** @type {HTMLSelectElement} */ (farmPanel.querySelector("#farm-crop-select"));
  try { const crop=localStorage.getItem("atlas-farm-crop-v1"); if (crop && [...farmCropSelect.options].some(o=>o.value===crop)) farmCropSelect.value=crop; } catch {}
  function refreshFarmLanguage() {
    const te=document.documentElement.lang==='te', label=te?'పంట':'Crop';
    const caption=farmPanel.querySelector('.farm-crop-label span');
    if (caption) caption.textContent=label;
    farmCropSelect.setAttribute('aria-label',label);
    /** @type {Record<string, string[]>} */
    const names={ragi:['Ragi','రాగి'],paddy:['Paddy','వరి'],chilli:['Chilli','మిర్చి'],cotton:['Cotton','పత్తి'],vegetable:['Vegetable','కూరగాయలు']};
    for (const option of farmCropSelect.options) option.textContent=names[option.value]?.[te?1:0] || option.value;
  }
  refreshFarmLanguage();
  farmCropSelect.addEventListener("change",()=>/** @type {any} */ (globalThis).atlasLife?.setFarmCrop(farmCropSelect.value));
  farmPanel.addEventListener("click", e => {
    const button = (/** @type {HTMLElement|null} */ (e.target))?.closest("button");
    if (!button) return;
    if (button.dataset.farmSelect) setTool(button.dataset.farmSelect);
    else if (button.hasAttribute("data-farm-inventory")) openScreen("inventory");
    else if (button.hasAttribute("data-farm-exit")) farmToggle.click();
  });

  // The fishing controls appear only after the player casts at water.
  const fishPanel = document.createElement("div");
  fishPanel.id = "fish-panel"; fishPanel.hidden = true;
  fishPanel.setAttribute("role", "status");
  fishPanel.innerHTML = `<strong></strong><span></span><button type="button" data-fish-bait aria-pressed="false">🪱<b></b></button><button type="button" data-fish-buy>+<b></b></button><button type="button" data-fish-inventory>${ico("backpack")}<b></b></button><button type="button" data-fish-exit>${ico("exit")}<b></b></button>`;
  host.append(fishPanel);
  let fishState = "";
  function setFishContext(active, phase, lastCatch, baitCount=0, baitOn=false) {
    const lang=document.documentElement.lang, state=`${active}:${phase}:${lastCatch?.kind||''}:${lastCatch?.kg||0}:${baitCount}:${baitOn}:${lang}`;
    if (state===fishState) return; fishState=state;
    fishPanel.hidden=!active; host.classList.toggle("fishing-mode",!!active);
    if (!active) return;
    const te=lang==='te';
    /** @param {string} selector @param {string} text */
    const label=(selector,text)=>{const node=fishPanel.querySelector(selector);if(node)node.textContent=text;};
    label('strong',te?'చేపలు పట్టడం':'Fishing');
    label('span',phase==='bite' ? (te?'చేప చిక్కింది! లాగండి':'Bite! Reel now') : phase==='waiting' ? (te?'చేప కోసం వేచి ఉండండి…':'Waiting for a bite…') : phase==='landed' ? (te?'చేప దొరికింది':'Caught') + ` ${lastCatch?.kind||''} · ${lastCatch?.kg||0} kg` : (te?'మళ్లీ గాలం వేయండి':'Cast again'));
    fishPanel.querySelector('[data-fish-bait]')?.setAttribute('aria-pressed',String(baitOn));
    label('[data-fish-bait] b',(te?'ఎర ':'Bait ')+baitCount);
    label('[data-fish-buy] b','+5 ₹20');
    label('[data-fish-inventory] b',te?'సంచి':'Catch');
    label('[data-fish-exit] b',te?'ఆపు':'Exit');
  }
  fishPanel.addEventListener('click', async e=>{
    const b=e.target.closest('button'), L=globalThis.atlasLife; if (!b || !L) return;
    if (b.hasAttribute('data-fish-exit')) L.exitFishing();
    else if (b.hasAttribute('data-fish-inventory')) openScreen('inventory');
    else if (b.hasAttribute('data-fish-bait')) L.setFishingBait(b.getAttribute('aria-pressed')!=='true');
    else if (b.hasAttribute('data-fish-buy')) {
      b.disabled=true; const result=await L.buyFishingBait(); b.disabled=false;
      toast(result.ok ? uiCopy('Bought 5 bait','5 ఎర కొనుగోలు చేశారు') : uiCopy('Cannot buy bait','ఎర కొనలేము'),'fish');
    }
  });

  // ---- placement bar (build ghost) ---------------------------------------
  const placeBar = document.createElement("div");
  placeBar.id = "place-bar";
  placeBar.hidden = true;
  placeBar.innerHTML = `<b></b>
    <button type="button" data-pr="-1" aria-label="${t("game.rotL")}" title="${t("game.rotL")}">${ico("rotate")}</button>
    <button type="button" data-pr="1" class="pb-cw" aria-label="${t("game.rotR")}" title="${t("game.rotR")}">${ico("rotate")}</button>
    <button type="button" data-pok class="pb-ok" aria-label="${t("game.placeOk")}">${ico("check")}</button>
    <button type="button" data-pno class="pb-no" aria-label="${t("game.placeNo")}">${ico("close")}</button>`;
  host.append(placeBar);
  placeBar.addEventListener("click", async (e) => {
    const btn = /** @type {HTMLElement|null} */ (
      e.target.closest("button")
    );
    if (!btn) return;
    const L = globalThis.atlasLife;
    if (!L) return;
    if (btn.dataset.pr) {
      L._placeRotate?.(Number(btn.dataset.pr) * (Math.PI / 12));
      vibrate(6);
      return;
    }
    if (btn.hasAttribute("data-pno")) {
      L._placeEnd?.();
      return;
    }
    if (btn.hasAttribute("data-pok")) {
      const type = L._placing?.type ?? "";
      const r = L._placeConfirm?.() ?? { ok: false, why: "unavailable" };
      toast(
        r.ok
          ? t("game.built", { what: t("game.st." + type) })
          : t("game.buildFail", { why: r.why }),
        "build",
      );
      if (r.ok) {
        L._placeEnd?.();
        await L.persist();
      }
    }
  });
  const PLACE_WHY = {
    "too-steep": "game.steep",
    overlap: "game.overlap",
    "cannot-afford": "game.poor",
    cap: "game.cap",
  };
  /** @param {{type: string, valid: boolean, why: string}|null} state */
  const placeUI = (state) => {
    if (!state) {
      placeBar.hidden = true;
      delete placeBar.dataset.rendered;
      return;
    }
    const sig = `${state.type}:${state.valid}:${state.why}`;
    if (placeBar.dataset.rendered === sig) return;
    placeBar.dataset.rendered = sig;
    placeBar.hidden = false;
    placeBar.querySelector("b").textContent = state.valid
      ? t("game.placing", { what: t("game.st." + state.type) })
      : t(PLACE_WHY[state.why] ?? "game.buildFail", {
          why: state.why,
        });
    const ok = /** @type {HTMLElement} */ (placeBar.querySelector("[data-pok]"));
    ok.disabled = !state.valid;
    placeBar.classList.toggle("pb-bad", !state.valid);
  };

  // ---- character carousel (Settings → edit character) --------------------
  const SKINS = [
    { id: "real_male", label: `${t("game.whoM")} · ${t("game.ch.casual")}`, icon: url("art/real-male-preview.png") },
    { id: "classic-woman", label: t("game.classicW"), icon: null },
    { id: "classic-man", label: t("game.classicM"), icon: null },
    ...Object.keys(CHARACTERS).map((k) => {
      const role = k.startsWith("char_m_")
        ? k.slice(7)
        : k.startsWith("char_f_")
          ? k.slice(7)
          : k.slice(5);
      const who = k.startsWith("char_m_") ? t("game.whoM") : t("game.whoW");
      return {
        id: k,
        label: `${who} · ${t("game.ch." + role)}`,
        icon: url(`assets/icons/${k}.png`),
      };
    }),
  ];
  let skinIdx = 0;
  const sheetEl = /** @type {HTMLElement|null} */ ($(".world-sheet"));
  if (sheetEl) {
    const sec = document.createElement("section");
    sec.className = "walk-settings char-edit";
    sec.innerHTML = `
      <div class="eyebrow">${t("menu.character")}</div>
      <div class="char-carousel">
        <button type="button" class="cc-arrow" data-cc="-1" aria-label="${t("game.prevChar")}">${ico("next")}</button>
        <div class="cc-stage"><span class="cc-fig">${ico("walk")}</span><img alt="" width="160" height="160"><b></b></div>
        <button type="button" class="cc-arrow" data-cc="1" aria-label="${t("game.nextChar")}">${ico("next")}</button>
      </div>
      <div class="cc-dots" aria-hidden="true"></div>`;
    sheetEl.insertBefore(sec, sheetEl.querySelector(".detail-note"));
    const img = /** @type {HTMLImageElement} */ (sec.querySelector("img"));
    const nameEl = /** @type {HTMLElement} */ (sec.querySelector("b"));
    const dots = sec.querySelector(".cc-dots");
    const renderSkin = () => {
      const it = SKINS[skinIdx];
      nameEl.textContent = it.label;
      const fig = sec.querySelector(".cc-fig");
      if (it.icon) {
        img.src = it.icon;
        img.hidden = false;
        if (fig) fig.hidden = true;
      } else {
        img.removeAttribute("src");
        img.hidden = true;
        if (fig) fig.hidden = false;
      }
      if (dots) {
        const want = `${skinIdx}/${SKINS.length - 1}`;
        if (dots.dataset.sig !== want) {
          dots.dataset.sig = want;
          dots.textContent = `${skinIdx + 1} / ${SKINS.length}`;
        }
      }
    };
    renderSkin();
    sec.addEventListener("click", async (e) => {
      const btn = /** @type {HTMLElement|null} */ (
        e.target.closest("[data-cc]")
      );
      if (!btn) return;
      skinIdx =
        (skinIdx + Number(btn.dataset.cc) + SKINS.length) % SKINS.length;
      renderSkin();
      vibrate(8);
      const L = globalThis.atlasLife;
      const ok = await L?.setAvatar?.(SKINS[skinIdx].id);
      toast(ok === false ? t("game.skinFail") : t("game.skinOk"), "walk");
    });
    // Sync the dots to whatever is equipped once life is up.
    Promise.resolve(globalThis.atlasLife?.ready?.()).then(() => {
      const av = globalThis.atlasLife?.getAvatar?.();
      if (!av) return;
      const wantId =
        av.skin || (av.walker === "man" ? "classic-man" : "classic-woman");
      const i = SKINS.findIndex((x) => x.id === wantId);
      if (i >= 0 && i !== skinIdx) {
        skinIdx = i;
        renderSkin();
      }
    });
  }

  // ---- guided tutorial (first run coach marks) ---------------------------
  const TUT_KEY = "atlas-tutorial-seen";
  const TUT_STEPS = [
    { ev: "move", sel: ".joystick", k: "tut.1" },
    { ev: "done", sel: null, k: "tut.5" },
  ];
  const tutCard = document.createElement("div");
  tutCard.id = "tut-card";
  tutCard.hidden = true;
  tutCard.innerHTML = `<b></b><p></p><button type="button" class="tut-skip">${t("tut.skip")}</button>`;
  host.append(tutCard);
  let tutI = -1;
  let tutPulse = null;
  const tutClearPulse = () => {
    tutPulse?.classList.remove("tut-pulse");
    tutPulse = null;
  };
  const tutShow = (i) => {
    tutClearPulse();
    if (i >= TUT_STEPS.length) {
      tutCard.hidden = true;
      tutI = -1;
      try {
        localStorage.setItem(TUT_KEY, "1");
      } catch {}
      toast(t("tut.done"), "check");
      return;
    }
    tutI = i;
    const step = TUT_STEPS[i];
    tutCard.hidden = false;
    tutCard.querySelector("b").textContent = t("tut.head", { n: i + 1, all: TUT_STEPS.length });
    tutCard.querySelector("p").textContent = t(step.k);
    if (step.sel) {
      const el = document.querySelector(step.sel);
      if (el) {
        tutPulse = el;
        el.classList.add("tut-pulse");
      }
    }
  };
  tutCard.querySelector(".tut-skip").addEventListener("click", () => {
    tutClearPulse();
    tutCard.hidden = true;
    tutI = -1;
    try {
      localStorage.setItem(TUT_KEY, "1");
    } catch {}
  });
  /** World/game events advance the active step (same event names). */
  const tutEvent = (ev) => {
    if (tutI < 0) return;
    if (TUT_STEPS[tutI].ev === ev) tutShow(tutI + 1);
  };
  // joystick + hotbar are local; the world reports action/drive.
  $(".joystick")?.addEventListener("pointerdown", () => tutEvent("move"), {
    once: false,
  });
  hotbar.addEventListener("click", () => tutEvent("tool"));
  const tutMaybeStart = () => {
    try {
      if (localStorage.getItem(TUT_KEY)) return;
    } catch {
      return;
    }
    if (!title.hidden) {
      setTimeout(tutMaybeStart, 1500);
      return;
    }
    const snapMode = globalThis.atlasWalk?.snapshot?.()?.mode;
    if (snapMode !== "ground") {
      setTimeout(tutMaybeStart, 1500);
      return;
    }
    setTimeout(() => tutShow(0), 900);
  };
  setTimeout(tutMaybeStart, 2500);

  // ---- tab bar -----------------------------------------------------------
  tabsEl.innerHTML = TABS.map(
    (tab, i) =>
      `<button type="button" role="tab" data-tab="${tab.id}" aria-selected="${i === 0}">${ico(tab.icon)}<span>${t(tab.key)}</span></button>`,
  ).join("");

  // ---- title screen ------------------------------------------------------
  let readyPoll = 0;
  const pollReady = () => {
    const snap = globalThis.atlasWalk?.snapshot?.();
    if (!snap) return false;
    const bar = /** @type {HTMLElement} */ ($("#ts-bar"));
    const tip = /** @type {HTMLElement} */ ($("#ts-tip"));
    const play = /** @type {HTMLButtonElement} */ ($("#title-play"));
    if (snap.ready) {
      if (bar) bar.style.width = "100%";
      if (tip) tip.textContent = t("game.ready");
      if (play) play.disabled = false;
      if (readyPoll) clearInterval(readyPoll);
      readyPoll = 0;
      return true;
    }
    if (bar) bar.style.width = `${Math.min(92, 20 + (snap.housesDrawn ?? 0))}%`;
    return false;
  };
  if (!pollReady()) readyPoll = window.setInterval(pollReady, 200);
  // Backstop: never leave Play disabled if the snapshot reports ready.
  window.setTimeout(() => {
    if (globalThis.atlasWalk?.snapshot?.()?.ready) pollReady();
  }, 1500);

  const dismissTitle = () => {
    title.classList.add("ts-out");
    setTimeout(() => {
      title.hidden = true;
      statusEl.hidden = false;
      hotbar.hidden = !!open;
    }, 320);
    localStorage.setItem("atlas-title-seen", "1");
    vibrate(12);
  };
  $("#title-play")?.addEventListener("click", dismissTitle);
  $("#ts-settings")?.addEventListener("click", () => {
    dismissTitle();
    setTimeout(() => (/** @type {HTMLElement|null} */ ($("#world-menu")))?.click(), 350);
  });
  $("#ts-credits")?.addEventListener("click", () => openCredits());
  $("#ts-lang")?.addEventListener("click", () => {
    document.querySelector("[data-lang]")?.click();
  });
  // First visit shows the title; a returning player drops in via Continue.
  const seen = localStorage.getItem("atlas-title-seen");
  title.hidden = false;
  if (seen) {
    // Still show it (Play acts as Continue) — the backdrop is the game.
  }

  // ---- screens -----------------------------------------------------------
  let open = /** @type {string|null} */ (null);

  let disposeHousePreview = () => {};
  let housePreviewVersion = 0;
  function clearHousePreview() { housePreviewVersion++; disposeHousePreview(); disposeHousePreview = () => {}; }
  let disposeAvatarPreview = () => {};
  let disposeVehiclePreview = () => {};
  let vehiclePreviewVersion = 0;
  function clearVehiclePreview() { vehiclePreviewVersion++; disposeVehiclePreview(); disposeVehiclePreview = () => {}; }
  let previewVersion = 0;
  function clearAvatarPreview() { previewVersion++; disposeAvatarPreview(); disposeAvatarPreview = () => {}; }
  function renderBody() {
    if (!open) return;
    if (open !== "character") clearAvatarPreview();
    if (open !== "house") clearHousePreview();
    if (open !== "garage") clearVehiclePreview();
    if (open === "character") renderCharacter();
    else if (open === "house") renderHouse();
    else if (open === "farm") renderFarm();
    else if (open === "garage") renderGarage();
    else if (open === "inventory") renderInventory();
    else if (open === "journal") renderJournal();
    else if (open === "market") renderMarket();
    else if (open === "build") renderBuild();
  }

  function openScreen(name) {
    clearPedals();
    open = name;
    screens.dataset.screen = name;
    screens.hidden = false;
    host.classList.add("ui-modal");
    // full screens own the bottom edge: park the hotbar + action rail
    const hb = document.getElementById("hotbar");
    if (hb) hb.hidden = true;
    const rail = document.getElementById("act-rail");
    if (rail) rail.hidden = true;
    for (const el of tabsEl.querySelectorAll("[data-tab]"))
      el.setAttribute(
        "aria-selected",
        String((/** @type {HTMLElement} */ (el).dataset.tab) === name),
      );
    const tab = TABS.find((x) => x.id === name);
    const titleEl = /** @type {HTMLElement} */ ($("#gs-title"));
    if (tab) titleEl.textContent = t(tab.key);
    renderBody();
    vibrate(8);
  }

  function closeScreens() {
    clearAvatarPreview(); clearVehiclePreview(); clearHousePreview();
    open = null;
    screens.hidden = true;
    host.classList.remove("ui-modal");
    const hb = document.getElementById("hotbar");
    if (hb) hb.hidden = false;
    const rail = document.getElementById("act-rail");
    if (rail) rail.hidden = false;
  }

  tabsEl.addEventListener("click", (e) => {
    const btn = /** @type {HTMLElement|null} */ (e.target.closest("[data-tab]"));
    if (btn?.dataset.tab) openScreen(btn.dataset.tab);
  });
  $("#gs-close")?.addEventListener("click", closeScreens);
  $("#gs-lobby")?.addEventListener("click", () => { closeScreens(); window.dispatchEvent(new Event("atlas:return-lobby")); });
  screens.addEventListener("click", (e) => {
    if (e.target === screens) closeScreens();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && open) closeScreens();
  });

  const life = () => globalThis.atlasLife;

  /** @param {string} en @param {string} te */
  const uiCopy = (en, te) => document.documentElement.lang === "te" ? te : en;
  let characterGroup = "all";
  function renderCharacter() {
    const L = life();
    if (!L) return;
    const avatar = L.getAvatar();
    const selected = avatar.skin || (avatar.walker === "man" ? "classic-man" : "classic-woman");
    const skin = SKINS.find(x => x.id === selected) || SKINS[0];
    const appearance = L.getAppearance();
    const gender = /** @type {'m'|'f'|null} */ (wardrobeGender(selected)), wardrobe = L.getWardrobe();
    /** @type {Record<string, string>} */
    const partLabels = document.documentElement.lang === "te"
      ? {skin:"చర్మం", hair:"జుట్టు", top:"చొక్కా", bottom:"ప్యాంటు", feet:"పాదరక్షలు"}
      : {skin:"Skin", hair:"Hair", top:"Top", bottom:"Bottom", feet:"Shoes"};
    clearAvatarPreview();
    const version = previewVersion;
    const shown = SKINS.filter(x => characterGroup === "all" ||
      (characterGroup === "male" ? x.id === "real_male" || x.id === "classic-man" || x.id.startsWith("char_m_") : x.id === "classic-woman" || x.id.startsWith("char_f_")));
    body.innerHTML = `<div class="character-layout"><section class="character-stage"><div class="character-portrait">${skin.icon ? `<img src="${skin.icon}" alt="">` : ico("walk")}</div><div class="character-caption"><small>${t("menu.character")}</small><h2>${skin.label}</h2></div><button type="button" class="character-random" data-avatar-random>${ico("rotate")} ${uiCopy("Randomize", "యాదృచ్ఛికం")}</button></section>
      <section class="character-picker"><header><h2>${t("menu.character")}</h2><p>${uiCopy("Choose a character preset", "పాత్రను ఎంచుకోండి")}</p></header><div class="character-groups" role="group" aria-label="Character presets"><button data-avatar-group="all" aria-pressed="${characterGroup === 'all'}">${uiCopy("All", "అన్నీ")}</button><button data-avatar-group="male" aria-pressed="${characterGroup === 'male'}">${uiCopy("Male", "పురుషుడు")}</button><button data-avatar-group="female" aria-pressed="${characterGroup === 'female'}">${uiCopy("Female", "మహిళ")}</button></div><h3>${uiCopy("Presets", "పాత్రలు")}</h3><div class="character-choices">${shown.map(x => `<button type="button" data-avatar="${x.id}" aria-pressed="${x.id === selected}" aria-label="${x.label}">${x.icon ? `<img src="${x.icon}" alt="">` : ico("walk")}<span>${x.label}</span></button>`).join("")}</div>${gender && wardrobe ? `<h3>${uiCopy("Clothing and hair", "దుస్తులు మరియు జుట్టు")}</h3><p class="character-colour-hint">${uiCopy("Mix parts from these compatible characters.", "ఈ పాత్రల దుస్తులు, జుట్టును కలపండి.")}</p><div class="wardrobe-controls">${Object.entries(WARDROBE[gender]).map(([part,options])=>`<div class="wardrobe-row"><strong>${partLabels[part]}</strong><div role="group" aria-label="${partLabels[part]}"><button type="button" data-wardrobe-part="${part}" data-wardrobe-id="default" aria-pressed="${!wardrobe[part]}">${uiCopy("Default", "మూలం")}</button>${options.map(id=>`<button type="button" data-wardrobe-part="${part}" data-wardrobe-id="${id}" aria-label="${partLabels[part]} · ${id.slice(7)}" aria-pressed="${wardrobe[part]===id}"><img src="${url(`assets/icons/${id}.png`)}" alt=""><small>${id.slice(7)}</small></button>`).join("")}</div></div>`).join("")}</div>` : `<p class="character-colour-hint">${uiCopy("Select a modular character to mix clothing and hair.", "దుస్తులు, జుట్టు మార్చేందుకు మాడ్యులర్ పాత్రను ఎంచుకోండి.")}</p>`}<h3>${uiCopy("Colours", "రంగులు")}</h3><p class="character-colour-hint">${uiCopy("Colours vary by character; classic walkers cannot be recoloured.", "రంగులు పాత్రను బట్టి మారతాయి; క్లాసిక్ పాత్రలకు రంగులు మార్చలేరు.")}</p><div class="appearance-controls">${APPEARANCE_PARTS.map(part => `<div class="appearance-row"><strong>${partLabels[part]}</strong><button type="button" data-appearance-part="${part}" data-appearance-colour="default" aria-label="${part}: default" aria-pressed="${!appearance[part]}">↺</button>${(/** @type {Record<string, string[]>} */ (APPEARANCE_PALETTE))[part].map(colour => `<button type="button" data-appearance-part="${part}" data-appearance-colour="${colour}" style="--swatch:${colour}" aria-label="${part}: ${colour}" aria-pressed="${appearance[part] === colour}"></button>`).join("")}</div>`).join("")}</div><button type="button" class="gs-act character-confirm" data-character-confirm>${ico("check")} ${uiCopy("Save", "సేవ్")}</button></section></div>`;
    const preview = body.querySelector(".character-portrait");
    const source = L.getAvatarPreviewRoot?.();
    if (source && preview) import("./avatar-preview.js").then(({makeAvatarPreview}) => {
      if (version !== previewVersion || open !== "character" || !preview.isConnected) return;
      disposeAvatarPreview = makeAvatarPreview(preview, source, appearance);
      preview.querySelector("img, svg")?.setAttribute("hidden", "");
    }).catch(error => console.warn("[avatar preview]", error));
  }

  function renderHouse() {
    const L = life();
    if (!L) return;
    clearHousePreview(); const version=housePreviewVersion;
    const data=L.getHomePreviewData(), style=L.getHomeStyle();
    if (!data || !style) {
      body.innerHTML=`<div class="house-empty"><h2>${uiCopy("Your house", "మీ ఇల్లు")}</h2><p>${uiCopy("Select a home first to customize its colours on this device.", "రంగులను మార్చడానికి ముందు ఇంటిని ఎంచుకోండి.")}</p><button type="button" class="gs-act" data-find-home>${uiCopy("Choose home", "ఇల్లు ఎంచుకోండి")}</button></div>`;
      return;
    }
    body.innerHTML=`<div class="house-customizer"><section class="house-stage"><div class="house-preview" aria-label="House preview"></div><div class="house-caption"><h2>${uiCopy("My house", "నా ఇల్లు")}</h2><p>${uiCopy("Colours are saved on this device", "రంగులు ఈ పరికరంలో సేవ్ అవుతాయి")}</p></div></section><aside class="house-options"><h2>${uiCopy("Customize your house", "మీ ఇంటిని మార్చుకోండి")}</h2><div class="house-colour-group"><h3>${uiCopy("Roof style", "పైకప్పు రకం")}</h3><div class="house-roof-styles"><button type="button" data-house-part="shape" data-house-colour="default" aria-pressed="${!style.shape}">${uiCopy("Original", "మూలం")}</button>${HOUSE_SHAPES.map(shape=>`<button type="button" data-house-part="shape" data-house-colour="${shape}" aria-pressed="${style.shape===shape}">${uiCopy(({tile:"Tile",thatch:"Thatch",sheet:"Sheet",flat:"Flat"})[shape] || shape,({tile:"పెంకులు",thatch:"గడ్డి",sheet:"రేకు",flat:"డాబా"})[shape] || shape)}</button>`).join("")}</div></div>${Object.entries(HOUSE_PALETTES).map(([part,palette])=>`<div class="house-colour-group"><h3>${part==='roof'?uiCopy("Roof colour", "పైకప్పు రంగు"):uiCopy("Wall colour", "గోడ రంగు")}</h3><div class="house-swatches"><button type="button" data-house-part="${part}" data-house-colour="default" aria-label="${part} default" aria-pressed="${!style[part]}">↺</button>${palette.map(colour=>`<button type="button" data-house-part="${part}" data-house-colour="${colour}" style="--swatch:${colour}" aria-label="${part} ${colour}" aria-pressed="${style[part]===colour}"></button>`).join("")}</div></div>`).join("")}${Object.entries(HOUSE_OPTIONS).map(([part,choices])=>`<div class="house-colour-group"><h3>${uiCopy(({fence:"Fence finish",furniture:"Furniture",garden:"Garden",decor:"Decor"})[part] || part,({fence:"కంచె",furniture:"ఫర్నిచర్",garden:"తోట",decor:"అలంకరణ"})[part] || part)}</h3><div class="house-roof-styles"><button type="button" data-house-part="${part}" data-house-colour="default" aria-pressed="${!style[part]}">${uiCopy("Original", "మూలం")}</button>${choices.map(choice=>`<button type="button" data-house-part="${part}" data-house-colour="${choice}" aria-pressed="${style[part]===choice}">${uiCopy(({white:"White",terracotta:"Terracotta",wood:"Wood",bench:"Bench",pots:"Plant pots",lantern:"Lantern"})[choice] || choice,({white:"తెలుపు",terracotta:"మట్టి రంగు",wood:"చెక్క",bench:"బెంచ్",pots:"మొక్కల కుండలు",lantern:"లాంతరు"})[choice] || choice)}</button>`).join("")}</div></div>`).join("")}<p>${uiCopy("Changes apply immediately. Furniture and decorations are visual only.", "మార్పులు వెంటనే వర్తిస్తాయి. ఫర్నిచర్, అలంకరణలు దృశ్యాల కోసం మాత్రమే.")}</p><button type="button" class="gs-act" data-house-done>${uiCopy("Done", "పూర్తయింది")}</button></aside></div>`;
    const container=body.querySelector(".house-preview");
    import("./house-preview.js").then(({makeHousePreview})=>{
      if (version!==housePreviewVersion || open!=="house" || !container?.isConnected) return;
      disposeHousePreview=makeHousePreview(container,data.house,data.id,style);
    }).catch(error=>console.warn("[house preview]",error));
  }

  function renderFarm() {
    const L = life();
    if (!L?.canFarm) {
      body.innerHTML = `<div class="game-feature"><img src="${url("assets/icons/crop_paddy.png")}" alt=""><div><h2>${t("hud.farm")}</h2><p>${t("farm.ownAcreHint")}</p></div></div><button type="button" class="gs-act" data-find-acre>${t("farm.findAcre")}</button>`;
      return;
    }
    if (!L.farmMode) {
      body.innerHTML = `<div class="game-feature"><img src="${url("assets/icons/crop_paddy.png")}" alt=""><div><h2>${t("hud.farm")}</h2><p>${t("game.farmIntro")}</p></div></div><button type="button" class="gs-act" data-enter-farm>${ico("sow")} ${t("farm.enterMode")}</button>`;
      return;
    }
    body.innerHTML = `<div class="game-feature"><img src="${url("assets/icons/crop_paddy.png")}" alt=""><div><small>ACTIVITY / 01</small><h2>${t("hud.farm")}</h2><p>${t("game.farmIntro")}</p></div></div><div class="game-tool-grid">${TOOLS.filter(x => x.id !== "hammer").map(x => `<button type="button" data-equip="${x.id}">${ico(x.icon)}<span>${t(x.key)}</span><small>${t("game.farmSelect")}</small></button>`).join("")}</div>`;
  }

  let garageFilter = "all";
  function renderGarage() {
    const L = life();
    if (!L) return;
    const fuel = Math.max(0, Math.min(100, Math.round(L.vehicleFuel || 0)));
    const te = document.documentElement.lang === "te";
    const selected = VEHICLES.find(v => v.id === L.selectedVehicle) || VEHICLES[0];
    const style = L.getVehicleStyle();
    const status = L.vehicleStatus(selected.id);
    /** @param {{state:string,required:number,price:number}} info */
    const statusText = info => info.state === "owned" ? uiCopy("Owned", "సొంతం") : info.state === "locked" ? uiCopy(`Locked · own ${info.required} vehicles`, `${info.required} వాహనాలు అవసరం`) : `₹${info.price}`;
    const filtered = VEHICLES.filter(v => garageFilter === "all" || (garageFilter === "owned" ? L.vehicleStatus(v.id).state === "owned" : v.category === garageFilter));
    clearVehiclePreview(); const version = vehiclePreviewVersion;
    const options = body.querySelector(".garage-options");
    const scroll = options?.scrollTop || 0, scrollLeft = options?.scrollLeft || 0;
    body.innerHTML = `<div class="garage-layout"><aside class="garage-list"><div class="garage-categories"><h2>${te ? 'వాహనాలు' : 'Vehicles'}</h2><div class="garage-filters" role="group" aria-label="Vehicle categories">${[["all",uiCopy("All","అన్నీ")],["car",uiCopy("Cars","కార్లు")],["truck",uiCopy("Utility","ట్రక్కులు")],["tractor",uiCopy("Tractors","ట్రాక్టర్లు")],["owned",uiCopy("Owned","సొంతం")]].map(([id,label])=>`<button type="button" data-garage-filter="${id}" aria-pressed="${garageFilter===id}">${label}</button>`).join("")}</div></div><div class="garage-options" role="group" aria-label="Vehicles">${filtered.map(v=>`<button type="button" data-vehicle="${v.id}" aria-pressed="${v.id === selected.id}" ${L._drive ? 'disabled' : ''}><img src="${url(`art/vehicle-previews/${v.id}.png`)}" alt=""><span>${v.label}<small>${statusText(L.vehicleStatus(v.id))}</small></span></button>`).join("")}</div></aside><section class="garage-stage"><div class="garage-copy"><small>${t("hud.garage")}</small><h2>${selected.label}</h2><p>${statusText(status)}</p></div><img src="${url(`art/vehicle-previews/${selected.id}.png`)}" alt="${selected.label}"></section><aside class="garage-details"><h2>${selected.label}</h2><p>${status.state === "owned" ? (L.hasResident ? t("game.carAtHome") : uiCopy("Owned on this device. Choose a home to park it.", "ఈ పరికరంలో సొంతం. నిలపడానికి ఇల్లు ఎంచుకోండి.")) : uiCopy("Try any vehicle for free before buying.", "కొనే ముందు వాహనాన్ని ఉచితంగా పరీక్షించండి.")}</p><div class="garage-ownership"><strong>${statusText(status)}</strong>${status.state === "available" ? `<button type="button" class="gs-act" data-buy-vehicle>${uiCopy("Buy", "కొనండి")} · ₹${status.price}</button>` : ""}</div><h3>${uiCopy("Paint tint", "రంగు")}</h3><div class="vehicle-paints">${VEHICLE_PAINTS.map(colour => `<button type="button" data-vehicle-paint="${colour}" style="--swatch:${colour}" aria-label="Paint tint ${colour}" aria-pressed="${style.paint===colour}"></button>`).join("")}</div><div class="vehicle-upgrade"><strong>${uiCopy("Engine level", "ఇంజిన్ స్థాయి")} ${style.level}/3</strong><button type="button" class="gs-act" data-upgrade-vehicle ${style.level>=3 ? "disabled" : ""}>${style.level>=3 ? uiCopy("Maximum", "గరిష్టం") : `${uiCopy("Upgrade", "మెరుగుపరచండి")} · ₹${UPGRADE_COSTS[style.level]}`}</button></div>${L.hasResident ? `<div class="garage-fuel">${ico("fuel")} <span><b>${t("drive.refuel")}</b><i><em style="width:${fuel}%"></em></i></span><strong>${fuel}%</strong></div><button type="button" class="gs-act" data-refuel>${ico("fuel")} ${t("drive.refuel")}</button>` : ""}<button type="button" class="gs-act" data-test-drive ${L._drive ? 'disabled' : ''}>${ico("buggy")} ${te ? 'టెస్ట్ డ్రైవ్' : 'Test drive'}</button><button type="button" class="gs-act" data-find-home>${ico("home")} ${t("game.findHome")}</button></aside></div>`;
    const list = /** @type {HTMLElement} */ (body.querySelector(".garage-options"));
    list.scrollTop = scroll;
    list.scrollLeft = scrollLeft;
    const stage = body.querySelector(".garage-stage");
    import("./vehicle-preview.js").then(({makeVehiclePreview}) => makeVehiclePreview(stage,selected.id,style)).then(dispose => {
      if (version !== vehiclePreviewVersion || open !== "garage" || !stage?.isConnected) { dispose(); return; }
      disposeVehiclePreview = dispose;
      stage.querySelector("img")?.setAttribute("hidden", "");
    }).catch(error => console.warn("[vehicle preview]",error));
  }

  function renderInventory() {
    const L = life();
    const items = L?.inventory?.list?.() ?? [];
    body.innerHTML = items.length
      ? `<div class="gs-grid">${items
          .map(
            (/** @type {[string, number]} */ [kind, qty]) =>
              `<div class="gs-slot" title="${kind}">${itemIcon(
                kind,
              )}<b>${qty}</b><span>${kind}</span></div>`,
          )
          .join("")}</div>`
      : `<p class="gs-empty">${t("game.emptyInv")}</p>`;
  }

  function renderJournal() {
    const L = life();
    const defs = L?._questDefs ?? [];
    L?.status?.().then((/** @type {any} */ st) => {
      if (open !== "journal") return;
      const rows = Object.entries(st.quests ?? {}).map(
        /** @param {[string, any]} entry */ ([id, s]) => {
          const def = defs.find((/** @type {any} */ d) => d.id === id);
          const pct =
            s.state === "complete"
              ? 100
              : Math.min(
                  96,
                  ((s.step ?? 0) / Math.max(1, def?.steps?.length ?? 1)) * 100 +
                    (s.progress ?? 0) * 4,
                );
          return `<div class="gs-quest ${s.state}">
            <div class="gs-q-row"><span>${def?.title ?? id}</span><i>${t(
              `quest.${s.state}`,
            )}</i></div>
            <div class="gs-bar"><i style="width:${pct}%"></i></div>
          </div>`;
        },
      );
      body.innerHTML = rows.length
        ? rows.join("")
        : `<p class="gs-empty">${t("game.noQuests")}</p>`;
    });
  }

  function renderMarket() {
    const L = life();
    if (!L?.trading) {
      body.innerHTML = `<p class="gs-empty">${t("game.noQuests")}</p>`;
      return;
    }
    const day = Math.floor(Date.now() / 86400000);
    const offers = L.trading.offers(day);
    const rupees = L.economy?.rupees?.() ?? 0;
    body.innerHTML = `<div class="gs-money">${ico("rupee")}<b data-money>${rupees}</b></div>` +
      offers
        .map((/** @type {any} */ o, /** @type {number} */ i) => {
          const now = L.economy.price?.(o.kind, day);
          const prev = L.economy.price?.(o.kind, day - 1);
          const trend =
            now == null || prev == null || now === prev
              ? "flat"
              : now > prev
                ? "up"
                : "down";
          return `<div class="gs-offer">
            <span class="gs-o-ico">${itemIcon(o.kind)}</span>
            <span class="gs-o-txt">
              <b>${t(o.side === "buy" ? "game.oBuy" : "game.oSell", {
                qty: o.qty,
                kind: o.kind,
              })}</b>
              <small>${t("game.oAt", { price: o.price })} ${ico(
                trend === "up"
                  ? "trend-up"
                  : trend === "down"
                    ? "trend-down"
                    : "trend-flat",
                "ico-trend",
              )}</small>
            </span>
            <button type="button" class="gs-act" data-offer="${i}">${t(
              "game.go",
            )}</button>
          </div>`;
        })
        .join("");
  }

  function renderBuild() {
    const L = life();
    if (!L?.building) return;
    const structs = Object.entries(L.building.structures)
      .map(
        ([k, /** @type {any} */ d]) =>
          `<button type="button" class="gs-build" data-build="${k}">${ico(
            k === "threshing" ? "threshing" : k,
          )}<span>${t("game.st." + k)}</span><b>₹${d.cost}</b></button>`,
      )
      .join("");
    const herd = L.livestock
      ? `<div class="gs-offer"><span class="gs-o-ico">${ico("cow")}</span>
         <span class="gs-o-txt"><b>${t("game.herdCount", {
           n: L.livestock.animals.length,
         })}</b><small>${t("game.herdSub")}</small></span></div>`
      : `<div class="gs-offer"><span class="gs-o-ico">${ico("pen")}</span>
         <span class="gs-o-txt"><b>${t("game.buyPen")}</b><small>${t(
           "game.penSub",
         )}</small></span>
         <button type="button" class="gs-act" data-herd="1">₹30</button></div>`;
    body.innerHTML =
      `<div class="gs-sec">${t("game.buildFeet")}</div><div class="gs-grid gs-builds">${structs}</div>` +
      `<div class="gs-sec">${t("hud.build")}</div>${herd}`;
  }

  // Action handlers — ported from the old Life modal (same data-* hooks).
  screens.addEventListener("click", async (e) => {
    const btn = /** @type {HTMLButtonElement|null} */ (e.target.closest("button"));
    if (!btn) return;
    const L = life();
    if (!L) return;
    const at = L._motor?.() ?? { x: 0, y: 0 };
    try {
      if (btn.hasAttribute("data-house-part")) {
        L.setHomeStyle(btn.dataset.housePart,btn.dataset.houseColour==='default' ? null : btn.dataset.houseColour);
        renderHouse(); return;
      } else if (btn.hasAttribute("data-house-done")) {
        closeScreens(); window.dispatchEvent(new Event("atlas:return-lobby")); return;
      } else if (btn.hasAttribute("data-wardrobe-part")) {
        for (const button of body.querySelectorAll("[data-wardrobe-part]")) /** @type {HTMLButtonElement} */ (button).disabled = true;
        await L.setWardrobe(btn.dataset.wardrobePart, btn.dataset.wardrobeId === "default" ? null : btn.dataset.wardrobeId);
        if (open === "character") renderCharacter(); return;
      } else if (btn.hasAttribute("data-appearance-part")) {
        L.setAppearance(btn.dataset.appearancePart, btn.dataset.appearanceColour === "default" ? null : btn.dataset.appearanceColour);
        renderCharacter(); return;
      } else if (btn.hasAttribute("data-avatar-group")) {
        characterGroup = btn.dataset.avatarGroup || "all"; renderCharacter(); return;
      } else if (btn.hasAttribute("data-avatar-random")) {
        const choices = SKINS.filter(x => characterGroup === "all" || (characterGroup === "male" ? x.id === "real_male" || x.id === "classic-man" || x.id.startsWith("char_m_") : x.id === "classic-woman" || x.id.startsWith("char_f_")));
        btn.disabled = true;
        await L.setAvatar(choices[Math.floor(Math.random() * choices.length)].id);
        if (open === "character") renderCharacter(); return;
      } else if (btn.hasAttribute("data-character-confirm")) {
        closeScreens(); window.dispatchEvent(new Event("atlas:return-lobby")); return;
      } else if (btn.hasAttribute("data-avatar")) {
        btn.disabled = true;
        await L.setAvatar(btn.dataset.avatar);
        if (open === "character") renderCharacter();
        return;
      } else if (btn.hasAttribute("data-find-home")) {
        closeScreens();
        (/** @type {HTMLButtonElement|null} */ (host.querySelector("#my-home")))?.click();
        return;
      } else if (btn.hasAttribute("data-find-acre")) {
        closeScreens();
        (/** @type {HTMLButtonElement|null} */ (host.querySelector("#my-acre")))?.click();
        return;
      } else if (btn.hasAttribute("data-enter-farm")) {
        if (!L.setFarmMode(true)) return;
        setFarmContext(true, true);
        closeScreens();
        return;
      } else if (btn.dataset.equip) {
        if (!L.farmMode || !L.canFarm) return;
        setFarmContext(true, true);
        setTool(btn.dataset.equip);
        tutEvent("tool");
        closeScreens();
        return;
      } else if (btn.dataset.offer != null) {
        const day = Math.floor(Date.now() / 86400000);
        const offer = L.trading.offers(day)[Number(btn.dataset.offer)];
        const r = L.trading.execute(offer, day);
        toast(
          r.ok
            ? t("game.traded", { qty: offer.qty, kind: offer.kind, total: r.total })
            : t("game.tradeFail", { why: r.why }),
          "rupee",
        );
        if (r.ok) await L.persist();
      } else if (btn.dataset.build) {
        // Phase 4: walk-and-rotate ghost instead of an instant place.
        closeScreens();
        const ok = await L._placeBegin?.(btn.dataset.build);
        if (!ok)
          return toast(t("game.buildFail", { why: "unavailable" }), "info");
        toast(t("game.placingHint"), "build");
      } else if (btn.dataset.herd) {
        if (!L.economy.spend(30, "pen").ok) return toast(t("game.poor"), "info");
        const p = 0.14;
        await L.spawnLivestock({
          minX: at.x - p,
          maxX: at.x + p,
          minZ: at.y - p,
          maxZ: at.y + p,
        });
        toast(t("game.penReady"), "cow");
        await L.persist();
      } else if (btn.hasAttribute("data-garage-filter")) {
        garageFilter = btn.dataset.garageFilter || "all"; renderGarage(); return;
      } else if (btn.hasAttribute("data-buy-vehicle")) {
        btn.disabled = true;
        const result = await L.buyVehicle(L.selectedVehicle);
        toast(result.ok ? uiCopy("Vehicle purchased", "వాహనం కొనుగోలు అయింది") : uiCopy(result.why === "funds" ? "Not enough rupees" : "Purchase unavailable", "కొనుగోలు అందుబాటులో లేదు"), "buggy");
        if (open === "garage") renderGarage(); return;
      } else if (btn.hasAttribute("data-vehicle-paint")) {
        L.setVehiclePaint(btn.dataset.vehiclePaint); renderGarage(); return;
      } else if (btn.hasAttribute("data-upgrade-vehicle")) {
        btn.disabled = true;
        const result = await L.upgradeVehicle();
        toast(result.ok ? uiCopy("Engine upgraded", "ఇంజిన్ మెరుగుపడింది") : uiCopy(result.why === "funds" ? "Not enough rupees" : "Upgrade unavailable", "అప్‌గ్రేడ్ అందుబాటులో లేదు"), "buggy");
        renderGarage(); return;
      } else if (btn.dataset.vehicle) {
        for (const button of body.querySelectorAll("[data-vehicle]")) (/** @type {HTMLButtonElement} */ (button)).disabled = true;
        await L.selectVehicle(btn.dataset.vehicle);
        if (open === "garage") renderGarage();
        return;
      } else if (btn.hasAttribute("data-test-drive")) {
        btn.disabled = true;
        const started = await L.startVehicleTest();
        if (!started) { btn.disabled = false; return toast(t("game.vehicleFailed"), "info"); }
        closeScreens();
        api.tutEvent("drive");
        return;
      } else if (btn.hasAttribute("data-refuel")) {
        L.refuelVehicle();
        renderGarage();
        toast(t("drive.refueled"), "info");
      } else if (btn.dataset.drive != null) {
        if (L._drive) L.exitVehicle?.();
        else if (!L.enterVehicle?.()) return toast(t("game.tooFar"));
        else api.tutEvent("drive");
        toast(L._drive ? t("game.driving") : t("game.hopped"), "buggy");
      } else return;
      renderBody();
    } catch (err) {
      btn.disabled = false;
      toast(t("game.vehicleFailed"), "info");
      console.warn("[game-ui]", err);
    }
  });

  // A visible route back to the lobby from the walking HUD.
  const lobbyButton = document.createElement("button");
  lobbyButton.id = "world-lobby";
  lobbyButton.type = "button";
  lobbyButton.setAttribute("aria-label", "Open game lobby");
  lobbyButton.title = "Game lobby";
  lobbyButton.innerHTML = `<img src="${url("art/logo-128.png")}" alt="">`;
  $(".world-top")?.prepend(lobbyButton);
  lobbyButton.addEventListener("click", () => window.dispatchEvent(new Event("atlas:return-lobby")));

  // Backpack button in the pace panel opens the hub.
  const invBtn = document.createElement("button");
  invBtn.type = "button";
  invBtn.id = "inv-btn";
  invBtn.setAttribute("aria-label", t("hud.inventory"));
  invBtn.innerHTML = ico("backpack");
  $(".pace-panel")?.append(invBtn);
  invBtn.addEventListener("click", () =>
    open === "inventory" ? closeScreens() : openScreen("inventory"),
  );

  // ---- contextual action button rendering --------------------------------
  const farmBtn = /** @type {HTMLElement|null} */ ($("#farm-act"));
  /** @type {Record<string, string>} */
  const modeIcon = {
    drive: "buggy",
    market: "store",
    sow: "sow",
    plough: "hoe",
    fertilize: "sow",
    water: "water",
    harvest: "harvest",
    tend: "sow",
    cast: "rod",
    reel: "fish",
    fishing: "fish",
  };
  const renderFarmBtn = () => {
    if (!farmBtn) return;
    const mode = farmBtn.dataset.mode || "";
    const key = farmBtn.dataset.key || "";
    if (!key) return;
    const sub = farmBtn.dataset.sub ? ` <i>${farmBtn.dataset.sub}</i>` : "";
    // NB: `.pace-panel span` is display:none in atlas.css — label uses <b>.
    const html = `${ico(modeIcon[mode] ?? "sow")}<b>${t(key)}${sub}</b>`;
    if (farmBtn.dataset.rendered !== html) {
      farmBtn.innerHTML = html;
      farmBtn.dataset.rendered = html;
      farmBtn.classList.toggle("gs-fish", mode === "cast" || mode === "reel" || mode === "fishing");
    }
  };
  if (farmBtn) {
    new MutationObserver(renderFarmBtn).observe(farmBtn, {
      attributes: true,
      attributeFilter: ["data-mode", "data-key", "data-sub", "hidden", "disabled"],
    });
    renderFarmBtn();
  }

  // Sprint / jump buttons become icons (their data-msg text is replaced).
  for (const [id, iconId, key] of [
    ["#hop", "jump", "hud.jump"],
    ["#pace", "sprint", "hud.sprint"],
  ]) {
    const el = /** @type {HTMLElement|null} */ ($(id));
    if (!el) continue;
    el.removeAttribute("data-msg");
    el.innerHTML = ico(iconId);
    el.setAttribute("aria-label", t(key));
    el.title = t(key);
  }

  // ---- toasts ------------------------------------------------------------
  const notice = /** @type {HTMLElement|null} */ ($("#room-notice"));
  const iconFor = (text) => {
    const s = text.toLowerCase();
    if (s.includes("quest") || s.includes("sowing")) return "journal";
    if (s.includes("rupee") || s.includes("₹") || s.includes("traded")) return "rupee";
    if (s.includes("fish") || s.includes("caught")) return "fish";
    if (s.includes("built") || s.includes("steep")) return "build";
    if (s.includes("buggy") || s.includes("driv")) return "buggy";
    if (s.includes("animal") || s.includes("pen")) return "cow";
    if (s.includes("harvest")) return "harvest";
    if (s.includes("sow") || s.includes("sprout")) return "sow";
    if (s.includes("water")) return "water";
    return "info";
  };
  let lastToast = "";
  function toast(text, icon) {
    if (!text || text === lastToast) return;
    lastToast = text;
    const el = document.createElement("div");
    el.className = "toast";
    el.innerHTML = `${ico(icon ?? iconFor(text))}<span></span>`;
    el.lastElementChild.textContent = text;
    toastStack.append(el);
    requestAnimationFrame(() => el.classList.add("in"));
    setTimeout(() => {
      el.classList.remove("in");
      setTimeout(() => el.remove(), 300);
    }, 2600);
    while (toastStack.children.length > 3) toastStack.firstElementChild?.remove();
  }
  if (notice) {
    new MutationObserver(() => {
      const text = notice.textContent?.trim();
      if (text && text !== lastToast) toast(text);
    }).observe(notice, { childList: true, characterData: true, subtree: true });
  }

  // ---- quest banner ------------------------------------------------------
  const questStates = new Map();
  let bannerTimer = 0;
  function showBanner(text) {
    banner.hidden = false;
    banner.innerHTML = `${ico("check")}<span></span>`;
    banner.lastElementChild.textContent = text;
    banner.classList.remove("out");
    clearTimeout(bannerTimer);
    bannerTimer = window.setTimeout(() => {
      banner.classList.add("out");
      setTimeout(() => (banner.hidden = true), 400);
    }, 3200);
    vibrate([16, 40, 16]);
  }
  banner.addEventListener("click", () => {
    banner.hidden = true;
    openScreen("journal");
  });

  // ---- status tick -------------------------------------------------------
  let shownRupees = 0;
  let tickTimer = 0;
  let lastLang = document.documentElement.lang;
  function refreshLang() {
    tabsEl.innerHTML = TABS.map(
      (tab, i) =>
        `<button type="button" role="tab" data-tab="${tab.id}" aria-selected="${
          open === tab.id || (!open && i === 0)
        }">${ico(tab.icon)}<span>${t(tab.key)}</span></button>`,
    ).join("");
    hotbar.querySelectorAll(".hb-slot").forEach((el) => {
      const toolDef = TOOLS.find((x) => x.id === el.dataset.tool);
      if (toolDef) {
        el.setAttribute("aria-label", t(toolDef.key));
        el.title = t(toolDef.key);
      }
    });
    invBtn.setAttribute("aria-label", t("hud.inventory"));
    lobbyButton.setAttribute("aria-label", document.documentElement.lang === "te" ? "గేమ్ లాబీ తెరవండి" : "Open game lobby");
    const lobbyLabel = $("#gs-lobby span");
    if (lobbyLabel) lobbyLabel.textContent = document.documentElement.lang === "te" ? "లాబీ" : "Lobby";
    refreshFarmLanguage();
    for (const [selector, key] of [["[data-farm-select=hoe]", "game.plough"],["[data-farm-select=fertilizer]", "game.fertilize"],["[data-farm-select=seeds]", "game.tSeeds"],["[data-farm-select=water]", "game.tWater"],["[data-farm-select=sickle]", "game.tSickle"],["[data-farm-inventory]", "hud.inventory"],["[data-farm-exit]", "farm.exitMode"]]) {
      const label = farmPanel.querySelector(`${selector} span`); if (label) label.textContent = t(key);
    }
    const brakeButton = pedals.querySelector('[data-pedal=brake]');
    if (brakeButton) { const label = document.documentElement.lang === "te" ? "బ్రేక్" : "Brake"; brakeButton.setAttribute("aria-label", label); const span = brakeButton.querySelector("span"); if (span) span.textContent = label; }
    steering.setAttribute("aria-label", t("drive.steer"));
    pedals.setAttribute("aria-label", t("drive.controls"));
    for (const [name, key] of [["left", "drive.left"], ["right", "drive.right"], ["reverse", "drive.reverse"], ["forward", "drive.accelerate"]]) {
      const button = host.querySelector(`[data-pedal="${name}"]`);
      if (button) { const label = button.querySelector("span"); button.setAttribute("aria-label", t(key)); if (label) label.textContent = t(key); }
    }
    delete farmBtn?.dataset.rendered;
    renderFarmBtn();
    if (open) renderBody();
  }
  async function tick() {
    const L = life();
    if (!L) return;
    if (document.documentElement.lang !== lastLang) {
      lastLang = document.documentElement.lang;
      refreshLang();
    }
    try {
      if (!L.economy) await L.ready();
      const rupees = L.economy?.rupees?.() ?? 0;
      const money = /** @type {HTMLElement} */ ($("#hud-rupees b"));
      if (money && rupees !== shownRupees) {
        const from = shownRupees;
        const delta = rupees - from;
        const t0 = performance.now();
        const step = (/** @type {number} */ now) => {
          const k = Math.min(1, (now - t0) / 450);
          money.textContent = String(Math.round(from + delta * k));
          if (k < 1) requestAnimationFrame(step);
          else {
            shownRupees = rupees;
            if (delta > 0) {
              $("#hud-rupees")?.classList.add("pop");
              setTimeout(() => $("#hud-rupees")?.classList.remove("pop"), 350);
            }
          }
        };
        requestAnimationFrame(step);
      }
      const foodKinds=["paddy","rice","ragi","chilli","vegetable","carp","rohu","catla","eel","prawn","milk","egg"];
      const totals={food:foodKinds.reduce((n,kind)=>n+(L.inventory?.count(kind)||0),0),water:L.inventory?.count("water")||0,gold:L.inventory?.count("gold")||0};
      for (const [kind,value] of Object.entries(totals)) {
        const chip=$(`#hud-${kind}`); if (!chip) continue;
        chip.querySelector("b").textContent=String(value);
        const label=({food:uiCopy("Food in inventory", "సంచిలో ఆహారం"),water:uiCopy("Water in inventory", "సంచిలో నీరు"),gold:uiCopy("Gold in inventory", "సంచిలో బంగారం")})[kind];
        chip.title=label; chip.setAttribute("aria-label",`${label}: ${value}`);
      }
      const day = L._day?.() ?? Math.floor(Date.now() / 86400000);
      const dayEl = /** @type {HTMLElement} */ ($("#hud-day b"));
      if (dayEl) dayEl.textContent = String(day);

      // Normalise the world-written weather/clock chips to sprite icons.
      const weather = /** @type {HTMLElement|null} */ ($("#weather-now"));
      if (weather && weather.textContent && !weather.dataset.ico) {
        const raw = weather.textContent;
        const map = [
          ["Clear", "sun"],
          ["Cloud", "cloud"],
          ["rain", "rain"],
          ["Drizzle", "rain"],
          ["Wind", "wind"],
        ];
        const hit = map.find(([k]) => raw.includes(k));
        if (hit) {
          weather.dataset.ico = "1";
          weather.innerHTML = `${ico(hit[1])}<span></span>`;
          weather.lastElementChild.textContent = raw;
        } else weather.dataset.ico = "1";
      }
      const clock = /** @type {HTMLElement|null} */ ($("#clock-now"));
      if (clock && !clock.dataset.ico) {
        clock.dataset.ico = "1";
        clock.innerHTML = `${ico("clock")}<span></span>`;
        clock.lastElementChild.textContent = clock.textContent ?? "";
      }

      // Quest completion → banner (once per transition).
      const st = await L.status();
      for (const [id, q] of Object.entries(st.quests ?? {})) {
        const prev = questStates.get(id);
        questStates.set(id, q.state);
        if (prev && prev !== "complete" && q.state === "complete") {
          const def = (L._questDefs ?? []).find((/** @type {any} */ d) => d.id === id);
          showBanner(`${t("game.questDone")} — ${def?.title ?? id}`);
        }
      }
      // Do not replace active controls under a player's pointer every tick.
      if (open && open !== "farm" && open !== "garage" && open !== "character" && open !== "house") renderBody();
    } catch (e) {
      console.warn("[game-ui tick]", e);
    }
  }
  const startTick = () => {
    if (tickTimer) return;
    tick();
    tickTimer = window.setInterval(tick, 1500);
  };
  stopTickWhenHidden();
  function stopTickWhenHidden() {
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        clearInterval(tickTimer);
        tickTimer = 0;
      } else startTick();
    });
    startTick();
  }

  // ---- gesture blocking + haptics ----------------------------------------
  host.addEventListener("contextmenu", (e) => e.preventDefault());
  host.addEventListener("dblclick", (e) => e.preventDefault());
  for (const ev of ["gesturestart", "gesturechange", "gestureend"])
    host.addEventListener(ev, (e) => e.preventDefault());
  document.addEventListener(
    "click",
    (e) => {
      const btn = e.target.closest?.("#world button");
      if (btn) vibrate(8);
    },
    { capture: true },
  );

  let speedSig = "";
  /** Drive HUD: km/h chip; null hides it. */
  const setSpeed = (kmh) => {
    const el = /** @type {HTMLElement|null} */ ($("#hud-speed"));
    if (!el) return;
    const sig = kmh == null ? "" : String(Math.max(0, Math.round(kmh)));
    if (sig === speedSig) return;
    speedSig = sig;
    if (sig === "") {
      el.hidden = true;
      return;
    }
    el.hidden = false;
    el.querySelector("b").textContent = sig;
  };
  /** @param {number|null} amount */
  const setFuel = (amount) => {
    const el = /** @type {HTMLElement|null} */ ($("#hud-fuel"));
    if (!el) return;
    el.hidden = amount == null;
    const label = el.querySelector("b");
    if (label && amount != null) label.textContent = String(Math.max(0, Math.ceil(amount)));
  };
  // ---- Credits screen (rendered from static/assets/LICENSES.json) ------
  const creditsEl = /** @type {HTMLElement|null} */ ($("#credits-screen"));
  let creditsLoaded = false;
  const renderCredits = async () => {
    if (!creditsEl || creditsLoaded) return;
    const list = /** @type {HTMLElement} */ ($("#cs-list"));
    const note = /** @type {HTMLElement|null} */ ($("#cs-note"));
    try {
      const res = await fetch(new URL("assets/LICENSES.json", document.baseURI));
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      if (note) note.textContent = data.scope || "";
      const files = Array.isArray(data.files) ? data.files : [];
      const groups = new Map();
      for (const f of files) {
        const key = f.license || "see file";
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(f);
      }
      const esc = (v) =>
        String(v ?? "").replace(/[&<>"]/g, (c) =>
          ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
        );
      let html = "";
      for (const [license, items] of [...groups].sort((a, b) => b[1].length - a[1].length)) {
        html += '<div class="cs-group"><h3>' + esc(license) + " <i>" + items.length + "</i></h3><ul>";
        for (const f of items) {
          html +=
            "<li><b>" +
            esc(f.name || f.file) +
            "</b>" +
            (f.author ? "<span>" + esc(f.author) + "</span>" : "") +
            (f.source ? "<small>" + esc(f.source) + "</small>" : "") +
            "</li>";
        }
        html += "</ul></div>";
      }
      list.innerHTML = html || '<p class="gs-empty">' + t("credits.none") + "</p>";
      creditsLoaded = true;
    } catch (err) {
      list.innerHTML = '<p class="gs-empty">' + t("credits.none") + "</p>";
      console.warn("[credits]", err);
    }
  };
  const openCredits = () => {
    if (!creditsEl) return;
    creditsEl.hidden = false;
    host.classList.add("ui-modal");
    renderCredits();
    vibrate(8);
  };
  const closeCredits = () => {
    if (!creditsEl) return;
    creditsEl.hidden = true;
    host.classList.remove("ui-modal");
  };
  $("#cs-close")?.addEventListener("click", closeCredits);
  creditsEl?.addEventListener("click", (e) => {
    if (e.target === creditsEl) closeCredits();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && creditsEl && !creditsEl.hidden) closeCredits();
  });

  const api = {
    openScreen,
    openCredits,
    closeScreens,
    placeUI,
    tutEvent,
    setSpeed,
    setFuel,
    setTool: (/** @type {string} */ id) => setTool(id),
    setDriving,
    setFarmContext,
    setFishContext,
    clearDriveInput: clearPedals,
    get driveInput() { return driveInput(); },
    toast,
    dismissTitle,
    get tool() {
      return tool;
    },
    get screen() {
      return open;
    },
  };
  // Async view of everything the e2e asserts on.
  api.snapshot = async () => {
    const L = life();
    const day = Math.floor(Date.now() / 86400000);
    const st = L ? await L.status() : {};
    return {
      screen: open,
      tool,
      rupees: L?.economy?.rupees?.() ?? 0,
      offers: L?.trading?.offers?.(day)?.length ?? 0,
      builds: L?.building ? Object.keys(L.building.structures).length : 0,
      quests: Object.keys(st.quests ?? {}).length,
      questStates: st.quests ?? {},
      inventory: L?.inventory?.list?.().length ?? 0,
      titleVisible: !title.hidden,
      menuBtn: !!invBtn,
    };
  };
  globalThis.__gameUI = api;
  return api;
}

const CSS = `
#game-status{position:absolute;top:calc(var(--pad-t,12px) + 60px);left:calc(var(--pad-l,12px));z-index:4;display:flex;flex-direction:column;gap:6px;pointer-events:none;font-family:var(--body)}
#game-status .gs-chip{display:inline-flex;align-items:center;gap:6px;background:#fdf7e9ef;border:1px solid #ffffffc4;box-shadow:0 3px 12px #15372130;border-radius:999px;padding:5px 11px;color:#194328;font:700 13px var(--body);width:max-content}
#game-status .ico{width:16px;height:16px;color:#ad4817}
#game-status .gs-chip.pop{animation:gs-pop .35s ease}
@keyframes gs-pop{40%{transform:scale(1.14)}}
#hotbar{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--pad-b,12px) + 14px);z-index:4;display:flex;gap:6px;padding:6px;background:#183e2633;border-radius:999px;backdrop-filter:blur(4px)}
#hotbar .hb-slot{width:46px;height:46px;border-radius:50%;border:1.5px solid #ffffff88;background:#fdf7e9e6;color:#194328;display:grid;place-items:center;box-shadow:0 2px 8px #15372130;transition:transform .12s ease,background .12s ease}
#hotbar .hb-slot .ico{width:22px;height:22px}
#hotbar .hb-slot[aria-pressed=true]{background:#1b4f29;color:#fcf2da;transform:translateY(-4px);border-color:#fcf2da}
#hotbar .hb-slot:active{transform:scale(.94)}
@media (max-height:490px){#hotbar{bottom:calc(var(--pad-b,8px) + 6px)}#hotbar .hb-slot{width:40px;height:40px}}
#toast-stack{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--pad-b,12px) + 78px);z-index:7;display:flex;flex-direction:column;gap:6px;align-items:center;pointer-events:none;width:max-content;max-width:86vw}
.toast{display:flex;gap:8px;align-items:center;background:#173b22f2;color:#f6f1e3;border:1px solid #ffffff2e;border-radius:12px;padding:8px 14px;font:600 13px var(--body);box-shadow:0 6px 18px #0e251640;opacity:0;transform:translateY(8px);transition:opacity .25s ease,transform .25s ease;max-width:100%}
.toast.in{opacity:1;transform:none}
.toast .ico{width:18px;height:18px;flex:none;color:#f0c36a}
.toast span{overflow-wrap:anywhere}
#quest-banner{position:absolute;top:calc(var(--pad-t,12px) + 64px);left:50%;transform:translateX(-50%);z-index:8;display:flex;gap:10px;align-items:center;background:linear-gradient(135deg,#ad4817,#c76a2b);color:#fff8ec;border-radius:14px;padding:10px 18px;font:700 14px var(--body);box-shadow:0 8px 24px #15372150;cursor:pointer;animation:gs-slide .35s ease;max-width:88vw}
#quest-banner.out{animation:gs-slide-out .4s ease forwards}
#quest-banner .ico{width:20px;height:20px}
@keyframes gs-slide{from{opacity:0;transform:translate(-50%,-14px)}}
@keyframes gs-slide-out{to{opacity:0;transform:translate(-50%,-14px)}}
#title-screen{position:absolute;inset:0;z-index:9;display:grid;place-items:center;background:linear-gradient(180deg,#0e251622 0%,#0e251611 40%,#0e2516bb 100%);transition:opacity .32s ease}
#title-screen.ts-out{opacity:0;pointer-events:none}
.ts-card{text-align:center;color:#f9f4e6;padding:24px;width:min(340px,88%)}
.ts-mark{display:flex;gap:10px;align-items:center;justify-content:center;font:600 30px/1 var(--head);text-shadow:0 3px 14px #0e251699}
.ts-logo{width:34px;height:34px;color:#f0c36a}
.ts-sub{font:600 13px var(--body);opacity:.86;margin:10px 0 18px;letter-spacing:.04em}
.ts-load{height:6px;border-radius:6px;background:#ffffff30;overflow:hidden}
.ts-load i{display:block;height:100%;width:8%;background:linear-gradient(90deg,#f0c36a,#ad4817);transition:width .4s ease;border-radius:6px}
.ts-tip{font:600 11px var(--body);opacity:.75;min-height:16px;margin:8px 0 18px}
.ts-play{display:inline-flex;gap:10px;align-items:center;justify-content:center;min-height:52px;padding:0 34px;border-radius:999px;border:0;background:#ad4817;color:#fff8ec;font:700 17px var(--body);box-shadow:0 8px 22px #0e251666;cursor:pointer;transition:transform .12s ease}
.ts-play .ico{width:20px;height:20px}
.ts-play:active{transform:scale(.96)}
.ts-play:disabled{opacity:.55;cursor:wait}
.ts-row{display:flex;gap:10px;justify-content:center;align-items:center;margin-top:18px}
.ts-icon{width:46px;height:46px;border-radius:50%;border:1px solid #ffffff44;background:#ffffff1f;color:#f9f4e6;display:grid;place-items:center;cursor:pointer}
.ts-icon .ico{width:20px;height:20px}
.ts-lang{min-height:46px;border-radius:999px;border:1px solid #ffffff44;background:#ffffff1f;color:#f9f4e6;font:700 12px var(--body);padding:0 14px;cursor:pointer}
#game-screens{position:absolute;inset:0;z-index:15;background:#0e251666;display:grid;place-items:end center;padding:0}
#game-screens .gs-panel{width:min(520px,100%);max-height:82dvh;display:flex;flex-direction:column;background:#fdf7e9;border-radius:18px 18px 0 0;box-shadow:0 -8px 32px #0e251655;animation:gs-up .22s ease;overscroll-behavior:contain}
@keyframes gs-up{from{transform:translateY(40px);opacity:0}}
.gs-head{display:flex;justify-content:space-between;align-items:center;padding:14px 16px 6px}
.gs-head b{font:600 18px var(--head);color:#194328}
.gs-x{width:40px;height:40px;border-radius:50%;border:0;background:#19432812;color:#194328;display:grid;place-items:center;cursor:pointer}
.gs-x .ico{width:18px;height:18px}
.gs-tabs{display:flex;gap:4px;padding:6px 12px 10px;border-bottom:1px solid #d9e2d4}
.gs-tabs button{flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;padding:7px 2px;border:0;background:transparent;border-radius:12px;color:#3c5a45;font:700 10px var(--body);cursor:pointer;min-height:48px}
.gs-tabs button .ico{width:20px;height:20px}
.gs-tabs button[aria-selected=true]{background:#1b4f29;color:#fdf6e3}
.gs-body{padding:12px 14px calc(18px + env(safe-area-inset-bottom));overflow:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}
.gs-empty{opacity:.6;font:600 13px var(--body);text-align:center;padding:26px 0}
.gs-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(76px,1fr));gap:8px}
.gs-baked{position:relative;display:block}
.gs-baked img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none}
.gs-slot{position:relative;display:flex;flex-direction:column;align-items:center;gap:2px;background:#f3efe0;border:1px solid #e3ddc8;border-radius:12px;padding:10px 4px 7px;color:#194328;font:600 11px var(--body);min-height:76px}
.gs-slot .ico{width:26px;height:26px;color:#ad4817}
.gs-slot b{position:absolute;top:4px;right:7px;font:700 11px var(--body);color:#1b4f29}
.gs-slot span{opacity:.75;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%}
.gs-money{display:flex;gap:8px;align-items:center;font:700 16px var(--body);color:#194328;margin-bottom:10px}
.gs-money .ico{width:20px;height:20px;color:#ad4817}
.gs-offer{display:flex;gap:10px;align-items:center;background:#f6f2e3;border:1px solid #e6e0cc;border-radius:14px;padding:10px 12px;margin-bottom:8px}
.gs-o-ico{width:38px;height:38px;border-radius:10px;background:#fffdf4;display:grid;place-items:center;flex:none;border:1px solid #eae4d0}
.gs-o-ico .ico{width:22px;height:22px;color:#ad4817}
.gs-o-txt{flex:1;display:flex;flex-direction:column;gap:2px;min-width:0}
.gs-o-txt b{font:700 13.5px var(--body);color:#194328}
.gs-o-txt small{display:flex;gap:6px;align-items:center;font:600 12px var(--body);color:#647268}
.ico-trend{width:14px;height:14px}
.gs-act{min-height:40px;padding:0 16px;border-radius:999px;border:0;background:#ad4817;color:#fff8ec;font:700 13px var(--body);cursor:pointer;transition:transform .12s ease}
.gs-act:active{transform:scale(.95)}
.gs-sec{font:700 10px var(--mono);letter-spacing:.08em;text-transform:uppercase;color:#647268;margin:12px 0 8px}
.gs-builds{grid-template-columns:repeat(auto-fill,minmax(96px,1fr))}
.gs-build{display:flex;flex-direction:column;align-items:center;gap:4px;padding:12px 6px;border-radius:14px;border:1px solid #e3ddc8;background:#f6f2e3;color:#194328;font:700 11px var(--body);cursor:pointer;min-height:86px;transition:transform .12s ease}
.gs-build .ico{width:26px;height:26px;color:#1b4f29}
.gs-build b{color:#ad4817}
.gs-build:active{transform:scale(.95)}
.gs-quest{background:#f6f2e3;border:1px solid #e6e0cc;border-radius:12px;padding:10px 12px;margin-bottom:8px}
.gs-q-row{display:flex;justify-content:space-between;font:700 13px var(--body);color:#194328;margin-bottom:6px}
.gs-q-row i{font-style:normal;font:700 11px var(--body);text-transform:uppercase;letter-spacing:.05em;color:#647268}
.gs-quest.complete .gs-q-row i{color:#1b7a3e}
.gs-bar{height:6px;background:#e7e1cd;border-radius:6px;overflow:hidden}
.gs-bar i{display:block;height:100%;background:linear-gradient(90deg,#4c8b3f,#8fbf5a);border-radius:6px;transition:width .4s ease}
#inv-btn{min-width:48px;min-height:48px;border-radius:24px;border:1px solid #ffffffc4;background:#fdf7e9e6;color:#194328;display:grid;place-items:center;box-shadow:0 3px 12px #15372130;cursor:pointer}
#inv-btn .ico{width:22px;height:22px}
/* Bottom layout: joystick left, tools centre, actions stacked right so
   the hotbar never covers the contextual button. */
#world .pace-panel{flex-direction:column;align-items:flex-end;gap:8px;bottom:calc(var(--pad-b,12px) + 84px);right:calc(var(--pad-r,12px) + 8px)}
#world .pace-panel #farm-act{order:-1;min-width:72px;min-height:54px;border-radius:999px;background:#1b4f29;color:#fdf6e3;border:1px solid #ffffffd0;font:700 13px var(--body);display:inline-flex;gap:6px;align-items:center;justify-content:center;padding:4px 14px}
#world .pace-panel #farm-act .ico{width:20px;height:20px}
#world .pace-panel #farm-act.gs-fish{background:#2d5f7c}
#world .pace-panel #farm-act i{font-style:normal;opacity:.85;font-size:11px}
@media (max-height:490px){
  #world .pace-panel{flex-direction:row;align-items:center;bottom:calc(var(--pad-b,8px) + 6px);right:calc(var(--pad-r,8px) + 6px)}
  #hotbar{left:172px;transform:none}
}
#world button{transition:transform .12s ease}
#world button:active:not(:disabled){transform:scale(.96)}
#use-door{gap:8px;border-radius:999px;padding:8px 14px;background:#ad4817!important;color:#fff8ec!important;border:0!important}
#use-door .ico,#use-door svg{width:20px;height:20px}
#world{overscroll-behavior:none;-webkit-touch-callout:none;user-select:none}
#game-screens,#title-screen{user-select:none;touch-action:pan-y}
#game-screens button,#title-screen button{touch-action:manipulation}
#place-bar{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--pad-b,12px) + 78px);z-index:9;display:flex;gap:8px;align-items:center;background:#173b22f7;border:1px solid #ffffff33;border-radius:999px;padding:8px 12px;box-shadow:0 8px 22px #0e251655;max-width:92vw}
#place-bar b{color:#f6f1e3;font:700 13px var(--body);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:40vw}
#place-bar button{width:40px;height:40px;border-radius:50%;border:1.5px solid #ffffff66;background:#fdf7e9;color:#194328;display:grid;place-items:center;transition:transform .12s ease}
#place-bar button:active:not(:disabled){transform:scale(.92)}
#place-bar button:disabled{opacity:.4}
#place-bar .ico{width:20px;height:20px}
#place-bar .pb-cw{transform:scaleX(-1)}
#place-bar .pb-cw:active:not(:disabled){transform:scaleX(-1) scale(.92)}
#place-bar .pb-ok{background:#2f7d46;color:#fdf7e9;border-color:#9fe0b4}
#place-bar .pb-no{background:#8a3b2f;color:#fdf7e9;border-color:#eab7ad}
#place-bar.pb-bad b{color:#ffb4a8}
/* ===== Android game-style chrome =====================================
   Phase 4: the HUD, buttons, screens and settings read as a mobile game
   (chunky rounded panels, gold accents, press feedback) rather than a
   website. Higher-specificity #world / #game-* selectors override the
   site chrome in atlas.css without touching layout logic. */

/* HUD status chips ---------------------------------------------------- */
#game-status .gs-chip{background:linear-gradient(180deg,#1d4a2cf2,#143322f2);border:1.5px solid #f0c36a77;color:#fdf6e3;box-shadow:0 4px 14px #0e251670,inset 0 1px 0 #ffffff1f;font:800 15px var(--body);padding:7px 13px;letter-spacing:.02em}
#game-status .gs-chip .ico{width:18px;height:18px;color:#f0c36a}
#hud-day{display:none!important}
#world:not(.farming-mode) #hotbar{display:none!important}
#world .pace-panel #farm-toggle{display:inline-flex;align-items:center;gap:7px}
#world .pace-panel #farm-toggle[hidden]{display:none!important}
#world .pace-panel #farm-toggle .ico{width:20px;height:20px}
#hud-speed{background:linear-gradient(180deg,#7a3218f2,#5d2510f2);border-color:#ffb27a99}
#hud-speed .ico{color:#ffb27a}
#hud-speed i,#hud-fuel i{font:800 11px var(--body);font-style:normal;opacity:.85}

/* Hotbar -------------------------------------------------------------- */
#hotbar{background:linear-gradient(180deg,#143322f0,#0e2516f0);border:1.5px solid #ffffff2e;box-shadow:0 8px 24px #0e251680,inset 0 1px 0 #ffffff17;padding:8px;gap:8px;backdrop-filter:blur(6px)}
#hotbar .hb-slot{width:52px;height:52px;border-width:2px;border-color:#ffffff38;background:#fdf7e9f2;box-shadow:0 3px 10px #00000040}
#hotbar .hb-slot .ico{width:26px;height:26px}
#hotbar .hb-slot[aria-pressed=true]{background:linear-gradient(180deg,#2f7d46,#1b4f29);color:#fdf6e3;transform:translateY(-6px) scale(1.06);border-color:#f0c36a;box-shadow:0 8px 18px #0e2516a0,0 0 0 3px #f0c36a4d}
@media (max-height:490px){#hotbar .hb-slot{width:44px;height:44px}}

/* Contextual action + pace buttons ------------------------------------ */
#world .pace-panel #farm-act{min-height:56px;min-width:86px;font:800 15px var(--body);background:linear-gradient(180deg,#c76a2b,#9c3f13);border:2px solid #ffd9a0;color:#fff8ec;box-shadow:0 8px 20px #0e251680,inset 0 1px 0 #ffffff40;letter-spacing:.01em}
#world .pace-panel #farm-act:active:not(:disabled){transform:scale(.94)}
#world .pace-panel #farm-act:disabled{filter:grayscale(.5);opacity:.6}
#world .pace-panel #farm-act.gs-fish{background:linear-gradient(180deg,#3d7ea6,#274d66);border-color:#a8dcf5}
#world .pace-panel button{border-radius:999px;border:1.5px solid #ffffff6e;background:#143322e8;color:#fdf6e3;font:800 13px var(--body);box-shadow:0 4px 12px #0e251670}
#world .pace-panel button[aria-pressed=true]{background:linear-gradient(180deg,#2f7d46,#1b4f29);border-color:#f0c36a;color:#fdf6e3}
#world .pace-panel #farm-act i{font-style:normal}

/* Joystick ------------------------------------------------------------
   atlas.css pins #world.walk-view .joystick at (1,2,0) — our rules must
   match that specificity or the 64px base wins and the hotbar ends up
   sitting on top of the stick (the Phase-5 playability bug). */
#world .joystick,#world.walk-view .joystick{width:132px;height:132px;border-radius:50%;background:radial-gradient(circle at 50% 38%,#ffffff20,#0e251652);border:2px solid #ffffff45;box-shadow:inset 0 2px 10px #00000050,0 6px 18px #0e251644;backdrop-filter:blur(3px);z-index:6;touch-action:none}
#world.left-handed .joystick{left:auto;right:calc(var(--pad-r,12px) + 16px)}
#world .joystick b,#world.walk-view .joystick b{width:56px;height:56px;background:radial-gradient(circle at 35% 30%,#fdf6e3,#cfc3a2);border:2px solid #ffffffcc;box-shadow:0 4px 12px #00000066}
@media (max-height:490px){#world .joystick,#world.walk-view .joystick{width:104px;height:104px}#world .joystick b,#world.walk-view .joystick b{width:46px;height:46px}}

/* Portrait thumb lanes — nothing interactive may cover the stick.
   lane 1 (bottom):  joystick (left, pad+16 → pad+148) + action stack (right)
   lane 2:            3×2 hotbar        pad+160 … pad+288
   lane 3:            toasts / walk-tip / place-bar   pad+294 …
   lane 4:            coach-mark         pad+370 …
   Landscape (max-height:490) keeps the compact row: the stick sits
   bottom-left at 104px and the hotbar starts at left:172px — clear. */
@media (min-height:491px){
  #world.left-handed .pace-panel{left:calc(var(--pad-l,12px) + 8px);right:auto;flex-direction:column;align-items:flex-start}
  #hotbar{bottom:calc(var(--pad-b,12px) + 160px);display:grid;grid-template-columns:repeat(3,auto);gap:6px 8px;justify-content:center;width:max-content;max-width:calc(100vw - 24px);border-radius:22px}
  #world #use-door{bottom:calc(var(--pad-b,12px) + 294px)}
  #toast-stack{bottom:calc(var(--pad-b,12px) + 294px)}
  #place-bar{bottom:calc(var(--pad-b,12px) + 294px)}
  #world #tut-card{bottom:calc(var(--pad-b,12px) + 370px)}
  #world .walk-tip{bottom:calc(var(--pad-b,12px) + 294px)}
}
@media (max-height:490px){
  #world #use-door{bottom:calc(var(--pad-b,8px) + 132px)}
  #world .walk-tip{bottom:calc(var(--pad-b,8px) + 128px)}
  #world.left-handed .pace-panel{left:calc(var(--pad-l,8px) + 6px);right:auto;flex-direction:row-reverse}
  #world.left-handed #hotbar{left:auto;right:172px}
  #hotbar{display:flex;grid-template-columns:none;width:auto;gap:6px}
}
/* Narrow phones (360 px): keep the six-slot bar fully on-screen. */
@media (max-width:380px){
  #hotbar{gap:4px;padding:5px}
  #hotbar .hb-slot{width:42px;height:42px}
}

/* Activity cards use the actual shipped model previews, not marketing art. */
.game-feature{display:flex;gap:18px;align-items:center;padding:20px;margin:0 0 18px;border:1px solid #eac57466;background:linear-gradient(125deg,#294e37,#10281e);border-radius:12px;color:#f9f2df}
.game-feature img{width:110px;height:110px;object-fit:contain;flex:none}.game-feature small{color:#ebc678;letter-spacing:.15em;font-size:10px;font-weight:800}.game-feature h2{font:900 24px var(--body);margin:5px 0;color:#fff8e9}.game-feature p{font:400 13px/1.45 var(--body);color:#d0dfd2;margin:0 0 12px}.game-tool-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.game-tool-grid button{display:flex;align-items:center;gap:10px;min-height:66px;padding:10px;border:1px solid #ffffff35;border-radius:9px;background:#1f4430;color:#fff;text-align:left}.game-tool-grid button .ico{width:26px;height:26px;color:#e9c574}.game-tool-grid button span{font-weight:800;flex:1}.game-tool-grid button small{color:#d8c384;font-size:10px}.gs-tabs{overflow-x:auto;scrollbar-width:none}.gs-tabs [role=tab]{min-width:60px;flex-shrink:0}@media(max-width:380px){.game-feature img{width:80px;height:80px}.game-feature{padding:14px;gap:10px}}

/* Screens: full game page with a bottom tab bar ----------------------- */
#game-screens .gs-panel{width:min(560px,100%);max-height:94dvh;height:94dvh;border-radius:22px 22px 0 0;border:1.5px solid #ffffff30;border-bottom:0;background:#f7f2e2;overflow:hidden}
.gs-head{order:0;background:linear-gradient(135deg,#1d4a2c,#143322);border-bottom:2px solid #f0c36a66;padding:15px 18px;border-radius:20px 20px 0 0}
.gs-head b{color:#fdf6e3;font:800 20px var(--head);letter-spacing:.02em}
.gs-x{background:#ffffff24;color:#fdf6e3;width:44px;height:44px;border:1.5px solid #ffffff3d}
.gs-body{order:2;flex:1;padding:14px 14px 20px}
.gs-tabs{order:3;gap:6px;padding:8px 10px calc(10px + env(safe-area-inset-bottom));border-top:1.5px solid #d9e2d4;border-bottom:0;background:linear-gradient(180deg,#fdf9ee,#f1ecdb);box-shadow:0 -6px 18px #0e25161a}
.gs-tabs button{font:800 11px var(--body);min-height:58px;border-radius:14px;color:#3c5a45;gap:4px;border:1.5px solid transparent}
.gs-tabs button .ico{width:24px;height:24px}
.gs-tabs button[aria-selected=true]{background:linear-gradient(180deg,#2f7d46,#1b4f29);color:#fdf6e3;border-color:#f0c36a;box-shadow:0 4px 12px #1b4f2955}

/* Cards / offers / actions -------------------------------------------- */
.gs-slot{border:1.5px solid #d8d0b8;border-radius:16px;background:linear-gradient(180deg,#fffdf4,#f2eddd);box-shadow:0 2px 6px #15372117;min-height:84px;font:700 12px var(--body)}
.gs-offer{border:1.5px solid #e6ddc2;border-radius:16px;background:linear-gradient(180deg,#fffdf4,#f5f0e0);box-shadow:0 2px 8px #15372117}
.gs-act{min-height:48px;font:800 14px var(--body);background:linear-gradient(180deg,#c76a2b,#a34413);border:1.5px solid #ffd9a0;box-shadow:0 6px 16px #ad481759}
.gs-act:active{transform:scale(.95)}
.gs-money{font:800 17px var(--body)}
.gs-tabs button,.gs-act,.gs-x,.gs-slot{touch-action:manipulation}

/* Game hub: dark, high-contrast surfaces consistent with the lobby. */
#game-screens .gs-panel{background:#10251d;border-color:#c7a65770;border-radius:8px 8px 0 0}
#game-screens .gs-head{background:#122d22;border-radius:6px 6px 0 0}
#game-screens .gs-head b{font:900 20px var(--body);text-transform:uppercase;letter-spacing:.1em}
#game-screens .gs-body{background:linear-gradient(160deg,#17362a,#0b1e18);color:#f3f1df}
#game-screens .gs-tabs{background:#0c2019;border-color:#ffffff30;box-shadow:0 -6px 22px #0006}
#game-screens .gs-tabs button{color:#d7e1d6;border-radius:6px}
#game-screens .gs-tabs button[aria-selected=true]{background:#ad8540;color:#101d17;border-color:#f6d58d}
#game-screens .gs-slot,#game-screens .gs-offer{background:#1d3b2d;border-color:#ffffff30;color:#f5f4e6;border-radius:8px;box-shadow:none}
#game-screens .gs-sec,#game-screens .gs-empty,#game-screens .gs-o-txt small{color:#d6dfce}
#game-screens .gs-o-txt b,#game-screens .gs-money,#game-screens .gs-slot b{color:#f5f4e6}
#game-screens .gs-act{background:linear-gradient(120deg,#f4d48b,#dbab50);border-color:#ffe4a5;color:#1a2c20;border-radius:5px;box-shadow:none}

/* Toasts --------------------------------------------------------------- */
.toast{border-radius:14px;border:1.5px solid #ffffff2b;font:700 13.5px var(--body);box-shadow:0 8px 22px #0e251680;background:linear-gradient(180deg,#1d4a2cf5,#143322f5);color:#f6f1e3}
.toast .ico{color:#f0c36a}

/* Quest banner ---------------------------------------------------------- */
#quest-banner{background:linear-gradient(135deg,#e0862f,#ad4817);border:1.5px solid #ffd9a0;box-shadow:0 10px 26px #0e251680;font:800 14.5px var(--body)}

/* World chrome: top bar, HUD panel, chart switch ------------------------ */
#world .world-top .world-back,#world .world-top .world-id,#world #world-menu,#world .chart-switch button{background:#143322e8;color:#f3efe0;border:1.5px solid #ffffff2e;box-shadow:0 4px 12px #0e251655;border-radius:14px}
#world .chart-switch button[aria-pressed=true]{background:linear-gradient(180deg,#2f7d46,#1b4f29);color:#fdf6e3;border-color:#f0c36a}
#world .world-hud{background:#143322e8;color:#f3efe0;border:1.5px solid #ffffff2e;box-shadow:0 4px 12px #0e251655;border-radius:14px}
#world .world-hud .eyebrow{color:#f0c36a}
#world .world-hud .conditions b{color:#f0c36a}
#world .world-hud #copy-gps{background:#ffffff1f;color:#f3efe0;border-radius:8px;border:1px solid #ffffff2e}

/* Title screen ---------------------------------------------------------- */
#title-screen .ts-card{background:linear-gradient(165deg,#164027f5,#0e2516f7);border:2px solid #f0c36a85;color:#f3efe0;box-shadow:0 26px 64px #00000099}
#title-screen .ts-mark span{color:#fdf6e3}
#title-screen .ts-sub{color:#d4e0c6}
#title-screen .ts-load{background:#ffffff1f;border:1px solid #ffffff2e}
#title-screen #ts-bar{background:linear-gradient(90deg,#f0c36a,#e0862f)}
#title-screen .ts-tip{color:#c9d6ba}
#title-screen .ts-icon,#title-screen .ts-lang{background:#ffffff1c;color:#f6f1e3;border:1.5px solid #ffffff38}

/* Settings sheet → full-screen game menu ------------------------------- */
#world .world-sheet{position:absolute;inset:0;z-index:14;width:auto;max-width:none;border-radius:0;border:0;background:linear-gradient(180deg,#102b1bf7,#0e2516fb);color:#f3efe0;box-shadow:none;backdrop-filter:blur(8px);display:flex;flex-direction:column;overflow-y:auto;overscroll-behavior:contain;padding-bottom:env(safe-area-inset-bottom)}
#world .world-sheet .sheet-head{position:sticky;top:0;z-index:2;background:linear-gradient(135deg,#1d4a2c,#143322);border-bottom:2px solid #f0c36a66;padding:16px 18px;display:flex;align-items:center;justify-content:space-between;margin:0;border-radius:0}
#world .world-sheet .sheet-head strong{color:#fdf6e3;font:800 20px var(--head);letter-spacing:.02em}
#world .world-sheet .icon-btn{background:#ffffff20;color:#fdf6e3;border:1.5px solid #ffffff3d}
#world .world-sheet .walk-settings{padding:18px 18px 6px}
#world .world-sheet .eyebrow{color:#f0c36a;font:800 12px var(--body);letter-spacing:.1em;text-transform:uppercase}
#world .world-sheet label{color:#e8eede;font:700 14px var(--body)}
#world .world-sheet select{background:#143322;color:#fdf6e3;border:1.5px solid #ffffff38;border-radius:12px;padding:10px 12px;font:700 14px var(--body);min-height:44px}
#world .world-sheet .field-pair{display:grid;grid-template-columns:1fr 1fr;gap:10px}
#world .world-sheet .field-pair label{display:flex;flex-direction:column;gap:6px}
#world .world-sheet .detail-note,#world .world-sheet .generated-note{color:#b9c6ab;font:600 13px var(--body);padding:6px 18px}
#world .world-sheet .sheet-foot{display:flex;gap:10px;padding:14px 18px;flex-wrap:wrap}
#world .world-sheet .sheet-foot .lang,#world .world-sheet .sheet-foot .sub-link{background:linear-gradient(180deg,#2f7d46,#1b4f29);color:#fdf6e3;border:1.5px solid #f0c36a;border-radius:999px;padding:12px 20px;font:800 14px var(--body);min-height:48px}
#world .world-sheet .creditline{color:#93a68b;font:600 12px var(--body);padding:8px 18px calc(20px + env(safe-area-inset-bottom))}
#world .world-sheet .creditline a{color:#f0c36a}

/* Character carousel ---------------------------------------------------- */
.char-edit{border-top:1px solid #ffffff1c;margin-top:8px}
.char-carousel{display:flex;align-items:center;justify-content:center;gap:12px;margin-top:10px}
.cc-stage{width:172px;height:212px;border-radius:20px;background:radial-gradient(circle at 50% 28%,#2f6a47,#123021 78%);border:2px solid #f0c36a70;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:6px;padding:10px;box-shadow:inset 0 0 34px #00000060,0 8px 20px #0e251670;position:relative;overflow:hidden}
.cc-stage img{width:150px;height:172px;object-fit:contain;filter:drop-shadow(0 10px 14px #00000070)}
.cc-stage .cc-fig{position:absolute;top:34px;color:#f0c36a}
.cc-stage .cc-fig .ico{width:74px;height:74px}
.cc-stage b{color:#fdf6e3;font:800 14.5px var(--body);text-align:center;line-height:1.2;min-height:2.4em}
.cc-arrow{width:54px;height:54px;border-radius:50%;background:linear-gradient(180deg,#2f7d46,#1b4f29);border:2px solid #f0c36a;color:#fdf6e3;display:grid;place-items:center;box-shadow:0 6px 14px #0e251680;flex:none;transition:transform .12s ease}
.cc-arrow:active{transform:scale(.9)}
.cc-arrow .ico{width:24px;height:24px}
.cc-arrow[data-cc="-1"] .ico{transform:rotate(180deg)}
.cc-dots{color:#f0c36a;font:800 12.5px var(--body);text-align:center;margin-top:8px;letter-spacing:.12em}

/* Guided tutorial ------------------------------------------------------- */
#tut-card{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--pad-b,12px) + 158px);z-index:13;width:min(348px,90vw);background:linear-gradient(160deg,#1d4a2cf7,#122f1ef7);border:2px solid #f0c36a;border-radius:18px;padding:14px 16px;color:#f3efe0;box-shadow:0 14px 34px #0e2516b3;animation:gs-slide .4s ease;pointer-events:auto}
#tut-card b{display:block;font:800 12px var(--body);color:#f0c36a;letter-spacing:.1em;text-transform:uppercase;margin-bottom:5px}
#tut-card p{font:700 15.5px var(--body);line-height:1.42;margin:0 0 12px}
#tut-card .tut-skip{background:#ffffff1c;color:#f6f1e3;border:1.5px solid #ffffff3d;border-radius:999px;padding:9px 20px;font:800 13px var(--body);min-height:40px;float:right}
#tut-card .tut-skip:active{transform:scale(.95)}
.tut-pulse{outline:3px solid #f0c36a!important;outline-offset:4px;animation:tut-glow 1.1s ease-in-out infinite;border-radius:14px}
@keyframes tut-glow{50%{outline-color:#f0c36a00;filter:brightness(1.25)}}
/* Credits screen (LICENSES.json) ------------------------------------ */
#credits-screen{position:absolute;inset:0;z-index:16;display:grid;place-items:center;background:#07150dcc;padding:3vh 12px}
#credits-screen .cs-card{width:min(560px,100%);max-height:94dvh;display:flex;flex-direction:column;background:linear-gradient(165deg,#164027f7,#0e2516fb);border:2px solid #f0c36a85;border-radius:22px;color:#f3efe0;box-shadow:0 26px 64px #00000099;overflow:hidden;animation:gs-up .22s ease}
#credits-screen .cs-head{display:flex;justify-content:space-between;align-items:center;padding:15px 18px;background:linear-gradient(135deg,#1d4a2c,#143322);border-bottom:2px solid #f0c36a66}
#credits-screen .cs-head b{font:800 20px var(--head);letter-spacing:.02em;color:#fdf6e3}
#credits-screen .cs-body{overflow-y:auto;overscroll-behavior:contain;padding:14px 16px calc(18px + env(safe-area-inset-bottom))}
#credits-screen .cs-note{font:600 13px/1.55 var(--body);color:#d9e2d4;opacity:.92;margin:0 0 12px}
#credits-screen .cs-group{margin:0 0 14px}
#credits-screen .cs-group h3{margin:0 0 6px;font:800 13px var(--body);letter-spacing:.06em;text-transform:uppercase;color:#f0c36a;display:flex;justify-content:space-between;gap:8px}
#credits-screen .cs-group h3 i{font-style:normal;opacity:.75}
#credits-screen .cs-group ul{list-style:none;margin:0;padding:0;display:grid;gap:5px}
#credits-screen .cs-group li{background:#ffffff10;border:1px solid #ffffff1f;border-radius:10px;padding:7px 10px}
#credits-screen .cs-group li b{font:700 13px var(--body);color:#fdf6e3}
#credits-screen .cs-group li span{display:block;font:600 12px var(--body);color:#bcd2c0}
#credits-screen .cs-group li small{display:block;font:500 11px var(--body);color:#9fb8a6;opacity:.85;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}

/* Character preview faces the camera; sheet sits above world chrome ---- */
#gs-character .cc-stage canvas,
.char-carousel .cc-stage canvas{transform:rotateY(180deg)}
#world .world-sheet{z-index:30}

/* Dedicated driving layout: no walking controls or non-driving HUD. */
#drive-steering,#drive-pedals{position:absolute;z-index:7;bottom:calc(var(--pad-b,12px) + 14px);display:flex;gap:8px;touch-action:none}
#drive-steering{left:calc(var(--pad-l,12px) + 8px)}
#drive-pedals{right:calc(var(--pad-r,12px) + 8px)}
#drive-steering[hidden],#drive-pedals[hidden]{display:none!important}
#drive-steering button,#drive-pedals button{width:64px;height:68px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;touch-action:none;user-select:none;background:#102a22ed;border:1.5px solid #ffdf90;color:#fff5d7;border-radius:12px;font:800 10px var(--body);box-shadow:0 5px 14px #0008}
#drive-steering button .ico,#drive-pedals button .ico{width:27px;height:27px;pointer-events:none}
#drive-steering button[data-pedal=left] .ico{transform:rotate(180deg)}
#drive-pedals button[data-pedal=reverse] .ico{transform:rotate(90deg)}
#drive-pedals button[data-pedal=forward] .ico{transform:rotate(-90deg)}
#drive-pedals button[data-pedal=forward]{background:#d8b15e;color:#10261b}
#drive-steering button:active,#drive-pedals button:active{filter:brightness(1.3)}
#world.driving :is(#hotbar,#hop,#pace,#inv-btn,#farm-toggle,#tut-card,.joystick,.world-top,.world-hud,#hud-day,#quest-banner,#toast-stack,#underfoot,.walk-help){display:none!important}
#world.driving .pace-panel,#world.left-handed.driving .pace-panel{top:calc(var(--pad-t,0px) + 8px);bottom:auto;left:50%;right:auto;transform:translateX(-50%);flex-direction:row;align-items:center}
#world.left-handed.driving #drive-steering{left:auto;right:calc(var(--pad-r,12px) + 8px)}
#world.left-handed.driving #drive-pedals{right:auto;left:calc(var(--pad-l,12px) + 8px)}
@media(max-height:490px){#drive-steering,#drive-pedals{bottom:calc(var(--pad-b,8px) + 8px)}#drive-steering button,#drive-pedals button{width:60px;height:58px}}

/* In-world HUD shares the lobby's tactical game language without changing
   the safe touch lanes or hit target sizes. */
#hotbar{background:#0a1d18ed;border:1px solid #d6b87377;border-radius:7px;box-shadow:0 8px 24px #0008}
#hotbar .hb-slot{border-radius:6px;background:#244638;color:#f8f4df;border-color:#ffffff38;box-shadow:none}
#hotbar .hb-slot[aria-pressed=true]{background:#d8b15e;color:#10261b;border-color:#ffdf90;box-shadow:0 0 0 2px #d8b15e55;transform:translateY(-4px)}
#world .pace-panel button{border-radius:9px;background:#102a22ed;border-color:#ffffff75;box-shadow:0 5px 14px #0006}
#world .pace-panel #farm-act{border-radius:7px;background:linear-gradient(120deg,#f4d58b,#dba84a);border-color:#ffe5ab;color:#15291d;box-shadow:0 5px 14px #0006}
#world .world-top #world-menu,#world .world-top .holding-icon{border-radius:8px}
#game-status .gs-chip{border-radius:5px;background:#102a22e8;box-shadow:0 4px 14px #0006}
#tut-card{border-radius:8px;background:#102a22f5;box-shadow:0 10px 28px #0009}
#world .world-sheet .sheet-head strong{font:900 20px var(--body);text-transform:uppercase;letter-spacing:.1em}

/* Reference-inspired game panels and controls, preserving safe touch lanes. */
#game-screens{place-items:center;background:#071c15a8;padding:12px}
#game-screens .gs-panel{width:min(720px,100%);height:92dvh;max-height:92dvh;border:2px solid #f2ecc0aa;border-radius:22px;background:#0b3928ef;box-shadow:0 15px 40px #00180fb0}
#game-screens .gs-head{background:linear-gradient(#286d49,#124630);border-radius:19px 19px 0 0;border-bottom:2px solid #e5da9a88}
#game-screens .gs-head b{letter-spacing:.02em;color:#fff9e6}
#game-screens .gs-body{background:linear-gradient(145deg,#215d40ee,#0d372cf2);color:#fff8e8}
#game-screens .gs-tabs{background:#0c3a2f;border-top:2px solid #e4d9a177;gap:5px}
#game-screens .gs-tabs button{border:1px solid #fff5c155;border-radius:13px;color:#fff9e6;background:linear-gradient(#236a46,#12442f)}
#game-screens .gs-tabs button[aria-selected=true]{color:#15381f;background:linear-gradient(#ffe77a,#f4ad15);border-color:#fff1b4}
#game-screens .gs-act{border-radius:999px;min-height:48px;color:#173619;background:linear-gradient(#ffe87c,#f5ad1a);border:2px solid #fff0a6;box-shadow:0 3px 0 #966a1a;font-weight:900}
#game-screens .gs-act .ico{width:20px;height:20px;vertical-align:middle}
#game-screens .gs-slot,#game-screens .gs-offer{border-radius:14px;border-color:#e6e4be90;background:#184c36}
.game-feature{background:linear-gradient(125deg,#2e8052,#10432f);border:2px solid #efe9bca0;border-radius:18px}
.game-tool-grid button{border:2px solid #e9e4b786;border-radius:17px;background:linear-gradient(#2f804e,#124832)}
.game-tool-grid button .ico{color:#fff4b8}
.character-stage{display:flex;align-items:center;gap:22px;padding:12px 20px;margin-bottom:12px;border:2px solid #f1e5b78a;border-radius:18px;background:radial-gradient(circle at 24% 50%,#84bb68,#2f7548 45%,#14432e)}
.character-stage small{font:800 11px var(--body);color:#ffe57c;letter-spacing:.1em;text-transform:uppercase}.character-stage h2{font:900 24px var(--body);color:#fff9e4;margin:5px 0}.character-portrait{width:150px;height:150px;display:grid;place-items:center;flex:none}.character-portrait img{width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 8px 5px #001b12b0)}.character-portrait svg{width:80px;height:80px;color:#fff7cc}
.character-choices{display:grid;grid-template-columns:repeat(auto-fill,minmax(88px,1fr));gap:8px}.character-choices button{min-height:112px;border:2px solid #e9e3b985;border-radius:14px;background:#266344;color:#fff9e8;font:800 11px var(--body);padding:5px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px}.character-choices button img{width:75px;height:75px;object-fit:contain}.character-choices button svg{width:50px;height:70px}.character-choices button[aria-pressed=true]{border-color:#ffe473;background:#457e37;box-shadow:0 0 0 2px #ffd45180}
.garage-stage{display:flex;gap:12px;align-items:center;justify-content:space-between;min-height:200px;padding:18px;margin-bottom:14px;border:2px solid #f1e5b78a;border-radius:18px;background:radial-gradient(circle at 75% 50%,#86bf69,#2f7548 48%,#14432e)}
.garage-stage img{width:55%;max-width:360px;object-fit:contain;filter:drop-shadow(0 12px 6px #001f18a0)}
.garage-placeholder{width:95px;height:95px;color:#fff3bd;opacity:.85}.garage-copy h2{font:900 25px var(--body);margin:5px 0;color:white}.garage-copy small{font:800 11px var(--body);letter-spacing:.12em;color:#ffdf6c}.garage-copy p{font:600 13px/1.4 var(--body);color:#edf5dc;margin:0}
.garage-fuel{display:flex;align-items:center;gap:10px;margin:0 0 14px;padding:10px 15px;border:2px solid #e8e2b78a;border-radius:14px;background:#0d3629}.garage-fuel .ico{width:28px;height:28px;color:#ffdf68}.garage-fuel span{flex:1;display:grid;gap:4px}.garage-fuel span b{font-size:12px}.garage-fuel i{display:block;height:9px;border-radius:9px;background:#ffffff35;overflow:hidden}.garage-fuel em{display:block;height:100%;background:linear-gradient(90deg,#39c04a,#a8f153);border-radius:9px}.garage-fuel strong{font-size:15px;color:white}
#world .pace-panel button,#world .world-top #world-menu,#world .world-top .holding-icon{border-radius:50%;background:linear-gradient(#286c49ee,#113e2dec);border:2px solid #e7e9c5b0;color:#fff8e4}
#world .pace-panel #farm-act{border-radius:22px;background:linear-gradient(#ffe57a,#ecab2a);border:2px solid #fff0ad;color:#153c24}
#hotbar{border-radius:17px;background:#224e35dc;border:2px solid #e7d69aa8}
#hotbar .hb-slot{border-radius:12px;background:linear-gradient(#34754b,#17492f);border-color:#f6e8b87a;color:#fffbe7}
#hotbar .hb-slot[aria-pressed=true]{background:linear-gradient(#ffe47b,#f0a815);border-color:#fff6b9;color:#173a20}
#drive-steering button,#drive-pedals button{border-radius:22px;background:linear-gradient(#347650ec,#103c2eec);border:2px solid #e4e8b8c7;color:#fff9e2;box-shadow:inset 0 2px 2px #ffffff45,0 5px 14px #0008}
#drive-pedals button[data-pedal=forward]{background:linear-gradient(#ffe37a,#f3ab19);color:#163a20;border-color:#fff2b7}
#game-status .gs-chip{border-radius:999px;background:#103e2dea;border:2px solid #dce2ac9c;color:#fff9e4}
@media(max-height:550px) and (min-width:601px){#game-screens .gs-panel{width:min(920px,98%);height:96dvh;max-height:96dvh}#game-screens .gs-head{padding:5px 14px}#game-screens .gs-tabs{order:1;padding:4px 8px}.gs-tabs button{min-height:45px}.gs-body{order:2;padding:8px 14px}.character-stage{min-height:100px;padding:4px 15px}.character-portrait{width:100px;height:100px}.garage-stage{min-height:110px;margin-bottom:8px;padding:8px}.garage-stage img{max-height:110px}.garage-fuel{margin-bottom:7px;padding:6px 12px}}
@media(max-width:380px){.garage-stage{min-height:170px;padding:12px}.garage-copy h2{font-size:20px}}

#world .world-top #world-lobby{width:46px;height:46px;min-width:46px;padding:2px;border:2px solid #f1e8b5;border-radius:14px;background:#164d37;box-shadow:0 4px 10px #0006;cursor:pointer}
#world .world-top #world-lobby img{display:block;width:100%;height:100%;object-fit:cover;border-radius:10px}
#farm-panel{position:absolute;z-index:6;left:50%;bottom:calc(var(--pad-b,12px) + 88px);transform:translateX(-50%);display:flex;align-items:center;gap:5px;padding:6px;background:#124b39e8;border:2px solid #f3e9b7aa;border-radius:18px;box-shadow:0 5px 16px #0007}
#farm-panel[hidden],#world.ui-modal #farm-panel,#world.driving #farm-panel{display:none!important}
#farm-panel button{min-width:58px;min-height:52px;padding:3px 6px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;border:1px solid #e9e7c1ab;border-radius:13px;background:linear-gradient(#347a51,#12452f);color:#fff8e5;font:800 9px var(--body);touch-action:manipulation}
#farm-panel button .ico{width:22px;height:22px}#farm-panel button[aria-pressed=true]{color:#193c24;background:linear-gradient(#ffea85,#efad20);border-color:#fff5bb}
@media(min-height:491px){#farm-panel{top:calc(var(--pad-t,12px) + 110px);bottom:auto}}
@media(max-width:380px){#farm-panel{gap:3px;padding:4px}#farm-panel button{min-width:52px;min-height:48px;font-size:8px}}

/* Driving uses separate real touch targets for steer, reverse, brake and gas. */
#drive-steering .drive-wheel{width:75px;height:75px;border:5px solid #d6dfb2;border-radius:50%;display:grid;place-items:center;background:#194e38bd;box-shadow:inset 0 0 0 5px #163e2b,0 5px 12px #0007;pointer-events:none}
#drive-steering .drive-wheel .ico{width:48px;height:48px;color:#fff4c9}
#drive-steering{align-items:end;gap:2px}#drive-steering button{width:47px;height:64px;border-radius:20px}
#drive-pedals{gap:5px;align-items:end}#drive-pedals button{width:57px;height:80px}
#drive-pedals button[data-pedal=brake]{background:linear-gradient(#32744e,#123f2e)}
#world.driving #game-status{inset:0;display:block}#world.driving #hud-speed{position:absolute;left:50%;bottom:calc(var(--pad-b,12px) + 18px);transform:translateX(-50%);font-size:20px;padding:7px 16px;border-color:#f8db72}
#world.driving #hud-fuel{position:absolute;top:calc(var(--pad-t,12px) + 12px);left:calc(var(--pad-l,12px) + 10px)}
@media(max-width:600px) and (orientation:portrait){#drive-steering .drive-wheel{width:48px;height:48px;border-width:3px}#drive-steering .drive-wheel .ico{width:32px;height:32px}#drive-steering button{width:44px;height:60px}#drive-pedals button{width:45px;height:68px}#world.driving #hud-speed{bottom:calc(var(--pad-b,12px) + 100px);font-size:16px}}
@media(max-height:490px){#drive-steering .drive-wheel{width:59px;height:59px}#drive-steering .drive-wheel .ico{width:36px;height:36px}#drive-steering button{width:44px;height:55px}#drive-pedals button{width:50px;height:60px}}

/* Lobby-style full-screen character and garage views. The character choices
   are real saved presets; no decorative controls pretend to change a mesh. */
#game-screens .gs-lobby{display:flex;align-items:center;gap:5px;min-height:40px;padding:0 12px;border:1px solid #f6eab6a0;border-radius:12px;color:#fff9e4;background:#164d35;font:800 12px var(--body);cursor:pointer}
#game-screens .gs-lobby .ico{width:19px;height:19px}
#game-screens[data-screen=character],#game-screens[data-screen=garage],#game-screens[data-screen=farm]{background:#092b20 url('/art/lobby-reference-scene.jpg') center/cover no-repeat;padding:0}
#game-screens[data-screen=character] .gs-panel,#game-screens[data-screen=garage] .gs-panel,#game-screens[data-screen=farm] .gs-panel{width:100%;height:100%;max-height:none;border:0;border-radius:0;background:linear-gradient(#092d2780,transparent 38%,#092d2766);box-shadow:none}
#game-screens[data-screen=character] .gs-head,#game-screens[data-screen=garage] .gs-head,#game-screens[data-screen=farm] .gs-head{border-radius:0;background:#0b4038d9;padding:5px 12px;border-bottom:1px solid #e7dc9b80}
#game-screens[data-screen=character] .gs-tabs,#game-screens[data-screen=garage] .gs-tabs,#game-screens[data-screen=farm] .gs-tabs{order:0;border:0;background:#063e36d9;justify-content:flex-start;padding:4px;max-height:62px;overflow-x:auto}
#game-screens[data-screen=character] .gs-tabs button,#game-screens[data-screen=garage] .gs-tabs button,#game-screens[data-screen=farm] .gs-tabs button{flex:0 0 90px;min-height:46px}
#game-screens[data-screen=character] .gs-body,#game-screens[data-screen=garage] .gs-body,#game-screens[data-screen=farm] .gs-body{order:1;flex:1;min-height:0;background:transparent;padding:10px 18px}
#game-screens[data-screen=farm] .gs-body{overflow:auto}
#game-screens[data-screen=farm] .game-feature{max-width:760px;margin:0 auto 14px;padding:16px;background:#0b493ceF;border:2px solid #e8ebc3a8;border-radius:18px;color:#fff9e4}
#game-screens[data-screen=farm] .game-tool-grid{max-width:760px;margin:auto}
#game-screens[data-screen=farm] .gs-body>.gs-act{display:block;margin:0 auto}
.character-layout{height:100%;display:grid;grid-template-columns:minmax(180px,1fr) minmax(300px,45%);gap:24px}
.character-stage{min-height:0;margin:0;padding:0;border:0;background:transparent;display:flex;flex-direction:column;justify-content:end;gap:2px;text-align:center}
.character-portrait{flex:1;min-height:0;width:100%;height:auto;display:flex;align-items:end;justify-content:center}.character-portrait img{width:auto;max-width:100%;max-height:100%;height:100%;object-fit:contain}.character-caption h2{font-size:16px;margin:1px}.character-caption small{text-shadow:0 2px 4px #000}.character-random{min-height:42px;padding:0 16px;border:2px solid #e9e4ba;border-radius:30px;background:#154d34e8;color:#fff8e5;font-weight:800;cursor:pointer}.character-random .ico{width:20px;height:20px;vertical-align:middle}
.character-picker{min-height:0;overflow:auto;padding:12px;background:#0d493ceF;border:2px solid #edf1c4a8;border-radius:20px;box-shadow:0 6px 20px #092a22a8}.character-picker header h2{margin:0;font-size:21px;color:#fff9e4}.character-picker header p{margin:3px 0 8px;color:#d6e7d1;font-size:12px}.character-picker h3{font-size:14px;margin:12px 0 8px;color:#fff7e0}.character-groups{display:flex;gap:6px}.character-groups button{flex:1;min-height:42px;border:1px solid #f0eac0a8;border-radius:25px;background:#174c3b;color:#fff8df;font-weight:800;cursor:pointer}.character-groups button[aria-pressed=true]{background:linear-gradient(#ffe881,#f4ac1c);color:#173a25;border-color:#ffefa8}.character-choices{grid-template-columns:repeat(auto-fill,minmax(85px,1fr))}.character-choices button{min-height:102px}.character-confirm{width:100%;margin-top:12px}
#game-screens[data-screen=garage] .gs-body{display:flex;flex-direction:column;align-items:center;justify-content:center}.garage-stage{width:min(850px,100%);background:#0d493ccc;min-height:35%;margin-bottom:10px}.garage-stage img{max-height:40dvh}.garage-fuel{width:min(600px,100%)}
.garage-layout{width:100%;height:100%;display:grid;grid-template-columns:minmax(150px,22%) 1fr minmax(190px,25%);gap:12px;align-items:center}
.garage-list,.garage-details{padding:14px;background:#0b493ceF;border:2px solid #e8ebc3a8;border-radius:18px;box-shadow:0 6px 18px #092a2288;color:#fff9e4}.garage-list h2,.garage-details h2{font-size:18px;margin:0 0 10px}.garage-details p{font-size:12px;line-height:1.4}.garage-selected{display:flex;align-items:center;gap:9px;padding:10px;border:2px solid #ffe16b;border-radius:12px;background:linear-gradient(#fff0a3,#e9b64d);color:#163922}.garage-selected .ico{width:28px;height:28px}.garage-selected span{flex:1;display:grid;font-size:12px}.garage-selected small{font-size:10px}.garage-details .gs-act{width:100%;margin:4px 0}.garage-stage{height:100%;max-height:100%;display:flex;flex-direction:column-reverse;justify-content:center;text-align:center;background:transparent;border:0;padding:8px}.garage-stage img{width:100%;max-width:520px;max-height:62%;object-fit:contain;filter:drop-shadow(0 14px 6px #001b12aa)}.garage-copy h2{font-size:20px}.garage-copy p{display:none}.garage-details .garage-fuel{padding:8px;margin:10px 0}
/* All supplied vehicles are selectable; the list scrolls independently. */
.garage-list{min-height:0;max-height:100%;display:flex;flex-direction:column}
.garage-options{display:grid;gap:5px;overflow:auto;overscroll-behavior:contain;min-height:0}
.garage-options button{min-height:52px;display:flex;align-items:center;gap:6px;padding:3px 7px;color:#fff9e4;text-align:left;background:#174c3b;border:1px solid #b9d5a2;border-radius:10px;font:700 12px var(--body);cursor:pointer}
.garage-options button[aria-pressed=true]{background:linear-gradient(#ffe881,#f4ac1c);color:#173a25;border-color:#ffefa8}
.garage-options button img{width:60px;height:45px;object-fit:contain}
@media(max-width:600px) and (orientation:portrait){.garage-options{display:flex;overflow-x:auto;overflow-y:hidden}.garage-options button{flex:0 0 100px;min-height:68px;flex-direction:column;font-size:10px;text-align:center}.garage-options button img{height:42px}.garage-list{max-height:115px}}
@media(max-width:600px) and (orientation:portrait){#game-screens[data-screen=garage] .gs-body{padding:8px}.garage-layout{grid-template-columns:1fr 1fr;grid-template-rows:auto minmax(130px,1fr) auto;gap:7px;align-items:stretch}.garage-list{grid-column:1/-1;padding:8px}.garage-list h2{font-size:14px;margin-bottom:5px}.garage-selected{padding:5px}.garage-stage{grid-column:1/-1;min-height:0;padding:0}.garage-stage img{max-height:90%;height:80%;width:100%}.garage-copy h2{font-size:15px}.garage-copy small{display:none}.garage-details{grid-column:1/-1;padding:9px}.garage-details h2{display:none}.garage-details p{margin:0 0 4px}.garage-details .gs-act{width:auto;min-width:45%}.garage-details .garage-fuel{margin:5px 0}}
@media(max-height:550px) and (orientation:landscape){.garage-layout{grid-template-columns:22% 1fr 27%;gap:6px}.garage-list,.garage-details{padding:7px}.garage-list h2,.garage-details h2{font-size:14px;margin:0 0 5px}.garage-details p{font-size:10px;margin:2px}.garage-details .gs-act{min-height:38px}.garage-stage{min-height:0}.garage-stage img{max-height:70%}}
@media(max-width:600px) and (orientation:portrait){#game-screens[data-screen=character] .gs-body{padding:8px}.character-layout{grid-template-columns:1fr;grid-template-rows:minmax(170px,36%) minmax(0,1fr);gap:6px}.character-stage{position:relative;flex-direction:row;align-items:end}.character-portrait{height:100%;width:50%}.character-portrait img{height:100%;max-width:100%}.character-caption{align-self:center;text-align:left}.character-random{position:absolute;right:4px;bottom:4px}.character-picker{padding:10px}.character-choices{grid-template-columns:repeat(3,1fr)}#game-screens[data-screen=character] .gs-tabs button,#game-screens[data-screen=garage] .gs-tabs button{flex-basis:69px}.garage-stage{min-height:190px}}
@media(max-height:550px) and (orientation:landscape){#game-screens[data-screen=character] .gs-head,#game-screens[data-screen=garage] .gs-head{padding:2px 10px}#game-screens[data-screen=character] .gs-tabs,#game-screens[data-screen=garage] .gs-tabs{max-height:48px;padding:2px}#game-screens[data-screen=character] .gs-tabs button,#game-screens[data-screen=garage] .gs-tabs button{min-height:40px;flex-direction:row;justify-content:center}#game-screens[data-screen=character] .gs-tabs button .ico,#game-screens[data-screen=garage] .gs-tabs button .ico{width:16px;height:16px}.character-picker{padding:8px}.character-picker header h2{font-size:16px}.character-picker header p{margin:2px 0 4px}.character-groups button{min-height:36px}.character-choices{grid-template-columns:repeat(4,minmax(55px,1fr))}.character-choices button{min-height:75px}.character-choices button img{height:50px;width:50px}.character-caption h2{font-size:12px}.character-random{min-height:36px}.garage-stage{min-height:110px}}

@media (prefers-reduced-motion:reduce){
  *,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}
}

.character-portrait canvas{width:100%;height:100%;object-fit:contain}.character-portrait [hidden]{display:none!important}
.appearance-controls{display:grid;gap:8px}.appearance-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.appearance-row strong{min-width:70px;text-transform:capitalize;font-size:12px;color:#fff2d1}.appearance-row button{width:44px;height:44px;border:2px solid #c4a775;border-radius:7px;background:var(--swatch,#234437);color:white;font-weight:900;cursor:pointer}.appearance-row button[aria-pressed=true]{border-color:#ffdf5a;box-shadow:0 0 0 2px #edac1a,0 0 12px #ffc82b}.character-colour-hint{font-size:11px;color:#d6e7d1}

.garage-stage canvas{width:100%;height:100%;object-fit:contain}.garage-stage img[hidden]{display:none!important}.garage-details h3{margin:10px 0 5px;font-size:14px}.vehicle-paints{display:flex;gap:5px;flex-wrap:wrap}.vehicle-paints button{width:44px;height:44px;border:2px solid #c9aa72;border-radius:7px;background:var(--swatch);cursor:pointer}.vehicle-paints button[aria-pressed=true]{border-color:#ffe47a;box-shadow:0 0 0 2px #df9b18}.vehicle-upgrade{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:10px 0}.vehicle-upgrade strong{font-size:12px}.vehicle-upgrade .gs-act{min-height:38px;font-size:11px}.vehicle-upgrade button:disabled{opacity:.65}

.house-customizer{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(260px,1fr);gap:12px;height:100%;min-height:0}.house-stage{position:relative;overflow:hidden;border:2px solid #a8793c;border-radius:13px;background:linear-gradient(#78b5cf,#d4e7bd 56%,#537b36)}.house-preview{width:100%;height:100%;min-height:280px}.house-preview canvas{width:100%;height:100%}.house-caption{position:absolute;left:12px;bottom:12px;color:#fff;background:#102c28df;border:1px solid #d1a85f;border-radius:8px;padding:6px 12px}.house-caption h2,.house-caption p{margin:2px}.house-options{overflow:auto;border:2px solid #9e7c49;border-radius:12px;padding:14px;background:#102e2c;color:#f7e8cc}.house-options h2{font-size:19px}.house-colour-group{padding:8px 0;border-bottom:1px solid #667d66}.house-colour-group h3{font-size:14px;margin:4px 0 10px}.house-swatches{display:flex;gap:6px;flex-wrap:wrap}.house-swatches button{width:44px;height:44px;background:var(--swatch,#234437);border:2px solid #d0b581;border-radius:7px;color:#fff;font-weight:bold}.house-swatches button[aria-pressed=true]{border-color:#ffe371;box-shadow:0 0 0 2px #e0a31f}.house-options p{font-size:12px;color:#c9dbcc}.house-empty{padding:25px;color:white}@media(max-width:700px){.house-customizer{grid-template-columns:1fr;overflow:auto;height:auto}.house-preview{height:220px;min-height:220px}.house-options{overflow:visible}}

#fish-panel{position:absolute;z-index:6;right:12px;top:calc(var(--pad-t,12px) + 100px);display:flex;align-items:center;gap:8px;max-width:min(90vw,390px);padding:8px;background:#173f37ed;color:#fff3d0;border:2px solid #d7b16a;border-radius:12px;box-shadow:0 4px 12px #0008}#fish-panel[hidden],#world.ui-modal #fish-panel,#world.driving #fish-panel{display:none!important}#fish-panel strong{font-size:14px}#fish-panel span{font-size:11px;flex:1}#fish-panel button{display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:48px;min-height:45px;border:1px solid #e6c080;border-radius:9px;background:#234d3d;color:#fff3d0;font-size:9px}#fish-panel .ico{width:20px;height:20px}@media(max-width:500px){#fish-panel{top:calc(var(--pad-t,12px) + 85px);right:6px;max-width:70vw;gap:4px;padding:5px}#fish-panel strong{display:none}}

.garage-filters{display:flex;gap:4px;overflow-x:auto;padding:3px 0 7px}.garage-filters button{flex:none;min-height:44px;padding:4px 8px;border-radius:7px;border:1px solid #c6af7a;background:#173d32;color:#fff5dc;font-weight:700}.garage-filters button[aria-pressed=true]{background:#f0b52c;color:#193c24}.garage-options button small{display:block;font-size:10px;opacity:.9}.garage-ownership{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:8px 0}.garage-ownership strong{color:#ffdd80;font-size:12px}.garage-ownership button{min-height:44px}

.wardrobe-controls{display:grid;gap:8px}.wardrobe-row strong{display:block;color:#fff2d1;font-size:12px}.wardrobe-row>div{display:flex;gap:5px;overflow-x:auto;padding:4px 2px 6px}.wardrobe-row button{min-width:60px;min-height:58px;flex:none;color:#fff5dd;background:#173f31;border:1px solid #c1a779;border-radius:8px;font-size:10px}.wardrobe-row button[aria-pressed=true]{border:2px solid #ffdf5a;background:#805f22}.wardrobe-row img{width:43px;height:40px;object-fit:cover;display:block;margin:auto}.wardrobe-row small{font-size:9px}

.house-roof-styles{display:flex;gap:5px;flex-wrap:wrap}.house-roof-styles button{min-height:44px;padding:4px 9px;background:#183c32;color:#fff6dd;border:1px solid #c8ae7c;border-radius:7px;font-weight:700}.house-roof-styles button[aria-pressed=true]{background:#dba22b;color:#183420;border-color:#fff2a0}

#farm-panel .farm-crop-label{position:absolute;bottom:calc(100% + 4px);left:0;display:flex;gap:5px;align-items:center;padding:4px 6px;border-radius:8px;background:#173e32e8;color:#fff7de;font:700 11px var(--body)}#farm-crop-select{height:36px;max-width:100px;background:#f5e6c2;color:#213b2a;border:1px solid #ba9653;border-radius:5px}

#game-screens[data-screen=garage] .gs-body{justify-content:flex-start;align-items:stretch;overflow:auto}.garage-list,.garage-details{max-height:100%;overflow:auto}.garage-list{display:flex;flex-direction:column;min-height:0}.garage-filters{flex:none}.garage-options{flex:1}.garage-options button{flex-shrink:0}
@media(max-width:600px) and (orientation:portrait){.garage-layout{height:auto;min-height:100%;grid-template-rows:auto 190px auto}.garage-list{max-height:none;overflow:visible}.garage-options{min-height:82px;max-height:90px}.garage-details{max-height:none;overflow:visible}.garage-stage{height:190px;min-height:190px}}

/* Shared wood, teal and parchment treatment across game screens. */
@media(min-width:601px) and (orientation:landscape){
 .garage-layout{grid-template-columns:minmax(130px,18%) minmax(0,1fr) minmax(180px,27%);grid-template-rows:minmax(0,1fr) minmax(88px,23%);grid-template-areas:"filters stage details" "options options details";align-items:stretch;gap:7px}
 .garage-list{display:contents}.garage-categories{grid-area:filters;align-self:start;padding:9px;background:#0a2729ef;border:3px ridge #9c7441}.garage-filters{display:grid;overflow:visible}.garage-filters button{width:100%;text-align:left;min-height:35px}.garage-stage{grid-area:stage;min-height:0;height:100%}.garage-details{grid-area:details;align-self:stretch}.garage-options{grid-area:options;display:flex;min-height:0;overflow-x:auto;overflow-y:hidden;background:#261c12e8;border:3px ridge #9c7441;padding:4px}.garage-options button{flex:0 0 115px;min-height:0;flex-direction:column;text-align:center}.garage-options button img{height:42px;width:90px}
}

#game-screens[data-screen=garage]{background-image:url('/art/garage-scene.jpg')}
#game-screens[data-screen=character]{background-image:url('/art/character-scene.jpg')}

#game-screens .gs-head,#game-screens[data-screen=character] .gs-head,#game-screens[data-screen=garage] .gs-head,#game-screens[data-screen=farm] .gs-head{background:linear-gradient(#173c3c,#071d20);border-bottom:3px ridge #9b7040}
#game-screens .gs-tabs,#game-screens[data-screen=character] .gs-tabs,#game-screens[data-screen=garage] .gs-tabs,#game-screens[data-screen=farm] .gs-tabs{background:linear-gradient(#102e30,#081b1d);border-color:#8d6a3e}
#game-screens .gs-tabs button{background:linear-gradient(#204145,#10292b);border:1px solid #aa8a58;color:#fff1d3;border-radius:5px}
#game-screens .gs-tabs button[aria-selected=true],#game-screens .gs-act{background:linear-gradient(#ffefa5,#eeb743 58%,#bb751b);border:2px ridge #ffd985;color:#30200b;box-shadow:0 3px 0 #644016}
#game-screens .gs-body{background:linear-gradient(135deg,#173c3b,#0b2628);color:#fff2d9}
#game-screens .gs-empty{display:grid;place-items:center;min-height:140px;margin:8px;padding:18px;border:4px ridge #8d6538;border-radius:8px;background:linear-gradient(135deg,#f6dba8,#d5ab6f);color:#3c2815;opacity:1}
#game-screens .gs-slot{background:linear-gradient(135deg,#edd19a,#c89a60);border:2px solid #956b38;color:#30200f}
#game-screens .gs-slot b,#game-screens .gs-slot .ico{color:#30200f}
.character-picker,.garage-list,.garage-details,.house-options{background:linear-gradient(135deg,#183c3c,#0c2628);border:3px ridge #9c7441;border-radius:6px;box-shadow:0 5px 12px #26140599}
.character-picker h3,.garage-list h2,.garage-details h2,.house-options h2{font-family:Georgia,serif;color:#ffebc0}
.garage-stage{min-width:0;overflow:hidden}.garage-stage canvas{flex:1 1 0;min-height:0;max-height:100%;width:100%}.garage-copy{flex:0 0 auto}.garage-list{position:relative;z-index:1}
#world .world-sheet{background:linear-gradient(140deg,#123c3a,#071e20);border:3px ridge #a27a47;color:#fff3dc}
#world .world-sheet .sheet-head{background:linear-gradient(#2a3d31,#102a27);border-bottom:3px ridge #a27a47}
#world .world-sheet select,#world .quick-settings button{background:#153d38;color:#fff3da;border:1px solid #af9160;border-radius:5px}
#world .quick-settings button[aria-pressed=true]{background:linear-gradient(#ffe399,#e4a72a);color:#2f260f}
@media(max-width:600px) and (orientation:portrait){.garage-layout{height:auto;min-height:0;grid-template-rows:auto 210px auto;align-items:stretch}.garage-stage{min-height:210px;height:210px}.garage-list{overflow:hidden}.garage-options{flex:none;max-height:90px}.garage-details{height:auto}}

/* Reference-inspired carved plaques and parchment, with live translated text. */
.garage-stage{position:relative}.garage-stage::before{content:"";position:absolute;left:24%;right:24%;bottom:11%;height:14%;background:radial-gradient(ellipse,#160d09aa,transparent 70%);pointer-events:none}.garage-stage canvas{position:absolute;inset:0;width:100%;height:100%;max-height:none}.garage-copy{position:absolute;left:8px;top:4px;z-index:1;pointer-events:none;text-align:left;text-shadow:0 2px 3px #000}.garage-copy h2{font-family:Fraunces,NotoTelugu,Georgia,serif;color:#fff1d5}

#game-screens .gs-head b{font:900 clamp(19px,2.2vw,32px) Fraunces,NotoTelugu,Georgia,serif;letter-spacing:0;text-shadow:0 2px 2px #081a1b}
#game-screens .gs-tabs button,#game-screens .gs-lobby,.garage-filters button,.character-groups button,.house-roof-styles button{border:10px solid transparent;border-image:url('/art/ui/teal-plaque.svg') 24 fill / 10px / 0 stretch;border-radius:0;background:transparent;color:#fff1d4}
#game-screens .gs-tabs button[aria-selected=true],#game-screens .gs-act,.garage-filters button[aria-pressed=true],.character-groups button[aria-pressed=true],.house-roof-styles button[aria-pressed=true]{border:10px solid transparent;border-image:url('/art/ui/gold-plaque.svg') 24 fill / 10px / 0 stretch;border-radius:0;background:transparent;color:#30200e;box-shadow:0 3px 8px #30200b88}
#game-screens .gs-act{font:900 14px Fraunces,NotoTelugu,Georgia,serif}
.character-picker,.garage-details{border:18px solid transparent;border-image:url('/art/ui/parchment.svg') 28 fill / 18px / 0 stretch;background:transparent;color:#34220f;box-shadow:0 5px 12px #26140599}
.character-picker header h2,.character-picker h3,.garage-details h2,.garage-details h3,.garage-details strong,.garage-ownership strong{font-family:Fraunces,NotoTelugu,Georgia,serif;color:#392612}
.character-picker header p,.character-colour-hint,.garage-details p,.wardrobe-row strong,.appearance-row strong{color:#49331d}
.character-choices button,.wardrobe-row button{background:linear-gradient(#6c604e,#3e342a);border-color:#e6c995;color:#fff1d2;border-radius:6px}
.character-choices button[aria-pressed=true],.wardrobe-row button[aria-pressed=true]{background:linear-gradient(#6b5b44,#382d24);border-color:#ffd75c;box-shadow:0 0 0 2px #c97f10,0 0 12px #ffa71b}
.garage-options{border:8px solid transparent;border-image:url('/art/ui/teal-plaque.svg') 24 fill / 8px / 0 stretch}
.garage-options button{border:10px solid transparent;border-image:url('/art/ui/parchment.svg') 28 fill / 10px / 0 stretch;color:#32210f;border-radius:0;background:transparent}
.garage-options button[aria-pressed=true]{border:10px solid transparent;border-image:url('/art/ui/gold-plaque.svg') 24 fill / 10px / 0 stretch;background:transparent;color:#30200e}
.house-options{border:14px solid transparent;border-image:url('/art/ui/teal-plaque.svg') 24 fill / 14px / 0 stretch;background:transparent}
#game-screens[data-screen=house]{background:#123c35 url('/art/lobby-reference-scene.jpg') center/cover no-repeat;padding:0}
#game-screens[data-screen=house] .gs-panel{width:100%;height:100%;max-height:none;border:0;border-radius:0;background:linear-gradient(#092d2780,transparent 38%,#092d2766);box-shadow:none}
#game-screens[data-screen=house] .gs-head{border-radius:0;background:#0b292bd9;padding:5px 12px;border-bottom:3px ridge #9b7040}
#game-screens[data-screen=house] .gs-tabs{order:0;border:0;background:#0c292bd9;justify-content:flex-start;padding:4px;max-height:62px;overflow-x:auto}
#game-screens[data-screen=house] .gs-tabs button{flex:0 0 90px;min-height:46px}
#game-screens[data-screen=house] .gs-body{order:1;flex:1;min-height:0;background:transparent;padding:10px 18px}
.house-stage{background:linear-gradient(#102b1815,#102b1825),url('/art/lobby-reference-scene.jpg') center/cover no-repeat;border:3px ridge #98703e}
#world .world-sheet .sheet-head strong{font-family:Fraunces,NotoTelugu,Georgia,serif}
@media(max-width:600px) and (orientation:portrait){#game-screens[data-screen=house] .gs-tabs button{flex-basis:69px}#game-screens[data-screen=house] .gs-body{padding:8px}.character-picker,.garage-details{padding:8px}.garage-options button{min-height:78px}.house-preview{height:220px}}

@media(min-width:601px) and (orientation:landscape){
 .character-stage{position:relative;overflow:hidden}
 .character-portrait{position:absolute;inset:0;width:100%;height:100%;display:block}
 .character-portrait canvas{width:100%;height:100%}
 .character-caption{position:absolute;top:5px;left:8px;text-align:left;text-shadow:0 2px 3px #000}
 .character-random{position:absolute;left:8px;bottom:6px}
}
/* The artwork extends over the edge without consuming the label/icon space. */
#game-screens .gs-tabs button,#game-screens .gs-tabs button[aria-selected=true]{border-width:3px;border-image-width:10px;padding:4px 3px}
.garage-options button,.garage-options button[aria-pressed=true]{border-width:3px;border-image-width:10px}
@media(max-width:600px) and (orientation:portrait){
 .garage-options{min-height:104px;max-height:108px}
 .garage-options button{min-height:86px;padding:3px;gap:1px}
 .garage-options button img{height:38px;flex:none}
 .garage-options button span{line-height:1.15}
 .garage-options button small{font-size:9px;line-height:1.1}
}
/* Match the carved dark/gold language in active play without changing hit lanes. */
#game-status .gs-chip{background:linear-gradient(#243d3b,#0b1e20);border-color:#c29b62;color:#fff1d2;border-radius:8px;box-shadow:inset 0 1px #ffe8a547,0 3px 7px #0009}
#game-status .gs-chip .ico{color:#f9d77e}
#hotbar,#farm-panel,#fish-panel{background:linear-gradient(#49301f,#1e1712);border:2px solid #ae8352;border-radius:8px;box-shadow:inset 0 1px #f9dba363,0 4px 12px #0009}
#hotbar .hb-slot,#farm-panel button,#fish-panel button{background:linear-gradient(#304442,#101f20);border-color:#d2b075;color:#fff2da;border-radius:6px}
#hotbar .hb-slot[aria-pressed=true],#farm-panel button[aria-pressed=true],#fish-panel [data-fish-bait][aria-pressed=true]{background:linear-gradient(#fff0aa,#eab448 60%,#b6751c);color:#30200e;border-color:#ffe9a0;box-shadow:0 0 8px #ffce4d}
#drive-steering button,#drive-pedals button{background:linear-gradient(#594634,#221b19);border:2px solid #c8a46c;color:#fff1d3;box-shadow:inset 0 1px #fff0c65c,0 4px 10px #0009}
#drive-pedals button[data-pedal=forward]{background:linear-gradient(#f6d79a,#b78b55);color:#291b10;border-color:#e6c58e}
#drive-steering .drive-wheel{background:radial-gradient(#77614a,#211a17);border-color:#c2a174;box-shadow:inset 0 0 0 5px #2b1c14,0 5px 12px #0007}
#world .joystick,#world.walk-view .joystick{background:#392d1c77;border-color:#e5cf9a99}#world .joystick b,#world.walk-view .joystick b{background:radial-gradient(circle at 35% 30%,#f8eed8,#c3ad86);border-color:#fff1cc}
#quest-banner{background:linear-gradient(#e9ca91,#bb8d56);border:2px solid #79502a;color:#2d2114;font-family:Fraunces,NotoTelugu,Georgia,serif}

#fish-panel [data-fish-bait][aria-pressed=true]{background:#bd8b1d;color:#fff;box-shadow:0 0 0 2px #ffe070}#fish-panel button:disabled{opacity:.5}#fish-panel [data-fish-buy]{font-size:18px}

#world #game-status{inset:0;display:block}#hud-resources{position:absolute;top:calc(var(--pad-t,12px) + 62px);right:calc(var(--pad-r,12px) + 90px);display:flex;gap:3px}#game-status #hud-resources .gs-chip{padding:5px 8px;font-size:12px;gap:3px}#game-status #hud-resources .ico{width:15px;height:15px}#world.driving #hud-resources{top:calc(var(--pad-t,12px) + 68px);right:calc(var(--pad-r,12px) + 90px)}@media(max-width:500px){#hud-resources{top:calc(var(--pad-t,12px) + 53px);right:84px}#game-status #hud-resources .gs-chip{font-size:10px;padding:4px 5px}#game-status #hud-resources .ico{width:13px;height:13px}}@media(max-width:500px) and (orientation:portrait){#world.farming-mode:not(.driving) #hud-resources{top:calc(var(--pad-t,12px) + 184px)}}
`;
