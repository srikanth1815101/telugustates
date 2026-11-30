// Exercise actual CC0 GLBs, not stand-in meshes: attachments must follow the
// active animation skeleton without modifying shared donor materials.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from '../static/vendor/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from '../static/vendor/jsm/libs/meshopt_decoder.module.js';
import {applyWardrobe} from '../static/js/avatar-wardrobe.js';
globalThis.ProgressEvent=class {};
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
async function load(name){const b=await readFile(`static/assets/models/${name}.glb`);return (await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene;}
for (const [gender,baseName,shirtName,hairName] of [['m','char_m_casual','char_m_hoodie','char_m_beach'],['f','char_f_casual','char_f_worker','char_f_adventurer']]) {
 const [base,shirt,hair]=await Promise.all([load(baseName),load(shirtName),load(hairName)]);
 applyWardrobe(base,{gender,choices:{},entries:[['top',shirtName,shirt],['hair',hairName,hair]]});
 let attached, baseMesh;base.traverse(o=>{if(o.userData?.wardrobePart==='top')attached=o;if(o.isSkinnedMesh&&!baseMesh&&!o.userData.wardrobeMaterial)baseMesh=o});
 assert.ok(attached && attached.visible,`${gender}: shirt not attached`);
 const donor=[];attached.traverse(o=>{if(o.isSkinnedMesh)donor.push(o)});
 assert.ok(donor.length && donor.every(m=>m.skeleton.bones.every(b=>baseMesh.skeleton.bones.includes(b))),`${gender}: attached parts do not follow base bones`);
 assert.ok(base.getObjectByName('Wardrobe_Hair'),`${gender}: hair not attached`);
 // A template can previously have been the player's customized character.
 // Reusing its original parts must not copy hidden state or nested additions.
 const reused=await load(baseName);
 applyWardrobe(reused,{gender,choices:{},entries:[['top',baseName,base],['hair',baseName,base]]});
 let reusedTop; reused.traverse(o=>{if(o.userData?.wardrobePart==='top')reusedTop=o});
 assert.ok(reusedTop?.visible,`${gender}: reused donor top stayed hidden`);
 const hairs=reused.getObjectByName('Wardrobe_Hair');
 assert.ok(hairs?.children.length && hairs.children.every(o=>o.visible),`${gender}: reused donor hair stayed hidden`);
 applyWardrobe(base,{gender,choices:{},entries:[]});
 assert.ok(!base.getObjectByName('Wardrobe_Hair'));assert.ok(!base.getObjectByName(attached.name) || base.getObjectByName(attached.name).visible);
}
console.log('check-wardrobe: PASS real modular GLBs, skeleton binding and reset');
