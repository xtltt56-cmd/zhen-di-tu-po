(function(global){
  'use strict';
  // Visual timing in simulation seconds. Scene code supplies existing game rules.
  const profiles=Object.freeze({
    chop:Object.freeze({duration:.70,contact:.31,load:.32,weight:1}),
    heavy:Object.freeze({duration:.70,contact:.30,load:.34,weight:.86}),
    light:Object.freeze({duration:.38,contact:.17,load:.35,weight:.58})
  });
  const live=new WeakMap();
  function begin(actor,kind,options){
    const profile=profiles[kind];
    if(!profile||!actor||actor.dead||actor.hp<=0||actor.inVehicle||actor.jumpZ>0||live.has(actor))return false;
    live.set(actor,{kind,profile,age:0,settled:false,angle:options.angle,
      valid:options.valid,contact:options.contact});
    return true;
  }
  function advance(actor,dt){
    const action=live.get(actor);
    if(!action||!Number.isFinite(dt)||dt<=0)return;
    if(actor.dead||actor.hp<=0||actor.inVehicle||actor.jumpZ>0||!action.valid()){
      live.delete(actor);
      return;
    }
    action.age=Math.min(action.profile.duration,action.age+dt);
    if(!action.settled&&action.age>=action.profile.contact){
      action.settled=true; // callbacks cannot double-settle this action
      action.contact();
    }
    if(action.age>=action.profile.duration)live.delete(actor);
  }
  function active(actor){return live.has(actor)}
  function cancel(actor){return live.delete(actor)}
  function sample(actor){
    const action=live.get(actor);
    if(!action)return null;
    const {age,angle,kind,profile:p}=action;
    const load=p.contact*p.load;
    const ease=x=>x*x*(3-2*x);
    const phase=age<load?'windup':age<p.contact?'swing':'recover';
    const arc=phase==='windup'?-.66*ease(age/load):
      phase==='swing'?-.66+1.66*ease((age-load)/(p.contact-load)):
      1-ease((age-p.contact)/(p.duration-p.contact));
    return {kind,phase,angle,arc:arc*p.weight||0,age,contact:p.contact};
  }
  global.ExpeditionActionMotion=Object.freeze({begin,advance,active,cancel,sample});
})(globalThis);
