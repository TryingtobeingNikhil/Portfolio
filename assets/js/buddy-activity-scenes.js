import {scientistPose,chalkTrace} from './buddy-activity-motion.js?v=3';

const motion=matchMedia('(prefers-reduced-motion: reduce)');
const lightPaper=()=>document.documentElement.dataset.theme==='light';
function loadSprite(src){
 return new Promise((resolve,reject)=>{
   const image=new Image();
   image.onload=()=>resolve(image);
   image.onerror=reject;
   image.src=src;
 });
}
function bounds(image){
 const scratch=document.createElement('canvas');
 scratch.width=image.naturalWidth;scratch.height=image.naturalHeight;
 const g=scratch.getContext('2d',{willReadFrequently:true});g.drawImage(image,0,0);
 const w=scratch.width,h=scratch.height,pixels=g.getImageData(0,0,w,h).data;
 let left=w,right=0,top=h,bottom=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(pixels[(y*w+x)*4+3]>70){
   left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
 }
 if(right<=left||bottom<=top)return {image,left:0,top:0,w,h};
 return {image,left,top,w:right-left+1,h:bottom-top+1};
}
function startScene(canvas){
 if(!canvas)return;
 const ctx=canvas.getContext('2d');
 if(!ctx)return;
 const scene=canvas.closest('[data-buddy-scene]');
 let sprites,visible=false,elapsed=0,last=0,frame=0;
 const render=still=>{
   if(!sprites)return;
   ctx.setTransform(2,0,0,2,0,0);ctx.imageSmoothingEnabled=false;
   ctx.clearRect(0,0,canvas.width/2,canvas.height/2);
   const p=scientist(ctx,sprites,elapsed,still);
   scene.dataset.activityPhase=p.phase;
   scene.dataset.boardFacing=p.turn>.58?'board':p.turn<.35?'visitor':'turning';
 };
 const tick=now=>{
   if(last)elapsed+=Math.min(.07,(now-last)/1000);
   last=now;render(false);frame=requestAnimationFrame(tick);
 };
 const sync=()=>{
   cancelAnimationFrame(frame);frame=last=0;
   const active=Boolean(sprites&&visible&&!document.hidden&&!motion.matches&&scene.hasAttribute('data-buddy-chosen'));
   scene.dataset.activityMotion=active?'running':'resting';
   if(active)frame=requestAnimationFrame(tick);else render(motion.matches);
 };
 Promise.all([
   loadSprite('/assets/images/paper/buddy-pixel-lab.png?v=3'),
   loadSprite('/assets/images/paper/buddy-pixel-lab-back.png?v=3').catch(()=>null)
 ]).then(([front,back])=>{
   sprites=[bounds(front),bounds(back||front)];
   scene.dataset.activityReady='lab';render(true);sync();
 }).catch(()=>{}); // static original cutout remains if the artwork fails
 if('IntersectionObserver' in window)new IntersectionObserver(([e])=>{visible=e.isIntersecting;sync();},{threshold:.1}).observe(scene);
 else{visible=true;sync();}
 motion.addEventListener('change',sync);
 document.addEventListener('visibilitychange',sync);
 document.addEventListener('portfolio:buddy-selection',sync);
 new MutationObserver(()=>render(motion.matches)).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
}
function softShadow(ctx,x,y,rx,ry,alpha=.16){
 ctx.save();ctx.globalAlpha=alpha;
 ctx.fillStyle=lightPaper()?'#766a55':'#c6ac85';
 ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fill();
 ctx.restore();
}
function paw(ctx,x,y,rx,ry){
 ctx.fillStyle='#d99565';ctx.strokeStyle='#9c7655';ctx.lineWidth=.45;ctx.beginPath();ctx.ellipse(x,y,rx,ry,-.2,0,Math.PI*2);ctx.fill();ctx.stroke();
}
// A miniature chalk-green slate, using muted aged wood and imperfect chalk
// rather than a bright UI panel. Raster grain is deterministic and cached.
let slate;
function boardPlate(){
 if(slate)return slate;
 slate=document.createElement('canvas');slate.width=170;slate.height=145;
 const c=slate.getContext('2d');c.scale(2,2);
 c.lineCap='round';
 c.strokeStyle='#967655';c.lineWidth=3.1;
 c.beginPath();c.moveTo(13,47);c.lineTo(7,70);c.moveTo(67,47);c.lineTo(75,70);c.stroke();
 c.strokeStyle='#bea07a';c.lineWidth=.75;
 c.beginPath();c.moveTo(12,50);c.lineTo(8,68);c.moveTo(67,51);c.lineTo(73,68);c.stroke();
 c.fillStyle='#80664a';c.beginPath();c.moveTo(4,5);c.lineTo(80,4);c.lineTo(81,53);c.lineTo(3,54);c.closePath();c.fill();
 c.fillStyle='#b49b77';c.beginPath();c.moveTo(5,5);c.lineTo(79,5);c.lineTo(78,52);c.lineTo(5,52);c.closePath();c.fill();
 const green=c.createLinearGradient(0,8,0,49);green.addColorStop(0,'#52675a');green.addColorStop(.6,'#42574d');green.addColorStop(1,'#3a4e43');
 c.fillStyle=green;c.beginPath();c.moveTo(8,9);c.lineTo(76,8);c.lineTo(76,49);c.lineTo(8,49);c.closePath();c.fill();
 // Small irregular specks and previous erased chalk, not a repeating grid.
 let seed=1927;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 for(let i=0;i<570;i++){
   c.globalAlpha=.025+rand()*.09;c.fillStyle=i%2?'#e7d9b6':'#182e26';
   c.fillRect(9+rand()*66,10+rand()*38,.25+rand()*1.25,.25+rand()*.65);
 }
 c.globalAlpha=1;c.strokeStyle='#d2c4a45c';c.lineWidth=.55;
 c.beginPath();c.moveTo(9,10);c.lineTo(75,9);c.moveTo(9,49);c.lineTo(76,48);c.stroke();
 c.fillStyle='#967552';c.fillRect(5,52,74,2);
 c.fillStyle='#ddd2b9';c.fillRect(63,51,5,1.4);
 return slate;
}
function chalkArm(ctx,anchor,tip,reaching,erasing){
 const hx=anchor[0]+(tip[0]+3-anchor[0])*reaching;
 const hy=anchor[1]+(tip[1]+2-anchor[1])*reaching;
 ctx.lineCap='round';ctx.lineJoin='round';
 // The lab coat sleeve follows the elbow; the chalk and paw share the
 // same endpoint as the mark being drawn.
 ctx.strokeStyle='#b09d81';ctx.lineWidth=5.7;ctx.beginPath();
 ctx.moveTo(...anchor);ctx.quadraticCurveTo(anchor[0]-7,anchor[1]+3,hx,hy);ctx.stroke();
 ctx.strokeStyle='#e3d6be';ctx.lineWidth=4.2;ctx.beginPath();
 ctx.moveTo(anchor[0]-.25,anchor[1]-.6);ctx.quadraticCurveTo(anchor[0]-7,anchor[1]+1.8,hx,hy);ctx.stroke();
 if(reaching>.25){
   if(erasing){ctx.fillStyle='#b99b72';ctx.fillRect(hx-6,hy-3,6,5);ctx.fillStyle='#e1d7bd';ctx.fillRect(hx-6,hy-3,6,1.2);}
   else{ctx.strokeStyle='#f8edcf';ctx.lineWidth=1.55;ctx.beginPath();ctx.moveTo(hx-3,hy-2);ctx.lineTo(hx+1.4,hy+1.5);ctx.stroke();}
 }
 paw(ctx,hx,hy,2.65,3);
}
function scientist(ctx,sprites,t,still){
 const p=scientistPose(t,still),trace=chalkTrace(p.ink);
 softShadow(ctx,52,76,34,1.5,.12);
 ctx.drawImage(boardPlate(),10,12,85,72.5);
 ctx.save();ctx.beginPath();ctx.rect(18+p.erase*69,20,69*(1-p.erase),41);ctx.clip();
 ctx.strokeStyle='#f3e6c9dd';ctx.lineWidth=.95;ctx.lineCap='round';ctx.lineJoin='round';
 for(const line of trace.lines){
   ctx.beginPath();line.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();
 }
 ctx.restore();
 softShadow(ctx,p.x,79,16-p.bounce*.7,1.6,.15-p.bounce*.022);
 // Two aligned original views give an actual turn, with a short
 // perspective narrowing at the midpoint. The torso leans and compresses
 // around the feet rather than gliding like a single flat sticker.
 const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
 const blend=p.turn>.52?1:0,foreshorten=1-.095*Math.sin(Math.PI*p.turn);
 const sx=foreshorten*(1+p.squash*.34),sy=1-p.squash;
 const originY=76-p.bounce;
 ctx.save();ctx.translate(p.x,originY);ctx.rotate(p.lean);ctx.scale(sx,sy);
 const draw=(sprite,alpha)=>{
   if(alpha<.004)return;
   const height=44,wide=sprite.w*height/sprite.h;
   ctx.globalAlpha=alpha;
   ctx.drawImage(sprite.image,sprite.left,sprite.top,sprite.w,sprite.h,-wide/2,-height,wide,height);
 };
 // Interpolate the turn in a narrow, softly tapered window. Both views
 // use the same sole height and are aligned to the same foot pivot.
 draw(sprites[0],1-blend);draw(sprites[1],blend);ctx.restore();
 if(p.reach>.12){
   // Transform the shoulder with the same lean/squash as the coat.
   const localX=(-13.4+1.1*p.turn)*sx,localY=(-12.5-.8*p.step)*sy;
   const c=Math.cos(p.lean),s=Math.sin(p.lean);
   const shoulder=[p.x+localX*c-localY*s,originY+localX*s+localY*c];
   chalkArm(ctx,shoulder,p.hand,p.reach,p.phase==='erasing'||(p.phase==='returning'&&p.ink===0));
 }
 return p;
}
startScene(document.querySelector('[data-scientist-scene]'));
