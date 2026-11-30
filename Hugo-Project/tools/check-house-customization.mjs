// Exercise roof overrides against actual resident house geometry definitions.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { residentDesign, models } from '../static/js/resident-design.js';
import { makeHouse } from '../static/js/resident-forms.js';
import { ACRE } from '../static/js/metres.js';
const catalog=JSON.parse(await readFile('public/catalog.json','utf8'));
const seen=new Set();
for(const row of catalog.houses) {
 const archetype=row.house?.archetype;
 if(seen.has(archetype))continue;
 const record=residentDesign(structuredClone(row));seen.add(archetype);
 const h=record.house, scene={t:{at:()=>({})},ground:()=>0,xyz:(x,y,z)=>[(x-h.centre[0])*ACRE,z,(y-h.centre[1])*ACRE],roomDetail:new Set()};
 for(const shape of ['tile','thatch','sheet','flat']) {
   const rendered=[];
   makeHouse(scene,{...h,custom_roof_shape:shape},record.u,0,1,(kind,geometry)=>rendered.push([kind,geometry]));
   assert.ok(rendered.length>0,`${archetype} ${shape} did not render`);
   if(shape==='flat') assert.ok(!rendered.some(([kind])=>kind==='roof-shell'),`${archetype} flat roof still has roof shell`);
   else assert.ok(rendered.some(([kind,geometry])=>kind==='roof-shell' && geometry===({tile:'hipped',thatch:'thatchHips',sheet:'gabled'})[shape]),`${archetype} ${shape} did not use expected geometry`);
 }
 const decorated=[];
 makeHouse(scene,{...h,custom_furniture:'bench',custom_garden:'pots',custom_decor:'lantern',custom_fence:'white'},record.u,0,1,(kind,geometry,...args)=>decorated.push({kind,geometry,args}));
 for(const kind of ['decor-bench','decor-pot','decor-plant','decor-lantern']) assert.ok(decorated.some(x=>x.kind===kind),`${archetype} missing ${kind}`);
 if(h.yard) assert.ok(decorated.some(x=>x.kind==='yard-slab' && x.args[6]==='#e9e4ce'),`${archetype} fence finish missing`);
 if(seen.size===models.length)break;
}
assert.ok(seen.size>0,'no sample houses');
console.log(`check-house-customization: PASS four roof variants for ${seen.size} resident archetypes`);
