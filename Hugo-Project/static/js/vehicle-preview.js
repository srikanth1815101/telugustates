// Small, isolated live garage preview of the same model used in the world.
import * as T from '../vendor/three.module.min.js';
import { loadDriveVehicle } from './game-models.js';
import { applyVehiclePaint } from './vehicle-customization.js';
export async function makeVehiclePreview(container, id, style) {
  const template = await loadDriveVehicle(id);
  if (!container?.isConnected) return () => {};
  const renderer = new T.WebGLRenderer({alpha:true,antialias:true});
  const width=Math.max(100,container.clientWidth), height=Math.max(100,container.clientHeight);
  renderer.setPixelRatio(Math.min(1.4,window.devicePixelRatio||1));renderer.setSize(width,height,false);
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.setClearColor(0,0);
  renderer.domElement.setAttribute('aria-label','3D vehicle preview');
  const scene=new T.Scene(), actor=template.clone(true); scene.add(actor);
  applyVehiclePaint(actor,style.paint);
  const box=new T.Box3().setFromObject(actor), centre=box.getCenter(new T.Vector3()), size=box.getSize(new T.Vector3());
  const camera=new T.PerspectiveCamera(35,width/height,.01,200);
  const dist=Math.max(size.length()*1.25,size.length()*.85/(width/height));
  camera.position.set(centre.x+dist*.75,centre.y+dist*.38,centre.z+dist*.8); camera.lookAt(centre);
  scene.add(new T.HemisphereLight(0xffffff,0x6b5b43,2));
  const light=new T.DirectionalLight(0xffffff,2);light.position.set(4,6,4);scene.add(light);
  container.append(renderer.domElement);renderer.render(scene,camera);
  return ()=>{actor.traverse(o=>{if(o.userData?.ownPaintMaterial)o.material.dispose()});renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove()};
}
