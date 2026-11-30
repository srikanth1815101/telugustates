// Render the same procedural house builder used in the world, in isolation.
import * as T from '../vendor/three.module.min.js';
import { residents } from './resident-scene.js';
import { ACRE } from './metres.js';
export function makeHousePreview(container, house, id, style) {
  if (!container?.isConnected || !house) return ()=>{};
  const width=Math.max(100,container.clientWidth),height=Math.max(100,container.clientHeight);
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(1.4,window.devicePixelRatio||1));renderer.setSize(width,height,false);
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.setClearColor(0,0);
  renderer.domElement.setAttribute('aria-label','3D house preview');
  const scene=new T.Scene(), state={
    t:{at:()=>({})},ground:()=>0, xyz:(x,y,z)=>[(x-house.centre[0])*ACRE,z,(y-house.centre[1])*ACRE],
    roomDetail:new Set(),
  };
  const styled={...house,wall_color:style.wall||house.wall_color,roof_color:style.roof||house.roof_color};
  // Preview receives an explicit temporary colour snapshot, never writes storage.
  const homes=residents(state,[[house.centre[0],house.centre[1],id,0,0,styled]],{x:house.centre[0],y:house.centre[1]},1);
  scene.add(homes);
  const box=new T.Box3().setFromObject(homes), centre=box.getCenter(new T.Vector3()), size=box.getSize(new T.Vector3());
  const camera=new T.PerspectiveCamera(35,width/height,.01,1000);
  const dist=Math.max(size.length()*1.05,size.length()*.7/(width/height));
  camera.position.set(centre.x+dist*.72,centre.y+dist*.46,centre.z+dist*.8);camera.lookAt(centre);
  scene.add(new T.HemisphereLight(0xffffff,0x786e55,2));const sun=new T.DirectionalLight(0xffffff,2);sun.position.set(4,8,5);scene.add(sun);
  container.append(renderer.domElement);renderer.render(scene,camera);
  return ()=>{homes.traverse(o=>{o.geometry?.dispose();if(o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>{m.map?.dispose();m.dispose()})});renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove()};
}
