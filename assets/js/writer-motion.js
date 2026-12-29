// A graphite tip travels the same coordinates that are deposited as ink.
// All timing is visible elapsed time; a lifted pencil never leaves a mark.
export const WRITING_CYCLE = 19;
export const WRITING_STROKES = [
  [[70,66],[73,65.35],[77,66],[81,65.45],[85,66]],
  [[70,72],[74,71.4],[78,72],[82,71.4],[86,72]],
  [[71,78],[74,77.3],[78,78],[82,77.5]],
];
const starts=[1.1,4.8,8.5], duration=2.5;
const clamp = n=>Math.min(1,Math.max(0,n));
const smooth = n=>{n=clamp(n);return n*n*(3-2*n)};
const lerp=(a,b,p)=>a+(b-a)*p;
export function strokePoint(points, progress) {
  const pos=clamp(progress)*(points.length-1);
  const i=Math.min(points.length-2,Math.floor(pos)), f=pos-i;
  // Smooth spline tangent on each stroke; final sampled coordinate is the tip.
  const a=points[Math.max(0,i-1)],b=points[i],c=points[i+1],d=points[Math.min(points.length-1,i+2)];
  return [0,1].map(k=>.5*((2*b[k])+(-a[k]+c[k])*f+(2*a[k]-5*b[k]+4*c[k]-d[k])*f*f+(-a[k]+3*b[k]-3*c[k]+d[k])*f*f*f));
}
export function writerPose(elapsed, still=false) {
  const t=still ? 13 : ((elapsed%WRITING_CYCLE)+WRITING_CYCLE)%WRITING_CYCLE;
  const progress=starts.map(start=>smooth((t-start)/duration));
  let tip=[70,62], lift=5, writing=false;
  for(let i=0;i<starts.length;i++){
    const start=starts[i], end=start+duration;
    if(t<start){
      const from=i?WRITING_STROKES[i-1].at(-1):[70,62];
      const to=WRITING_STROKES[i][0];
      const p=smooth((t-(i?starts[i-1]+duration:0))/(i?start-starts[i-1]-duration:start));
      tip=[lerp(from[0],to[0],p),lerp(from[1],to[1],p)];
      lift=(i?3.2:2.8)*Math.sin(p*Math.PI); break;
    }
    if(t<=end){
      tip=strokePoint(WRITING_STROKES[i],progress[i]);lift=0;writing=true;break;
    }
    if(i===starts.length-1){
      const p=smooth((t-end)/1.2);
      tip=[lerp(WRITING_STROKES[i].at(-1)[0],70,p),lerp(WRITING_STROKES[i].at(-1)[1],62,p)];
      lift=3.2*Math.sin(Math.PI*p);
    }
  }
  const dozeWeight=!still && Math.floor(elapsed/WRITING_CYCLE)%4===3 ? smooth((t-12.8)/1.2)*(1-smooth((t-16.3)/1.1)) : 0;
  const dozing=dozeWeight>0;
  const actualTip=[tip[0],tip[1]-lift];
  // Guide the pencil along the shoulder-to-tip direction. A small lift
  // changes angle without disconnecting the hand from the body.
  const angle=Math.atan2(actualTip[1]-48,actualTip[0]-55)+.10 + .04*dozeWeight;
  return {tip:actualTip,writing,dozing,dozeWeight,thinking:!writing&&!dozing&&t>=12.2,progress,opacity:still?1:1-smooth((t-17.5)/1.5),
    angle,body:still?0:.27*Math.sin(t*.55)-.65*dozeWeight};
}
