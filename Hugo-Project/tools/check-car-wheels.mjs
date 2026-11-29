import assert from 'node:assert/strict';
import * as THREE from 'three';
import { makeSteeringPivot, prepareWheelSuspension, animateCarWheels } from '../static/js/car-wheels.js';
const parent = new THREE.Group();
const wheel = new THREE.Group(); wheel.position.set(.7,.3,-1.2); parent.add(wheel);
const pivot=makeSteeringPivot(THREE,wheel);
const wheels={fl:wheel,flSteering:pivot};
prepareWheelSuspension(wheels);
let length=.3464, rotation=0;
const controller={wheelRotation:()=>rotation,wheelSuspensionLength:()=>length};
let previous;
for (const spin of [0, .5, 1.7, 3.14, 5.3]) {
  rotation=-spin; animateCarWheels(wheels,controller,.4); parent.updateMatrixWorld(true);
  const axle=new THREE.Vector3(1,0,0).transformDirection(wheel.matrixWorld);
  if(previous) assert.ok(axle.distanceTo(previous)<1e-7,'wheel axle wobbles as it spins');
  previous=axle;
  assert.ok(wheel.getWorldPosition(new THREE.Vector3()).distanceTo(new THREE.Vector3(.7,.3,-1.2))<1e-7,'wheel centre moved');
}
rotation=-1.7; animateCarWheels(wheels,controller,-.4); parent.updateMatrixWorld(true);
assert.ok(new THREE.Vector3(1,0,0).transformDirection(wheel.matrixWorld).distanceTo(previous)>.5,'steering did not change axle');

length=.40; animateCarWheels(wheels,controller,0);
assert.ok(Math.abs(pivot.position.y-(.3+.3464-.40))<1e-7,'wheel did not follow suspension');
rotation=3; animateCarWheels(wheels,controller,0);
assert.equal(wheel.rotation.x,-3,'reverse rotation was lost');
console.log('check-car-wheels PASS');
