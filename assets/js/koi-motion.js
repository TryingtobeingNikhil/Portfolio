/* Pure swimming/deformation helpers. A connected texture mesh follows an
   arc-length centerline, with independent fin flex and a fading water wake. */
export const TAU = 2 * Math.PI;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const wrapAngle = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

// Head-to-tail orientation, with an anchored head/shoulder, a gradually
// bending trunk and a travelling tail beat. The angle is measured in the
// head-right coordinate system. Fins are flexed separately at mesh vertices.
export function bendAngle(t, turn, phase, trailingTurn=turn, effort=1) {
  const u=clamp((t-.10)/.90,0,1);
  const ramp=u*u*(3-2*u);
  // The shoulder starts the turn; the rear follows with a little delay.
  // The travelling wave grows toward the tail rather than swaying the head.
  const curve=turn+(trailingTurn-turn)*u;
  return clamp(1.13*clamp(curve,-1,1)*ramp
    + .53*effort*Math.pow(u,1.65)*Math.sin(phase-5.2*t),-1.42,1.42);
}
const SEGMENTS=30;
const ROWS=8;
const PIVOT=.38;
export const fishLength = k => k.L*1.3;

export function createSpine() {
  return { x:new Float64Array(SEGMENTS+1), y:new Float64Array(SEGMENTS+1), a:new Float64Array(SEGMENTS+1), ox:0,oy:0 };
}
export function bendSpine(spine,turn,phase,trailingTurn=turn,effort=1) {
  const {x,y,a}=spine;
  x[0]=0;y[0]=0;a[0]=bendAngle(0,turn,phase,trailingTurn,effort);
  for(let i=1;i<=SEGMENTS;i++){
    // Limit local curvature, not the entire body angle. Opposing head
    // and tail turns otherwise fold the inside edge of a fin over itself.
    const target=bendAngle(i/SEGMENTS,turn,phase,trailingTurn,effort);
    a[i]=a[i-1]+clamp(target-a[i-1],-3.0/SEGMENTS,3.0/SEGMENTS);
    const half=(a[i-1]+a[i])*.5;
    x[i]=x[i-1]-Math.cos(half)/SEGMENTS;
    y[i]=y[i-1]+Math.sin(half)/SEGMENTS;
  }
  const p=PIVOT*SEGMENTS,i=Math.floor(p),f=p-i;
  spine.ox=x[i]+(x[i+1]-x[i])*f;
  spine.oy=y[i]+(y[i+1]-y[i])*f;
}
export function spinePoint(spine,t) {
  const u=clamp(t,0,1)*SEGMENTS, i=Math.min(SEGMENTS-1,Math.floor(u)), f=u-i;
  return {x:spine.x[i]+(spine.x[i+1]-spine.x[i])*f-spine.ox,
    y:spine.y[i]+(spine.y[i+1]-spine.y[i])*f-spine.oy,
    angle:spine.a[i]+(spine.a[i+1]-spine.a[i])*f};
}

// A common, connected triangular mesh; every cross-section follows the
// spine's normal instead of sliding vertical rows. Rasterizing the whole
// mesh into one alpha surface avoids the cracks of independently rotated
// sprite strips, even at a curved tail/fin edge.
export function createFishMesh(width,height) {
  const padX=Math.ceil(width*.18)+3,padY=Math.ceil(width*.49)+3;
  const outWidth=width+padX*2,outHeight=Math.ceil(height*1.15)+padY*2;
  const count=(SEGMENTS+1)*(ROWS+1);
  return {width,height,outWidth,outHeight,ox:padX+width*(1-PIVOT),oy:outHeight/2,
    x:new Float64Array(count),y:new Float64Array(count),
    u:Float64Array.from({length:count},(_,i)=>width*(1-Math.floor(i/(ROWS+1))/SEGMENTS)),
    v:Float64Array.from({length:count},(_,i)=>height*(i%(ROWS+1))/ROWS)};
}
export function deformFishMesh(mesh,spine,turn,phase) {
  const {width,height,ox,oy,x,y}=mesh;
  for(let i=0;i<=SEGMENTS;i++){
    const t=i/SEGMENTS, a=spine.a[i], ca=Math.cos(a),sa=Math.sin(a);
    const cx=ox+width*(spine.x[i]-spine.ox),cy=oy+width*(spine.y[i]-spine.oy);
    for(let j=0;j<=ROWS;j++){
      const q=j/ROWS*2-1,side=Math.sign(q),edge=clamp((Math.abs(q)-.42)/.58,0,1);
      // Pectoral and pelvic fins feather in opposite phases. An extra
      // caudal fan opens/closes near the tail while the torso stays solid.
      const pectoral=Math.exp(-Math.pow((t-.255)/.13,2))*edge*edge;
      const pelvic=Math.exp(-Math.pow((t-.59)/.115,2))*edge;
      const caudal=clamp((t-.79)/.21,0,1)*edge;
      // Alternating power and recovery strokes stay rooted to each fin.
      const beat=Math.sin(phase+side*.95-t*3.1);
      const sweep=width*(.023*pectoral*beat+.014*pelvic*Math.sin(phase+side)-.016*caudal*Math.sin(phase-t*4.8));
      const spread=1+pectoral*(.22*beat+.09*side*turn)+.13*pelvic*Math.sin(phase+side)+.15*caudal*Math.cos(phase-4.8);
      const lateral=q*height*.5*1.15*spread;
      const idx=i*(ROWS+1)+j;
      x[idx]=cx+sa*lateral-ca*sweep;
      y[idx]=cy+ca*lateral+sa*sweep;
    }
  }
}
function rasterTriangle(mesh,source,dest,i,j,k) {
  const {x,y,u,v,width,height,outWidth,outHeight}=mesh;
  const ax=x[i],ay=y[i],bx=x[j],by=y[j],cx=x[k],cy=y[k];
  const bax=bx-ax,bay=by-ay,cax=cx-ax,cay=cy-ay;
  const det=bax*cay-bay*cax;
  if(Math.abs(det)<1e-7)return;
  const minX=Math.max(0,Math.floor(Math.min(ax,bx,cx))),maxX=Math.min(outWidth-1,Math.ceil(Math.max(ax,bx,cx)));
  const minY=Math.max(0,Math.floor(Math.min(ay,by,cy))),maxY=Math.min(outHeight-1,Math.ceil(Math.max(ay,by,cy)));
  const inv=1/det,dbx=cay*inv,dcx=-bay*inv;
  const duB=u[j]-u[i],duC=u[k]-u[i],dvB=v[j]-v[i],dvC=v[k]-v[i];
  for(let py=minY;py<=maxY;py++){
    const dy=py+.5-ay,dx=minX+.5-ax;
    let b=(dx*cay-dy*cax)*inv,c=(bax*dy-bay*dx)*inv;
    for(let px=minX,idx=py*outWidth+minX;px<=maxX;px++,idx++,b+=dbx,c+=dcx){
      if(b<-.00001||c<-.00001||b+c>1.00001)continue;
      const sx=clamp(Math.floor(u[i]+b*duB+c*duC),0,width-1);
      const sy=clamp(Math.floor(v[i]+b*dvB+c*dvC),0,height-1);
      dest[idx]=source[sy*width+sx];
    }
  }
}
export function warpFish(source,dest,mesh,spine,turn,phase) {
  dest.fill(0);
  deformFishMesh(mesh,spine,turn,phase);
  for(let i=0;i<SEGMENTS;i++){
    for(let j=0;j<ROWS;j++){
      const a=i*(ROWS+1)+j,b=a+ROWS+1;
      rasterTriangle(mesh,source,dest,a,b,a+1);
      rasterTriangle(mesh,source,dest,b,b+1,a+1);
    }
  }
}

// World position and local heading for the spine's wake and mouth.
export function fishPoint(k,t) {
  const p=spinePoint(k.spine,t),length=fishLength(k),ca=Math.cos(k.a),sa=Math.sin(k.a);
  return {x:k.x+length*(ca*p.x-sa*p.y),y:k.y+length*(sa*p.x+ca*p.y),angle:k.a-p.angle};
}
// Neighbours pass in separate lanes on their first glide across the pond.
export function openingLane(index) {
  return [-.16, .16, 0][index % 3];
}

// Painted koi don't update the fallback outline. Follow the live mouth,
// allowing a wider exit radius so a circling fish can't flicker in and out.
export function nearFloat(fish, float, watching) {
  const mouth = fishPoint(fish, .025);
  return Math.hypot(mouth.x - float.x, mouth.y - float.y) < fish.L * (watching ? 1.2 : .8);
}

// A slow, coherent current used by fish, floating petals and all water marks.
export function waterVelocity(x,y,bounds,time) {
  const {w,h}=bounds, u=x/Math.max(w,1), v=y/Math.max(h,1);
  return {
    x: 1.65+.9*Math.cos(v*TAU+time*.12)+.45*Math.sin(u*TAU-time*.09),
    y: .85*Math.sin(u*TAU-v*2+time*.11)
  };
}
export const WAKE_LIFETIME=2.3;
export function appendWake(k,dt,bounds,time=0) {
  if(!k.wake)k.wake=[];
  const trail=k.wake;
  for(const point of trail){
    point.age+=dt;
    if(bounds){
      const flow=waterVelocity(point.x,point.y,bounds,time);
      point.x+=flow.x*dt;point.y+=flow.y*dt;
    }
  }
  while(trail.length&&trail[0].age>WAKE_LIFETIME)trail.shift();
  // The displaced water follows the caudal base, not the rapidly flicking
  // tips of the fan. Slight inertia prevents the wake from looking like
  // two strings attached to the tail; it continues to open as it fades.
  const p=fishPoint(k,.76);
  if(!k.wakeAnchor)k.wakeAnchor={...p};
  const q=k.wakeAnchor, ease=1-Math.exp(-dt*10);
  q.x+=(p.x-q.x)*ease;q.y+=(p.y-q.y)*ease;
  q.angle=wrapAngle(q.angle+wrapAngle(p.angle-q.angle)*ease);
  k.wakeClock=(k.wakeClock||0)+dt;
  // Every small pulse sheds a wavelet that moves independently of its koi.
  if(k.wakeClock>=.21||!trail.length){
    trail.push({...q,age:0,phase:k.phase,speed:k.speed,strength:.65+.35*Math.abs(Math.sin(k.phase))});
    k.wakeClock=0;
  }
}

// Move the shoulder of the fish, preserving a physically broad turn even
// when feeding. No angle snap, reverse teleport or collapsing articulated chain.
export function advanceFish(k, dt, bounds, others, food, mouse, time) {
  const { w, h, cy, hw } = bounds;
  const length = fishLength(k);
  const mouth=k.spine?fishPoint(k,.025):{x:k.x+Math.cos(k.a)*length*.38,y:k.y+Math.sin(k.a)*length*.38};
  const headX=mouth.x,headY=mouth.y;
  const wander = k.a + .24 * Math.sin(time * .68 + k.id * 2.31)
    + .16 * Math.sin(time * .29 + k.id * 1.83);
  let tx = Math.cos(wander), ty = Math.sin(wander), urgency = 0;
  let best = null, distance = Infinity, targetCost=Infinity;
  for (const f of food) {
    if (f.eaten) continue;
    const d = Math.hypot(f.x - headX, f.y - headY);
    if(d>=Math.max(w,h)*.76)continue;
    // Prefer a pellet that isn't directly in another koi's lane.
    let competition=0;
    for(const other of others){
      if(other===k)continue;
      const o=other.spine?fishPoint(other,.025):other;
      const rival=Math.hypot(f.x-o.x,f.y-o.y);
      if(rival<d)competition=Math.max(competition,Math.min(length*.7,(d-rival)*.55));
    }
    const cost=d+competition;
    if(cost<targetCost){best=f;distance=d;targetCost=cost;}
  }
  if (best) {
    if (distance < Math.max(7, length * .12)) {
      best.eaten = true;
      k.gulp = 1;
    } else {
      tx = (best.x - headX) / distance;
      ty = (best.y - headY) / distance;
      urgency = 1;
    }
  } else if (mouse.on && mouse.still > .6) {
    const dx = mouse.x - headX, dy = mouse.y - headY, d = Math.hypot(dx,dy);
    if (d < Math.min(220, w*.55) && d > length * .4) { tx += dx/d * .8; ty += dy/d * .8; urgency = .15; }
  }

  // Koi occasionally travel in loose company. Cohesion is weak, only
  // for compatible headings and comfortable spacing; collision avoidance and
  // feeding always win. The phase fades the impulse in and out organically.
  if (!best && !mouse.on) {
    const group = (1 + Math.sin(time * .11 + Math.floor(k.id / 2) * .9)) * .5;
    for (const other of others) {
      if (other === k) continue;
      const dx = other.x - k.x, dy = other.y - k.y, d = Math.hypot(dx, dy);
      if (d < length * .78 || d > length * 2.7) continue;
      const alignment = Math.cos(other.a - k.a);
      if (alignment < .45) continue;
      const influence = group * .22 * alignment * (1 - d / (length * 3));
      tx += (Math.cos(other.a) * .8 + dx / d * .2) * influence;
      ty += (Math.sin(other.a) * .8 + dy / d * .2) * influence;
    }
  }

  // Look forward before the banks, not when the head hits the edge. This
  // gives enough space for broad, planted turns and keeps fins in open water.
  const ahead = length * 1.05;
  const fx = k.x + Math.cos(k.a) * ahead, fy = k.y + Math.sin(k.a) * ahead;
  const left = Math.max(w * .095, length * .46), right = w - left;
  const upper = cy(fx) - hw(fx) * .73, lower = cy(fx) + hw(fx) * .73;
  const softness = Math.max(12, length * .28);
  const bx = (Math.max(0, left - fx) - Math.max(0, fx - right)) / softness;
  const by = (Math.max(0, upper - fy) - Math.max(0, fy - lower)) / softness;
  const bank = Math.hypot(bx,by);
  let bankHeading=null;
  if(bank > .001){
    const nx=bx/bank,ny=by/bank;
    // Prefer to slide along the bank as we aim back inward. Remember which
    // way the turn started so a nearly head-on approach cannot flip sides.
    if(!k.bankSide) {
      const cross=nx*Math.sin(k.a)-ny*Math.cos(k.a);
      k.bankSide=Math.abs(cross)>.10?Math.sign(cross):(k.id%2?1:-1);
    }
    bankHeading=Math.atan2(ny+nx*k.bankSide*.72,nx-ny*k.bankSide*.72);
  } else k.bankSide=0;
  // Anticipate crossing paths, rather than pushing away only at contact.
  let avoidX=0,avoidY=0;
  for (const other of others) {
    if (other === k) continue;
    const look=.65;
    const dx = k.x + Math.cos(k.a)*k.speed*look - other.x - Math.cos(other.a)*other.speed*look;
    const dy = k.y + Math.sin(k.a)*k.speed*look - other.y - Math.sin(other.a)*other.speed*look;
    const d = Math.hypot(dx, dy), range = (length + fishLength(other)) * .43;
    if (d > .01 && d < range) {
      const weight = .96 * (1 - d / range);
      tx += dx / d * weight; ty += dy / d * weight;
    }
    // Use the actual body centerlines, so noses and tails don't pass
    // straight through another fish during a tight turn. Soft lateral
    // separation is capped below one third of cruise speed.
    if(k.spine&&other.spine&&Math.hypot(k.x-other.x,k.y-other.y)<(length+fishLength(other))*.62){
      let closest=Infinity,cx=0,cy=0;
      for(const t of [.11,.37,.64,.85]){
        const a=fishPoint(k,t);
        for(const u of [.11,.37,.64,.85]){
          const b=fishPoint(other,u),dx=a.x-b.x,dy=a.y-b.y,d=Math.hypot(dx,dy);
          if(d<closest){closest=d;cx=dx;cy=dy;}
        }
      }
      const clearance=(length+fishLength(other))*.12;
      if(closest<clearance&&closest>.001){
        const force=(1-closest/clearance)**1.3;
        avoidX+=cx/closest*force;avoidY+=cy/closest*force;
        tx+=cx/closest*force*.65;ty+=cy/closest*force*.65;
      }
    }
  }
  const desired = bankHeading ?? Math.atan2(ty,tx);
  const base = Math.max(17, k.L * k.cruise);
  const target = base * (1 + urgency * .62) * (k.gulp > 0 ? .81 : 1);
  k.speed += (target - k.speed) * Math.min(1, dt * 2);
  k.gulp = Math.max(0, k.gulp - dt * 1.8);
  // Curvature is speed-limited: even an abrupt change in target cannot make
  // the fish twist into a knot or rotate on a stationary head.
  const maxTurn = k.speed / (length * .34);
  const goal = clamp(wrapAngle(desired - k.a) * 1.7, -maxTurn, maxTurn);
  k.angular += (goal - k.angular) * Math.min(1, dt * 6);
  k.angular = clamp(k.angular, -maxTurn, maxTurn);
  k.a = wrapAngle(k.a + k.angular * dt);
  k.turn += (clamp(k.angular / maxTurn, -1, 1) - k.turn) * Math.min(1, dt * 4);
  k.trailingTurn=(k.trailingTurn??k.turn)+(k.turn-(k.trailingTurn??k.turn))*(1-Math.exp(-dt*3.2));
  k.effort=(k.effort??1)+(clamp(.78+.34*urgency+.21*Math.abs(k.turn),.75,1.12)-(k.effort??1))*(1-Math.exp(-dt*2.7));
  k.phase = (k.phase + dt * (2.3 + k.speed / Math.max(k.L,1) * 4.5)) % TAU;
  // Water near the banks gently redirects the entire current, giving the
  // turning fish room without reflecting its heading or teleporting it.
  const railX=Math.min(w*.2,length*.44), railY=Math.min(h*.22,length*.42);
  const currentX=clamp((Math.max(0,railX-k.x)-Math.max(0,k.x-(w-railX)))/railX,-1,1);
  const currentY=clamp((Math.max(0,railY-k.y)-Math.max(0,k.y-(h-railY)))/railY,-1,1);
  // Each tail beat produces a very small pulse of forward thrust; inertia
  // keeps the motion smooth, without abrupt scale or speed changes.
  const thrust=k.speed*(1+.065*Math.cos(k.phase*2));
  const slip=Math.max(1,Math.hypot(avoidX,avoidY));
  const dx=Math.cos(k.a)*thrust+avoidX/slip*thrust*.29;
  const dy=Math.sin(k.a)*thrust+avoidY/slip*thrust*.29;
  // Drag and inertia smooth changes of velocity. Head orientation leads the
  // trajectory slightly during a turn; the body and tail follow it.
  const drag=1-Math.exp(-dt*8);
  k.vx=(k.vx??dx)+(dx-(k.vx??dx))*drag;
  k.vy=(k.vy??dy)+(dy-(k.vy??dy))*drag;
  const flow=waterVelocity(k.x,k.y,bounds,time);
  k.x += (k.vx + flow.x + currentX * thrust * 1.18) * dt;
  k.y += (k.vy + flow.y + currentY * thrust * 1.18) * dt;
  if(k.spine) bendSpine(k.spine,k.turn,k.phase,k.trailingTurn,k.effort);
  return best?.eaten ? best : null;
}

export function canSwim({ built, visible, hidden, reduced }) {
  return built && visible && !hidden && !reduced;
}
