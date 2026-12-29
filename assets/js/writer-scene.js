import { writerPose, WRITING_STROKES, strokePoint } from './writer-motion.js?v=4';

// A little painted writer on the actual paper. Separate body and notebook
// plates let the pencil, sleeve and deposited graphite share one coordinate.
const canvas=document.querySelector('[data-writer-scene]');
const ctx=canvas?.getContext('2d');
if(ctx){
  const scene=canvas.closest('.writing-buddy');
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  let ready=false,visible=false,raf=0,last=0,elapsed=0,body,notebook;
  const light=()=>document.documentElement.dataset.theme==='light';
  const load=src=>new Promise((resolve,reject)=>{
    const image=new Image();image.onload=()=>resolve(image);image.onerror=reject;image.src=src;
  });
  function paint(still=false){
    if(!ready)return;
    const p=writerPose(elapsed,still);
    ctx.setTransform(2,0,0,2,0,0);ctx.imageSmoothingEnabled=false;ctx.clearRect(0,0,160,90);
    // The whole illustration is mirrored, so he looks into the chapter.
    ctx.save();ctx.translate(160,0);ctx.scale(-1,1);

    ctx.fillStyle=light()?'rgba(95,71,47,.11)':'rgba(200,159,103,.10)';
    ctx.beginPath();ctx.ellipse(37,80,27,2.8,0,0,Math.PI*2);ctx.fill();
    ctx.beginPath();ctx.ellipse(88,84,31,2.1,0,0,Math.PI*2);ctx.fill();
    // A separate open gouache notebook, not a rectangular UI scrap.
    ctx.drawImage(notebook,57,49,66,36);
    ctx.save();ctx.globalAlpha=.8*p.opacity;ctx.lineWidth=.64;ctx.lineCap='round';ctx.lineJoin='round';
    ctx.strokeStyle='#6b5c4c';
    WRITING_STROKES.forEach((stroke,i)=>{
      const progress=p.progress[i];if(progress<=0)return;
      ctx.beginPath();ctx.moveTo(...stroke[0]);
      const n=Math.ceil(progress*36);
      for(let j=1;j<n;j++)ctx.lineTo(...strokePoint(stroke,progress*j/n));
      ctx.lineTo(...strokePoint(stroke,progress));ctx.stroke();
    });ctx.restore();

    // The glasses and knitwear are part of the painted character, not
    // floating overlays. He leans from his seated feet, never slides.
    const rotation=p.body*.065+(p.thinking?-.015:0);
    const bx=37,by=79;
    ctx.save();ctx.translate(bx,by);ctx.rotate(rotation);
    ctx.drawImage(body,-27,-68,52,68);ctx.restore();
    const c=Math.cos(rotation),s=Math.sin(rotation);
    const anchor=[bx+14*c+12*s,by+14*s-12*c];
    // Find a natural grip along a fixed-length pencil; the existing sleeve
    // and short reaching forearm follow the grip (rather than a detached stick).
    const vx=p.tip[0]-anchor[0],vy=p.tip[1]-anchor[1];
    const angle=Math.atan2(vy+6,vx);
    const length=32,gripDistance=Math.min(24,Math.max(15,Math.hypot(vx,vy)-2));
    const grip=[p.tip[0]-Math.cos(angle)*gripDistance,p.tip[1]-Math.sin(angle)*gripDistance];
    ctx.lineCap='round';ctx.lineJoin='round';
    ctx.strokeStyle='#81765a';ctx.lineWidth=6.9;
    ctx.beginPath();ctx.moveTo(...anchor);ctx.quadraticCurveTo(anchor[0]+2,anchor[1]+2,...grip);ctx.stroke();
    ctx.strokeStyle='#a09575';ctx.lineWidth=5.4;
    ctx.beginPath();ctx.moveTo(anchor[0],anchor[1]-.4);ctx.quadraticCurveTo(anchor[0]+2,anchor[1]+1.5,...grip);ctx.stroke();

    // The graphite point is the very same sampled coordinate as the line.
    ctx.save();ctx.translate(...p.tip);ctx.rotate(angle);
    ctx.fillStyle='#b17f4d';ctx.strokeStyle='#795b40';ctx.lineWidth=.45;
    ctx.beginPath();ctx.moveTo(-length,-1.6);ctx.lineTo(-5,-1.6);ctx.lineTo(0,0);ctx.lineTo(-5,1.6);ctx.lineTo(-length,1.6);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.fillStyle='#e4c797';ctx.beginPath();ctx.moveTo(-5,-1.55);ctx.lineTo(0,0);ctx.lineTo(-5,1.55);ctx.closePath();ctx.fill();
    ctx.fillStyle='#554a3f';ctx.beginPath();ctx.moveTo(-1.9,-.65);ctx.lineTo(0,0);ctx.lineTo(-1.9,.65);ctx.closePath();ctx.fill();
    ctx.strokeStyle='#edc184';ctx.lineWidth=.55;ctx.beginPath();ctx.moveTo(-length+1,-.9);ctx.lineTo(-6,-.9);ctx.stroke();
    ctx.fillStyle='#af8b83';ctx.fillRect(-length,-1.6,3,3.2);
    // Little painted paw covers the barrel at the grip.
    ctx.fillStyle='#e4a372';ctx.strokeStyle='#9a704e';ctx.lineWidth=.45;
    ctx.beginPath();ctx.ellipse(-gripDistance,0,3.3,2.8,-.2,0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.restore();ctx.restore();

    if(p.dozing){
      ctx.save();ctx.fillStyle=light()?'#796b5b':'#ccbba4';ctx.font='italic 9px Georgia';
      ctx.globalAlpha=.55*p.dozeWeight;ctx.fillText('z',136,22-2*Math.sin(elapsed*2));ctx.restore();
    }
  }
  function tick(now){
    if(last)elapsed+=Math.min(.08,(now-last)/1000);
    last=now;paint();raf=requestAnimationFrame(tick);
  }
  function sync(){
    cancelAnimationFrame(raf);raf=last=0;
    const running=ready&&visible&&!document.hidden&&!motion.matches&&scene.hasAttribute('data-buddy-chosen');
    scene.dataset.writerMotion=running?'writing':'resting';
    if(running)raf=requestAnimationFrame(tick);
    else if(ready)paint(motion.matches);
  }
  Promise.all([load('/assets/images/paper/buddy-pixel-writer.png'),load('/assets/images/paper/buddy-pixel-notebook.png')])
    .then(images=>{[body,notebook]=images;ready=true;scene.dataset.writerReady='true';paint(motion.matches);sync();})
    .catch(()=>{}); // Static painted character remains if an image cannot load.
  if('IntersectionObserver' in window){
    new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync();},{threshold:.12}).observe(scene);
  }else{visible=true;sync();}
  motion.addEventListener('change',sync);
  document.addEventListener('visibilitychange',sync);
  document.addEventListener('portfolio:buddy-selection',sync);
  new MutationObserver(()=>paint(motion.matches)).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
}
