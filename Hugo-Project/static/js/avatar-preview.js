// Independent, disposable view of the actual skinned player in the profile.
// SkeletonUtils ensures the preview never animates or moves the world actor.
import * as T from '../vendor/three.module.min.js';
import { clone } from '../vendor/jsm/utils/SkeletonUtils.js';
import { applyAppearance } from './avatar-appearance.js';
export function makeAvatarPreview(container, source, appearance) {
  if (!source || !container?.isConnected) return () => {};
  const width = Math.max(100, Math.round(container.clientWidth));
  const height = Math.max(100, Math.round(container.clientHeight));
  const renderer = new T.WebGLRenderer({antialias:true, alpha:true});
  renderer.setPixelRatio(Math.min(1.4, window.devicePixelRatio || 1));
  renderer.setSize(width, height, false);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.setAttribute('aria-label', '3D character preview');
  const scene = new T.Scene();
  const actor = clone(source);
  actor.position.set(0,0,0); actor.rotation.set(0,Math.PI,0); actor.visible = true;
  const materials=[];
  actor.traverse(o => {
    if (!o.isMesh || !o.material) return;
    const copy = m => { const n=m.clone(); n.userData={...n.userData}; materials.push(n); return n; };
    o.material = Array.isArray(o.material) ? o.material.map(copy) : copy(o.material);
  });
  scene.add(actor);
  applyAppearance(actor, appearance);
  const box = new T.Box3().setFromObject(actor);
  const centre=box.getCenter(new T.Vector3()), size=box.getSize(new T.Vector3());
  const camera=new T.PerspectiveCamera(32,width/height,.01,100);
  const h=Math.max(1.5,size.y), distance=Math.max(h*1.8, h*1.85/(width/height));
  camera.position.set(centre.x,centre.y,distance+centre.z); camera.lookAt(centre);
  scene.add(new T.HemisphereLight(0xffffff,0x756247,2.1));
  const sun=new T.DirectionalLight(0xffffff,2);sun.position.set(-3,5,5);scene.add(sun);
  container.append(renderer.domElement);
  renderer.render(scene,camera);
  return () => { renderer.dispose(); renderer.forceContextLoss(); materials.forEach(m=>m.dispose()); renderer.domElement.remove(); };
}
