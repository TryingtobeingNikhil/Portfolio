// Time is accumulated only while the selected scene is visible. Slow
// purposeful work: step up, draw, examine, wipe, then settle again.
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>{t=clamp(t);return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
export const CHALK_PATHS=[
 [[29,55],[30,35]],[[27,38],[30,34],[33,38]],
 [[29,55],[69,55]],[[65,52],[70,55],[65,58]],
 [[33,52],[38,51],[44,49],[50,45],[56,39],[61,33],[67,28]],
 [[65,30],[66,29],[67,30]],[[55,40],[56,39],[57,40]],[[41,49],[42,48],[43,49]]
];
const paths=CHALK_PATHS.map((points,i)=>{
 const lengths=points.slice(1).map((p,j)=>Math.hypot(p[0]-points[j][0],p[1]-points[j][1]));
 const last=points.at(-1),next=CHALK_PATHS[i+1]?.[0]||last;
 // Long chalk lifts get proportionate time, not a fixed three-pixel
 // allocation that used to make his entire body twitch across the board.
 const lift=Math.max(6,Math.hypot(next[0]-last[0],next[1]-last[1])*1.35);
 return {points,lengths,length:lengths.reduce((a,b)=>a+b,0),lift,next};
});
const planLength=paths.reduce((n,p)=>n+p.length+p.lift,0);
export function chalkTrace(progress){
 let remaining=clamp(progress)*planLength,point=paths[0].points[0],down=false;
 const lines=[];
 for(const {points,lengths,length,lift,next} of paths){
   if(remaining<=0)break;
   const line=[points[0]];let consumed=0;
   for(let j=0;j<lengths.length;j++){
     const a=points[j],b=points[j+1],fraction=clamp((remaining-consumed)/lengths[j]);
     if(fraction<=0)break;
     point=[mix(a[0],b[0],fraction),mix(a[1],b[1],fraction)];line.push(point);
     consumed+=lengths[j];if(fraction<1)break;
   }
   if(line.length>1)lines.push(line);
   if(remaining<length){down=true;break;}
   remaining-=length;
   if(remaining<lift){
     const f=ease(remaining/lift);
     point=[mix(point[0],next[0],f),mix(point[1],next[1],f)];
     break;
   }
   remaining-=lift;
 }
 return {lines,point,down};
}
export const LAB_TIMES={write:2.5,inspect:22.5,reflect:24.6,return:29.2,erase:31.7,settle:36.2};
export const LAB_CYCLE=38.7;
const writeX=ink=>{
 // Move the feet only to establish a working stance. A broad averaging
 // window filters out short stroke reversals; the sleeve does the writing.
 let x=0;
 for(const delta of [-.075,-.045,0,.045,.075])x+=chalkTrace(clamp(ink+delta)).point[0]/5;
 return Math.max(60,Math.min(90,x+23));
};
export function scientistPose(elapsed,still=false){
 const t=Math.max(0,elapsed),q=t%LAB_CYCLE;
 if(still)return {phase:'resting',ink:1,erase:0,reach:0,lean:0,x:112,hand:[68,42],turn:0,bounce:0,squash:0,step:0};
 const T=LAB_TIMES;
 const stride=(u,amount=1)=>Math.sin(u*Math.PI*3)**2*.8*amount;
 const stance=(turn,bounce=0,squash=0,step=0)=>({turn,bounce,squash,step});
 if(q<T.write){
   const u=q/T.write,f=ease(u);
   return {phase:'approaching',ink:0,erase:0,reach:ease((u-.65)/.35),lean:-.075*f,x:mix(112,writeX(0),f),hand:[29,55],
     ...stance(ease(u/.83),stride(u),.014*Math.sin(u*Math.PI)**2,.25*Math.sin(u*Math.PI*3)*Math.sin(u*Math.PI))};
 }
 if(q<T.inspect){
   const ink=(q-T.write)/(T.inspect-T.write),trace=chalkTrace(ink),hand=trace.point;
   const high=clamp((56-hand[1])/28),strain=Math.sin((q-T.write)*1.35);
   return {phase:'writing',ink,erase:0,reach:1,lean:-.075-.045*high+.009*strain,x:writeX(ink),hand,
     ...stance(1,.14*Math.sin(q*1.8)**2,.012+.012*high,.12*strain)};
 }
 if(q<T.reflect){
   const u=(q-T.inspect)/(T.reflect-T.inspect),f=ease(u),hand=chalkTrace(1).point;
   return {phase:'inspecting',ink:1,erase:0,reach:1-f,lean:mix(-.085,0,f),x:mix(writeX(1),112,f),hand,
     ...stance(1-ease((u-.18)/.82),stride(u,.6),.014*(1-f),.12*Math.sin(u*Math.PI*3)*Math.sin(u*Math.PI))};
 }
 if(q<T.return){
   const u=(q-T.reflect)/(T.return-T.reflect),look=Math.sin(Math.PI*u)**2;
   return {phase:'reflecting',ink:1,erase:0,reach:0,lean:-.035*look,x:112,hand:[68,42],
     ...stance(.22*look,.1*Math.sin(t*1.1)**2,.006*Math.sin(t*1.35),0)};
 }
 if(q<T.erase){
   const u=(q-T.return)/(T.erase-T.return),f=ease(u);
   return {phase:'returning',ink:1,erase:0,reach:ease((u-.65)/.35),lean:-.075*f,x:mix(112,60,f),hand:[31,46],
     ...stance(ease(u/.83),stride(u),.014*f,.12*Math.sin(u*Math.PI*3)*Math.sin(u*Math.PI))};
 }
 if(q<T.settle){
   const erase=ease((q-T.erase)/(T.settle-T.erase)),sweep=Math.sin(erase*Math.PI*3),hand=[31+40*erase,46+2*sweep];
   return {phase:'erasing',ink:1,erase,reach:1,lean:-.075+.018*sweep,x:mix(60,94,erase),hand,
     ...stance(1,.15*Math.sin(erase*Math.PI*3)**2,.015+.008*sweep,.15*sweep)};
 }
 const u=(q-T.settle)/(LAB_CYCLE-T.settle),f=ease(u);
 return {phase:'returning',ink:0,erase:0,reach:1-f,lean:-.075*(1-f),x:mix(94,112,f),hand:[71,46],
   ...stance(1-ease(u/.85),stride(u,.7),.015*(1-f),.12*Math.sin(u*Math.PI*3)*Math.sin(u*Math.PI))};
}
