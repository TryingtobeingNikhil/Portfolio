import {roadPose,wheelAngle,SKATE_RADIUS,balancePose,windMarks,wheelSparks} from './skate-motion.js?v=11';

const canvas=document.querySelector('[data-skate-scene]');
const ctx=canvas?.getContext('2d');
if(ctx){
 const scene=canvas.closest('.buddy-skater'),motion=matchMedia('(prefers-reduced-motion: reduce)');
 const body=new Image(),board=new Image();
 // An opt-in comparison keeps the previous painted 3D asset usable.
 const variants={pixel:'/assets/images/paper/buddy-pixel-skater.png?v=3',ink:'/assets/images/paper/buddy-skater-ink.webp',original:'/assets/images/paper/buddy-skater-balance.webp'};
 let style=new URLSearchParams(location.search).get('mascot')==='3d'?'original':'pixel';
 scene.dataset.skateStyle=style;
 let ready=false,visible=false,frame=0,last=0,elapsed=0,bodyBox=null;
 let logicalWidth=168;
 const ground=82,boardW=63,boardH=25.2,bodyHeight=50;
 // The soles are registered to the deck instead of the transparent frame.
 function spriteBounds(image){
   const scratch=document.createElement('canvas');scratch.width=image.naturalWidth;scratch.height=image.naturalHeight;
   const c=scratch.getContext('2d',{willReadFrequently:true});
   c.drawImage(image,0,0);
   const w=scratch.width,h=scratch.height,d=c.getImageData(0,0,w,h).data;
   let l=w,r=0,top=h,bottom=0;
   for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(d[(y*w+x)*4+3]>80){
     l=Math.min(l,x);r=Math.max(r,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
   }
   if(r<=l||bottom<=top)return {l:0,top:0,w,h,foot:w*.5};
   let fl=w,fr=0;
   for(let y=Math.max(top,Math.floor(bottom-(bottom-top)*.13));y<=bottom;y++)
     for(let x=l;x<=r;x++)if(d[(y*w+x)*4+3]>80){fl=Math.min(fl,x);fr=Math.max(fr,x);}
   return {l,top,w:r-l+1,h:bottom-top+1,foot:fr>=fl?(fl+fr)/2-l:(r-l)/2};
 }
 function wheel(cx,cy,sourceX,sourceY,angle){
   const r=SKATE_RADIUS*boardW/67;
   ctx.save();ctx.translate(cx,cy);ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.clip();
   ctx.rotate(angle);
   ctx.drawImage(board,sourceX-14,sourceY-14,28,28,-r,-r,r*2,r*2);
   // A tiny uneven sidewall highlight makes the otherwise round wheels
   // visibly spin without replacing the original painted tyre texture.
   ctx.strokeStyle='rgba(242,226,185,.42)';ctx.lineWidth=.65;
   ctx.beginPath();ctx.arc(0,0,r*.75,-.42,.35);ctx.stroke();
   ctx.strokeStyle='rgba(74,72,52,.28)';ctx.beginPath();
   ctx.arc(0,0,r*.76,1.85,2.35);ctx.stroke();
   ctx.restore();
 }
 // The only two arms are painted into this sprite. Deform the outer
 // sleeve regions of that same image, never draw extra limbs on top.
 // Head, torso and shoe registration stay fixed. Each strip is a small
 // continuous vertical warp so the fabric bends without detaching.
 function drawBalancedSprite(b,arm,s){
   const left=-b.foot*s,height=b.h*s;
   const smooth=n=>{n=Math.max(0,Math.min(1,n));return n*n*(3-2*n);};
   const strip=Math.ceil(b.w/45);
   for(let x=0;x<b.w;x+=strip){
     const width=Math.min(strip,b.w-x),u=(x+width*.5)/b.w;
     const near=u>.5;
     const wing=smooth(near?(u-.73)/.25:(.26-u)/.24);
     // Keep the outer strip monotonic even at full counterbalance.
     const dy=Math.max(-5.8,Math.min(5.8,-15*((near?arm.back:arm.front)-.36)))*wing;
     const x0=left+x*s,x1=left+(x+width)*s;
     if(Math.abs(dy)<.035){
       ctx.drawImage(body,b.l+x,b.top,width,b.h,x0,-height,x1-x0+.12,height);continue;
     }
     const knot=near?.53:.65;
     const rows=[0,knot-.14,knot,knot+.18,1];
     const shifts=[0,0,dy,0,0];
     for(let i=0;i<rows.length-1;i++){
       const srcY=b.h*rows[i],srcH=b.h*(rows[i+1]-rows[i]);
       const y0=-height+srcY*s+shifts[i],y1=-height+b.h*rows[i+1]*s+shifts[i+1];
       ctx.drawImage(body,b.l+x,b.top+srcY,width,srcH,x0,y0,x1-x0+.12,y1-y0+.1);
     }
   }
 }
 function drawWind(p,still,pale){
   ctx.save();ctx.lineCap='round';ctx.lineWidth=1.05;
   for(const mark of windMarks(elapsed,p,still)){
     ctx.strokeStyle=pale?`rgba(82,87,76,${mark.alpha})`:`rgba(192,195,174,${mark.alpha})`;
     ctx.beginPath();ctx.moveTo(mark.x,mark.y);
     ctx.quadraticCurveTo(mark.x+mark.length*.47,mark.y-2.2,mark.x+mark.length,mark.y-.3);ctx.stroke();
   }
   ctx.restore();
 }
 function drawSparks(still,pale){
   ctx.save();ctx.lineCap='round';ctx.lineWidth=1.1;ctx.globalAlpha=1;
   for(const spark of wheelSparks(elapsed,logicalWidth,still)){
     ctx.strokeStyle=pale?`rgba(177,105,35,${spark.alpha})`:`rgba(239,180,99,${spark.alpha})`;
     ctx.beginPath();ctx.moveTo(spark.tailX,ground+spark.tailY);
     ctx.lineTo(spark.x,ground+spark.y);ctx.stroke();
     ctx.fillStyle=pale?`rgba(184,111,42,${spark.alpha})`:`rgba(252,208,138,${spark.alpha})`;
     ctx.beginPath();ctx.arc(spark.x,ground+spark.y,.58,0,Math.PI*2);ctx.fill();
   }
   ctx.restore();
 }
 function paint(still=false){
   if(!ready)return;
   const p=roadPose(elapsed,logicalWidth,still);
   ctx.setTransform(canvas.width/logicalWidth,0,0,2,0,0);ctx.clearRect(0,0,logicalWidth,90);
   ctx.globalAlpha=p.opacity;
   scene.dataset.skateX=p.x.toFixed(2);
   scene.dataset.skateWidth=logicalWidth.toFixed(2);
   const pale=document.documentElement.dataset.theme==='light';
   drawWind(p,still,pale);
   ctx.fillStyle=pale?'rgba(80,66,50,.18)':'rgba(194,174,143,.16)';
   ctx.globalAlpha=p.opacity*(1-p.boardRise/23);
   for(const offset of [-16,16]){ctx.beginPath();ctx.ellipse(p.x+offset,ground+.4,9+p.boardRise*.23,1.6,0,0,Math.PI*2);ctx.fill();}
   drawSparks(still,pale);
   ctx.globalAlpha=p.opacity;
   const by=ground-boardH,scale=boardW/160,bx=-boardW/2,deck=by+5.6,axle=6;
   // Roll around the board's long axis, not around its centre as a flat
   // sticker. At edge-on the deck is narrow; the wheels turn with the deck.
   const face=Math.cos(p.flip),edge=Math.abs(face)<.065?(face<0?-.065:.065):face;
   ctx.save();ctx.translate(p.x,deck+axle-p.boardRise);ctx.rotate(p.pitch);ctx.scale(1,edge);
   ctx.drawImage(board,bx,-5.6-axle,boardW,boardH);
   const a=wheelAngle(p.distance,0,SKATE_RADIUS*boardW/67);
   wheel(bx+43*scale,-5.6-axle+48*scale,43,48,a);
   wheel(bx+119*scale,-5.6-axle+48*scale,119,48,a);
   ctx.restore();
   // Separate rider and board transforms let the deck pass underneath the
   // feet. The body compresses into the landing instead of floating.
   ctx.save();ctx.translate(p.x,deck-p.rise);
   // The soles keep their contact plane while he bends his upper body.
   // In flight the rider can rotate freely, then settles back onto the deck.
   const air=Math.min(1,p.rise/8);
   ctx.rotate(p.lean*air*.65);
   ctx.transform(1,0,-Math.tan(p.lean*(1-air*.65)),1,0,0);
   ctx.scale(1+p.crouch*.32,1-p.crouch);
   ctx.imageSmoothingEnabled=style!=='pixel';
   const b=bodyBox,s=Math.min(bodyHeight/b.h,62/b.w);
   drawBalancedSprite(b,balancePose(elapsed,p,still),s);
   ctx.restore();
   ctx.imageSmoothingEnabled=true;ctx.globalAlpha=1;
   scene.dataset.skatePhase=p.phase;
 }
 function tick(now){
   if(last)elapsed+=Math.min(.07,(now-last)/1000);
   last=now;paint();frame=requestAnimationFrame(tick);
 }
 function sync(){
   cancelAnimationFrame(frame);frame=last=0;
   const active=ready&&visible&&!document.hidden&&!motion.matches&&scene.hasAttribute('data-buddy-chosen');
   scene.dataset.skateMotion=active?'running':'resting';
   if(active)frame=requestAnimationFrame(tick);else paint(true);
 }
 function resize(){
   const w=scene.clientWidth,h=scene.clientHeight;
   if(w<1||h<1)return;
   logicalWidth=w*90/h;
   canvas.width=Math.ceil(logicalWidth*2);canvas.height=180;
   paint(motion.matches||scene.dataset.skateMotion!=='running');
 }
 if('ResizeObserver' in window)new ResizeObserver(resize).observe(scene);
 else addEventListener('resize',resize);
 function assetsReady(){
   if(!body.complete||!body.naturalWidth||!board.complete||!board.naturalWidth)return;
   bodyBox=spriteBounds(body);
   ready=true;scene.dataset.skateReady='true';resize();paint(true);sync();
 }
 body.onload=board.onload=assetsReady;
 body.onerror=()=>{
   if(style==='pixel'){style='ink';scene.dataset.skateStyle=style;body.src=variants.ink;}else if(style==='ink'){
     style='original';scene.dataset.skateStyle=style;body.src=variants.original;
   }
 };
 body.src=variants[style];
 board.src='/assets/images/paper/buddy-skateboard.webp';
 if('IntersectionObserver' in window)new IntersectionObserver(([e])=>{visible=e.isIntersecting;sync();},{threshold:.15}).observe(scene);
 else{visible=true;sync();}
 motion.addEventListener('change',sync);
 document.addEventListener('visibilitychange',sync);
 document.addEventListener('portfolio:buddy-selection',sync);
 new MutationObserver(()=>paint(motion.matches||scene.dataset.skateMotion!=='running')).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
}
