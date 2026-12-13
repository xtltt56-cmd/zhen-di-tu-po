// Shared finish for the outpost, lift and B1. One set of maps per renderer.
// Never modify a source material or the original character and cloth maps.
(function(global){
 'use strict';
 const palette={steel:0x546563,paint:0x31635b,edge:0x96a396,graphite:0x263235,
   concrete:0x968e7b,brass:0xe2a342,light:0xffde98};
 function canvas(w,h=w){
   const node=document.createElement('canvas');node.width=w;node.height=h;
   return node.getContext('2d');
 }
 function weather(){
   const c=canvas(512);
   let seed=711;
   const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
   c.fillStyle='#f6f4ec';c.fillRect(0,0,512,512);
   // Tile the stains across edges, then add directional runoff and scratches.
   for(let i=0;i<58;i++){
     const x=random()*512,y=random()*512,r=9+random()*65;
     for(const dx of [-512,0,512])for(const dy of [-512,0,512]){
       const a=x+dx,b=y+dy;
       if(a+r<0||b+r<0||a-r>512||b-r>512)continue;
       const g=c.createRadialGradient(a,b,0,a,b,r);
       g.addColorStop(0,i%3?'#62534823':'#684b351b');g.addColorStop(1,'#735d4200');
       c.fillStyle=g;c.fillRect(a-r,b-r,r*2,r*2);
     }
   }
   for(let i=0;i<850;i++){
     const x=random()*512,y=random()*512;
     c.fillStyle=i%3?'#493c3116':'#fff9ed66';
     c.fillRect(x,y,random()*1.8,random()**4*58);
   }
   for(let i=0;i<170;i++){
     c.beginPath();const x=random()*512,y=random()*512;
     c.moveTo(x,y);c.lineTo(x+random()*16,y+random()*6-3);
     c.strokeStyle=i%2?'#ffffff88':'#3b302c47';c.stroke();
   }
   const pixels=c.getImageData(0,0,512,512);
   for(let i=0;i<pixels.data.length;i+=4){
     const v=(random()-.52)*44-(random()>.984?85:0);
     for(let k=0;k<3;k++)pixels.data[i+k]+=v;
   }
   c.putImageData(pixels,0,0);return c.canvas;
 }
 function create(T,own){
   const patina=weather(),labels=new Map(),maps=new Map();
   function texture(bitmap){
     const t=own(new T.CanvasTexture(bitmap));t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;
     return t;
   }
   function map(kind){
     if(!maps.has(kind)){
       let bitmap=patina;
       if(kind==='steel'){
         // Narrow metal profiles have normalized UVs. Avoid stretched concrete patches.
         const c=canvas(256);c.fillStyle='#ecece6';c.fillRect(0,0,256,256);
         c.globalAlpha=.28;c.drawImage(patina,0,0,256,256);
         for(let i=0;i<256;i++){
           c.fillStyle=i%3?'#fff':'#756755';c.globalAlpha=.05+.07*(.5+.5*Math.cos(i*91));
           c.fillRect(0,i,256,1);
         }
         bitmap=c.canvas;
       }
       const t=texture(bitmap);
       t.wrapS=t.wrapT=T.RepeatWrapping;
       if(kind==='kit')t.repeat.set(.82,.82);
       maps.set(kind,t);
     }
     return maps.get(kind);
   }
   function coat(mat,kind='kit'){
     if(mat.map||!mat.isMeshStandardMaterial)return mat;
     mat.map=map(kind);
     mat.color.multiplyScalar(1.18);
     mat.roughness=kind==='concrete'?.94:.76;
     mat.metalness=kind==='concrete'?.01:.12;
     mat.name='Shelter / '+kind;
     return mat;
   }
   function panel(word){
     if(labels.has(word))return labels.get(word);
     const c=canvas(512,192);
     c.fillStyle='#173534';c.fillRect(0,0,512,192);
     c.lineWidth=6;c.strokeStyle='#bcb69b';c.strokeRect(5,5,502,182);
     c.fillStyle='#f0b454';c.fillRect(20,18,15,156);
     c.font='900 115px Arial';c.textBaseline='middle';c.textAlign='center';
     c.fillStyle='#f5e6bf';c.fillText(word,264,104,415);
     c.globalCompositeOperation='multiply';c.drawImage(patina,0,0,512,192);
     const m=own(new T.MeshBasicMaterial({map:texture(c.canvas)}));
     m.name='Wayfinding / '+word;labels.set(word,m);return m;
   }
   function stripe(){
     if(labels.has('chevron'))return labels.get('chevron');
     const c=canvas(1024,80);
     c.fillStyle='#303c39';c.fillRect(0,0,1024,80);c.fillStyle='#fac457';
     for(let i=-1;i<=16;i++){
       const x=i*64;c.beginPath();c.moveTo(x,0);c.lineTo(x+32,0);c.lineTo(x+68,80);c.lineTo(x+36,80);c.fill();
     }
     c.globalCompositeOperation='multiply';c.drawImage(patina,0,0,1024,80);
     const m=own(new T.MeshBasicMaterial({map:texture(c.canvas)}));
     m.name='Wayfinding / sill';labels.set('chevron',m);return m;
   }
   return {coat,panel,stripe,patina};
 }
 // Add matching recessed signs and threshold markings to the existing portal.
 function portal(T,root,finish,own,fade,m){
   const utility={Hall:'AIR 01',Intake:'AIR 02',Pump:'WATER'};
   if(m.key!=='Lift'&&!utility[m.key])return;
   const plane=own(new T.PlaneGeometry(1,1));
   function add(mat,x,y,z,w,h,pitch=0){
     const mesh=new T.Mesh(plane,mat);mesh.position.set(x,y,z);mesh.scale.set(w,h,1);mesh.rotation.x=pitch;
     mesh.name=mat.name;root.add(mesh);fade.push(mat);
   }
   if(utility[m.key]){
     const z=m.h/30,h=m.height-1.55;
     add(finish.panel(utility[m.key]),0,h*.91,z+.21,2.16,.61);
     add(finish.stripe(),0,.034,z+.38,2.35,.25,-Math.PI/2);
     const rail=own(new T.BoxGeometry()),skin=own(finish.coat(new T.MeshStandardMaterial({color:palette.paint}),'steel'));
     fade.push(skin);
     for(const side of [-1,1]){
       const beam=new T.Mesh(rail,skin);
       beam.position.set(side*m.w/15*.29,h*.205,z-.02);
       beam.scale.set(m.w/15*.35,.17,.21);root.add(beam);
     }
     return;
   }
   add(finish.panel('LIFT 01'),0,2.56,1.36,1.49,.47);
   add(finish.stripe(),0,.035,1.62,2.62,.31,-Math.PI/2);
   const geo=own(new T.BoxGeometry());
   const frame=own(finish.coat(new T.MeshStandardMaterial({color:palette.steel}),'steel'));
   const lamp=own(new T.MeshBasicMaterial({color:palette.light}));
   fade.push(frame,lamp);
   for(const side of [-1,1]){
     const rail=new T.Mesh(geo,frame);rail.position.set(side*1.23,1.29,1.25);rail.scale.set(.18,2.58,.21);root.add(rail);
     const light=new T.Mesh(geo,lamp);light.position.set(side*1.23,1.8,1.37);light.scale.set(.072,.67,.045);root.add(light);
   }
 }
 global.ShelterFinish=Object.freeze({create,portal,palette});
})(globalThis);
