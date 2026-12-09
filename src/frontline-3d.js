(function (global) {
  'use strict';

  const SCALE = .04;
  const troops = ['rifle','mg','sniper','engineer'];
  const vehicleKeys = {apc:'cm34',humvee_aa:'humvee',aaHumvee:'humvee'};
  const modelsFacingZ = new Set(['hstv','m1','bmpt','apache']);
  const weaponKeys = {rifle:'weapon-rifle',mg:'weapon-lmg',sniper:'weapon-sniper',engineer:'weapon-rpg'};

  async function prepare(hud, vehicles, report, onFallback) {
    const surface = CampaignPreview3D.openSurface();
    if (!surface) {onFallback();return null}
    try {
      report('正在读取战线 3D 模型…');
      const names = ['frontline-hq','d01-straight','road-barrier','fixed-turret','projectile-missile','projectile-shell',
        ...vehicles.map(type=>vehicleKeys[type]||type),...Object.values(weaponKeys),
        ...['ally','enemy'].flatMap(side=>troops.map(type=>'soldier-'+side+'-'+type))];
      const {assets} = await CampaignPreview3D.loadAssets([...new Set(names)],
        (done,total)=>report('正在读取战线 3D 模型 · '+done+' / '+total));
      return create(hud,surface,assets,onFallback);
    } catch (error) {
      // Both frontline modes still start with their existing 2D renderer.
      surface.release();
      onFallback(error);
      return null;
    }
  }

  function create(hud, surface, assets, onFallback) {
    const T = global.PreviewThree;
    const {canvas,context} = surface;
    const balancedInfantry=!!(assets['soldier-ally-rifle-hy3d']&&assets['soldier-enemy-rifle-hy3d']);
    const renderer = new T.WebGLRenderer({canvas,context,antialias:true});
    const scene = new T.Scene();
    const camera = new T.OrthographicCamera(0,1,1,0,.1,100);
    camera.position.z=52;
    const light = new T.DirectionalLight(0xffe2bc,2.0);
    light.position.set(-12,19,17);
    scene.add(light,new T.HemisphereLight(0xd4e8e5,0x74644a,1.46));
    const models=CampaignPreviewModels.create(T,{batchMeshes:false});
    const views = new Map();
    const bounds = new T.Box3(), extent = new T.Vector3();
    const backdrop = document.createElement('canvas');
    backdrop.width=640;backdrop.height=360;
    const texture=new T.CanvasTexture(backdrop);
    texture.colorSpace=T.SRGBColorSpace;
    scene.background=texture;
    let paintKey='',frame=0,last=0,dt=0,disposed=false,viewportWidth=0,viewportHeight=0;
    canvas.classList.add('frontline-world');
    let highVehicles=0;

    function begin() {
      frame++;
      highVehicles=0;
      const now=performance.now();
      dt=last?Math.min(.05,(now-last)/1000):.016;
      last=now;
    }

    function background(ctx,{width,height,top,ground,bottom}) {
      const key=[width,height,top,ground,bottom].join('/');
      if(key!==paintKey){
        paintKey=key;
        const b=backdrop.getContext('2d'),w=backdrop.width,h=backdrop.height,horizon=ground/height*h;
        const sky=b.createLinearGradient(0,0,0,horizon);
        sky.addColorStop(0,'#293f3d');sky.addColorStop(1,'#a6a78b');
        b.fillStyle=sky;b.fillRect(0,0,w,h);
        for(const [index,color] of ['#798277','#566b63','#394d45'].entries()){
          b.fillStyle=color;b.beginPath();b.moveTo(0,horizon);
          for(let x=0;x<=w;x+=8){
            const rise=38+index*12+Math.sin(x*.017+index*2)*15+Math.sin(x*.046+index)*9;
            b.lineTo(x,horizon-rise+index*28);
          }
          b.lineTo(w,horizon);b.fill();
        }
        const field=b.createLinearGradient(0,horizon-18,0,h);
        field.addColorStop(0,'#575845');field.addColorStop(1,'#282c22');
        b.fillStyle=field;
        b.beginPath();b.moveTo(0,horizon-15);
        for(let x=0;x<=w;x+=12)b.lineTo(x,horizon-15+Math.sin(x*.044)*2.2+Math.sin(x*.012)*1.7);
        b.lineTo(w,h);b.lineTo(0,h);b.fill();
        for(let i=0;i<76;i++){
          const x=(i*131+51)%w,y=horizon+(i*37)%Math.max(1,h-horizon);
          b.fillStyle=i%3?'#b4a07b27':'#1d251b66';
          b.fillRect(x,y,4+i%13,i%2+1);
        }
        texture.needsUpdate=true;
      }
      ctx.clearRect(0,top,width,bottom-top);
    }

    function addView(entity,key,asset,{yaw=0,tilt=.19,width,height,depth=1}={}) {
      let view=views.get(entity);
      if(view?.key===key){view.seen=frame;return view}
      if(view)removeView(view);
      const root=new T.Group(),pivot=new T.Group();
      const model=T.cloneRig(asset);
      model.scale.z*=depth;model.rotation.y=yaw;pivot.rotation.x=tilt;
      pivot.add(model);root.add(pivot);
      bounds.setFromObject(pivot);bounds.getSize(extent);
      const scale=width?width*SCALE/extent.x:height*SCALE/extent.y;
      root.scale.setScalar(scale);
      pivot.position.set(-(bounds.min.x+bounds.max.x)/2,-bounds.min.y,0);
      scene.add(root);
      view={key,root,pivot,model,seen:frame};
      views.set(entity,view);
      return view;
    }

    function place(view,x,y,z=0) {
      view.root.position.set(x*SCALE,(hud.height-y)*SCALE,z);
    }

    function unit(entity,info) {
      const {type,side,x,y,width,height,moving,firing,alpha,color,vehicle,time,death} = info;
      if(alpha<.18||x<-width||x>hud.width+width)return true;
      const troop=troops.includes(type)?type:type==='flamer'?'engineer':'rifle';
      const stock=vehicle?(vehicleKeys[type]||type):'soldier-'+(side===1?'ally':'enemy')+'-'+troop;
      const detailedKey=vehicle?stock+'-hy3d':'soldier-'+(side===1?'ally':'enemy')+'-rifle-hy3d';
      const isSignalVariant=vehicle&&(type==='humvee_aa'||type==='aaHumvee');
      const detailed=vehicle?!!assets[detailedKey]&&(isSignalVariant||type==='humvee'&&highVehicles<2):balancedInfantry;
      if(detailed&&vehicle)highVehicles++;
      const key=detailed?detailedKey:stock;
      const asset=assets[key];
      if(!asset)return false;
      const facing=(side===1?.24:Math.PI-.24)+(detailed||modelsFacingZ.has(key)?Math.PI/2:0);
      const view=addView(entity.visualSource||entity,type+'/'+side+'/'+key,asset,{yaw:facing,
        width:vehicle?width*.88:undefined,height:height*.82});
      if(!view.equipped){
        view.equipped=true;
        const joint=global.InfantryAnimation.joints(view.model);
        const socket=joint('WeaponSocket');
        if(socket){
          const weapon=assets[weaponKeys[troop]].clone(true);
          if(detailed)global.InfantryAnimation.equipSocket(T,socket,weapon);
          else socket.add(weapon);
        }
        if(!vehicle){
          if(detailed){
            view.motion=global.InfantryAnimation.make(T,view.model,asset.animations);
            view.mixer=view.motion.mixer;
          }else{
            view.mixer=new T.AnimationMixer(view.model);
            view.clips=new Map(asset.animations.map(clip=>[clip.name,view.mixer.clipAction(clip)]));
          }
        }else if(type==='apache'){
          view.rotors=['Rotor.Main','Rotor.Tail'].map(name=>{
            const bone=view.model.getObjectByName(name);
            return {bone,rest:bone?.quaternion.clone()};
          });
        }else if(detailed){
          view.wheels=Array.from({length:4},(_,index)=>{
            const bone=joint('Wheel.'+(index+1));
            return {bone,rest:bone?.quaternion.clone()};
          });
        }
        if(isSignalVariant){
          // Fixed, fictional sealed roof prop. Separate from gameplay and collision.
          const box=new T.Box3().setFromObject(asset),sz=box.getSize(new T.Vector3()),mid=box.getCenter(new T.Vector3());
          if(!box.isEmpty()&&sz.x>0&&sz.y>0&&sz.z>0){
            const roof=new T.Group();
            roof.name='V02.SealedRoofProp';
            roof.position.set(mid.x,box.max.y-sz.y*.025,mid.z);
            view.model.add(roof);
            models.box(roof,0x363f3c,0,0,0,sz.x*.49,sz.y*.09,sz.z*.28);
            models.box(roof,0x555e54,0,sz.y*.14,0,sz.x*.47,sz.y*.22,sz.z*.25);
            models.box(roof,0x717e6d,0,sz.y*.27,0,sz.x*.39,sz.y*.055,sz.z*.21);
            models.box(roof,0xd5a242,0,sz.y*.15,sz.z*.128,sz.x*.32,sz.y*.035,sz.z*.012);
          }
        }
        models.box(view.pivot,models.material(color,{unlit:true}),0,vehicle?.68:1.20,.30,vehicle?.36:.25,.13,.13);
      }
      const animatedDeath=death&&view.motion?.death(death.kind,death.age);
      place(view,x+(death?.slide||0),y-(animatedDeath?0:death?.lift||0),(y-350)*.025+(vehicle?.03:.12));
      if(animatedDeath)view.model.rotation.y=death.direction*Math.PI/2;
      view.pivot.rotation.z=death&&!animatedDeath?-death.direction*death.tilt:0;
      view.root.rotation.z=vehicle&&entity.dead?-side*.93:0;
      const burst=death?.scatter&&death.age>=global.InfantryDeath.burstAt;
      view.fallen=!!death;
      view.pivot.visible=!burst;
      if(burst){
        view.fragments??=Array.from({length:6},(_,i)=>
          models.box(view.root,i%2?0x79785e:0x605a49,0,0,0,.13+i%3*.05,.12,.10));
        view.fragments.forEach((fragment,index)=>{
          const part=global.InfantryDeath.fragment(death.age,index,death.angle);
          fragment.visible=true;
          fragment.position.set(part.x*SCALE,part.height+.04,part.y*SCALE);
          fragment.rotation.set(part.rotation,0,-part.rotation*.4);
        });
      }else if(view.fragments)for(const fragment of view.fragments)fragment.visible=false;
      if(view.motion&&!death){
        const hit=(entity.hit||0)>(view.lastHit||0)+.025;
        view.motion.update(dt,{dx:(x-(view.lastX??x))*SCALE,aim:firing,fire:firing&&!view.firing,impact:hit});
        view.lastHit=entity.hit;view.firing=firing;
      }else if(view.clips){
        const action=death?(view.action||'Idle'):firing?'Recoil':moving?'Run':'Idle';
        if(view.action!==action){view.clips.get(view.action)?.stop();view.clips.get(action)?.reset().play();view.action=action}
        view.mixer.update(death?0:dt);
      }
      if(view.wheels){
        view.roll=(view.roll||0)+(x-(view.lastX??x))*SCALE*side*4.1;
        for(const {bone,rest} of view.wheels)if(bone){bone.quaternion.copy(rest);bone.rotateY(-view.roll)}
      }
      view.lastX=x;
      if(view.rotors){
        const [main,tail]=view.rotors;
        main.bone?.quaternion.copy(main.rest);
        main.bone?.rotateY((time||0)*19);
        tail.bone?.quaternion.copy(tail.rest);
        tail.bone?.rotateZ((time||0)*27);
      }
      return true;
    }

    function headquarters(entity,{x,y,width,side,color,level}) {
      const view=addView(entity,'hq/'+level,assets['frontline-hq'],
        {width:width*.9,yaw:side*.24,tilt:.25});
      if(!view.equipped){
        view.equipped=true;
        const badge=models.material(color,{unlit:true});
        models.box(view.pivot,badge,0,1.44,1.82,1.2,.20,.10);
        for(let index=1;index<level;index++){
          const position=(index-2.5)*.89;
          models.box(view.pivot,0x777b6c,position,.37,1.66,.57,.74,.48);
          models.box(view.pivot,badge,position,.78,1.69,.61,.09,.48);
        }
      }
      place(view,x,y,-.40);
      return true;
    }

    function trench(entity,{x,y,level,side,color,mgActive,atActive}) {
      const view=addView(entity,'trench/'+level+'/'+side,assets['d01-straight'],
        {width:108,tilt:.94,depth:1.35});
      if(!view.equipped){
        view.equipped=true;
        models.box(view.pivot,models.material(color,{unlit:true}),0,.2,1.20,.62,.08,.14);
        if(level>1){
          const block=assets['road-barrier'].clone(true);
          block.scale.set(.69,.68,.83);
          block.position.set(0,.33,-.94);
          view.pivot.add(block);
        }
        view.turrets=[-.75,.76].map((offset,index)=>{
          const turret=T.cloneRig(assets['fixed-turret']);
          turret.position.set(offset,.20,-.50);
          turret.rotation.y=side===-1?Math.PI:0;
          turret.scale.setScalar(index===0?.46:.57);
          view.pivot.add(turret);
          return turret;
        });
      }
      view.turrets[0].visible=mgActive;
      view.turrets[1].visible=atActive;
      place(view,x,y,1.9);
      return true;
    }

    function shot(entity,{x,y,angle,kind}){
      const view=addView(entity,kind,assets['projectile-'+kind],{width:kind==='missile'?23:13,tilt:.24});
      place(view,x,y,10);
      view.root.rotation.z=-angle;
    }

    function removeView(view) {
      view.mixer?.stopAllAction();
      view.mixer?.uncacheRoot(view.model);
      view.root.traverse(node=>{if(node.isSkinnedMesh)node.skeleton.dispose()});
      scene.remove(view.root);
    }

    function finish() {
      for(const [entity,view] of views)if(view.seen!==frame){removeView(view);views.delete(entity)}
      const quality=global.GameSettings?.qualityMultiplier()??1;
      const width=Math.round((hud.clientWidth||hud.width)*quality);
      const height=Math.round((hud.clientHeight||hud.height)*quality);
      if(width!==viewportWidth||height!==viewportHeight){
        viewportWidth=width;viewportHeight=height;
        renderer.setSize(width,height,false);
        camera.right=hud.width*SCALE;camera.top=hud.height*SCALE;camera.updateProjectionMatrix();
      }
      renderer.render(scene,camera);
    }

    function lost(event) {
      event.preventDefault();
      dispose();
      onFallback();
    }

    function dispose() {
      if(disposed)return;
      disposed=true;
      canvas.removeEventListener('webglcontextlost',lost);
      canvas.remove();
      hud.classList.remove('frontline-3d-hud');
      for(const view of views.values())removeView(view);
      views.clear();
      texture.dispose();models.dispose();renderer.dispose();surface.release();
    }
    canvas.addEventListener('webglcontextlost',lost);
    document.body.insertBefore(canvas,hud);
    hud.classList.add('frontline-3d-hud');
    return {begin,background,unit,headquarters,trench,shot,finish,dispose,
      stats:()=>({views:views.size,drawCalls:renderer.info.render.calls,
        fallen:[...views.values()].filter(view=>view.fallen).length,
        detailed:[...views.values()].filter(view=>view.motion||view.wheels).length})};
  }

  global.Frontline3D=Object.freeze({prepare});
})(globalThis);
