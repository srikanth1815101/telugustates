// Front door to the game. The community atlas remains accessible, but is not
// the default experience. Deep links continue to enter their requested world.
import { url } from "./grid.js";

export function createLobby() {
  if (!document.querySelector("#public-home")) return { ready() {} };
  const el = document.createElement("main");
  el.id = "game-lobby";
  el.setAttribute("aria-label", "Telugu States game lobby");
  el.innerHTML = `
    <div class="lobby-scene" aria-hidden="true"></div><div class="lobby-shade" aria-hidden="true"></div>
    <header class="lobby-top"><div class="lobby-brand"><img src="${url("art/logo-128.png")}" alt=""><div><strong>TELUGU<br>STATES</strong><small>AN OPEN WORLD</small></div></div>
      <div class="lobby-top-actions"><button data-lobby="language" aria-label="Switch language">EN / తెలుగు</button><button data-lobby="community" data-copy="community">COMMUNITY</button></div></header>
    <div class="lobby-content"><div class="lobby-intro"><span class="lobby-kicker" data-copy="kicker">YOUR WORLD AWAITS</span><h1 data-copy="heading">MAKE YOUR<br><em>OWN WAY.</em></h1><p data-copy="intro">Explore, build a farm, and find your place in a living Telugu world.</p></div>
      <section class="lobby-activities" aria-label="Activities"><button class="activity farm" data-lobby="farm"><img src="${url("assets/icons/crop_paddy.png")}" alt=""><span><small data-copy="activity">ACTIVITIES</small><strong data-copy="farm">FARM</strong><i data-copy="farmSub">Grow your fields</i></span><b>↗</b></button>
      <button class="activity garage" data-lobby="garage"><svg aria-hidden="true"><use href="${url("icons/sprite.svg")}#ico-buggy"></use></svg><span><small data-copy="vehicle">VEHICLE</small><strong data-copy="garage">GARAGE</strong><i data-copy="garageSub">Find your car</i></span><b>↗</b></button></section>
      <div class="lobby-bottom"><div class="lobby-location"><span class="lobby-dot"></span><div><small data-copy="destination">DESTINATION</small><strong data-copy="world">TELUGU STATES</strong></div><span data-copy="exploreSub">Open world · Solo</span></div>
      <button class="lobby-play" data-lobby="play"><span><small data-copy="begin">YOUR ADVENTURE</small><strong data-copy="play">ENTER WORLD</strong></span><b>▶</b></button>
      <button class="lobby-home" data-lobby="home" data-copy="home">MY HOME &amp; ACRE →</button></div>
      <p class="lobby-status" role="status" aria-live="polite"></p><p class="lobby-art-note" data-copy="artNote">LOBBY ARTWORK · IN-GAME VEHICLE MAY DIFFER</p></div>`;
  // Unbundled development can run without Vite's compile-time revision.
  const revision = typeof __GAME_REVISION__ === "undefined" ? "source" : __GAME_REVISION__;
  const build = document.createElement("small");
  build.className = "lobby-build";
  build.textContent = `BUILD ${revision}`;
  build.setAttribute("aria-label", `Game build ${revision}`);
  el.querySelector(".lobby-art-note").append(document.createTextNode(" · "), build);
  document.body.append(el);
  const copy = {
    en: {community:"COMMUNITY",kicker:"YOUR WORLD AWAITS",heading:"MAKE YOUR<br><em>OWN WAY.</em>",intro:"Explore, build a farm, and find your place in a living Telugu world.",activity:"ACTIVITIES",farm:"FARM",farmSub:"Grow your fields",vehicle:"VEHICLE",garage:"GARAGE",garageSub:"Find your car",destination:"DESTINATION",world:"TELUGU STATES",exploreSub:"Open world · Solo",begin:"YOUR ADVENTURE",play:"ENTER WORLD",home:"MY HOME & ACRE →",artNote:"LOBBY ARTWORK · IN-GAME VEHICLE MAY DIFFER"},
    te: {community:"కమ్యూనిటీ",kicker:"మీ ప్రపంచం సిద్ధంగా ఉంది",heading:"మీ దారి<br><em>మీరే సృష్టించండి.</em>",intro:"అన్వేషించండి, వ్యవసాయం చేయండి, తెలుగు ప్రపంచంలో మీ స్థానం కనుగొనండి.",activity:"కార్యకలాపాలు",farm:"వ్యవసాయం",farmSub:"పంటలు పండించండి",vehicle:"వాహనం",garage:"గ్యారేజ్",garageSub:"మీ కారును కనుగొనండి",destination:"గమ్యం",world:"తెలుగు రాష్ట్రాలు",exploreSub:"ప్రపంచం · ఒంటరిగా",begin:"మీ ప్రయాణం",play:"ప్రపంచంలోకి",home:"నా ఇల్లు & ఎకరం →",artNote:"లాబీ చిత్రం · గేమ్ వాహనం భిన్నంగా ఉండవచ్చు"},
  };
  function translate() { const dict = copy[document.documentElement.lang === "te" ? "te" : "en"]; for (const n of el.querySelectorAll("[data-copy]")) { if (n.dataset.copy === "heading") n.innerHTML = dict.heading; else if (n.dataset.copy === "artNote") { n.firstChild.textContent = dict.artNote; } else n.textContent = dict[n.dataset.copy]; } }
  const back = document.createElement("button");
  back.type = "button";
  back.className = "lobby-return";
  back.textContent = "← GAME LOBBY";
  back.hidden = true;
  document.body.append(back);
  back.addEventListener("click", () => { back.hidden = true; show(); });
  function show() { back.hidden = true; el.hidden = false; document.body.classList.add("lobby-active"); translate(); }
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
        if (tab === "farm" || tab === "garage") setTimeout(() => window.__gameUI?.openScreen(tab), 450);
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
    launch(action === "farm" || action === "garage" ? action : null);
  });
  return { ready() { ready = true; }, show };
}
