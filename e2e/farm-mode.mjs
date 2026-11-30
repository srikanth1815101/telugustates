#!/usr/bin/env node
// Browser integration: opt-in farming on a locally selected resident acre.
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
 await page.setViewport({width:412,height:915,isMobile:true,hasTouch:true,deviceScaleFactor:1});
 const houses=JSON.parse(await readFile(join(root,'catalog.json'),'utf8')).houses;
 const record=houses[0], other=houses.find(h=>h.u!==record.u && (h.c[0]!==record.c[0] || h.c[1]!==record.c[1]));
 assert.ok(other,'need a second resident');
 await page.evaluateOnNewDocument(id=>{ localStorage.setItem('atlas-resident-id-v1',id); localStorage.setItem('atlas-tutorial-seen','1'); },record.u);
 await page.goto(`${base}/#/at/${record.lat},${record.lon}`,{waitUntil:'domcontentloaded',timeout:60000});
 await page.waitForFunction(()=>window.atlasWalk?.snapshot?.()?.ready && window.atlasLife?._place && window.__gameUI,{timeout:180000});
 await page.evaluate(()=>window.__gameUI.dismissTitle());
 await page.evaluate(([x,y])=>{const L=window.atlasLife;L._place(x+.5,y+.5,L._ground(x+.5,y+.5));},record.c);
 await page.waitForFunction(()=>window.atlasLife.canFarm && !document.querySelector('#farm-toggle').hidden,{timeout:30000});
 assert.equal(await page.$eval('#hotbar',e=>getComputedStyle(e).display),'none','farm controls should be hidden before selecting mode');
 await page.evaluate(()=>window.__gameUI.openScreen('farm'));
 assert.equal(await page.$$eval('[data-equip]',x=>x.length),0,'farm tools visible in menu before choosing farming mode');
 await page.click('[data-enter-farm]');
 await page.waitForFunction(()=>window.atlasLife.farmMode && getComputedStyle(document.querySelector('#hotbar')).display!=='none',{timeout:30000});
 for (const [width,height] of [[412,915],[360,800],[800,360]]) for (const mirrored of [false,true]) {
   await page.setViewport({width,height,isMobile:true,hasTouch:true,deviceScaleFactor:1});
   await page.evaluate(m=>document.querySelector('#world').classList.toggle('left-handed',m),mirrored);
   const layout=await page.evaluate(()=>{
     const joy=document.querySelector('.joystick').getBoundingClientRect(), hot=document.querySelector('#hotbar').getBoundingClientRect();
     const overlap=!(joy.right<=hot.left||joy.left>=hot.right||joy.bottom<=hot.top||joy.top>=hot.bottom);
     const buttons=[...document.querySelectorAll('#hotbar button, #farm-toggle, #farm-panel button')].map(e=>{const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {w:r.width,h:r.height,inside:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,hit:!!hit&&(e===hit||e.contains(hit)),contentFits:e.scrollWidth<=e.clientWidth+1}});
     return {overlap,buttons};
   });
   assert.ok(!layout.overlap && layout.buttons.every(b=>b.w>=40&&b.h>=40&&b.inside&&b.hit&&b.contentFits),`farm controls ${width}x${height} mirror=${mirrored}: ${JSON.stringify(layout)}`);
   const clashes=await page.evaluate(()=>{const a=document.querySelector('#hud-resources').getBoundingClientRect();return ['#farm-panel','.pocket-map-button','#farm-act'].filter(sel=>{const b=document.querySelector(sel).getBoundingClientRect();return a.left<b.right && a.right>b.left && a.top<b.bottom && a.bottom>b.top})});
   assert.deepEqual(clashes,[],`farm resources overlap controls at ${width}x${height}`);
   if(!mirrored && (width===412 || width===800)) await page.screenshot({path:`docs/audit/${width===412?'16-farm-mode-412x915':'17-farm-mode-800x360'}.png`});
 }
 await page.evaluate(()=>document.querySelector('#world').classList.remove('left-handed'));
 await page.setViewport({width:412,height:915,isMobile:true,hasTouch:true,deviceScaleFactor:1});
 await page.evaluate(()=>document.documentElement.lang='te');
 await page.waitForFunction(()=>document.querySelector('#farm-crop-select').getAttribute('aria-label')==='పంట',{timeout:10000});
 assert.equal(await page.$eval('#farm-crop-select option[value=paddy]',e=>e.textContent),'వరి');
 await page.evaluate(()=>document.documentElement.lang='en');
 await page.waitForFunction(()=>document.querySelector('#farm-crop-select').getAttribute('aria-label')==='Crop',{timeout:10000});
 await page.click('#farm-panel [data-farm-select=water]');
 assert.equal(await page.evaluate(()=>window.__gameUI.tool),'water','farm palette did not select water');
 await page.click('#farm-panel [data-farm-select=seeds]');
 assert.equal(await page.evaluate(()=>window.__gameUI.tool),'seeds','farm palette did not select seeds');
 await page.click('#farm-panel [data-farm-select=hoe]');
 await page.waitForFunction(()=>document.querySelector('#farm-act')?.dataset.mode==='plough' && !document.querySelector('#farm-act').disabled,{timeout:30000});
 await page.click('#farm-act');
 await page.waitForFunction(()=>window.atlasLife.farming.prepared().length===1,{timeout:30000});
 await page.select('#farm-crop-select','paddy');
 await page.click('#hotbar [data-tool=seeds]');
 await page.waitForFunction(()=>document.querySelector('#farm-act')?.dataset.mode==='sow' && !document.querySelector('#farm-act').disabled,{timeout:30000});
 const before=await page.evaluate(()=>window.atlasLife.farming.all().length);
 await page.click('#farm-act');
 await page.waitForFunction(n=>window.atlasLife.farming.all().length>n,{timeout:30000},before);
 assert.equal(await page.evaluate(()=>window.atlasLife.farming.all()[0].kind),'paddy');
 assert.equal(await page.evaluate(()=>window.atlasLife.farming.prepared().length),0,'sowing should use the prepared soil');
 await page.click('#farm-panel [data-farm-select=fertilizer]');
 await page.waitForFunction(()=>document.querySelector('#farm-act')?.dataset.mode==='fertilize' && !document.querySelector('#farm-act').disabled,{timeout:30000});
 await page.click('#farm-act');
 await page.waitForFunction(()=>window.atlasLife.farming.all()[0].fertilized,{timeout:30000});
 await page.waitForFunction(async id=>(await window.atlasLife._save.loadSlot('farm:'+id))?.data?.farming?.plots?.[0]?.fertilized===true,{timeout:30000},record.u);
 const planted=await page.evaluate(()=>window.atlasLife.farming.all().length);
 const exported=await page.evaluate(()=>window.atlasLife.export());
 await page.evaluate(()=>window.atlasLife.farming.restore({plots:[]}));
 await page.evaluate(data=>window.atlasLife.import(data),exported);
 assert.equal(await page.evaluate(()=>window.atlasLife.farming.all().length),planted,'farm export/import did not restore crops');
 // Switching selected residents must not carry crops to another resident's acre.
 await page.evaluate(({id,c})=>{window.dispatchEvent(new CustomEvent('atlas:resident-bound',{detail:id}));const L=window.atlasLife;L._place(c[0]+.5,c[1]+.5,L._ground(c[0]+.5,c[1]+.5));},{id:other.u,c:other.c});
 await page.waitForFunction(()=>window.atlasLife.canFarm,{timeout:30000});
 assert.equal(await page.evaluate(()=>window.atlasLife.farming.all().length),0,'plots leaked to another selected resident');
 await page.evaluate(data=>window.atlasLife.import(data),exported);
 assert.equal(await page.evaluate(()=>window.atlasLife.farming.all().length),0,'import leaked another resident’s plots');
 await page.evaluate(({id,c})=>{window.dispatchEvent(new CustomEvent('atlas:resident-bound',{detail:id}));const L=window.atlasLife;L._place(c[0]+.5,c[1]+.5,L._ground(c[0]+.5,c[1]+.5));},{id:record.u,c:record.c});
 await page.waitForFunction(n=>window.atlasLife.canFarm && window.atlasLife.farming.all().length===n,{timeout:30000},planted);
 // Fresh page boots its selected resident's crop state automatically.
 await page.reload({waitUntil:'domcontentloaded',timeout:60000});
 await page.waitForFunction(n=>window.atlasWalk?.snapshot?.()?.ready && window.atlasLife?.farming?.all().length===n,{timeout:180000},planted);
 assert.ok(await page.evaluate(()=>window.atlasLife.farming.all()[0].fertilized),'fertilizer state should survive reload');
 await page.evaluate(([x,y])=>{const L=window.atlasLife;L._place(x+.5,y+.5,L._ground(x+.5,y+.5));},record.c);
 await page.waitForFunction(()=>window.atlasLife.canFarm,{timeout:30000});
 await page.evaluate(()=>window.atlasLife.setFarmMode(true));
 await page.evaluate(([x,y])=>{const L=window.atlasLife;L._place(x+1.2,y+.5,L._ground(x+1.2,y+.5));},record.c);
 await page.waitForFunction(()=>!window.atlasLife.canFarm && !window.atlasLife.farmMode,{timeout:30000});
 assert.equal(await page.$eval('#hotbar',e=>getComputedStyle(e).display),'none','farm controls remain visible after leaving acre');
 assert.equal(await page.$eval('#farm-toggle',e=>e.hidden),true);
 console.log('FARM MODE: selected acre → opt in → sow → switch residents → reload → leave PASS');
 assert.deepEqual(errors,[]);

} finally { await browser.close(); await new Promise(r=>server.close(r)); }
