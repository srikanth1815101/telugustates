// Incorporate the licensed FBX vehicles in the game bundle. Inputs are local,
// ignored source files; never publish the FBX or standalone extracted models.
// Usage: node Hugo-Project/tools/embed-drive-car.mjs input.FBX atlas.jpg
import fs from 'node:fs';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import * as THREE from 'three';
const [fbxPath, texturePath] = process.argv.slice(2);
if (!fbxPath || !texturePath) throw Error('Expected FBX and extracted atlas paths');
globalThis.window={URL:{createObjectURL(){return ''}}};
globalThis.document={createElementNS(){return {addEventListener(){},removeEventListener(){},set src(_){}}}};
const bytes=fs.readFileSync(fbxPath);
const source=new FBXLoader().parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
source.updateMatrixWorld(true);
// Wheel and glass meshes are named in the supplied FBX; truck cabs a01/a02
// point along +X, the rest along +Z. Trailer/implement geometry stays attached.
const specs=[
 ['car_a01_002','Car · wagon',['Cylinder259'],['Object456'],'z',2.28],
 ['car_a02_002','Car · pickup',['Object463'],['Object464'],'z',2.28],
 ['car_a01_003','Car · wagon B',['Cylinder261'],['Object571'],'z',2.28],
 ['car_a02_003','Car · pickup B',['Object578'],['Object579'],'z',2.28],
 ['car_a03_001','Car · trailer',['Object445'],['Object447'],'z',2.28,['Object444']],
 ['truck_a01_001','Truck · cargo',['Cylinder164','Object469'],['Object296'],'x',3.2],
 ['truck_a02_001','Truck · covered',['Cylinder160','Object470'],['Object290'],'x',3.2],
 ['truck_a03_001','Truck · utility',['Cylinder168','Object467'],['Object302'],'z',3.2],
 ['truck_a04_001','Truck · flatbed',['Cylinder171','Object465'],['Object307'],'z',3.2],
 ['tractor_a01_001','Tractor · cultivator',['Cylinder133'],['Object178'],'z',2.4],
 ['tractor_a02_001','Tractor · implement',['Cylinder146'],['Object182'],'z',2.4],
 ['tractor_a03_001','Tractor · trailer',['Cylinder138'],['Object180'],'z',2.4,['Object477']],
];
const texture=fs.readFileSync(texturePath), encoded={}, catalog=[];
for(const [id,label,wheelNames,glassNames,axis,wheelbase,trailerWheelNames=[]] of specs) {
 const root=source.getObjectByName(id);
 if(!root) throw Error(`Missing ${id}`);
 // First transform every source vertex to the common +Z-forward frame.
 const rotate=v=>axis==='x'?new THREE.Vector3(-v.z,v.y,v.x):v.clone();
 const all=[], wheelBounds=new THREE.Box3(), allBounds=new THREE.Box3();
 for(const child of root.children) {
  if(!child.isMesh) continue;
  const pos=child.geometry.attributes.position, norm=child.geometry.attributes.normal, uv=child.geometry.attributes.uv;
  const nm=new THREE.Matrix3().getNormalMatrix(child.matrixWorld);
  for(let i=0;i<pos.count;i+=3) {
   const vertices=[];
   for(let j=0;j<3;j++) {
    const p=rotate(new THREE.Vector3().fromBufferAttribute(pos,i+j).applyMatrix4(child.matrixWorld));
    const n=rotate(new THREE.Vector3().fromBufferAttribute(norm,i+j).applyMatrix3(nm).normalize());
    vertices.push({p,n,u:uv.getX(i+j),v:1-uv.getY(i+j)}); allBounds.expandByPoint(p);
    if(wheelNames.includes(child.name)) wheelBounds.expandByPoint(p);
   }
   all.push({name:child.name,vertices});
  }
 }
 if(wheelBounds.isEmpty()) throw Error(`${id}: missing wheel mesh`);
 const wc=wheelBounds.getCenter(new THREE.Vector3()), buckets={body:[],glass:[],fl:[],fr:[],rl:[],rr:[]};
 // Connected wheel components preserve the two distinct rear axles of the
 // trucks and the wheels of attached trailers. Shared axle bars stay fixed.
 const componentKeys=new Map(), parts=[];
 for (const meshName of [...wheelNames,...trailerWheelNames]) {
  const tris=all.filter(t=>t.name===meshName), parent=tris.map((_,i)=>i), seen=new Map();
  const find=i=>parent[i]===i?i:parent[i]=find(parent[i]);
  for(let i=0;i<tris.length;i++) for(const {p} of tris[i].vertices) {
   const coord=[p.x,p.y,p.z].map(x=>Math.round(x*10000)).join(':');
   if(seen.has(coord)) {const a=find(i), b=find(seen.get(coord));if(a!==b)parent[a]=b;} else seen.set(coord,i);
  }
  const groups=new Map();
  for(let i=0;i<tris.length;i++) {const r=find(i);if(!groups.has(r))groups.set(r,[]);groups.get(r).push(tris[i]);}
  for(const triangles of groups.values()) {
   const box=new THREE.Box3();for(const t of triangles)for(const v of t.vertices)box.expandByPoint(v.p);
   if(box.min.x < wc.x && box.max.x > wc.x) continue; // fixed cross-car axle
   parts.push({triangles, pos:box.getCenter(new THREE.Vector3()), trailer:trailerWheelNames.includes(meshName)});
  }
 }
 const tolerance=wheelBounds.getSize(new THREE.Vector3()).z*.02;
 const axes=(groups)=>{
  const values=[];
  for(const part of groups.sort((a,b)=>a.pos.z-b.pos.z)) {
   if(!values.some(z=>Math.abs(z-part.pos.z)<tolerance))values.push(part.pos.z);
  }
  return values.sort((a,b)=>a-b);
 };
 const primaryAxes=axes(parts.filter(p=>!p.trailer)), trailerAxes=axes(parts.filter(p=>p.trailer));
 if(primaryAxes.length<2) throw Error(`${id}: expected front and rear axles`);
 for(const part of parts) {
  const aa=part.trailer?trailerAxes:primaryAxes;
  const ix=aa.reduce((best,z,i)=>Math.abs(z-part.pos.z)<Math.abs(aa[best]-part.pos.z)?i:best,0);
  const side=part.pos.x<wc.x?'l':'r';
  let key;
  if(!part.trailer && ix===0) key='r'+side;
  else if(!part.trailer && ix===aa.length-1) key='f'+side;
  else key=`extra_${part.trailer?'trailer':'axle'}_${ix}_${side}`;
  if(!buckets[key]) buckets[key]=[];
  for(const tri of part.triangles) componentKeys.set(tri,key);
 }
 for(const tri of all) {
  const key=componentKeys.get(tri) || (glassNames.includes(tri.name)?'glass':'body');
  buckets[key].push(...tri.vertices);
 }
 const bounds={};
 for(const k of Object.keys(buckets).filter(k=>k!=='body'&&k!=='glass')) {
  bounds[k]=new THREE.Box3(); for(const v of buckets[k]) bounds[k].expandByPoint(v.p);
 }
 for(const k of ['fl','fr','rl','rr']) if(!bounds[k]||bounds[k].isEmpty()) throw Error(`${id}: empty ${k}`);
 const pivots=Object.fromEntries(Object.keys(bounds).map(k=>[k,bounds[k].getCenter(new THREE.Vector3())]));
 const front=(pivots.fl.z+pivots.fr.z)/2, rear=(pivots.rl.z+pivots.rr.z)/2;
 const factor=wheelbase/(front-rear), centre=new THREE.Vector3(wc.x,allBounds.min.y,(front+rear)/2);
 if(!Number.isFinite(factor)||factor<=0) throw Error(`${id}: invalid wheelbase`);
 const doc=new Document(), buf=doc.createBuffer();
 const tex=doc.createTexture('shared atlas').setImage(texture).setMimeType('image/jpeg');
 const paint=doc.createMaterial('paint and trim').setBaseColorTexture(tex).setMetallicFactor(0).setRoughnessFactor(.8);
 const glass=doc.createMaterial('window glass').setBaseColorFactor([.43,.68,.78,.35]).setAlphaMode('BLEND').setDoubleSided(true).setMetallicFactor(.12).setRoughnessFactor(.12);
 const scene=doc.createScene('Incorporated vehicle');
 for(const [key,vertices] of Object.entries(buckets)) {
  if(!vertices.length) continue;
  const pivot=pivots[key]||centre, xyz=[], normals=[], uvs=[];
  for(const {p,n,u,v} of vertices) {
   xyz.push((p.x-pivot.x)*factor,(p.y-pivot.y)*factor,(p.z-pivot.z)*factor);
   normals.push(n.x,n.y,n.z);uvs.push(u,v);
  }
  const access=(type,data)=>doc.createAccessor().setType(type).setArray(new Float32Array(data)).setBuffer(buf);
  const prim=doc.createPrimitive().setAttribute('POSITION',access('VEC3',xyz)).setAttribute('NORMAL',access('VEC3',normals)).setAttribute('TEXCOORD_0',access('VEC2',uvs)).setMaterial(key==='glass'?glass:paint);
  const name={body:'DriveCar',glass:'DriveCar_Glass',fl:'DriveCar_FrontLeftWheel',fr:'DriveCar_FrontRightWheel',rl:'DriveCar_BackLeftWheel',rr:'DriveCar_BackRightWheel'}[key] || `DriveCar_ExtraWheel_${key}`;
  const node=doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim));
  if(pivots[key]) node.setTranslation([(pivot.x-centre.x)*factor,(pivot.y-centre.y)*factor,(pivot.z-centre.z)*factor]);
  scene.addChild(node);
 }
 await MeshoptEncoder.ready;
 await doc.transform(dedup(), prune(), meshopt({encoder:MeshoptEncoder}));
 // Keep UVs alive during pruning, then share the atlas once in the bundle.
 paint.setBaseColorTexture(null); tex.dispose();
 const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder});
 const data=await io.writeBinary(doc); encoded[id]=Buffer.from(data).toString('base64');
 const dims=allBounds.getSize(new THREE.Vector3()).multiplyScalar(factor);
 catalog.push({id,label,category:id.split('_')[0],length:+dims.z.toFixed(3),width:+dims.x.toFixed(3),height:+dims.y.toFixed(3)});
 console.log(id,`${Math.round(data.length/1024)} kB`, 'size',dims.toArray().map(x=>x.toFixed(2)).join('×'));
}
const target='Hugo-Project/static/js/drive-vehicle-data.js';
// The whole collection, not standalone model files, loads lazily when the
// player approaches a selected resident's vehicle or requests a preview.
const data='// Generated by tools/embed-drive-car.mjs; licensed asset data.\nexport const embeddedDriveAtlas = '+JSON.stringify(texture.toString('base64'))+';\nexport const embeddedDriveVehicles = '+JSON.stringify(encoded)+';\n';
fs.writeFileSync(target,data);
fs.writeFileSync('Hugo-Project/static/js/vehicle-catalog.js','// Generated from the licensed FBX by tools/embed-drive-car.mjs.\nexport const VEHICLES = '+JSON.stringify(catalog,null,2)+';\nexport const DEFAULT_VEHICLE = VEHICLES[0].id;\n');
