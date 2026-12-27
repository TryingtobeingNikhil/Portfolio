/* A living sumi-e pond. The garden is an original transparent ink plate on
   the real sheet. Only the koi, food and ripple strokes are painted here.
   The continuous painted bodies and feeding interaction are live, not a GIF. */
import { TAU, createSpine, bendSpine, fishPoint, fishLength, createFishMesh, warpFish, advanceFish, appendWake, waterVelocity, WAKE_LIFETIME, canSwim } from './koi-motion.js?v=6';
(() => {
  const fig = document.querySelector('[data-pond]');
  const canvas = fig?.querySelector('canvas');
  const ctx = canvas?.getContext('2d');
  if (!ctx) return;
  const root = document.documentElement;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const feedButton = fig.querySelector('[data-pond-feed]');
  const R = Math.random;
  const mouse = { x: -1, y: -1, still: 0, on: false };
  const isLight = () => root.dataset.theme === 'light';
  const ink = (opacity) => isLight() ? `rgba(76,62,43,${opacity})` : `rgba(214,203,178,${opacity})`;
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
      fig.dataset.koiArtwork = 'painted';
      if (built) { prepareFishCanvases(); draw(); }
    }
  });
  sprites.addEventListener('error', () => { fig.dataset.koiArtwork = 'ink-fallback'; });
  sprites.src = '/assets/images/paper/koi-paintings.webp';
  const cy = x => h * .51 + Math.sin(x / Math.max(w, 1) * TAU + .6) * h * .045;
  const hw = x => h * (.3 + Math.sin(x / Math.max(w, 1) * TAU) * .025);
  function makeKoi(v, i, count) {
    const L = Math.min(h * (.245 + R() * .045), w * .20), n=18, seg=L/n;
    const x = w * (.16 + .68 * (i + .5) / count);
    const y = cy(x) + ((i % 3) - 1) * h * .125;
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
      const rect=paintedFish[k.id%paintedFish.length];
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
    const pink=isLight()?['#c77e92','#e6b0bd','#dc91a5']:['#bf8293','#dc9fb1','#e1adbb'];
    const leaf=isLight()?'#738b66':'#91a87c';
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
      ctx.strokeStyle=ink((isLight()?.40:.55)*fade*p.strength);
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
      ctx.strokeStyle=ink((isLight()?.19:.29)*pace);
      ctx.beginPath();ctx.moveTo(length*.12,dy*.54);
      ctx.quadraticCurveTo(length*.025,dy*1.08,-length*.13,dy*1.16);ctx.stroke();
      ctx.strokeStyle=ink(.17*pace*(.65+.35*beat));
      ctx.beginPath();ctx.moveTo(-length*.07,dy*1.29);
      ctx.quadraticCurveTo(-length*.16,dy*1.45,-length*.25,dy*1.46);ctx.stroke();
    }
    ctx.restore();
  }
  function draw() {
    ctx.clearRect(0,0,w,h);
    ctx.lineCap='round';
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
    for(const r of ripples){
      ctx.lineWidth=.8;
      for(const s of [1,.66]){
        ctx.strokeStyle=ink(Math.max(0,r.a*s));ctx.beginPath();ctx.ellipse(r.x,r.y,r.r*s,r.r*s*.68,.08,.1,TAU-.22);ctx.stroke();
      }
    }
  }
  function step(dt) {
    time+=dt;
    koi.forEach(k=>steer(k,dt));
    for(const l of waveLines)driftSurface(l,dt,.65);
    for(const p of petals){driftSurface(p,dt,.75);p.angle+=dt*.024*Math.sin(time*.8+p.phase);}
    for(const f of food){f.life-=dt;drift(f,dt);}
    food=food.filter(f=>!f.eaten&&f.life>0);
    for(const r of ripples){r.r+=r.v*dt;r.a-=dt*.38;drift(r,dt,.55);}
    ripples=ripples.filter(r=>r.a>0);
    if(mouse.on) mouse.still+=dt;
  }
  function frame(now){
    raf=0;
    if(!shouldSwim()){mouse.on=false;return;}
    const dt=Math.min(.04,(now-(last||now))/1000);last=now;
    step(dt);draw();
    raf=requestAnimationFrame(frame);
  }
  function build(){
    const r=canvas.getBoundingClientRect();
    if(!r.width||!r.height)return false;
    w=r.width;h=r.height;dpr=Math.min(devicePixelRatio||1,2);
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const count=w<420?3:w<650?4:5;
    koi=Array.from({length:count},(_,i)=>makeKoi(VARIETIES[i%VARIETIES.length],i,count));
    prepareFishCanvases();food=[];ripples=[];makeWaterLines();built=true;
    return true;
  }
  const shouldSwim=()=>canSwim({built,visible,hidden:document.hidden,reduced:motion.matches});
  function syncPlayback(){
    fig.dataset.pondMotion=shouldSwim()?'swimming':motion.matches?'reduced':'paused';
    if(!shouldSwim()){
      cancelAnimationFrame(raf);raf=0;last=0;mouse.on=false;
    }else if(!raf){last=0;raf=requestAnimationFrame(frame);}
  }
  const point=e=>{const r=canvas.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top];};
  function feed(x,y){
    if(!built)return;
    // Food lands in open water, never in the ink reeds.
    x=Math.max(10,Math.min(w-10,x));
    y=Math.max(cy(x)-hw(x)*.75,Math.min(cy(x)+hw(x)*.75,y));
    ripples.push({x,y,r:3,a:.7,v:30},{x,y,r:1,a:.45,v:19});
    // Scatter the food into a small natural ring instead of one crowded point.
    const scatter=Math.min(27,w*.065);
    for(let i=0;i<6;i++){
      const angle=i*TAU/6+R()*.32,r=scatter*(.45+R()*.55);
      const px=Math.max(10,Math.min(w-10,x+Math.cos(angle)*r));
      const py=Math.max(cy(px)-hw(px)*.75,Math.min(cy(px)+hw(px)*.75,y+Math.sin(angle)*r*.68));
      food.push({x:px,y:py,life:11});
    }
    if(motion.matches){for(let i=0;i<140;i++)step(1/30);draw();}
    else {syncPlayback();if(!visible)draw();}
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
        setTimeout(()=>feed(w*.5,cy(w*.5)),900);
      }
    }
    syncPlayback();
  },{threshold:.1}).observe(canvas);
  document.addEventListener('visibilitychange',syncPlayback);
  let rt;
  window.addEventListener('resize',()=>{clearTimeout(rt);rt=setTimeout(()=>{if(built&&build()){draw();syncPlayback();}},200);});
})();
