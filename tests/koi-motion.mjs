import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openingLane, nearFloat, advanceFish, canSwim, createSpine, bendSpine, bendAngle, spinePoint, createFishMesh, warpFish, wrapAngle, appendWake, fishPoint, waterVelocity, WAKE_LIFETIME } from '../assets/js/koi-motion.js';

test('turning mesh remains connected without holes or inverted triangles at every extreme', () => {
  const width=240, height=70;
  const source=new Uint32Array(width*height).fill(0xffcc9988);
  const mesh=createFishMesh(width,height),spine=createSpine();
  const {x,y,outWidth:ow,outHeight:oh}=mesh;
  const dest=new Uint32Array(ow*oh);
  const outside=new Uint8Array(dest.length),queue=new Uint32Array(dest.length);
  for(const turn of [-1,-.5,0,.5,1]) {
    for(let phase=0;phase<Math.PI*2;phase+=Math.PI/8) {
      bendSpine(spine,turn,phase);
      warpFish(source,dest,mesh,spine,turn,phase);
      // Connected cross-section mesh must never fold or clip its fins.
      for(let i=0;i<x.length;i++)assert.ok(x[i]>0&&x[i]<ow&&y[i]>0&&y[i]<oh);
      for(let i=0;i<30;i++) for(let j=0;j<8;j++){
        const a=i*9+j,b=a+9;
        for(const [p,q,r] of [[a,b,a+1],[b,b+1,a+1]]){
          const signed=(x[q]-x[p])*(y[r]-y[p])-(y[q]-y[p])*(x[r]-x[p]);
          assert.ok(signed<-.01,'mesh triangle folded or collapsed');
        }
      }
      // Flood-fill transparent space outside the fish. A transparent pixel
      // surrounded by paint would be a visible split in an opaque sprite.
      outside.fill(0);outside[0]=1;let read=0,write=1;queue[0]=0;
      while(read<write){
        const i=queue[read++],px=i%ow,py=(i-px)/ow;
        for(const n of [px>0?i-1:-1,px<ow-1?i+1:-1,py>0?i-ow:-1,py<oh-1?i+ow:-1]){
          if(n>=0&&!outside[n]&&!dest[n]){outside[n]=1;queue[write++]=n;}
        }
      }
      assert.ok(dest.every((pixel,i)=>pixel||outside[i]),'crack inside continuous painted surface');
      assert.ok(bendAngle(0,turn,phase)===0);
      assert.ok(dest.some(pixel=>pixel===source[0]));
    }
  }
});

test('the tail curves, spine maintains length, and the pectoral fins flex separately',()=>{
  const mesh=createFishMesh(240,70),spine=createSpine(),source=new Uint32Array(240*70).fill(0xffabcdef);
  const buffer=new Uint32Array(mesh.outWidth*mesh.outHeight);
  bendSpine(spine,1,0);
  warpFish(source,buffer,mesh,spine,1,0);
  const tail=spinePoint(spine,1),head=spinePoint(spine,0);
  assert.ok(Math.abs(tail.y-head.y)>.15,'body should visibly bend');
  assert.ok(Math.abs(tail.angle)>.5);
  let arcLength=0;
  for(let i=1;i<spine.x.length;i++)arcLength+=Math.hypot(spine.x[i]-spine.x[i-1],spine.y[i]-spine.y[i-1]);
  assert.ok(Math.abs(arcLength-1)<1e-8);
  const fin=7*9,center=fin+4;
  const fin1=Math.hypot(mesh.x[fin]-mesh.x[center],mesh.y[fin]-mesh.y[center]);
  bendSpine(spine,1,Math.PI);
  warpFish(source,buffer,mesh,spine,1,Math.PI);
  const fin2=Math.hypot(mesh.x[fin]-mesh.x[center],mesh.y[fin]-mesh.y[center]);
  assert.ok(Math.abs(fin2-fin1)>2,'fin should fan relative to the trunk');
});

test('several minutes of swimming and feeding at phone and desktop sizes maintain smooth bounded turns', () => {
  for(const [w,h] of [[280,230],[350,230],[610,230],[920,340]]) {
    const cy=x=>h*.51+Math.sin(x/w*Math.PI*2+.6)*h*.045;
    const hw=x=>h*(.3+Math.sin(x/w*Math.PI*2)*.025);
    const count=w<420?3:w<650?4:5;
    const fish=Array.from({length:count},(_,i)=>{
      const L=Math.min(h*(.245+i*.011),w*.20),x=w*(.16+.68*(i+.5)/count);
      const spine=createSpine();bendSpine(spine,0,i*1.5);
      return {L,x,y:cy(x)+openingLane(i)*h,a:i%2?Math.PI+.12:-.1,
        speed:L*.34,cruise:.33+i*.014,phase:i*1.5,angular:0,turn:0,gulp:0,id:i,spine,wake:[]};
    });
    let food=[],eaten=0;
    const travel=fish.map(()=>0);
    for(let frame=0;frame<60*180;frame++){
      if(frame%1200===0)food=Array.from({length:6},(_,i)=>({x:w*(.35+.15*Math.sin(frame+i)),y:cy(w*.5)+(i%2)*8,eaten:false}));
      for(const k of fish){
        const x=k.x,y=k.y,a=k.a;
        const meal=advanceFish(k,1/60,{w,h,cy,hw},fish,food,{on:false},frame/60);
        if(meal)eaten++;
        travel[k.id]+=Math.hypot(k.x-x,k.y-y);
        assert.ok(Number.isFinite(k.x)&&Number.isFinite(k.y));
        assert.ok(k.x>0&&k.x<w&&k.y>0&&k.y<h);
        assert.ok(Math.abs(wrapAngle(k.a-a))<.03,'heading changed too abruptly');
        assert.ok(Math.abs(k.turn)<=1.000001);
        assert.ok(k.speed>10);
        assert.ok(Number.isFinite(k.vx)&&Number.isFinite(k.vy));
        assert.ok(Math.abs(k.trailingTurn)<=1.000001);
        appendWake(k,1/60,{w,h},frame/60);
        assert.ok(k.wake.length<=32&&k.wake.every(p=>p.age<=WAKE_LIFETIME));
        if(k.wake.at(-1).age===0){
          const tail=fishPoint(k,.76);
          assert.ok(Math.hypot(k.wake.at(-1).x-tail.x,k.wake.at(-1).y-tail.y)<k.L*.22,'wake should trail caudal base');
          assert.equal(k.wake.at(-1).x,k.wakeAnchor.x);
        }
      }
    }
    assert.ok(eaten>=30,'fish should reach food, not spin in place');
    assert.ok(travel.every(distance=>distance>w),'every koi should keep travelling');
  }
});

test('visible motion has no expiry, with offscreen and accessible motion preferences respected', () => {
  const active={built:true,visible:true,hidden:false,reduced:false};
  assert.equal(canSwim(active),true);
  assert.equal(canSwim({...active,elapsed:120000}),true);
  assert.equal(canSwim({...active,visible:false}),false);
  assert.equal(canSwim({...active,hidden:true}),false);
  assert.equal(canSwim({...active,reduced:true}),false);
  assert.equal(canSwim({...active,built:false}),false);
});

test('delayed tail bend remains a connected mesh during reversals and strong strokes',()=>{
  const mesh=createFishMesh(240,70),spine=createSpine();
  const src=new Uint32Array(240*70).fill(0xffdedede);
  const dst=new Uint32Array(mesh.outWidth*mesh.outHeight);
  for(const turn of [-1,0,1])for(const lag of [-1,0,1])for(let phase=0;phase<Math.PI*2;phase+=Math.PI/4){
    bendSpine(spine,turn,phase,lag,1.12);
    warpFish(src,dst,mesh,spine,turn,phase);
    const {x,y}=mesh;
    for(let i=0;i<x.length;i++)assert.ok(x[i]>0&&x[i]<mesh.outWidth&&y[i]>0&&y[i]<mesh.outHeight);
    for(let i=0;i<30;i++)for(let j=0;j<8;j++){
      const a=i*9+j,b=a+9;
      for(const [p,q,r] of [[a,b,a+1],[b,b+1,a+1]])
        assert.ok((x[q]-x[p])*(y[r]-y[p])-(y[q]-y[p])*(x[r]-x[p])<-.01);
    }
  }
});

test('released wake marks are carried by water instead of staying attached to the fish',()=>{
  const bounds={w:610,h:230},spine=createSpine();
  bendSpine(spine,0,0);
  const k={L:55,x:180,y:120,a:0,phase:0,speed:20,spine,wake:[]};
  appendWake(k,1/60,bounds,0);
  const wave=k.wake[0],x=wave.x,y=wave.y,dt=.1;
  const flow=waterVelocity(x,y,bounds,dt);
  k.x+=20; // the fish has moved away, but its previous displacement persists
  appendWake(k,dt,bounds,dt);
  assert.ok(Math.abs(wave.x-x-flow.x*dt)<1e-8);
  assert.ok(Math.abs(wave.y-y-flow.y*dt)<1e-8);
  assert.ok(wave.age>0);
  for(let i=0;i<100;i++)appendWake(k,.04,bounds,.14+i*.04);
  assert.ok(!k.wake.includes(wave));
});

test('the keeper notices a passing koi by its moving mouth, with room for it to turn', () => {
  const fish = { x: 150, y: 50, a: 0, L: 50, spine: createSpine() };
  bendSpine(fish.spine, 0, 0);
  const float = fishPoint(fish, .025);
  assert.equal(nearFloat(fish, float, false), true);
  fish.x += 50;
  assert.equal(nearFloat(fish, float, false), false);
  assert.equal(nearFloat(fish, float, true), true);
  fish.x += 15;
  assert.equal(nearFloat(fish, float, true), false);
});

test('the throw releases on the open paw and holds the gaze beyond impact', async () => {
  const { tossPose, TOSS_WINDUP, TOSS_FLIGHT } = await import('../assets/js/living-motion.js');
  const impact = TOSS_WINDUP + TOSS_FLIGHT;
  assert.deepEqual([-.01, 0, .16, TOSS_WINDUP-.01, TOSS_WINDUP, TOSS_WINDUP+.2,
    impact+.24, impact+.45, impact+.7].map(tossPose),
    ['rest','look','reach','windup','release','follow','lean','look','rest']);
});

test('visible-time toss schedules generate bounded arcs and varied landing types', async () => {
  const {scheduleToss,tossPosition,TOSS_WINDUP,TOSS_FLIGHT}=await import('../assets/js/living-motion.js');
  const from={x:280,y:25},to={x:170,y:120};
  assert.equal(scheduleToss(0,()=>.2).kind,'food');
  assert.equal(scheduleToss(0,()=>.99).kind,'pebble');
  for (const roll of [0, .13, .5, .99]) {
    const first = scheduleToss(0, () => roll, true);
    const next = scheduleToss(first.start, () => roll);
    assert.ok(first.start >= 3 && first.start <= 5);
    assert.ok(next.start - first.start >= 9 && next.start - first.start <= 16);
  }
  assert.ok(TOSS_WINDUP + TOSS_FLIGHT < 1.1);
  assert.deepEqual(tossPosition(TOSS_WINDUP,from,to,36),{...from,progress:0});
  const mid=tossPosition(TOSS_WINDUP+TOSS_FLIGHT*.5,from,to,36);
  assert.ok(Math.abs(mid.x-225)<1e-8);
  assert.ok(mid.y<from.y+(to.y-from.y)/2);
  const end=tossPosition(TOSS_WINDUP+TOSS_FLIGHT+.001,from,to,36);
  assert.deepEqual(end,{...to,progress:1});
});

test('local time produces subtle dawn/day/dusk/night states, moving moon, and nonperiodic meteor schedules', async () => {
  const {skyState,scheduleMeteor}=await import('../assets/js/living-motion.js');
  assert.equal(skyState(6.5).phase,'dawn');
  assert.equal(skyState(12).phase,'day');
  assert.equal(skyState(18).phase,'dusk');
  assert.equal(skyState(23).phase,'night');
  assert.ok(skyState(12).stars<.1);
  assert.ok(skyState(23).moon.alpha>.7);
  assert.ok(skyState(12).sun.alpha>.7);
  assert.equal(skyState(23).sun.alpha,0);
  assert.ok(skyState(9).sun.x<skyState(15).sun.x);
  assert.notEqual(skyState(23,0).moon.x,skyState(23,20).moon.x);
  for(let h=0;h<24;h+=.1){
    const {moon,daylight,warmth}=skyState(h);
    assert.ok(daylight>=0&&daylight<=1&&warmth>=0&&warmth<=1);
    assert.ok(moon.x>=.3&&moon.x<=.7&&moon.y>=.1&&moon.y<=.31);
  }
  assert.notEqual(scheduleMeteor(0,()=>.1).start,scheduleMeteor(0,()=>.9).start);
});

// The pencil is attached to the graphite line: no ink appears while lifted.
test('writing strokes follow the pencil tip, pause and reset smoothly', async () => {
  const { writerPose,strokePoint,WRITING_STROKES }=await import('../assets/js/writer-motion.js');
  let before=writerPose(0);
  for(let i=1;i<1900;i++){
    const now=writerPose(i/100);
    assert.ok(now.tip.every(Number.isFinite));
    if(now.writing){
      const index=now.progress.findIndex(p=>p>0&&p<1);
      if(index>=0)assert.deepEqual(now.tip,strokePoint(WRITING_STROKES[index],now.progress[index]));
    }else assert.ok(now.progress.every((p,j)=>p===before.progress[j]||p===0||p===1));
    before=now;
  }
  assert.ok(writerPose(13).progress.every(p=>p===1));
  assert.deepEqual(writerPose(0,true).progress,[1,1,1]);
  assert.equal(writerPose(18.99).opacity<.01,true);
});

test('celestial banner remains starry at every hour, with safe moving moon and occasional aurora', async () => {
  const {celestialState,moonPlacement,scheduleAurora,auroraAmount}=await import('../assets/js/celestial-motion.js');
  for(const hour of [0,6,12,18,23.9]){
    for(const t of [0,10,20,100,600]){
      const state=celestialState(hour,t);
      assert.ok(state.stars>.45 && state.stars<=1);
      assert.ok(state.moon.alpha>=.46 && state.moon.alpha<=1);
      for(const [w,h] of [[280,280/3],[514,514/3],[920,920/3]]){
        const {x,y,radius}=moonPlacement(state,w,h);
        assert.ok(x-radius>0&&x+radius<w&&y-radius>0&&y+radius<h);
      }
    }
  }
  assert.notEqual(celestialState(23,0).moon.x,celestialState(23,30).moon.x);
  const a=scheduleAurora(0,()=>.5,true);
  assert.ok(a.start>=2&&a.start<=5);
  assert.equal(auroraAmount(a.start-1,a),0);
  assert.equal(auroraAmount(a.start+a.duration/2,a),1);
  assert.ok(auroraAmount(a.start+a.duration/2,a,1)<1);
  assert.equal(auroraAmount(a.start+a.duration,a),0);
  assert.ok(scheduleAurora(a.start+a.duration,()=>.5).start>a.start+a.duration+20);
});

test('aurora glow field has continuous neighbouring samples, a soft boundary and drifting curves', async () => {
  const {auroraRibbon,auroraDensity}=await import('../assets/js/celestial-motion.js');
  for(let t=0;t<90;t+=10){
    for(const ribbon of [0,1]){
      for(let i=1;i<240;i++){
        const a=auroraRibbon((i-1)/240,t,.73,ribbon),b=auroraRibbon(i/240,t,.73,ribbon);
        for(let j=0;j<80;j++){
          const y=j/80;
          const d1=auroraDensity(y,a),d2=auroraDensity(y,b);
          assert.ok(d1>=0&&d1<=1);
          assert.ok(Math.abs(d1-d2)<.18,'aurora changes gradually between columns');
        }
      }
      assert.equal(auroraDensity(.5,auroraRibbon(0,t,.73,ribbon)),0);
      const r=auroraRibbon(.5,t,.73,ribbon);
      assert.equal(auroraDensity(r.center+r.lower+.01,r),0);
      assert.equal(auroraDensity(r.center-r.upper-.01,r),0);
    }
  }
  assert.notEqual(auroraRibbon(.5,0,.73).center,auroraRibbon(.5,20,.73).center);
});

test('apparent earth rotation shares a gradual bounded transform across the entire star field', async()=>{
  const {siderealDrift,siderealPoint,starShimmer}=await import('../assets/js/celestial-motion.js');
  assert.equal(siderealDrift(0).scale,1);
  const a=siderealPoint(.5,.5,920,920/3,siderealDrift(0));
  const b=siderealPoint(.5,.5,920,920/3,siderealDrift(30));
  assert.ok(Math.abs(b.x-a.x)>10,'the apparent rotation is visible but gentle');
  for(let t=0;t<600;t+=3){
    const d=siderealDrift(t);
    assert.ok(Math.abs(d.x)<=.037&&Math.abs(d.y)<=.008&&Math.abs(d.angle)<=.024&&d.scale>=1&&d.scale<=1.11);
    const p=siderealPoint(.3,.4,920,920/3,d),q=siderealPoint(.7,.6,920,920/3,d);
    assert.ok(Math.abs(Math.hypot(q.x-p.x,q.y-p.y)-d.scale*Math.hypot(.4*920,.2*920/3))<1e-6);
    assert.ok(starShimmer(t,.9,1.25)>=.31&&starShimmer(t,.9,1.25)<=1);
  }
});

test('resident gestures alternate with lengthy rest rather than endless cartoon loops',async()=>{
 const {ACTIVITIES,nextActivity}=await import('../assets/js/buddy-motion.js');
 for(const role of Object.keys(ACTIVITIES)){
   let previous='',time=0;
   for(let i=0;i<500;i++){
     const action=nextActivity(role,time,()=>.67,previous);
     assert.notEqual(action.name,previous);
     if(previous&&previous!=='rest')assert.equal(action.name,'rest');
     const [name,min,max]=ACTIVITIES[role].find(([n])=>n===action.name);
     assert.ok(action.end-action.start>=min-1e-8&&action.end-action.start<=max+1e-8,name);
     previous=action.name;time=action.end;
   }
 }
});
test('skater rides, loads his weight, flips the deck and reconnects on landing',async()=>{
 const {rideInPlacePose,wheelAngle,SKATE_CENTER,SKATE_RADIUS,SKATE_CYCLE}=await import('../assets/js/skate-motion.js');
 let last=rideInPlacePose(0);
 const phases=new Set();
 for(let i=1;i<=3000;i++){
   const p=rideInPlacePose(i/100);phases.add(p.phase);
   assert.equal(p.x,SKATE_CENTER);
   assert.ok(p.distance<last.distance);
   assert.ok(p.lean<0&&p.lean>-.24);
   assert.ok(p.crouch>=0&&p.crouch<.16);
   assert.ok(Math.abs(p.velocity-last.velocity)<.15);
   assert.ok(Math.abs((p.distance-last.distance)/.01-p.velocity)<.07);
   assert.ok(Math.abs(wheelAngle(p.distance)-wheelAngle(last.distance)-(p.distance-last.distance)/SKATE_RADIUS)<1e-8);
   assert.ok(p.rise>=p.boardRise&&p.rise<=11.5+1e-8);
   if(p.phase!=='kickflip')assert.equal(p.rise,0);
   last=p;
 }
 assert.deepEqual([...phases],['riding','preparing','kickflip','landing']);
 const mid=rideInPlacePose(9.75+.5);
 assert.ok(mid.rise>mid.boardRise&&mid.rise>10);
 assert.ok(mid.flip>Math.PI*.8&&mid.flip<Math.PI*1.2);
 assert.equal(rideInPlacePose(10.75).rise,0);
 assert.equal(rideInPlacePose(SKATE_CYCLE).phase,'riding');
});

test('skater balances with connected hands and quiet wind marks',async()=>{
 const {rideInPlacePose,balancePose,windMarks}=await import('../assets/js/skate-motion.js');
 const flying=rideInPlacePose(10.25),rest=rideInPlacePose(0);
 assert.ok(balancePose(10.25,flying).front>balancePose(0,rest).front);
 assert.ok(balancePose(10.25,flying).back>balancePose(0,rest).back);
 for(let i=0;i<3000;i++){
   const t=i/100,p=rideInPlacePose(t),arms=balancePose(t,p);
   assert.ok(arms.front>=0&&arms.front<=1&&arms.back>=0&&arms.back<=1);
   assert.equal(windMarks(t,p).length,3);
   for(const m of windMarks(t,p))assert.ok(m.x>p.x&&m.alpha>=0&&m.alpha<.5&&m.length>0);
 }
 assert.deepEqual(windMarks(9,rest,true),[]);
 assert.deepEqual(balancePose(3,rest,true),balancePose(50,rest,true));
});
test('fishing rod flex and floating bobber are bounded and reduced-motion safe',async()=>{
 const {fishingPose}=await import('../assets/js/living-motion.js');
 const grip={x:455,y:43},span=35,surface=101;
 for(let i=0;i<3000;i++){
   const p=fishingPose(i/100,grip,span,surface);
   assert.ok(p.tip.x<grip.x&&p.tip.y<grip.y&&p.float.y>p.tip.y);
   assert.ok(Math.abs(p.float.y-surface)<=span*.022);
   assert.ok(p.flex>=0&&p.flex<span*.12&&p.ripple>=0&&p.ripple<1);
 }
 assert.deepEqual(fishingPose(3,grip,span,surface,true),fishingPose(100,grip,span,surface,true));
});
test('scientist traces real chalk paths and erases them before another attempt',async()=>{
 const {scientistPose,chalkTrace,CHALK_PATHS,LAB_CYCLE,LAB_TIMES}=await import('../assets/js/buddy-activity-motion.js');
 assert.equal(chalkTrace(0).lines.length,0);
 assert.equal(chalkTrace(1).lines.length,CHALK_PATHS.length);
 let last=0,previous=scientistPose(LAB_TIMES.write);
 for(let i=250;i<2250;i++){
   const p=scientistPose(i/100),trace=chalkTrace(p.ink);
   assert.equal(p.phase,'writing');
   assert.ok(p.ink>=last);
   assert.deepEqual(p.hand,trace.point);
   assert.ok(Math.abs(p.x-previous.x)<.2);
   assert.ok(Math.abs(p.x-p.hand[0])<37);
   assert.ok(Math.hypot(p.hand[0]-previous.hand[0],p.hand[1]-previous.hand[1])<.22);
   previous=p;
   assert.ok(p.turn>=.9&&p.turn<=1&&p.lean<-.04);
   last=p.ink;
 }
 assert.equal(scientistPose(26).phase,'reflecting');
 assert.ok(scientistPose(0).turn<.1&&scientistPose(2.2).turn>.9&&scientistPose(24.6).turn<.1);
 assert.ok(scientistPose(.13).bounce>0);
 assert.notEqual(scientistPose(5).lean,scientistPose(9).lean);
 const wiping=scientistPose(34);
 assert.equal(wiping.phase,'erasing');assert.ok(wiping.erase>0&&wiping.erase<1);
 assert.equal(scientistPose(37).ink,0);
 assert.equal(scientistPose(LAB_CYCLE).ink,0);
 assert.deepEqual(scientistPose(3,true),scientistPose(100,true));
});
test('only one resident is selected, with clipped or hidden scenes rejected',async()=>{
  const {pickVisibleBuddy}=await import('../assets/js/buddy-motion.js');
  const scene=(id,top,bottom,eligible=true)=>({id,top,bottom,eligible});
  assert.equal(pickVisibleBuddy([scene('sky',50,105),scene('skate',420,490),scene('pond',820,865)],900),'skate');
  assert.equal(pickVisibleBuddy([scene('pond',420,460,false),scene('sky',-80,-20),scene('listen',899,960)],900),'');
  assert.equal(pickVisibleBuddy([scene('sky',20,90),scene('skate',910,985)],900),'sky');
  assert.equal(pickVisibleBuddy([scene('a',200,260),scene('b',240,300)],500,'b'),'b');
});

test('the writer can briefly doze without adding ink',async()=>{
  const {writerPose}=await import('../assets/js/writer-motion.js');
  assert.equal(writerPose(71.5).dozing,true);
  assert.equal(writerPose(71.5).writing,false);
  assert.equal(writerPose(13).thinking,true);
  assert.equal(writerPose(71.5,true).dozing,false);
});

test('a reduced-motion skater rests at the same deck location, with no rolling or body movement',async()=>{
 const {rideInPlacePose,SKATE_CENTER}=await import('../assets/js/skate-motion.js');
 for(const t of [0,4,60,600]){
   assert.deepEqual(rideInPlacePose(t,true),{x:SKATE_CENTER,distance:0,velocity:0,lean:0,crouch:0,phase:'parked',rise:0,boardRise:0,pitch:0,flip:0});
 }
});


test('skater traverses a measured road right to left without visible resets',async()=>{
 const {roadPose}=await import('../assets/js/skate-motion.js');
 for(const width of [100,185,300,690]){
   let prev=roadPose(0,width),flip=false;
   for(let i=1;i<8000;i++){
     const t=i/100,p=roadPose(t,width);
     assert.ok(p.x>=35-1e-6&&p.x<=width-35+1e-6);
     assert.ok(p.opacity>=0&&p.opacity<=1);
     if(p.x>prev.x)assert.ok(p.opacity<.01&&prev.opacity<.01);
     else{
       assert.ok(p.distance<=prev.distance+1e-7);
       assert.ok(Math.abs((p.x-prev.x)/.01-p.velocity)<1e-6);
     }
     if(p.phase==='kickflip')flip=true;
     prev=p;
   }
   if(width>182)assert.ok(flip);
   assert.equal(roadPose(112,width,true).x,width/2);
   assert.equal(roadPose(112,width,true).phase,'parked');
 }
});

test('fast skater leans and counterbalances smoothly at the new road speed',async()=>{
 const {roadPose,balancePose,ROAD_SPEED}=await import('../assets/js/skate-motion.js');
 const width=800;
 let previous=roadPose(0,width),forward=0,backward=0,frontArm=0,backArm=0;
 for(let i=1;i<1500;i++){
   const t=i/100,p=roadPose(t,width),arms=balancePose(t,p);
   assert.equal(p.velocity,-ROAD_SPEED);
   assert.ok(Math.abs(p.lean-previous.lean)<.012);
   assert.ok(Math.abs(p.crouch-previous.crouch)<.012);
   if(p.phase==='riding'){
     forward=Math.min(forward,p.lean);backward=Math.max(backward,p.lean);
     frontArm=Math.max(frontArm,arms.front-arms.back);
     backArm=Math.max(backArm,arms.back-arms.front);
   }
   previous=p;
 }
 assert.ok(forward<-.20&&backward>.035);
 assert.ok(frontArm>.35&&backArm>.35);
});

test('tyre sparks are small, intermittent, independent and disabled for reduced motion',async()=>{
 const {wheelSparks,roadPose}=await import('../assets/js/skate-motion.js');
 let active=0,quiet=0;
 for(let i=0;i<2400;i++){
   const t=i/100,sparks=wheelSparks(t,800);
   assert.ok(sparks.length<=3);
   if(sparks.length)active++;else quiet++;
   for(const s of sparks){
     assert.ok(s.alpha>0&&s.alpha<=.85);
     assert.ok(s.y<=0&&s.y>=-6);
     assert.ok(s.x>s.tailX&&s.x-s.tailX<3);
     assert.ok(s.x>=0&&s.x<=800);
   }
   assert.deepEqual(wheelSparks(t,800,true),[]);
 }
 assert.ok(active>100&&quiet>active);
 const emit=Array.from({length:1000},(_,i)=>i/100).find(t=>wheelSparks(t,800).length);
 const a=wheelSparks(emit,800)[0],b=wheelSparks(emit+.03,800)[0];
 assert.ok(b.x>a.x&&roadPose(emit+.03,800).x<roadPose(emit,800).x);
});

test('the crescent crosses dusk and midnight without jumping across the paper', async () => {
  const { celestialState } = await import('../assets/js/celestial-motion.js');
  for (let second = 0; second <= 86400; second += 20) {
    const a = celestialState(second/3600).moon;
    const b = celestialState((second+20)/3600).moon;
    assert.ok(Math.hypot(a.x-b.x, a.y-b.y) < .001, 'moon jumped near hour ' + second/3600);
  }
});
