// Local, per-vehicle paint and engine tune; all cars remain free to test.
import { VEHICLES } from './vehicle-catalog.js';
const KEY='atlas-vehicle-customization-v1';
export const VEHICLE_PAINTS=['#ffffff','#e8ad7e','#92b8ef','#ea8c8c','#f5d278','#b1d39e'];
export const UPGRADE_COSTS=[200,400,600];
function readAll() {
  try { const v=JSON.parse(localStorage.getItem(KEY)||'{}'); return v && typeof v==='object' && !Array.isArray(v) ? v : {}; }
  catch { return {}; }
}
export function readVehicleStyle(id) {
  const v=readAll()[id] || {};
  return {paint:VEHICLE_PAINTS.includes(v.paint) ? v.paint : '#ffffff', level:Number.isInteger(v.level) ? Math.max(0,Math.min(3,v.level)) : 0};
}
export function writeVehicleStyle(id, next) {
  if (!VEHICLES.some(v=>v.id===id)) return null;
  const all=readAll(), old=readVehicleStyle(id);
  const paint=VEHICLE_PAINTS.includes(next.paint) ? next.paint : old.paint;
  const level=Number.isInteger(next.level) ? Math.max(0,Math.min(3,next.level)) : old.level;
  const result={paint,level};
  try { all[id]=result; localStorage.setItem(KEY,JSON.stringify(all)); } catch { return null; }
  return result;
}
export function applyVehiclePaint(mesh, paint) {
  const body=mesh?.getObjectByName('DriveCar');
  if (!body?.material || !VEHICLE_PAINTS.includes(paint)) return false;
  if (!body.userData.ownPaintMaterial) {
    body.material=body.material.clone();
    body.userData.ownPaintMaterial=true;
  }
  body.material.color.set(paint); body.material.needsUpdate=true;
  return true;
}
