// Steering is a parent rotation so spinning never tilts the steering axis.
export function makeSteeringPivot(THREE, wheel) {
  if (!wheel?.parent) return null;
  const parent = wheel.parent;
  const pivot = new THREE.Group();
  pivot.position.copy(wheel.position);
  parent.add(pivot);
  pivot.add(wheel);
  wheel.position.set(0, 0, 0);
  return pivot;
}
export function prepareWheelSuspension(wheels) {
  for (const key of ['flSteering', 'frSteering', 'rl', 'rr']) {
    const node=wheels[key];
    if(node) node.userData.restY=node.position.y;
  }
}
export function animateCarWheels(wheels, controller, steer) {
  for (const [i,key] of ['fl', 'fr', 'rl', 'rr'].entries()) {
    const wheel=wheels[key];
    if (!wheel) continue;
    // Rapier wheel rotation is signed; currentVehicleSpeed is not and would
    // spin the wheels forwards even when the car is reversing or parked.
    wheel.rotation.x = -(controller.wheelRotation(i) ?? 0);
    const suspension=(i<2 ? wheels[key+'Steering'] : wheel);
    const length=controller.wheelSuspensionLength(i);
    if(suspension && length != null && Number.isFinite(length))
      suspension.position.y=suspension.userData.restY + .3464 - length;
  }
  for (const key of ['flSteering', 'frSteering'])
    if (wheels[key]) wheels[key].rotation.y=steer;
  // Extra truck and trailer tyres spin about their own centres. The trailer
  // is visually attached, so it follows the driven rear-axle distance.
  const rearRotation = controller.wheelRotation(2) ?? 0;
  for (const extra of wheels.extra || [])
    extra.node.rotation.x = -rearRotation * extra.referenceRadius / extra.radius;
}
