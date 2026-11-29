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
 await page.setViewport({width:412,height:915,isMobile:true,hasTouch:true,deviceScaleFactor:1});
 await page.goto(base,{waitUntil:'domcontentloaded',timeout:60000});
 await page.waitForSelector('#game-lobby:not([hidden])');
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
 assert.equal(await page.$eval('#game-lobby [data-lobby=play]',e=>e.textContent.includes('ENTER WORLD')),true);
 await page.click('[data-lobby=language]');
 assert.equal(await page.evaluate(()=>document.documentElement.lang),'te');
 assert.ok(await page.$('.lobby-build'), 'build identifier disappears after language switch');
 await page.click('[data-lobby=language]');
 assert.equal(await page.evaluate(()=>document.documentElement.lang),'en');
 await page.click('[data-lobby=farm]');
 await page.waitForFunction(()=>document.querySelector('#game-lobby').hidden && !document.querySelector('#game-screens')?.hidden && document.querySelector('[data-equip=seeds]'),{timeout:180000});
 await page.screenshot({path:'docs/audit/12-farm-412x915.png'});
 await page.click('[data-equip=water]');
 assert.equal(await page.$eval('#hotbar [data-tool=water]',e=>e.getAttribute('aria-pressed')),'true');
 assert.equal(await page.$eval('#game-screens',e=>e.hidden),true);
 await page.waitForFunction(()=>document.querySelector('#farm-act')?.dataset.mode==='water' && document.querySelector('#farm-act').disabled,{timeout:30000});
 await page.click('#hotbar [data-tool=seeds]');
 await page.waitForFunction(()=>document.querySelector('#farm-act')?.dataset.mode==='sow' && !document.querySelector('#farm-act').disabled,{timeout:30000});
 const beforePlots=await page.evaluate(()=>window.atlasLife.farming.all().length);
 await page.click('#farm-act');
 await page.waitForFunction(n=>window.atlasLife.farming.all().length>n,{timeout:30000},beforePlots);
 console.log('PASS selected tools change action and sow creates a real plot');
 await page.evaluate(()=>window.__gameUI.openScreen('market'));
 await page.waitForSelector('.gs-o-txt b');
 const marketContrast=await page.evaluate(()=>{
   const fg=getComputedStyle(document.querySelector('.gs-o-txt b')).color.match(/\d+/g).map(Number);
   const bg=getComputedStyle(document.querySelector('.gs-offer')).backgroundColor.match(/\d+/g).map(Number);
   const lum=c=>c.slice(0,3).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0);
   const a=lum(fg),b=lum(bg);return {fg,bg,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
 });
 assert.ok(marketContrast.ratio>=4.5,`market text contrast ${JSON.stringify(marketContrast)}`);
 await page.evaluate(async()=>{await Promise.all([window.atlasLife.setAvatar('char_f_worker'),window.atlasLife.setAvatar('char_m_farmer')]);});
 await page.waitForFunction(()=>window.__avatarSkins?.id==='char_m_farmer' && window.__avatarSkins.visible,{timeout:60000});
 assert.equal(await page.evaluate(()=>window.atlasLife.getAvatar().skin),'char_m_farmer','latest skin selection lost');
 await page.evaluate(()=>window.__gameUI.openScreen('garage'));
 await page.waitForSelector('[data-ride]');
 await page.screenshot({path:'docs/audit/13-garage-412x915.png'});
 for (const kind of ['sedan','tractor','buggy']) {
   await page.click(`[data-ride=${kind}]`);
   await page.waitForFunction(k=>window.atlasLife?._vehicle?.kind===k,{timeout:120000},kind);
   assert.ok(await page.evaluate(k=>{const mesh=window.atlasLife._vehicle.mesh; return !!mesh && !!mesh.getObjectByName(k==='buggy'?'wheel_fl':'wheel-front-left');},kind),`${kind} model not loaded`);
   const space=await page.evaluate(()=>{const r=window.atlasLife._vehicle.rig,p=r.position(),l=r.chassis.translation();return {world:p,local:l, ground:window.atlasLife._sceneHeight(p.x,p.z)};});
   assert.ok(Math.abs(space.local.x)<3 && Math.abs(space.local.z)<3,`vehicle is not in local physics coordinates: ${JSON.stringify(space)}`);
   assert.ok(Math.abs(space.world.y-space.ground)<2,`spawn height not near terrain: ${JSON.stringify(space)}`);
   if (kind !== 'buggy') assert.ok(await page.evaluate(()=>{let found=false;window.atlasLife._vehicle.mesh.traverse(m=>{if(m.material?.map?.image) found=true});return found;}), `${kind} texture not loaded`);
   await page.waitForSelector('[data-drive]',{timeout:30000});
   await page.click('[data-drive]');
   await page.waitForFunction(()=>window.atlasLife._drive,{timeout:30000});
   if (kind === 'sedan') {
     await page.click('#gs-close');
     await page.waitForFunction(()=>window.__avatarSkins && !window.__avatarSkins.visible,{timeout:30000});
     for (const [width,height] of [[412,915],[360,800],[800,360]]) for (const mirrored of [false,true]) {
       await page.evaluate(m=>document.querySelector('#world').classList.toggle('left-handed',m),mirrored);
       await page.setViewport({width,height,isMobile:true,hasTouch:true,deviceScaleFactor:1});
       const controls=await page.evaluate(()=>[...document.querySelectorAll('#drive-pedals button, .joystick, #farm-act')].map(el=>{
         const r=el.getBoundingClientRect(), hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
         return {name:el.id||el.dataset.pedal, x:r.x,y:r.y,w:r.width,h:r.height,ok:!!hit&&(hit===el||el.contains(hit)),inside:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight};
       }));
       assert.ok(controls.length===5 && controls.every(x=>x.ok&&x.inside),`drive controls ${width}x${height} mirrored=${mirrored}: ${JSON.stringify(controls)}`);
     }
     await page.evaluate(()=>document.querySelector('#world').classList.remove('left-handed'));
     await page.setViewport({width:412,height:915,isMobile:true,hasTouch:true,deviceScaleFactor:1});
     const hiddenFrames=await page.evaluate(()=>new Promise(resolve=>{let n=0,all=true;const frame=()=>{all&&=!window.__avatarSkins.visible;if(++n===12)resolve(all);else requestAnimationFrame(frame)};requestAnimationFrame(frame)}));
     assert.equal(hiddenFrames,true,'character flickered on while driving');
     const before=await page.evaluate(()=>{const v=window.atlasLife._vehicle.rig,p=v.position(),q=v.rotation();return {x:p.x,z:p.z,fx:2*(q.x*q.z+q.w*q.y),fz:1-2*(q.x*q.x+q.y*q.y)}});
     const box=await (await page.$('[data-pedal=forward]')).boundingBox(), x=box.x+box.width/2, y=box.y+box.height/2;
     const cdp=await page.createCDPSession();
     await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
     await page.waitForFunction(b=>{const p=window.atlasLife._vehicle.rig.position();return (p.x-b.x)*b.fx+(p.z-b.z)*b.fz>.08;},{timeout:20000,polling:200},before);
     assert.equal(await page.evaluate(()=>window.__gameUI.driveInput.throttle),1,'gas not held');
     assert.equal(await page.evaluate(()=>window.__avatarSkins.visible),false,'character visible inside vehicle');
     await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
     assert.equal(await page.evaluate(()=>window.__gameUI.driveInput.throttle),0,'gas stuck after release');
     await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:2}]});
     await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
     assert.equal(await page.evaluate(()=>window.__gameUI.driveInput.throttle),0,'gas stuck after touch cancel');
     await cdp.detach();
     const after=await page.evaluate(()=>{const v=window.atlasLife._vehicle.rig,p=v.position(),q=v.rotation();return {x:p.x,z:p.z,up:1-2*(q.x*q.x+q.z*q.z)}});
     const forward=(after.x-before.x)*before.fx+(after.z-before.z)*before.fz;
     assert.ok(forward>.05,`gas moved opposite the bonnet: ${forward}`);
     assert.ok(after.up>.98,`car tipped over: ${after.up}`);
     console.log(`PASS touch gas moved forward ${forward.toFixed(2)}m, car upright`);
     await page.screenshot({path:'docs/audit/15-sedan-drive-412x915.png'});
     await page.evaluate(()=>window.__gameUI.openScreen('garage'));
   }
   await page.click('[data-drive]');
   await page.waitForFunction(()=>!window.atlasLife._drive,{timeout:30000});
   await page.waitForFunction(()=>window.__avatarSkins?.visible,{timeout:30000});
   assert.equal(await page.evaluate(()=>window.atlasLife.getAvatar().skin),'char_m_farmer','character changed after driving');
   console.log(`PASS ${kind} model spawned, entered and exited`);
 }
 await page.waitForSelector('[data-drive]',{timeout:120000});
 await page.click('[data-drive]');
 await page.waitForFunction(()=>window.atlasLife._drive,{timeout:30000});
 await page.click('#gs-close');
 assert.equal(await page.evaluate(()=>window.atlasLife._drive),true);
 console.log('PASS lobby → farm equip → garage spawn and enter buggy');
 await page.click('#world-menu');
 await page.click('#leave-world');
 await page.waitForSelector('#game-lobby:not([hidden])',{timeout:30000});
 await page.click('[data-lobby=play]');
 await page.waitForFunction(()=>document.querySelector('#game-lobby').hidden && !document.querySelector('#world').hidden,{timeout:120000});
 assert.equal(await page.$eval('.world-sheet',e=>e.hidden),true);
 console.log('PASS return to lobby and re-enter world');
 await page.goto(base,{waitUntil:'domcontentloaded'});
 await page.waitForSelector('#game-lobby:not([hidden])');
 await page.click('[data-lobby=community]');
 assert.equal(await page.$eval('#game-lobby',e=>e.hidden),true);
 assert.equal(await page.$eval('#public-home',e=>!!e.getBoundingClientRect().height),true);
 await page.click('.lobby-return');
 assert.equal(await page.$eval('#game-lobby',e=>e.hidden),false);
 console.log('PASS community atlas remains accessible');
 assert.deepEqual(errors,[]);
} finally { await browser.close(); await new Promise(r=>server.close(r)); }
