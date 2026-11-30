// Render the same procedural house builder used in the world, in isolation.
import * as T from '../vendor/three.module.min.js';
import { residents } from './resident-scene.js';
import { ACRE } from './metres.js';
import { fitPreview } from './preview-framing.js';
export function makeHousePreview(container, house, id, style) {
  if (!container?.isConnected || !house) return ()=>{};
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true});
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.setClearColor(0,0);
  renderer.domElement.setAttribute('aria-label','3D house preview');
  const scene=new T.Scene(), state={
    t:{at:()=>({})},ground:()=>0, xyz:(x,y,z)=>[(x-house.centre[0])*ACRE,z,(y-house.centre[1])*ACRE],
    roomDetail:new Set(),
  };
  // Use the supplied snapshot rather than re-reading device storage.
  const homes=residents(state,[[house.centre[0],house.centre[1],id,0,0,house]],{x:house.centre[0],y:house.centre[1]},1,{[id]:style});
  scene.add(homes);
  const box=new T.Box3().setFromObject(homes);
  const camera=new T.PerspectiveCamera(35,1,.01,1000);
  scene.add(new T.HemisphereLight(0xffffff,0x786e55,2));const sun=new T.DirectionalLight(0xffffff,2);sun.position.set(4,8,5);scene.add(sun);
  container.append(renderer.domElement);
  const stop=fitPreview(renderer,camera,scene,container,box,new T.Vector3(.72,.46,.8),.87);
  return ()=>{stop();homes.traverse(o=>{o.geometry?.dispose();if(o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>{m.map?.dispose();m.dispose()})});renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove()};
}
