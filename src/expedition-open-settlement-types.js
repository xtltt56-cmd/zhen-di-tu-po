(function(g){
'use strict';
const small=g.ExpeditionSettlementContent?.templates;
const rare=g.ExpeditionRareCityPrototype;
if(!small||!rare)throw Error('Load settlement content and rare city prototype before open settlement types');
const line=(x,y,X,Y,width=58)=>({from:{x,y},to:{x:X,y:Y},width});
const road=(w,h)=>[line(-w,0,w,0),line(0,-h,0,h)];
const prop=(slot,asset,dx,dy,w,h,more={})=>({slot,asset:'expedition-'+asset,dx,dy,w,h,blocked:true,...more});
const person=(slot,asset,dx,dy)=>({slot,asset:'expedition-'+asset,dx,dy});
const point=(slot,dx,dy)=>({slot,dx,dy});
const svc=(slot,kind,dx,dy)=>({slot,kind,dx,dy});
const base=(name,layoutKind,halfWidth,halfHeight,objects={},roadList=road(halfWidth,halfHeight))=>({
 name,layoutKind,halfWidth,halfHeight,weight:1,roads:roadList,
 members:[],npcs:[],crates:[],infectedMarkers:[],services:[],...objects,
});
const profiles={
 village:base(small.village.name,'rural',340,320,{...small.village}),
 town:base(small.town.name,'town',370,350,{...small.town,services:[svc('market-counter','buy',-97,192)]}),
 factory:base('货运工厂','factory',420,380,{...small.factory,
    members:[...small.factory.members,prop('freight-depot','b02',274,235,12,3.7,{scale:2.4}),prop('freight-gate','airfield-gatehouse',-245,113,4,4)],
    services:[svc('workshop-counter','dismantle',154,118)],
 }),
 shop:base('国道供销站','town',260,250,{
  members:[prop('store','cityshop',-99,-92,4.1,4.36,{scale:2}),prop('loading-shelter','trail-shelter',-177,-134,6,4.1),prop('outdoor-counter','stall',-83,-146,2.2,1.25),prop('supply-yard','b02',137,131,12,3.7,{scale:1.7})],
  npcs:[person('clerk','npc-clerk',-60,-172)],crates:[point('stock',132,171)],
  services:[svc('sales','buy',-54,-146)],
 }),
 outpost:base('荒野补给据点','rural',300,280,{
  members:[prop('trail-hut','trail-shelter',-108,-97,6,4.1,{scale:1.5}),prop('ranger-house','b07',112,-116,7,5.2,{scale:1.4}),prop('lookout','airfield-guard-tower',134,123,3.7,3.7),prop('survey-board','board',-122,106,1.96,.38)],
  npcs:[person('ranger','npc-resident',102,-150)],crates:[point('forgotten-pack',110,170),point('emergency-cache',-124,150)],
  services:[svc('ranger-board','survey',-122,124)],
 }),
 wetland:base('芦苇湾观测点','rural',320,260,{
  members:[prop('shore-observatory','trail-shelter',-92,106,6,4.1,{scale:1.6}),
   prop('shore-deck','wetland-ex-wt01',102,138,8,6,{blocked:false}),prop('shore-stones','wetland-ex-wt01-stones',102,138,8,6,{blocked:false}),
   prop('ranger-board','board',-94,150,1.96,.38)],
  npcs:[person('observer','npc-resident',-25,174)],crates:[point('survey-gear',-122,172)],
  services:[svc('lookout','observe',102,119)],shoreEdge:'south',
  shorePath:[{x:0,y:25},{x:0,y:119},{x:102,y:119}],
 },[line(-320,0,320,0),line(0,-260,0,0)]),
 infection:base('封闭检疫区','rural',340,320,{
  members:[prop('quarantine-check','airfield-gatehouse',-102,-107,4,4),prop('isolation-ward','b03',132,-119,8,6.5,{scale:2}),prop('medical-store','b02',-146,139,12,3.7,{scale:1.8}),prop('warning','board',-77,63,1.96,.38)],
  npcs:[person('patient-a','npc-resident',94,-206),person('patient-b','npc',-40,180),person('patient-c','npc-patrol',177,110)],
  crates:[point('medical-cache',-124,190),point('isolation-crate',142,-208)],
  alwaysInfected:true,
 }),
};
for(const key of ['village','town']){const t=profiles[key];t.halfWidth=key==='village'?340:370;t.halfHeight=key==='village'?320:350;}
const width=1220,height=1024;
const cityRoads=rare.roads.map(r=>r.from.x===r.to.x?line(r.from.x,-height,r.to.x,height,r.width):line(-width,r.from.y,width,r.to.y,r.width));
cityRoads.push(line(-width,-795,width,-795,52),line(-width,795,width,795,52));
const extensions=[
 ['residential-west',-1040,-914,'b07',7,5.2],['civic',-180,-926,'b03',8,6.5],
 ['market-east',1012,-925,'cityshop',4.1,4.36],['works-west',-1024,922,'b02',12,3.7],
 ['homes-south',209,921,'community-greenhouse',4.74,6.11],['commercial-south',1016,933,'cityoffice',4.86,6],
];
profiles.city={...rare,name:'六街区城区',halfWidth:width,halfHeight:height,radius:1593,roads:cityRoads,
 members:[...rare.members,...extensions.map(a=>prop(a[0]+'-extension',...a.slice(3,4),a[1],a[2],a[4],a[5],{scale:1.4}))],
 npcs:[...rare.npcs,...extensions.map(a=>person(a[0]+'-outer-visitor','npc-resident',a[1]+39,a[2]+80*Math.sign(-a[2])))],
 crates:[...rare.crates,...extensions.map(a=>point(a[0]+'-outer-supply',a[1]-46,a[2]+49))],
 services:[svc('civic-trade','buy',160,-386),svc('works-dismantle','dismantle',-924,592)],
};
const api={templates:Object.freeze(profiles)};g.ExpeditionOpenSettlementTypes=Object.freeze(api);
if(typeof module!=='undefined'&&module.exports)module.exports=g.ExpeditionOpenSettlementTypes;
})(globalThis);






