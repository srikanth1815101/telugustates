// A coarse heightfield can put the physics road metres above or below the
// visible terrain. Check sub-tile features and seams using Rapier raycasts.
import assert from 'node:assert/strict';
import { AtlasPhysics } from '../static/js/physics.js';
import { createVehicleRig } from '../static/js/vehicles.js';
const heightAt = (x,z) => 2*Math.sin(x/5) + Math.cos(z/4);
const p = await AtlasPhysics.create({ heightAt, tileSize:64, grid:64 });
p.syncTiles(0,0); p.flush();
let worst = 0;
for (let x=-31.5;x<=31.5;x+=2.25) for (let z=-31.5;z<=31.5;z+=2.25) {
  const actual = p.groundY(x,z);
  assert.ok(actual !== null, `missing collider at ${x},${z}`);
  worst=Math.max(worst,Math.abs(actual-heightAt(x,z)));
}
assert.ok(worst<.04,`vehicle terrain deviates from visible surface by ${worst}m`);
p.syncTiles(64.2,0);p.flush();
for(const x of [63.9,64,64.1]) assert.ok(Math.abs(p.groundY(x,1.2)-heightAt(x,1.2))<.04,'terrain tile seam');
p.world.free(); console.log(`check-vehicle-terrain PASS worst=${worst.toFixed(4)}m`);

// Parked vehicles must still be allowed to settle vertically. On level
// ground their ground-based visual is offset by the measured rest height.
const flat=await AtlasPhysics.create({heightAt:()=>0,tileSize:64,grid:64});
flat.syncTiles(0,0); flat.flush();
const rig=createVehicleRig({R:flat.R,world:flat.world,y:.95});
for(let i=0;i<600;i++) {
  rig.input(0,0,1); flat.step(1/120,dt=>rig.step(dt));
  if(i>84) { const v=rig.chassis.linvel(); rig.chassis.setLinvel({x:0,y:v.y,z:0},true); }
}
assert.ok(Math.abs(rig.position().y-.7694)<.01, `unexpected parked ride height ${rig.position().y}`);
rig.chassis.setLinvel({x:0,y:5,z:0},true);
assert.equal(rig.speed(),0,'vertical suspension movement must not register as driving speed');
flat.world.free();
console.log('check-vehicle-terrain PASS parked suspension settles');
