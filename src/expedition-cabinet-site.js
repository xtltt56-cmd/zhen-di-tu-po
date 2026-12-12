(function(global){
"use strict";
// Pure additive visual placement. Source layout and saved IDs are never changed.
function fixture(W, seed, clearance={}) {
 const region = W.regionLayout(seed, 'factory');
 const workshop = region?.members.find(x => x.id === 'factory-workshop');
 if (!workshop) return [];
 const box={w:21,h:11.7}, margin=13;
 const area=region.area, roads=[];
 for(let cy=region.chunk[1]-1;cy<=region.chunk[1]+1;cy++)for(let cx=region.chunk[0]-1;cx<=region.chunk[0]+1;cx++){
   const r=W.generateChunk(seed,cx,cy).roads;
   roads.push(r.horizontal,r.vertical);
 }
 const protectedAreas=[
   ...W.outerOccupancy(seed).filter(o=>o.region==='factory'),
   {id:'factory-workbench-front',x:region.station.x,y:region.station.y,box:{w:74,h:74}},
   ...(Array.isArray(clearance.extraZones)?clearance.extraZones:[])
 ];
 const axisEdge=(a,b)=>Math.max(Math.abs(a.x-b.x)-(a.box.w+b.box.w)/2,Math.abs(a.y-b.y)-(a.box.h+b.box.h)/2);
 const placements=[], extraCache=new Map();
 for(let dx=-190;dx<=190;dx+=4)for(let dy=-148;dy<=148;dy+=4){
   if(Math.abs(dx)<50||Math.abs(dy)<12)continue;
   const slot={x:workshop.x+dx,y:workshop.y+dy,box};
   if(slot.x<area.x0+35||slot.x>area.x1-35||slot.y<area.y0+35||slot.y>area.y1-35)continue;
   const edges=protectedAreas.map(o=>axisEdge(slot,o));
   const minEdge=Math.min(...edges);
   if(minEdge<margin)continue;
   const roadDistance=W.boxRoadDistance(box,slot.x,slot.y,roads);
   if(roadDistance<46)continue;
   const c=W.chunkOf(slot.x,slot.y);
   const bounds=W.chunkBounds(c.cx,c.cy);
   const inset=6;
   if(slot.x-box.w/2<bounds.x0+inset||slot.x+box.w/2>bounds.x1-inset||
      slot.y-box.h/2<bounds.y0+inset||slot.y+box.h/2>bounds.y1-inset)continue;
   const key=W.chunkKey(c.cx,c.cy);
   if(!extraCache.has(key))extraCache.set(key,W.generateChunkExtras(seed,c.cx,c.cy));
   const extras=extraCache.get(key);
   if(extras.some(o=>Number.isFinite(o.x)&&Number.isFinite(o.y)&&Math.hypot(slot.x-o.x,slot.y-o.y)<23))continue;
   const samples=[[-1,-1],[-1,1],[1,-1],[1,1],[0,0]].map(([u,v])=>W.terrainHeight(slot.x+box.w*u/2,slot.y+box.h*v/2,seed));
   const grade=Math.max(...samples)-Math.min(...samples);
   if(!Number.isFinite(grade)||grade>1.5)continue;
   placements.push({id:'factory-utility-cabinet',asset:'expedition-factory-utility-cabinet',x:slot.x,y:slot.y,
     angle:0,scale:1,z:samples[4],chunk:W.chunkKey(c.cx,c.cy),box,roadDistance,minEdge,grade,
     passable:true, collision:null, mode:'visual-only', score:Math.hypot(dx,dy)+grade*6});
 }
 return placements.sort((a,b)=>a.score-b.score||a.x-b.x||a.y-b.y);
}

function height(W,x,y,vertex) {
 const q=W.chunkOf(x,y), k=W.chunkBounds(q.cx,q.cy), step=W.CHUNK_SIZE/24;
 const a=(x-k.x0)/step,b=(y-k.y0)/step;
 const i=Math.min(23,Math.floor(a)),j=Math.min(23,Math.floor(b)),u=a-i,v=b-j;
 const px=k.x0+i*step,py=k.y0+j*step;
 const ll=Math.fround(vertex(px,py)),lr=Math.fround(vertex(px+step,py)),
       ul=Math.fround(vertex(px,py+step)),ur=Math.fround(vertex(px+step,py+step));
 return u+v<=1?ll+(lr-ll)*u+(ul-ll)*v:ur+(ul-ur)*(1-u)+(lr-ur)*(1-v);
}
function footprint(W,c,vertex) {
 const x0=c.x-c.box.w/2,x1=c.x+c.box.w/2,y0=c.y-c.box.h/2,y1=c.y+c.box.h/2;
 const step=W.CHUNK_SIZE/24, coords=new Map();
 const add=(x,y)=>{if(x>=x0&&x<=x1&&y>=y0&&y<=y1)coords.set(x+','+y,[x,y]);};
 for(const x of [x0,x1])for(const y of [y0,y1])add(x,y);
 for(let i=Math.floor(x0/step);i<=Math.floor(x1/step);i++){
  for(let j=Math.floor(y0/step);j<=Math.floor(y1/step);j++){
   const px=i*step,qx=(i+1)*step,py=j*step,qy=(j+1)*step;
   for(const x of [px,qx])for(const y of [py,qy,y0,y1])add(x,y);
   for(const y of [py,qy])for(const x of [x0,x1])add(x,y);
   for(const x of [x0,x1])if(x>=px&&x<=qx)add(x,py+(qx-x));
   for(const y of [y0,y1])if(y>=py&&y<=qy)add(px+(qy-y),y);
  }
 }
 // A linear triangle clipped by a rectangle reaches each extremum at a vertex.
 return [...coords.values()].map(([x,y])=>height(W,x,y,vertex));
}

function shortlist(W,seed,vertex){
 const options=[];
 for(const c of fixture(W,seed)){
  if(options.length&&options[0].chunk!==c.chunk) continue;
  const points=footprint(W,c,vertex),low=Math.min(...points),high=Math.max(...points);
  if(Number.isFinite(high)&&high-low<=.085) options.push({...c,landAt:high});
  if(options.length>=24) break;
 }
 return options;
}
function clear(cabinet,covers){
 return !covers.some(c=>{
  if(!c||!Number.isFinite(c.x)||!Number.isFinite(c.y))return false;
  if(!(c.angle||0)&&c.footprint?.w>0&&c.footprint?.h>0){
   const signedX=Math.abs(c.x-cabinet.x)-(c.footprint.w+cabinet.box.w)/2;
   const signedY=Math.abs(c.y-cabinet.y)-(c.footprint.h+cabinet.box.h)/2;
   return Math.hypot(Math.max(0,signedX),Math.max(0,signedY))<.75;
  }
  const r=Math.max(c.r||0,Math.hypot(c.footprint?.w||0,c.footprint?.h||0)/2);
  const dx=Math.max(0,Math.abs(c.x-cabinet.x)-cabinet.box.w/2);
  const dy=Math.max(0,Math.abs(c.y-cabinet.y)-cabinet.box.h/2);
  return Math.hypot(dx,dy)<r+.75;
 });
}
global.ExpeditionCabinetSite=Object.freeze({shortlist,clear,find:(...args)=>shortlist(...args)[0]??null});
})(globalThis);
