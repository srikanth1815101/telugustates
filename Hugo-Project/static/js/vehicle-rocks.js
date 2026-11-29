// Stream small, walkable rock tops into the vehicle's local Rapier world.
// The collision gate handles large rocks separately; wheels need real geometry
// here rather than simply passing through the visible rock.
export function syncVehicleRocks(physics, active, solids, origin, toScene, position) {
  const wanted = new Set();
  for (const o of solids) {
    if (o.kind !== 'rock' || o[3] > .35 || !o.top?.length || !Number.isFinite(o.base)) continue;
    const p = toScene(o[0], o[1]);
    if (Math.hypot(p[0]-position.x,p[2]-position.z)>35) continue;
    wanted.add(o);
    if (active.has(o)) continue;
    const vertices=[], indices=[];
    for (const face of o.top) for (const [dx,dy,height] of face) {
      indices.push(indices.length);
      vertices.push(p[0]-origin.x+dx,o.base+height,p[2]-origin.z-dy);
    }
    if (!vertices.length) continue;
    const desc = physics.R.ColliderDesc.trimesh(new Float32Array(vertices),new Uint32Array(indices)).setFriction(1.1);
    const collider=physics.world.createCollider(desc);
    active.set(o,collider);
    physics.dirty=true;
  }
  for (const [o,c] of active) if (!wanted.has(o)) {
    physics.world.removeCollider(c,true);
    active.delete(o);
    physics.dirty=true;
  }
}
