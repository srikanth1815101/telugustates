// Front door and automatic world loading. Deep links still go directly to
// their requested destination; the home page shows an illustrated loader.
import { url } from "./grid.js";

export function createLobby() {
  if (!document.querySelector("#public-home")) return { ready() {} };
  const icon = id => `<svg aria-hidden="true"><use href="${url("icons/sprite.svg")}#ico-${id}"></use></svg>`;
  const el = document.createElement("main");
  el.id = "game-lobby";
  el.setAttribute("aria-label", "Telugu States game lobby");
  el.innerHTML = `
    <div class="lobby-scene" aria-hidden="true"></div><div class="lobby-shade" aria-hidden="true"></div>
    <div class="lobby-main">
      <header class="lobby-top">
        <button class="lobby-player" data-lobby="character"><img class="lobby-avatar-icon" src="${url("art/real-male-preview.png")}" alt=""><span><b data-copy="player">YOUR ADVENTURE</b><small data-copy="world">TELUGU STATES</small></span></button>
        <div class="lobby-top-actions"><button class="lobby-wallet" data-lobby="inventory" aria-label="Open inventory and view your rupees">${icon("rupee")}<b>—</b></button><div class="lobby-resources" aria-label="Inventory resources"><span title="Food">${icon("wheat")}<b data-resource="food">0</b></span><span title="Water">${icon("water")}<b data-resource="water">0</b></span><span title="Gold">${icon("coins")}<b data-resource="gold">0</b></span></div><button data-lobby="community" aria-label="Community atlas">${icon("map")}<span data-copy="community">COMMUNITY</span></button><button data-lobby="language" aria-label="Switch language">${icon("language")}<span>EN / తెలుగు</span></button></div>
      </header>
      <div class="lobby-character" aria-hidden="true"><img src="${url("art/real-male-preview.png")}" alt=""></div>
      <div class="lobby-brand"><img src="${url("art/logo-128.png")}" alt=""><h1>TELUGU <em>STATES</em></h1><small data-copy="kicker">YOUR WORLD AWAITS</small></div>
      <aside class="lobby-side" aria-label="Your world">
        <button class="lobby-card" data-lobby="home">${icon("home")}<span><strong data-copy="home">MY HOUSE</strong><small data-copy="acre">YOUR ACRE</small></span>${icon("next")}</button>
        <button class="lobby-card" data-lobby="community">${icon("map")}<span><strong data-copy="district">WORLD MAP</strong><small data-copy="explore">Explore the states</small></span>${icon("next")}</button>
        <button class="lobby-card" data-lobby="journal">${icon("journal")}<span><strong data-copy="quests">QUESTS</strong><small data-copy="questHint">See your adventures</small></span>${icon("next")}</button>
      </aside>
      <div class="lobby-play-area"><button class="lobby-play" data-lobby="play">${icon("play")}<span data-copy="play">PLAY</span></button><p class="lobby-status" role="status" aria-live="polite"></p></div>
      <nav class="lobby-nav" aria-label="Game tabs">
        <button data-lobby="character">${icon("walk")}<span class="lobby-nav-copy"><b data-copy="character">CHARACTER</b><small data-copy="characterSub">Character & outfits</small></span></button>
        <button data-lobby="garage">${icon("buggy")}<span class="lobby-nav-copy"><b data-copy="garage">GARAGE</b><small data-copy="garageSub">Vehicles & upgrades</small></span></button>
        <button data-lobby="farm">${icon("sow")}<span class="lobby-nav-copy"><b data-copy="farm">FARM</b><small data-copy="farmSub">Your acre & crops</small></span></button>
        <button data-lobby="community">${icon("map")}<span class="lobby-nav-copy"><b data-copy="map">MAP</b><small data-copy="mapSub">Explore the states</small></span></button>
        <button data-lobby="inventory">${icon("backpack")}<span class="lobby-nav-copy"><b data-copy="inventory">INVENTORY</b><small data-copy="inventorySub">Items & resources</small></span></button>
        <button data-lobby="home">${icon("home")}<span class="lobby-nav-copy"><b data-copy="houseNav">HOUSE</b><small data-copy="houseNavSub">Build & customize</small></span></button>
        <button data-lobby="settings">${icon("settings")}<span class="lobby-nav-copy"><b data-copy="settings">SETTINGS</b><small data-copy="settingsSub">Graphics & controls</small></span></button>
      </nav>
      <p class="lobby-art-note" data-copy="artNote">LOBBY ARTWORK · IN-GAME VISUALS DIFFER</p>
    </div>
    <section class="lobby-loading" aria-label="Loading game" role="status">
      <div class="loading-brand"><img src="${url("art/logo-128.png")}" alt=""><h1>Telugu <em>States</em></h1><p data-copy="kicker">YOUR WORLD AWAITS</p></div>
      <div class="loading-bottom"><strong class="loading-sign" data-copy="loading">LOADING</strong><div class="loading-track" role="progressbar" aria-label="Loading game" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i><b class="loading-percent">0%</b></div><p class="loading-message">Preparing your world…</p><button type="button" class="loading-retry" hidden>Retry loading</button><button type="button" class="loading-atlas" hidden>Open community atlas</button></div>
    </section>`;
  const revision = typeof __GAME_REVISION__ === "undefined" ? "source" : __GAME_REVISION__;
  const build = document.createElement("small");
  build.className = "lobby-build"; build.textContent = `BUILD ${revision}`;
  build.setAttribute("aria-label", `Game build ${revision}`);
  el.querySelector(".lobby-art-note").append(document.createTextNode(" · "), build);
  document.body.append(el);
  const copy = {
    en: {loading:"LOADING",player:"YOUR ADVENTURE",world:"TELUGU STATES",community:"COMMUNITY",kicker:"YOUR WORLD AWAITS",home:"MY HOUSE",acre:"YOUR ACRE",district:"WORLD MAP",explore:"Explore the states",play:"PLAY",character:"CHARACTER",garage:"GARAGE",farm:"FARM",map:"MAP",inventory:"INVENTORY",quests:"QUESTS",questHint:"See your adventures",settings:"SETTINGS",houseNav:"HOUSE",houseNavSub:"Build & customize",characterSub:"Character & outfits",garageSub:"Vehicles & upgrades",farmSub:"Your acre & crops",mapSub:"Explore the states",inventorySub:"Items & resources",questsSub:"Your adventures",settingsSub:"Graphics & controls",artNote:"LOBBY ARTWORK · IN-GAME VISUALS DIFFER"},
    te: {loading:"లోడ్ అవుతోంది",player:"మీ ప్రయాణం",world:"తెలుగు రాష్ట్రాలు",community:"కమ్యూనిటీ",kicker:"మీ ప్రపంచం సిద్ధంగా ఉంది",home:"నా ఇల్లు",acre:"నా ఎకరం",district:"ప్రపంచ పటం",explore:"రాష్ట్రాలను అన్వేషించండి",play:"ఆడండి",character:"పాత్ర",garage:"గ్యారేజ్",farm:"వ్యవసాయం",map:"పటం",inventory:"వస్తువులు",quests:"పనులు",questHint:"మీ ప్రయాణం చూడండి",settings:"అమరికలు",houseNav:"ఇల్లు",houseNavSub:"ఇంటి అలంకరణ",characterSub:"పాత్ర మరియు దుస్తులు",garageSub:"వాహనాలు మరియు మెరుగుదలలు",farmSub:"ఎకరం మరియు పంటలు",mapSub:"రాష్ట్రాలను చూడండి",inventorySub:"వస్తువులు మరియు వనరులు",questsSub:"మీ ప్రయాణం",settingsSub:"గ్రాఫిక్స్ మరియు నియంత్రణలు",artNote:"లాబీ చిత్రం · గేమ్ దృశ్యాలు భిన్నంగా ఉంటాయి"},
  };
  function translate() { const dict=copy[document.documentElement.lang === "te" ? "te" : "en"]; for (const n of el.querySelectorAll("[data-copy]")) { if(n.dataset.copy === "artNote") n.firstChild.textContent=dict.artNote; else n.textContent=dict[n.dataset.copy]; } }
  const back = document.createElement("button");
  back.type="button"; back.className="lobby-return"; back.textContent="← GAME LOBBY"; back.hidden=true;
  document.body.append(back);
  back.addEventListener("click", show);
  let disposeLobbyAvatar = null, lobbyAvatarVersion = 0, lobbyAvatarTimer = null;
  function clearLobbyAvatar() {
    lobbyAvatarVersion++;
    clearTimeout(lobbyAvatarTimer);
    disposeLobbyAvatar?.(); disposeLobbyAvatar = null;
    el.querySelector(".lobby-character img")?.removeAttribute("hidden");
  }
  function renderLobbyAvatar() {
    clearLobbyAvatar();
    const version = lobbyAvatarVersion, container = el.querySelector(".lobby-character");
    let tries = 0;
    const attempt = () => {
      if (version !== lobbyAvatarVersion || el.hidden || el.classList.contains("booting")) return;
      const source = window.atlasLife?.getAvatarPreviewRoot?.();
      if (!source) { if (++tries < 240) lobbyAvatarTimer = setTimeout(attempt, 250); return; }
      import("./avatar-preview.js").then(({makeAvatarPreview}) => {
        if (version !== lobbyAvatarVersion || el.hidden) return;
        disposeLobbyAvatar = makeAvatarPreview(container, source, window.atlasLife?.getAppearance?.());
        container.querySelector("img")?.setAttribute("hidden", "");
      }).catch(error => console.warn("[lobby avatar preview]", error));
    };
    attempt();
  }
  function show() {
    back.hidden=true; el.hidden=false; document.body.classList.add("lobby-active"); translate();
    try {
      const selected=JSON.parse(localStorage.getItem("atlas-field-v5") || "{}").skin;
      const src=url(/^char_[mf]_[a-z]+$/.test(selected || "") ? `assets/icons/${selected}.png` : "art/real-male-preview.png");
      el.querySelector(".lobby-avatar-icon").src=src;
      el.querySelector(".lobby-character img").src=src;
    } catch {}
    if (!el.classList.contains("booting")) renderLobbyAvatar();
    const life = window.atlasLife;
    if (life?.ready) Promise.resolve(life.ready()).then(() => {
      const balance = life.economy?.rupees?.();
      if (Number.isFinite(balance)) el.querySelector(".lobby-wallet b").textContent = String(balance);
      const food = ["paddy","rice","ragi","chilli","vegetable","carp","rohu","catla","eel","prawn","milk","egg"].reduce((n,k)=>n+(life.inventory?.count(k)||0),0);
      for (const [kind, value] of Object.entries({food, water: life.inventory?.count("water")||0, gold: life.inventory?.count("gold")||0})) el.querySelector(`[data-resource="${kind}"]`).textContent=String(value);
    }).catch(() => {});
  }
  function hide() { clearLobbyAvatar(); el.hidden=true; document.body.classList.remove("lobby-active"); }
  const initialHome = !location.hash.startsWith("#/") && !/[?&]perf=1(?:&|$)/.test(location.search);
  if (initialHome) { el.classList.add("booting"); show(); } else hide();
  // Switch overlays before revealing the document, including on slow devices.
  document.querySelector("#initial-splash")?.remove();
  document.body.classList.remove("game-starting");
  window.addEventListener("languagechange-atlas", translate);
  window.addEventListener("atlas:return-lobby", () => { el.classList.remove("booting"); show(); });
  let ready=false, busy=false, booted=false;
  const progress = (value, message, telugu) => {
    const track=loading.querySelector(".loading-track");
    track.setAttribute("aria-valuenow", String(value));
    track.querySelector("i").style.width=`${value}%`;
    track.querySelector(".loading-percent").textContent=`${value}%`;
    loading.querySelector(".loading-message").textContent=document.documentElement.lang === "te" ? telugu : message;
  };
  window.addEventListener("hashchange", () => { if (location.hash.startsWith("#/") && !busy) { back.hidden=true; hide(); } });
  const status=el.querySelector(".lobby-status"), loading=el.querySelector(".lobby-loading");
  async function launch(tab, boot=false) {
    if (busy) return;
    if (!ready) { status.textContent="Getting the game ready…"; return; }
    busy=true;
    if (boot) {
      el.classList.add("booting");
      loading.querySelector(".loading-message").textContent=document.documentElement.lang === "te" ? "మీ ప్రపంచం సిద్ధమవుతోంది…" : "Loading your world…";
      loading.querySelector(".loading-retry").hidden=true;
      loading.querySelector(".loading-atlas").hidden=true;
      progress(25, "Preparing the world…", "ప్రపంచాన్ని సిద్ధం చేస్తున్నాం…");
      loading.classList.remove("loaded");
    } else {
      el.classList.add("loading");
      status.textContent=document.documentElement.lang === "te" ? "ప్రపంచం సిద్ధమవుతోంది…" : "Preparing your world…";
    }
    if (!booted || document.querySelector("#world")?.hidden) {
      const target=await window.__atlasInitialRoute?.() || "#/at/14.2184118,78.4068883";
      if (boot) progress(40, "Loading your starting location…", "మీ ప్రారంభ స్థలాన్ని లోడ్ చేస్తున్నాం…");
      if (location.hash === target) window.dispatchEvent(new Event("hashchange")); else location.hash=target;
    }
    const deadline=Date.now()+120000;
    while (Date.now()<deadline) {
      if (window.__atlasMapFallback) break;
      if (window.atlasWalk?.snapshot?.()?.ready && window.__gameUI && !document.querySelector("#world")?.hidden) {
        window.__gameUI.dismissTitle();
        if (boot) {
          progress(70, "Loading game assets and saved data…", "గేమ్ మరియు సేవ్ చేసిన వివరాలను లోడ్ చేస్తున్నాం…");
          try {
            await Promise.race([
              Promise.all([window.atlasLife.ready(), window.atlasLife.assetsReady]),
              new Promise((_, reject) => setTimeout(() => reject(new Error("Loading assets timed out")), 120000)),
            ]);
          } catch (error) { console.warn("[startup]", error); break; }
          // Keep the internal route out of the home URL; the world remembers
          // it when saving positions, and reloads restore the saved bookmark.
          history.replaceState(null, "", location.pathname + location.search);
          progress(100, "Your world is ready", "మీ ప్రపంచం సిద్ధంగా ఉంది");
          loading.classList.add("loaded");
          el.classList.remove("booting");
          show();
        } else {
          hide();
          if (["farm","garage","inventory","journal","character","house"].includes(tab)) setTimeout(() => window.__gameUI?.openScreen(tab),450);
          if (tab === "settings") setTimeout(() => document.querySelector("#world-menu")?.click(),450);
          status.textContent=""; el.classList.remove("loading");
        }
        booted=true; busy=false; return;
      }
      await new Promise(r=>setTimeout(r,250));
    }
    if (boot) {
      loading.querySelector(".loading-message").textContent=document.documentElement.lang === "te" ? "ప్రపంచాన్ని తెరవలేకపోయాం. మళ్లీ ప్రయత్నించండి." : "The world could not be loaded. Please try again.";
      loading.querySelector(".loading-retry").hidden=false;
      loading.querySelector(".loading-atlas").hidden=false;
    } else { status.textContent="Could not load the world. Please try again."; el.classList.remove("loading"); }
    busy=false;
  }
  loading.querySelector(".loading-retry").addEventListener("click",()=>{ if (window.__atlasMapFallback) location.reload(); else launch(null,true); });
  loading.querySelector(".loading-atlas").addEventListener("click",()=>{el.classList.remove("booting");hide();back.hidden=false;document.querySelector("#public-home")?.scrollIntoView();});
  el.addEventListener("click", e => {
    const action=e.target.closest("[data-lobby]")?.dataset.lobby;
    if (!action) return;
    if(action==="language") {document.querySelector("[data-lang]")?.click();return;}
    if(action==="community") {
      if (!document.querySelector("#world")?.hidden) document.querySelector("#leave-world")?.click();
      hide();back.hidden=false;document.querySelector("#public-home")?.scrollIntoView();return;
    }
    if(action==="home") { launch("house"); return; }
    launch(action==="play" ? null : action);
  });
  return {
    ready() { ready=true; if(initialHome) launch(null,true); },
    fail() {
      show(); el.classList.add("booting");
      loading.querySelector(".loading-message").textContent="The game could not be loaded. Please reload the page.";
      const retry=loading.querySelector(".loading-retry");
      retry.hidden=false;
      retry.onclick=()=>location.reload();
    },
    show,
  };
}
