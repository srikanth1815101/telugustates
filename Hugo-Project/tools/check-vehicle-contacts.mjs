import assert from 'node:assert/strict';
import { vehicleCanTravel } from '../static/js/vehicle-contacts.js';
import { ACRE } from '../static/js/metres.js';
const q={x:0,y:0,z:0,w:1}, p=(x,z)=>({x,z,q}), origin={x:0,y:0};
const tree=[[0,-5/ACRE,.4/ACRE,5]];
assert.equal(vehicleCanTravel(p(0,0),p(0,8),origin,tree,[]),false,'swept path must stop at tree even after a slow frame');
assert.equal(vehicleCanTravel(p(0,0),p(4,2),origin,tree,[]),true,'clear path was blocked');
assert.equal(vehicleCanTravel(p(0,4),p(0,2),origin,tree,[]),true,'car must be able to reverse out of contact');
console.log('check-vehicle-contacts PASS');

// Actual Rapier chassis against the same sweep gate used by the game.
const {AtlasPhysics}=await import('../static/js/physics.js');
const {createVehicleRig}=await import('../static/js/vehicles.js');
const phys=await AtlasPhysics.create({heightAt:()=>0,tileSize:64,grid:64});phys.syncTiles(0,0);phys.flush();
const rig=createVehicleRig({R:phys.R,world:phys.world,y:.95});
const wall=[[0,-8/ACRE,.5/ACRE,5]];
let blocked=0;
for(let i=0;i<600;i++) {
  const prev=rig.position(), rot=rig.rotation();rig.input(1,0,0);phys.step(1/120,dt=>rig.step(dt));
  const pos=rig.position(), end=rig.rotation();
  if(!vehicleCanTravel({x:prev.x,z:prev.z,q:rot},{x:pos.x,z:pos.z,q:end},origin,wall,[])) {
    blocked++;const v=rig.chassis.linvel();rig.chassis.setTranslation({x:prev.x,y:pos.y,z:prev.z},true);rig.chassis.setRotation(rot,true);rig.chassis.setLinvel({x:0,y:v.y,z:0},true);rig.chassis.setAngvel({x:0,y:0,z:0},true);
  }
}
assert.ok(blocked>0 && rig.position().z<6.7,`rig crossed obstacle: ${JSON.stringify(rig.position())}`);
const stopped=rig.position().z;
for(let i=0;i<180;i++) {rig.input(-1,0,0);phys.step(1/120,dt=>rig.step(dt));}
assert.ok(rig.position().z<stopped-1,'vehicle cannot reverse after impact');
phys.world.free(); console.log('check-vehicle-contacts PASS Rapier stop and reverse');
const smallRock=Object.assign([0,-5/ACRE,.5/ACRE,.3],{kind:'rock'});
const largeRock=Object.assign([0,-5/ACRE,.5/ACRE,1.2],{kind:'rock'});
assert.equal(vehicleCanTravel(p(0,0),p(0,8),origin,[smallRock],[]),true,'low rock should not be a wall');
assert.equal(vehicleCanTravel(p(0,0),p(0,8),origin,[largeRock],[]),false,'large rock must block');
assert.equal(vehicleCanTravel(p(0,0),p(0,8),origin,[Object.assign([...smallRock],{kind:'tree'})],[]),false,'only rocks may be traversed');
console.log('check-vehicle-contacts PASS rock clearance');
