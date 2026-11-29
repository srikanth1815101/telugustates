// The authored model faces +Z; a walk-motor yaw of zero travels in scene -Z.
import assert from 'node:assert/strict';
import { modelFacingYaw } from '../static/js/avatar-skins.js';
for(const [X,Y] of [[0,1],[1,0],[0,-1],[-1,0],[.6,.8]]) {
  const motorYaw=Math.atan2(-X,Y), renderYaw=modelFacingYaw(motorYaw);
  const face=[Math.sin(renderYaw),Math.cos(renderYaw)];
  const len=Math.hypot(X,Y), travel=[X/len,-Y/len];
  assert.ok(face[0]*travel[0]+face[1]*travel[1]>.999999,'avatar faces away from travel');
}
console.log('check-avatar-direction PASS');
