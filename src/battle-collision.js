(function (global) {
  'use strict';

  function shape(entity, radius = entity.r || 0, angle = entity.angle || 0) {
    const {x,y,footprint} = entity;
    if (!footprint) return {x,y,radius};
    const c = Math.cos(angle), s = Math.sin(angle);
    const offset=footprint.offsetX||0;
    return {x:x+offset*c,y:y+offset*s,w:footprint.w/2,h:footprint.h/2,c,s};
  }

  function clearance(point, obstacle) {
    const x=point.x-obstacle.x, y=point.y-obstacle.y;
    if (obstacle.w===undefined) return Math.hypot(x,y)-obstacle.radius;
    const dx=Math.abs(x*obstacle.c+y*obstacle.s)-obstacle.w;
    const dy=Math.abs(y*obstacle.c-x*obstacle.s)-obstacle.h;
    return Math.hypot(Math.max(0,dx),Math.max(0,dy))+Math.min(0,Math.max(dx,dy));
  }

  function extent(box, x, y) {
    return Math.abs(x*box.c+y*box.s)*box.w+Math.abs(y*box.c-x*box.s)*box.h;
  }

  function overlaps(a, b) {
    if (a.w===undefined) return clearance(a,b)<a.radius;
    if (b.w===undefined) return clearance(b,a)<b.radius;
    const x=b.x-a.x, y=b.y-a.y;
    for (const [u,v] of [[a.c,a.s],[-a.s,a.c],[b.c,b.s],[-b.s,b.c]]) {
      if (Math.abs(x*u+y*v)>=extent(a,u,v)+extent(b,u,v)) return false;
    }
    return true;
  }

  function circleContact(x,y,dx,dy,r) {
    const offset=x*x+y*y-r*r;
    if(offset<=0)return 0;
    const scale=dx*dx+dy*dy, ahead=x*dx+y*dy;
    const split=ahead*ahead-scale*offset;
    if(!scale||ahead>=0||split<0)return Infinity;
    const t=(-ahead-Math.sqrt(split))/scale;
    return t>=0&&t<=1?t:Infinity;
  }

  function slabContact(x,y,dx,dy,w,h) {
    let start=0,end=1;
    for(const [p,v,bound] of [[x,dx,w],[y,dy,h]]) {
      if(Math.abs(v)<1e-9){if(Math.abs(p)>bound)return Infinity;continue}
      const a=(-bound-p)/v,b=(bound-p)/v;
      start=Math.max(start,Math.min(a,b));end=Math.min(end,Math.max(a,b));
      if(start>end)return Infinity;
    }
    return start;
  }

  function segmentContact(a,b,obstacle,padding=0) {
    const x=a.x-obstacle.x,y=a.y-obstacle.y,dx=b.x-a.x,dy=b.y-a.y;
    if(obstacle.w===undefined)return circleContact(x,y,dx,dy,obstacle.radius+padding);
    const {c,s,w,h}=obstacle;
    const u=x*c+y*s,v=y*c-x*s,du=dx*c+dy*s,dv=dy*c-dx*s;
    if(!padding)return slabContact(u,v,du,dv,w,h);
    // A disc swept against a rectangle has rounded corners. Keep those corners
    // round so an opening stays as wide for projectiles as it is for movement.
    let contact=Math.min(slabContact(u,v,du,dv,w+padding,h),slabContact(u,v,du,dv,w,h+padding));
    for(const i of [-1,1])for(const j of [-1,1])contact=Math.min(contact,circleContact(u-i*w,v-j*h,du,dv,padding));
    return contact;
  }

  function insideMap(obstacle, map) {
    const rx=obstacle.w===undefined?obstacle.radius:extent(obstacle,1,0);
    const ry=obstacle.w===undefined?obstacle.radius:extent(obstacle,0,1);
    return obstacle.x-rx>=(map.x0??0)&&obstacle.y-ry>=(map.y0??0)&&obstacle.x+rx<=map.w&&obstacle.y+ry<=map.h;
  }

  function findExitPosition(body,radius,map,obstacles,occupied=[],heading=0){
    const slots=[];
    if(body.w===undefined){
      for(let i=0;i<32;i++){
        const angle=heading+Math.PI/2+i*Math.PI/16;
        const dx=Math.cos(angle),dy=Math.sin(angle);
        slots.push([body.x+body.radius*dx,body.y+body.radius*dy,dx,dy]);
      }
    }else{
      const {x,y,w,h,c,s}=body;
      const add=(u,v,du,dv)=>slots.push([x+c*u-s*v,y+s*u+c*v,c*du-s*dv,s*du+c*dv]);
      const stations=half=>{
        const count=Math.ceil(half/Math.max(1,radius/3)),values=[0];
        for(let i=1;i<=count;i++)values.push(half*i/count,-half*i/count);
        return values;
      };
      for(const u of stations(w))for(const side of [1,-1])add(u,side*h,0,side);
      for(const v of stations(h))for(const end of [-1,1])add(end*w,v,end,0);
      for(const u of [-1,1])for(const v of [-1,1])for(const angle of [Math.PI/8,Math.PI/4,3*Math.PI/8])
        add(u*w,v*h,u*Math.cos(angle),v*Math.sin(angle));
    }

    // Prefer stepping next to the hull. Extend a clear exit to space out the crew.
    for(const extra of [0,radius,2*radius,3*radius]){
      for(const [x,y,dx,dy] of slots){
        const near={x:x+dx*(radius+.05),y:y+dy*(radius+.05)};
        const point={x:near.x+dx*extra,y:near.y+dy*extra};
        if(!insideMap({...point,radius},map)||!insideMap({...near,radius},map))continue;
        if(occupied.some(o=>Math.hypot(point.x-o.x,point.y-o.y)<radius+o.r))continue;
        if(obstacles.some(o=>clearance(near,o)<radius||
          (extra>0&&segmentContact(near,point,o,radius)<1)))continue;
        return point;
      }
    }
    return null;
  }

  function stopAtContact(start,end,obstacles,padding){
    let contact=Infinity;
    for(const obstacle of obstacles)contact=Math.min(contact,segmentContact(start,end,shape(obstacle),padding));
    if(!Number.isFinite(contact))return {x:end.x,y:end.y,blocked:false};
    const dx=end.x-start.x,dy=end.y-start.y;
    const safe=Math.max(0,contact-0.05/Math.max(.05,Math.hypot(dx,dy)));
    return {x:start.x+dx*safe,y:start.y+dy*safe,blocked:true};
  }

  global.BattleCollision=Object.freeze({shape,clearance,overlaps,segmentContact,insideMap,findExitPosition,stopAtContact});
})(globalThis);
