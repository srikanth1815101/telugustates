// Conservative vehicle footprint against the same streamed scenery used by
// the walker. Three overlapping discs cover a 3.8 m car. Test the swept path
// so a slow frame cannot pass straight through a tree or house.
import { clearance } from './contacts.js';
import { houseBlocked } from './home-volume.js';
import { ACRE } from './metres.js';
const radius=.8;
const heading=q=>Math.atan2(2*(q.w*q.y+q.x*q.z),1-2*(q.y*q.y+q.z*q.z));
function footprint(p,angle,origin,offsets) {
  return offsets.map(d=>[
    origin.x+(p.x+Math.sin(angle)*d)/ACRE,
    origin.y-(p.z+Math.cos(angle)*d)/ACRE,
  ]);
}
export function vehicleCanTravel(before,after,origin,solids,homes,shape = {}) {
  const r = shape.radius ?? radius, offsets = shape.offsets ?? [-1.1,0,1.1];
  const a=heading(before.q), b=heading(after.q);
  const da=Math.atan2(Math.sin(b-a),Math.cos(b-a));
  const steps=Math.max(1,Math.ceil((Math.hypot(after.x-before.x,after.z-before.z)+Math.abs(da)*Math.max(2, ...offsets.map(Math.abs)))/.3));
  let prev=footprint(before,a,origin,offsets);
  for(let i=1;i<=steps;i++) {
    const t=i/steps, p={x:before.x+(after.x-before.x)*t,z:before.z+(after.z-before.z)*t};
    const next=footprint(p,a+da*t,origin,offsets);
    for(let j=0;j<offsets.length;j++) {
      const [x,y]=next[j], [px,py]=prev[j];
      for(const o of solids) {
        // Low rocks do not act like walls. Tall rocks and other scenery remain solid.
        if (o.kind === "rock" && o[3] <= 0.35) continue;
        // Reject distant objects before calculating polygon distances.
        if(Math.hypot(x-o[0],y-o[1])*ACRE > o[2]*ACRE+r+2) continue;
        const d=clearance(o,x,y);
        if(d<r && d<clearance(o,px,py)-1e-5) return false;
      }
      for(const home of homes) {
        if(houseBlocked(home,x,y,false,r) && !houseBlocked(home,px,py,false,r)) return false;
      }
    }
    prev=next;
  }
  return true;
}
