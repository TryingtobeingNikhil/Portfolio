/* A rolling stance, anticipation, a compact kickflip and a cushioned
   landing. All transforms have the shoe/deck contact as their origin. */
export const SKATE_RADIUS=5.7;
export const SKATE_CENTER=84;
export const SKATE_CYCLE=15;
export const ROAD_SPEED=56;
export const wheelAngle=(distance,origin=0,radius=SKATE_RADIUS)=>(distance-origin)/radius;
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>{t=clamp(t);return t*t*(3-2*t);};
export function rideInPlacePose(elapsed,still=false,actionClock=null){
 const t=Math.max(0,elapsed);
 if(still)return {x:SKATE_CENTER,distance:0,velocity:0,lean:0,crouch:0,phase:'parked',rise:0,boardRise:0,pitch:0,flip:0};
 const beat=2*Math.PI*t/5.6,rate=2*Math.PI/5.6;
 const distance=-(25*t+2.4*(1-Math.cos(beat))/rate),velocity=-(25+2.4*Math.sin(beat));
 const clock=actionClock??t%SKATE_CYCLE;
 let lean=-.065+.014*Math.sin(beat),crouch=.019+.008*Math.cos(beat),rise=0,boardRise=0,pitch=0,flip=0,phase='riding';
 if(clock>=9&&clock<9.75){
   const q=ease((clock-9)/.75);
   phase='preparing';lean-=.065*q;crouch+=.082*q;
 }else if(clock>=9.75&&clock<10.75){
   const q=clamp((clock-9.75)/1),arc=4*q*(1-q);
   phase='kickflip';
   // The feet lift off the deck while it rotates about its long axis.
   // The board stays underneath the rider and meets him before landing.
   rise=11.5*arc;boardRise=5.2*arc;
   flip=2*Math.PI*ease((q-.08)/.79);
   pitch=-.18*Math.sin(2*Math.PI*q)*arc;
   lean-=.065*(1-q);crouch+=.082*(1-ease(q/.25))+.036*ease((q-.78)/.22);
 }else if(clock>=10.75&&clock<11.65){
   const q=clamp((clock-10.75)/.9);
   phase='landing';lean-=.04*Math.sin(Math.PI*q);crouch+=.036*(1-q)+.085*Math.sin(Math.PI*q)*(1-q);
 }
 return {x:SKATE_CENTER,distance,velocity,lean,crouch,phase,rise,boardRise,pitch,flip};
}

// Small, irregular corrections rather than a metronomic side-to-side bob.
// Continuous harmonics give the faster ride believable effort without jitter.
function correction(t){
 return .68*Math.sin(t*2.7)+.23*Math.sin(t*4.3+.8)+.09*Math.sin(t*6.7+1.2);
}

// Articulated balance follows the weight shift. The outside arm leads
// the airborne correction; the nearer arm counterbalances it.
export function balancePose(t,pose,still=false){
 if(still)return {front:.12,back:.1};
 const sway=correction(t-.10),counter=correction(t-.23);
 const flight=pose.rise/11.5,load=Math.max(0,pose.crouch-.035)/.13;
 return {front:clamp(.38+.28*sway+.36*flight-.09*load),
         back:clamp(.40-.30*counter+.37*flight+.12*load)};
}
export function windMarks(t,pose,still=false){
 if(still)return [];
 const speed=Math.abs(pose.velocity)/25;
 return [0,.36,.71].map((offset,i)=>{
   const q=((t*(.53+speed*.15)+offset)%1+1)%1;
   return {x:pose.x+22+q*38,y:31+i*18+Math.sin(q*Math.PI)*1.8,
     length:(12+3*i)*(.7+.3*speed),alpha:Math.min(.46,Math.sin(q*Math.PI)**1.7*(.20+.04*i)*(1+pose.rise*.013))};
 });
}


// One continuous leftward pass across the actual header gap. The return
// is concealed by a gentle edge fade, never a visible teleport or reverse.
export function roadPose(elapsed,width,still=false){
 const margin=35,span=Math.max(0,width-margin*2);
 if(still||span<8)return {...rideInPlacePose(0,true),x:width/2,opacity:1};
 const duration=Math.max(4.8,span/ROAD_SPEED);
 const t=Math.max(0,elapsed),q=t%duration,progress=q/duration;
 const trickStart=duration*.5-1.2;
 const action=span>112&&q>=trickStart&&q<trickStart+2.65?9+q-trickStart:0;
 const pose=rideInPlacePose(t,false,action);
 const speed=span/duration,effort=clamp(speed/ROAD_SPEED);
 const adjust=correction(t);
 // The torso leans into the ride, occasionally overshoots, then recovers.
 // Extra knee compression comes from weight transfer, not random jitter.
 const lean=Math.max(-.28,Math.min(.12,pose.lean+effort*(-.035+.164*adjust)));
 const crouch=Math.min(.19,pose.crouch+effort*(.012+.043*adjust*adjust));
 return {...pose,lean,crouch,x:width-margin-span*progress,velocity:-span/duration,
   distance:-span*(Math.floor(t/duration)+progress),
   opacity:Math.min(ease(q/.7),ease((duration-q)/.7))};
}


// A few fleeting warm flecks escape the tyre/road contact under load.
// Birth positions are sampled from the actual moving deck; once released,
// the particles travel independently through the paper scene.
export function wheelSparks(elapsed,width,still=false){
 if(still||width<100)return [];
 const t=Math.max(0,elapsed),sparks=[],interval=.64;
 const last=Math.floor(t/interval);
 for(let i=Math.max(0,last-1);i<=last;i++){
   const birth=i*interval+.09+.07*Math.sin(i*2.17),age=t-birth;
   if(age<0||age>.36)continue;
   const p=roadPose(birth,width);
   if(p.opacity<.28||Math.abs(p.velocity)<30||p.boardRise>.5||
      !(p.lean<-.155||p.crouch>.067||p.phase==='landing'))continue;
   for(let j=0;j<3;j++){
     const life=.22+.045*j,a=age-.023*j;
     if(a<0||a>=life)continue;
     const u=a/life,vx=18+8*j,vy=19+6*(j%2);
     const x=p.x+(j===2?-14:15)+vx*a;
     const y=-.8-vy*a+49*a*a;
     sparks.push({x,y,tailX:x-vx*.07,tailY:y+(vy-98*a)*.05,
       alpha:.85*p.opacity*(1-u)**1.4});
   }
 }
 return sparks;
}
