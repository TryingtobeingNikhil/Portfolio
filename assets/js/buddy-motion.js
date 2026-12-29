/* Deliberately few activities, separated by long, quiet holds. Dedicated
   artist scenes (pond, writer and skater) own their visible-time motion. */
export const ACTIVITIES=Object.freeze({
 missing:[['rest',9,15],['puzzle',4,5.5],['think',5,8]],
});
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
export function nextActivity(scene,elapsed,random=Math.random,previous=''){
 const opts=ACTIVITIES[scene]||[['rest',8,13]];
 const candidates=opts.filter(a=>a[0]!==previous);
 const choices=candidates.length?candidates:opts;
 // An active gesture always leads back to quiet rest.
 const [name,min,max]=previous&&previous!=='rest'&&opts.length>1?opts[0]:choices[Math.min(choices.length-1,Math.floor(random()*choices.length))];
 return {name,start:elapsed,end:elapsed+min+(max-min)*random()};
}
export function pickVisibleBuddy(candidates,viewportHeight,previous=''){
 let best=null,score=-Infinity;
 for(const c of candidates){
  const h=c.bottom-c.top;
  if(h<=0||!c.eligible)continue;
  const fraction=clamp((Math.min(c.bottom,viewportHeight)-Math.max(c.top,0))/h,0,1);
  if(fraction<.28)continue;
  const distance=Math.abs((c.top+c.bottom)/2-viewportHeight/2)/Math.max(1,viewportHeight);
  const value=fraction-distance*.85+(c.id===previous ? .13 : 0);
  if(value>score){score=value;best=c;}
 }
 return best?.id||'';
}
