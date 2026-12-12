(function(global){
  'use strict';

  const worldUnit=.04;
  const metre=.60;
  const infantry=1.76;
  const boss=1.93;
  // Length and width of the rolling hull. Gun barrels, mirrors and rotors are excluded.
  // police / truck 是自由远征里可驾驶的警车与卡车，沿用它们各自模型的实测外廓。
  const hulls={
    'civil-sedan':[4.90,2.13],'civil-humvee':[4.93,2.56],
    apc:[6.35,2.70],humvee:[4.93,2.31],m1:[7.92,3.66],
    t90m:[6.86,3.48],hstv:[5.80,2.79],bmpt:[6.96,3.55],apache:[15.14,2.55],
    police:[4.90,2.13],truck:[5.40,2.78],
  };
  const building={warehouse:4.8,shelter:3.15,command:4.05,bunker:2.2};
  const height={
    'civil-sedan':1.48,'civil-humvee':2.045,
    apc:2.95,humvee:1.99,m1:2.44,t90m:2.42,hstv:2.40,bmpt:3.44,apache:4.90,
    police:1.62,truck:2.96,
  };
  const worldUnits=metres=>metres*metre/worldUnit;
  const hull=type=>({
    w:worldUnits(hulls[type][0]),h:worldUnits(hulls[type][1]),
    ...(type==='apache'?{offsetX:-7}:{}),
  });
  global.SceneScale=Object.freeze({worldUnit,metre,infantry,boss,building,height,worldUnits,hull});
})(globalThis);
