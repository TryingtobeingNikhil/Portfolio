/* A living sumi-e pond. The garden is an original transparent ink plate on
   the real sheet. Only the koi, food and ripple strokes are painted here.
   The continuous painted bodies and feeding interaction are live, not a GIF. */
import { moonDrift } from './night-cover.js?v=19';
import { TAU, openingLane, nearFloat, createSpine, bendSpine, fishPoint, fishLength, createFishMesh, warpFish, advanceFish, appendWake, waterVelocity, WAKE_LIFETIME, canSwim } from './koi-motion.js?v=8';
import { scheduleToss, tossPose, tossPosition, TOSS_WINDUP, TOSS_FLIGHT, skyState, fishingPose } from './living-motion.js?v=6';
(() => {
  const fig = document.querySelector('[data-pond]');
  const canvas = fig?.querySelector('canvas');
  const ctx = canvas?.getContext('2d');
  if (!ctx) return;
  const root = document.documentElement;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const feedButton = fig.querySelector('[data-pond-feed]');
  const buddy = fig.querySelector('.pond-buddy');
  const R = Math.random;
  let toss = null, tossTarget, tossFrom, tossMark, fishingGrip;
  let nextBlink = 0, watchStart = -Infinity, welcomeAt = Infinity;
  function setPose(pose) {
    if (buddy.dataset.pose !== pose) buddy.dataset.pose = pose;
  }
  function resetKeeper(first = false) {
    if (!buddy) return;
    toss = scheduleToss(time, R, first);
    tossMark = tossTarget = null;
    watchStart = -Infinity;
    nextBlink = time + 3 + R()*5;
    buddy.removeAttribute('data-buddy-golden');
    setPose('rest');
  }
  const mouse = { x: -1, y: -1, still: 0, on: false };
  const isLight = () => root.dataset.theme === 'light';
  const ink = (opacity) => isLight() ? `rgba(63,66,56,${Math.min(.92,opacity*1.38)})` : `rgba(214,203,178,${opacity})`;
  // Crimson vermilion, pale rice-paper bodies and soot black, like painted
  // kohaku, sanke and showa rather than a rainbow of game sprites.
  const VARIETIES = [
    { base: '#e7ddc6', patches: [[.06,.2,.1,.89,'#bd4635'],[.33,.54,-.12,.98,'#ba3f2d'],[.67,.77,.2,.71,'#b94a36']] },
    { base: '#e9e1cf', patches: [[.04,.26,-.1,.92,'#b83a30'],[.42,.57,.2,.94,'#bd4635'],[.3,.38,.5,.55,'#35312d'],[.63,.75,-.45,.56,'#35312d']] },
    { base: '#d9cebc', patches: [[.09,.27,.08,1,'#3c3832'],[.35,.54,.25,.91,'#b9412e'],[.61,.78,-.18,.93,'#3a342d']] },
    { base: '#efdfc1', patches: [[.06,.22,-.12,.95,'#c44b31'],[.34,.48,.3,.89,'#3e3a30'],[.58,.73,0,.99,'#be4631']] },
    { base: '#e7d8bd', patches: [[.08,.22,0,.66,'#b13727'],[.42,.53,-.28,.85,'#c54c34'],[.6,.71,.6,.45,'#514738']] },
  ];
  let w=0, h=0, dpr=1, raf=0, last=0, time=0, built=false, visible=false;
  let koi=[], food=[], ripples=[], waveLines=[], petals=[];
  let paintedFish = [];
  // One rare, muted ogon per visit at most, never a flashing skin change.
  const hasGoldenKoi = !fig.classList.contains('share__pond') && R() < .18;
  let goldSprite = null, nextRain = 16 + R() * 13, rainUntil = 0, nextDrop = 0;
  const GOLD = { base: '#d1ad68', patches: [[.06,.23,.1,.65,'#e7ce8c'],[.38,.68,-.18,.74,'#af864b']] };
  function goldenSprite(rect) {
    const copy = new Uint32Array(rect.source);
    const pixels = new Uint8ClampedArray(copy.buffer);
    for (let i=0;i<pixels.length;i+=4) {
      if (!pixels[i+3]) continue;
      const luminance = (.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2])/255;
      pixels[i]=69+luminance*165; pixels[i+1]=51+luminance*156; pixels[i+2]=29+luminance*111;
    }
    return {...rect,source:copy};
  }
  const sprites = new Image();
  // Read the transparent sprite sheet only once. Crop the three rows at
  // runtime, then resample at a small working resolution for seamless warping.
  sprites.addEventListener('load', () => {
    const atlas = document.createElement('canvas');
    atlas.width = sprites.naturalWidth; atlas.height = sprites.naturalHeight;
    const g = atlas.getContext('2d', { willReadFrequently: true });
    if (!g) return;
    g.drawImage(sprites, 0, 0);
    const { width: aw, height: ah } = atlas;
    const pixels = g.getImageData(0, 0, aw, ah).data;
    const rows = [];
    for (let row = 0; row < 3; row++) {
      let left = aw, right = 0, top = ah, bottom = 0;
      for (let y = Math.floor(row * ah / 3); y < Math.floor((row+1) * ah / 3); y++) {
        for (let x = 0; x < aw; x++) {
          if (pixels[(y * aw + x) * 4 + 3] < 100) continue;
          left = Math.min(left,x); right = Math.max(right,x);
          top = Math.min(top,y); bottom = Math.max(bottom,y);
        }
      }
      if (right-left < aw*.25 || bottom-top < 10) continue;
      left=Math.max(0,left-2);right=Math.min(aw,right+3);
      top=Math.max(Math.floor(row*ah/3),top-2);bottom=Math.min(Math.floor((row+1)*ah/3),bottom+3);
      const sw=240, sh=Math.max(1, Math.round((bottom-top)*sw/(right-left)));
      const sample=document.createElement('canvas');
      sample.width=sw; sample.height=sh;
      const sg=sample.getContext('2d', {willReadFrequently:true});
      if(!sg) continue;
      sg.drawImage(sprites,left,top,right-left,bottom-top,0,0,sw,sh);
      const source = new Uint32Array(sg.getImageData(0,0,sw,sh).data.buffer);
      rows.push({ width:sw, height:sh, source });
    }
    if (rows.length === 3) {
      paintedFish = rows;
      if (hasGoldenKoi) goldSprite = goldenSprite(rows[0]);
      fig.dataset.koiArtwork = 'painted';
      if (built) { prepareFishCanvases(); draw(); }
    }
  });
  sprites.addEventListener('error', () => { fig.dataset.koiArtwork = 'ink-fallback'; });
  // Decode the two large prints a little before reaching the bank. Direct
  // fragment visits use the same path, and the line-art fish can draw first.
  const approach = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    approach.disconnect();
    const bank = fig.querySelector('.pond__art[data-src]');
    if (bank) bank.src = bank.dataset.src;
    sprites.src = '/assets/images/paper/koi-paintings.webp';
  }, { rootMargin: '480px 0px' });
  approach.observe(fig);
  const cy = x => h * .51 + Math.sin(x / Math.max(w, 1) * TAU + .6) * h * .045;
  const hw = x => h * (.3 + Math.sin(x / Math.max(w, 1) * TAU) * .025);
  function makeKoi(v, i, count) {
    const L = Math.min(h * (.245 + R() * .045), w * .20), n=18, seg=L/n;
    const x = w * (.16 + .68 * (i + .5) / count);
    const y = cy(x) + openingLane(i) * h;
    const a = i % 2 ? Math.PI + .12 : -.10;
    const k = {v,L,n,seg,x,y,a,speed:L*.34,cruise:.29+R()*.10,
      phase:R()*TAU,angular:0,turn:0,gulp:0,id:i,pts:[],spine:createSpine(),wake:[],wakeClock:0};
    bendSpine(k.spine,k.turn,k.phase);
    updateSpine(k);
    return k;
  }
  // The fallback is painted along the same spine as the textured mesh.
  function updateSpine(k) {
    k.pts=Array.from({length:k.n+1},(_,i)=>{
      const p=fishPoint(k,i/k.n/1.3);
      return [p.x,p.y];
    });
  }
  const width = (k,t) => k.L*.117*(t<.15 ? .7+(t/.15)*.3 : Math.max(.13,Math.pow(1-(t-.15)/.85,.85)));
  function steer(k,dt) {
    const eaten = advanceFish(k,dt,{w,h,cy,hw},koi,food,mouse,time);
    if(eaten)ripples.push({x:eaten.x,y:eaten.y,r:2,a:.5,v:26});
    if(!k.paint)updateSpine(k);
    appendWake(k,dt,{w,h},time);
  }

  function bodyPath(k) {
    const L = [], Rt = [];
    for (let i = 0; i <= k.n; i++) {
      const p = k.pts[i], q = k.pts[Math.min(k.n, i + 1)], o = k.pts[Math.max(0, i - 1)];
      const ang = Math.atan2(o[1] - q[1], o[0] - q[0]), wd = width(k, i / k.n);
      const nx = -Math.sin(ang) * wd, ny = Math.cos(ang) * wd;
      L.push([p[0] + nx, p[1] + ny]); Rt.push([p[0] - nx, p[1] - ny]);
    }
    const head = k.pts[0], a0 = Math.atan2(head[1] - k.pts[1][1], head[0] - k.pts[1][0]);
    const path = new Path2D();
    path.moveTo(head[0] + Math.cos(a0) * k.seg * 0.9, head[1] + Math.sin(a0) * k.seg * 0.9);
    const side = arr => arr.forEach(([x, y], i) => {
      const nx2 = arr[Math.min(arr.length - 1, i + 1)];
      path.quadraticCurveTo(x, y, (x + nx2[0]) / 2, (y + nx2[1]) / 2);
    });
    side(L);
    const tail = k.pts[k.n];
    path.lineTo(tail[0], tail[1]);
    side(Rt.slice().reverse());
    path.closePath();
    return path;
  }


  function prepareFishCanvases() {
    if(!paintedFish.length)return;
    koi.forEach(k=>{
      const rect=k.golden && goldSprite ? goldSprite : paintedFish[k.id%paintedFish.length];
      const mesh=createFishMesh(rect.width,rect.height);
      const surface=document.createElement('canvas');
      surface.width=mesh.outWidth;surface.height=mesh.outHeight;
      const g=surface.getContext('2d');
      if(!g)return;
      const image=g.createImageData(surface.width,surface.height);
      k.paint={rect,mesh,surface,g,image,buffer:new Uint32Array(image.data.buffer)};
    });
  }
  // A single connected texture mesh with perpendicular cross-sections:
  // no gaps between the body and fins, and every stroke of pigment follows
  // the centerline through the curve.
  function drawPaintedKoi(k) {
    if(!k.paint)return false;
    const {rect,mesh,surface,g,image,buffer}=k.paint;
    warpFish(rect.source,buffer,mesh,k.spine,k.turn,k.phase);
    g.putImageData(image,0,0);
    const length=fishLength(k),scale=length/rect.width;
    ctx.save();
    ctx.translate(k.x,k.y);
    ctx.rotate(k.a);
    ctx.imageSmoothingEnabled=true;
    ctx.imageSmoothingQuality='high';
    if (isLight()) { ctx.shadowColor='rgba(70,60,45,.52)'; ctx.shadowBlur=Math.max(1,dpr*1.05); ctx.shadowOffsetY=.35*dpr; }
    ctx.drawImage(surface,-mesh.ox*scale,-mesh.oy*scale,surface.width*scale,surface.height*scale);
    ctx.restore();
    return true;
  }
  function drawKoi(k, body) {
    if (drawPaintedKoi(k)) return;
    const P=k.pts, v=k.v, n=k.n;
    const tangent=i=> {
      const prev=P[Math.max(0,i-1)], next=P[Math.min(n,i+1)];
      return Math.atan2(prev[1]-next[1],prev[0]-next[0]);
    };
    // Delicate, ink-outlined fins with fine radial lines like a hand drawing.
    const outline = isLight() ? 'rgba(54,43,32,.74)' : 'rgba(212,200,176,.62)';
    const pigment = 'rgba(219,209,186,.71)';
    ctx.save(); ctx.lineJoin='round'; ctx.lineCap='round';
    const fin = (x,y,a,length,spread) => {
      const tip=(angle,d)=>[x+Math.cos(angle)*d,y+Math.sin(angle)*d];
      const p=new Path2D();
      p.moveTo(x,y);
      p.quadraticCurveTo(...tip(a-spread*1.15,length*.65),...tip(a-spread*.26,length));
      p.quadraticCurveTo(...tip(a+spread*.57,length*.95),...tip(a+spread,length*.64));
      p.quadraticCurveTo(...tip(a+spread*.7,length*.3),x,y);
      ctx.fillStyle=pigment;ctx.fill(p);
      ctx.strokeStyle=outline;ctx.lineWidth=.65;ctx.stroke(p);
      ctx.save();ctx.clip(p);ctx.lineWidth=.45;
      for(let j=0;j<7;j++){
        const ang=a-spread*.84+j*spread*.24;
        ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(...tip(ang+.13,length*.49),...tip(ang,length*.98));ctx.stroke();
      }
      ctx.restore();
    };
    const tp=P[n], ta=tangent(n)+Math.PI, sway=Math.sin(k.phase-1.4)*.25;
    fin(tp[0],tp[1],ta+sway-.35,k.L*.32,.42);
    fin(tp[0],tp[1],ta+sway+.34,k.L*.30,.39);
    const pp=P[4], pa=tangent(4), flap=Math.sin(k.phase*1.3)*.13;
    for(const side of [-1,1]){
      const fx=pp[0]-Math.sin(pa)*width(k,.21)*.68*side;
      const fy=pp[1]+Math.cos(pa)*width(k,.21)*.68*side;
      fin(fx,fy,pa+Math.PI+side*(.94+flap),k.L*.19,.52);
    }
    ctx.fillStyle=v.base;ctx.fill(body);
    ctx.save();ctx.clip(body);
    // Irregular translucent pigment pools, attached to the spine rather than
    // screen-space dots, so they move naturally with the bend.
    for(const [t0,t1,side,scale,col] of v.patches){
      ctx.globalAlpha=.9;ctx.fillStyle=col;
      for(let i=Math.floor(t0*n);i<=Math.ceil(t1*n);i++){
        const p=P[i],a=tangent(i),wd=width(k,i/n);
        const wobble=.88+.14*Math.sin(i*2.4+k.id);
        ctx.beginPath();ctx.ellipse(p[0]-Math.sin(a)*wd*side,p[1]+Math.cos(a)*wd*side,wd*scale*wobble,wd*scale*(.75+.12*Math.cos(i*1.9)),a+.2,0,TAU);ctx.fill();
      }
    }
    ctx.globalAlpha=1;
    // Tiny hatch and scale arcs: ink washes still show the drawn construction.
    ctx.strokeStyle='rgba(63,48,34,.30)';ctx.lineWidth=.47;
    for(let i=3;i<n-1;i++){
      const [x,y]=P[i], a=tangent(i), wd=width(k,i/n);
      for(let j=-1;j<=1;j++){
        const px=x-Math.sin(a)*wd*j*.5, py=y+Math.cos(a)*wd*j*.5;
        ctx.beginPath();ctx.arc(px,py,wd*.43,a+1.1,a+5.15);ctx.stroke();
      }
    }
    // A broken soft dry-brush stroke along the back instead of a glossy specular.
    ctx.strokeStyle='rgba(252,242,219,.36)';ctx.lineWidth=1;
    for(let i=2;i<n-3;i+=3){
      ctx.beginPath();ctx.moveTo(...P[i]);ctx.quadraticCurveTo(...P[i+1],...P[i+2]);ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle=outline;ctx.lineWidth=.85;ctx.stroke(body);
    const head=P[1], a=tangent(1), ew=width(k,.07)*.65;
    ctx.fillStyle='#352c22';
    for(const side of [-1,1]) {
      ctx.beginPath();ctx.arc(head[0]-Math.sin(a)*ew*side,head[1]+Math.cos(a)*ew*side,Math.max(.8,k.L*.011),0,TAU);ctx.fill();
    }
    ctx.restore();
  }
  function makeWaterLines() {
    const count=Math.max(14,Math.round(w/20));
    waveLines=Array.from({length:count},(_,i)=>{
      const x=(i+.5)*w/count;
      return {x,y:cy(x)+(R()-.5)*h*.52,len:15+R()*36,phase:R()*TAU};
    });
    petals=[[.27,.72],[.72,.29],[.85,.61],[.32,.28],[.70,.76],[.09,.49]].map(([x,y],i)=>({
      x:w*x,y:h*y,phase:i*1.7,angle:i*1.3,size:.67+.25*Math.sin(i*2.5+.5)
    }));
  }
  const bankFade=x=>Math.max(0,Math.min(1,x/22,(w-x)/22));
  function pondFlow(x,y) {
    const flow=waterVelocity(x,y,{w,h},time);
    // The slow current curls a little around a passing fish. This only
    // displaces the tiny surface marks and floating petals, not the paper.
    for(const k of koi){
      const dx=x-k.x,dy=y-k.y,dist=Math.hypot(dx,dy),radius=fishLength(k)*.48;
      if(dist<radius&&dist>1){
        const strength=(1-dist/radius)**2*k.speed*.15;
        flow.x+=dx/dist*strength;flow.y+=dy/dist*strength;
      }
    }
    return flow;
  }
  function drift(p,dt,scale=1) {
    const flow=pondFlow(p.x,p.y);
    p.x+=flow.x*dt*scale;p.y+=flow.y*dt*scale;
  }
  function driftSurface(p,dt,scale) {
    drift(p,dt,scale);
    if(p.x>w+12){p.x=-12;p.y=cy(0)+(R()-.5)*h*.52;}
    if(p.x< -12)p.x=w+12;
    const center=cy(p.x),span=hw(p.x)*.93;
    p.y+=Math.min(1,dt*1.5)*(Math.max(center-span,Math.min(center+span,p.y))-p.y);
  }
  function drawBlossoms() {
    const size=Math.max(6.1,Math.min(10.3,h*.030));
    const pink=isLight()?['#b96e84','#dba1ad','#cc8195']:['#bf8293','#dc9fb1','#e1adbb'];
    const leaf=isLight()?'#687c58':'#91a87c';
    const pollen=isLight()?'#9c7160':'#c2a084';
    const blossom=(x,y,r,rotation)=>{
      ctx.save();ctx.translate(x,y);ctx.rotate(rotation);ctx.globalAlpha=.82;
      for(let i=0;i<5;i++){
        const a=i*TAU/5, radius=r*(.89+.09*Math.sin(i*4.3+rotation));
        ctx.save();ctx.rotate(a);
        ctx.fillStyle=pink[i%pink.length];
        ctx.beginPath();ctx.moveTo(-.1,0);
        ctx.bezierCurveTo(-radius*.62,-radius*.45,-radius*.55,-radius*.98,-radius*.07,-radius);
        ctx.bezierCurveTo(radius*.1,-radius*.83,radius*.15,-radius*1.02,radius*.37,-radius*.82);
        ctx.bezierCurveTo(radius*.72,-radius*.46,radius*.26,-radius*.12,0,0);ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle=pollen;ctx.globalAlpha=.67;
      for(let i=0;i<5;i++){
        const a=i*TAU/5+.2;ctx.beginPath();ctx.arc(Math.cos(a)*r*.18,Math.sin(a)*r*.18,.48,0,TAU);ctx.fill();
      }
      ctx.restore();
    };
    const smallLeaf=(x,y,r,angle)=>{
      ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.globalAlpha=.79;ctx.fillStyle=leaf;
      ctx.beginPath();ctx.moveTo(0,0);
      ctx.quadraticCurveTo(r*.55,-r*.39,r,0);ctx.quadraticCurveTo(r*.50,r*.36,0,0);ctx.fill();
      ctx.strokeStyle=isLight()?'#596e51':'#aab99a';ctx.globalAlpha=.53;ctx.lineWidth=.45;
      ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(r*.48,-r*.05,r*.88,0);ctx.stroke();
      ctx.restore();
    };
    // Small pink clusters nestled into the existing lily pads and reeds.
    // The open central channel remains the focus.
    const clusters=[{x:.79,y:.148,rot:.37,m:1},{x:.125,y:.81,rot:-.58,m:1},
      {x:.175,y:.21,rot:1.08,m:.68},{x:.87,y:.84,rot:-.45,m:.74}];
    for(const c of clusters){
      const x=c.x*w,y=c.y*h,r=size*c.m;
      smallLeaf(x-r*1.6,y+r*.7,r*1.55,c.rot+2.5);
      smallLeaf(x+r*.8,y-r*1.1,r*1.48,c.rot-.75);
      smallLeaf(x+r*1.6,y+r*.4,r*1.20,c.rot+.85);
      smallLeaf(x-r*.5,y+r*1.0,r*1.18,c.rot+1.9);
      blossom(x,y,r,c.rot);
      blossom(x+r*1.24,y+r*.63,r*.72,c.rot+1);
      blossom(x-r*1.10,y-r*.72,r*.59,c.rot-.8);
    }
    // Tiny floating fragments share the water's actual current. A broken
    // ring touches each petal so it appears afloat, instead of pasted on.
    for(const [i,p] of petals.entries()){
      const px=p.x,py=p.y+Math.sin(time*.65+p.phase)*.55;
      const a=bankFade(px),r=size*p.size;
      ctx.strokeStyle=ink(a*.16);ctx.lineWidth=.52;
      ctx.beginPath();ctx.ellipse(px,py,r*.95,r*.49,.10,.2,2.1);ctx.stroke();
      ctx.beginPath();ctx.ellipse(px,py,r*.95,r*.49,.10,3.35,5.1);ctx.stroke();
      if(i===4){smallLeaf(px,py,r*1.15,p.angle);continue;}
      ctx.save();ctx.translate(px,py);ctx.rotate(p.angle+Math.sin(time*.42+p.phase)*.2);
      ctx.globalAlpha=.73*a;ctx.fillStyle=pink[i%pink.length];
      ctx.beginPath();ctx.moveTo(0,-r*.48);ctx.quadraticCurveTo(r*.35,-r*.15,r*.14,r*.3);
      ctx.quadraticCurveTo(-r*.05,r*.46,-r*.23,r*.12);ctx.quadraticCurveTo(-r*.31,-r*.21,0,-r*.48);ctx.fill();
      ctx.restore();
    }
  }
  function drawWake(k) {
    const length=fishLength(k);
    // Each shed wavefront is a short broken crescent, not a line glued
    // to the fish. It spreads outward, drifts, and dissipates in place.
    for(const p of k.wake){
      const life=p.age/WAKE_LIFETIME;
      const fade=(1-life)**2*Math.min(1,p.age/.12);
      if(fade<=0)continue;
      const width=length*(.055+.12*life),back=length*(.035+.045*life);
      ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.angle);
      ctx.strokeStyle=ink((isLight()?.48:.55)*fade*p.strength);
      ctx.lineWidth=.55+.25*(1-life);
      for(const side of [-1,1]){
        ctx.beginPath();
        ctx.moveTo(back*.14,side*width*.55);
        ctx.quadraticCurveTo(-back*.32,side*width*.84,-back*1.35,side*width);
        ctx.stroke();
      }
      // A faint second front from the tail's alternating power stroke.
      if(life>.12&&Math.abs(Math.sin(p.phase))>.62){
        ctx.strokeStyle=ink(.13*fade);ctx.beginPath();
        ctx.moveTo(-back*.7,-width*.28);
        ctx.quadraticCurveTo(-back*1.4,0,-back*.7,width*.28);ctx.stroke();
      }
      ctx.restore();
    }
    // Pressure at the shoulder draws a soft bow wave around the gill,
    // and fins fan water out to either side with the same stroke phase.
    const p=fishPoint(k,.14),pace=Math.min(1,k.speed/(k.L*.48));
    ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.angle);
    ctx.lineWidth=.7;
    for(const side of [-1,1]){
      const beat=Math.sin(k.phase+side*.95),dy=side*length*(.14+.013*beat);
      ctx.strokeStyle=ink((isLight()?.25:.29)*pace);
      ctx.beginPath();ctx.moveTo(length*.12,dy*.54);
      ctx.quadraticCurveTo(length*.025,dy*1.08,-length*.13,dy*1.16);ctx.stroke();
      ctx.strokeStyle=ink(.17*pace*(.65+.35*beat));
      ctx.beginPath();ctx.moveTo(-length*.07,dy*1.29);
      ctx.quadraticCurveTo(-length*.16,dy*1.45,-length*.25,dy*1.46);ctx.stroke();
    }
    ctx.restore();
  }
  // The projectile is drawn in the same coordinates as the water. Its
  // landing calls the real food/ripple simulation, never a duplicate effect.
  function advanceBuddy() {
    if (!toss || motion.matches || !visible || document.hidden) return;
    if (!buddy.hasAttribute('data-buddy-chosen')) {
      if (time >= toss.start) resetKeeper();
      return;
    }
    const age = time - toss.start;
    if (age < 0) {
      if (hasGoldenKoi) {
        const near = buddy.hasAttribute('data-buddy-golden');
        const watching = nearFloat(koi[koi.length-1], rodPose().float, near);
        if (near !== watching) buddy.toggleAttribute('data-buddy-golden',watching);
      }
      const watch = time - watchStart;
      if (time >= nextBlink + .13) nextBlink = time + 4 + R()*6;
      if (watch < .14) setPose('look');
      else if (watch < 1.1) setPose('lean');
      else if (watch < 1.4) setPose('look');
      else if (time >= nextBlink) setPose('blink');
      else setPose(buddy.hasAttribute('data-buddy-golden') ? 'wonder' : 'rest');
      return;
    }
    const pose = tossPose(age);
    setPose(pose);
    if (age < TOSS_WINDUP) return;
    if (!tossTarget) {
      const x = w*toss.targetX;
      tossTarget = { x, y: cy(x) + hw(x)*toss.targetY };
    }
    if (age < TOSS_WINDUP + TOSS_FLIGHT) {
      tossMark = tossPosition(age, tossFrom, tossTarget, Math.min(39,h*.15));
      return;
    }
    tossMark = null;
    if (!toss.landed) {
      toss.landed = true;
      const { x, y } = tossTarget;
      if (toss.kind === 'food') dropFood(x,y,3,10);
      else ripples.push({x,y,r:2,a:.65,v:28},{x,y,r:4,a:.45,v:19},{x,y,r:1,a:.35,v:12});
      fig.dataset.buddyLastToss = toss.kind;
      fig.dataset.buddyLastTossAt = time.toFixed(3);
    }
    if (pose === 'rest') resetKeeper();
  }

  function drawToss() {
    if (!tossMark || !toss) return;
    const { x,y,progress } = tossMark;
    ctx.save();ctx.translate(x,y);ctx.rotate(progress*5);
    ctx.fillStyle = toss.kind === 'food' ? (isLight()?'#895f3f':'#c7a16d') : (isLight()?'#777269':'#b7afa2');
    ctx.beginPath();ctx.ellipse(0,0,toss.kind==='food'?2.3:3.5,toss.kind==='food'?1.9:2.2,0,0,TAU);ctx.fill();
    ctx.strokeStyle=ink(.4);ctx.lineWidth=.55;ctx.stroke();ctx.restore();
  }
  // Same coordinate space as the water, so the float and its little
  // ripple stay down on the water as the rod flexes above the bank.
  function rodPose() {
    const {x,span}=fishingGrip;
    return fishingPose(time,fishingGrip,span,cy(x-span*1.75)-hw(x-span*1.75)*.38,motion.matches);
  }
  function drawFishingRod(){
    // Keep the rod in the settled print, even when a theme switch redraws
    // the pond offscreen. Only the keeper's actions depend on selection.
    if (!fishingGrip || !fishingGrip.span) return;
    const {x,y,span}=fishingGrip;
    const p=rodPose();
    ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
    const wood=isLight()?'#755a3b':'#c2aa80',handle=isLight()?'#574b35':'#99846b';
    // A short wooden handle, flexing tapered bamboo and three subtle rings.
    const mid={x:x+(p.tip.x-x)*.53,y:y+(p.tip.y-y)*.53-p.flex};
    ctx.strokeStyle=wood;ctx.lineWidth=Math.max(1.05,span*.045);
    ctx.beginPath();ctx.moveTo(x+2,y+1);ctx.quadraticCurveTo(mid.x,mid.y,p.tip.x,p.tip.y);ctx.stroke();
    ctx.strokeStyle=handle;ctx.lineWidth=Math.max(2.4,span*.072);
    ctx.beginPath();ctx.moveTo(x+4,y+1.8);ctx.lineTo(x-span*.24,y-span*.095);ctx.stroke();
    ctx.strokeStyle=isLight()?'#534b3a':'#d2bfa1';ctx.lineWidth=.65;
    for(const f of [.26,.53,.79]){
      const rx=(1-f)*(1-f)*x+2*(1-f)*f*mid.x+f*f*p.tip.x;
      const ry=(1-f)*(1-f)*y+2*(1-f)*f*mid.y+f*f*p.tip.y;
      ctx.beginPath();ctx.ellipse(rx,ry+1.1,1.1,1.5,-.65,0,TAU);ctx.stroke();
    }
    // Fine slack line and cork float. Rendered with the existing ink
    // palette, not an opaque overlay or a separate animation loop.
    ctx.strokeStyle=ink(.46);ctx.lineWidth=.62;
    ctx.beginPath();ctx.moveTo(p.tip.x,p.tip.y);
    ctx.quadraticCurveTo(p.tip.x-span*.15,(p.tip.y+p.float.y)*.5,p.float.x,p.float.y-2);ctx.stroke();
    ctx.fillStyle='#d8c3a0';ctx.beginPath();ctx.ellipse(p.float.x,p.float.y-1,2.2,3.7,.11,0,TAU);ctx.fill();
    ctx.fillStyle='#b86455';ctx.beginPath();ctx.ellipse(p.float.x-.2,p.float.y-3.3,1.8,1.8,.11,0,TAU);ctx.fill();
    ctx.strokeStyle=ink(.23*(1-p.ripple));ctx.lineWidth=.65;
    ctx.beginPath();ctx.ellipse(p.float.x,p.float.y+1,3+8*p.ripple,1.3+3*p.ripple,.06,0,TAU);ctx.stroke();
    ctx.restore();
  }
  function draw() {
    ctx.clearRect(0,0,w,h);
    ctx.lineCap='round';
    // A broken moon reflection ripples along a small patch of open water.
    // The paper remains exposed between individual strokes.
    const reflection = .25 + .75*(1-sky.daylight);
    {
      // Carry the last visible offset of the print over the same local lunar arc.
      const rx=w*(sky.moon.x+moonDrift), ry=cy(rx)-h*.09;

      for(let i=0;i<7;i++){
        let dx=Math.sin(time*.36+i*1.13)*h*.012;
        const len=h*(.035 + .036*Math.sin((i+1)*.38));
        const y=ry+i*h*.019;
        // The same elliptical wavefronts that surround the food displace the ink.
        for (const ring of ripples) {
          if (Math.abs(rx-ring.x)>ring.r+10) continue;
          const distance=Math.hypot(rx-ring.x,(y-ring.y)/.68)-ring.r;
          if (Math.abs(distance)<10) dx+=ring.a*9*Math.sin(distance*Math.PI/10);
        }
        ctx.strokeStyle=ink((.065+.085*Math.sin(time*.5+i)**2)*reflection*(isLight()?1.12:1));
        ctx.lineWidth=.65;
        ctx.beginPath();ctx.moveTo(rx+dx-len,y);
        ctx.quadraticCurveTo(rx+dx,y-1.7,rx+dx+len,y);ctx.stroke();
      }
    }
    // Open paper is the water itself, with just a few interrupted ink marks.
    for(const l of waveLines){
      const x=l.x;
      const y=l.y+Math.sin(time*.5+l.phase)*.85;
      const alpha=bankFade(x)*(.70+.30*Math.sin(time*.32+l.phase)**2);
      ctx.strokeStyle=ink(.20*alpha);ctx.lineWidth=.65;
      ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+l.len*.48,y-2,x+l.len,y+.2);ctx.stroke();
      ctx.strokeStyle=ink(.11*alpha);
      ctx.beginPath();ctx.moveTo(x+4,y+3.2);ctx.quadraticCurveTo(x+l.len*.5,y+2.2,x+l.len*.8,y+3.2);ctx.stroke();
    }
    drawBlossoms();
    for(const fish of koi)drawWake(fish);
    for(const f of food){
      ctx.fillStyle=isLight()?'#8e6242':'#bb9870';
      ctx.globalAlpha=Math.min(1,f.life/2);ctx.beginPath();ctx.ellipse(f.x,f.y,1.7,1.3,.3,0,TAU);ctx.fill();ctx.globalAlpha=1;
    }
    for(const fish of koi) drawKoi(fish, fish.paint ? null : bodyPath(fish));
    drawToss();
    drawFishingRod();
    for(const r of ripples){
      ctx.lineWidth=.8;
      for(const s of [1,.66]){
        ctx.strokeStyle=ink(Math.max(0,r.a*s));ctx.beginPath();ctx.ellipse(r.x,r.y,r.r*s,r.r*s*.68,.08,.1,TAU-.22);ctx.stroke();
      }
    }
  }
  const deviceHour = () => {const d=new Date();return d.getHours()+d.getMinutes()/60;};
  let sky=skyState(deviceHour()), skyRefresh=0;
  function step(dt) {
    time+=dt;
    if(time>=skyRefresh){sky=skyState(deviceHour());skyRefresh=time+20;}
    if (!motion.matches && time >= welcomeAt) {
      welcomeAt = Infinity;
      dropFood(w*.5,cy(w*.5));
    }
    advanceBuddy();
    // Brief showers are simulated, not linked to real weather or geolocation.
    if (!motion.matches && time >= nextRain) {
      rainUntil = time + 6 + R()*4;
      nextDrop = time;
      nextRain = rainUntil + 30 + R()*35;
    }
    if(buddy){
      const rain=!motion.matches && time<rainUntil;
      if(buddy.hasAttribute('data-buddy-rain')!==rain)buddy.toggleAttribute('data-buddy-rain',rain);
    }
    if (time < rainUntil && time >= nextDrop) {
      const x=w*(.14+R()*.72), y=cy(x)+(R()-.5)*hw(x)*1.45;
      ripples.push({x,y,r:1,a:.27,v:16,decay:.155},{x,y,r:2,a:.19,v:20,decay:.14});
      const xx=Math.max(12,Math.min(w-12,x+(R()-.5)*Math.min(34,w*.13)));
      const yy=Math.max(cy(xx)-hw(xx)*.9,Math.min(cy(xx)+hw(xx)*.9,y+(R()-.5)*22));
      ripples.push({x:xx,y:yy,r:1,a:.19,v:15,decay:.13});
      nextDrop=time+.26+R()*.57;
    }
    koi.forEach(k=>steer(k,dt));
    for(const l of waveLines)driftSurface(l,dt,.65);
    for(const p of petals){driftSurface(p,dt,.75);p.angle+=dt*.024*Math.sin(time*.8+p.phase);}
    for(const f of food){f.life-=dt;drift(f,dt);}
    food=food.filter(f=>!f.eaten&&f.life>0);
    for(const r of ripples){r.r+=r.v*dt;r.a-=dt*(r.decay||.38);drift(r,dt,.55);}
    ripples=ripples.filter(r=>r.a>0);
    if(mouse.on) mouse.still+=dt;
  }
  function frame(now){
    raf=0;
    // A frame can see a preference change before the media event arrives.
    if (!shouldSwim()) { syncPlayback(); return; }
    const dt=Math.min(.04,(now-(last||now))/1000);last=now;
    step(dt);draw();
    raf=requestAnimationFrame(frame);
  }
  function build(){
    const r=canvas.getBoundingClientRect();
    if(!r.width||!r.height)return false;
    if (built && w===r.width && h===r.height && dpr===Math.min(devicePixelRatio||1,2)
        && (!buddy || buddy.getBoundingClientRect().width===fishingGrip.span)) return false;
    w=r.width;h=r.height;dpr=Math.min(devicePixelRatio||1,2);
    if(buddy){
      const b=buddy.getBoundingClientRect();
      // Both points are registered to the 26 × 28 keeper drawings.
      const point = (x,y) => ({x:b.left-r.left+b.width*x/26, y:b.top-r.top+b.height*y/28});
      fishingGrip = {...point(5,21),span:b.width};
      tossFrom = point(8,18);
      fig.dataset.fishingRod='ready';
    }
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const count=w<420?3:w<650?4:5;
    koi=Array.from({length:count},(_,i)=>{
      const golden=hasGoldenKoi&&i===count-1;
      const fish=makeKoi(golden?GOLD:VARIETIES[i%VARIETIES.length],i,count);
      fish.golden=golden;return fish;
    });
    prepareFishCanvases();food=[];ripples=[];makeWaterLines();built=true;
    resetKeeper(true);
    return true;
  }
  const shouldSwim=()=>canSwim({built,visible,hidden:document.hidden,reduced:motion.matches});
  function syncPlayback(){
    fig.dataset.pondMotion=shouldSwim()?'swimming':motion.matches?'reduced':'paused';
    if(!shouldSwim()){
      cancelAnimationFrame(raf);raf=0;last=0;mouse.on=false;
      if (motion.matches && built) {
        welcomeAt = Infinity;
        rainUntil = 0;
        buddy?.removeAttribute('data-buddy-rain');
        resetKeeper(true);
        draw();
      }
    }else if(!raf){last=0;raf=requestAnimationFrame(frame);}
  }
  const point=e=>{const r=canvas.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top];};
  function dropFood(x,y,count=6,spread=Math.min(27,w*.065)){
    if(!built)return;
    // Food lands in open water, never in the ink reeds.
    x=Math.max(10,Math.min(w-10,x));
    y=Math.max(cy(x)-hw(x)*.75,Math.min(cy(x)+hw(x)*.75,y));
    ripples.push({x,y,r:3,a:.7,v:30},{x,y,r:1,a:.45,v:19});
    // Scatter the food into a small natural ring instead of one crowded point.
    for(let i=0;i<count;i++){
      const angle=i*TAU/count+R()*.32,r=spread*(.45+R()*.55);
      const px=Math.max(10,Math.min(w-10,x+Math.cos(angle)*r));
      const py=Math.max(cy(px)-hw(px)*.75,Math.min(cy(px)+hw(px)*.75,y+Math.sin(angle)*r*.68));
      food.push({x:px,y:py,life:11});
    }
    // Bound the particle count even if the feed button is pressed repeatedly.
    if(food.length>90)food.splice(0,food.length-90);
  }
  function feed(x,y){
    dropFood(x,y);
    if(!built)return;
    if (motion.matches) {
      for(let i=0;i<140;i++)step(1/30);
      resetKeeper();
      draw();
    } else {
      welcomeAt = Infinity;
      // Let the visitor feed them. Finish a throw already in progress.
      if (toss && time < toss.start) {
        toss = scheduleToss(time,R);
        if (time-watchStart > 1.4) watchStart = time;
      }
      syncPlayback();
      if(!visible)draw();
    }
  }
  canvas.addEventListener('click',e=>feed(...point(e)));
  feedButton?.addEventListener('click',()=>feed(w*.5,cy(w*.5)));
  canvas.addEventListener('pointermove',e=>{
    if(!built||!raf||e.pointerType==='touch')return;
    const [x,y]=point(e);
    if(Math.hypot(x-mouse.x,y-mouse.y)>3)mouse.still=0;
    if(mouse.on&&Math.hypot(x-mouse.x,y-mouse.y)>26)ripples.push({x,y,r:1,a:.25,v:20});
    mouse.x=x;mouse.y=y;mouse.on=true;
  });
  canvas.addEventListener('pointerleave',()=>{mouse.on=false;});
  if(feedButton)feedButton.disabled=true;
  fig.hidden=false;
  new MutationObserver(()=>{if(built)draw();}).observe(root,{attributes:true,attributeFilter:['data-theme']});
  motion.addEventListener('change',syncPlayback);
  new IntersectionObserver(([entry])=>{
    visible=entry.intersectionRatio>=.1;
    if(visible&&!built&&build()){
      for(let i=0;i<30;i++)step(1/30);draw();
      if(feedButton)feedButton.disabled=false;
      let again=false;
      try{again=!!localStorage.getItem('koi-met');localStorage.setItem('koi-met','1');}catch(_){}
      if(again){
        const cap=fig.querySelector('.pond__t');
        if(cap)cap.textContent='They remember you. I come when you send an email.';
        if (!motion.matches) {
          welcomeAt = time + .9;
          resetKeeper();
        }
      }
    }
    syncPlayback();
  },{threshold:.1}).observe(canvas);
  document.addEventListener('visibilitychange',syncPlayback);
  let rt;
  window.addEventListener('resize',()=>{clearTimeout(rt);rt=setTimeout(()=>{if(built&&build()){draw();syncPlayback();}},200);});
})();
