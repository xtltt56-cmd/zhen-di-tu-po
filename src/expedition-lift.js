// A cutaway lift scene in metres. One continuous camera tracks the passenger.
// Floor 0 is the courtyard. The shaft never participates in world persistence.
(function(global){
 'use strict';
 const depth=7.2;
 const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
 function pose(up,t){
   const travel=ease((t-.20)/.60);
   return {height:-depth*(up?1-travel:travel),shut:ease((t-.025)/.15)-ease((t-.825)/.15),
     stage:t<.2?'关门':t<.8?(up?'上行':'下行'):'开门'};
 }
 function create(T,finish,own,kit){
   const scene=new T.Scene(),camera=new T.PerspectiveCamera(40,1,.08,50);
   const car=new T.Group();car.name='Lift / cab';scene.add(car);
   const rider=new T.Group();rider.scale.setScalar(1/global.SceneScale.metre);rider.position.x=.38;car.add(rider);

   const plane=own(new T.PlaneGeometry(1,1)),geo=own(new T.BoxGeometry());
   const {steel,light}=global.ShelterFinish.palette;
   const warm=own(new T.MeshBasicMaterial({color:light}));
   const cool=own(new T.MeshBasicMaterial({color:0x87efdb}));
   const skin=own(finish.coat(new T.MeshStandardMaterial({vertexColors:true}),'steel'));
   function mount(frame,parent,mat=skin){
     const part=kit.getObjectByName('Lift_'+frame).clone();
     part.material=mat;parent.add(part);return part;
   }
   scene.background=new T.Color(0x0a1619);
   mount('Shaft',scene);mount('WarmShaft',scene,warm);
   mount('Cab',car);mount('WarmCab',car,warm);mount('CoolCab',car,cool);
   const leaves=[mount('Left',car),mount('Right',car)];
   leaves[0].name='Lift / left';leaves[1].name='Lift / right';
   const wire=own(finish.coat(new T.MeshStandardMaterial({color:steel}),'steel'));
   const ropes=[-1,1].map(a=>{
     const cable=new T.Mesh(geo,wire);cable.position.x=a*1.14;scene.add(cable);
     return cable;
   });
   function mark(parent,x,y,z,w,h,material){
    const o=new T.Mesh(plane,material);o.position.set(x,y,z);o.scale.set(w,h,1);parent.add(o);
   }

   for(const a of [-1,1])for(const y of [0,-depth]){
     mark(scene,a*3.68,y+1.32,-.975,2.04,.84,finish.panel(y===0?'G':'B1'));
   }
   mark(car,0,2.93,1.275,1.14,.41,finish.panel('LIFT 01'));
   mark(car,0,-.12,1.24,3.6,.21,finish.stripe());
   const halo=own(new T.MeshBasicMaterial({color:0x0a1113,transparent:true,opacity:.48}));
   const shadow=new T.Mesh(own(new T.CircleGeometry(.41,24)),halo);
   shadow.rotation.x=-Math.PI/2;shadow.position.set(.38,.032,0);car.add(shadow);
   const sun=new T.DirectionalLight(0xffeed0,2.15);sun.position.set(-4,6,5);
   const fill=new T.DirectionalLight(0xc2efff,1.03);fill.position.set(3,1,4);
   scene.add(sun,fill,new T.HemisphereLight(0xfffcf5,0x91ada7,1.24));
   function draw(renderer,up,t,w,h){
    const p=pose(up,t);
    car.position.y=p.height;
    // Pools of light at both landings and a dimmer interval in the shaft.
    const pass=Math.sin(Math.PI*p.height/depth)**2;
    sun.intensity=2.15-pass*.86;fill.intensity=1.03+pass*.27;
    cool.color.setHex(p.shut>.01?0xffb347:0x87efdb);
    leaves.forEach((o,i)=>{o.position.x=(i?1:-1)*(1.99-p.shut*1.32)});
    ropes.forEach(o=>{o.scale.set(.057,7-p.height,.057);o.position.y=6.68+p.height*.5});
    camera.aspect=w/Math.max(h,1);
    const distance=Math.max(7.7,6.75/Math.max(.28,camera.aspect));
    camera.position.set(.68,p.height+2.94,distance);
    camera.lookAt(0,p.height+1.43,0);camera.updateProjectionMatrix();
    renderer.render(scene,camera);return p;
   }
   return {rider,draw};
 }
 global.ExpeditionLift=Object.freeze({create,pose});
})(globalThis);
