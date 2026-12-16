(function (global) {
  'use strict';
  const A = 'expedition-';
  const m = (slot, asset, dx, dy, w, h, more = {}) => ({slot,asset:A+asset,dx,dy,w,h,blocked:true,...more});
  const n = (slot, asset, dx, dy, more = {}) => ({slot,asset:A+asset,dx,dy,...more});
  const c = (slot, dx, dy) => ({slot,dx,dy});
  const board = (dx,dy) => m('notice','board',dx,dy,1.96,.38);
  const marker = (dx,dy) => m('return-marker','return-marker',dx,dy,1.04,.46,{blocked:false});
  const rubble = (slot,dx,dy) => m(slot,'debris-chunk',dx,dy,1.2,1.2,{scale:8,lift:.06});
  const crop = (slot,dx,dy) => m(slot,'orchard-tree',dx,dy,.9,.9);
  const quarantine = [
    marker(62,81),rubble('quarantine-rubble-west',-60,-80),
    rubble('quarantine-rubble-east',60,-51),m('quarantine-shelter','trail-shelter',-213,105,6,4.1),
  ];
  // Each template leaves the central crossroads and its two arms clear.
  // Slot names are stable local keys: the placement layer prefixes all of them with the region ID.
  const templates = {
    village:{
      name:'果园村', weight:46, sizeTier:'small', layoutKind:'rural', radius:300,
      members:[board(-62,78),
        m('farmhouse','b07',-128,-121,7,5.2,{scale:1.4}),
        m('barn','b03',126,-111,8,6.5,{scale:1.6}),
        m('greenhouse','community-greenhouse',-138,156,4.74,6.11),
        crop('orchard-a',92,121),crop('orchard-b',146,148),crop('orchard-c',193,113),
        crop('orchard-d',105,206),crop('orchard-e',165,221),
      ],
      npcs:[n('grower','npc-resident',78,166),n('neighbor','npc-resident',-99,92)],
      crates:[c('produce-crate',76,191),c('farm-supply',102,-191)],
      infectedMarkers:quarantine.filter(x=>x.slot!=='quarantine-shelter'),
    },
    town:{
      name:'集市镇', weight:38, sizeTier:'medium', layoutKind:'town', radius:340,
      members:[board(-63,78),
        m('hall','b03',-146,-151,8,6.5,{scale:1.6}),
        m('inn','b06',145,-152,10,5.4,{scale:2}),
        m('shop','cityshop',-125,143,4.10,4.36),
        m('office','cityoffice',149,142,4.86,6),
        m('market','stall',-104,214,2.20,1.25),
        m('shelter','trail-shelter',230,64,6,4.1),
        m('water','water-tower',-234,-87,3.5,3.2),
      ],
      npcs:[n('seller','npc-clerk',-90,194),n('resident-north','npc',55,-123),
        n('resident-south','npc-resident',83,115),n('patrol','npc-patrol',-91,-89)],
      crates:[c('market-goods',-121,187),c('inn-supplies',115,-212),c('office-supplies',207,159)],
      infectedMarkers:quarantine.filter(x=>x.slot!=='quarantine-shelter'),
    },
    city:{
      name:'支线城区', weight:9, sizeTier:'large-candidate', layoutKind:'city', radius:340,
      members:[board(-63,78),
        m('tower','citytower',-143,-144,7.08,7.08),
        m('apartments-north','b06',145,-158,10,5.4,{scale:2}),
        m('apartments-south','b06',-144,160,10,5.4,{scale:2}),
        m('office','cityoffice',132,147,4.86,6),
        m('retail-west','cityshop',-239,-91,4.10,4.36),
        m('retail-east','cityshop',238,-75,4.10,4.36),
        m('retail-south','cityshop',235,123,4.10,4.36),
      ],
      npcs:[n('resident-north','npc',55,-128),n('resident-south','npc-resident',-229,161),
        n('clerk','npc-clerk',185,113),n('patrol','npc-patrol',-106,-77)],
      crates:[c('shop-goods',191,-104),c('moved-box',-178,98),c('office-spares',125,211)],
      infectedMarkers:quarantine.filter(x=>x.slot!=='quarantine-shelter'),
    },
    base:{
      name:'支线营区', weight:5, sizeTier:'large-candidate', layoutKind:'military', radius:340,
      members:[board(-63,78),
        m('gatehouse','airfield-gatehouse',-101,-102,4,4),
        m('stores','airfield-service',-148,156,7.02,5.58),
        m('barracks','airfield-barracks',143,-151,9.42,5.67),
        m('guard','airfield-guard-tower',117,128,3.7,3.7),
        m('water','water-tower',-224,-136,3.5,3.2),
        m('rest-pavilion','trail-shelter',210,128,6,4.1),
      ],
      npcs:[n('watch-north','npc-patrol',80,-95,{faction:'ally'}),
        n('watch-south','npc-patrol',-70,116,{faction:'ally'})],
      crates:[c('supply-a',-111,216),c('supply-b',154,-220)],
      infectedMarkers:quarantine.filter(x=>x.slot!=='quarantine-shelter'),
    },
    factory:{
      name:'支线工厂', weight:2, sizeTier:'medium', layoutKind:'factory', radius:340,
      members:[board(-63,78),
        m('workshop','factory',-129,-124,5.51,3.58),
        m('warehouse','b02',153,-155,12,3.7,{scale:2.4}),
        m('water','water-tower',-120,151,3.5,3.2),
        m('workbench','workbench',154,139,1.85,.86),
        rubble('yard-scrap-a',204,149),rubble('yard-scrap-b',184,186),
      ],
      npcs:[n('caretaker','npc-resident',121,95)],
      crates:[c('stock-parts',-118,-178),c('workshop-box',142,174)],
      infectedMarkers:quarantine,
    },
  };
  for (const t of Object.values(templates)) {
    for (const key of ['members','npcs','crates','infectedMarkers']) { t[key].forEach(Object.freeze); Object.freeze(t[key]); }
    Object.freeze(t);
  }
  const api=Object.freeze({templates:Object.freeze(templates)});
  global.ExpeditionSettlementContent=api;
  if (typeof module!=='undefined' && module.exports) module.exports=api;
})(globalThis);

