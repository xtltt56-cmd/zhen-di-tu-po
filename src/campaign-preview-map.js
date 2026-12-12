(function (global) {
  'use strict';

  // The preview uses the same ground coordinates as the campaign simulation.
  const entry = { x: 135, y: 990, name: '南侧入口', kind: 'entry' };
  const checkpoint = { x: 735, y: 560, name: '前沿检查点', kind: 'approach' };
  const compound = { x: 1080, y: 385, name: '哨站营区', kind: 'objective' };
  const rally = { x: 1365, y: 112, name: '北侧增援区', kind: 'objective' };
  const trainingRange = { x: 770, y: 1155, name: '训练靶区', kind: 'objective' };
  const eastDepot = { x: 1770, y: 535, name: '东部转运站', kind: 'support' };
  const southYard = { x: 1100, y: 1260, name: '南部补给场', kind: 'support' };
  const exit = { x: 2040, y: 280, name: '东部撤离区', kind: 'exit' };
  const road = [entry, { x: 735, y: 990 }, checkpoint, { x: 735, y: 185 },
    { x: 1585, y: 185 }, { x: 1585, y: 535 }, eastDepot, { x: 2040, y: 535 }, exit];
  const bypass = [entry, { x: 135, y: 1260 }, southYard, { x: 1540, y: 1260 },
    { x: 1880, y: 980 }, { x: 1880, y: 535 }];
  const flank = [entry, { x: 180, y: 625 }, { x: 315, y: 560 }, checkpoint];
  const levels = { name: '边境哨站 · 3D 样板', w: 2200, h: 1520, goal: exit, entry: 'tunnel', exit: 'heli', theme: '#716d51' };
  // Blender's -Y faces out of the entrance. glTF converts that axis to +Z.
  const portalRamp = [[-3.15,-.70],[.10,-.12],[1.76,.025]];
  const portalHalfWidth = 1.10;
  const portalCut = { halfWidth:1.08, rear:-3.14, front:1.47 };
  const worldUnit = global.SceneScale.worldUnit;
  function portals(layout){
    const result=[];
    if(layout.level.entry==='tunnel'){
      const angle=Math.PI/3;
      result.push({x:layout.entry.x-78,y:layout.entry.y+40,fx:Math.sin(angle),fz:Math.cos(angle),angle});
    }
    if(layout.level.exit==='tunnel'&&!layout.factory)result.push({x:layout.exit.x,y:layout.exit.y-40,fx:0,fz:1,angle:0});
    return result;
  }
  function portalFloor(portals,point){
    for(const portal of portals){
      const dx=(point.x-portal.x)*worldUnit,dz=(point.y-portal.y)*worldUnit;
      const x=dx*portal.fz-dz*portal.fx,z=dx*portal.fx+dz*portal.fz;
      if(Math.abs(x)>portalHalfWidth||z<portalRamp[0][0]||z>portalRamp.at(-1)[0])continue;
      const index=z<portalRamp[1][0]?0:1;
      const [rear,bottom]=portalRamp[index],[front,top]=portalRamp[index+1];
      return bottom+(top-bottom)*(z-rear)/(front-rear);
    }
    return null;
  }
  const vehicleFootprints=Object.fromEntries(
    ['apc','t90m','hstv','humvee','m1','bmpt','apache','police','truck','civil-sedan','civil-humvee'].map(type=>[type,global.SceneScale.hull(type)])
  );
  function isAirborne(vehicle,player){
    return !!(vehicle?.airborne&&!vehicle.dead&&
      (player?.inVehicle===vehicle||vehicle.enemyCrew>0||vehicle.crew?.some(unit=>!unit.dead)));
  }
  const covers = [
    [392, 816, 87, 'building', 'warehouse'], [605, 783, 66, 'building', 'shelter'],
    [436, 661, 61, 'building', 'shelter'], [569, 461, 70, 'building', 'bunker'],
    [298, 339, 100, 'building', 'warehouse'], [450, 288, 54, 'building', 'shelter'],
    [951, 820, 99, 'building', 'warehouse'], [1149, 901, 71, 'building', 'shelter'],
    [945, 580, 64, 'building', 'shelter'], [1130, 548, 93, 'building', 'warehouse'],
    [968, 350, 79, 'building', 'warehouse'], [1128, 297, 72, 'building', 'command'],
    [1279, 457, 57, 'building', 'shelter'], [578, 201, 70, 'building', 'warehouse'],
    [302, 902, 26, 'crate'], [468, 913, 30, 'crate'], [547, 851, 32, 'sand'],
    [280, 746, 31, 'sand'], [355, 615, 26, 'sand'], [597, 619, 30, 'sand'],
    [870, 465, 31, 'sand'], [1000, 465, 32, 'sand'], [1197, 430, 34, 'sand'],
    [1281, 318, 29, 'crate'], [1293, 699, 45, 'sand'], [820, 697, 27, 'sand'],
    [854, 268, 27, 'crate'], [1181, 245, 22, 'crate'],
    [1470, 345, 67, 'building', 'bunker'], [1745, 335, 109, 'building', 'warehouse'],
    [1900, 378, 77, 'building', 'command'], [2138, 440, 59, 'building', 'shelter'],
    [1695, 687, 91, 'building', 'warehouse'], [2062, 745, 93, 'building', 'warehouse'],
    [1738, 920, 74, 'building', 'bunker'], [2060, 1050, 84, 'building', 'shelter'],
    [340, 1400, 67, 'building', 'shelter'], [540, 1154, 65, 'building', 'bunker'],
    [838, 1400, 109, 'building', 'warehouse'], [1220, 1418, 91, 'building', 'warehouse'],
    [1423, 1148, 76, 'building', 'shelter'], [1775, 1354, 87, 'building', 'warehouse'],
    [1110, 1160, 30, 'crate'], [961, 1341, 31, 'sand'], [1660, 460, 28, 'crate'],
    [1810, 613, 28, 'sand'], [1955, 615, 26, 'crate'], [1996, 904, 30, 'sand', 'road-barrier'],
  ].map(([x, y, r, type, model]) => {
    const [w,h]=type==='building'?[1.61,1.02]:type==='sand'?[1.57,.96]:[1.30,1.21];
    const cover={x,y,r,type,model,footprint:{w:r*w,h:r*h},hp:type==='building'?999:type==='sand'?150:50};
    return type==='building'&&global.BuildingDamage?global.BuildingDamage.configure(cover,model):cover;
  });

  global.CampaignPreviewMap = {
    level: levels, entry, checkpoint, compound, rally, trainingRange, eastDepot, southYard, exit, road, flank, bypass, covers,
    vehicleFootprints, isAirborne, portals, portalFloor, portalCut,
    vehicle: { x: 176, y: 930 },
    t90mShowcase: { x: 85, y: 885 },
    hstvShowcase: { x: 245, y: 878 },
    supportBay: { x: 330, y: 1065 },
    supportParking: {m1:{x:330,y:1085},bmpt:{x:330,y:1085},apache:{x:330,y:1137}},
    rangeTarget: { x: 1755, y: 440 },
    trainingVehicles: [
      ['humvee',330,1065],['m1',420,1065],['bmpt',510,1065],['apache',633,1128],
    ],
    trainingTargets: [
      ['rifle',685,1140],['mg',737,1180],['sniper',802,1130],['engineer',864,1180],
    ],
    trainingArmor: [['apc',773,1280],['hstv',867,1262]],
    trenches: [{ x: 426, y: 531, w: 182, h: 38 }, { x: 1044, y: 724, w: 194, h: 42 },
      { x: 1725, y: 795, w: 194, h: 42 }, { x: 1090, y: 1378, w: 182, h: 38 }],
    defenders: [
      ['rifle', 830, 515], ['rifle', 868, 399], ['mg', 1038, 426],
      ['rifle', 1117, 392], ['rifle', 1204, 363], ['sniper', 1250, 268],
      ['engineer', 1140, 431], ['rifle', 1035, 271], ['rifle', 872, 314],
    ],
    counterattack: [['rifle', 1288, 106], ['rifle', 1365, 100], ['mg', 1447, 128]],
    pickups: [{ x: 260, y: 565, type: 'med' }, { x: 641, y: 982, type: 'armor' }, { x: 661, y: 535, type: 'point' },
      { x: 1125, y: 1298, type: 'armor' }, { x: 1700, y: 583, type: 'med' }, { x: 1980, y: 492, type: 'point' }],
    navigation: { entry, approach: checkpoint, objective: compound, exit, landmarks: [entry, checkpoint, compound, southYard, eastDepot, exit], route: road },
  };
})(globalThis);
