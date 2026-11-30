#!/usr/bin/env node
// Browser integration: lobby -> real world -> farm and garage, plus atlas access.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { existsSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
const root = resolve('Hugo-Project/public');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.wasm':'application/wasm','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{try{const path=decodeURIComponent(new URL(req.url,'http://x').pathname);let f=resolve(root,'.'+path);if(f!==root&&!f.startsWith(root+'/'))return res.writeHead(403).end();if(existsSync(f)&&statSync(f).isDirectory())f=join(f,'index.html');const bytes=await readFile(f);res.writeHead(200,{'Content-Type':types[extname(f)]||'application/octet-stream','Cache-Control':'no-store'});res.end(bytes)}catch{res.writeHead(404).end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base=`http://127.0.0.1:${server.address().port}`;
let browserEnv = process.env;
try {
 const libDir='/tmp/atlas-al2023-lib';
 if(!existsSync(join(libDir,'libnss3.so'))) {
   const {brotliDecompressSync}=await import('node:zlib');
   const {writeFile}=await import('node:fs/promises');
   const {spawnSync}=await import('node:child_process');
   await mkdir(libDir,{recursive:true});
   await writeFile('/tmp/atlas-al2023.tar',brotliDecompressSync(await readFile(resolve('node_modules/@sparticuz/chromium/bin/al2023.tar.br'))));
   const r=spawnSync('tar',['-xf','/tmp/atlas-al2023.tar','-C',libDir,'--strip-components=1','lib']);
   if(r.status!==0) throw new Error('Cannot extract chromium libraries');
 }
 browserEnv={...process.env,LD_LIBRARY_PATH:libDir};
} catch { /* Use system libraries if the Lambda bundle is unavailable. */ }
const browser=await puppeteer.launch({args:chromium.args,executablePath:await chromium.executablePath(),headless:'shell',env:browserEnv});
try {
 const page=await browser.newPage();
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.setUserAgent('Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36');
 await page.setViewport({width:412,height:915,isMobile:true,hasTouch:true,deviceScaleFactor:2});
 await page.evaluateOnNewDocument(() => {
   window.__atlasPreviewDiagnostics = true;
   window.__startupFrames = [];
   const sample = () => {
     const home = document.querySelector('#public-home');
     if (home) {
       const top = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
       const overlay = top?.closest('#initial-splash, #game-lobby');
       window.__startupFrames.push({overlay: overlay?.id || null, hash: location.hash});
       const lobby = document.querySelector('#game-lobby');
       if (lobby && !lobby.hidden && !lobby.classList.contains('booting')) return;
     }
     requestAnimationFrame(sample);
   };
   requestAnimationFrame(sample);
 });
 await page.goto(base,{waitUntil:'domcontentloaded',timeout:60000});
 await page.waitForSelector('#game-lobby.booting:not([hidden])');
 await page.waitForSelector('#game-lobby:not(.booting):not([hidden])',{timeout:180000});
 const frames = await page.evaluate(()=>window.__startupFrames);
 assert.ok(frames.length && frames.every(f=>f.overlay), `community page exposed during startup: ${JSON.stringify(frames.filter(f=>!f.overlay).slice(0,5))}`);
 assert.ok(await page.evaluate(()=>window.atlasWalk?.snapshot()?.ready),'world should load without a click');
 await page.waitForSelector('.lobby-character canvas',{timeout:60000});
 await page.waitForFunction(()=>Number(document.querySelector('.lobby-character canvas')?.dataset.previewCoverage)>.02,{timeout:30000});
 const previewSize = await page.$eval('.lobby-character canvas', c => ({css:[c.clientWidth,c.clientHeight], pixels:[c.width,c.height]}));
 assert.ok(previewSize.css[0] > 50 && previewSize.css[1] > 100 && previewSize.pixels[0] >= previewSize.css[0]*1.9 && previewSize.pixels[1] >= previewSize.css[1]*1.9, `lobby model must render at device resolution: ${JSON.stringify(previewSize)}`);
 assert.equal(await page.evaluate(()=>location.hash),'','preload must not turn a home reload into a deep link');
 assert.match(await page.$eval('.lobby-build',e=>e.textContent), /^BUILD (?:[a-f0-9]{7,12}|unknown|source)(?:\+changes)?$/i);
 await page.waitForFunction(()=>document.querySelector('#district-grid')?.children.length>0,{timeout:120000});
 await mkdir('docs/audit',{recursive:true});
 await page.screenshot({path:'docs/audit/11-lobby-412x915.png'});
 for (const [width,height] of [[360,800],[800,360]]) {
   await page.setViewport({width,height,isMobile:true,hasTouch:true,deviceScaleFactor:1});
   const layout = await page.evaluate(()=>{
     const lobby=document.querySelector('#game-lobby');
     return [...lobby.querySelectorAll('[data-lobby]')].map(e=>{
       const r=e.getBoundingClientRect(), hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
       return {action:e.dataset.lobby,inside:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,hit:e.contains(hit)||hit===e};
     });
   });
   assert.ok(layout.every(x=>x.inside && x.hit),`${width}x${height} lobby controls: ${JSON.stringify(layout)}`);
   if(width===800) await page.screenshot({path:'docs/audit/14-lobby-800x360.png'});
 }
 await page.setViewport({width:412,height:915,isMobile:true,hasTouch:true,deviceScaleFactor:1});
 assert.equal(await page.$eval('#game-lobby [data-lobby=play]',e=>e.textContent.includes('PLAY')),true);
 await page.click('[data-lobby=language]');
 assert.equal(await page.evaluate(()=>document.documentElement.lang),'te');
 assert.ok(await page.$('.lobby-build'), 'build identifier disappears after language switch');
 await page.click('[data-lobby=language]');
 assert.equal(await page.evaluate(()=>document.documentElement.lang),'en');
 await page.click('[data-lobby=farm]');
 await page.waitForFunction(()=>document.querySelector('#game-lobby').hidden && !document.querySelector('#game-screens')?.hidden && document.querySelector('[data-find-acre]'),{timeout:180000});
 await page.screenshot({path:'docs/audit/12-farm-412x915.png'});
 assert.equal(await page.evaluate(()=>window.atlasLife.canFarm),false,'guest should not enter farming mode');
 await page.click('#gs-close');
 assert.equal(await page.$eval('#hotbar',e=>getComputedStyle(e).display),'none','farm hotbar visible outside farming mode');
 assert.equal(await page.$eval('#farm-toggle',e=>e.hidden),true,'guest farm toggle visible');
 await page.click('#world-lobby');
 await page.waitForSelector('#game-lobby:not([hidden])');
 await page.click('[data-lobby=play]');
 await page.waitForFunction(()=>document.querySelector('#game-lobby').hidden,{timeout:30000});
 assert.equal(await page.$eval('#world',e=>e.hidden),false,'world should stay open when returning from the lobby');
 await page.evaluate(()=>window.atlasLife.inventory.add('paddy',3));
 await page.evaluate(()=>window.__gameUI.openScreen('inventory'));
 assert.ok(await page.$eval('.gs-slot',e=>e.textContent.includes('paddy') && e.textContent.includes('3')),'inventory must show saved item names and counts');
 await page.click('#gs-close');
 await page.evaluate(()=>{window.atlasLife.inventory.add('water',2);window.atlasLife.inventory.add('gold',4)});
 await page.waitForFunction(()=>document.querySelector('#hud-food b')?.textContent==='3' && document.querySelector('#hud-water b')?.textContent==='2' && document.querySelector('#hud-gold b')?.textContent==='4',{timeout:10000});
 console.log('PASS unbound player does not see farm controls');
 await page.evaluate(()=>window.__gameUI.openScreen('market'));
 await page.waitForSelector('.gs-o-txt b');
 const marketContrast=await page.evaluate(()=>{
   const fg=getComputedStyle(document.querySelector('.gs-o-txt b')).color.match(/\d+/g).map(Number);
   const bg=getComputedStyle(document.querySelector('.gs-offer')).backgroundColor.match(/\d+/g).map(Number);
   const lum=c=>c.slice(0,3).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0);
   const a=lum(fg),b=lum(bg);return {fg,bg,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
 });
 assert.ok(marketContrast.ratio>=4.5,`market text contrast ${JSON.stringify(marketContrast)}`);
 await page.waitForFunction(()=>window.__avatarSkins?.id==='real_male' && window.__avatarSkins.visible,{timeout:60000});
 assert.equal(await page.evaluate(()=>window.atlasLife.getAvatar().skin),'real_male','new players should start with the animated male character');
 assert.equal(await page.evaluate(()=>window.__avatarSkins.appearanceRoot.getObjectByName('player_LOD0')?.visible),true,'world must use the full-detail male model');
 assert.equal(await page.evaluate(()=>window.__avatarSkins.appearanceRoot.getObjectByName('player_LOD1')?.visible),false,'lower-detail male model must not be drawn on top');
 assert.equal(await page.evaluate(()=>window.__avatarSkins.playAction()),true,'realistic male interaction animation missing');
 await page.evaluate(async()=>{await Promise.all([window.atlasLife.setAvatar('char_f_worker'),window.atlasLife.setAvatar('char_m_farmer')]);});
 await page.waitForFunction(()=>window.__avatarSkins?.id==='char_m_farmer' && window.__avatarSkins.visible,{timeout:60000});
 assert.equal(await page.evaluate(()=>window.atlasLife.getAvatar().skin),'char_m_farmer','latest skin selection lost');
 await page.evaluate(()=>window.__gameUI.openScreen('garage'));
 await page.waitForSelector('[data-find-home]');
 await page.waitForSelector('.garage-stage canvas',{timeout:60000});
 const tabLayout = await page.evaluate(()=>[...document.querySelectorAll('.gs-tabs button')].map(b=>({text:b.textContent.trim(),fits:b.scrollHeight<=b.clientHeight+1})));
 assert.ok(tabLayout.every(b=>b.fits), `game tab labels are clipped: ${JSON.stringify(tabLayout)}`);
 const cardStatusVisible=await page.evaluate(()=>{const panel=document.querySelector('.garage-options').getBoundingClientRect();const label=document.querySelector('.garage-options button small').getBoundingClientRect();return label.height>0 && label.top>=panel.top && label.bottom<=panel.bottom;});
 assert.ok(cardStatusVisible,'vehicle ownership/price is clipped in the portrait carousel');

 await page.waitForFunction(()=>Number(document.querySelector('.garage-stage canvas')?.dataset.previewCoverage)>.02,{timeout:30000});
 const garageLayout = await page.evaluate(()=>{
   const stage=document.querySelector('.garage-stage').getBoundingClientRect();
   const canvas=document.querySelector('.garage-stage canvas').getBoundingClientRect();
   const list=document.querySelector('.garage-list').getBoundingClientRect();
   return {contained:canvas.top>=stage.top-1 && canvas.bottom<=stage.bottom+1, separated:canvas.top>=list.bottom-1};
 });
 assert.ok(garageLayout.contained && garageLayout.separated, `garage preview overlaps controls: ${JSON.stringify(garageLayout)}`);
 await page.screenshot({path:'docs/audit/13-garage-412x915.png'});
 assert.equal(await page.$('[data-ride]'),null,'garage should not sell vehicles');
 assert.equal(await page.$('[data-refuel]'),null,'guest should not have a tank');
 await page.setViewport({width:800,height:360,isMobile:true,hasTouch:true,deviceScaleFactor:1});
 await page.waitForFunction(()=>{const c=document.querySelector('.garage-stage canvas');return c && Math.abs(c.width-c.clientWidth)<3 && Math.abs(c.height-c.clientHeight)<3 && Number(c.dataset.previewCoverage)>.02},{timeout:30000});
 const landscapeGarage = await page.evaluate(()=>{
   const stage=document.querySelector('.garage-stage').getBoundingClientRect();
   const options=document.querySelector('.garage-options').getBoundingClientRect();
   const filters=document.querySelector('.garage-categories').getBoundingClientRect();
   const details=document.querySelector('.garage-details').getBoundingClientRect();
   return {stageBottom:stage.bottom, optionsTop:options.top, filterRight:filters.right, stageLeft:stage.left, stageRight:stage.right, detailsLeft:details.left};
 });
 assert.ok(landscapeGarage.stageBottom<=landscapeGarage.optionsTop+1 && landscapeGarage.filterRight<=landscapeGarage.stageLeft+1 && landscapeGarage.stageRight<=landscapeGarage.detailsLeft+1, `landscape garage layout overlaps: ${JSON.stringify(landscapeGarage)}`);
 await page.setViewport({width:412,height:915,isMobile:true,hasTouch:true,deviceScaleFactor:1});
 assert.ok(await page.$('[data-test-drive]'),'guest needs a test drive action');
 assert.equal(await page.evaluate(()=>!!window.atlasLife._vehicle),false,'guest has a car');
 await page.click('#gs-close');
 console.log('PASS guest garage offers test driving and home selection; no vehicle purchase');
 await page.click('#world-menu');
 await page.click('#leave-world');
 await page.waitForSelector('#game-lobby:not([hidden])',{timeout:30000});
 await page.click('[data-lobby=play]');
 await page.waitForFunction(()=>document.querySelector('#game-lobby').hidden && !document.querySelector('#world').hidden,{timeout:120000});
 assert.equal(await page.$eval('.world-sheet',e=>e.hidden),true);
 console.log('PASS return to lobby and re-enter world');
 await page.goto(base,{waitUntil:'domcontentloaded'});
 await page.waitForSelector('#game-lobby:not(.booting):not([hidden])',{timeout:180000});
 await page.click('[data-lobby=community]');
 assert.equal(await page.$eval('#game-lobby',e=>e.hidden),true);
 assert.equal(await page.$eval('#public-home',e=>!!e.getBoundingClientRect().height),true);
 assert.equal(await page.$eval('#world',e=>e.hidden),true,'community map must not be obscured by the preloaded world');
 await page.click('.lobby-return');
 assert.equal(await page.$eval('#game-lobby',e=>e.hidden),false);
 console.log('PASS community atlas remains accessible');
 await page.click('[data-lobby=character]');
 await page.waitForFunction(()=>document.querySelector('#game-lobby').hidden && document.querySelector('#game-screens:not([hidden]) .character-stage'),{timeout:120000});
 await page.waitForFunction(()=>Number(document.querySelector('.character-portrait canvas')?.dataset.previewCoverage)>.02,{timeout:60000});
 await page.screenshot({path:'docs/audit/25-character-settings.png'});
 await page.setViewport({width:800,height:360,isMobile:true,hasTouch:true,deviceScaleFactor:1});
 await page.waitForFunction(()=>{const stage=document.querySelector('.character-stage'), canvas=document.querySelector('.character-portrait canvas');return canvas && canvas.clientHeight>=stage.clientHeight*.9 && Math.abs(canvas.height-canvas.clientHeight)<3 && Number(canvas.dataset.previewCoverage)>.02},{timeout:30000});
 await page.screenshot({path:'docs/audit/26-character-landscape.png'});
 await page.click('[data-avatar-group=female]');
 assert.ok(await page.$('[data-avatar="char_f_worker"]'),'female filter missing worker preset');
 assert.equal(await page.$('[data-avatar="char_m_casual"]'),null,'female filter includes male preset');
 await page.click('[data-avatar="char_f_casual"]');
 await page.waitForFunction(()=>window.__avatarSkins?.id==='char_f_casual' && !!document.querySelector('.character-portrait canvas'),{timeout:60000});
 await page.click('[data-wardrobe-part="top"][data-wardrobe-id="char_f_punk"]');
 await page.waitForFunction(()=>{let item;window.__avatarSkins.appearanceRoot?.traverse(o=>{if(o.userData?.wardrobePart==='top')item=o});return item?.userData.wardrobeSource==='char_f_punk' && item.visible},{timeout:60000});
 await page.click('[data-avatar-group=male]');
 await page.click('[data-avatar="char_m_casual"]');
 await page.waitForFunction(()=>window.atlasLife.getAvatar().skin==='char_m_casual' && document.querySelector('[data-avatar="char_m_casual"]').getAttribute('aria-pressed')==='true',{timeout:60000});
 await page.waitForSelector('.character-portrait canvas',{timeout:60000});
 await page.click('[data-wardrobe-part="top"][data-wardrobe-id="char_m_hoodie"]');
 await page.waitForFunction(()=>window.atlasLife.getWardrobe()?.top==='char_m_hoodie' && !!document.querySelector('.character-portrait canvas'),{timeout:60000});
 assert.ok(await page.evaluate(()=>{let item;window.__avatarSkins.appearanceRoot.traverse(o=>{if(o.userData?.wardrobePart==='top')item=o});return item?.userData.wardrobeSource==='char_m_hoodie' && item.visible}), 'selected top must appear on the live actor');
 await page.click('[data-wardrobe-part="hair"][data-wardrobe-id="char_m_beach"]');
 await page.waitForFunction(()=>window.atlasLife.getWardrobe()?.hair==='char_m_beach' && !!document.querySelector('.character-portrait canvas'),{timeout:60000});
 assert.ok(await page.evaluate(()=>!!window.__avatarSkins.appearanceRoot.getObjectByName('Wardrobe_Hair')),'selected hair must be attached to the active skeleton');
 await page.click('[data-appearance-part="hair"][data-appearance-colour="#9b3328"]');
 await page.waitForFunction(()=>window.atlasLife.getAppearance().hair==='#9b3328');
 assert.ok(await page.evaluate(()=>{let ok=false;window.__avatarSkins.appearanceRoot.traverse(o=>{const m=Array.isArray(o.material)?o.material:[o.material];if(m.some(x=>x?.name==='Hair'&&x.color.getHexString()==='9b3328'))ok=true});return ok}),'hair choice must change the actual character material');
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('atlas-avatar-appearance-v1')).hair),'#9b3328');
 await page.click('#gs-lobby');
 await page.waitForSelector('#game-lobby:not([hidden])');
 assert.ok(await page.$eval('.lobby-character img',e=>e.src.includes('char_m_casual.png')),'lobby did not reflect character selection');
 await page.click('[data-lobby=character]');
 await page.waitForSelector('#game-screens:not([hidden]) [data-avatar-group=female]',{visible:true,timeout:60000});
 await page.click('#game-screens:not([hidden]) [data-avatar-group=female]');
 await page.waitForSelector('#game-screens:not([hidden]) [data-avatar="classic-woman"]',{visible:true,timeout:60000});
 await page.click('#game-screens:not([hidden]) [data-avatar="classic-woman"]');
 await page.waitForFunction(()=>!window.atlasLife.getAvatar().skin && window.atlasLife.getAvatar().walker==='woman' && Number(document.querySelector('.character-portrait canvas')?.dataset.previewCoverage)>.02,{timeout:60000});
 await page.click('#gs-lobby');
 await page.waitForFunction(()=>!document.querySelector('#game-lobby').hidden && Number(document.querySelector('.lobby-character canvas')?.dataset.previewCoverage)>.02,{timeout:60000});
 console.log('PASS classic walker appears in character and lobby previews');
 console.log('PASS character filters, selection and lobby return');
 assert.deepEqual(errors,[]);
 // Release the first WebGL scene before opening another: otherwise software
 // rendering two worlds concurrently can starve the preload on CI.
 await page.close();
 // Fresh visits with a chosen resident start at the home, while a saved
 // walking position is restored before the lobby becomes interactive.
 const ctx=await browser.createBrowserContext(), savedPage=await ctx.newPage();
 const home=JSON.parse(await readFile(join(root,'catalog.json'),'utf8')).houses.find(x=>x.court?.gate);
 await savedPage.evaluateOnNewDocument(id=>{localStorage.setItem('atlas-resident-id-v1',id);localStorage.setItem('atlas-tutorial-seen','1')},home.u);
 await savedPage.goto(base,{waitUntil:'domcontentloaded',timeout:60000});
 await savedPage.waitForSelector('#game-lobby:not(.booting):not([hidden])',{timeout:180000});
 assert.equal(await savedPage.$eval('.loading-track',e=>e.getAttribute('aria-valuenow')),'100');
 await savedPage.click('[data-lobby=home]');
 await savedPage.waitForSelector('.house-preview canvas',{timeout:60000});
 await savedPage.click('[data-house-part="roof"][data-house-colour="#6e94a7"]');
 await savedPage.waitForFunction(()=>window.atlasLife.getHomeStyle()?.roof==='#6e94a7');
 assert.equal(await savedPage.evaluate(()=>window.atlasLife.getHomeVisual()?.roof),'#6e94a7','house colour must affect the world');
 await savedPage.click('[data-house-part="shape"][data-house-colour="flat"]');
 assert.equal(await savedPage.evaluate(()=>window.atlasLife.getHomeVisual()?.shape),'flat','roof shape must affect the world');
 await savedPage.click('[data-house-part="garden"][data-house-colour="pots"]');
 assert.equal(await savedPage.evaluate(()=>window.atlasLife.getHomeVisual()?.garden),'pots');
 await savedPage.click('[data-house-part="furniture"][data-house-colour="bench"]');
 assert.equal(await savedPage.evaluate(()=>window.atlasLife.getHomeVisual()?.furniture),'bench');
 await savedPage.click('[data-house-part="wall"][data-house-colour="#bed7d1"]');
 assert.equal(await savedPage.evaluate(()=>window.atlasLife.getHomeVisual()?.wall),'#bed7d1');
 await savedPage.click('[data-house-done]');
 await savedPage.waitForSelector('#game-lobby:not([hidden])');
 const start=await savedPage.evaluate(()=>window.atlasWalk.snapshot());
 assert.ok(Math.hypot(start.x-home.court.gate[0],start.y-home.court.gate[1])*63.615<50, 'first spawn should be at resident home');
 await savedPage.click('[data-lobby=play]');
 const expected=[home.court.gate[0]+.15,home.court.gate[1]+.15];
 await savedPage.evaluate(([x,y])=>window.atlasLife._place(x,y,window.atlasLife._ground(x,y)),expected);
 await new Promise(r=>setTimeout(r,2500));
 const bookmark=await savedPage.evaluate(()=>JSON.parse(localStorage.getItem('atlas-nature-position-v1')));
 assert.ok(bookmark?.active && Math.hypot(bookmark.x-expected[0],bookmark.y-expected[1])<.04,'walking position should be saved');
 await savedPage.evaluate(()=>window.__gameUI.openScreen('garage'));
 await savedPage.click('[data-vehicle="car_a02_002"]');
 await savedPage.waitForSelector('[data-buy-vehicle]');
 assert.equal(await savedPage.evaluate(()=>window.atlasLife.vehicleStatus('car_a02_002').state),'available');
 assert.equal(await savedPage.evaluate(()=>window.atlasLife.vehicleStatus('tractor_a03_001').state),'locked');
 const failures=await savedPage.evaluate(async()=>{
   const L=window.atlasLife,balance=L.economy.rupees();
   L.economy.spend(balance,'test');
   const funds=await L.buyVehicle('car_a02_002');
   L.economy.credit(balance,'test-restore');
   const locked=await L.buyVehicle('tractor_a03_001');
   const original=L.persist; L.persist=async()=>{throw new Error('simulated storage error')};
   let buy,upgrade;try{buy=await L.buyVehicle('car_a02_002');upgrade=await L.upgradeVehicle()}finally{L.persist=original}
   return {funds,locked,buy,upgrade,balance:L.economy.rupees(),state:L.vehicleStatus('car_a02_002').state,level:L.getVehicleStyle().level};
 });
 assert.equal(failures.funds.why,'funds');assert.equal(failures.locked.why,'locked');
 assert.equal(failures.buy.why,'storage');assert.equal(failures.upgrade.why,'storage');
 assert.equal(failures.balance,500);assert.equal(failures.state,'available');assert.equal(failures.level,0);
 const beforeBuy=await savedPage.evaluate(()=>window.atlasLife.economy.rupees());
 await savedPage.click('[data-buy-vehicle]');
 await savedPage.waitForFunction(()=>window.atlasLife.vehicleStatus('car_a02_002').state==='owned',{timeout:30000});
 assert.equal(await savedPage.evaluate(()=>window.atlasLife.economy.rupees()),beforeBuy-300);
 await savedPage.click('#gs-close');
 const savedLife=await savedPage.evaluate(async()=>{
   const L=window.atlasLife; L.inventory.add('paddy',7); L.economy.credit(123,'test-save');
   await L.persist(); return {rupees:L.economy.rupees(),paddy:L.inventory.count('paddy')};
 });
 await savedPage.reload({waitUntil:'domcontentloaded',timeout:60000});
 await savedPage.waitForSelector('#game-lobby:not(.booting):not([hidden])',{timeout:180000});
 assert.equal(await savedPage.evaluate(()=>window.atlasLife.vehicleStatus('car_a02_002').state),'owned','vehicle ownership must restore on startup');
 assert.equal(await savedPage.evaluate(()=>window.atlasLife.economy.rupees()),savedLife.rupees,'wallet must restore on startup');
 assert.equal(await savedPage.evaluate(()=>window.atlasLife.inventory.count('paddy')),savedLife.paddy,'inventory must restore on startup');
 assert.equal(await savedPage.evaluate(()=>window.atlasLife.getHomeStyle()?.roof),'#6e94a7','house paint should persist across reload');
 assert.equal(await savedPage.evaluate(()=>window.atlasLife.getHomeStyle()?.shape),'flat','roof shape should persist across reload');
 const restored=await savedPage.evaluate(()=>window.atlasWalk.snapshot());
 assert.ok(Math.hypot(restored.x-bookmark.x,restored.y-bookmark.y)*63.615<5,'preload should restore last position');
 await ctx.close();
 console.log('PASS automatic lobby restores resident home and last position');
 // Older players may have a locally selected vehicle but no life save. The
 // migration must preserve that car, without granting future test selections.
 const migrationContext=await browser.createBrowserContext(), migrationPage=await migrationContext.newPage();
 await migrationPage.evaluateOnNewDocument(()=>{if(!localStorage.getItem('atlas-selected-vehicle-v1')) localStorage.setItem('atlas-selected-vehicle-v1','truck_a01_001');localStorage.setItem('atlas-tutorial-seen','1')});
 await migrationPage.goto(base,{waitUntil:'domcontentloaded',timeout:60000});
 await migrationPage.waitForSelector('#game-lobby:not(.booting):not([hidden])',{timeout:180000});
 assert.equal(await migrationPage.evaluate(()=>window.atlasLife.vehicleStatus('truck_a01_001').state),'owned','legacy car should migrate without a previous life slot');
 await migrationPage.evaluate(()=>window.atlasLife.selectVehicle('truck_a02_001'));
 await migrationPage.reload({waitUntil:'domcontentloaded',timeout:60000});
 await migrationPage.waitForSelector('#game-lobby:not(.booting):not([hidden])',{timeout:180000});
 assert.equal(await migrationPage.evaluate(()=>window.atlasLife.vehicleStatus('truck_a01_001').state),'owned');
 assert.equal(await migrationPage.evaluate(()=>window.atlasLife.vehicleStatus('truck_a02_001').state),'available','test selections must not become owned on reload');
 await migrationContext.close();
 console.log('PASS legacy car migration and unowned selection reload');
 // If a script request fails, retain the illustrated screen and a usable
 // reload action instead of leaving an infinite spinner.
 const failedPage=await browser.newPage();
 await failedPage.setRequestInterception(true);
 failedPage.on('request',req=>/\/dist\/public-home-[^/]+\.js$/.test(new URL(req.url()).pathname) ? req.abort() : req.continue());
 await failedPage.goto(base,{waitUntil:'domcontentloaded',timeout:60000});
 await failedPage.waitForSelector('.lobby-loading .loading-retry:not([hidden])',{timeout:30000});
 assert.match(await failedPage.$eval('.loading-message',e=>e.textContent),/could not be loaded/i);
 await failedPage.close();
 console.log('PASS startup failure shows retry');
} finally { await browser.close(); await new Promise(r=>server.close(r)); }
