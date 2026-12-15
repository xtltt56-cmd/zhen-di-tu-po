// Optional staged-village integration. No world edits, no save writes, no seed-specific fixes.
(function (root) {
  'use strict';
  const RADIUS = 14, MARGIN = 18, STEP = 32, MAX_MOVE = 80;
  const banned = new Set(['river','riverbank','wetland']);
  const finitePair = xy => Array.isArray(xy) && xy.length === 2 && xy.every(Number.isFinite);
  const boxOf = o => {
    const { x0, x1, y0, y1 } = o.footprint;
    return { id:o.id, x:(x0+x1)/2, y:(y0+y1)/2, box:{w:x1-x0,h:y1-y0} };
  };
  const headings = p => Array.from({ length:8 }, (_,i) => ({
    x:p.x+STEP*Math.cos(i*Math.PI/4), y:p.y+STEP*Math.sin(i*Math.PI/4)
  }));
  function create(seed, sites, world, C) {
    const cells = new Map(), byId = new Map();
    const register = (object, kind, dist) => {
      for(let cy=world.chunkCoord(object.y-dist);cy<=world.chunkCoord(object.y+dist);cy++)
        for(let cx=world.chunkCoord(object.x-dist);cx<=world.chunkCoord(object.x+dist);cx++) {
          const key=world.chunkKey(cx,cy);
          if(!cells.has(key)) cells.set(key,{anchors:[],footprints:[]});
          cells.get(key)[kind].push(object);
        }
    };
    for (const site of sites) {
      if (site?.kind!=='village' || site.variant!=='ordinary' || !Array.isArray(site.macro) ||
          site.id!=='os1:'+(seed>>>0)+':'+site.macro.join(',')) continue;
      const p = site.points.find(t => t.slot==='dispatch' && t.id===site.id+'/dispatch' &&
        t.openCivilianServices===true && t.alive!==false && finitePair(t.at));
      if(!p) continue;
      if(byId.has(p.id)) throw Error('Duplicate staged service '+p.id);
      const boxes = [...site.objects,...site.vehicles].map(boxOf);
      if(!boxes.length || boxes.some(t=>![t.x,t.y,t.box.w,t.box.h].every(Number.isFinite) ||
          t.box.w<=0 || t.box.h<=0)) throw Error('Missing staged footprint '+p.id);
      const point = {id:p.id,x:p.at[0],y:p.at[1]}, ends = headings(point);
      const anchor = {point,ends,boxes};
      byId.set(p.id,anchor);
      register(anchor.point,'anchors',STEP+RADIUS+MAX_MOVE+42);
      for(const item of boxes) register(item,'footprints',Math.max(220,Math.max(item.box.w,item.box.h)/2+80));
    }
    const collides = (a,b,s) => Number.isFinite(C.segmentContact(a,b,s,RADIUS));
    const dry = p => {
      const {cx,cy}=world.chunkOf(p.x,p.y);
      return !banned.has(world.biomeV2At(seed,cx,cy));
    };
    function beginChunk(currentSeed,cx,cy) {
      if(currentSeed!==seed) return null;
      const cell=cells.get(world.chunkKey(cx,cy));
      if(!cell) return null;
      const pending=[],bounds=world.chunkBounds(cx,cy);
      function defer(object,slot,body,wide,draw) {
        // Only additional natural props. Never touch contracts, missing-model proxies or resources.
        if(!cell.anchors.length || !body || !slot || !['low-tree','hedge'].includes(object.kind) ||
            object.pickup || object.resource || object.interactive || object.destructible ||
            !object.blocks || !Number.isFinite(wide) || wide<=0) return false;
        const shape=C.shape(body);
        if(!cell.anchors.some(p=>C.clearance(p,shape)<MARGIN)) return false;
        pending.push({object,slot,body,wide,draw});
        return true;
      }
      function flush(placed,covers,accept) {
        // The original seat remains reserved until all unrelated native seats are fixed.
        // Commit the mesh and collider together, or redraw in place and fail the service gate.
        for (const {object,slot,body,wide,draw} of pending) {
          const radius=slot.r, old=C.shape(body);
          const margin=Math.max(12,old.w+2,old.h+2,wide);
          let best=null;
          for(let ring=1; ring<=4; ring++) for(let i=0;i<8;i++) {
            const angle=i*Math.PI/4+(ring>1 ? Math.PI/8 : 0), shift=ring*wide*1.15;
            const x=object.x+Math.cos(angle)*shift,y=object.y+Math.sin(angle)*shift;
            const distance=Math.hypot(x-body.x,y-body.y);
            if(distance>MAX_MOVE || (best && distance>=best.distance) ||
               x<bounds.x0+margin || y<bounds.y0+margin || x>bounds.x1-margin || y>bounds.y1-margin ||
               !accept(x,y) || !dry({x,y})) continue;
            if(placed.some(t=>t!==slot && (t.box ?
              Math.abs(t.x-x)<t.box.w/2+wide && Math.abs(t.y-y)<t.box.h/2+wide :
              Math.hypot(t.x-x,t.y-y)<(t.r+radius)*.82))) continue;
            const next = {...old,x,y};
            if(covers.some(t=>t!==body && C.overlaps(next,C.shape(t)))) continue;
            if(cell.anchors.some(p=> C.clearance(p,next)<MARGIN ||
              byId.get(p.id).ends.some(q=>collides(p,q,next)))) continue;
            best={x,y,distance};
          }
          if(best) {
            slot.x=body.x=best.x;
            slot.y=body.y=best.y;
          }
          draw(body.x,body.y);
        }
        pending.length=0;
      }
      return {footprints:cell.footprints,defer,flush};
    }
    // Call only after all 3x3 final chunk records have been built. Consumer must not
    // open a service before this check; validate any longer road route separately.
    function inspect(id, records) {
      const anchor=byId.get(id);
      if(!anchor) return {ok:false,reason:'not-active'};
      const {point:p,ends,boxes}=anchor, {cx,cy}=world.chunkOf(p.x,p.y);
      const shapes=boxes.map(t=>C.shape({...t,footprint:t.box}));
      for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
        const chunk=records.get(world.chunkKey(cx+i,cy+j));
        if(!Array.isArray(chunk?.covers)) return {ok:false,reason:'missing-neighbour'};
        for(const t of chunk.covers) shapes.push(C.shape(t));
      }
      const clearance=Math.min(...shapes.map(s=>C.clearance(p,s)));
      if(!Number.isFinite(clearance) || clearance<MARGIN || !dry(p))
        return {ok:false,reason:'blocked-anchor',clearance,exits:[]};
      const exits=[];
      for(const [i,q] of ends.entries()) {
        const m={x:(p.x+q.x)/2,y:(p.y+q.y)/2};
        if(!dry(m)||!dry(q)||shapes.some(s=>collides(p,q,s))) continue;
        const h=t=>world.terrainHeight(t.x,t.y,seed);
        if(Math.max(Math.abs(h(p)-h(m)),Math.abs(h(m)-h(q))) <= .24*STEP/2) exits.push(i);
      }
      const ok=exits.some(i=>exits.some(j=>Math.min(Math.abs(i-j),8-Math.abs(i-j))>=2));
      return {ok,reason:ok?'clear':'path-confined',clearance,exits};
    }
    return Object.freeze({beginChunk,inspect});
  }
  const api=Object.freeze({create});
  root.ExpeditionVillageServicePlan=api;
})(globalThis);

// Approved meadow villages: compiled from the seed generator and checked in the
// native streamer. Unlisted worlds do not sample candidates during gameplay.
(function (root) {
  'use strict';
  const rows = {"7":[[[-10,10],[-78590,86416],86272,[["shop",-78561,86015,110,88],["house-a",-78127,86037,108,86],["shed",-78590,86490,149.0,96],["house-b",-78078,86546,108,86]]]],"1":[[[-1,7],[-3582,63408],63232,[["shop",-3553,63007,110,88],["house-a",-3119,62997,108,86],["shed",-3582,63482,149.0,96],["house-b",-3150,63506,108,86]]]],"20261205":[[[-6,6],[-45822,54160],54016,[["shop",-45793,53727,110,88],["house-a",-45359,53781,108,86],["shed",-45822,54234,149.0,96],["house-b",-45358,54242,108,86]]]]};
  const assetsBySlot = {
    'shop':'TownInn', 'house-a':'TownHome',
    'house-b':'TownCottage', 'shed':'TownMarket'
  };
  function create(seed,world,C,assets) {
    const data=rows[seed];
    if(!data || !C || !world || world.GENERATOR_VERSION!=='expedition-procgen-2.0.0') return null;
    if(!Object.values(assetsBySlot).every(name=>assets[world.DISTRICT_PARTS?.[name]?.fallback]))return null;
    const index=new Map(), sites=[],dispatch=new Map();
    for(const [macro,at,entry,plots] of data){
      const id='os1:'+seed+':'+macro.join(',');
      const point={id:id+'/dispatch',slot:'dispatch',openCivilianServices:true,at};
      const objects=plots.map(([slot,x,y,w,h])=>({
        id:id+'/'+slot,slot,x,y,w,h,asset:assetsBySlot[slot],
        footprint:{x0:x-w/2,x1:x+w/2,y0:y-h/2,y1:y+h/2}
      }));
      const site={id,macro,points:[point],objects,vehicles:[],kind:'village',variant:'ordinary'};
      sites.push(site);
      for(const o of objects){
        const {cx,cy}=world.chunkOf(o.x,o.y),key=world.chunkKey(cx,cy);
        if(!index.has(key))index.set(key,[]);
        index.get(key).push(o);
        if(o.slot==='shed')dispatch.set(o.id,{id:point.id,x:at[0],y:at[1],roadY:entry});
      }
    }
    const plan=root.ExpeditionVillageServicePlan.create(seed,sites,world,C);
    function mount(key,group,covers,{T,models,districtModel,districtViews,retireDistrict,scale,height}) {
      const slots=index.get(key);
      if(!slots)return [];
      const mounted=[];
      for(const o of slots){
        // Use the same textured town kit, material lifecycle and camera fade as central districts.
        const view=districtModel({id:o.id,part:o.asset,x:o.x,y:o.y,
          angle:o.slot==='shed'||o.slot==='house-b'?Math.PI:0});
        if(!view)continue;
        view.updateMatrixWorld(true);
        const bounds=new T.Box3().setFromObject(view,true);
        const size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());
        const fit=Math.min(o.w*scale/size.x,o.h*scale/size.z);
        if(!Number.isFinite(fit)||fit<=0||Math.min(size.x,size.y,size.z)<=0){
          retireDistrict(o.id);
          continue;
        }
        const w=size.x*fit/scale,h=size.z*fit/scale;
        // A small plinth follows the local relief, not the other way around.
        // Never edit a terrain sample, generated road or neighbouring chunk.
        let lo=Infinity,hi=-Infinity;
        for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
          const z=height(o.x+w*i/4,o.y+h*j/4);
          lo=Math.min(lo,z);hi=Math.max(hi,z);
        }
        const ground=hi+.015,base=lo-.08,x=o.x*scale,z=o.y*scale;
        const foundation=models.box(group,0x676453,x,(base+ground)/2,z,w*scale,ground-base,h*scale);
        foundation.name='village-foundation:'+o.id;
        view.scale.multiplyScalar(fit);
        view.position.set(x-center.x*fit,ground-bounds.min.y*fit,z-center.z*fit);
        view.name='village:'+o.id;
        group.add(view);
        const body={x:o.x,y:o.y,r:Math.hypot(w,h)/2,footprint:{w,h},angle:0,hp:999,
          ghost:true,stream:o.id,type:'building',height:(ground-base+size.y*fit)/(15*scale)};
        const occluder=districtViews.get(o.id);
        occluder.shape=C.shape(body);
        occluder.height=bounds.max.y*fit;
        mounted.push(o.id);
        const station=dispatch.get(o.id);
        if(station){
          // Mint doorstep identifies the service side even when the facade fades.
          const stripe=models.box(group,0x47ba92,x,ground+.02,z-h*scale/2+.09,Math.min(1.6,w*scale*.8),.04,.18);
          stripe.name='village-service:'+station.id;
        }
        covers.push(body);
      }
      return mounted;
    }
    function refresh(groups,covers){
      for(const b of covers){
        const door=dispatch.get(b.stream);
        if(!door)continue;
        delete b.villageService;
        if(!plan.inspect(door.id,groups).ok)continue;
        const front={x:door.x,y:door.roadY};
        if(covers.some(t=>Number.isFinite(C.segmentContact(front,door,C.shape(t),14))))continue;
        b.villageService=door;
      }
    }
    function protectsSpawn(x,y,covers){
      const p={x,y};
      return !sites.some(s=>s.objects.some(o=>Math.abs(o.x-x)<o.w/2+140&&Math.abs(o.y-y)<o.h/2+140)) ||
        !covers.some(b=>C.clearance(p,C.shape(b))<14);
    }
    return {beginChunk:plan.beginChunk,mount,refresh,protectsSpawn};
  }
  root.ExpeditionVillageRegistry=Object.freeze({create});
})(globalThis);
