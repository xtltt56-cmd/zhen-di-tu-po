(function(global){
  'use strict';

  const depth=1.5*SceneScale.metre;
  const moduleLength=4;
  const moduleWidth=2.54;
  const rampLength=2.30;

  function layout(trenches,scale){
    return trenches.map(t=>{
      const x=t.x*scale,z=t.y*scale,length=t.w*scale,width=t.h*scale;
      return {x,z,length,width,ramp:Math.min(length/3,rampLength),
        x0:x-length/2,x1:x+length/2,z0:z-width/2,z1:z+width/2};
    });
  }

  function elevation(cuts,x,z){
    let floor=0;
    for(const cut of cuts){
      if(x<=cut.x0||x>=cut.x1||z<=cut.z0||z>=cut.z1)continue;
      floor=Math.min(floor,-depth*Math.min(1,(x-cut.x0)/cut.ramp,(cut.x1-x)/cut.ramp));
    }
    return floor;
  }

  // The visible floor follows ramps. A step over the side uses the same depth with gravity.
  function settle(actor,floor,dt,alreadyVisible,airborne){
    const current=actor.root.position.y;
    const drop=(actor.previousFloor??floor)-floor;
    actor.previousFloor=floor;
    if(!alreadyVisible||airborne){
      actor.verticalSpeed=0;
      actor.falling=false;
      return airborne&&alreadyVisible?current+(floor-current)*Math.min(1,dt*7):floor;
    }
    actor.falling=(actor.falling||drop>.30)&&current>floor+.008;
    if(!actor.falling){
      actor.verticalSpeed=0;
      return floor;
    }
    actor.verticalSpeed=Math.min(6,(actor.verticalSpeed||0)+dt*10);
    return Math.max(floor,current-actor.verticalSpeed*dt);
  }

  function clip(points,axis,value,side){
    const accepted=[];
    for(let i=0;i<points.length;i++){
      const a=points[i],b=points[(i+1)%points.length];
      const da=(a[axis]-value)*side,db=(b[axis]-value)*side;
      if(da>=0)accepted.push(a);
      if((da>0&&db<0)||(da<0&&db>0)){
        const t=da/(da-db);
        accepted.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);
      }
    }
    return accepted;
  }

  function withoutCut(polygon,cuts){
    let pieces=[polygon];
    for(const c of cuts){
      const next=[];
      for(const poly of pieces){
        let inner=poly;
        for(const [axis,value,side] of [[0,c.x0,1],[0,c.x1,-1],[1,c.z0,1],[1,c.z1,-1]]){
          if(inner.length<3)break;
          const outside=clip(inner,axis,value,-side);
          if(outside.length>=3)next.push(outside);
          inner=clip(inner,axis,value,side);
        }
      }
      pieces=next;
    }
    return pieces;
  }

  global.TrenchTerrain=Object.freeze({depth,moduleLength,moduleWidth,layout,elevation,settle,withoutCut});
})(globalThis);
