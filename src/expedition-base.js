// The same module list drives placement, construction checks and Blender's export manifest.
// Footprints are in world units (15 per metre). Only heights use metres.
(function (global) {
  'use strict';
  const levels = [null,
    {name:'应急避难所', detail:'地面升降井与物资前院。地下开放起居侧翼、指挥中心和中控机房。'},
    {name:'常驻地堡', detail:'地面增建通风控制站与仓库。档案区开放物资台账。'},
    {name:'后勤地堡', detail:'地面启用维修棚和水电设施。地下工坊可批量制作。'},
    {name:'自持型地堡', detail:'地面净化、循环水和光伏设施启用。地下开放水处理与应急区。'}
  ];
  const valid = level => Number.isInteger(level) && level >= 1 && level < levels.length;
  const modules = [];
  function part(key, name, from, x, y, w, h, height, parts = [[0,0,w,h]], until = 4) {
    const bodies = parts.map(([dx,dy,width,depth,z], i) => ({
      x:x+dx, y:y+dy, footprint:{w:width,h:depth}, angle:0, r:Math.max(width,depth)/2,
      type:'building', ghost:true, hp:999, height:z ?? height, tag:'home-'+key+'-'+i
    }));
    modules.push({key, name, from, until, x,y,w,h,height,bodies});
  }
  part('Lift','地堡升降井',1,238,708,50,36,2.95);
  // Four posts measured on the fitted 6.5 m canopy. The central deck stays walkable.
  part('Canvas','木撑布篷',1,193,518,98,60,4.60,[
    [-45,-26,5,6],[45,-26,5,6],[-45,26,5,6],[45,26,5,6]
  ],1);
  part('Stock','临时货场',1,424,505,107,61,2.25,[[0,0,107,61]],1);
  part('Rack','分类料架',1,324,858,62,17,1.75);
  part('Hall','通风控制站',2,200,505,210,150,5.8);
  part('Depot','仓库',2,453,466,240,150,6.4);
  part('Booth','值守亭',2,464,629,42,43,3.2);
  part('WallN','北院墙',2,293,315,540,5,1.75);
  part('WallW','西北院墙',2,24,475,5,315,1.75);
  part('WallS','南院墙',2,292,1056,540,5,1.75);
  part('Garage','维修棚',3,195,968,264,158,5.6,[
    [0,68,264,22,2.4],[-127,0,8,140],[127,0,8,140],
    [-127,-74,8,8],[0,-74,8,8],[127,-74,8,8],[0,54,8,8]
  ]);
  part('Salvage','回收场',3,483,972,144,124,2.25,[
    [0,40,144,44,1.5],[-60,-18,24,72,2.25],[60,-18,24,72,1.35]
  ]);
  part('Power','供电间',3,58,476,54,77,3.6);
  part('Tank','低架储水箱',3,59,585,54,63,3.8);
  part('Carport','停车雨棚',3,81,749,92,178,4.2,[
    [-42,0,6,176], [42,-84,6,8],[42,84,6,8]
  ]);
  part('Intake','空气净化站',4,175,369,180,89,4.8);
  part('Pump','循环水站',4,389,354,125,63,3.65);
  part('Garden','育苗圃',4,514,354,86,61,1.4,[[0,0,86,61,1.1]]);
  part('Solar','屋顶光伏',4,453,466,210,130,6.9,[]);
  const board = modules[0];
  const sites = level => modules.filter(m=>m.from<=level && m.until>=level);
  const bodies = level => sites(level).flatMap(m=>m.bodies);
  function report(state, first, second, outer) {
    const done = new Set([...state.picked, ...state.dismantled]);
    const count = list => new Set(list.filter(s=>done.has(s.id)).map(s=>s.id)).size;
    const visited = new Set(state.visitedRegions);
    const seen = new Set(state.explored);
    const districts = outer.layouts.filter(r=>visited.has(r.id));
    const level = state.baseLevel;
    const goals = [
      {label:'首趟物资', value:count(first), need:3},
      {label:'东岸物资', value:count(second), need:2},
      {label:'外围物资', value:count(outer.sites), need:level>=3?6:2},
      {label:'到访外围地区', value:districts.length, need:3}
    ].slice(0,[0,1,3,4,4][level]);
    const carried = new Set(state.inventory), dismantled = new Set(state.dismantled);
    const regions = new Map(outer.layouts.map(r=>[r.id,r.name]));
    const known = [...first,...(state.trip ? second:[]),...outer.sites].filter(s=>
      done.has(s.id) || carried.has(s.id) || !s.region ||
      (visited.has(s.region) && seen.has(Math.floor(s.x/200)+','+Math.floor(s.y/200)))
    ).map(s=>({...s,source:regions.get(s.region) || (first.includes(s)?'首趟':'东岸'),
      status:dismantled.has(s.id)?'已拆解':done.has(s.id)?'已入库':carried.has(s.id)?'背包中':'待回收'}));
    return {level, current:levels[level], next:levels[level+1], goals, known,
      regions: districts.map(r=>({id:r.id,name:r.name,done:count(r.crates)})),
      ready:level<4 && goals.every(g=>g.value>=g.need)};
  }
  function obstruction(level, actors) {
    const bc=global.BattleCollision;
    for (const part of sites(level).filter(m=>m.from===level)) {
      for (const actor of actors) {
        if (!actor || actor.dead || actor.hp===0) continue;
        const shape=bc.shape(actor, actor.r || 11);
        if (part.bodies.some(c=>bc.overlaps(shape,bc.shape(c)))) {
          return {name:part.name,x:Math.round(actor.x),y:Math.round(actor.y)};
        }
      }
    }
    return null;
  }
  // Restrict cold-load correction to the home compound. Never relocate a valid position.
  function restore(player, solids, vehicles) {
    const bc=global.BattleCollision;
    if (!bc || player.x<0 || player.x>935 || player.y<285 || player.y>1090) return;
    const shapes=solids.concat(vehicles).filter(c=>c.hp!==0&&!c.dead).map(c=>bc.shape(c));
    const free=p=>shapes.every(c=>bc.clearance(p,c)>=(player.r||14));
    if (free(player)) return;
    for (let r=2; r<=162; r+=2) {
      for(let k=0;k<48;k++){
        const a=k*Math.PI/24;
        const p={x:player.x+r*Math.cos(a),y:player.y+r*Math.sin(a)};
        if (p.x>=15 && free(p)) { Object.assign(player,p); return; }
      }
    }
    Object.assign(player,{x:360,y:760});
  }
  global.ExpeditionBase=Object.freeze({levels,valid,board,modules,sites,bodies,report,obstruction,restore});
})(globalThis);
