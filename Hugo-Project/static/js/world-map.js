// Full-state map, using the same frozen, licensed geographic relief as the
// public atlas. Vehicle guidance is a straight-line bearing, not road routing.
import { ll, url } from './grid.js';
import { ACRE } from './metres.js';
export function createWorldMap(host, atlas) {
  const overlay=document.createElement('section');
  overlay.id='full-world-map'; overlay.hidden=true;
  overlay.setAttribute('role','dialog'); overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label','World map');
  overlay.innerHTML='<header><strong>WORLD MAP</strong><span class="map-guidance">No vehicle in this world</span><button type="button" class="world-map-close" aria-label="Close world map">×</button></header><div class="world-map-view"><canvas aria-label="Map of the Telugu states; drag to pan"></canvas><div class="world-map-zoom"><button type="button" data-map-zoom="in" aria-label="Zoom in">+</button><button type="button" data-map-zoom="out" aria-label="Zoom out">−</button><button type="button" data-map-zoom="reset" aria-label="Show whole map">⌂</button></div><div class="world-map-legend"><span>● You</span><span>● Vehicle</span><small>Line is a direct bearing, not a road route</small></div></div>';
  host.append(overlay);
  const canvas=overlay.querySelector('canvas'), context=canvas.getContext('2d');
  const relief=new Image();relief.src=url('frozen/relief.webp');relief.onload=()=>draw();
  const bb=atlas.project.bbox_wgs84, cosine=Math.cos((bb[1]+bb[3])*Math.PI/360);
  let player=null, vehicle=null, zoom=1, dx=0, dy=0, dragging=null, last='';
  const copy=(en,te)=>document.documentElement.lang==='te'?te:en;
  function language() {
    overlay.setAttribute('aria-label',copy('World map','ప్రపంచ పటం'));
    overlay.querySelector('header strong').textContent=copy('WORLD MAP','ప్రపంచ పటం');
    overlay.querySelector('.world-map-close').setAttribute('aria-label',copy('Close world map','ప్రపంచ పటం మూసివేయండి'));
    canvas.setAttribute('aria-label',copy('Map of the Telugu states; drag to pan','తెలుగు రాష్ట్రాల పటం; జరపడానికి లాగండి'));
    for (const [action,en,te] of [['in','Zoom in','దగ్గరగా చూడండి'],['out','Zoom out','దూరంగా చూడండి'],['reset','Show whole map','మొత్తం పటం చూపించండి']]) overlay.querySelector(`[data-map-zoom="${action}"]`).setAttribute('aria-label',copy(en,te));
    const legend=overlay.querySelectorAll('.world-map-legend span');legend[0].textContent=copy('● You','● మీరు');legend[1].textContent=copy('● Vehicle','● వాహనం');
    overlay.querySelector('.world-map-legend small').textContent=copy('Line is a direct bearing, not a road route','గీత నేరుగా దిశను చూపిస్తుంది, రహదారి మార్గం కాదు');
  }
  language();
  function draw() {
    if (overlay.hidden || !context) return;
    const bounds=canvas.getBoundingClientRect(), ratio=Math.min(1.5,window.devicePixelRatio||1);
    const w=Math.max(1,Math.round(bounds.width)), h=Math.max(1,Math.round(bounds.height));
    if (canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)) {canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);}
    context.setTransform(ratio,0,0,ratio,0,0);context.fillStyle='#183b32';context.fillRect(0,0,w,h);
    const aspect=(bb[2]-bb[0])*cosine/(bb[3]-bb[1]), baseW=Math.min(w-16,(h-16)*aspect), baseH=baseW/aspect;
    const imageW=baseW*zoom,imageH=baseH*zoom;
    const originX=(w-imageW)/2+dx,originY=(h-imageH)/2+dy;
    if (relief.complete && relief.naturalWidth) context.drawImage(relief,originX,originY,imageW,imageH);
    const mapPoint=([x,y])=>{const [lon,lat]=ll(atlas.project,x,y);return [originX+(lon-bb[0])/(bb[2]-bb[0])*imageW,originY+(bb[3]-lat)/(bb[3]-bb[1])*imageH]};
    const a=player?mapPoint(player):null,b=vehicle?mapPoint(vehicle):null;
    if (a&&b) {context.save();context.setLineDash([7,5]);context.strokeStyle='#fff0a3';context.lineWidth=3;context.beginPath();context.moveTo(...a);context.lineTo(...b);context.stroke();context.restore();}
    for (const [p,color,label] of [[a,'#48d4ff','YOU'],[b,'#ffc737','V']]) if(p) {
      context.beginPath();context.arc(p[0],p[1],8,0,Math.PI*2);context.fillStyle=color;context.fill();context.strokeStyle='#13251b';context.lineWidth=2;context.stroke();context.fillStyle='#102a22';context.textAlign='center';context.font='bold 8px sans-serif';context.fillText(label,p[0],p[1]+3);
    }
  }
  function update(x,y,car) {
    player=[x,y];vehicle=car;
    const text=overlay.querySelector('.map-guidance');
    if (car) {
      const ex=car[0]-x,ny=car[1]-y, metres=Math.round(Math.hypot(ex,ny)*ACRE);
      const dir=['N','NE','E','SE','S','SW','W','NW'][((Math.round(Math.atan2(ex,ny)/(Math.PI/4))%8)+8)%8];
      text.textContent=`${copy('Vehicle','వాహనం')} · ${metres>=1000?(metres/1000).toFixed(1)+' km':metres+' m'} ${dir} · ${copy('straight line','నేరుగా')}`;
    } else text.textContent=copy('No vehicle in this world','ఈ ప్రపంచంలో వాహనం లేదు');
    const key=[Math.round(x*10),Math.round(y*10),car?.map(v=>Math.round(v*10)).join(',')].join('/');
    if(key!==last){last=key;draw();}
  }
  function show(open) {
    overlay.hidden=!open;host.classList.toggle('world-map-open',open);
    if(open){globalThis.__gameUI?.clearDriveInput?.();requestAnimationFrame(()=>{draw();overlay.querySelector('.world-map-close').focus()});}
  }
  function close() {
    const button=host.querySelector('.pocket-map-button');
    if(button?.getAttribute('aria-expanded')==='true') button.click(); else show(false);
    button?.focus();
  }
  overlay.querySelector('.world-map-close').addEventListener('click',close);
  overlay.addEventListener('click',e=>{const action=e.target.closest('[data-map-zoom]')?.dataset.mapZoom;if(!action)return;if(action==='reset'){zoom=1;dx=dy=0;}else zoom=Math.max(1,Math.min(8,zoom*(action==='in'?1.5:1/1.5)));draw();});
  canvas.addEventListener('pointerdown',e=>{dragging={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId)});
  canvas.addEventListener('pointermove',e=>{if(dragging?.id!==e.pointerId)return;dx+=e.clientX-dragging.x;dy+=e.clientY-dragging.y;dragging.x=e.clientX;dragging.y=e.clientY;draw()});
  for(const type of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(type,e=>{if(dragging?.id===e.pointerId)dragging=null});
  const event=e=>show(!!e.detail), resize=()=>draw(), lang=()=>{language();if(player)update(...player,vehicle)}, key=e=>{if(!overlay.hidden && e.key==='Escape'){e.stopImmediatePropagation();close()}};
  window.addEventListener('atlas:world-map',event);window.addEventListener('resize',resize);window.addEventListener('keydown',key);window.addEventListener('languagechange-atlas',lang);
  return {update,dispose(){window.removeEventListener('atlas:world-map',event);window.removeEventListener('resize',resize);window.removeEventListener('keydown',key);window.removeEventListener('languagechange-atlas',lang);host.classList.remove('world-map-open');overlay.remove()}};
}
