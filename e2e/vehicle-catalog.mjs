#!/usr/bin/env node
// Browser integration: select and drive each incorporated vehicle.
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
 const {VEHICLES}=await import('../Hugo-Project/static/js/vehicle-catalog.js');
 const page=await browser.newPage(), errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.setUserAgent('Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36');
 await page.setViewport({width:412,height:915,isMobile:true,hasTouch:true,deviceScaleFactor:1});
 const record=JSON.parse(await readFile(join(root,'catalog.json'),'utf8')).houses.find(x=>x.court?.gate);
 await page.evaluateOnNewDocument(()=>{localStorage.setItem('atlas-tutorial-seen','1');localStorage.removeItem('atlas-resident-id-v1');localStorage.removeItem('atlas-selected-vehicle-v1')});
 await page.goto(`${base}/#/at/${record.lat},${record.lon}`,{waitUntil:'domcontentloaded',timeout:60000});
 await page.waitForFunction(()=>window.atlasWalk?.snapshot?.()?.ready && window.atlasLife?._place && window.__gameUI,{timeout:180000});
 await page.evaluate(()=>window.__gameUI.dismissTitle());
 await page.evaluate(([x,y])=>{const L=window.atlasLife;L._place(x,y,L._ground(x,y))},record.court.gate);
 // Guests can explicitly test any model without pretending to own a home.
 await page.evaluate(()=>window.__gameUI.openScreen('garage'));
 await page.click('[data-vehicle="truck_a03_001"]');
 await page.waitForFunction(()=>window.atlasLife.selectedVehicle==='truck_a03_001');
 await page.click('[data-vehicle-paint="#92b8ef"]');
 await page.waitForFunction(()=>window.atlasLife.getVehicleStyle().paint==='#92b8ef');
 const balance=await page.evaluate(()=>window.atlasLife.economy.rupees());
 await page.click('[data-upgrade-vehicle]');
 await page.waitForFunction(()=>window.atlasLife.getVehicleStyle().level===1);
 assert.equal(await page.evaluate(()=>window.atlasLife.economy.rupees()),balance-200);
 await page.waitForSelector('.garage-stage canvas',{timeout:60000});
 await page.click('[data-test-drive]');
 await page.waitForFunction(()=>window.atlasLife._drive && window.atlasLife._vehicle?.test,{timeout:120000});
 assert.equal(await page.evaluate(()=>window.atlasLife._vehicle.id),'truck_a03_001');
 assert.equal(await page.evaluate(()=>window.atlasLife._vehicle.rig.powerLevel()),1,'engine upgrade must affect the physical rig');
 assert.equal(await page.evaluate(()=>window.atlasLife._vehicle.mesh.getObjectByName('DriveCar').material.color.getHexString()),'92b8ef','paint must affect the vehicle in the world');
 const guestStart=await page.evaluate(()=>window.atlasLife._vehicle.rig.position());
 const guestPedal=await (await page.$('[data-pedal=forward]')).boundingBox();
 const guestCDP=await page.createCDPSession();
 await guestCDP.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:guestPedal.x+guestPedal.width/2,y:guestPedal.y+guestPedal.height/2,id:11}]});
 await page.waitForFunction(s=>{const p=window.atlasLife._vehicle.rig.position();return Math.hypot(p.x-s.x,p.z-s.z)>.2},{timeout:30000},guestStart);
 await guestCDP.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await guestCDP.detach();
 await page.click('#farm-act');await page.waitForFunction(()=>!window.atlasLife._drive && !!window.atlasLife._vehicle,{timeout:30000});
 await page.click('.pocket-map-button');
 await page.waitForSelector('#full-world-map:not([hidden]) canvas');
 await page.click('[data-map-zoom=in]');
 await page.click('[data-map-zoom=out]');
 await page.waitForFunction(()=>document.querySelector('.map-guidance')?.textContent.includes('Vehicle ·'),{timeout:30000});
 await page.waitForFunction(()=>document.querySelector('.pocket-vehicle')?.textContent.includes('Vehicle ·'),{timeout:30000});
 assert.equal(await page.$eval('.pocket-map-button',e=>e.getAttribute('aria-expanded')),'true');
 const parked=await page.evaluate(()=>{const L=window.atlasLife,p=L._vehicle.rig.position();return L._unscene(p.x,p.z)});
 await page.evaluate(([x,y])=>{const L=window.atlasLife;L._place(x+20,y,L._ground(x+20,y))},parked);
 await page.waitForFunction(()=>document.querySelector('.pocket-vehicle')?.textContent.includes('km'),{timeout:30000});
 assert.match(await page.$eval('.pocket-vehicle',e=>e.textContent),/km W/,'map should give the bearing to a far parked car');
 assert.match(await page.$eval('.map-guidance',e=>e.textContent),/km W/,'full map must show parked vehicle bearing');
 await page.click('.world-map-close');
 assert.equal(await page.$eval('#full-world-map',e=>e.hidden),true);
 await page.evaluate(()=>window.atlasLife.clearVehicle());
 await page.evaluate(()=>window.__gameUI.openScreen('garage'));await page.click('[data-vehicle="car_a01_002"]');
 await page.waitForFunction(()=>window.atlasLife.selectedVehicle==='car_a01_002');await page.click('#gs-close');
 await page.evaluate(([x,y])=>{const L=window.atlasLife;L._place(x,y,L._ground(x,y))},record.court.gate);
 console.log('PASS guest test drive without resident');
 await page.evaluate(id=>window.dispatchEvent(new CustomEvent('atlas:resident-bound',{detail:id})),record.u);
 await page.waitForFunction(()=>window.atlasLife.hasResident && !!window.atlasLife._vehicle,{timeout:120000});
 const cdp=await page.createCDPSession();
 for(const [index,v] of VEHICLES.entries()) {
  await page.evaluate(()=>window.__gameUI.openScreen('garage'));
  assert.equal(await page.$$eval('[data-vehicle]',els=>els.length),VEHICLES.length,'garage must list every supplied vehicle');
  await page.click(`[data-vehicle="${v.id}"]`);
  await page.waitForFunction(id=>window.atlasLife.selectedVehicle===id,{timeout:120000},v.id);
  assert.equal(await page.$eval(`[data-vehicle="${v.id}"]`,el=>el.getAttribute('aria-pressed')),'true');
  await page.evaluate(([x,y])=>{const L=window.atlasLife;L._place(x,y,L._ground(x,y))},record.court.gate);
  await page.click('[data-test-drive]');
  await page.waitForFunction(id=>window.atlasLife._drive && window.atlasLife._vehicle?.id===id && window.atlasLife._vehicle?.test,{timeout:120000},v.id);
  const data=await page.evaluate(()=>{const v=window.atlasLife._vehicle,g=v.mesh.getObjectByName('DriveCar_Glass');return {id:v.id,category:v.kind,glass:!!g?.material.transparent,wheels:Object.values(v.mesh.userData.wheels).filter(Boolean).length,width:v.width};});
  assert.equal(data.id,v.id);assert.equal(data.category,v.category);assert.ok(data.glass && data.wheels>=4,JSON.stringify(data));
  await new Promise(r=>setTimeout(r,1000));
  const contacts=await page.evaluate(()=>{const L=window.atlasLife,v=L._vehicle,w=v.mesh.userData.wheels;v.mesh.updateMatrixWorld(true);return ['fl','fr','rl','rr'].map((key,i)=>{const p=w[key].getWorldPosition(new L._T.Vector3());return {difference:p.y-v.wheelConfig[i].radius-L._sceneHeight(p.x,p.z), radius:v.wheelConfig[i].radius};});});
  console.log(v.id,'wheel contacts',JSON.stringify(contacts));
  assert.ok(contacts.every(c=>Math.abs(c.difference)<.16),`${v.id} tyre not on terrain: ${JSON.stringify(contacts)}`);
  const start=await page.evaluate(()=>window.atlasLife._vehicle.rig.position());
  const el=await page.$('[data-pedal=forward]'), box=await el.boundingBox(), point={x:box.x+box.width/2,y:box.y+box.height/2,id:1};
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
  await page.waitForFunction(s=>{const p=window.atlasLife._vehicle.rig.position();return Math.hypot(p.x-s.x,p.z-s.z)>.25},{timeout:20000},start);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  if (v.id.includes('truck_') || v.id==='car_a03_001' || v.id==='tractor_a03_001') {
    const extras=await page.evaluate(()=>window.atlasLife._vehicle.mesh.userData.wheels.extra.map(x=>x.node.rotation.x));
    assert.ok(extras.length>=2 && extras.every(x=>Math.abs(x)>0.05),`${v.id} extra wheels did not rotate: ${extras}`);
  }
  const result=await page.evaluate(()=>{const L=window.atlasLife,v=L._vehicle,m=L._motor(),p=v.rig.position(),xy=L._unscene(p.x,p.z);return {drift:Math.hypot(m.x-xy[0],m.y-xy[1])*63.615,speed:v.rig.speed()};});
  assert.ok(result.drift<.15,`seated motor diverged from ${v.id}: ${JSON.stringify(result)}`);
  if(index===VEHICLES.length-1) await page.screenshot({path:'docs/audit/26-tractor-driving.png'});
  await page.click('#farm-act');await page.waitForFunction(()=>!window.atlasLife._drive,{timeout:15000});
  console.log(`PASS ${v.id} select and drive`);
 }
 assert.equal(await page.evaluate(()=>localStorage.getItem('atlas-selected-vehicle-v1')), VEHICLES.at(-1).id, 'selection must persist');
 await cdp.detach();assert.deepEqual(errors,[]);
 console.log('VEHICLES: all selectable, rendered with glass and drivable PASS');
} finally { await browser.close(); await new Promise(r=>server.close(r)); }
