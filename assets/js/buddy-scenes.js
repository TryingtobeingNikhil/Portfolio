import {ACTIVITIES,nextActivity,pickVisibleBuddy} from './buddy-motion.js?v=5';

const scenes=[...document.querySelectorAll('[data-buddy-scene]')];
const motion=matchMedia('(prefers-reduced-motion: reduce)');
let chosen=null, pending=0, timer=0, elapsed=0, started=0, current=null;
const states=new Map();
function suspend(){
  clearTimeout(timer);timer=0;
  if(started){elapsed+=(performance.now()-started)/1000;started=0;}
  if(chosen)states.set(chosen,{elapsed,current});
}
function advance(){
  if(!chosen || document.hidden || motion.matches)return;
  const role=chosen.dataset.buddyScene;
  if(!ACTIVITIES[role])return;
  if(started){elapsed+=(performance.now()-started)/1000;}
  if(!current || elapsed>=current.end-.025)current=nextActivity(role,elapsed,Math.random,current?.name || '');
  chosen.style.setProperty('--activity-duration', (current.end-current.start).toFixed(3)+'s');
  chosen.dataset.buddyAction=current.name;
  started=performance.now();
  timer=setTimeout(advance,Math.max(40,(current.end-elapsed)*1000));
}
function select(){
  pending=0;
  const id=pickVisibleBuddy(scenes.map((el,i)=>{
    // The pond is one whole scene. Judge it by the visible water, not just
    // the little keeper on the far bank.
    const anchor=el.dataset.buddyScene==='pond'?el.closest('.pond__print'):el;
    const r=(anchor||el).getBoundingClientRect();
    return {id:String(i),top:r.top,bottom:r.bottom,eligible:r.width>0 && r.height>0 && getComputedStyle(el).display!=='none'};
  }),innerHeight,chosen?String(scenes.indexOf(chosen)):'');
  const next=id===''?null:scenes[Number(id)];
  const changed=next!==chosen;
  if(changed || document.hidden || motion.matches){
    suspend();
    chosen=next;
    const saved=states.get(chosen);elapsed=saved?.elapsed||0;current=saved?.current||null;
  }
  for(const el of scenes){
    const selected=el===chosen;
    el.toggleAttribute('data-buddy-chosen',selected);
    el.toggleAttribute('data-buddy-playing',selected&&!motion.matches&&!document.hidden);
  }
  if(changed)document.dispatchEvent(new Event('portfolio:buddy-selection'));
  if(chosen && !motion.matches && !document.hidden && !timer)advance();
}
function queue(){if(!pending)pending=requestAnimationFrame(select);}
if(scenes.length){
  document.documentElement.setAttribute('data-buddy-coordinated','');
  addEventListener('scroll',queue,{passive:true});
  addEventListener('resize',queue,{passive:true});
  if('IntersectionObserver' in window){
    const observer=new IntersectionObserver(queue,{threshold:[0,.3,.7,1]});
    scenes.forEach(el=>observer.observe(el));
  }
  document.addEventListener('visibilitychange',select);
  motion.addEventListener('change',select);
  select();
}
