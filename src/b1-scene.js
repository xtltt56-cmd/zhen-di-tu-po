// One offline GLB per room. The shaft and actors belong to the parent renderer.
(function(global){
 'use strict';
 const ids=['lift','command','server','archive','workshop','utility'];
 function read(id){
   if(!ids.includes(id))throw Error('未知地图');
   return new Promise((resolve,reject)=>{
     const name='B1_'+id,script=document.createElement('script');
     const finish=()=>{
       clearTimeout(timer);script.remove();script.onload=script.onerror=null;
       const entry=global[name];delete global[name];
       if(entry?.layout?.id!==id||!entry.gzip){reject(Error('区域资源不可用'));return}
       resolve(entry);
     };
     const timer=setTimeout(finish,15000);
     script.onload=script.onerror=finish;
     script.src=new URL('src/vendor/b1-'+id+'.js',document.baseURI).href;
     document.head.append(script);
   });
 }
 function display(T,label,level){
   const c=document.createElement('canvas');c.width=768;c.height=300;
   const ctx=c.getContext('2d');
   ctx.fillStyle='#091820';ctx.fillRect(0,0,768,300);
   ctx.fillStyle='#77c6d7';
   for(let i=0;i<768;i+=32)ctx.fillRect(i,0,1,300);
   ctx.globalAlpha=.4;
   for(let i=0;i<300;i+=25)ctx.fillRect(0,i,768,1);
   ctx.globalAlpha=1;
   if(label==='MAP'){
     // Relief contours of the surrounding hills on a survey grid.
     for(let x=0;x<768;x+=2)for(let y=0;y<300;y+=2){
       const r=Math.sin(.019*x+.5*Math.sin(y*.047))+Math.sin(.033*y-.013*x)+.43*Math.cos(x*.064+y*.034)+.2*Math.sin(y*.193+x*.08)+.11*Math.sin(x*23+y*97);
       ctx.fillStyle=r<-.8?'#0a283b':r<-.5?'#195166':r<-.35?'#5ba1a3':r<.8?'#396471':r<1.25?'#6c9496':'#b0c5b7';
       if(Math.abs(r*5-Math.round(r*5))<.055)ctx.fillStyle='#b8d3cc';
       ctx.fillRect(x,y,2,2);
     }
     ctx.lineWidth=3;ctx.strokeStyle='#ffcd70';ctx.beginPath();
     for(const [x,y] of [[42,173],[183,129],[347,168],[523,79],[676,163]]){
       ctx.lineTo(x,y);ctx.strokeRect(x-7,y-7,14,14);
     }ctx.stroke();
     ctx.fillStyle='#0a171ee6';ctx.fillRect(0,0,768,38);
     ctx.fillStyle='#bce5ef';ctx.font='bold 22px monospace';ctx.fillText('B1   /   TERRAIN SURVEY      +     GRID  04',17,27);
   }else if(label==='DATA'||label==='POWER'){
     ctx.fillStyle='#0c2735';ctx.fillRect(0,0,768,300);
     ctx.fillStyle='#b7f8ff';ctx.font='bold 35px monospace';
     ctx.fillText(label==='POWER'?'B1   /   POWER     •    ONLINE':'SYS    /    B1   •   0'+level,24,54);
     for(let n=0;n<12;n++){
       ctx.fillStyle=n%4?'#44b0d3':'#fbd789';
       ctx.fillRect(25,76+n*17,92+Math.sin(17*n)*59,9);
       ctx.fillRect(190,76+n*17,90,9);
     }
     for(let n=0;n<39;n++){
       ctx.fillStyle=n%7?'#81d6df':'#ffb562';const h=87+52*Math.sin(n*.8)+(Math.cos(n*134)+1)*23;
       ctx.fillRect(326+n*10.4,272-h,8,h);
     }
   }else{
     ctx.fillStyle='#303439';ctx.fillRect(0,0,768,300);
     ctx.strokeStyle='#e6bf72';ctx.lineWidth=10;ctx.strokeRect(8,8,752,284);
     ctx.font='bold 155px Arial';ctx.textAlign='center';ctx.fillStyle='#f7dfae';
     ctx.fillText(label,384,207,705);
   }
   const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
   return new T.MeshBasicMaterial({map:tex});
 }
 function free(layout,x,z){
   if(Math.abs(x)>layout.w/2-1.22||Math.abs(z)>layout.h/2-1.02)return false;
   return layout.solid.every(([a,b,w,d])=>{
     const dx=Math.max(0,Math.abs(x-a)-w/2),dz=Math.max(0,Math.abs(z-b)-d/2);
     return dx*dx+dz*dz>.32*.32;
   });
 }
 // Grid routes are for the optional wayfinding buttons. Walking still tests the exact colliders.
 function route(layout,start,goal){
   const stride=layout.w*2+1;
   const index=(x,z)=>Math.round(x*2)+layout.w+(Math.round(z*2)+layout.h)*stride;
   const pos=i=>[(i%stride-layout.w)/2,(Math.floor(i/stride)-layout.h)/2];
   const first=index(start.x,start.z),queue=[first],prev=new Map([[first,null]]);
   for(let i=0;i<queue.length;i++){
     const cur=queue[i],[x,z]=pos(cur);
     if(Math.hypot(goal.x-x,goal.z-z)<.41){
       const out=[];
       for(let j=cur;j!==first;j=prev.get(j))out.push(pos(j));
       return out.reverse();
     }
     for(const j of [cur+1,cur-1,cur+stride,cur-stride]){
       if(!prev.has(j)&&free(layout,...pos(j))){queue.push(j);prev.set(j,cur)}
     }
   }
   return null;
 }
 async function load(T,id,level,finish){
   const {layout,gzip}=await read(id);
   const blob=atob(gzip),bytes=new Uint8Array(blob.length);
   for(let i=0;i<blob.length;i++)bytes[i]=blob.charCodeAt(i);
   // Stream decompression avoids parsing a multi-megabyte string of raw mesh data.
   const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
   const parsed=await new T.GLTFLoader().parseAsync(await new Response(stream).arrayBuffer(),'');
   const root=parsed.scene,owned=new Set();
   function dispose(){owned.forEach(o=>o.dispose());owned.clear()}
   try{
     let lamps=0;
     const emit=new T.MeshBasicMaterial({vertexColors:true});owned.add(emit);
     const skins=new Set();
     root.traverse(o=>{
       if(o.isPointLight){
         const lamp=layout.lights[lamps++];
         o.distance=lamp[5];o.decay=1.85;o.intensity=lamp[4]*1.34;
         return;
       }
       if(!o.isMesh)return;
       const cat=o.userData.category,m=o.material;
       owned.add(o.geometry);owned.add(m);
       if(m.map){owned.add(m.map);m.map.anisotropy=4}
       if(cat==='Glow')o.material=emit;
       else if(!skins.has(m)){
         skins.add(m);
         if(cat!=='Deck'){finish.coat(m,'kit');m.metalness=cat==='Structure'?.09:.19;m.roughness=.68}
       }
       o.castShadow=cat!=='Deck'&&cat!=='Glow';o.receiveShadow=cat!=='Glow';
     });
     if(!root.getObjectByName('Deck')||!free(layout,...layout.spawn))throw Error('区域入口异常');
     const panels=new Map();
     for(const [x,z,y,w,h,label,vertical,rotation=0] of layout.signs){
       if(!panels.has(label)){
         const m=display(T,label,level);panels.set(label,m);owned.add(m);owned.add(m.map);
       }
       const plane=new T.PlaneGeometry(w,h);owned.add(plane);
       const o=new T.Mesh(plane,panels.get(label));
       if(!vertical)o.rotation.set(-Math.PI/2,0,rotation);
       o.position.set(x,y,z);root.add(o);
     }
     const scene=new T.Scene();scene.name='B1-'+id;scene.add(root);
     scene.add(new T.HemisphereLight(0xdcecff,0x907d68,1.38));
     const key=new T.DirectionalLight(0xffedd4,1.69);
     key.position.set(-7,19,10);key.castShadow=true;
     const span=Math.max(layout.w,layout.h)*.64;
     key.shadow.mapSize.set(2048,2048);
     Object.assign(key.shadow.camera,{left:-span,right:span,top:span,bottom:-span,near:.2,far:58});
     key.shadow.camera.updateProjectionMatrix();key.shadow.normalBias=.024;key.shadow.bias=-.00028;
     scene.add(key);owned.add(key.shadow);
     if(lamps!==layout.lights.length)throw Error('区域灯组不完整');
     return {layout,scene,dispose};
   }catch(error){dispose();throw error}
 }
 global.B1Scene=Object.freeze({load,route,free});
})(globalThis);
