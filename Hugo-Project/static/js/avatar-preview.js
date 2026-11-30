// Independent, disposable view of the actual skinned player in the profile.
// SkeletonUtils ensures the preview never animates or moves the world actor.
import * as T from '../vendor/three.module.min.js';
import { clone } from '../vendor/jsm/utils/SkeletonUtils.js';
import { applyAppearance } from './avatar-appearance.js';
import { fitPreview } from './preview-framing.js';

// The procedural classic walkers use detached bones that are not children of
// their mesh. SkeletonUtils can only clone bones inside the source subtree, so
// copy those independent bones explicitly rather than referencing the world rig.
function clonePreviewActor(source) {
  const nodes = new Set(); source.traverse(node => nodes.add(node));
  const sourceMeshes = []; source.traverse(node => { if (node.isSkinnedMesh) sourceMeshes.push(node); });
  const detached = sourceMeshes.some(mesh => mesh.skeleton.bones.some(bone => !nodes.has(bone)));
  if (!detached) return clone(source);
  const actor = source.clone(true), clonedMeshes = [];
  actor.traverse(node => { if (node.isSkinnedMesh) clonedMeshes.push(node); });
  sourceMeshes.forEach((mesh, index) => {
    const target = clonedMeshes[index];
    const bones = mesh.skeleton.bones.map(bone => {
      const copy = bone.clone(false);
      actor.add(copy);
      return copy;
    });
    const skeleton = new T.Skeleton(bones, mesh.skeleton.boneInverses.map(matrix => matrix.clone()));
    target.bindMode = mesh.bindMode;
    target.bind(skeleton, mesh.bindMatrix.clone());
  });
  return actor;
}
export function makeAvatarPreview(container, source, appearance) {
  if (!source || !container?.isConnected) return () => {};
  const renderer = new T.WebGLRenderer({antialias:true, alpha:true});
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.setAttribute('aria-label', '3D character preview');
  const scene = new T.Scene();
  let classic = false;
  source.traverse(o => { if (o.isSkinnedMesh && o.bindMode === T.DetachedBindMode) classic = true; });
  const actor = clonePreviewActor(source);
  actor.position.set(0,0,0); actor.rotation.set(0,0,0); actor.visible = true;
  // Keep the full-detail LOD0 visible in the isolated static preview.
  actor.traverse(o => { if (/^player_LOD[0-3]$/.test(o.name)) o.visible = o.name === 'player_LOD0'; });
  const materials=new Set();
  actor.traverse(o => {
    if (!o.isMesh || !o.material) return;
    const copy = m => { const n=m.clone(); n.userData={...n.userData}; materials.add(n); return n; };
    o.material = Array.isArray(o.material) ? o.material.map(copy) : copy(o.material);
  });
  scene.add(actor);
  applyAppearance(actor, appearance);
  actor.traverse(o => { if (o.isMesh && o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => materials.add(m)); });
  // The world actor is kilometres from the origin. Refresh cloned bone and
  // skeleton matrices after relocating it or the bounds stay in world space.
  scene.updateMatrixWorld(true);
  actor.traverse(o => { if (o.isSkinnedMesh) o.skeleton.update(); });
  const box = new T.Box3().setFromObject(actor);
  const camera=new T.PerspectiveCamera(32,1,.01,100);
  scene.add(new T.HemisphereLight(0xffffff,0x756247,2.1));
  const sun=new T.DirectionalLight(0xffffff,2);sun.position.set(-3,5,5);scene.add(sun);
  container.append(renderer.domElement);
  const stop = fitPreview(renderer, camera, scene, container, box, new T.Vector3(0, 0, classic ? -1 : 1), 0.89);
  return () => { stop(); actor.traverse(o => { if (o.isSkinnedMesh) o.skeleton.dispose(); }); renderer.dispose(); renderer.forceContextLoss(); materials.forEach(m=>m.dispose()); renderer.domElement.remove(); };
}
