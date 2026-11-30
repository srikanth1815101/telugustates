// Direction, braking and stability regression on a real Rapier raycast rig.
import assert from 'node:assert/strict';
import { AtlasPhysics } from '../static/js/physics.js';
import { createVehicleRig } from '../static/js/vehicles.js';

async function scenario({throttle, steer, slope=0, powerLevel=0}) {
  const p=await AtlasPhysics.create({heightAt:(x)=>Math.max(-10,Math.min(10,x*slope)),tileSize:100,grid:32});
  p.syncTiles(0,0);p.flush();
  const rig=createVehicleRig({R:p.R,world:p.world,x:0,y:.95,z:0,yaw:0});
  rig.setPowerLevel(powerLevel);
  const tick=(t,s,b=0)=>{rig.input(t,s,b);rig.step(1/120);p.step(1/120)};
  for(let i=0;i<240;i++) tick(0,0,1);
  const start=rig.position();
  let minUp=1;
  for(let i=0;i<360;i++) {
    tick(throttle,steer);
    const q=rig.rotation();minUp=Math.min(minUp,1-2*(q.x*q.x+q.z*q.z));
  }
  const finish=rig.position();
  for(let i=0;i<240;i++)tick(0,0,1);
  const stopped=rig.position();
  const result={dx:finish.x-start.x,dz:finish.z-start.z,minUp,brakeDrift:Math.hypot(rig.chassis.linvel().x,rig.chassis.linvel().z),stopDistance:Math.hypot(stopped.x-finish.x,stopped.z-finish.z)};
  p.world.free();return result;
}
const forward=await scenario({throttle:1,steer:0});
const reverse=await scenario({throttle:-1,steer:0});
const upgraded=await scenario({throttle:1,steer:0,powerLevel:3});
assert.ok(upgraded.dz > forward.dz + 3, `engine upgrade should increase travel: ${upgraded.dz} vs ${forward.dz}`);
// Camera looks along +Z: screen right is chassis -X.
const left=await scenario({throttle:1,steer:1});
const right=await scenario({throttle:1,steer:-1});
const slope=await scenario({throttle:1,steer:0,slope:.12});
assert.ok(forward.dz>3,`forward must follow the +Z bonnet: ${JSON.stringify(forward)}`);
assert.ok(reverse.dz > -20,`reverse speed must be limited: ${JSON.stringify(reverse)}`);
assert.ok(reverse.dz< -2,`reverse must go backwards: ${JSON.stringify(reverse)}`);
assert.ok(right.dx< -1 && left.dx>1,`steering directions: ${JSON.stringify({right,left})}`);
for(const [name, result] of Object.entries({forward,reverse,right,left,slope})) {
  assert.ok(result.minUp>.98,`${name} tipped over: ${JSON.stringify(result)}`);
  assert.ok(result.brakeDrift<.4,`${name} failed to brake: ${JSON.stringify(result)}`);
}
console.log('check-driving PASS',JSON.stringify({forward,reverse,right,left,slope}));

// Frame-rate independence and the real atlas-scale coordinate regression.
// At 230 km, Rapier's float position rounds away small per-tick movement;
// scene coordinates must be translated into a local physics frame.
async function frameScenario(fps, sceneBase) {
  const origin={x:sceneBase,z:sceneBase};
  const p=await AtlasPhysics.create({heightAt:()=>0,tileSize:100,grid:32});
  p.syncTiles(0,0);p.flush();
  const rig=createVehicleRig({R:p.R,world:p.world,x:sceneBase,y:.95,z:sceneBase,yaw:0,origin});
  const frame=(t,b)=>{rig.input(t,0,b);p.step(1/fps,dt=>rig.step(dt))};
  for(let i=0;i<fps*2;i++)frame(0,1);
  const start=rig.position();
  for(let i=0;i<fps*3;i++)frame(1,0);
  const end=rig.position();
  const out={distance:end.z-start.z,local:rig.chassis.translation(),scene:end};
  assert.ok(Math.abs(out.local.z)<100, 'physics should stay in local coordinates');
  assert.ok(Math.abs(rig.serialise().z-end.z)<1e-6, 'serialized position must stay in scene coordinates');
  p.world.free();return out;
}
const originRun=await frameScenario(120,0);
for(const fps of [15,30,60,120,144]) {
  const far=await frameScenario(fps,231802);
  assert.ok(Math.abs(far.distance-originRun.distance)<.35,
    `${fps} fps or large map coordinates change travel: ${far.distance} vs ${originRun.distance}`);
}
console.log('check-driving PASS local coordinates and 15–144 fps consistency');

// Releasing the accelerator should coast, while the brake should slow it.
const coastPhysics=await AtlasPhysics.create({heightAt:()=>0,tileSize:100,grid:32});
coastPhysics.syncTiles(0,0);coastPhysics.flush();
const coastRig=createVehicleRig({R:coastPhysics.R,world:coastPhysics.world,y:.95});
const coastTick=(t,b)=>{coastRig.input(t,0,b);coastPhysics.step(1/120,dt=>coastRig.step(dt));};
for(let i=0;i<240;i++) coastTick(0,1);
for(let i=0;i<360;i++) coastTick(1,0);
const beforeCoast=coastRig.speed(), startCoast=coastRig.position();
for(let i=0;i<120;i++) coastTick(0,0);
const afterCoast=coastRig.speed(), distanceCoast=coastRig.position().z-startCoast.z;
assert.ok(beforeCoast>3 && afterCoast>beforeCoast*.45 && distanceCoast>2,`release should coast: ${beforeCoast}, ${afterCoast}, ${distanceCoast}`);
for(let i=0;i<240;i++) coastTick(0,1);
assert.ok(coastRig.speed()<1,'brake should stop the vehicle');
coastPhysics.world.free();
console.log('check-driving PASS coasting and braking');
