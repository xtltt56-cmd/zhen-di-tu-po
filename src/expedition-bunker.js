// B1 uses metres, +Z south. The surface expedition stays suspended at its entry point.
(function(global){
'use strict';
let session=null;

function open(mode,vehicles,resume,makePlayer,kit,makeLodger,cameraState){
 if(session)throw Error('B1 already open');
 const T=global.PreviewThree;
 const hero=makePlayer();
 const renderer=new T.WebGLRenderer({antialias:true});
 renderer.shadowMap.enabled=true;
 const dialog=document.createElement('dialog');
 dialog.className='bunker';dialog.setAttribute('aria-label','地下地堡');
 dialog.innerHTML='<header><div><b>B1</b>　<strong data-area>地下避难层</strong>　<small></small></div><button>↑ 返回地面　Esc</button></header><section></section><footer><span>WASD 移动　·　滚轮缩放</span><button></button><span>点选目的地步行　·　F 交互</span></footer>';
 const host=dialog.querySelector('section'),info=dialog.querySelector('small'),use=dialog.querySelector('footer button');
 const survey=new T.OrthographicCamera(-12,12,8,-8,.1,90);
 const action=new T.PerspectiveCamera(44,1,.12,115);
 let camera=survey;
 let followX,followZ;
 renderer.setPixelRatio(Math.min(1.5,devicePixelRatio));renderer.setClearColor(0x0a1419);
 const resources=new Set();
 const own=o=>{resources.add(o);return o};
 const finish=global.ShelterFinish.create(T,own);
 const topButton=dialog.querySelector('header button'),badge=dialog.querySelector('header b');
 const viewButton=document.createElement('button');
 viewButton.type='button';
 viewButton.dataset.b1Camera='';
 viewButton.textContent='地图视角';
 viewButton.setAttribute('aria-pressed','true');
 topButton.before(viewButton);
 const track=document.createElement('progress');track.max=1;track.setAttribute('aria-label','升降行程');host.append(track);
 let lift=null,ride=null,locals=null,rest=null;
 const keys=new Set(),player={x:0,z:4.18},tags=[];
 // A steeper cutaway exposes more of the floor behind partitions.
 const pitch=70*Math.PI/180, floorProjection=Math.sin(pitch);
 let idle=false,scene,level,frame,inside=false,last=0,settle=0,notice='',until=0;
 const nav=document.createElement('nav');nav.setAttribute('aria-label','区域引导');host.append(nav);
 const curtain=document.createElement('div');curtain.className='b1-loading';curtain.setAttribute('role','status');host.append(curtain);
 const actor=new T.Group(),metres=new T.Group();
 metres.scale.setScalar(1/global.SceneScale.metre);
 metres.add(hero.root);actor.add(metres);hero.root.rotation.y=Math.PI/2;hero.root.position.y=.105;
 for(const [shape,color,y] of [[new T.CircleGeometry(.48,20),0x101919,.085],[new T.RingGeometry(.51,.565,32),0x88ffe0,.096]]){
   const o=new T.Mesh(own(shape),own(new T.MeshBasicMaterial({color,transparent:true,opacity:y<.09?.54:.96})));
   o.rotation.x=-Math.PI/2;o.position.y=y;actor.add(o);
 }
 let current=null,layout=null,loading=false,walk=null,zoom=1;
 const clearWalk=()=>{keys.clear();walk=null};
 function dispose(){
   if(!current)return;
   locals.dispose();actor.removeFromParent();current.dispose();
   current=null;scene=null;
 }
 function title(){return layout.id==='lift'?'↑ 返回地面　Esc':'↩ 换乘厅　Esc'}
 function labels(){
   level=mode.state.baseLevel;
   tags.splice(0).forEach(el=>el.remove());nav.replaceChildren();
   for(const q of layout.points){
     const tag=document.createElement('span'),locked=q.level>level;
     const name=(locked?'Lv.'+q.level+'　':'')+q.title;
     tag.textContent=name;tag.classList.toggle('locked',locked);host.append(tag);tags.push(tag);
     const button=document.createElement('button');
     button.textContent=name;button.disabled=locked;button.type='button';
     button.dataset.destination=q.key;button.title='步行前往，抵达后按 F';
     button.onclick=()=>{
       if(loading||ride||rest||inside)return;
       clearWalk();walk=global.B1Scene.route(layout,player,q);idle=false;dialog.focus();
       if(!walk){notice='当前道路受阻，请先移到通道';until=performance.now()+2200}
       else until=0;
     };
     nav.append(button);
   }
   dialog.dataset.map=layout.id;
   dialog.dataset.room=layout.title;
   dialog.querySelector('[data-area]').textContent=layout.title;
   topButton.textContent=title();
 }
 async function change(id,first=false){
   if(loading||rest||ride||inside)return;
   clearWalk();loading=true;idle=false;last=0;until=0;
   dialog.dataset.loading=id;curtain.textContent=first?'正在连接地下升降井':'正在开启隔离门';
   use.disabled=true;living.hidden=true;topButton.disabled=true;
   let next;
   try{
     next=await global.B1Scene.load(T,id,mode.state.baseLevel,finish);
     if(!dialog.open){next.dispose();return}
     const safe=id==='lift'&&next.layout.points.find(q=>q.key===layout?.id);
     const [x,z]=safe?[safe.x,safe.z]:next.layout.spawn;
     if(!global.B1Scene.free(next.layout,x,z))throw Error('无法到达门口');
     const people=life.view(T,next.scene,makeLodger,'B1',1,id);
     // Commit only once geometry, collision and the safe return anchor are available.
     dispose();current=next;scene=next.scene;layout=next.layout;locals=people;next=null;
     Object.assign(player,{x,z});actor.position.set(x,0,z);scene.add(actor);
     followX=followZ=undefined;
     labels();size();settle=performance.now()+550;dialog.focus();
     dialog.dataset.station='';
     if(first&&!mode.state.b1)startRide(false);
     mode.state.b1=true;
   }catch(err){
     next?.dispose();console.warn('B1 区域加载失败',id,err);
     if(!current){dialog.close('failed');return}
     notice='未能打开隔离门，已停在原区，可按 F 重试';until=performance.now()+3800;
   }finally{
     delete dialog.dataset.loading;topButton.disabled=false;loading=false;
     last=0;idle=false;
   }
 }
 function size(){
   idle=false;
   const w=host.clientWidth,h=host.clientHeight;
   if(!w||!h||!layout)return;
   // Reserve edge room for doorway labels and the destination strip.
   // No minimum-fit floor: it clipped both side rooms on a narrow display.
   const safeWidth=w-Math.min(100,w*.24);
   const safeHeight=h-Math.min(120,h*.23);
   const scale=Math.min(safeWidth/(layout.w+1.6),safeHeight/(layout.h*floorProjection+2.8));
   renderer.setSize(w,h);
   survey.right=w/(2*scale);survey.left=-survey.right;
   survey.top=h/(2*scale);survey.bottom=-survey.top;
   action.aspect=w/h;
   survey.updateProjectionMatrix();action.updateProjectionMatrix();follow(0);
 }
 function follow(dt){
   const focus=rest?actor.position:player;
   camera=zoom===1?survey:action;
   if(camera===survey){
     camera.position.set(0,32,.55+32/Math.tan(pitch));camera.lookAt(0,0,.55);
   }else{
     // Same FOV/north-up perspective as surface action. Indoor tilt is
     // steeper so room partitions don't mask nearby routes.
     const tilt=56*Math.PI/180;
     const distance=(action.aspect<.8?16.3:14.8)*1.65/zoom;
     const k=Number.isFinite(followX)&&dt>0?1-Math.exp(-dt*11):1;
     const x=focus.x,z=focus.z-1.15;
     followX=Number.isFinite(followX)?followX+(x-followX)*k:x;
     followZ=Number.isFinite(followZ)?followZ+(z-followZ)*k:z;
     camera.position.set(followX,Math.sin(tilt)*distance,followZ+Math.cos(tilt)*distance);
     camera.lookAt(followX,0,followZ);
   }
   camera.updateMatrixWorld();
   tags.forEach((tag,i)=>{
     const q=layout.points[i],p=new T.Vector3(q.x,1.24,q.z-.56).project(camera);
     tag.style.left=(1+p.x)*50+'%';tag.style.top=(1-p.y)*50+'%';
     tag.hidden=!!rest||Math.abs(p.x)>.99||Math.abs(p.y)>.96||Math.hypot(q.x-player.x,q.z-player.z)<2.28;
   });
 }
 function setZoom(value,notify=true){
   const wasOverview=zoom===1;
   zoom=value<1.14?1:Math.min(2.35,Math.max(1.22,value));
   const overview=zoom===1;
   viewButton.textContent=overview?'全局视角':'近景视角';
   viewButton.setAttribute('aria-pressed',String(overview));
   viewButton.title=overview?'点击切换近景':'点击返回全局';
   if(notify&&overview!==wasOverview)cameraState?.onChange?.(overview);
   size();
 }
 setZoom(cameraState?.overview===true?1:1.65,false);
 viewButton.onclick=()=>{
   if(!scene||ride||loading||inside||rest)return;
   setZoom(zoom===1?1.65:1);dialog.focus();
 };
 host.addEventListener('wheel',e=>{
   if(!scene||ride||loading||inside||rest||e.target.closest('nav'))return;
   e.preventDefault();
   const unit=e.deltaMode===1?16:e.deltaMode===2?host.clientHeight:1;
   if(zoom===1&&e.deltaY<0)setZoom(1.65);
   else setZoom(zoom*Math.exp(-e.deltaY*unit*.001));
 },{passive:false});
 function station(){
   return layout?.points.find(q=>q.level<=level&&Math.hypot(q.x-player.x,q.z-player.z)<1.46);
 }
 function interact(){
   if(inside||ride||rest||loading||!dialog.open)return;
   const r=station();if(!r)return;
   clearWalk();
   if(r.key==='surface'){startRide(true);return}
   if(r.key==='rest'){
     notice=mode.saveNow()?'已存档 · 重开从换乘厅继续':'存档失败，请检查存储空间';
     until=performance.now()+2900;return;
   }
   if(r.key==='power'){
     notice='供电正常　·　'+(level===4?'光伏与净化已接入':level>=3?'水电设施已接入':'基础回路运行中');
     until=performance.now()+4500;return;
   }
   const page={build:'建设',ledger:'台账',craft:'工坊',dispatch:'调度'}[r.key];
   if(!page){change(r.key);return}
   inside=true;
   global.ExpeditionBaseView.open(mode,vehicles,()=>{
     if(level!==mode.state.baseLevel)labels();
     inside=false;clearWalk();dialog.focus();last=0;
   },page);
 }

 const life=global.ExpeditionLife;
 let lastMinute=-1,wasMoving=false;
 const living=document.createElement('button');living.textContent='R　起居与入住';living.hidden=true;
 use.after(living);living.onclick=openLife;
 function openLife(){
   if(inside||rest||ride||loading||station()?.key!=='rest')return;
   inside=true;clearWalk();
   const panel=document.createElement('dialog');panel.className='life-panel';
   panel.setAttribute('aria-label','起居与入住');
   let confirm=null;
   function paint(message=''){
     const s=mode.state.life,people=life.residents(s),limit=life.capacity(level);
     panel.innerHTML='<header><div><small>B1　/　'+life.clock(s.minute)+'</small><h2>起居与入住</h2></div><button data-close>返回　Esc</button></header>'+
       '<main><strong>我的左上铺</strong><div class="breaks"><button data-rest="sit">坐歇 30 分</button><button data-rest="nap">小睡 2 小时</button><button data-rest="sleep">睡到 06:45</button></div>'+
       '<h3>已入住　'+people.length+' / '+limit+'</h3><div class="beds"></div>'+
       '<h3>入住申请</h3><div class="queue"></div>'+
       '<p>06:00 起床，07:00 上行，12:00 午休，13:00 复工，18:00 回舱，22:00 就寝。各铺依次延后 15 分钟。休息推进基地时间并存档。</p></main><footer role="status"></footer>';
     panel.querySelector('footer').textContent=message||'查看名单时基地时钟暂停';
     panel.querySelector('[data-close]').onclick=()=>panel.close();
     function row(where,title,detail,label,disabled,click){
       const el=document.createElement('div'),text=document.createElement('div'),desc=document.createElement('small'),btn=document.createElement('button');
       text.textContent=title;desc.textContent=detail;text.append(desc);btn.textContent=label;btn.disabled=disabled;btn.onclick=click;
       el.append(text,btn);panel.querySelector(where).append(el);
     }
     for(const [i,bed] of life.beds.entries()){
       const p=people.find(a=>a.slot===i);
       if(!p){row('.beds',bed,i<limit?'可安排入住':'基地 Lv.'+(i+1)+' 开放',i<limit?'空闲':'未开放',true);continue}
       row('.beds',p.name+' · '+bed,({G:'地面',B1:'地下',lift:'升降井'})[p.layer]+'　'+p.action,confirm===p.id?'确认退住':'退住',false,()=>{
         if(confirm!==p.id){confirm=p.id;paint('再次点击确认释放床位。');return}
         confirm=null;paint(mode.household('leave',p.id)||p.name+' 已退住');
       });
     }
     for(const a of life.applicants.filter(a=>!s.roster.includes(a.id))){
       row('.queue',a.name,a.job,people.length>=limit?'已满':'安排入住',people.length>=limit,()=>{
         confirm=null;paint(mode.household('admit',a.id)||a.name+' 已入住');
       });
     }
     for(const b of panel.querySelectorAll('[data-rest]'))b.onclick=()=>panel.close(b.dataset.rest);
   }
   panel.onkeydown=e=>{e.stopPropagation();if(e.repeat&&e.code==='Enter')e.preventDefault()};
   panel.addEventListener('close',()=>{
     const action=panel.returnValue;panel.remove();inside=false;last=0;idle=false;dialog.focus();
     if(['sit','sleep','nap'].includes(action))beginRest(action);
   },{once:true});
   dialog.append(panel);paint();panel.showModal();
 }
 function beginRest(action){
   const start=mode.state.life.minute;
   const end=life.change(mode.state,action).minute;
   const sit=action==='sit';
   rest={action,start,end,elapsed:0,duration:sit?3:5,yaw:hero.root.rotation.y,restore:[]};
   if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){endRest(true);return}
   dialog.dataset.rest=action;living.hidden=true;
   topButton.textContent='取消　Esc';use.disabled=false;use.textContent='完成休息';
   actor.children.slice(1).forEach(o=>o.visible=false);
   hero.root.rotation.y=-Math.PI/2;
   hero.motion?.update(.12,{dx:0,dz:0});
   if(sit){
     actor.position.set(4.7,-.31,-2.79);
     // Aim thighs forward and shins down in scene space, independent of imported bone axes.
     const joint=global.InfantryAnimation.joints(hero.root);
     for(const side of ['L','R']){
       for(const [bone,child,dir] of [['Thigh','Shin',[0,0,1]],['Shin','Foot',[0,-1,0]]]){
         const b=joint(bone+'.'+side),end=joint(child+'.'+side);
         if(!b||!end)continue;
         rest.restore.push([b,b.quaternion.clone()]);
         const from=end.getWorldPosition(new T.Vector3()).sub(b.getWorldPosition(new T.Vector3())).normalize();
         const turn=b.quaternion.clone().setFromUnitVectors(from,new T.Vector3(...dir));
         const q=b.parent.getWorldQuaternion(b.quaternion.clone());
         b.quaternion.premultiply(q.clone().invert().multiply(turn).multiply(q));
       }
     }
   }else{
     actor.rotation.x=-Math.PI/2;actor.position.set(4.7,2.01,-5.81);
   }
 }
 function restFrame(dt){
   rest.elapsed+=dt;
   const t=Math.min(1,rest.elapsed/rest.duration);
   const minute=rest.start+(rest.end-rest.start)*t;
   const rows=life.residents({...mode.state.life,minute});
   locals.sync(rows,dt);follow();
   info.textContent=(rest.action==='sit'?'坐歇':'睡眠')+'　'+life.clock(minute);
   renderer.render(scene,camera);
   if(t===1)endRest(true);
 }
 function endRest(commit){
   if(!rest)return;
   const problem=commit?mode.household(rest.action):'已取消休息';
   for(const [bone,q] of rest.restore)bone.quaternion.copy(q);
   actor.rotation.x=0;actor.children.slice(1).forEach(o=>o.visible=true);
   hero.root.rotation.y=rest.yaw;rest=null;delete dialog.dataset.rest;
   topButton.textContent=title();
   notice=problem||'已休整并存档';until=performance.now()+2500;idle=false;last=0;
 }



 function free(x,z){return global.B1Scene.free(layout,x,z)}
 function finishRide(){
   if(!ride)return;
   const {up,parent,yaw}=ride;
   ride=null;keys.clear();delete dialog.dataset.ride;
   parent.add(hero.root);hero.root.rotation.y=yaw;hero.root.position.y=.105;
   if(up){dialog.close();return}
   topButton.textContent=title();badge.textContent='B1';
   info.textContent='';use.disabled=false;dialog.focus();
   last=0;idle=false;settle=performance.now()+500;
 }
 function startRide(up){
   if(ride||inside||rest)return;
   keys.clear();notice='';until=0;
   if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){
     if(up)dialog.close();
     return;
   }
   try{
     lift??=global.ExpeditionLift.create(T,finish,own,kit);
     ride={up,parent:hero.root.parent,yaw:hero.root.rotation.y,elapsed:0,previous:0};
     lift.rider.add(hero.root);hero.root.rotation.y=-Math.PI/2;hero.root.position.y=.04;
     dialog.dataset.ride=up?'up':'down';topButton.textContent='跳过　Esc';
     badge.textContent=up?'B1 → G':'G → B1';
     info.textContent='升降机 01';use.disabled=false;use.textContent='跳过行程';track.value=0;
   }catch(e){
     console.error('升降机初始化失败',e);
     if(ride)finishRide();else if(up)dialog.close();
   }
 }
 function transit(now){
   // A hidden tab must not fast-forward into the destination.
   const dt=ride.previous?Math.max(0,Math.min(now-ride.previous,100)):0;
   ride.previous=now;ride.elapsed+=dt;
   const t=Math.min(1,ride.elapsed/2850);
   hero.motion?.update(dt/1000||1/60,{dx:0,dz:0});
   const p=lift.draw(renderer,ride.up,t,host.clientWidth,host.clientHeight);
   track.value=t;
   info.textContent='升降机 01　·　'+p.stage+'　'+Math.abs(p.height).toFixed(1)+' m';
   if(t===1)finishRide();
 }
 function tick(now){
  if(!dialog.open)return;
  frame=requestAnimationFrame(tick);
  if(document.hidden){last=0;if(ride)ride.previous=0;return}
  if(inside||loading||!current)return;
  if(ride){
    try{transit(now)}catch(e){console.error('升降画面异常',e);finishRide()}
    return;
  }
  const seconds=last?Math.min(.1,Math.max(0,(now-last)/1000)):0;
  if(rest){last=now;restFrame(seconds);return}
  mode.state.life.minute+=seconds;
  const minute=Math.floor(mode.state.life.minute);
  const changed=minute!==lastMinute;
  lastMinute=minute;
  const rows=life.residents(mode.state.life);
  const moving=rows.some(o=>o.moving||o.layer==='lift');
  // Leave the GPU idle until input, resize or feedback changes the frame.
  if(!changed&&!moving&&!wasMoving&&!keys.size&&!walk&&last&&idle&&!until&&now>settle){last=now;return}
  wasMoving=moving;
  locals.sync(rows,seconds);
  idle=!keys.size&&!walk;
  if(until&&now>=until)until=0;
  const dt=last?Math.min(.045,(now-last)/1000):0;last=now;
  let dx=+keys.has('KeyD')-keys.has('KeyA'),dz=+keys.has('KeyS')-keys.has('KeyW');
  let distance=dt*4.35*(global.ExpeditionRoster?.current.speed||1);
  if(walk){
    while(walk.length&&Math.hypot(walk[0][0]-player.x,walk[0][1]-player.z)<.012)walk.shift();
    if(walk.length){
      dx=walk[0][0]-player.x;dz=walk[0][1]-player.z;
      distance=Math.min(distance,Math.hypot(dx,dz));
    }else walk=null;
  }
  distance/=Math.hypot(dx,dz)||1;
  const x0=player.x,z0=player.z;
  if(dx||dz){
    if(free(player.x+dx*distance,player.z))player.x+=dx*distance;
    if(free(player.x,player.z+dz*distance))player.z+=dz*distance;
    hero.root.rotation.y=-Math.atan2(dz,dx);
    settle=now+650;until=0;
    if(walk&&dt&&player.x===x0&&player.z===z0){walk=null;notice='道路受阻，请先移到通道';until=now+2000}
  }
  actor.position.set(player.x,0,player.z);
  actor.updateMatrixWorld(true);
  hero.motion?.update(dt||1/60,{dx:player.x-x0,dz:player.z-z0});
  follow(dt);const target=station();
  living.hidden=target?.key!=='rest';
  const rider=rows.find(o=>o.layer==='lift');
  const text='Lv.'+level+'　'+life.clock(minute)+'　'+(rider?rider.name+' '+rider.action+' '+Math.floor(rider.progress*100)+'%':'');
  if(info.textContent!==text)info.textContent=text;
  const hint=now<until?notice:walk?'步行中 · WASD 接管':target?'F　'+target.title:'靠近亮灯门或操作台';
  if(use.textContent!==hint)use.textContent=hint;
  use.disabled=!target;
  if(dialog.dataset.station!==(target?.title||''))dialog.dataset.station=target?.title||'';
  renderer.render(scene,camera);
 }
 function release(){
   cancelAnimationFrame(frame);
   window.removeEventListener('resize',size);window.removeEventListener('blur',clear);
   dispose();
   resources.forEach(o=>o.dispose());resources.clear();
   hero.mixer?.stopAllAction();
   const skeletons=new Set();
   hero.root.traverse(o=>{if(o.skeleton)skeletons.add(o.skeleton)});
   skeletons.forEach(s=>s.dispose());
   renderer.dispose();renderer.forceContextLoss();dialog.remove();session=null;
 }
 function clear(){clearWalk()}
 const exit=()=>{if(loading||inside)return;clearWalk();if(rest){endRest(false);return}if(ride)finishRide();else if(layout.id==='lift')startRide(true);else change('lift')};
 topButton.onclick=exit;
 dialog.addEventListener('cancel',e=>{e.preventDefault();exit()});
 use.onclick=()=>{if(rest){endRest(true);return}if(ride)finishRide();else interact()};
 dialog.onkeydown=e=>{
   e.stopPropagation();
   if(inside||loading){e.preventDefault();return}
   if(e.code==='Escape'){e.preventDefault();if(!e.repeat)exit();return}
   if(ride){if(e.code!=='Tab')e.preventDefault();return}
   if(rest){e.preventDefault();return}
   if(e.code==='KeyC'){e.preventDefault();if(!e.repeat)setZoom(zoom===1?1.65:1);return}
   if(e.code==='KeyR'){e.preventDefault();if(!e.repeat)openLife();return}
   if(e.code==='KeyF'){e.preventDefault();if(!e.repeat)interact()}
   if(['KeyW','KeyS','KeyA','KeyD'].includes(e.code)){e.preventDefault();walk=null;keys.add(e.code)}
 };
 dialog.onkeyup=e=>{keys.delete(e.code);e.stopPropagation()};
 try{
   host.append(renderer.domElement);
   document.body.append(dialog);dialog.showModal();
   window.addEventListener('resize',size);window.addEventListener('blur',clear);
   session={station,player,quarters:()=>!ride&&!loading&&station()?.key==='rest',
     ready:()=>!!current,inspect:()=>({map:layout?.id,loading,walk:!!walk,visible:scene?.children.filter(o=>o.name.startsWith('lodger:')&&o.visible).map(o=>o.name),
       stats:{...renderer.info.memory},calls:renderer.info.render.calls,points:layout?.points.map(q=>({...q})),bounds:layout&&[layout.w,layout.h]})};
   change('lift',true);
   tick(performance.now());
 }catch(e){release();throw e}
 dialog.addEventListener('close',()=>{mode.state.b1=false;release();resume(dialog.returnValue==='failed')},{once:true});
}
global.ExpeditionBunker=Object.freeze({open,active:()=>!!session?.ready(),inspect:()=>session?.inspect(),atQuarters:()=>!!session?.quarters(),position:()=>session?{...session.player}:null,atWorkshop:()=>session?.station()?.key==='craft'});
})(globalThis);
