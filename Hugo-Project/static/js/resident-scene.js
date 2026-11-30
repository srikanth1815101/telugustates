import { indexHome } from "./home-index.js";
import { doorLeaf } from "./home-interior.js";
import { registerTerraces } from "./house-ground.js";
import { nameboard } from "./nameboard.js";
import { withHouseStyle, readHouseStyles } from "./house-customization.js";
// Restore the original resident's exterior as the visible collision target; never create new plot records here.
import * as T from "../vendor/three.module.min.js";
import {
  addForms,
  compoundWallSegments,
  makeHouse,
} from "./resident-forms.js";
import { ACRE, basis } from "./metres.js";
const forms = {
  wall: new T.BoxGeometry(),
  disc: new T.CylinderGeometry(0.5, 0.5, 1, 8),
  orb: new T.IcosahedronGeometry(0.5, 0),
  trunk: new T.CylinderGeometry(0.3, 0.48, 1, 6),
  farCrown: new T.IcosahedronGeometry(0.5, 0),
};
addForms(forms);
export function padDistance(h, x, y) {
  const { fx, fy, rx, ry } = basis(h),
    dx = (x - h.centre[0]) * ACRE,
    dy = (y - h.centre[1]) * ACRE;
  return Math.max(
    Math.abs(dx * rx + dy * ry) - h.size_m[0] * 0.5,
    Math.abs(dx * fx + dy * fy) - h.size_m[1] * 0.5,
  );
}
export function preparePads(s, rows) {
  s.homeMap = new Map();
  s.approach = new Map();
  registerTerraces(s, rows);
  for (const [x, y, , , , h] of rows) {
    if (!h) continue;
    indexHome(s, h);
    if (h.door && h.gate) {
      const [a, b] = h.door,
        [c, d] = h.gate,
        dx = c - a,
        dy = d - b,
        n = Math.hypot(dx, dy) || 1,
        X = c + ((dx / n) * 2.4) / ACRE,
        Y = d + ((dy / n) * 2.4) / ACRE;
      for (
        let j = Math.floor(Math.min(b, Y) - 0.06);
        j <= Math.floor(Math.max(b, Y) + 0.06);
        j++
      )
        for (
          let i = Math.floor(Math.min(a, X) - 0.06);
          i <= Math.floor(Math.max(a, X) + 0.06);
          i++
        ) {
          const key = i + "," + j,
            seg = s.approach.get(key) || [];
          seg.push([a, b, X, Y]);
          s.approach.set(key, seg);
        }
    }
  }
}
export function residents(s, rows, p, tier, houseStyles = readHouseStyles()) {
  const group = new T.Group(),
    bins = new Map(),
    walls = [],
    o = new T.Object3D(),
    col = new T.Color(),
    me = o.matrix.elements;
  let drawn = 0;
  const put = (
    kind,
    shape,
    X,
    Y,
    Z,
    sx,
    sy,
    sz,
    c,
    role,
    ry = 0,
    rx = 0,
    rz = 0,
  ) => {
    if (!forms[shape]) throw Error("Unknown resident form " + shape);
    const key = kind.startsWith("window-") ? kind + ":" + shape : shape;
    let bin = bins.get(key);
    if (!bin) {
      bin = { m: [], c: [] };
      bins.set(key, bin);
    }
    o.rotation.set(rx, ry, rz, "YXZ");
    o.position.set(X, Y, Z);
    o.scale.set(sx, sy, sz);
    o.updateMatrix();
    for (let k = 0; k < 16; k++) bin.m.push(me[k]);
    col.set(c);
    bin.c.push(col.r, col.g, col.b);
  };
  for (const [, , u, , , h] of rows) {
    if (!h) continue;
    const d = Math.hypot(p.x - h.centre[0], p.y - h.centre[1]) * ACRE;
    if (d > (tier ? 540 : 285)) continue;
    drawn++;
    const styledHouse = withHouseStyle(u, h, houseStyles);
    makeHouse(s, styledHouse, u, d, tier, put);
    (group.userData.homeStyles ??= new Map()).set(u, {roof:styledHouse.roof_color,wall:styledHouse.wall_color,shape:styledHouse.custom_roof_shape,fence:styledHouse.custom_fence,furniture:styledHouse.custom_furniture,garden:styledHouse.custom_garden,decor:styledHouse.custom_decor});
    if (d < 185) walls.push(...compoundWallSegments(s, h));
    if (d < (tier ? 310 : 155)) {
      const leaf = doorLeaf(s, h, u);
      group.add(leaf);
      (group.userData.doors ??= new Map()).set(u, leaf);
    }
    if (d < (tier ? 185 : 150) && typeof document !== "undefined")
      nameboard(group, s, h, u, put);
  }
  for (const [key, bin] of bins) {
    const count = bin.c.length / 3;
    if (!count) continue;
    const shape = key.split(":").at(-1);
    const geo = forms[shape].clone(),
      mat = new T.MeshLambertMaterial(),
      mesh = new T.InstancedMesh(geo, mat, count);
    mesh.instanceMatrix.array.set(bin.m);
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor = new T.InstancedBufferAttribute(
      new Float32Array(bin.c),
      3,
    );
    mesh.computeBoundingSphere();
    mesh.castShadow = mesh.receiveShadow = tier === 2;
    mesh.userData = {
      role: "resident-" + shape,
      cullable: true,
      disposableMaterial: true,
    };
    if (key.startsWith("window-")) {
      mat.emissive.set(0xffbc67);
      mat.emissiveIntensity = 0;
      mesh.userData.glow = +key[7];
    }
    group.add(mesh);
  }
  group.userData.houses = drawn;
  group.userData.walls = walls;
  return group;
}

export function clearApproach(s, x, y, r = 1.2) {
  for (const [a, b, c, d] of s.approach?.get(
    Math.floor(x) + "," + Math.floor(y),
  ) || []) {
    const dx = c - a,
      dy = d - b,
      t = Math.max(
        0,
        Math.min(1, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy || 1)),
      );
    if (Math.hypot(x - a - t * dx, y - b - t * dy) * ACRE <= r) return true;
  }
  return false;
}
