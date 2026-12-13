// One minute per second of active play. Both scenes project the same saved schedule.
// Minutes are absolute; lift travel never persists a second copy of a resident.
(function(global){
 'use strict';
 const applicants=[
   {id:'mei',name:'林梅',job:'整理物资',asset:'expedition-npc-resident',post:[386,695]},
   {id:'chen',name:'陈川',job:'工位值班',asset:'expedition-npc-clerk',post:[318,788]},
   {id:'zhou',name:'周遥',job:'巡查公告',asset:'expedition-npc-resident',post:[431,732]},
   {id:'yan',name:'江岩',job:'核对回收',asset:'expedition-npc-clerk',post:[410,695]}
 ];
 const candidates=new Map(applicants.map(a=>[a.id,a]));
 const beds=['右上铺','左下铺','右下铺'];
 const capacity=level=>Math.min(3,level);
 function normalize(data,level){
   const minute=Number.isFinite(data?.minute)&&data.minute>=0&&data.minute<1e9?data.minute:405;
   const roster=Array.isArray(data?.roster)?data.roster:[];
   const seen=new Set();
   return {minute,revision:Number.isSafeInteger(data?.revision)&&data.revision>0?data.revision:0,roster:beds.map((_,i)=>{
     const id=roster[i];
     if(i>=capacity(level)||!candidates.has(id)||seen.has(id))return null;
     seen.add(id);return id;
   })};
 }
 function clock(minute){
   const pad=n=>String(Math.floor(n)).padStart(2,'0');
   return '第 '+(Math.floor(minute/1440)+1)+' 天　'+pad(minute/60%24)+':'+pad(minute%60);
 }
 function change(state,command,id){
   const next=normalize(state.life,state.baseLevel),slots=next.roster;
   if(command==='admit'){
     const bed=slots.indexOf(null);
     if(!candidates.has(id)||slots.includes(id)||bed<0||bed>=capacity(state.baseLevel))return null;
     slots[bed]=id;
   }else if(command==='leave'){
     if(!candidates.has(id)||!slots.includes(id))return null;
     slots[slots.indexOf(id)]=null;
   }else if(command==='sit')next.minute+=30;
   else if(command==='nap')next.minute+=120;
   else if(command==='sleep')next.minute+=((405-next.minute%1440+1440)%1440||1440);
   else return null;
   return next;
 }
 function walk(layer,path,t,action){
   const distance=path.slice(1).map(([x,z],i)=>Math.hypot(x-path[i][0],z-path[i][1]));
   let left=t*distance.reduce((a,b)=>a+b,0);
   for(let i=0;i<distance.length;i++){
     if(left<=distance[i]||i===distance.length-1){
       const [x,z]=path[i],dx=path[i+1][0]-x,dz=path[i+1][1]-z;
       return {layer,action,x:x+dx*left/distance[i],z:z+dz*left/distance[i],angle:Math.atan2(dz,dx),moving:true};
     }
     left-=distance[i];
   }
 }
 function location(person,slot,time){
   const t=time%1440-slot*15,side=slot===1?-1:1;
   const routes=global.B1Routes;
   const seat=routes.archive.meals[slot];
   const hall=[seat,...routes.archive.hall];
   const lobby=routes.lift.archive;
   function passage(elapsed,up){
     const t=up?elapsed:10-elapsed,archive=t<5;
     const path=archive?hall:lobby;
     const u=(t-(archive?0:5))/5;
     return {...walk('B1',up?path:[...path].reverse(),up?u:1-u,up?'前往升降井':'返回起居舱'),zone:archive?'archive':'lift'};
   }
   const road=[[238,734],[238,749],[person.post[0],749],person.post];
   const stop=(layer,[x,z],action,angle=-Math.PI/2)=>({layer,x,z,action,angle});
   const commute=(m,up)=>{
     if(m<(up?10:9))return up?passage(m,true):walk('G',road.reverse(),m/9,'返回升降井');
     if(m<(up?13:12))return {layer:'lift',action:up?'上行':'下行',progress:(m-(up?10:9))/3};
     return up?walk('G',road,(m-13)/9,'前往工位'):passage(m-12,false);
   };
   if(t<360||t>=1320)return {...stop('B1',routes.archive.beds[slot],'睡眠'),sleep:true,height:slot===0?1.99:.95,side};
   if(t<420)return stop('B1',seat,'早餐');
   if(t<442)return commute(t-420,true);
   if(t<720)return stop('G',person.post,person.job,person.post[1]>760?Math.PI/2:-Math.PI/2);
   if(t<742)return commute(t-720,false);
   if(t<780)return stop('B1',seat,'午餐');
   if(t<802)return commute(t-780,true);
   if(t<1080)return stop('G',person.post,person.job,person.post[1]>760?Math.PI/2:-Math.PI/2);
   if(t<1102)return commute(t-1080,false);
   return stop('B1',seat,t<1160?'晚餐':'自由活动');
 }
 function residents(life){
   const rows=[];
   life.roster.forEach((id,slot)=>{
     const person=candidates.get(id);
     if(person)rows.push({...person,slot,...location(person,slot,life.minute)});
   });
   return rows;
 }
 // Rigs share source meshes and textures, never skeletons or animation mixers.
 function view(T,parent,create,layer,scale,zone){
   const pool=new Map();
   function drop(rig){
     rig.root.removeFromParent();rig.mixer?.stopAllAction();rig.mixer?.uncacheRoot(rig.root);
     const skeletons=new Set();rig.root.traverse(o=>{if(o.skeleton)skeletons.add(o.skeleton)});
     skeletons.forEach(s=>s.dispose());
   }
   function sync(rows,dt,visible=true){
     for(const [id,rig] of pool)if(!rows.some(row=>row.id===id)){drop(rig);pool.delete(id)}
     for(const row of rows){
       let rig=pool.get(row.id);
       if(row.layer!==layer||!visible||(zone&&(row.zone||'archive')!==zone)){if(rig)rig.root.visible=false;continue}
       if(!rig){
         rig=create(row);rig.root.name='lodger:'+row.id;
         rig.root.scale.setScalar(layer==='G'?global.SceneScale.metre:1);
         parent.add(rig.root);pool.set(row.id,rig);
         rig.idleAction?.play();
       }
       const o=rig.root;o.visible=true;
       o.position.set(row.x*scale,row.height||.01,row.z*scale);
       if(row.sleep){
         o.rotation.set(row.side*Math.PI/2,row.side*Math.PI/2,0,'XYZ');
         o.position.z-=row.side*.88;
       }else o.rotation.set(0,-row.angle,0);
       rig.idleAction?.setEffectiveWeight(row.moving?0:1);
       rig.moveAction?.setEffectiveWeight(row.moving?1:0);
       if(row.sleep){
         if(rig.moveAction)rig.moveAction.setEffectiveWeight(0);
         if(rig.idleAction)rig.idleAction.time=0;
       }
       rig.mixer?.update(row.sleep?0:dt);
     }
   }
   return {sync,dispose(){pool.forEach(drop);pool.clear()}};
 }
 global.ExpeditionLife=Object.freeze({applicants,beds,capacity,normalize,clock,change,residents,view});
})(globalThis);


