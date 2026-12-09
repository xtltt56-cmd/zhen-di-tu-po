(function(global){
  'use strict';

  const profiles={
    light:{max:150,shellFactor:1,blastFactor:.75,ram:true},
    warehouse:{max:460,shellFactor:.72,blastFactor:.46,ram:false}
  };
  const tankMass={m1:1.16,t90m:1.16,bmpt:1.03,hstv:.76};
  const canRam=tank=>!!tankMass[tank.type]&&!tank.dead&&!tank.disabled&&!tank.airborne;
  const ramReady=tank=>canRam(tank)&&!(tank.ramCooldown>0)&&tank.ramRun>=32;

  function configure(cover,model){
    cover.model=model;
    const structure=model==='shelter'?'light':model==='warehouse'?'warehouse':null;
    const profile=profiles[structure];
    if(profile)Object.assign(cover,{structure,hp:profile.max,maxHp:profile.max});
    return cover
  }

  function stage(cover){
    if(!cover.structure)return 'intact';
    if(cover.hp<=0)return 'ruined';
    return cover.cracked||cover.hp<=cover.maxHp*.62?'damaged':'intact'
  }

  function damage(cover,amount){
    if(!Number.isFinite(amount)||amount<=0||cover.hp<=0||!cover.structure&&cover.hp>=999)return null;
    const before=stage(cover);
    cover.hp=Math.max(0,cover.hp-amount);
    if(!cover.structure)return null;
    if(cover.hp<=cover.maxHp*.62)cover.cracked=true;
    cover.repairWait=4;
    cover.repairing=false;
    return {before,after:stage(cover)}
  }

  function shotDamage(cover,shot){
    const profile=profiles[cover.structure];
    if(!profile)return shot.damage*(shot.penetration?1:shot.shell?.75:.25);
    if(!shot.shell)return 0;
    return shot.damage*profile.shellFactor*(shot.penetration?.32:1)
  }

  function blastDamage(cover,blast,distance){
    if(distance>=blast.r)return 0;
    const profile=profiles[cover.structure];
    if(!profile)return blast.damage*.9;
    return blast.damage*(1-distance/blast.r)*profile.blastFactor*(blast.cause==='grenade'?.32:1)
  }

  function trackRam(tank,origin,dt){
    tank.ramCooldown=Math.max(0,(tank.ramCooldown||0)-dt);
    if(!canRam(tank)){tank.ramRun=0;return}
    const vx=(tank.x-origin.x)/dt,vy=(tank.y-origin.y)/dt,speed=Math.hypot(vx,vy);
    const oldX=tank.ramVx||0,oldY=tank.ramVy||0;
    const continuing=vx*oldX+vy*oldY>.65*speed*Math.hypot(oldX,oldY);
    tank.ramRun=speed>=98?(continuing?tank.ramRun||0:0)+speed*dt:0;
    tank.ramVx=vx;tank.ramVy=vy
  }

  function ramDamage(tank,cover){
    if(!ramReady(tank)||!profiles[cover.structure]?.ram)return 0;
    const dx=cover.x-tank.x,dy=cover.y-tank.y;
    const distance=Math.hypot(dx,dy)||1;
    const normalSpeed=((tank.ramVx||0)*dx+(tank.ramVy||0)*dy)/distance;
    if(normalSpeed<98)return 0;
    return normalSpeed*tankMass[tank.type]
  }

  function repair(cover,dt,workers,contested){
    if(!cover.structure||cover.hp<=0||cover.hp>=cover.maxHp)return false;
    cover.repairWait=Math.max(0,(cover.repairWait||0)-dt);
    cover.repairing=cover.repairWait===0&&workers>0&&!contested;
    if(!cover.repairing)return false;
    cover.hp=Math.min(cover.maxHp,cover.hp+Math.min(2,workers)*cover.maxHp*.065*dt);
    if(cover.hp<cover.maxHp)return false;
    cover.repairing=false;
    cover.cracked=false;
    return true
  }

  function debris(effect,index){
    const progress=Math.max(0,Math.min(1,1-effect.t/effect.life));
    const angle=effect.angle+(index-3.5)*.54;
    const run=effect.r*(.06+progress*(.32+(index%4)*.09));
    return {x:Math.cos(angle)*run,y:Math.sin(angle)*run,
      height:Math.max(0,.26+progress*(1.7+(index%3)*.5)-progress*progress*3.2),
      rotation:angle+progress*(2+index*.4),fade:1-progress}
  }

  global.BuildingDamage=Object.freeze({configure,stage,damage,shotDamage,blastDamage,ramDamage,repair,
    debris,trackRam,ramReady});
})(globalThis);
