// A resident's locally selected colours are applied only to that house.
const KEY='atlas-house-colours-v1';
export const HOUSE_PALETTES={
  roof:['#a94f35','#cb743c','#b7a068','#6e94a7','#dfd3b7','#625e50'],
  wall:['#f4e6cc','#e2c09d','#bed7d1','#e4d99b','#d4b7a6','#cbd5b0'],
};
function allStyles() { try {const o=JSON.parse(localStorage.getItem(KEY)||'{}');return o && typeof o==='object' && !Array.isArray(o) ? o : {};} catch {return {};}}
export function readHouseStyle(id, styles = allStyles()) {
 const v=styles[id]||{};
 return Object.fromEntries(Object.keys(HOUSE_PALETTES).map(k=>[k,HOUSE_PALETTES[k].includes(v[k]) ? v[k] : null]));
}
export function writeHouseStyle(id, part, colour) {
 if (!id || !Object.hasOwn(HOUSE_PALETTES,part) || (colour!==null && !HOUSE_PALETTES[part].includes(colour))) return null;
 const all=allStyles(), style=readHouseStyle(id); style[part]=colour;
 try {all[id]=style;localStorage.setItem(KEY,JSON.stringify(all));} catch {return null;} return style;
}
export function readHouseStyles() { return allStyles(); }
export function withHouseStyle(id, house, styles) {
 const style=readHouseStyle(id, styles);
 return {...house, roof_color:style.roof || house.roof_color, wall_color:style.wall || house.wall_color};
}
