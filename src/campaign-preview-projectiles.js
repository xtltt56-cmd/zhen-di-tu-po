(function (global) {
  'use strict';

  function kindOf(shot) {
    if (shot.visualKind==='missile'||shot.missile||shot.homing) return 'missile';
    if (shot.visualKind==='rocket'||shot.shell&&shot.owner?.type==='engineer') return 'rocket';
    return shot.shell ? 'shell' : 'bullet';
  }

  function create(T, models, scene, scale) {
    const resources=[];
    const stream=(geometry, capacity, material)=>{
      const mesh=new T.InstancedMesh(geometry,material,capacity);
      mesh.count=0;
      mesh.frustumCulled=false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      scene.add(mesh);
      resources.push({mesh,material,geometry});
      return mesh;
    };
    const lightMaterial=()=>new T.MeshBasicMaterial({color:0xffffff,toneMapped:false});
    const streaks=stream(new T.BoxGeometry(1,1,1), 256, lightMaterial());
    const smoke=stream(new T.SphereGeometry(1,8,5), 144,
      new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.24,depthWrite:false}));
    const bursts=stream(new T.SphereGeometry(1,8,5), 104, lightMaterial());
    const debris=stream(new T.BoxGeometry(1,1,1), 64,
      new T.MeshStandardMaterial({color:0xffffff,roughness:.88}));
    const rings=stream(new T.RingGeometry(.81,1,32).rotateX(-Math.PI/2), 20,
      new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.48,depthWrite:false}));
    const desired=new T.Object3D();
    const color=new T.Color();
    const bodies=new Map();
    const tracks=new WeakMap();
    const puffs=[];
    const limit=112;
    const canShow=item=>bodies.has(item)||bodies.size<64;
    const add=(mesh,capacity,x,y,z,w,h,d,tint,yaw=0,pitch=0)=>{
      if(mesh.count>=capacity)return;
      desired.position.set(x,y,z);
      desired.scale.set(w,h,d);
      desired.rotation.set(0,yaw,pitch,'YXZ');
      desired.updateMatrix();
      mesh.setMatrixAt(mesh.count,desired.matrix);
      mesh.setColorAt(mesh.count,color.set(tint));
      mesh.count++;
    };

    function showBody(item, kind, assets, x, y, z, yaw, pitch) {
      const prop=kind==='grenade'&&assets['expedition-equipment-grenade'];
      const source=prop||assets['projectile-'+kind];
      let body=bodies.get(item);
      if(!body||body.source!==source){
        if(body)scene.remove(body.root);
        const root=source?source.clone(true):models.projectile(kind);
        scene.add(root);
        body={source,root};
        bodies.set(item,body);
      }
      body.root.position.set(x,y,z);
      body.root.rotation.set(0,yaw,pitch,'YXZ');
      body.root.visible=true;
      body.root.scale.setScalar(prop ? .60 : kind==='shell' ? 1.28 : 1);
    }

    function showShot(shot, frame, assets, heightFor, dt) {
      const speed=Math.hypot(shot.vx,shot.vy);
      if(!Number.isFinite(speed)||speed<1)return;
      const type=kindOf(shot);
      const rocket=type==='missile'||type==='rocket';
      const x=shot.x*scale,z=shot.y*scale,ux=shot.vx/speed,uz=shot.vy/speed;
      const yaw=-Math.atan2(uz,ux);
      const startHeight=heightFor(shot.owner);
      let path=tracks.get(shot);
      if(!path){
        path={height:startHeight,lastPuff:-1,x,z};
        tracks.set(shot,path);
      }
      const oldHeight=path.height;
      if(rocket&&shot.homing&&shot.target){
        path.height+=(heightFor(shot.target)-path.height)*Math.min(1,dt*3.7);
      }
      const y=path.height, pitch=Math.atan2(y-oldHeight,Math.max(.02,dt*speed*scale));
      const tint=shot.from==='e'?0xf69b79:shot.shellKind==='ap'?0xffffdc:
        shot.shellKind==='heat'?0xffa86a:0xffdfa1;
      if(type==='bullet'||type==='shell'){
        const maxLength=shot.sniperRound?1.55:type==='shell'?1.12:.95;
        const moved=Math.hypot(shot.x-(shot.prevX??shot.x),shot.y-(shot.prevY??shot.y))*scale;
        const length=Math.max(.24,Math.min(maxLength,moved));
        const width=type==='shell'?.052:shot.sniperRound?.032:.024;
        add(streaks,256,x-ux*length*.53,y,z-uz*length*.53,length,width,width,tint,yaw);
        if(type==='shell'&&canShow(shot))showBody(shot,type,assets,x,y,z,yaw,0);
        return;
      }
      if(canShow(shot))showBody(shot,type,assets,x,y,z,yaw,pitch);
      const exhaust=type==='missile'?.42:.33;
      add(streaks,256,x-ux*(exhaust+.16),y,z-uz*(exhaust+.16),.39,.085,.079,
        type==='missile'?0xffc675:0xf28b47,yaw,pitch);
      add(bursts,104,x-ux*exhaust,y,z-uz*exhaust,.081,.055,.055,0xffebbc,yaw);
      if(frame.now-path.lastPuff<44)return;
      const count=Math.min(3,Math.max(1,Math.ceil(Math.hypot(x-path.x,z-path.z)/.45)));
      for(let i=1;i<=count;i++){
        const t=i/count;
        puffs.push({x:path.x+(x-path.x)*t-ux*(exhaust+.17),z:path.z+(z-path.z)*t-uz*(exhaust+.17),
          y,age:0,life:type==='missile'?.88:.62,size:type==='missile'?.118:.089,tint:type==='missile'?0xdbd9c8:0xb6b4a7});
      }
      if(puffs.length>limit)puffs.splice(0,puffs.length-limit);
      Object.assign(path,{lastPuff:frame.now,x,z});
    }

    function showEffect(effect,heightFor) {
      const x=effect.x*scale,z=effect.y*scale;
      if(effect.type==='flash'){
        const spread=Math.min(1,Math.max(.05,effect.t/.06));
        const angle=effect.angle||0, y=effect.owner?heightFor(effect.owner):.65;
        add(bursts,104,x,y,z,.21*spread,.076*spread,.068*spread,0xffedba,-angle);
        return;
      }
      if(effect.type==='buildingDebris'){
        const count=effect.collapse?8:4;
        for(let i=0;i<count;i++){
          const chip=global.BuildingDamage.debris(effect,i);
          const size=(i%2?.24:.14)*Math.min(1,chip.fade*3);
          add(debris,64,x+chip.x*scale,chip.height+.055,z+chip.y*scale,
            size,size*.66,size*.74,i%3?0x8b7861:0x865342,chip.rotation,chip.rotation*.7);
          if(i%2===0){
            const cloud=.22+(1-chip.fade)*.62;
            add(smoke,144,x+chip.x*scale,.19+chip.height*.25,z+chip.y*scale,
              cloud,cloud*.62,cloud,0x9d907c)
          }
        }
      }else if(effect.type==='buildingRepair'){
        const p=1-effect.t/effect.life;
        for(let i=0;i<3;i++)add(bursts,104,x+Math.cos(i*2.1)*p*.52,.65+p*.36,z+Math.sin(i*2.1)*p*.52,
          .055,.035,.055,0xffd297);
      }else if(effect.type==='boom'||effect.type==='aps'){
        const life=effect.type==='boom'?.5:.4,p=Math.max(0,Math.min(1,1-effect.t/life));
        const grenade=effect.cause==='grenade';
        const radius=Math.max(.48,Math.min(3.5,(effect.r||34)*scale))*(grenade?.65:1);
        const cyan=effect.type==='aps';
        const size=(.20+p*.8)*radius;
        if(p<.86)add(rings,20,x,.046,z,size,1,size,cyan?0x91dff2:0xffca87);
        if(p<.43)add(bursts,104,x,grenade?.12+p*.23:.32+p*.37,z,.35+size*.34,.21+size*.34,.35+size*.34,cyan?0xb4f1f7:0xffbd70);
        for(let i=0;i<4;i++){
          const angle=i*Math.PI/2+.3;
          const cloud=.13+size*.32;
          add(smoke,144,x+Math.cos(angle)*size*.47,grenade?.12+p*.50:.25+p*.84,z+Math.sin(angle)*size*.47,
            cloud,cloud*.8,cloud,cyan?0xafc3c2:0x8a8171);
        }
      }else if(effect.type==='projectileImpact'||effect.type==='armor'){
        const progress=Math.max(0,Math.min(1,1-effect.t/.20));
        for(let i=0;i<4;i++){
          const angle=(effect.angle||0)+Math.PI+(i-1.5)*.45;
          const radius=progress*(.16+i*.067);
          const y=(effect.height??.58)+progress*(i%2?.21:.33);
          add(bursts,104,x+Math.cos(angle)*radius,y,z+Math.sin(angle)*radius,
            .12*(1-progress)+.018,.019,.017,effect.surface==='earth'?0xe6c69a:0xffd384,-angle);
        }
      }
    }

    function render(frame, assets, heightFor, dt) {
      for(const {mesh} of resources)mesh.count=0;
      for(const body of bodies.values())body.root.visible=false;
      const observer=frame.player.inVehicle||frame.player;
      const visible=item=>Math.hypot(item.x-observer.x,item.y-observer.y)<930;
      for(const item of frame.bullets)if(visible(item))showShot(item,frame,assets,heightFor,dt);
      for(const item of frame.grenades||[])if(visible(item)&&canShow(item)){
        const age=Math.max(0,1.5-item.t);
        const y=.12+Math.sin(Math.min(1,age/1.14)*Math.PI)*.88;
        showBody(item,'grenade',assets,item.x*scale,y,item.y*scale,age*7,age*8);
      }
      for(const [item,body] of bodies)if(!body.root.visible){
        scene.remove(body.root);
        bodies.delete(item);
      }
      for(let i=puffs.length-1;i>=0;i--){
        const puff=puffs[i];
        puff.age+=dt;
        if(puff.age>=puff.life){puffs.splice(i,1);continue}
        const growth=1+puff.age*3.7;
        const size=puff.size*growth*Math.min(1,(puff.life-puff.age)*6);
        add(smoke,144,puff.x+puff.age*.21,puff.y+puff.age*.26,puff.z,size,size*.77,size,puff.tint);
      }
      for(const effect of frame.effects)if(visible(effect))showEffect(effect,heightFor);
      for(const {mesh} of resources){
        if(!mesh.count)continue;
        mesh.instanceMatrix.needsUpdate=true;
        if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
      }
    }

    function dispose() {
      for(const {mesh,material,geometry} of resources){
        scene.remove(mesh);
        mesh.dispose();
        material.dispose();
        geometry.dispose();
      }
      for(const body of bodies.values())scene.remove(body.root);
      bodies.clear();
      puffs.length=0;
    }

    return {render,dispose};
  }

  global.CampaignPreviewProjectiles=Object.freeze({create,kindOf});
})(globalThis);
