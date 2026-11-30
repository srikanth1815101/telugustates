// Mix CC0 Quaternius modular parts using the active character's animated bones.
// The realistic and classic walkers have different rigs and cannot use these parts.
import * as T from '../vendor/three.module.min.js';
import { loadGameModel } from './game-models.js';
const KEY='atlas-wardrobe-v1';
export const WARDROBE = {
  m: {
    top:['char_m_casual','char_m_hoodie','char_m_farmer','char_m_worker','char_m_suit'],
    bottom:['char_m_casual','char_m_hoodie','char_m_farmer','char_m_worker','char_m_suit'],
    feet:['char_m_casual','char_m_hoodie','char_m_farmer','char_m_worker','char_m_suit'],
    hair:['char_m_casual','char_m_hoodie','char_m_beach','char_m_adventurer','char_m_king'],
  },
  f: {
    top:['char_f_casual','char_f_adventurer','char_f_worker','char_f_punk','char_f_suit'],
    bottom:['char_f_casual','char_f_adventurer','char_f_worker','char_f_punk','char_f_suit'],
    feet:['char_f_casual','char_f_adventurer','char_f_worker','char_f_punk','char_f_suit'],
    hair:['char_f_casual','char_f_adventurer','char_f_punk','char_f_soldier','char_f_scifi'],
  },
};
export const wardrobeGender = id => /^char_([mf])_/.exec(id || '')?.[1] || null;
function data() { try {const x=JSON.parse(localStorage.getItem(KEY)||'{}');return x && typeof x==='object'&&!Array.isArray(x)?x:{};} catch {return {};} }
export function readWardrobe(gender) {
  const saved=data()[gender]||{}, opts=WARDROBE[gender];
  if (!opts) return null;
  return Object.fromEntries(Object.keys(opts).map(part=>[part,opts[part].includes(saved[part])?saved[part]:null]));
}
export function writeWardrobe(gender,part,id) {
  const opts=WARDROBE[gender];
  if (!opts || !Object.hasOwn(opts,part) || (id !== null && !opts[part].includes(id))) return null;
  const all=data(), current=readWardrobe(gender);current[part]=id;all[gender]=current;
  try {localStorage.setItem(KEY,JSON.stringify(all));return current;} catch {return null;}
}
function findPart(root,part) {
  if (!root) return null;
  let found=null; const re=part==='bottom'?/_(legs|pants)$/i:new RegExp('_'+(part==='top'?'body':part==='feet'?'feet':'head')+'$','i');
  root.traverse(o=>{if (!found && re.test(o.name)) found=o;}); return found;
}
function skinnedMeshes(node) { const meshes=[];node?.traverse(o=>{if(o.isSkinnedMesh)meshes.push(o)});return meshes; }
function isHair(mesh) {return /hair/i.test(mesh.material?.name||'');}
function isOriginal(mesh) {
  for (let node=mesh;node;node=node.parent) if (node.userData?.wardrobeAdded) return false;
  return true;
}
function discard(node) {
  node.traverse(o=>{if(o.userData.wardrobeMaterial) { (Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m?.dispose()); }});
  node.removeFromParent();
}
/** Load before touching the live scene, allowing callers to reject stale requests. */
export async function prepareWardrobe(id) {
  const gender=wardrobeGender(id), choices=readWardrobe(gender);
  if (!choices) return null;
  const entries=await Promise.all(Object.entries(choices).filter(([,name])=>name).map(async([part,name])=>[part,name,await loadGameModel(name)]));
  return {gender,choices,entries};
}
/** Replace selected parts while leaving skin, skeleton and animations intact. */
export function applyWardrobe(root, prepared) {
  if (!root || !prepared) return;
  // Restore original parts and discard previous replacement materials.
  const old=[];
  root.traverse(o=>{if(o.userData.wardrobeAdded) old.push(o);else if(o.userData.wardrobeHidden){o.visible=true;delete o.userData.wardrobeHidden;}});
  old.forEach(discard);
  const baseMesh=skinnedMeshes(root)[0];
  if (!baseMesh?.skeleton) return;
  const bones=new Map(baseMesh.skeleton.bones.map(b=>[b.name,b]));
  const rebind = node => {
    for (const mesh of skinnedMeshes(node)) {
      const donor=mesh.skeleton, mapped=donor?.bones.map(b=>bones.get(b.name));
      if (!mapped || mapped.some(b=>!b)) return false;
      mesh.bind(new T.Skeleton(mapped,donor.boneInverses.map(m=>m.clone())),mesh.bindMatrix.clone());
      const copy=m=>m.clone();mesh.material=Array.isArray(mesh.material)?mesh.material.map(copy):copy(mesh.material);
      mesh.userData.wardrobeMaterial=true;
    }
    return true;
  };
  for (const [part,name,donor] of prepared.entries) {
    const target=findPart(root,part), source=findPart(donor,part);
    if (!target || !source || !target.parent || name==null) continue;
    if (part==='hair') {
      const sourceHair=skinnedMeshes(source).filter(m=>isHair(m) && isOriginal(m)), targetHair=skinnedMeshes(target).filter(isHair);
      // Don't remove hats or paint an artificial hairline for heads without hair.
      if (!sourceHair.length || !targetHair.length) continue;
      const group=new T.Group(); group.name='Wardrobe_Hair';group.userData.wardrobeAdded=true;
      for (const m of sourceHair) { const clone=m.clone(); clone.visible=true;delete clone.userData.wardrobeHidden; if (!rebind(clone)) continue;group.add(clone); }
      if (!group.children.length) continue;
      targetHair.forEach(m=>{m.userData.wardrobeHidden=true;m.visible=false;});
      target.add(group);
    } else {
      const replacement=source.clone(true);
      replacement.visible=true; delete replacement.userData.wardrobeHidden;
      if (!rebind(replacement)) continue;
      replacement.userData.wardrobeAdded=true;replacement.userData.wardrobePart=part;replacement.userData.wardrobeSource=name;
      target.userData.wardrobeHidden=true;target.visible=false;
      target.parent.add(replacement);
    }
  }
}
