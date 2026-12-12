// B1 uses metres, +Z south. The surface expedition stays suspended at its entry point.
(function(global){
'use strict';
const rooms=[
  [-7,-1,1,'起居舱','休整存档',0xffbb6a],
  [0,-1,1,'中控室','建设',0x66f2df],
  [7,-1,2,'档案室','台账',0x89cafa],
  [-7,1,3,'地下工坊','工坊',0xf59d55],
  [0,1,1,'升降井','返回地面',0xffdc75],
  [7,1,4,'水培调度室','调度',0x92ed8b]
].map(([x,side,level,title,action,color])=>({x,side,level,title,action,color}));
const roomAt=(x,z)=>Math.abs(z)<1.46?null:rooms.find(r=>Math.abs(x-r.x)<3.5&&z*r.side>0);
let session=null;

function build(T,scene,level){
 const solid=[],unit=new T.BoxGeometry(),round=new T.CylinderGeometry(.5,.5,1,12);
 const groups=new Map();
 const matrix=new T.Object3D();
 function piece(x,y,z,w,h,d,color,lit=false,geo=unit,rot=0){
   const key=color+':'+lit+':'+geo.id;
   if(!groups.has(key))groups.set(key,{geo,mat:lit?new T.MeshBasicMaterial({color}):new T.MeshStandardMaterial({color,roughness:.8}),rows:[]});
   matrix.position.set(x,y,z);matrix.scale.set(w,h,d);matrix.rotation.z=rot;matrix.updateMatrix();
   groups.get(key).rows.push(matrix.matrix.clone());
 }
 function body(x,z,w,d,h,c){
   solid.push({x,z,w,d});
   piece(x,h/2,z,w,h,d,c);
   piece(x,.03,z,w+.13,.06,d+.13,0x172022);
 }
 const dark=0x263238,iron=0x465559,rim=0x74827c,white=0xb3b9a8,orange=0xd48139;
 // Painted, recessed deck plates and pools of light baked into one floor map.
 const map=document.createElement('canvas');map.width=1680;map.height=1040;
 const c=map.getContext('2d');c.translate(840,520);c.scale(80,80);
 c.fillStyle='#1e292b';c.fillRect(-10.5,-6.5,21,13);
 for(let i=0;i<21;i++)for(let j=0;j<13;j++){
   const x=i-10.5,z=j-6.5;
   c.fillStyle=['#455252','#435050','#4a5351','#495859'][(i*3+j*7)%4];c.fillRect(x+.012,z+.012,.976,.976);
   c.fillStyle='#253132';for(const u of [.08,.92])for(const v of [.08,.92])c.fillRect(x+u,z+v,.026,.026);
 }
 c.fillStyle='#263435';c.fillRect(-10.5,-.68,21,1.36);
 for(const s of [-1,1]){
  c.fillStyle='#d99846';c.fillRect(-10.5,s*.76,21,.055);
  for(let i=-10;i<=10;i++){
   c.fillStyle='#5c6763';c.fillRect(i-.41,s*.37,.82,.035);
   for(let k=0;k<6;k++)c.fillRect(i-.34+k*.12,s*.09,.055,.19*s);
  }
 }
 for(const r of rooms){
  const x=r.x,s=r.side,open=r.level<=level;
  const color='#'+r.color.toString(16);
  const grad=c.createRadialGradient(x,s*4,0,x,s*4,3.65);
  grad.addColorStop(0,open?color+'63':'#070f13ee');grad.addColorStop(1,'#09161999');
  c.fillStyle=grad;c.fillRect(x-3.5,s*1.5,7,s*5);
  c.fillStyle=open?color:'#914b3c';c.fillRect(x-1,s*1.52,2,.09*s);
  for(let i=-4;i<=4;i++)c.fillRect(x+i*.21-.05,s*1.33,.1,s*.12);
  // Segmented concrete walls and recessed sliding bulkheads.
  for(const a of [-1,1]){
    body(x+a*2.3,s*1.5,2.4,.29,.84,iron);
    piece(x+a*2.3,.86,s*1.5,2.41,.08,.32,rim);
    piece(x+a*1.1,.74,s*1.5,.21,1.48,.49,dark);
    piece(x+a*1.1,1.49,s*1.5,.15,.06,.35,open?r.color:0xeb6544,true);
  }
  // Junction boxes, risers and hazard bands flank each bulkhead.
  for(const a of [-1,1]){
   const u=x+a*2.87;
   piece(u,1.04,s*1.62,.31,.31,.36,dark);
   piece(u,1.23,s*1.62,.21,.075,.24,rim);
   piece(x+a*1.49,.94,s*1.5,.38,.17,.33,dark);
   for(let k=-1;k<=1;k++)piece(x+a*1.49+k*.1,1.04,s*1.5,.046,.04,.22,orange);
  }
  if(!open){
   body(x,s*1.5,2.1,.32,1.43,dark);
   for(let i=-3;i<=3;i++)piece(x+i*.27,1.45,s*1.5,.12,.05,.25,orange);
   for(const a of [-1,1]){
    piece(x+a*2.3,.08,s*4,.48,.16,4.6,0x1c2628);
    for(let j=0;j<4;j++)piece(x+a*2.3,.17,s*(2.6+j),.5,.035,.08,dark);
   }
   c.save();c.translate(x,s*4);c.textAlign='center';c.fillStyle='#233136';
   c.font='bold 1.15px Arial';c.fillText('0'+r.level,0,.36);c.restore();
   continue;
  }
  piece(x,.97,s*6.23,5.8,.15,.15,dark);
  for(let i=-1;i<=1;i++)piece(x+i*1.94,1.04,s*6.17,1.44,.065,.12,r.color,true);
  // Walkable central aisle in every room. Terminal faces the entry.
  if(r.action==='返回地面'){
   piece(x,.035,4.12,3.54,.06,3.75,iron);
   for(let j=0;j<14;j++)piece(x,.08,2.49+j*.25,2.99,.04,.17,dark);
   for(const a of [-1,1]){
    body(a*1.82,4.68,.38,3,1.06,iron);
    piece(a*1.82,1.1,4.68,.1,.09,2.94,orange);
    for(const z of [3.24,5.82])piece(a*1.82,1.14,z,.21,.1,.18,r.color,true);
    for(let k=0;k<4;k++)piece(a*2.63,.15,3.25+k*.81,.64,.35,.58,0x675942);
   }
   continue;
  }
  body(x,s*5.31,2.24,1.04,.89,dark);
  piece(x,.93,s*5.31,2.32,.1,1.09,rim);
  piece(x,1.27,s*5.53,1.28,.65,.18,0x162329);
  piece(x,1.29,s*5.53-s*.102,1.12,.49,.035,r.color,true);
  piece(x,1.01,s*5.08,.78,.06,.25,dark);
  for(let n=0;n<3;n++)piece(x+.68+n*.12,1.01,s*5.11,.075,.057,.11,n?orange:r.color,true);
  for(const a of [-1,1]){
   const X=x+a*2.4,Z=s*4.1;
   c.fillStyle='#09111780';c.fillRect(X-.86,Z-1.8,1.72,3.75);
   if(r.action==='休整存档'){
    body(X,Z,1.43,3.12,.41,dark);
    for(const dx of [-.64,.64])for(const dz of [-1.44,1.44])piece(X+dx,.82,Z+dz,.077,1.64,.077,iron);
    for(const y of [.48,1.34]){
      piece(X,y,Z,1.32,.18,2.92,white);
      piece(X,y+.12,Z+.5,1.34,.15,1.83,a<0?0x71624a:0x466962);
      piece(X,y+.18,Z-1,1,.18,.51,0xd9d3bd);
    }
   }else if(r.action==='调度'){
    body(X,Z,1.2,3.46,.63,iron);
    piece(X,.66,Z,1.04,.12,3.27,0x372e21);
    for(let j=-3;j<=3;j++)for(const dx of [-.22,.22]){
     piece(X+dx,.9,Z+j*.45,.35,.44,.33,j%2?0x60994c:0x87ae51,false,round);
     piece(X+dx,.99,Z+j*.45,.13,.5,.24,0xabc56d,false,unit,dx*3);
    }
   }else if(r.action==='工坊'){
    body(X,Z,1.35,3.37,.86,0x74523b);
    piece(X,.9,Z,1.47,.13,3.39,0xaa8258);
    for(let j=-1;j<=1;j++){
      piece(X,1.13,Z+j,1,.36,.75,iron);
      piece(X,1.34,Z+j,.68,.08,.57,j?orange:dark);
      piece(X,1.42,Z+j,.33,.12,.083,iron);
    }
   }else{
    body(X,Z,1.17,3.5,.26,dark);
    for(let j=-1;j<=1;j++){
     const H=r.action==='台账'?1.22:1.74;
     piece(X,H/2,Z+j*1.08,1.12,H,.98,r.action==='台账'?0x947457:iron);
     piece(X,H+.02,Z+j*1.08,.99,.08,.85,dark);
     for(let k=-2;k<=2;k++)piece(X+k*.15,H+.07,Z+j*1.08,.055,.06,.58,k===-2?r.color:rim,k===-2);
     piece(X,H*.68,Z+j*1.08,1.16,.078,1,rim);
    }
   }
  }
 }
 for(const s of [-1,1]){
  body(s*10.5,0,.46,13.44,1.36,iron);
  body(0,s*6.5,21,.43,1.24,iron);
  for(const x of [-3.5,3.5])body(x,s*4,.36,5.04,1.19,iron);
  for(const x of [-10.5,-3.5,3.5,10.5]){
    for(const a of [-1,1])piece(x+a*.08,1.31,s*4.04,.11,.13,4.96,a>0?orange:dark);
    for(let i=0;i<5;i++)piece(x,1.4,s*(1.9+i),.4,.08,.14,rim);
  }
  for(let x=-10;x<=10;x++){
   piece(x,1.285,s*6.5,.96,.11,.41,rim);
   if(x%3===0)piece(x,1.37,s*6.5,.45,.08,.14,0xffdc96,true);
  }
  for(const x of [-9,-5,-2,2,5,9])piece(x,.89,s*1.5,.97,.065,.08,0xc6ece1,true);
 }
 const tex=new T.CanvasTexture(map);tex.colorSpace=T.SRGBColorSpace;
 const deck=new T.Mesh(new T.PlaneGeometry(21,13),new T.MeshBasicMaterial({map:tex}));
 deck.rotation.x=-Math.PI/2;scene.add(deck);
 for(const {geo,mat,rows} of groups.values()){
  const mesh=new T.InstancedMesh(geo,mat,rows.length);
  rows.forEach((m,i)=>mesh.setMatrixAt(i,m));scene.add(mesh);
 }
 return solid;
}
function open(mode,vehicles,resume){
 if(session)throw Error('B1 already open');
 const T=global.PreviewThree;
 const renderer=new T.WebGLRenderer({antialias:true});
 const dialog=document.createElement('dialog');
 dialog.className='bunker';dialog.setAttribute('aria-label','地下地堡');
 dialog.innerHTML='<header><div><b>B1</b>　地下避难层　<small></small></div><button>↑ 返回地面　Esc</button></header><section></section><footer><span>W A S D　移动</span><button></button><span>F　交互</span></footer>';
 const host=dialog.querySelector('section'),info=dialog.querySelector('small'),use=dialog.querySelector('footer button');
 const camera=new T.OrthographicCamera(-12,12,8,-8,.1,90);
 camera.position.set(0,24,14);camera.lookAt(0,0,0);
 renderer.setPixelRatio(Math.min(1.5,devicePixelRatio));renderer.setClearColor(0x0a1419);
 const keys=new Set(),player={x:0,z:4.18},tags=[];
 let idle=false,scene,solid,actor,limbs,level,frame,inside=false,last=0,phase=0,notice='',until=0;
 function dispose(){
  if(!scene)return;
  const owned=new Set();
  scene.traverse(o=>{
   if(o.isInstancedMesh)owned.add(o);
   if(o.geometry)owned.add(o.geometry);
   if(o.material){owned.add(o.material);if(o.material.map)owned.add(o.material.map)}
  });
  owned.forEach(o=>o.dispose());scene=null;
 }
 function make(){
  dispose();level=mode.state.baseLevel;scene=new T.Scene();
  solid=build(T,scene,level);
  scene.add(new T.HemisphereLight(0xeaf8ff,0x968675,1.68));
  const light=new T.DirectionalLight(0xffebca,2.15);light.position.set(-5,12,6);scene.add(light);
  actor=new T.Group();scene.add(actor);
  function part(x,y,z,w,h,d,color,round=false){
   const mesh=new T.Mesh(round?new T.SphereGeometry(.5,12,10):new T.BoxGeometry(),new T.MeshStandardMaterial({color}));
   mesh.scale.set(w,h,d);mesh.position.set(x,y,z);actor.add(mesh);return mesh;
  }
  const shadow=new T.Mesh(new T.CircleGeometry(.48,20),new T.MeshBasicMaterial({color:0x0a1516,transparent:true,opacity:.54}));
  shadow.rotation.x=-Math.PI/2;shadow.position.y=.12;actor.add(shadow);
  const ring=new T.Mesh(new T.RingGeometry(.52,.59,32),new T.MeshBasicMaterial({color:0x7effdc}));
  ring.rotation.x=-Math.PI/2;ring.position.y=.13;actor.add(ring);
  part(0,1.01,0,.52,.65,.37,0xcf722c);
  part(0,1.02,.245,.43,.55,.21,0x354945);
  part(0,1.49,0,.42,.5,.43,0xcba583,true);
  part(0,1.6,.02,.5,.37,.53,0xd4a33b,true);
  part(0,1.54,-.22,.26,.093,.082,0xffeda4);
  limbs=[];
  for(const a of [-1,1]){
   limbs.push(part(a*.146,.5,0,.2,.69,.23,0x253837));
   limbs.push(part(a*.337,1.025,0,.18,.58,.22,0xab642b));
  }
  tags.forEach((tag,i)=>{
   const r=rooms[i],locked=r.level>level;
   tag.textContent=locked?'Lv.'+r.level+'　'+r.title:r.title;
   tag.classList.toggle('locked',locked);
  });
  size();
 }
 function size(){
  idle=false;
  const w=host.clientWidth,h=host.clientHeight;
  if(!w||!h)return;
  const scale=Math.min(w/22.8,h/13.8);
  renderer.setSize(w,h);
  camera.right=w/(2*scale);camera.left=-camera.right;
  camera.top=h/(2*scale);camera.bottom=-camera.top;
  camera.updateProjectionMatrix();camera.updateMatrixWorld();
  tags.forEach((tag,i)=>{
   const r=rooms[i],p=new T.Vector3(r.x,1.5,r.side<0?-6.12:7.52).project(camera);
   tag.style.left=(1+p.x)*50+'%';tag.style.top=(1-p.y)*50+'%';
  });
 }
 function station(){
  const r=roomAt(player.x,player.z);
  return r&&level>=r.level&&Math.abs(player.x-r.x)<1.48&&Math.abs(player.z)>2.89?r:null;
 }
 function interact(){
  if(inside||!dialog.open)return;
  const r=station();
  if(!r)return;
  keys.clear();
  if(r.action==='返回地面'){dialog.close();return}
  if(r.action==='休整存档'){
   notice=mode.saveNow()?'已存档 · 重开从地面前院继续':'存档失败，请检查存储空间';
   until=performance.now()+2900;return;
  }
  inside=true;
  global.ExpeditionBaseView.open(mode,vehicles,()=>{
    if(level!==mode.state.baseLevel)make();
    inside=false;keys.clear();dialog.focus();last=0;
  },r.action);
 }
 function free(x,z){
  return solid.every(b=>{
    const dx=Math.max(0,Math.abs(x-b.x)-b.w/2),dz=Math.max(0,Math.abs(z-b.z)-b.d/2);
    return dx*dx+dz*dz>.32*.32;
  });
 }
 function tick(now){
  if(!dialog.open)return;
  frame=requestAnimationFrame(tick);
  if(inside||document.hidden)return;
  // Leave the GPU idle until input, resize or feedback changes the frame.
  if(!keys.size&&last&&idle&&!until){last=now;return}
  idle=!keys.size;
  if(until&&now>=until)until=0;
  const dt=last?Math.min(.045,(now-last)/1000):0;last=now;
  const dx=+keys.has('KeyD')-keys.has('KeyA'),dz=+keys.has('KeyS')-keys.has('KeyW');
  const distance=dt*4.35/(Math.hypot(dx,dz)||1);
  if(dx||dz){
    if(free(player.x+dx*distance,player.z))player.x+=dx*distance;
    if(free(player.x,player.z+dz*distance))player.z+=dz*distance;
    actor.rotation.y=Math.atan2(-dx,-dz);phase+=dt*11;
    until=0;
  }
  const swing=(dx||dz)?Math.sin(phase)*.47:0;
  limbs.forEach((o,i)=>o.rotation.x=(i===0||i===3)?swing:-swing);
  actor.position.set(player.x,0,player.z);
  const r=roomAt(player.x,player.z),target=station();
  const text='Lv.'+level+'　/　'+(r?.title||'连接廊');
  if(info.textContent!==text)info.textContent=text;
  const hint=now<until?notice:target?'F　'+target.action:r?'靠近舱内操作台':'从亮灯门框进入房间';
  if(use.textContent!==hint)use.textContent=hint;
  use.disabled=!target;
  if(dialog.dataset.room!==(r?.title||'连接廊'))dialog.dataset.room=r?.title||'连接廊';
  if(dialog.dataset.station!==(target?.action||''))dialog.dataset.station=target?.action||'';
  renderer.render(scene,camera);
 }
 function release(){
   cancelAnimationFrame(frame);
   window.removeEventListener('resize',size);window.removeEventListener('blur',clear);
   dispose();renderer.dispose();renderer.forceContextLoss();dialog.remove();session=null;
 }
 function clear(){keys.clear()}
 dialog.querySelector('header button').onclick=()=>dialog.close();
 use.onclick=interact;
 dialog.onkeydown=e=>{
   e.stopPropagation();
   if(inside)return;
   if(e.code==='KeyF'){e.preventDefault();if(!e.repeat)interact()}
   if(['KeyW','KeyS','KeyA','KeyD'].includes(e.code)){e.preventDefault();keys.add(e.code)}
 };
 dialog.onkeyup=e=>{keys.delete(e.code);e.stopPropagation()};
 try{
   host.append(renderer.domElement);
   for(const r of rooms){
    const tag=document.createElement('span');host.append(tag);tags.push(tag);
   }
   document.body.append(dialog);dialog.showModal();make();
   window.addEventListener('resize',size);window.addEventListener('blur',clear);
   session={station,player};
   tick(performance.now());
 }catch(e){release();throw e}
 dialog.addEventListener('close',()=>{release();resume()},{once:true});
}
global.ExpeditionBunker=Object.freeze({open,active:()=>!!session,position:()=>session?{...session.player}:null,atWorkshop:()=>session?.station()?.action==='工坊'});
})(globalThis);
