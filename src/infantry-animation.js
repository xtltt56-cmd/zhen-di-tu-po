(function(global){
  'use strict';
  const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
  const angle=(from,to)=>Math.atan2(Math.sin(to-from),Math.cos(to-from));
  const fade=.12;
  const locomotion=new Set(['Walk','Run']);
  const upper=/^(UpperBody|Neck|Head|Clavicle|UpperArm|ForeArm|Hand|Fingers|WeaponSocket)/;

  function joints(model){
    const named=new Map();
    model.traverse(node=>{if(node.isBone)named.set(node.userData.name||node.name,node)});
    return name=>named.get(name)||model.getObjectByName(name)||model.getObjectByName(name.replaceAll('.',''));
  }

  function equipSocket(T,socket,weapon){
    const forward=new T.Vector3(0,1,0),up=new T.Vector3(0,0,1),right=new T.Vector3(1,0,0);
    weapon.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(forward,up,right));
    socket.add(weapon);
  }

  function make(T,model,clips){
    const joint=joints(model),mixer=new T.AnimationMixer(model);
    const axes={y:new T.Vector3(0,1,0)};
    const actions={lower:new Map(),upper:new Map()};
    const terminal=new Map();
    for(const clip of clips){
      if(clip.name.startsWith('Death')){
        const file=clip.clone();
        for(const track of file.tracks)if(track.name==='Root.position'){
          // The game has already limited horizontal travel against cover.
          for(let i=0;i<track.values.length;i+=3){track.values[i]=0;track.values[i+2]=0}
        }
        terminal.set(clip.name,mixer.clipAction(file));
        continue;
      }
      const split=(key,filter)=>{
        const file=clip.clone();
        file.name=clip.name+'-'+key;
        file.tracks=file.tracks.filter(track=>filter(track.name));
        if(file.tracks.length)actions[key].set(clip.name,mixer.clipAction(file));
      };
      if(locomotion.has(clip.name)||clip.name==='Idle')split('lower',name=>!upper.test(name));
      split('upper',name=>upper.test(name));
    }
    const current={lower:null,upper:null};
    const footRig=['L','R'].map((side,index)=>{
      const thigh=joint('Thigh.'+side),shin=joint('Shin.'+side),foot=joint('Foot.'+side);
      return {thigh,shin,foot,index,anchor:new T.Vector3(),release:new T.Vector3(),
        rest:new T.Vector3(),flat:foot.quaternion.clone(),planted:false,lastPhase:0};
    });
    const chest=joint('UpperBody');
    const gestures=[["UpperBody",.20],["UpperArm.R",-.78],["ForeArm.R",.54],
      ['UpperArm.L',-.22],['ForeArm.L',.22]].map(([name,amount])=>{
        const bone=joint(name);
        return {bone,axis:new T.Vector3(0,0,1),name,amount,base:bone?.quaternion.clone()};
      }).filter(g=>g.bone);
    let gesturePainted=false;
    function clearGesture(){
      if(gesturePainted)for(const g of gestures)g.bone.quaternion.copy(g.base);
      gesturePainted=false;
    }
    const hip=new T.Vector3(),knee=new T.Vector3(),ankle=new T.Vector3(),target=new T.Vector3();
    const axis=new T.Vector3(),bend=new T.Vector3(),jointTarget=new T.Vector3(),from=new T.Vector3(),to=new T.Vector3();
    const direction=new T.Vector3(),nominal=new T.Vector3(),facing=new T.Vector3();
    const q=model.quaternion.clone(),parent=model.quaternion.clone(),world=model.quaternion.clone(),flat=model.quaternion.clone();
    let phase=0,speed=0,groundWeight=0,previousSpeed=0,aiming=false,aimTime=0,recoil=1,hit=1,dead=null;

    function blended(layer,name,time){
      const previous=current[layer],action=actions[layer].get(name)||actions[layer].get('Idle');
      if(previous!==action){
        action.reset().setEffectiveWeight(1).setEffectiveTimeScale(1).play();
        if(previous)action.crossFadeFrom(previous,fade,false);
        current[layer]=action;
      }
      action.paused=time!==undefined;
      if(action.paused)action.time=clamp(time,0,action.getClip().duration-.0001);
      return action;
    }
    blended('lower','Idle');blended('upper','Idle');mixer.update(0);
    model.updateWorldMatrix(true,true);
    for(const leg of footRig){
      leg.foot.getWorldPosition(leg.rest);
      model.worldToLocal(leg.rest);
      leg.foot.getWorldQuaternion(leg.flat);
      model.getWorldQuaternion(q).invert();
      leg.flat.premultiply(q);
    }

    function turnJoint(bone,oldChild,newChild,origin){
      from.copy(oldChild).sub(origin).normalize();
      to.copy(newChild).sub(origin).normalize();
      q.setFromUnitVectors(from,to);
      bone.getWorldQuaternion(world);
      bone.parent.getWorldQuaternion(parent).invert();
      bone.quaternion.copy(parent.multiply(q).multiply(world));
      bone.updateWorldMatrix(false,true);
    }

    function solve(leg,weight){
      leg.thigh.getWorldPosition(hip);leg.shin.getWorldPosition(knee);leg.foot.getWorldPosition(ankle);
      target.lerpVectors(ankle,target,weight);
      axis.copy(target).sub(hip);
      const upperLength=hip.distanceTo(knee),lowerLength=knee.distanceTo(ankle);
      const length=clamp(axis.length(),Math.abs(upperLength-lowerLength)+.002,upperLength+lowerLength-.003);
      axis.normalize();
      const along=(upperLength*upperLength-lowerLength*lowerLength+length*length)/(2*length);
      bend.copy(knee).sub(hip);bend.addScaledVector(axis,-bend.dot(axis));
      if(bend.lengthSq()<.000001)bend.copy(facing).addScaledVector(axis,-facing.dot(axis));
      bend.normalize();
      jointTarget.copy(hip).addScaledVector(axis,along).addScaledVector(bend,Math.sqrt(Math.max(0,upperLength*upperLength-along*along)));
      target.copy(hip).addScaledVector(axis,length);
      turnJoint(leg.thigh,knee,jointTarget,hip);
      leg.shin.getWorldPosition(knee);leg.foot.getWorldPosition(ankle);
      turnJoint(leg.shin,ankle,target,knee);
      model.getWorldQuaternion(flat).multiply(leg.flat);
      leg.foot.parent.getWorldQuaternion(parent).invert();
      leg.foot.quaternion.slerp(parent.multiply(flat),weight);
      leg.foot.updateWorldMatrix(false,true);
    }

    function ground(dt,dx,dz,frequency,run){
      const stride=Math.hypot(dx,dz);
      if(stride>.002)direction.set(dx/stride,0,dz/stride);
      const stance=run?clamp(.44-speed*.026,.22,.39):.59;
      const span=speed*stance/frequency;
      const blend=Math.min(1,dt*11);
      groundWeight+=((speed>.25?1:0)-groundWeight)*blend;
      model.updateWorldMatrix(true,true);
      facing.set(0,0,1).transformDirection(model.matrixWorld);
      for(const leg of footRig){
        nominal.copy(leg.rest);
        model.localToWorld(nominal);
        const t=(phase+leg.index*.5)%1;
        if(speed<.25||stride>1.4){
          if(groundWeight>.035&&stride<=1.4){
            target.copy(nominal);
            if(leg.planted)target.lerp(leg.anchor,groundWeight);
            solve(leg,groundWeight);
          }
          leg.planted=false;leg.lastPhase=t;
          continue;
        }
        const supported=t<stance;
        if(supported&&(!leg.planted||t<leg.lastPhase||leg.anchor.distanceToSquared(nominal)>.62)){
          leg.anchor.copy(nominal).addScaledVector(direction,span*(.5-t/stance));
        }
        if(leg.planted&&!supported)leg.release.copy(leg.anchor);
        if(!supported){
          const fraction=clamp((t-stance)/(1-stance),0,1);
          if(!leg.ready)leg.release.copy(nominal);
          const ease=fraction*fraction*(3-2*fraction);
          target.copy(nominal).addScaledVector(direction,span*.5);
          target.lerpVectors(leg.release,target,ease);
          target.y+=Math.sin(fraction*Math.PI)*(run?.16:.095);
        }else target.copy(leg.anchor);
        leg.planted=supported;leg.lastPhase=t;leg.ready=true;
        solve(leg,groundWeight);
      }
    }

    function update(dt,{dx=0,dz=0,aim=false,fire=false,impact=false,turn=0,motion=null}={}){
      clearGesture();
      const measured=dt>0?Math.hypot(dx,dz)/dt:0;
      const velocity=measured<13?measured:0;
      speed+=(velocity-speed)*Math.min(1,dt*(velocity<speed?15:10));
      const moving=speed>.33;
      const run=speed>2.05||(previousSpeed>2.05&&speed>1.7);
      const name=moving?(run?'Run':'Walk'):'Idle';
      const frequency=run?1.45+Math.min(1.20,speed*.14):.72+speed*.45;
      if(moving)phase=(phase+frequency*dt)%1;
      const clock=(layer,clip)=>locomotion.has(clip)?phase*(actions[layer].get(clip)?.getClip().duration||1):undefined;
      blended('lower',name,clock('lower',name));
      recoil=fire?0:recoil+dt;
      hit=impact?0:hit+dt;
      if(aim!==aiming){aiming=aim;aimTime=0}
      aimTime+=dt;
      const lift=aimTime<.26?(aim?'RaiseAim':'LowerAim'):null;
      const upperName=hit<.34?'Hit':recoil<.21?'Recoil':lift||(aim?'Aim':name);
      const local=upperName==='Hit'?hit*1.55:upperName==='Recoil'?recoil*1.8:
        lift?aimTime*1.6:clock('upper',upperName);
      blended('upper',upperName,local);
      mixer.update(dt);
      if(chest&&Math.abs(turn)>.01){
        chest.getWorldQuaternion(world).invert();
        from.copy(axes.y).applyQuaternion(world);
        chest.quaternion.multiply(q.setFromAxisAngle(from,clamp(turn,-.88,.88)));
      }
      if(motion){
        for(const g of gestures){
          g.base.copy(g.bone.quaternion);
          const weight=motion.kind==='chop'&&g.name==='UpperArm.L'?1.65:1;
          g.bone.quaternion.multiply(q.setFromAxisAngle(g.axis,motion.arc*g.amount*weight));
        }
        gesturePainted=true;
      }
      ground(dt,dx,dz,frequency,run);
      previousSpeed=speed;
      return {base:name,upper:motion?motion.kind:upperName,actionPhase:motion?.phase??null,weight:groundWeight,phase};
    }

    function death(kind,age){
      const action=terminal.get(global.InfantryDeath.profiles[kind]?.clip);
      if(!action)return false;
      clearGesture();
      if(dead!==action){
        dead=action;
        mixer.stopAllAction();
        action.reset().play();
      }
      action.paused=true;
      action.time=Math.min(action.getClip().duration-.0001,age);
      mixer.update(0);
      return true;
    }

    return {mixer,update,death,feet:()=>footRig.map(leg=>({planted:leg.planted,
      world:leg.foot.getWorldPosition(new T.Vector3()).toArray()}))};
  }

  global.InfantryAnimation=Object.freeze({joints,equipSocket,make,angle});
})(globalThis);
