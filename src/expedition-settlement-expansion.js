(function(g){
'use strict';
const KINDS=['village','town','city','factory','shop','outpost','wetland','usbase','sovietbase','infection'];
const LIMIT=12400,WIDTH=42;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const ov=(a,b,p=0)=>a.x0<b.x1+p&&a.x1>b.x0-p&&a.y0<b.y1+p&&a.y1>b.y0-p;
const inside=(p,a,pad=0)=>p.x>=a.x0-pad&&p.x<=a.x1+pad&&p.y>=a.y0-pad&&p.y<=a.y1+pad;
function clip(a,b,r,p=0){
 let s=0,e=1;
 for(const [a0,v,lo,hi] of [[a.x,b.x-a.x,r.x0-p,r.x1+p],[a.y,b.y-a.y,r.y0-p,r.y1+p]]){
  if(!v){if(a0<lo||a0>hi)return null;continue;}
  const t=(lo-a0)/v,u=(hi-a0)/v;s=Math.max(s,Math.min(t,u));e=Math.min(e,Math.max(t,u));
  if(e-s<1e-9)return null;
 }
 const at=t=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
 return {from:at(s),to:at(e),startCap:s===0,endCap:e===1};
}
function random(s){return()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return ((t^(t>>>14))>>>0)/4294967296;};}
function wetRelief(seed,x,y) {
 const hash=(ix,iy)=>{
  let h=Math.imul(ix|0,374761393)^Math.imul(iy|0,668265263)^(seed>>>0);
  h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967296;
 };
 const noise=(x,y)=>{
  const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,a=u*u*(3-2*u),b=v*v*(3-2*v);
  const X=hash(i,j)*(1-a)+hash(i+1,j)*a,Y=hash(i,j+1)*(1-a)+hash(i+1,j+1)*a;
  return X*(1-b)+Y*b;
 };
 const pool=noise(x/130,y/130);
 return (pool>.52?-Math.min(1,(pool-.52)/.16)*14:0)+noise(x/60,y/60)*4-2;
}
function rotateTemplate(t,q){
 const rot=(x,y)=>q===0?{x,y}:q===1?{x:-y,y:x}:q===2?{x:-x,y:-y}:{x:y,y:-x};
 const obj=a=>{const p=rot(a.dx,a.dy);return {...a,dx:p.x,dy:p.y,angle:(a.angle||0)+q*Math.PI/2};};
 return {q,rot,t:{...t,halfWidth:q&1?t.halfHeight:t.halfWidth,halfHeight:q&1?t.halfWidth:t.halfHeight,
  members:t.members.map(obj),infectedMarkers:(t.infectedMarkers||[]).map(obj),npcs:t.npcs.map(obj),crates:t.crates.map(obj),
  services:(t.services||[]).map(obj),roads:t.roads.map(r=>({width:r.width,from:rot(r.from.x,r.from.y),to:rot(r.to.x,r.to.y)})),
  shorePath:t.shorePath?.map(p=>rot(p.x,p.y)),shoreForward:rot(0,1)}};
}
function* plan(W,seed,old,legacy,findLegacy){
 const T={...g.ExpeditionOpenSettlementTypes?.templates,...(g.ExpeditionFactionBaseTemplates?.templates||g.ExpeditionFactionBaseTemplates)};
 const entries=[],missing=[],sites=[],areas=[],byId=new Map(),byRoad=new Map(),links=new Map();
 if(!T.wetland||!T.usbase||!T.sovietbase)return null;
 const needed=[];
 for(const kind of KINDS)for(const variant of (kind==='infection'?['infected']:['ordinary','infected'])){
  const found=[...old.connections.values()].find(r=>{
   const p=findLegacy(seed,r.settlementId);
   return ['village','town','city'].includes(kind)&&p?.kind===kind&&p.variant===variant&&(kind!=='city'||p.sizeTier==='campaign');
  });
  if(found)entries.push({kind,variant,siteId:found.settlementId,source:'existing',connected:true});
  else if(T[kind])needed.push({kind,variant,t:T[kind]});
  else missing.push({kind,variant,reason:'template'});
 }
 // Large settlements reserve whole footprints first. Existing sites and all old pavement remain immutable.
 needed.sort((a,b)=>b.t.halfWidth*b.t.halfHeight-a.t.halfWidth*a.t.halfHeight);
 const keep=[{x0:-180,y0:-180,x1:W.CORE_MAP.w+180,y1:W.CORE_MAP.h+180},W.MILITARY_AREA,
  ...W.outerRegionLayouts(seed).map(s=>s.area),...legacy(seed,0,0,LIMIT+2200).map(s=>s.area)];
 const staticAreas=keep.filter(Boolean);
 const anchorMap=new Map();
 for(const [key,segments] of old.byChunk)for(const s of segments){
  if(s.networkRole==='base-spur')continue;
  const x=(s.from.x+s.to.x)/2,y=(s.from.y+s.to.y)/2;
  if(staticAreas.some(a=>inside({x,y},a,32)))continue;
  if(!anchorMap.has(key))anchorMap.set(key,{x,y,roadId:s.parentId||s.id});
 }
 const anchors=[...anchorMap.values()];
 if(!anchors.length)return null;
 const wetCache=new Map();
 const biome=(x,y)=>{
  const c=W.chunkOf(x,y),k=W.chunkKey(c.cx,c.cy);
  if(!wetCache.has(k))wetCache.set(k,W.biomeV2At(seed,c.cx,c.cy));return wetCache.get(k);
 };
 const height=(x,y)=>W.terrainHeight(x,y,seed);
 const dry=(x,y)=>!(x>W.OUTER_RIVER.x0-40&&x<W.OUTER_RIVER.x1+40)&&!['wetland','river'].includes(biome(x,y));
 const blocks=(a,b,boxes,pad=26)=>boxes.some(r=>clip(a,b,r,pad));
 const drySlope=(a,b,boxes)=>{
  if(blocks(a,b,boxes))return false;
  const N=Math.ceil(dist(a,b)/18)||1;let z=height(a.x,a.y);
  for(let j=0;j<=N;j++){
   const x=a.x+(b.x-a.x)*j/N,y=a.y+(b.y-a.y)*j/N,zz=height(x,y);
   if(!dry(x,y)||Math.abs(zz-z)>4.4)return false;
   z=zz;
  }
  return true;
 };
 const isOccupiedRoad=(r)=>{
  for(let cy=W.chunkCoord(r.y0-26);cy<=W.chunkCoord(r.y1+26);cy++)for(let cx=W.chunkCoord(r.x0-26);cx<=W.chunkCoord(r.x1+26);cx++)
   for(const s of old.byChunk.get(W.chunkKey(cx,cy))||[])if(clip(s.from,s.to,r,s.width/2+22))return true;
  return false;
 };
 const tracked=[];
 const dryArea=(r,t,x,y,wetland)=>{
  // Certify the populated interior on dry ground; a wetland site may face a neighbouring pool.
  for(const a of t.members){
   if(wetland&&/^expedition-wetland-ex-wt01(?:-stones)?$/.test(a.asset))continue;
   const h=a.h*7.5,w=a.w*7.5,xx=x+a.dx,yy=y+a.dy,c=Math.cos(a.angle||0),s=Math.sin(a.angle||0);
   const pp=[[-w,-h],[-w,h],[w,-h],[w,h],[0,0]].map(([i,j])=>({x:xx+i*c-j*s,y:yy+i*s+j*c}));
   if(pp.some(p=>!dry(p.x,p.y)))return false;
   const z=pp.map(p=>height(p.x,p.y));
   if(Math.max(...z)-Math.min(...z)>(Math.max(t.halfWidth,t.halfHeight)>700?18:14))return false;
  }
  for(const road of t.roads)if(!drySlope({x:x+road.from.x,y:y+road.from.y},{x:x+road.to.x,y:y+road.to.y},[]))return false;
  return true;
 };
 const pools=[];
 if(needed.some(n=>n.kind==='wetland')){
  // Wetland pools are the same 64-unit centres and relief test used by the actual surface renderer.
  for(let cy=-42;cy<=44;cy++)for(let cx=-42;cx<=44;cx++){
   if(((cx+42)&15)===0)yield;
   const b=W.chunkBounds(cx,cy),px=b.x0+32,py=b.y0+32;
   if(biome(px,py)!=='wetland')continue;
   for(let j=0;j<4;j++)for(let i=0;i<4;i++){
    const x=px+i*64,y=py+j*64;
    if(wetRelief(seed,x,y)<=-9&&!staticAreas.some(a=>inside({x,y},a,94)))pools.push({x,y});
   }
  }
 }
 function shoreFit(t,x,y,p){
  if(!p)return null;
  const dir=t.shoreForward,angle=Math.atan2(-dir.y,-dir.x);
  const start=t.shorePath?.[0]||{x:0,y:0};
  const first={x:x+start.x,y:y+start.y};
  const shoreSafe=(a,b)=>{
   const N=Math.ceil(dist(a,b)/16)||1;
   let z=height(a.x,a.y);
   for(let i=0;i<=N;i++){
    const q={x:a.x+(b.x-a.x)*i/N,y:a.y+(b.y-a.y)*i/N},zz=height(q.x,q.y);
    if(q.x>W.OUTER_RIVER.x0-36&&q.x<W.OUTER_RIVER.x1+36||Math.abs(zz-z)>4.8||staticAreas.some(r=>inside(q,r,20)))return false;
    if(biome(q.x,q.y)==='wetland'){
     const u=Math.floor((q.x-32)/64),v=Math.floor((q.y-32)/64);
     for(let j=v-1;j<=v+2;j++)for(let k=u-1;k<=u+2;k++){
      const px=k*64+32,py=j*64+32;
      if(Math.hypot(q.x-px,q.y-py)<53&&wetRelief(seed,px,py)<=-9&&biome(px,py)==='wetland')return false;
     }
    }
    z=zz;
   }return true;
  };
  for(const offset of [58,72,86,102]){
   const deck={x:p.x-dir.x*offset,y:p.y-dir.y*offset,angle};
   const entry={x:deck.x-dir.x*43,y:deck.y-dir.y*43};
   if(Math.hypot(entry.x-first.x,entry.y-first.y)>590||
    keep.some(r=>inside(deck,r,75))||isOccupiedRoad({x0:deck.x-45,x1:deck.x+45,y0:deck.y-45,y1:deck.y+45}))continue;
   const legs=[
    [first,{x:first.x,y:entry.y},entry],
    [first,{x:entry.x,y:first.y},entry],
   ];
   const steps=legs.find(w=>w.slice(1).every((p,i)=>dist(p,w[i])<2||shoreSafe(w[i],p)));
   if(steps)return {x:p.x,y:p.y,deck,entry,path:steps.filter((q,i)=>i===0||dist(q,steps[i-1])>=2)};
  }
  return null;
 }
 function create(kind,variant,t,x,y,water){
  const id='os4:'+seed+':'+kind+':'+variant, infected=variant==='infected';
  const name=(infected&&kind!=='infection'?'感染·':'')+t.name;
  const chunk=W.chunkOf(x,y), members=[];
  for(const [a,npc] of [...t.members.map(x=>[x,false]),...(infected?(t.infectedMarkers||[]).map(x=>[x,false]):[]),...t.npcs.map(x=>[x,true])]){
   const floatable=water?.deck&&/^expedition-wetland-ex-wt01(?:-stones)?$/.test(a.asset);
   const px=floatable?water.deck.x:x+a.dx,py=floatable?water.deck.y:y+a.dy,p=W.chunkOf(px,py),w=a.w||.9,h=a.h||.5;
   members.push({id:id+'/'+a.slot,asset:npc&&infected?'expedition-infected':a.asset,x:px,y:py,z:height(px,py),
    angle:floatable?water.deck.angle:a.angle||0,scale:a.scale||1,lift:a.lift||0,chunk:W.chunkKey(p.cx,p.cy),cover:a.blocked===false?null:{w,h},
    ...(floatable?{waterCompatible:true,protectedPool:{x:water.x,y:water.y}}:{}),
    box:{w:w*15,h:h*15},radius:Math.hypot(w,h)*7.5,part:a.part||null,
    faction:infected?undefined:a.faction,generated:true,region:id,regionName:name});
  }
  const point=m=>({id:id+'/'+m.slot,x:x+m.dx,y:y+m.dy,region:id,name});
  const roads=t.roads.map(r=>({width:r.width,from:{x:x+r.from.x,y:y+r.from.y},to:{x:x+r.to.x,y:y+r.to.y}}));
  const deck=water?.deck;
  const services=infected?[]:(t.services||[]).map(m=>({...((deck&&m.kind==='observe')?{...point(m),x:deck.x,y:deck.y}:point(m)),service:m.kind}));
  const shorePath=water?.path||t.shorePath?.map(p=>({x:p.x+x,y:p.y+y}));
  const area={x0:x-t.halfWidth,x1:x+t.halfWidth,y0:y-t.halfHeight,y1:y+t.halfHeight};
  if(deck){area.x0=Math.min(area.x0,deck.x-70);area.x1=Math.max(area.x1,deck.x+70);area.y0=Math.min(area.y0,deck.y-70);area.y1=Math.max(area.y1,deck.y+70);}
  return {id,kind,variant,name,x,y,chunk:[chunk.cx,chunk.cy],area,
   members,roads,services,station:services[0]||null,crates:t.crates.map(m=>({...point(m),name:name+'物资箱'})),water,biome:biome(x,y),
   shorePath,sizeTier:['city','usbase','sovietbase'].includes(kind)?'campaign':'local'};
 }
 function publish(site,points,anchor){
  for(let i=1;i<points.length;i++){
   const a=points[i-1],b=points[i],pid='os4-join:'+site.id+':'+i;
   tracked.push({from:a,to:b});
   for(let cy=W.chunkCoord(Math.min(a.y,b.y));cy<=W.chunkCoord(Math.max(a.y,b.y));cy++)
    for(let cx=W.chunkCoord(Math.min(a.x,b.x));cx<=W.chunkCoord(Math.max(a.x,b.x));cx++){
     const key=W.chunkKey(cx,cy),part=clip(a,b,W.chunkBounds(cx,cy));if(!part)continue;
     if(!byRoad.has(key))byRoad.set(key,[]);
     byRoad.get(key).push({id:pid+'@'+key,parentId:pid,...part,originalFrom:a,originalTo:b,width:WIDTH,kind:'settlement-connector',settlementId:site.id});
    }
  }
  links.set(site.id,{settlementId:site.id,from:points[0],target:{...anchor,kind:'existing-connector-road'},points,width:WIDTH});
 }
 for(const {kind,variant,t} of needed){
  const rng=random(W.hashText('typed-sites-v1|'+seed+'|'+kind+'|'+variant));
  const ranked=anchors.map(a=>({a,k:dist(a,{x:360,y:760})*(.72+.58*rng())})).sort((a,b)=>a.k-b.k).map(a=>a.a);
  let done=false,count=0;const failed={bounds:0,protected:0,road:0,slope:0,noAnchor:0,noPath:0,pools:0};
  const test=(x,y,water=null,template=t)=>{
   const t=template;
   const r={x0:x-t.halfWidth,x1:x+t.halfWidth,y0:y-t.halfHeight,y1:y+t.halfHeight};
   if(Math.max(Math.abs(r.x0),Math.abs(r.x1),Math.abs(r.y0),Math.abs(r.y1))>LIMIT||!dry(x,y)){failed.bounds++;return false;}
   if(keep.some(a=>ov(a,r,130))){failed.protected++;return false;}
   if(isOccupiedRoad(r)||tracked.some(l=>clip(l.from,l.to,r,48))){failed.road++;return false;}
   if(!dryArea(r,t,x,y,kind==='wetland')){failed.slope++;return false;}
   if(kind==='wetland'){water=shoreFit(t,x,y,water);if(!water){failed.shore=(failed.shore||0)+1;return false;}}
   const ends=t.roads.flatMap(r=>[r.from,r.to]).map(p=>({x:p.x+x,y:p.y+y})).filter(p=>kind!=='wetland'||((p.x-x)*t.shoreForward.x+(p.y-y)*t.shoreForward.y)<Math.max(10,(t.shoreForward.x?t.halfWidth:t.halfHeight)-28));
   const options=[];
   for(const endpoint of ends){
    if(Math.min(Math.abs(endpoint.x-r.x0),Math.abs(endpoint.x-r.x1),Math.abs(endpoint.y-r.y0),Math.abs(endpoint.y-r.y1))>45)continue;
    for(const a of ranked){
     const d=dist(endpoint,a);if(d<3100&&!inside(a,r,65))options.push({endpoint,a,d});
    }
   }
   if(!options.length)failed.noAnchor++;
   options.sort((a,b)=>a.d-b.d);
   for(const {endpoint,a} of options.slice(0,22)){
    const outward={x:endpoint.x,y:endpoint.y};
    if(endpoint.x-r.x0<45)outward.x=r.x0-50;
    else if(r.x1-endpoint.x<45)outward.x=r.x1+50;
    else if(endpoint.y-r.y0<45)outward.y=r.y0-50;
    else if(r.y1-endpoint.y<45)outward.y=r.y1+50;
    if(!drySlope(endpoint,outward,keep))continue;
    const barriers=keep.concat(r);
    const ways=[[outward,a],[outward,{x:outward.x,y:a.y},a],[outward,{x:a.x,y:outward.y},a]];
    const points=ways.find(w=>w.slice(1).every((b,i)=>dist(w[i],b)<2||drySlope(w[i],b,barriers)));
    if(!points)continue;
    const s=create(kind,variant,t,x,y,water);publish(s,[endpoint,...points],a);keep.push(s.area);sites.push(s);byId.set(s.id,s);
    entries.push({kind,variant,siteId:s.id,source:'os4',connected:true});return true;
   }
   failed.noPath++;return false;
  };
  if(kind==='wetland'){
   const transforms=[0,1,2,3].map(q=>rotateTemplate(t,q));
   // Prioritize actual shoreline rather than scanning many pools deep in the same marsh.
   const order=pools.flatMap(p=>transforms.flatMap(a=>{
     const dir=a.t.shoreForward;
     if(!dry(p.x-dir.x*420,p.y-dir.y*420))return [];
     return [{p,a,k:dist(p,{x:360,y:760})*(.70+.6*rng())}];
   })).sort((a,b)=>a.k-b.k);
   for(const {p,a} of order){
    failed.pools++;if(++count%2===0)yield;
    for(const dx of [-90,0,90])for(const gap of [38,76,114,158,220,282]){
     if(done)break;const delta=a.rot(dx,-t.halfHeight-gap);
     done=test(p.x+delta.x,p.y+delta.y,p,a.t);
    }
    if(done||count>680)break;
   }
  }else{
   const large=Math.max(t.halfWidth,t.halfHeight)>700;
   const rotations=large?[0,1,2,3].map(q=>rotateTemplate(t,q).t):[t];
   const spread=ranked.map((a,i)=>({a,i,k:large?(rng()+i/ranked.length*.34):i})).sort((a,b)=>a.k-b.k);
   for(const {a} of spread.slice(0,large?840:380)){
    if(++count%2===0)yield;
    const phase=Math.floor(rng()*16);
    for(let j=0;j<(large?15:8)&&!done;j++){
     const rad=(Math.max(t.halfWidth,t.halfHeight)+270)+(large?1100*(j%3):((j&2)?440:0))+rng()*490;
     const angle=(phase+2*j)*Math.PI/8;
     const x=Math.round(a.x+rad*Math.cos(angle)),y=Math.round(a.y+rad*Math.sin(angle));
     if(test(x,y,null,rotations[large?((phase+j)&3):0]))done=true;
    }
    if(done)break;
   }
  }
  if(!done)missing.push({kind,variant,reason:'no-safe-roadside-site-in-window',failed});
 }
 return {entries,missing,sites,byId,byRoad,links,addedCount:sites.length};
}
g.ExpeditionSettlementExpansion=Object.freeze({plan,limit:LIMIT,wetRelief});
})(globalThis);

