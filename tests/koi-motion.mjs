import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advanceFish, canSwim, createSpine, bendSpine, bendAngle, spinePoint, createFishMesh, warpFish, wrapAngle, appendWake, fishPoint, waterVelocity, WAKE_LIFETIME } from '../assets/js/koi-motion.js';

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
      return {L,x,y:cy(x)+(i%3-1)*h*.125,a:i%2?Math.PI+.12:-.1,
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
