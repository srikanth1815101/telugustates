// Direction, braking and stability regression on a real Rapier raycast rig.
import assert from 'node:assert/strict';
import { AtlasPhysics } from '../static/js/physics.js';
import { createVehicleRig } from '../static/js/vehicles.js';

async function scenario({throttle, steer, slope=0}) {
  const p=await AtlasPhysics.create({heightAt:(x)=>Math.max(-10,Math.min(10,x*slope)),tileSize:100,grid:32});
  p.syncTiles(0,0);p.flush();
  const rig=createVehicleRig({R:p.R,world:p.world,x:0,y:.95,z:0,yaw:0});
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
const right=await scenario({throttle:1,steer:1});
const left=await scenario({throttle:1,steer:-1});
const slope=await scenario({throttle:1,steer:0,slope:.12});
assert.ok(forward.dz>3,`forward must follow the +Z bonnet: ${JSON.stringify(forward)}`);
assert.ok(reverse.dz > -20,`reverse speed must be limited: ${JSON.stringify(reverse)}`);
assert.ok(reverse.dz< -2,`reverse must go backwards: ${JSON.stringify(reverse)}`);
assert.ok(right.dx>1 && left.dx< -1,`steering directions: ${JSON.stringify({right,left})}`);
for(const [name, result] of Object.entries({forward,reverse,right,left,slope})) {
  assert.ok(result.minUp>.98,`${name} tipped over: ${JSON.stringify(result)}`);
  assert.ok(result.brakeDrift<.4,`${name} failed to brake: ${JSON.stringify(result)}`);
}
console.log('check-driving PASS',JSON.stringify({forward,reverse,right,left,slope}));
