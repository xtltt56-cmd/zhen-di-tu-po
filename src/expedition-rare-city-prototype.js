(function(global){
  'use strict';
  // Road-aware prototype only. Not registered in the settlement selector.
  const roads = [
    ...[-440,440].map(x=>({from:{x,y:-768},to:{x,y:768},width:60})),
    ...[-265,0,265].map(y=>({from:{x:-1120,y},to:{x:1120,y},width:y===0?66:52})),
    ...[-820,0,820].map(x=>({from:{x,y:-768},to:{x,y:768},width:52})),
  ];
  const P='expedition-';
  const cityTower=['citytower',7.08,7.08], apartment=['b06',10,5.4,{scale:2}],
        office=['cityoffice',4.86,6], shop=['cityshop',4.1,4.36],
        hall=['b03',8,6.5,{scale:1.6}], home=['b07',7,5.2,{scale:1.4}],
        shelter=['trail-shelter',6,4.1], greenhouse=['community-greenhouse',4.74,6.11],
        factory=['factory',5.51,3.58], depot=['b02',12,3.7,{scale:2.4}],
        water=['water-tower',3.5,3.2], board=['board',1.96,.38], stall=['stall',2.20,1.25];
  const make=(prefix,cx,cy,items,npcKeys,crateKeys)=>{
    const point=(item)=>({slot:prefix+'-'+item[0],dx:cx+item[1],dy:cy+item[2]});
    return {prefix, members:items.map(i=>{const [asset,w,h,options]=i[3];return {...point(i),asset:P+asset,w,h,blocked:true,...options};}),
      npcs:npcKeys.map(i=>({...point(i),asset:P+i[3]})),crates:crateKeys.map(point)};
  };
  const sectors=[
    make('residential-west',-820,-510,[
      ['apartments-a',-175,-100,apartment],['apartments-b',167,5,apartment],
      ['house-a',-167,99,home],['house-b',175,-164,home],['greenhouse',-237,-197,greenhouse],
      ['notice',75,117,board],
    ],[['resident-a',-65,-82,'npc-resident'],['resident-b',79,78,'npc']],[
      ['delivery',-77,85],['pantry',125,-85],
    ]),
    make('civic',0,-510,[
      ['hall',-162,-146,hall],['court-office',171,-143,office],['tower',-169,87,cityTower],
      ['public-shop',160,99,shop],['water',-249,-199,water],['notice',73,109,board],
    ],[['clerk',89,83,'npc-clerk'],['patrol',-79,-50,'npc-patrol']],[
      ['records',98,-122],['supplies',-88,152],
    ]),
    make('market-east',820,-510,[
      ['shop-a',-157,-135,shop],['shop-b',158,-138,shop],['shop-c',-170,96,shop],
      ['inn',157,95,apartment],['stall-a',74,-32,stall],['stall-b',76,21,stall],
      ['corner-post',247,-208,shelter],
    ],[['seller-a',103,24,'npc-clerk'],['seller-b',-81,-87,'npc-clerk'],['visitor',-79,86,'npc']],[
      ['goods-a',114,-65],['goods-b',-111,167],
    ]),
    make('works-west',-820,510,[
      ['main-shop',-164,-120,factory],['warehouse',174,-127,depot],['warehouse-east',175,112,depot],
      ['water',-177,113,water],['bench',-104,104,['workbench',1.85,.86]],
      ['outer-storage',-252,206,office],['notice',68,91,board],
    ],[['caretaker',-78,-87,'npc-resident'],['warehouse-clerk',99,-52,'npc-clerk']],[
      ['spares',-103,152],['incoming',109,190],
    ]),
    make('homes-south',0,510,[
      ['apartments-a',-165,-129,apartment],['apartments-b',165,-136,apartment],
      ['home-a',-152,101,home],['home-b',161,105,home],
      ['garden',-243,180,greenhouse],['shelter',218,194,shelter],
    ],[['resident-a',-81,84,'npc-resident'],['resident-b',69,-84,'npc']],[
      ['provisions-a',-112,-69],['provisions-b',94,177],
    ]),
    make('commercial-south',820,510,[
      ['office',-167,-128,office],['shop-a',163,-124,shop],['shop-b',-164,109,shop],
      ['tower',160,109,cityTower],['corner-inn',218,204,apartment],['notice',72,92,board],
    ],[['clerk',84,-81,'npc-clerk'],['patrol',-88,75,'npc-patrol']],[
      ['spare-stock',119,-63],['retail-goods',-102,169],
    ]),
  ];
  const proto={
    name:'六街区城区（候选）', sizeTier:'campaign-size-candidate', radius:1390,
    halfWidth:1120,halfHeight:768,roads,weight:1,layoutKind:'city',
    districts:sectors.map(s=>s.prefix),members:sectors.flatMap(s=>s.members),
    npcs:sectors.flatMap(s=>s.npcs),crates:sectors.flatMap(s=>s.crates),
    infectedMarkers:[{slot:'quarantine-central-marker',asset:P+'return-marker',dx:83,dy:321,w:1.04,h:.46,blocked:false}],
  };
  global.ExpeditionRareCityPrototype=Object.freeze(proto);
  if(typeof module!=='undefined'&&module.exports)module.exports=global.ExpeditionRareCityPrototype;
})(globalThis);

