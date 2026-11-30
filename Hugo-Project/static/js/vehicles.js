// Vehicles (Phase 5): Rapier ray-cast vehicle — a chassis with four
// suspension wheels on streamed heightfield terrain. Input is throttle
// (−1..1) + steering (−1..1); the world owns rendering, this owns physics.
// @ts-check

/**
 * @param {{R: any, world: any, x?: number, y?: number, z?: number,
 *          yaw?: number, origin?: {x: number, z: number}, wheels?: any[],
 *          halfWidth?: number, halfLength?: number}} opts
 * Positions are scene metres; origin is subtracted inside Rapier to keep
 * the 32-bit physics coordinates close to zero.
 */
export function createVehicleRig(opts) {
  const { R, world } = opts;
  const origin = opts.origin ?? { x: 0, z: 0 };
  const chassis = world.createRigidBody(
    R.RigidBodyDesc.dynamic()
      .setTranslation((opts.x ?? 0) - origin.x, opts.y ?? 0.9, (opts.z ?? 0) - origin.z)
      .setRotation(quatFromYaw(R, opts.yaw ?? 0))
      .enabledRotations(false, true, false)
      .setLinearDamping(0.08)
      .setAngularDamping(2.0),
  );
  world.createCollider(
    R.ColliderDesc.cuboid(opts.halfWidth ?? 0.95, 0.3, opts.halfLength ?? 1.7).setDensity(0.9).setFriction(1.1),
    chassis,
  );
  const v = world.createVehicleController(chassis);
  const rest = 0.42;
  const wheels = opts.wheels ?? [
    {x:-0.654,z:1.207,y:-0.1,radius:0.323},
    {x:0.654,z:1.207,y:-0.1,radius:0.323},
    {x:-0.654,z:-1.073,y:-0.1,radius:0.323},
    {x:0.654,z:-1.073,y:-0.1,radius:0.323},
  ];
  for (const wheel of wheels) {
    v.addWheel({ x: wheel.x, y: wheel.y, z: wheel.z }, { x: 0, y: -1, z: 0 }, { x: 1, y: 0, z: 0 }, rest, wheel.radius);
    const i = v.numWheels() - 1;
    v.setWheelSuspensionStiffness(i, 32);
    v.setWheelSuspensionCompression(i, 3.2);
    v.setWheelSuspensionRelaxation(i, 3.6);
    v.setWheelMaxSuspensionForce(i, 120);
    v.setWheelFrictionSlip(i, 1.6);
  }

  let powerLevel = Math.max(0, Math.min(3, Math.floor(opts.powerLevel || 0)));
  let throttle = 0,
    steer = 0,
    steeringAngle = 0,
    brake = 0;

  return {
    controller: v,
    chassis,
    setPowerLevel(level) { powerLevel = Math.max(0, Math.min(3, Math.floor(level || 0))); },
    powerLevel: () => powerLevel,
    /** Set driving inputs (clamped). */
    input(t, s, b = 0) {
      throttle = Math.max(-1, Math.min(1, t));
      steer = Math.max(-1, Math.min(1, s));
      brake = Math.max(0, Math.min(1, b));
    },
    /** One physics step (call at a fixed rate, e.g. 1/120). */
    step(dt) {
      // Rapier applies positive wheel force toward chassis -Z. Models face +Z.
      const q = chassis.rotation(), velocity = chassis.linvel();
      // Use the chassis +Z direction: Rapier's reported speed is not
      // reliably signed when reversing.
      const speed = velocity.x * (2 * (q.x * q.z + q.w * q.y)) +
        velocity.z * (1 - 2 * (q.x * q.x + q.y * q.y));
      const limited = (throttle > 0 && speed > 10 + powerLevel * 1.2) || (throttle < 0 && speed < -5);
      const engine = limited ? 0 : -throttle * (24 + powerLevel * 4);
      if (throttle || steer) chassis.wakeUp();
      // Front wheels steer; all four get drive + brake.
      steeringAngle = steer * 0.42 / (1 + Math.abs(speed) * 0.16);
      v.setWheelSteering(0, steeringAngle);
      v.setWheelSteering(1, steeringAngle);
      for (let i = 0; i < 4; i++) {
        v.setWheelEngineForce(i, i < 2 ? engine * 0.5 : engine * 0.5);
        // Brake only on request; no implicit braking while coasting.
        v.setWheelBrake(i, brake * 8);
      }
      v.updateVehicle(dt);
    },
    /** Current front-wheel steer angle in radians (for wheel visuals). */
    steerAngle: () => steeringAngle,
    position: () => { const p = chassis.translation(); return { x: p.x + origin.x, y: p.y, z: p.z + origin.z }; },
    rotation: () => chassis.rotation(),
    // Rapier's currentVehicleSpeed includes vertical suspension movement.
    // The dashboard and dust should reflect horizontal travel instead.
    speed: () => { const vel = chassis.linvel(); return Math.hypot(vel.x, vel.z); },
    serialise() {
      const p = chassis.translation();
      return { x: p.x + origin.x, y: p.y, z: p.z + origin.z, throttle, steer };
    },
    dispose() {
      world.removeRigidBody(chassis);
    },
  };
}

function quatFromYaw(R, yaw) {
  const half = yaw / 2;
  return { x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) };
}
