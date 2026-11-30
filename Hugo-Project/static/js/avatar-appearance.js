// Device-local character colours. Materials are cloned before recolouring so
// cached GLB templates and other characters never share a player's edits.
const KEY = 'atlas-avatar-appearance-v1';
export const APPEARANCE_PARTS = ['skin', 'hair', 'top', 'bottom', 'feet'];
export const APPEARANCE_PALETTE = {
  skin: ['#f6d4b2', '#dca77d', '#b97d54', '#8d573a', '#563723'],
  hair: ['#211b18', '#633d29', '#997052', '#b6b0a6', '#9b3328'],
  top: ['#f2eee1', '#c9543c', '#425c79', '#44704d', '#d5a73f'],
  bottom: ['#292f35', '#52657b', '#856d54', '#ddd3bb', '#3d5e46'],
  feet: ['#27231f', '#674633', '#b8966b', '#e8dcc5', '#5f615b'],
};
export function readAppearance() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    return Object.fromEntries(APPEARANCE_PARTS.map(k => [k,
      APPEARANCE_PALETTE[k].includes(saved[k]) ? saved[k] : null]));
  } catch { return Object.fromEntries(APPEARANCE_PARTS.map(k => [k, null])); }
}
export function writeAppearance(part, colour) {
  if (!APPEARANCE_PARTS.includes(part) || (colour !== null && !APPEARANCE_PALETTE[part].includes(colour))) return null;
  const value = readAppearance(); value[part] = colour;
  try { localStorage.setItem(KEY, JSON.stringify(value)); } catch { return null; }
  return value;
}
function roleFor(mesh, material) {
  const name = String(material?.name || '').toLowerCase();
  let node = mesh, path = '';
  while (node && !node.isScene) { path += ' ' + String(node.name || '').toLowerCase(); node = node.parent; }
  if (/skin/.test(name)) return 'skin';
  if (/hair|eyebrow/.test(name)) return 'hair';
  if (/eye|eyelash/.test(name)) return null;
  if (/outfit/.test(name)) return 'top';
  if (/shoe/.test(name)) return 'feet';
  if (/_head/.test(path)) {
    // Some modular heads use unnamed brown materials for hair. Avoid tinting
    // helmets, hats or eyes along with it.
    if (/brown|black/.test(name)) return 'hair';
    return null;
  }
  if (/_body/.test(path)) return 'top';
  if (/_legs|_pants/.test(path)) return 'bottom';
  if (/_feet/.test(path)) return 'feet';
  return null;
}
export function applyAppearance(root, appearance = readAppearance()) {
  if (!root) return;
  root.traverse(mesh => {
    if (!mesh.isMesh || !mesh.material) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const next = materials.map(material => {
      if (!material) return material;
      const role = roleFor(mesh, material);
      if (!role) return material;
      let own = material;
      if (!material.userData?.atlasAppearanceMaterial) {
        own = material.clone();
        own.userData = {...own.userData, atlasAppearanceMaterial: true, originalColour: material.color?.getHex()};
      }
      if (own.color) {
        const shade = appearance[role];
        if (shade) {
          own.color.set(shade);
          if (role === 'skin' && /darker/i.test(own.name)) own.color.multiplyScalar(.78);
        } else if (Number.isFinite(own.userData.originalColour)) own.color.setHex(own.userData.originalColour);
      }
      return own;
    });
    mesh.material = Array.isArray(mesh.material) ? next : next[0];
  });
}
