(function(global){
  'use strict';
  // Fictional gameplay compounds, intentionally not reproducing any real base.
  const A='expedition-', F='airfield-';
  const rect=(slot,asset,dx,dy,w,h,more={})=>({slot,asset:A+asset,dx,dy,w,h,blocked:true,...more});
  const n=(slot,dx,dy,faction)=>({slot,asset:A+'npc-patrol',dx,dy,faction});
  const c=(slot,dx,dy)=>({slot,dx,dy});
  const road=(x,y,u,v,width)=>({from:{x,y},to:{x:u,y:v},width});
  const H=rect;
  const kit={
    gate:[F+'gatehouse',4,4], store:[F+'service',7.02,5.58], quarters:[F+'barracks',9.42,5.67],
    garage:[F+'hangar',14.2,12.2], repair:[F+'maintenance',17.2,11.1], guard:[F+'guard-tower',3.7,3.7],
    room:['trail-shelter',6,4.1,{scale:1.4}], water:['water-tower',3.52,3.23], board:['board',1.96,.38],
    bench:['workbench',1.85,.86], counter:['counter',1.1,.55], cargo:[F+'cargo',3.15,2.30],
    pole:[F+'mast',2.5,2.5], tower:[F+'tower',5.4,4.6], round:[F+'radome',7.4,7.4],
    fuel:[F+'fuel',6.1,6.1], wall:[F+'wall',8.02,.88], depot:['b02',12,3.7,{scale:2.4}],
    hall:['b03',8,6.5,{scale:1.6}], plant:['community-greenhouse',4.74,6.11],
  };
  const section=(name,x,y,rows,npcs,crates,faction)=>{
    const point=(id,dx,dy)=>[name+'-'+id,x+dx,y+dy];
    return {name,
      members:rows.map(([id,k,dx,dy,more])=>{const [asset,w,h,opt]=kit[k];const [slot,px,py]=point(id,dx,dy);return H(slot,asset,px,py,w,h,{...opt,...more});}),
      npcs:npcs.map(([id,dx,dy])=>n(...point('npc-'+id,dx,dy),faction)),
      crates:crates.map(([id,dx,dy])=>c(...point('loot-'+id,dx,dy)))};
  };
  const u='ally',s='enemy';
  const US=[
    section('blue-quarters',-865,-570,[
      ['quarters-a','quarters',-145,-112],['quarters-b','quarters',139,-112],['room','room',-177,137],['plant','plant',150,137],
      ['notice','board',-44,115],['water','water',-316,-266],['post','guard',-328,244],
    ],[['watch-a',-61,-95],['watch-b',93,84]],[['bedding',40,-127],['food',-93,184]],u),
    section('blue-services',0,-570,[
      ['workshop','repair',-168,-105],['receipts','store',151,-108],['bench','bench',-91,58],['notice','board',55,132],
      ['shelter','room',153,113],['outer-water','water',296,-325],['yard-cargo','cargo',246,144],
    ],[['clerk',88,-68],['watch',-113,112]],[['supplies',63,150],['repair-stock',-173,134]],u),
    section('blue-monitor',865,-570,[
      ['monitor','tower',-149,-106],['round','round',149,-108],['mast','pole',-147,133],['dispatch','store',142,141],
      ['notice','board',60,102],['post','guard',332,-307],['spares','cargo',-248,-177],
    ],[['watch-a',72,-77],['watch-b',-86,137]],[['beacon',68,70],['service',-180,-190]],u),
    section('blue-freight',-865,570,[
      ['warehouse','depot',-146,-116],['cargo-a','cargo',145,-128],['cargo-b','cargo',209,-98],['cargo-c','cargo',155,138],
      ['tickets','store',-159,135],['post','guard',-332,314],['water','water',-326,-188],
    ],[['yard-a',-80,83],['yard-b',83,-81]],[['freight',92,106],['tools',-105,-190]],u),
    section('blue-community',0,570,[
      ['hall','hall',-142,-113],['room','room',147,-118],['plant','plant',-154,147],['quarters','quarters',154,133],
      ['notice','board',55,105],['bench','bench',-65,136],['raised-water','water',73,318],
    ],[['watch-a',-73,89],['watch-b',69,-123]],[['produce',-106,-184],['stock',62,173]],u),
    section('blue-motor-yard',865,570,[
      ['garage','garage',151,-118],['shop','store',-147,-125],['water','water',-146,142],['spares','store',148,137],
      ['outer-cargo','cargo',332,303],['notice','board',-52,114],['bench','bench',73,145],
    ],[['crew-a',-84,-71],['crew-b',68,104]],[['oil',-187,191],['spares',119,-230]],u),
  ];
  const SU=[
    section('red-entry',-865,-570,[
      ['gate','gate',-157,-133],['tower','guard',151,-118],['quarters','quarters',-146,135],['monitor','tower',157,135],
      ['west-wall','wall',-299,-185],['notice','board',-58,130],['fuel','fuel',-247,-266],
    ],[['sentry-a',-78,-100],['sentry-b',71,90]],[['books',-93,-187],['stock',83,172]],s),
    section('red-ring-store',0,-570,[
      ['depot','depot',-143,-125],['fuel','fuel',151,-128],['cargo-a','cargo',-145,124],['cargo-b','cargo',155,110],
      ['yard-cargo','cargo',219,155],['lookout','guard',288,-321],['fence','wall',308,-153],
    ],[['guard-a',-60,-86],['guard-b',80,82]],[['west-supply',-82,164],['east-supply',190,-199]],s),
    section('red-station',865,-570,[
      ['radome','round',-150,-125],['tower','tower',147,-125],['store','store',-147,145],['marshal','hall',150,124],
      ['mast','pole',-45,128],['guard','guard',335,-309],['cargo','cargo',251,-181],
    ],[['station-a',-78,104],['station-b',77,-97]],[['records',-106,-200],['rations',80,187]],s),
    section('red-lower-quarters',-865,570,[
      ['quarters-a','quarters',-143,-125],['quarters-b','quarters',147,-135],['hall','hall',-152,129],['room','room',145,130],
      ['outer-post','guard',-332,313],['west-wall','wall',-299,-169],['well','water',242,221],
    ],[['sentry-a',76,-83],['sentry-b',-76,119]],[['canteen',-98,-195],['provisions',76,159]],s),
    section('red-repair',0,570,[
      ['repair-yard','repair',-168,-141],['garage','garage',156,-132],['bench','bench',-137,138],['depot','depot',152,133],
      ['notice','board',-66,122],['guard','guard',268,280],['outer-water','water',73,318],
    ],[['mechanic',-106,91],['guard',92,93]],[['receipts',-157,189],['supplies',-70,-33]],s),
    section('red-transport',865,570,[
      ['huge-store','depot',-148,-120],['fuel','fuel',151,-119],['quarters','quarters',-150,128],['bay','store',156,144],
      ['post','guard',335,317],['cargo','cargo',252,167],['fence','wall',301,-196],
    ],[['yard-a',-78,65],['yard-b',84,-73]],[['equipment',-89,-182],['goods',95,198]],s),
  ];
  const bound={halfWidth:1230,halfHeight:920,radius:1540};
  const common=[road(-1230,0,1230,0,68),road(0,-920,0,920,62)];
  const extra=(a)=>a.flatMap(([x,y])=>[rect('quarantine-rubble-'+(x<0?'west':'east')+'-'+(y<0?'north':'south'),'debris-chunk',x,y,1.2,1.2,{scale:8,lift:.06}),rect('quarantine-marker-'+(x<0?'west':'east')+'-'+(y<0?'north':'south'),'return-marker',x+29,y+13,1.04,.46,{blocked:false})]);
  function combine(name,sections,roads,infectedMarkers,entranceMarkers){
    return {name,...bound,roads,entrances:[{x:-1230,y:0},{x:1230,y:0},{x:0,y:-920},{x:0,y:920}],districts:sections.map(q=>q.name),members:sections.flatMap(q=>q.members).concat(entranceMarkers),npcs:sections.flatMap(q=>q.npcs),crates:sections.flatMap(q=>q.crates),infectedMarkers};
  }
  const templates={
    usbase:combine('外围美军营地',US,[...common,road(-420,-920,-420,920,57),road(420,-920,420,920,57),
      road(-1230,-260,1230,-260,54),road(-1230,260,1230,260,54),
      road(-865,-920,-865,920,54),road(865,-920,865,920,54)],extra([[-1120,-160],[1120,160]]),[rect('blue-entry-west-marker','marker',-1150,83,.8,.55,{blocked:false}),rect('blue-entry-east-marker','marker',1150,-83,.8,.55,{blocked:false})]),
    sovietbase:combine('外围苏军营地',SU,[...common,road(-420,-920,-420,920,58),road(420,-920,420,920,58),
      road(-1230,-245,420,-245,55),road(-420,245,1230,245,55),
      road(-865,-920,-865,245,54),road(865,-245,865,920,54),
      road(-1230,335,-420,335,55),road(420,-333,1230,-333,55)],extra([[-1120,167],[1120,-173]]),[rect('red-entry-west-board','board',-1150,-90,1.96,.38),rect('red-entry-east-board','board',1150,92,1.96,.38)]),
  };
  const frozen=Object.freeze(templates);
  global.ExpeditionFactionBaseTemplates=Object.freeze({templates:frozen});
  global.ExpeditionSettlementTypesV4=Object.freeze({templates:Object.freeze({...global.ExpeditionSettlementTypesV4?.templates,...frozen})});
  if(typeof module!=='undefined'&&module.exports)module.exports={templates:frozen};
})(globalThis);
