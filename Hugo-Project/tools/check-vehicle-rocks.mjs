// Real Rapier heightfield and rock mesh: wheels must ride a low rock rather
// than passing through it, and scenery is removed as it streams out.
import assert from 'node:assert/strict';
import { AtlasPhysics } from '../static/js/physics.js';
import { createVehicleRig } from '../static/js/vehicles.js';
import { syncVehicleRocks } from '../static/js/vehicle-rocks.js';
import { ACRE } from '../static/js/metres.js';
const physics=await AtlasPhysics.create({heightAt:()=>0,tileSize:64,grid:64});
physics.syncTiles(0,0);physics.flush();
const o=Object.assign([0,-5/ACRE,1.4/ACRE,.25],{kind:'rock',base:0,top:[
 [[-1,-1,0],[1,-1,0],[0,0,.25]],[[1,-1,0],[1,1,0],[0,0,.25]],
 [[1,1,0],[-1,1,0],[0,0,.25]],[[-1,1,0],[-1,-1,0],[0,0,.25]],
]});
const active=new Map(), origin={x:0,z:0}, toScene=(x,y)=>[x*ACRE,0,-y*ACRE];
syncVehicleRocks(physics,active,[o],origin,toScene,{x:0,z:0});
assert.equal(active.size,1);
assert.ok(Math.abs(physics.groundY(0,5)-.25)<.01,'rock top must be a physical surface');
const rig=createVehicleRig({R:physics.R,world:physics.world,y:.95});
let travel=0,shortest=1;
for(let i=0;i<850;i++) {
 rig.input(i<200?0:1,0,i<200?1:0);physics.step(1/120,dt=>rig.step(dt));
 if(rig.position().z>2 && rig.position().z<7) shortest=Math.min(shortest,rig.controller.wheelSuspensionLength(0)??1);
 travel=rig.position().z;
}
assert.ok(travel>8,`car failed to cross the low rock: ${travel}`);
assert.ok(shortest<.31,`wheel suspension did not rise on the rock: ${shortest}`);
syncVehicleRocks(physics,active,[],origin,toScene,{x:0,z:40});
assert.equal(active.size,0);assert.ok(Math.abs(physics.groundY(0,5))<.01,'stale rock collider');
physics.world.free();console.log('check-vehicle-rocks PASS wheel rides over low rock and streams out');
