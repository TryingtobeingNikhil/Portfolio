// Original minimal pixel-art residents, from the portfolio's apricot shape.
// Each deliberately small raster is drawn on an integer grid; no gradients,
// outline strokes, antialiasing or proprietary character artwork.
import {deflateSync} from 'node:zlib';
import {writeFileSync} from 'node:fs';
const out=new URL('../assets/images/paper/',import.meta.url);
const C={apricot:'#d99565',lit:'#e2a678',shade:'#c1845a',ink:'#523c31',sage:'#858b73',sageDark:'#68725e',ivory:'#e7d9bd',linen:'#c9b899',tan:'#b29b70',wood:'#987d5e',denim:'#7b8790',boot:'#736a58',cover:'#9d997f'};
const crcTable=Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
function chunk(type,data){const t=Buffer.from(type),s=Buffer.concat([t,data]);let crc=0xffffffff;for(const b of s)crc=crcTable[(crc^b)&255]^(crc>>>8);const head=Buffer.alloc(4),tail=Buffer.alloc(4);head.writeUInt32BE(data.length);tail.writeUInt32BE((crc^0xffffffff)>>>0);return Buffer.concat([head,s,tail]);}
function sprite(w,h){
 const pixels=Buffer.alloc(w*h*4);
 function rect(x,y,width,height,colour){
   const rgb=Buffer.from(colour.slice(1),'hex');
   for(let j=Math.max(0,y);j<Math.min(h,y+height);j++)for(let i=Math.max(0,x);i<Math.min(w,x+width);i++){const k=(j*w+i)*4;pixels[k]=rgb[0];pixels[k+1]=rgb[1];pixels[k+2]=rgb[2];pixels[k+3]=255;}
 }
 function save(name){
   const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(w);ihdr.writeUInt32BE(h,4);ihdr[8]=8;ihdr[9]=6;
   const rows=Buffer.alloc((w*4+1)*h);for(let y=0;y<h;y++)pixels.copy(rows,y*(w*4+1)+1,y*w*4,(y+1)*w*4);
   writeFileSync(new URL(name+'.png',out),Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]));
 }
 return {rect,save};
}
function head({rect:r},y=0,face='normal',side='front'){
 // Uneven corner steps and a single upward curl identify this character.
 r(4,y+5,15,2,C.apricot);r(2,y+7,20,9,C.apricot);
 r(3,y+16,18,2,C.apricot);r(5,y+18,14,1,C.shade);
 r(17,y+2,3,5,C.apricot);r(18,y+1,2,1,C.lit);r(20,y+3,1,4,C.apricot);
 r(4,y+6,8,1,C.lit);r(3,y+7,2,1,C.lit);r(21,y+13,1,3,C.shade);
 if(side==='back')return;
 if(face==='glance'){
   r(11,y+11,1,2,C.ink);r(16,y+11,1,2,C.ink);
   r(11,y+14,1,1,'#94684b');r(12,y+15,2,1,C.ink);r(14,y+14,1,1,'#94684b');
   return;
 }
 const e=side==='left'?6:side==='right'?14:9,far=e+5;
 if(face==='sleep'){r(e-1,y+12,3,1,C.ink);r(far-1,y+12,3,1,C.ink);}
 else{r(e,y+10,1,2,C.ink);if(face==='wink')r(far-1,y+11,3,1,C.ink);else r(far,y+10,1,2,C.ink);}
 if(face==='puzzled'){r(e-1,y+8,2,1,C.ink);r(far,y+8,2,1,C.ink);r(e+2,y+14,1,1,C.ink);}
 else if(face!=='sleep'){
   // A centered four-pixel smile, softened at both corners.
   r(e+1,y+13,1,1,"#94684b");r(e+2,y+14,2,1,C.ink);r(e+4,y+13,1,1,"#94684b");
 }
}
for(const [name,face] of [['base','normal'],['wink','wink'],['glance','glance'],['sleep','sleep'],['puzzled','puzzled']]){
 const s=sprite(24,24);head(s,0,face);const r=s.rect;
 r(5,18,5,3,C.apricot);r(14,18,5,3,C.apricot);r(5,20,5,1,C.shade);r(14,20,5,1,C.shade);s.save('buddy-pixel-'+name);
}
{
 const s=sprite(24,29),r=s.rect;head(s,1,'normal','right');
 r(4,19,16,6,C.sage);r(3,20,3,5,C.sageDark);r(18,20,3,5,C.sageDark);
 r(11,19,2,5,C.sageDark);r(12,21,1,1,C.ivory);r(12,23,1,1,C.ivory);
 r(5,24,6,3,C.apricot);r(14,24,7,3,C.apricot);
 r(17,22,4,3,C.apricot);r(5,22,3,2,C.apricot);
 // Thin, deliberately imperfect reading glasses are aligned to the eyes.
 r(13,11,3,1,C.wood);r(13,13,3,1,C.wood);r(18,11,3,1,C.wood);r(18,13,3,1,C.wood);r(16,12,2,1,C.wood);
 s.save('buddy-pixel-writer');
}
{
 const s=sprite(32,18),r=s.rect;
 r(1,3,14,13,C.cover);r(17,3,14,13,C.cover);r(14,5,4,12,C.cover);
 r(2,2,12,12,C.linen);r(18,2,12,12,C.linen);
 r(3,1,10,12,C.ivory);r(19,1,10,12,C.ivory);r(13,2,2,12,C.ivory);r(17,2,2,12,C.ivory);
 r(15,4,2,11,C.tan);
 s.save('buddy-pixel-notebook');
}
{
 const s=sprite(26,28),r=s.rect;head(s,2,'normal','left');
 r(4,5,16,3,C.tan);r(7,2,11,4,C.tan);r(7,5,11,1,C.wood);r(2,7,21,2,C.tan);
 r(4,19,17,6,C.sage);r(4,19,4,5,C.linen);r(17,19,4,5,C.linen);
 r(9,21,3,2,C.tan);r(14,21,3,2,C.tan);r(4,22,4,3,C.apricot);r(18,22,3,2,C.apricot);
 r(6,25,5,3,C.boot);r(15,25,5,3,C.boot);
 s.save('buddy-pixel-fisher');
}
// Nine 26 × 28 cells, in the same order as the keeper's CSS positions.
// The right paw reaches into the pouch, then sweeps across the coat.
// The rod stays in the left paw throughout, centered on (5, 21).
{
 const sheet=sprite(26*9,28);
 //                 head   brim  paw
 const poses=[
   ['rest',         0, 0,  0, 0,  17,22],
   ['blink',        0, 0,  0, 0,  17,22],
   ['look',         0, 0,  0, 0,  17,22],
   ['lean',        -1, 1, -1, 1,  16,22],
   ['reach',        1, 0,  0, 0,  19,21],
   ['windup',       1, 1,  1, 0,  17,18],
   ['release',     -1,-1,  0, 0,   8,17],
   ['follow',      -1, 0, -1,-1,   7,19],
   ['wonder',       0,-1,  0,-1,  15,21],
 ];
 poses.forEach(([pose,dx,dy,hx,hy,px,py],cell)=>{
   const r=(x,y,w,h,c)=>sheet.rect(cell*26+x,y,w,h,c);
   const offset=(x,y,w,h,c)=>r(x+dx,y,w,h,c);
   head({rect:offset},2,'normal','left');
   // Leave the little curl exposed to the right of the crown.
   const hat=(x,y,w,h,c)=>r(x+hx,y+hy,w,h,c);
   hat(5,4,13,4,C.tan);hat(7,2,9,3,C.tan);hat(7,3,5,1,C.linen);
   offset(18,2,2,2,C.lit);offset(18,4,3,2,C.apricot);
   hat(5,6,15,1,C.wood);hat(2,7,21,2,C.tan);hat(3,7,9,1,C.linen);
   if(['blink','look','lean','wonder'].includes(pose)){
     offset(4,12,10,5,C.apricot);
     if(pose==='blink'){
       offset(5,13,3,1,C.ink);offset(10,13,3,1,C.ink);
     }else{
       offset(5,13,1,2,C.ink);offset(10,13,1,2,C.ink);
     }
     if(pose==='wonder'){
       offset(7,16,2,2,C.ink);offset(5,11,2,1,C.shade);offset(10,11,2,1,C.shade);
     }else{
       offset(7,16,2,1,C.ink);offset(6,15,1,1,'#94684b');offset(9,15,1,1,'#94684b');
     }
   }
   r(4,19,17,6,C.sage);r(4,19,4,5,C.linen);r(17,19,4,5,C.linen);
   r(9,21,3,2,C.tan);r(14,21,3,2,C.tan);
   r(6,25,5,3,C.boot);r(15,25,5,3,C.boot);
   r(3,20,4,3,C.apricot);r(3,22,4,1,C.shade);
   if(px<10){
     r(px+3,py+1,5,3,C.linen);r(px+6,py+3,4,2,C.linen);
     r(px+3,py+3,4,1,C.tan);
   }
   r(px,py,4,3,C.apricot);r(px,py+2,3,1,C.shade);
   if(pose==='windup'||pose==='release'){
     r(px,py,3,1,C.lit);r(px-1,py+1,1,2,C.shade);
   }
   if(pose==='windup')r(px+1,py-2,2,2,C.wood);
 });
 sheet.save('buddy-pixel-keeper');
}
for(const back of [false,true]){
 const s=sprite(24,29),r=s.rect;head(s,1,'normal',back?'back':'left');
 if(back){r(3,11,18,2,C.sageDark);r(3,10,3,4,C.linen);}
 else {
   r(4,9,5,1,C.sageDark);r(4,13,5,1,C.sageDark);r(4,10,1,3,C.sageDark);r(8,10,1,3,C.sageDark);
   r(10,9,5,1,C.sageDark);r(10,13,5,1,C.sageDark);r(14,10,1,3,C.sageDark);r(9,11,1,1,C.sageDark);r(15,11,6,1,C.sageDark);
 }
 r(4,19,16,6,C.ivory);r(3,20,3,5,C.linen);r(18,20,3,5,C.linen);
 r(11,19,1,6,C.linen);if(!back){r(13,21,4,2,C.sage);r(12,19,2,1,C.sageDark);}
 r(6,25,5,3,C.apricot);r(14,25,5,3,C.apricot);s.save('buddy-pixel-'+(back?'lab-back':'lab'));
}
{
 const s=sprite(28,30),r=s.rect;head(s,0,'normal','left');
 r(5,3,14,3,C.denim);r(8,1,10,2,C.denim);r(3,5,16,1,C.denim);
 r(4,18,17,7,C.sageDark);r(7,19,12,5,C.sage);r(9,19,1,3,C.linen);r(15,19,1,3,C.linen);
 // Two little outstretched sleeves, not detached overlay arms.
 r(1,19,6,3,C.sageDark);r(0,19,3,2,C.apricot);r(19,18,7,3,C.sageDark);r(25,18,2,2,C.apricot);
 r(7,25,5,3,C.ivory);r(15,25,5,3,C.ivory);r(6,27,6,2,C.linen);r(15,27,6,2,C.linen);
 s.save('buddy-pixel-skater');
}
