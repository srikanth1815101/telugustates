// Front door to the game. The community atlas remains accessible, but is not
// the default experience. Deep links continue to enter their requested world.
import { url } from "./grid.js";

export function createLobby() {
  if (!document.querySelector("#public-home")) return { ready() {} };
  const el = document.createElement("main");
  el.id = "game-lobby";
  el.setAttribute("aria-label", "Telugu States game lobby");
  const icon = id => `<svg aria-hidden="true"><use href="${url("icons/sprite.svg")}#ico-${id}"></use></svg>`;
  el.innerHTML = `
    <div class="lobby-scene" aria-hidden="true"></div><div class="lobby-shade" aria-hidden="true"></div>
    <header class="lobby-top">
      <div class="lobby-player"><img src="${url("art/real-male-preview.png")}" alt=""><span><b data-copy="player">YOUR ADVENTURE</b><small data-copy="world">TELUGU STATES</small></span></div>
      <div class="lobby-top-actions"><button data-lobby="community" aria-label="Community atlas">${icon("map")}<span data-copy="community">COMMUNITY</span></button><button data-lobby="language" aria-label="Switch language">${icon("language")}<span>EN / తెలుగు</span></button></div>
    </header>
    <div class="lobby-content">
      <div class="lobby-brand"><img src="${url("art/logo-128.png")}" alt=""><h1>TELUGU <em>STATES</em></h1><small data-copy="kicker">YOUR WORLD AWAITS</small></div>
      <aside class="lobby-home-card"><button data-lobby="home">${icon("home")}<span><strong data-copy="home">MY HOUSE</strong><small data-copy="acre">YOUR ACRE</small></span>${icon("next")}</button></aside>
      <div class="lobby-play-area"><button class="lobby-play" data-lobby="play">${icon("play")}<span data-copy="play">ENTER WORLD</span></button><p class="lobby-status" role="status" aria-live="polite"></p></div>
      <nav class="lobby-nav" aria-label="Game tabs">
        <button data-lobby="character">${icon("walk")}<span data-copy="character">CHARACTER</span></button>
        <button data-lobby="garage">${icon("buggy")}<span data-copy="garage">GARAGE</span></button>
        <button data-lobby="farm">${icon("sow")}<span data-copy="farm">FARM</span></button>
        <button data-lobby="inventory">${icon("backpack")}<span data-copy="inventory">INVENTORY</span></button>
        <button data-lobby="journal">${icon("journal")}<span data-copy="quests">QUESTS</span></button>
        <button data-lobby="settings">${icon("settings")}<span data-copy="settings">SETTINGS</span></button>
      </nav>
      <p class="lobby-art-note" data-copy="artNote">LOBBY ARTWORK · IN-GAME VISUALS DIFFER</p>
    </div>`;
  // Unbundled development can run without Vite's compile-time revision.
  const revision = typeof __GAME_REVISION__ === "undefined" ? "source" : __GAME_REVISION__;
  const build = document.createElement("small");
  build.className = "lobby-build";
  build.textContent = `BUILD ${revision}`;
  build.setAttribute("aria-label", `Game build ${revision}`);
  el.querySelector(".lobby-art-note").append(document.createTextNode(" · "), build);
  document.body.append(el);
  const copy = {
    en: { player:"YOUR ADVENTURE", world:"TELUGU STATES", community:"COMMUNITY", kicker:"YOUR WORLD AWAITS", home:"MY HOUSE", acre:"YOUR ACRE", play:"ENTER WORLD", character:"CHARACTER", garage:"GARAGE", farm:"FARM", inventory:"INVENTORY", quests:"QUESTS", settings:"SETTINGS", artNote:"LOBBY ARTWORK · IN-GAME VISUALS DIFFER" },
    te: { player:"మీ ప్రయాణం", world:"తెలుగు రాష్ట్రాలు", community:"కమ్యూనిటీ", kicker:"మీ ప్రపంచం సిద్ధంగా ఉంది", home:"నా ఇల్లు", acre:"నా ఎకరం", play:"ప్రపంచంలోకి", character:"పాత్ర", garage:"గ్యారేజ్", farm:"వ్యవసాయం", inventory:"వస్తువులు", quests:"పనులు", settings:"అమరికలు", artNote:"లాబీ చిత్రం · గేమ్ దృశ్యాలు భిన్నంగా ఉంటాయి" },
  };
  function translate() { const dict = copy[document.documentElement.lang === "te" ? "te" : "en"]; for (const n of el.querySelectorAll("[data-copy]")) { if (n.dataset.copy === "artNote") n.firstChild.textContent = dict.artNote; else n.textContent = dict[n.dataset.copy]; } }
  const back = document.createElement("button");
  back.type = "button";
  back.className = "lobby-return";
  back.textContent = "← GAME LOBBY";
  back.hidden = true;
  document.body.append(back);
  back.addEventListener("click", () => { back.hidden = true; show(); });
  function show() {
    back.hidden = true; el.hidden = false; document.body.classList.add("lobby-active"); translate();
    try {
      const selected = JSON.parse(localStorage.getItem("atlas-field-v5") || "{}").skin;
      const image = el.querySelector(".lobby-player img");
      image.src = url(/^char_[mf]_[a-z]+$/.test(selected || "") ? `assets/icons/${selected}.png` : "art/real-male-preview.png");
    } catch { /* The default portrait is sufficient when storage is unavailable. */ }
  }
  function hide() { el.hidden = true; document.body.classList.remove("lobby-active"); }
  if (!location.hash.startsWith("#/")) show(); else hide();
  window.addEventListener("languagechange-atlas", translate);
  window.addEventListener("atlas:return-lobby", show);
  let ready = false, busy = false;
  window.addEventListener("hashchange", () => {
    if (location.hash.startsWith("#/")) {
      back.hidden = true;
      if (!busy) hide();
    }
  });
  const status = el.querySelector(".lobby-status");
  async function launch(tab) {
    if (busy) return;
    if (!ready) { status.textContent = document.documentElement.lang === "te" ? "సిద్ధమవుతోంది…" : "Getting the game ready…"; return; }
    busy = true;
    el.classList.add("loading");
    status.textContent = document.documentElement.lang === "te" ? "ప్రపంచం సిద్ధమవుతోంది…" : "Preparing your world…";
    if (tab === "home") {
      document.querySelector("#go-saved-home").click();
    } else {
      const target = "#/at/14.2184118,78.4068883";
      if (location.hash === target) window.dispatchEvent(new Event("hashchange"));
      else location.hash = target;
    }
    const deadline = Date.now() + 120000;
    while (Date.now() < deadline) {
      if (window.__atlasMapFallback) break;
      if (window.atlasWalk?.snapshot?.()?.ready && window.__gameUI && !document.querySelector("#world")?.hidden) {
        window.__gameUI.dismissTitle();
        hide();
        if (["farm", "garage", "inventory", "journal", "character"].includes(tab)) setTimeout(() => window.__gameUI?.openScreen(tab), 450);
        if (tab === "settings") setTimeout(() => document.querySelector("#world-menu")?.click(), 450);
        status.textContent = ""; el.classList.remove("loading"); busy = false; return;
      }
      await new Promise(r => setTimeout(r, 250));
    }
    status.textContent = document.documentElement.lang === "te" ? "ప్రపంచాన్ని తెరవలేకపోయాం. మళ్లీ ప్రయత్నించండి." : "Could not load the world. Please try again.";
    el.classList.remove("loading"); busy = false;
  }
  el.addEventListener("click", e => {
    const action = e.target.closest("[data-lobby]")?.dataset.lobby;
    if (!action) return;
    if (action === "language") { document.querySelector("[data-lang]")?.click(); return; }
    if (action === "community") { hide(); back.hidden = false; document.querySelector("#public-home")?.scrollIntoView(); return; }
    if (action === "home") {
      if (ready && !document.querySelector("#saved-home-box")?.hidden) { launch("home"); return; }
      if (!ready) { status.textContent = "Getting the game ready…"; return; }
      hide(); back.hidden = false; document.querySelector("#find-card-section")?.scrollIntoView(); document.querySelector("#hero-find-btn")?.click(); return;
    }
    launch(action === "play" ? null : action);
  });
  return { ready() { ready = true; }, show };
}
