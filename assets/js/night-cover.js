/* A living celestial print: independent starlight, moon, aurora and meteors
   above the landscape engraving. Time runs only while the print is visible. */
import { scheduleMeteor, skyState } from './living-motion.js?v=6';
import { celestialState, scheduleAurora, auroraAmount, moonPlacement, auroraRibbon, auroraDensity, siderealDrift, siderealPoint, starShimmer } from './celestial-motion.js?v=6';

// Live binding for the pond. Keep the last visible drift while the cover sleeps.
export let moonDrift = 0;
const cover = document.querySelector('[data-night-cover]');
const canvas = cover?.querySelector('canvas');
const ctx = canvas?.getContext('2d');

if (ctx) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const skyPlate=cover.querySelector('.night-cover__turn-plate');
  let w = 0, h = 0, scale = 1;
  const light = () => document.documentElement.dataset.theme === "light";
  const skyInk = () => light() ? "99,93,127" : "218,224,239";
  const brightInk = () => light() ? "72,70,101" : "248,246,232";
  let visible = !('IntersectionObserver' in window), frame = 0, last = 0, time = 0;
  let seed = 89;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const stars = Array.from({ length: 112 }, (_, index) => ({
    x: .055 + random() * .89,
    y: .095 + random() * .62,
    phase: random() * Math.PI * 2,
    speed: .36 + random() * 1.4,
    size: .32 + random() * .66,
    luminosity: .48 + random()*.50,
    tint: index%7===0?'warm':index%5===0?'cool':'neutral',
    cross: index % 13 === 0,
  }));
  // Fixed, miniature lunar topography follows the crescent as it travels.
  const lunarGrain=Array.from({length:148},()=>({x:-1+random(),y:-1+random()*2,size:.012+random()*.022,tone:random()}));
  const lunarCraters=[[-.63,-.33,.15],[-.82,.08,.10],[-.56,.35,.14],[-.28,-.68,.08],[-.34,.7,.095],[-.69,.56,.065],[-.76,-.055,.057],[-.49,-.12,.047],[-.47,-.47,.063],[-.39,.24,.084],[-.69,-.62,.052],[-.47,.55,.073],[-.85,-.21,.045]];
  // The clock is the visitor's own device time; this is an artistic cycle,
  // not an astronomical calculation or a location/weather lookup.
  const hourNow = () => { const d = new Date(); return d.getHours() + d.getMinutes()/60 + d.getSeconds()/3600; };
  let localHour = hourNow(), nextClock = 0;
  let meteor = scheduleMeteor(0), lastMeteorSignal = -1;
  const signature = document.querySelector('.site-name .mascot-frame');
  let signatureVisible = false, glanced = false, glanceEnd = 0;
  function endGlance() {
    signature?.removeAttribute('data-glance');
    glanceEnd = 0;
  }
  let orbitX = skyState(localHour).moon.x;
  let sky = celestialState(localHour);
  let aurora = scheduleAurora(0, Math.random, true);
  function syncClock() {
    localHour = hourNow();
    orbitX = skyState(localHour).moon.x;
    sky = celestialState(localHour, time);
    cover.dataset.skyPhase = sky.phase;
    cover.style.setProperty('--sky-daylight', sky.daylight.toFixed(3));
    cover.style.setProperty('--sky-warmth', sky.warmth.toFixed(3));
    nextClock = time + 20;
  }
  const pointer = { x: -1000, y: -1000, amount: 0, target: 0 };

  function drawMeteor(t) {
    if (glanceEnd && t >= glanceEnd) endGlance();
    if (t > meteor.start + meteor.duration) meteor = scheduleMeteor(t);
    const trail = meteor;
    const age = (t - trail.start) / trail.duration;
    if (age < 0 || age > 1 || sky.stars < .18) return;
    if (lastMeteorSignal !== trail.start) {
      lastMeteorSignal = trail.start;
      document.dispatchEvent(new Event('portfolio:meteor'));
      // One small glance, only when the visitor can see both drawings.
      if (!glanced && signatureVisible) {
        glanceEnd = t + trail.duration + .18;
        glanced = true;
      }
    }
    if (glanceEnd && age >= .15 && !signature.hasAttribute('data-glance')) {
      signature.setAttribute('data-glance','');
    }
    {
      const x = w * (trail.x + trail.dx * age);
      const y = h * (trail.y + trail.dy * age);
      const fade = Math.sin(Math.PI * age) ** .65 * sky.stars;
      const length = 0.31 * Math.min(1, age * 5);
      const tailX = x - w * trail.dx * length;
      const tailY = y - h * trail.dy * length;
      const gradient = ctx.createLinearGradient(tailX, tailY, x, y);
      gradient.addColorStop(0, `rgba(${skyInk()},0)`);
      gradient.addColorStop(.72, `rgba(${skyInk()},${fade * .5})`);
      gradient.addColorStop(1, `rgba(${brightInk()},${fade * .95})`);
      if(!light()) {
        const halo=ctx.createLinearGradient(tailX,tailY,x,y);
        halo.addColorStop(0,'rgba(204,221,246,0)');halo.addColorStop(1,`rgba(204,221,246,${fade*.13})`);
        ctx.save();ctx.strokeStyle=halo;ctx.lineWidth=3.4;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(tailX,tailY);ctx.lineTo(x,y);ctx.stroke();ctx.restore();
      }
      ctx.lineWidth = 1.05;
      ctx.strokeStyle = gradient;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.fillStyle = `rgba(${brightInk()},${fade * .95})`;
      ctx.beginPath(); ctx.arc(x, y, .95, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Render a continuous light field into a small raster and then resample it
  // softly into the sky. Every neighbouring pixel blends with the next; the
  // old independently stroked rays created visible vertical fringes.
  const auroraBuffer=document.createElement('canvas');
  auroraBuffer.width=240;auroraBuffer.height=80;
  const auroraCtx=auroraBuffer.getContext('2d');
  const auroraPixels=auroraCtx?.createImageData(auroraBuffer.width,auroraBuffer.height);
  let auroraPaintedAt=-Infinity,auroraPalette='';
  function drawAurora(t) {
    if (t > aurora.start + aurora.duration) aurora = scheduleAurora(t);
    const amount = auroraAmount(t, aurora, sky.daylight);
    if (amount < .008 || !auroraPixels) return;
    const palette=light()?'ivory':'charcoal';
    if(t-auroraPaintedAt>=.055||auroraPalette!==palette){
      auroraPaintedAt=t;auroraPalette=palette;
      const a=palette==='ivory'?[108,139,126]:[125,188,163];
      const b=palette==='ivory'?[148,133,175]:[160,147,205];
      const strength=palette==='ivory'?.18:.25;
      const {width:aw,height:ah}=auroraBuffer;
      const data=auroraPixels.data;
      for(let col=0;col<aw;col++){
        const x=(col+.5)/aw;
        const first=auroraRibbon(x,t,aurora.phase,0);
        const second=auroraRibbon(x,t,aurora.phase,1);
        for(let row=0;row<ah;row++){
          const y=(row+.5)/ah;
          const aa=auroraDensity(y,first),bb=auroraDensity(y,second);
          const sum=aa+bb,offset=(row*aw+col)*4;
          if(sum<.002){data[offset+3]=0;continue;}
          data[offset]=(a[0]*aa+b[0]*bb)/sum;
          data[offset+1]=(a[1]*aa+b[1]*bb)/sum;
          data[offset+2]=(a[2]*aa+b[2]*bb)/sum;
          data[offset+3]=Math.min(255,sum*strength*255);
        }
      }
      auroraCtx.putImageData(auroraPixels,0,0);
    }
    ctx.save();ctx.globalAlpha=amount;
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    ctx.drawImage(auroraBuffer,0,0,w,h);ctx.restore();
  }

  const moonBuffer=document.createElement('canvas');
  moonBuffer.width=moonBuffer.height=160;
  const moonCtx=moonBuffer.getContext('2d');
  let moonPalette='';
  function paintMoonSurface(ctx,pale,r) {
    ctx.clearRect(0,0,160,160);ctx.save();ctx.translate(80,80);
    // A faint earthshine disc establishes a real lunar sphere. The crescent
    // has a curved terminator, shaded maria, crater depressions and tiny pits.
    const sphere=new Path2D();sphere.arc(0,0,r,0,Math.PI*2);
    const earthshine=ctx.createRadialGradient(-r*.4,-r*.32,r*.05,r*.22,r*.12,r);
    earthshine.addColorStop(0,pale?'rgba(143,133,162,.20)':'rgba(169,185,213,.19)');
    earthshine.addColorStop(1,pale?'rgba(96,87,116,.055)':'rgba(107,123,151,.045)');
    ctx.fillStyle=earthshine;ctx.fill(sphere);
    ctx.strokeStyle=pale?'rgba(106,100,124,.17)':'rgba(196,208,230,.13)';ctx.lineWidth=1.3;ctx.stroke(sphere);
    const disc=new Path2D();
    disc.moveTo(0,-r);disc.arc(0,0,r,-Math.PI/2,Math.PI/2,true);
    disc.bezierCurveTo(-r*.56,r*.60,-r*.56,-r*.60,0,-r);disc.closePath();
    const surface=ctx.createRadialGradient(-r*.79,-r*.43,r*.08,-r*.37,r*.22,r*1.24);
    surface.addColorStop(0,pale?'#cbc6ce':'#fff2d8');
    surface.addColorStop(.48,pale?'#a29ba9':'#e1dcd1');
    surface.addColorStop(.83,pale?'#797488':'#b3b6c5');
    surface.addColorStop(1,pale?'#625e72':'#777e91');
    ctx.fillStyle=surface;ctx.fill(disc);
    ctx.save();ctx.clip(disc);
    // Soft irregular basalt patches interrupt the lighter highlands.
    for(const [x,y,rx,ry,angle] of [[-.65,-.29,.22,.29,-.42],[-.68,.39,.22,.18,.36],[-.45,.03,.13,.20,-.25],[-.44,-.47,.19,.12,.12],[-.54,.64,.12,.14,.33]]){
      const g=ctx.createRadialGradient(x*r,y*r,0,x*r,y*r,r*rx*1.55);
      g.addColorStop(0,pale?'rgba(63,60,79,.46)':'rgba(61,69,87,.49)');
      g.addColorStop(1,'rgba(80,82,96,0)');ctx.fillStyle=g;
      ctx.beginPath();ctx.ellipse(x*r,y*r,rx*r,ry*r,angle,0,Math.PI*2);ctx.fill();
    }
    // Craters have a shaded recessed bowl and a delicate sunlit lower rim.
    for(const [x,y,size] of lunarCraters){
      const cx=x*r,cy=y*r,rr=Math.max(.43,size*r);
      const crater=ctx.createRadialGradient(cx-rr*.22,cy-rr*.22,rr*.08,cx,cy,rr);
      crater.addColorStop(0,pale?'rgba(61,56,72,.58)':'rgba(56,62,77,.62)');
      crater.addColorStop(.68,pale?'rgba(96,88,111,.38)':'rgba(104,111,130,.42)');
      crater.addColorStop(1,'rgba(115,115,128,0)');
      ctx.fillStyle=crater;ctx.beginPath();ctx.arc(cx,cy,rr,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle=pale?'rgba(245,238,226,.48)':'rgba(255,246,223,.62)';
      ctx.lineWidth=Math.max(.3,r*.025);ctx.beginPath();ctx.arc(cx,cy,rr*.84,.21,2.24);ctx.stroke();
    }
    for(const p of lunarGrain){
      ctx.fillStyle=p.tone>.56?(pale?'rgba(248,241,224,.35)':'rgba(255,247,228,.52)'):(pale?'rgba(70,64,83,.29)':'rgba(69,75,95,.26)');
      ctx.beginPath();ctx.arc(p.x*r,p.y*r,Math.max(.18,r*p.size),0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle=pale?'rgba(91,83,109,.5)':'rgba(246,233,207,.48)';ctx.lineWidth=1.45;ctx.stroke(disc);
    ctx.restore();
  }
  function drawMoon(t,drift,placement) {
    if(!moonCtx)return;
    const { x:px, y:py, radius:r, alpha }=placement;
    const pale=light(),palette=pale?'ivory':'charcoal';
    if(moonPalette!==palette){paintMoonSurface(moonCtx,pale,60);moonPalette=palette;}
    if (!pale) {
      const glow=ctx.createRadialGradient(px,py,r*.38,px,py,r*2.55);
      glow.addColorStop(0,`rgba(210,222,242,${alpha*.075})`);
      glow.addColorStop(.42,`rgba(210,222,242,${alpha*.027})`);
      glow.addColorStop(1,'rgba(210,222,242,0)');
      ctx.fillStyle=glow;ctx.beginPath();ctx.arc(px,py,r*2.55,0,Math.PI*2);ctx.fill();
    }
    ctx.save();ctx.translate(px,py);ctx.rotate(-.23+drift.angle);ctx.globalAlpha=alpha;
    const size=r*160/60;ctx.drawImage(moonBuffer,-size/2,-size/2,size,size);ctx.restore();
  }

  function paint(t = 0, animate = false) {
    if (!w || !h) return;
    const drift=animate?siderealDrift(t):{x:0,y:0,angle:0,scale:1};
    if(skyPlate){
      if(cover.hasAttribute('data-sidereal-ready')!==animate)cover.toggleAttribute('data-sidereal-ready',animate);
      if(animate)skyPlate.style.transform=`translate(${drift.x*100}%,${drift.y*100}%) rotate(${drift.angle}rad) scale(${drift.scale})`;
    }
    ctx.clearRect(0, 0, w, h);
    if (animate) drawAurora(t);
    const state=celestialState(localHour,t);
    const moonPoint=siderealPoint(state.moon.x,state.moon.y,w,h,drift);
    state.moon={...state.moon,x:moonPoint.x/w,y:moonPoint.y/h};
    const moon={...moonPlacement(state,w,h),alpha:state.moon.alpha};
    moonDrift = moon.x / w - orbitX;
    for (const star of stars) {
      const wave=starShimmer(t,star.phase,star.speed);
      const {x,y}=siderealPoint(star.x,star.y,w,h,drift);
      if(Math.hypot(x-moon.x,y-moon.y)<moon.radius+1||y<0||y>h*.76||x<0||x>w)continue;
      const near = animate ? Math.max(0, 1 - Math.hypot(x - pointer.x, y - pointer.y) / 82) * pointer.amount : 0;
      const horizon=Math.min(1,Math.max(0,(h*.76-y)/(h*.10)));
      const opacity=Math.min(.95,star.luminosity*wave+near*.21)*sky.stars*horizon;
      const color=light()?(star.tint==='warm'?'115,99,82':star.tint==='cool'?'92,109,142':skyInk()):(star.tint==='warm'?'241,218,177':star.tint==='cool'?'176,207,242':skyInk());
      const r=star.size*(.82+wave*.28)*(star.cross?1.22:1);
      if(star.cross&&!light()){
        const glow=ctx.createRadialGradient(x,y,0,x,y,r*4.2);
        glow.addColorStop(0,`rgba(${color},${opacity*.38})`);glow.addColorStop(1,`rgba(${color},0)`);
        ctx.fillStyle=glow;ctx.beginPath();ctx.arc(x,y,r*4.2,0,Math.PI*2);ctx.fill();
      }
      ctx.fillStyle=`rgba(${color},${opacity})`;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
      if (star.cross && wave>.45) {
        const strength=(wave-.45)/.55;
        const ray=r*(1+1.9*strength);
        ctx.lineWidth=.53;ctx.strokeStyle=`rgba(${brightInk()},${opacity*.65*strength})`;
        ctx.beginPath();ctx.moveTo(x-ray,y);ctx.lineTo(x+ray,y);ctx.moveTo(x,y-ray);ctx.lineTo(x,y+ray);ctx.stroke();
      }
    }
    if (animate) drawMeteor(t);
    drawMoon(t,drift,moon);
  }

  function tick(now) {
    if (!last) last = now;
    const elapsed = now - last;
    if (elapsed >= 29) {
      const dt = Math.min(elapsed / 1000, .1);
      time += dt;
      if (time >= nextClock) syncClock();
      pointer.amount += (pointer.target - pointer.amount) * (1 - Math.exp(-5 * dt));
      paint(time, true);
      last = now;
    }
    frame = requestAnimationFrame(tick);
  }
  function syncMotion() {
    const moving = visible && !document.hidden && !motion.matches;
    cover.dataset.moving = String(moving);
    cancelAnimationFrame(frame);
    frame = last = 0;
    if (visible && !document.hidden) syncClock();
    if (!moving && glanceEnd) endGlance();
    if (moving) frame = requestAnimationFrame(tick);
    else if (motion.matches) paint(time);
  }
  cover.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
    const bounds = canvas.getBoundingClientRect();
    pointer.x = (event.clientX - bounds.left) * w / bounds.width;
    pointer.y = (event.clientY - bounds.top) * h / bounds.height;
    pointer.target = 1;
  });
  cover.addEventListener('pointerleave', () => { pointer.target = 0; });
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.target === cover) {
          visible = entry.isIntersecting;
          syncMotion();
        } else {
          signatureVisible = entry.isIntersecting;
          if (!signatureVisible && glanceEnd) endGlance();
        }
      }
    });
    observer.observe(cover);
    if (signature) observer.observe(signature);
  }
  function resize() {
    const rect=canvas.getBoundingClientRect();
    const nextW=Math.round(rect.width),nextH=Math.round(rect.height);
    if(!nextW||!nextH)return;
    const dpr=Math.min(2,window.devicePixelRatio||1);
    if(w===nextW&&h===nextH&&scale===dpr)return;
    w=nextW;h=nextH;scale=dpr;
    canvas.width=Math.round(w*scale); canvas.height=Math.round(h*scale);
    ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
    paint(time,cover.dataset.moving==='true'&&!document.hidden&&!motion.matches);
  }
  if('ResizeObserver' in window) new ResizeObserver(resize).observe(cover);
  else window.addEventListener('resize',resize,{passive:true});
  motion.addEventListener('change', syncMotion);
  document.addEventListener('visibilitychange', syncMotion);
  new MutationObserver(() => { paint(time, !motion.matches); }).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
  syncClock();
  resize();
  paint();
  syncMotion();
}
