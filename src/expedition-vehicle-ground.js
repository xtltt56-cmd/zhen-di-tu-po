(function(g){
  'use strict';
  const limit=Math.tan(22*Math.PI/180);
  const clamp=v=>Math.max(-limit,Math.min(limit,v));
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const norm=v=>{const l=Math.hypot(...v);return v.map(x=>x/l);};
  const mix=(a,b,t)=>a+(b-a)*t;
  const ring=[-1,-.5,0,.5,1].flatMap(x=>[-1,0,1].map(z=>[x,z]));
  function solve({x,z,heading,halfX,halfZ,bottom,heightAt,prior,dt}) {
    if(![x,z,heading,halfX,halfZ,bottom].every(Number.isFinite)||halfX<=0||halfZ<=0)return null;
    const cosine=Math.cos(heading),sine=Math.sin(heading);
    const probe=(u,v)=>heightAt(x+u*cosine-v*sine,z+u*sine+v*cosine);
    const values=[],grid=[];
    for(const [u,v] of ring){
      const along=u*halfX,right=v*halfZ,h=probe(along,right);
      if(!Number.isFinite(h))return null;
      values.push(h);grid.push([along,right]);
    }
    const targetU=clamp(grid.reduce((s,[u],i)=>s+u*values[i],0)/(7.5*halfX*halfX));
    const targetV=clamp(grid.reduce((s,[,v],i)=>s+v*values[i],0)/(10*halfZ*halfZ));
    const blend=Number.isFinite(dt)?1-Math.exp(-Math.max(0,Math.min(dt,.25))*16):1;
    const a=Number.isFinite(prior?.longitudinal)?clamp(mix(prior.longitudinal,targetU,blend)):targetU;
    const b=Number.isFinite(prior?.lateral)?clamp(mix(prior.lateral,targetV,blend)):targetV;
    const forward=norm([cosine,a,sine]),up=norm([-a*cosine+b*sine,1,-a*sine-b*cosine]),side=norm(cross(forward,up));
    let y=-Infinity;
    for(const [u,v] of grid) {
      const px=x+forward[0]*u+side[0]*v+up[0]*bottom, pz=z+forward[2]*u+side[2]*v+up[2]*bottom;
      const h=heightAt(px,pz);
      if(!Number.isFinite(h))return null;
      y=Math.max(y,h-forward[1]*u-side[1]*v-up[1]*bottom);
    }
    return {y:y+.024,forward,up,side,longitudinal:a,lateral:b};
  }
  function cellHeight(u,v,a,b,c,d){return u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);}
  g.ExpeditionVehicleGround=Object.freeze({solve,cellHeight});
})(globalThis);
