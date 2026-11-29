// Render catalogue thumbnails from the incorporated game models. No extracted
// model files are written. Run after `npm run build`.
import {createServer} from 'node:http';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {existsSync,statSync} from 'node:fs';
import {resolve,join,extname} from 'node:path';
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import {VEHICLES} from '../static/js/vehicle-catalog.js';
const root=resolve('Hugo-Project/public');
const types={'.js':'text/javascript','.wasm':'application/wasm','.png':'image/png','.jpg':'image/jpeg','.html':'text/html'};
const server=createServer(async(req,res)=>{try{let f=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://x').pathname));if(f!==root&&!f.startsWith(root+'/'))return res.writeHead(403).end();if(existsSync(f)&&statSync(f).isDirectory())f=join(f,'index.html');res.writeHead(200,{'Content-Type':types[extname(f)]||'application/octet-stream'});res.end(await readFile(f));}catch{res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await puppeteer.launch({args:chromium.args,executablePath:await chromium.executablePath(),headless:'shell',env:{...process.env,LD_LIBRARY_PATH:'/tmp/atlas-al2023-lib'}});
try {
 const page=await browser.newPage();page.on('console',msg=>console.log('browser:',msg.text()));page.on('pageerror',e=>console.log('pageerror:',e.message));await page.setViewport({width:640,height:480,deviceScaleFactor:1});
 await page.goto(`http://127.0.0.1:${server.address().port}/js/vehicle-catalog.js`);
 await page.evaluate(async()=>{
  const map=document.createElement('script');map.type='importmap';map.textContent=JSON.stringify({imports:{three:'/vendor/three.module.min.js'}});document.head.append(map);
  const T=await import('/vendor/three.module.min.js');
  const models=await import('/js/game-models.js');
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  renderer.setSize(640,480);renderer.setPixelRatio(1);renderer.setClearColor(0,0);
  renderer.outputColorSpace=T.SRGBColorSpace;
  const scene=new T.Scene();scene.add(new T.HemisphereLight(0xffffff,0x596253,2.4));
  const key=new T.DirectionalLight(0xffffff,2);key.position.set(5,10,7);scene.add(key);
  window.previewVehicle=async(id)=>{
   const model=(await models.loadDriveVehicle(id)).clone(true);scene.add(model);
   const box=new T.Box3().setFromObject(model),center=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3());
   const camera=new T.PerspectiveCamera(35,640/480,.1,1000);
   const scale=Math.max(size.x*1.2,size.y*1.8,size.z*.75,2);
   camera.position.copy(center).add(new T.Vector3(scale*1.1,scale*.65,scale*1.45));camera.lookAt(center);
   renderer.render(scene,camera);const png=renderer.domElement.toDataURL('image/png');scene.remove(model);return png;
  };
 });
 await mkdir('Hugo-Project/static/art/vehicle-previews',{recursive:true});
 for(const vehicle of VEHICLES){const data=await page.evaluate(id=>window.previewVehicle(id),vehicle.id);await writeFile(`Hugo-Project/static/art/vehicle-previews/${vehicle.id}.png`,Buffer.from(data.split(',')[1],'base64'));console.log(vehicle.id);}
} finally {await browser.close();await new Promise(r=>server.close(r));}
