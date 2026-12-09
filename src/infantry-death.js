(function (global) {
  'use strict';

  // time fraction, displacement in game units, lift in scene units,
  // forward tilt and limb bend in degrees.
  const profiles = {
    bullet: {clip:'DeathBullet',duration:.76,keys:[
      [0,0,0,0,0],[.15,1,0,-15,15],[.39,3,0,28,35],[.76,8,.02,85,13],[1,8,.02,89,7]
    ]},
    vehicle: {clip:'DeathVehicle',duration:1.02,keys:[
      [0,0,0,0,0],[.14,4,.16,28,23],[.39,25,.48,106,41],[.69,41,.10,92,19],[1,44,.02,89,8]
    ]},
    blast: {clip:'DeathBlast',duration:.84,keys:[
      [0,0,0,0,0],[.15,8,.42,33,32],[.41,21,.71,110,46],[.73,34,.12,99,19],[1,37,.02,89,9]
    ]},
    grenade: {duration:.94,keys:[
      [0,0,0,0,0],[.16,3,.12,21,34],[.43,11,.26,77,53],[.73,20,.04,104,33],[1,23,.02,89,17]
    ]},
    melee: {duration:.9,keys:[
      [0,0,0,0,0],[.24,2,.04,-15,35],[.51,4,0,36,49],[.78,6,0,73,38],[1,8,.02,89,15]
    ]},
    collapse: {duration:1.08,keys:[
      [0,0,0,0,0],[.29,1,0,12,27],[.53,2,0,38,59],[.77,4,0,67,48],[1,5,.02,89,20]
    ]}
  };
  const causes={
    bullet:['bullet','子弹命中'],
    penetration:['bullet','穿甲弹命中'],
    vehicle:['vehicle','载具撞击'],
    grenade:['grenade','手雷爆炸'],
    launcherGrenade:['grenade','自动榴弹发射器命中或爆炸'],
    shell:['blast','炮弹命中或爆炸'],
    missile:['blast','导弹命中或爆炸'],
    rocket:['blast','火箭弹命中或爆炸'],
    artillery:['blast','炮火支援'],
    wreck:['grenade','载具毁伤'],
    bite:['melee','丧尸咬伤'],
    boss:['melee','首领重击'],
    infection:['collapse','感染'],
    fire:['collapse','喷火灼伤'],
    unknown:['collapse','战斗伤害']
  };
  const scatterCauses=new Set(['missile','rocket']);
  // Legacy maps use compact vehicle silhouettes. The 3D sample supplies its own footprint.
  const legacyVehicleFootprints={
    apc:{w:48,h:32},t90m:{w:74,h:38,offsetX:-1},hstv:{w:57,h:27,offsetX:2},
    humvee:{w:50,h:28},m1:{w:60,h:29},bmpt:{w:60,h:30},apache:{w:59,h:30,offsetX:-7},
  };
  const bodyLife=2.8;
  const sideLife=1.65;
  const burstAt=.43;

  function fragment(age,index,angle) {
    const seconds=age-burstAt;
    const flight=Math.min(1.25,Math.max(0,seconds));
    const direction=angle+(index-2.5)*.51;
    const travel=(14+index*4)*flight;
    const height=Math.max(0,flight*(2.1+index*.14)-3.6*flight*flight);
    return {x:Math.cos(direction)*travel,y:Math.sin(direction)*travel,height,rotation:index+flight*(4+index)};
  }

  function impact(cause,angle) {
    const knownCause=Object.hasOwn(causes,cause)?cause:'unknown';
    return {cause:knownCause,kind:causes[knownCause][0],angle,scatter:scatterCauses.has(knownCause)};
  }

  function causeLabel(cause) {
    return Object.hasOwn(causes,cause)?causes[cause][1]:causes.unknown[1];
  }

  function fromPoint(cause,source,target) {
    const dx=target.x-source.x,dy=target.y-source.y;
    return impact(cause,dx||dy?Math.atan2(dy,dx):undefined);
  }

  function projectile(shot) {
    const family=global.CampaignPreviewProjectiles.kindOf(shot);
    const cause=shot.cause||(family==='shell'&&!shot.blast?'penetration':family);
    return impact(cause,Math.atan2(shot.vy,shot.vx));
  }

  function frontline(attacker,unit) {
    const source=attacker||{};
    const family=source.impactProjectile||source.projectile;
    const weaponCauses={shell:'shell',tankShell:'shell',rocket:'rocket',missile:'missile',flame:'fire',
      bullet:'bullet',sniper:'bullet',autocannon:'bullet'};
    const unitCauses={flamer:'fire',engineer:'rocket',m1:'shell',t90m:'shell',hstv:'shell',trenchAt:'shell',
      bmptRocket:'rocket',apacheStinger:'missile',aaStinger:'missile',hqStinger:'missile'};
    const cause=source.cause||weaponCauses[family]||unitCauses[source.type]||'bullet';
    const origin=source.impactX??source.x;
    const direction=(Number.isFinite(origin)?Math.sign(unit.x-origin):0)||source.side||
      (source.team==='red'?1:source.team==='blue'?-1:0)||-unit.side||1;
    return {...impact(cause,direction<0?Math.PI:0),direction};
  }

  function sidePose(unit) {
    if(!unit.dead)return null;
    const death=unit.death||{...impact('unknown',0),direction:-(unit.side||1)};
    const age=Math.max(0,sideLife-(unit.fade??sideLife));
    const [slide,lift,tilt]=pose(death.kind,age);
    return {...death,age,slide:slide*death.direction,lift:lift*30,tilt:tilt*Math.PI/180};
  }

  function pose(kind,age) {
    const {duration,keys}=profiles[kind];
    const fraction=Math.min(1,Math.max(0,age/duration));
    const next=keys.findIndex(key=>key[0]>=fraction);
    const b=keys[next],a=keys[Math.max(0,next-1)];
    const t=a===b?0:(fraction-a[0])/(b[0]-a[0]);
    const eased=t*t*(3-2*t);
    return a.slice(1).map((value,i)=>value+(b[i+1]-value)*eased);
  }

  function sweptImpact(vehicle,origin,target) {
    // Sweep the target backwards across the final, oriented vehicle footprint.
    const x=vehicle.x-origin.x,y=vehicle.y-origin.y;
    const footprint=vehicle.footprint||legacyVehicleFootprints[vehicle.type];
    return global.BattleCollision.segmentContact({x:target.x+x,y:target.y+y},target,
      global.BattleCollision.shape(footprint===vehicle.footprint?vehicle:{...vehicle,footprint}),target.r||0);
  }

  global.InfantryDeath=Object.freeze({profiles,bodyLife,sideLife,burstAt,impact,causeLabel,fromPoint,projectile,
    frontline,sidePose,pose,fragment,sweptImpact});
})(globalThis);
