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
 const record=JSON.parse(await readFile(join(root,'catalog.json'),'utf8')).houses.find(x=>x.court?.gate);
 await page.evaluateOnNewDocument(id=>{localStorage.setItem('atlas-tutorial-seen','1');localStorage.removeItem('atlas-resident-id-v1');localStorage.removeItem('atlas-selected-vehicle-v1');localStorage.setItem('atlas-vehicle-fuel-v1:'+id,'0')},record.u);
 await page.goto(`${base}/#/at/${record.lat},${record.lon}`,{waitUntil:'domcontentloaded',timeout:60000});
 await page.waitForFunction(()=>window.atlasWalk?.snapshot?.()?.ready && window.atlasLife?._place && window.__gameUI,{timeout:180000});
 await page.evaluate(()=>window.__gameUI.dismissTitle());
 const place=async ([x,y])=>page.evaluate(([x,y])=>{const L=window.atlasLife;L._place(x,y,L._ground(x,y));},[x,y]);
 await place(record.court.gate);
 await new Promise(r=>setTimeout(r,1500));
 assert.equal(await page.evaluate(()=>!!window.atlasLife._vehicle),false,'guest must not have car');
 await page.evaluate(id=>window.dispatchEvent(new CustomEvent('atlas:resident-bound',{detail:id})),record.u);
 await page.waitForFunction(()=>window.atlasLife.hasResident && !!window.atlasLife._vehicle,{timeout:120000});
 const info=await page.evaluate(()=>{const L=window.atlasLife,v=L._vehicle,p=v.rig.position();return {kind:v.kind,owner:v.owner,position:L._unscene(p.x,p.z),nodes:[...['DriveCar','DriveCar_FrontLeftWheel','DriveCar_FrontRightWheel','DriveCar_BackLeftWheel','DriveCar_BackRightWheel'].map(n=>!!v.mesh.getObjectByName(n))]}});
 assert.equal(info.kind,'car');assert.equal(info.owner,record.u);assert.ok(info.nodes.every(Boolean),JSON.stringify(info));
 assert.ok(await page.evaluate(()=>{const glass=window.atlasLife._vehicle.mesh.getObjectByName('DriveCar_Glass');return glass?.material.transparent && glass.material.opacity > 0.2 && glass.material.opacity < 0.8 && glass.material.roughness < 0.3 && !!window.atlasLife._vehicle.mesh.getObjectByName('DriveCar').material.map;}),'vehicle windows must use translucent glossy glass');
 assert.ok(Math.hypot(info.position[0]-record.court.gate[0],info.position[1]-record.court.gate[1])*63.615<29,`car not at house: ${JSON.stringify(info)}`);
 assert.equal(await page.evaluate(()=>window.atlasLife.enterVehicle()),false,'cannot enter car from far away');
 const vp=await page.evaluate(()=>{const L=window.atlasLife,p=L._vehicle.rig.position();return L._unscene(p.x+2,p.z)});
 await place(vp);
 await page.waitForFunction(()=>document.querySelector('#farm-act')?.dataset.key==='game.drive' && !document.querySelector('#farm-act').hidden,{timeout:30000});
 await new Promise(r=>setTimeout(r,2500));
 // Character remains present across rendered frames, and the mobile canvas is
 // no longer reduced to a tiny fraction of the CSS viewport.
 await page.waitForFunction(()=>window.__avatarSkins?.active && window.__avatarSkins.visible,{timeout:60000});
 const clarity=await page.evaluate(async()=>{
   const seen=[];for(let i=0;i<15;i++){await new Promise(requestAnimationFrame);seen.push(window.__avatarSkins.visible);}
   const c=document.querySelector('.flight-deck canvas'),size=window.atlasWalk.snapshot().canvasSize;
   return {seen,size,cssWidth:c.clientWidth,antialias:c.getContext('webgl2').getContextAttributes().antialias};
 });
 assert.ok(clarity.seen.every(Boolean),`character flickered: ${JSON.stringify(clarity)}`);
 assert.ok(clarity.size[0]>=clarity.cssWidth*.9 && clarity.antialias,`mobile render too pixelated: ${JSON.stringify(clarity)}`);
 // Compare vehicle heightfield to the same surface used by the game at
 // offsets away from the chassis, and verify wheel steering has its own pivot.
 const terrainProbe=await page.evaluate(()=>{
   const L=window.atlasLife,v=L._vehicle, p=v.rig.position(), origin=v.rig.position();
   const o=v.rig.chassis.translation(), ox=origin.x-o.x, oz=origin.z-o.z;
   const samples=[];
   for(const dx of [-10,-6,6,10]) for(const dz of [-10,-6,6,10]) {
     const x=o.x+dx,z=o.z+dz, physics=v.phys.groundY(x,z), visible=L._sceneHeight(x+ox,z+oz);
     samples.push({physics,visible,diff:Math.abs(physics-visible)});
   }
   const wheels=v.mesh.userData.wheels;v.mesh.updateMatrixWorld(true);
   const contacts=['fl','fr','rl','rr'].map(key=>{
     const pos=wheels[key].getWorldPosition(new L._T.Vector3());
     const ground=L._sceneHeight(pos.x,pos.z);
     return {key,ground,bottom:pos.y-.323, difference:pos.y-.323-ground};
   });
   return {samples,contacts,pivot:!!wheels.flSteering && wheels.fl.parent===wheels.flSteering && wheels.fr.parent===wheels.frSteering};
 });
 assert.ok(terrainProbe.pivot,'front wheels must steer around separate pivots');
 assert.ok(terrainProbe.contacts.every(s=>Math.abs(s.difference)<.16),`tyre contact differs from world ground: ${JSON.stringify(terrainProbe.contacts)}`);
 assert.ok(terrainProbe.samples.every(s=>s.physics!==null && s.diff<.25),`vehicle terrain disagrees with world: ${JSON.stringify(terrainProbe.samples)}`);
 // Stand behind the parked car: the camera-to-avatar sightline must not
 // cut through the body (the usual home-spawn approach on a phone).
 await page.evaluate(()=>{const L=window.atlasLife,r=L._vehicle.rig,p=r.position(),q=r.rotation();
   const fx=2*(q.x*q.z+q.w*q.y),fz=1-2*(q.x*q.x+q.y*q.y);
   const [x,y]=L._unscene(p.x-fx*2.8,p.z-fz*2.8);L._place(x,y,L._ground(x,y));});
 await new Promise(r=>setTimeout(r,2000));
 const cameraHitsCar=await page.evaluate(()=>{const L=window.atlasLife,T=L._T,v=L._vehicle,
   c=new T.Vector3(...window.atlasWalk.snapshot().camera),m=L._motor(),p=L._scene(m.x,m.y),
   target=new T.Vector3(p[0],p[1]+1,p[2]);v.mesh.updateMatrixWorld(true);
   return new T.Raycaster(c,target.clone().sub(c).normalize(),0,c.distanceTo(target)).intersectObject(v.mesh,true).length;});
 assert.equal(cameraHitsCar,0,'parked car obstructs the walking camera');
 await page.screenshot({path:'docs/audit/21-drive-car-near-home.png'});
 await page.click('#farm-act');await page.waitForFunction(()=>window.atlasLife._drive,{timeout:30000});
 assert.equal(await page.evaluate(()=>window.__avatarSkins.visible),false,'avatar must be hidden while driving');
 await page.click('.pocket-map-button');
 await page.waitForSelector('#full-world-map:not([hidden])');
 await page.waitForFunction(()=>document.querySelector('.map-guidance')?.textContent.includes('Vehicle ·'),{timeout:30000});
 await page.click('.world-map-close');
 assert.equal(await page.$eval('#full-world-map',e=>e.hidden),true);
 assert.equal(await page.evaluate(()=>window.atlasLife._drive),true,'closing the map should not exit the vehicle');
 await new Promise(r=>setTimeout(r,2500));
 const cameraSamples=await page.evaluate(async()=>{const samples=[];for(let i=0;i<20;i++){await new Promise(requestAnimationFrame);const L=window.atlasLife,p=L._vehicle.rig.position(),c=window.atlasWalk.snapshot().camera;samples.push({x:c[0]-p.x,y:c[1]-p.y,z:c[2]-p.z,skin:window.__avatarSkins.visible});}return samples;});
 const yrange=Math.max(...cameraSamples.map(s=>s.y))-Math.min(...cameraSamples.map(s=>s.y));
 assert.ok(yrange<.35 && cameraSamples.every(s=>!s.skin),`seated camera or actor flicker: ${JSON.stringify(cameraSamples)}`);
 await page.screenshot({path:'docs/audit/22-drive-car-driving.png'});
 for (const [width,height] of [[412,915],[360,800],[800,360]]) for (const mirrored of [false,true]) {
   await page.evaluate(m=>document.querySelector('#world').classList.toggle('left-handed',m),mirrored);
   await page.setViewport({width,height,isMobile:true,hasTouch:true,deviceScaleFactor:1});
   const controls=await page.evaluate(()=>[...document.querySelectorAll('#drive-steering button, #drive-pedals button, #farm-act')].map(el=>{
     const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
     return {name:el.id||el.dataset.pedal,w:r.width,h:r.height,ok:!!hit&&(hit===el||el.contains(hit)),inside:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight};
   }));
   assert.ok(controls.length===6 && controls.every(x=>x.w>=44&&x.h>=44&&x.ok&&x.inside),`drive controls ${width}x${height} mirrored=${mirrored}: ${JSON.stringify(controls)}`);
   const hudOverlaps=await page.evaluate(()=>{const a=document.querySelector('#hud-resources').getBoundingClientRect();return ['#farm-act','.pocket-map-button','#hud-fuel'].filter(sel=>{const b=document.querySelector(sel).getBoundingClientRect();return a.left<b.right && a.right>b.left && a.top<b.bottom && a.bottom>b.top})});
   assert.deepEqual(hudOverlaps,[],`resource counters overlap driving controls at ${width}x${height}`);
   if(width===800 && !mirrored) await page.screenshot({path:'docs/audit/23-drive-car-landscape.png'});
 }
 await page.evaluate(()=>document.querySelector('#world').classList.remove('left-handed'));
 await page.setViewport({width:412,height:915,isMobile:true,hasTouch:true,deviceScaleFactor:1});
 for(const sel of ['.joystick','.world-top','.world-hud','#hud-day','#hotbar'])
   assert.equal(await page.$eval(sel,el=>getComputedStyle(el).display),'none',`${sel} clutters driving`);
 for(const sel of ['#hud-rupees','#hud-food','#hud-water','#hud-gold']) assert.notEqual(await page.$eval(sel,el=>getComputedStyle(el).display),'none',`${sel} should remain visible while driving`);
 assert.notEqual(await page.$eval('.walk-corner',el=>getComputedStyle(el).display),'none','map should remain visible while driving');
 assert.equal(await page.evaluate(()=>window.atlasLife.vehicleFuel),0,'empty resident tank not restored');
 // Empty tank prevents propulsion. The vehicle may roll slightly while settling.
 const cdp=await page.createCDPSession();
 const pedal=async s=>{const b=await (await page.$(s)).boundingBox();return {x:b.x+b.width/2,y:b.y+b.height/2}};
 let gas=await pedal('[data-pedal=forward]');
 const emptyStart=await page.evaluate(()=>window.atlasLife._vehicle.rig.position());
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...gas,id:1}]});
 await new Promise(r=>setTimeout(r,2500));
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 const emptyEnd=await page.evaluate(()=>window.atlasLife._vehicle.rig.position());
 assert.ok(Math.hypot(emptyEnd.x-emptyStart.x,emptyEnd.z-emptyStart.z)<.5,`empty tank moved: ${JSON.stringify({emptyStart,emptyEnd})}`);
 await page.click('#farm-act');await page.waitForFunction(()=>!window.atlasLife._drive,{timeout:30000});
 await page.evaluate(()=>window.__gameUI.openScreen('garage'));
 await page.waitForSelector('[data-refuel]');
 assert.ok(await page.$('.garage-stage img'),'selected resident garage must display the actual car preview');
 assert.equal(await page.$eval('.garage-fuel strong',el=>el.textContent),'0%');
 await page.screenshot({path:'docs/audit/24-drive-car-garage.png'});
 await page.click('[data-refuel]');
 assert.equal(await page.$eval('.garage-fuel strong',el=>el.textContent),'100%','refuel display is stale');
 assert.equal(await page.evaluate(()=>window.atlasLife.vehicleFuel),100,'refill failed');
 await page.click('#gs-close');
 await page.waitForFunction(()=>document.querySelector('#farm-act')?.dataset.key==='game.drive',{timeout:30000});
 await page.click('#farm-act');await page.waitForFunction(()=>window.atlasLife._drive,{timeout:30000});
 const fuelBefore=await page.evaluate(()=>window.atlasLife.vehicleFuel);
 const reverseStart=await page.evaluate(()=>{const r=window.atlasLife._vehicle.rig,p=r.position(),q=r.rotation();return {x:p.x,z:p.z,fx:2*(q.x*q.z+q.w*q.y),fz:1-2*(q.x*q.x+q.y*q.y)}});
 const reverse=await pedal('[data-pedal=reverse]');
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...reverse,id:5}]});
 await page.waitForFunction(b=>{const p=window.atlasLife._vehicle.rig.position();return (p.x-b.x)*b.fx+(p.z-b.z)*b.fz<-.1;},{timeout:30000},reverseStart);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 const before=await page.evaluate(()=>{const r=window.atlasLife._vehicle.rig,p=r.position(),q=r.rotation();return {x:p.x,z:p.z,fx:2*(q.x*q.z+q.w*q.y),fz:1-2*(q.x*q.x+q.y*q.y)}});
 gas=await pedal('[data-pedal=forward]'); const left=await pedal('[data-pedal=left]');
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...gas,id:1},{...left,id:2}]});
 await page.waitForFunction(b=>{const p=window.atlasLife._vehicle.rig.position();return (p.x-b.x)*b.fx+(p.z-b.z)*b.fz>.1 && (p.x-b.x)*b.fz-(p.z-b.z)*b.fx>.12;},{timeout:30000},before);
 assert.equal(await page.evaluate(()=>window.__gameUI.driveInput.steer),-1);
 await page.waitForFunction(()=>window.atlasLife._vehicle.mesh.userData.lamps.turn[1].emissiveIntensity>2,{timeout:10000});
 assert.ok(await page.evaluate(n=>window.atlasLife.vehicleFuel<n,fuelBefore),'fuel did not decrease');
 // Switch to right steering while maintaining throttle. Measure lateral travel
 // relative to the car's heading at the start of the right turn.
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[{...left,id:2}]});
 const rightStart=await page.evaluate(()=>{const r=window.atlasLife._vehicle.rig,p=r.position(),q=r.rotation();return {x:p.x,z:p.z,fx:2*(q.x*q.z+q.w*q.y),fz:1-2*(q.x*q.x+q.y*q.y)}});
 const right=await pedal('[data-pedal=right]');
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...gas,id:1},{...right,id:3}]});
 await page.waitForFunction(b=>{const p=window.atlasLife._vehicle.rig.position();return (p.x-b.x)*b.fz-(p.z-b.z)*b.fx<-.12;},{timeout:30000},rightStart);
 assert.equal(await page.evaluate(()=>window.__gameUI.driveInput.steer),1);
 const coastStart=await page.evaluate(()=>window.atlasLife._vehicle.rig.position());
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 assert.equal(await page.evaluate(()=>window.__gameUI.driveInput.throttle),0);
 await page.waitForFunction(s=>{const p=window.atlasLife._vehicle.rig.position();return Math.hypot(p.x-s.x,p.z-s.z)>.08},{timeout:15000},coastStart);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...gas,id:4}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
 assert.equal(await page.evaluate(()=>window.__gameUI.driveInput.throttle),0,'cancel left gas stuck');
 const brake=await pedal('[data-pedal=brake]');
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...brake,id:6}]});
 assert.equal(await page.evaluate(()=>window.__gameUI.driveInput.brake),1,'brake did not engage');
 await page.waitForFunction(()=>window.atlasLife._vehicle.mesh.userData.lamps.brake.every(m=>m.emissiveIntensity>2),{timeout:10000});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 assert.equal(await page.evaluate(()=>window.__gameUI.driveInput.brake),0,'brake did not release');
 await page.waitForFunction(()=>window.atlasLife._vehicle.mesh.userData.lamps.brake.every(m=>m.emissiveIntensity<1),{timeout:10000});
 const fuelAtBrake=await page.evaluate(()=>window.atlasLife.vehicleFuel);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...gas,id:7},{...brake,id:8}]});
 await new Promise(r=>setTimeout(r,800));
 assert.equal(await page.evaluate(()=>window.__gameUI.driveInput.brake),1);
 assert.equal(await page.evaluate(()=>window.atlasLife.vehicleFuel),fuelAtBrake,'braking should cut engine fuel use');
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await cdp.detach();
 await page.waitForFunction(()=>document.querySelector('#farm-act')?.dataset.key==='game.exitDrive',{timeout:30000});
 await page.click('#farm-act');await page.waitForFunction(()=>!window.atlasLife._drive,{timeout:30000});
 await page.evaluate(()=>window.dispatchEvent(new CustomEvent('atlas:resident-bound',{detail:''})));
 await page.waitForFunction(()=>!window.atlasLife.hasResident && !window.atlasLife._vehicle,{timeout:30000});
 assert.deepEqual(errors,[]);
 console.log('CAR: guest hidden → selected resident home → proximity entry → fuel/refill → reverse & steer → exit → unbound hidden PASS');
} finally { await browser.close(); await new Promise(r=>server.close(r)); }
