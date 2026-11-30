// Small, isolated live garage preview of the same model used in the world.
import * as T from '../vendor/three.module.min.js';
import { loadDriveVehicle } from './game-models.js';
import { applyVehiclePaint } from './vehicle-customization.js';
import { fitPreview } from './preview-framing.js';
export async function makeVehiclePreview(container, id, style) {
  const template = await loadDriveVehicle(id);
  if (!container?.isConnected) return () => {};
  const renderer = new T.WebGLRenderer({alpha:true,antialias:true});
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.setClearColor(0,0);
  renderer.domElement.setAttribute('aria-label','3D vehicle preview');
  const scene=new T.Scene(), actor=template.clone(true); scene.add(actor);
  applyVehiclePaint(actor,style.paint);
  const box=new T.Box3().setFromObject(actor);
  const camera=new T.PerspectiveCamera(35,1,.01,200);
  scene.add(new T.HemisphereLight(0xffffff,0x6b5b43,2));
  const light=new T.DirectionalLight(0xffffff,2);light.position.set(4,6,4);scene.add(light);
  container.append(renderer.domElement);
  const stop=fitPreview(renderer,camera,scene,container,box,new T.Vector3(.75,.38,.8),.88);
  return ()=>{stop();actor.traverse(o=>{if(o.userData?.ownPaintMaterial)o.material.dispose()});renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove()};
}
