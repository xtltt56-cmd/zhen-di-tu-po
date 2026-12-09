(function (global) {
  'use strict';

  // 自由远征模式层。只提供远征自己的规则：地图、区块与种子、迷雾、基地、
  // 采集与入库、拆解制作、交易、修桥绕行和独立存档。渲染、相机、键鼠、
  // 移动碰撞、地形接地、角色比例与动画、HUD、音效和画质全部走战役 3D 共享层。

  const SAVE_KEY_V1 = 'expedition_freeroam_save_v1';
  const BACKUP_KEY_V1 = SAVE_KEY_V1 + '_backup';
  // v2 使用独立键：旧 v1 入口和旧档保持可读，v2 只记录种子、版本、位置、迷雾、
  // 玩家造成的变化、背包和任务状态，不保存整张生成地图。
  const SAVE_KEY = 'expedition_freeroam_save_v2';
  const BACKUP_KEY = SAVE_KEY + '_backup';
  const SCHEMA = 2;
  const DEFAULT_SEED = 20261205;
  // 内测种子入口：只在显式 ?seed=数字 时覆盖，正常入口仍用默认种子。
  let seedQuery = NaN;
  try {
    const rawSeed = new URLSearchParams(global.location?.search || '').get('seed');
    seedQuery = rawSeed === null ? NaN : Number(rawSeed);
  } catch { /* Node 夹具无 URLSearchParams */ }
  const SEED = Number.isInteger(seedQuery) && seedQuery >= 0 ? seedQuery : DEFAULT_SEED;
  const GENERATOR_VERSION = global.ExpeditionWorld?.GENERATOR_VERSION || 'expedition-procgen-2.0.0';
  const UNIT = global.SceneScale.worldUnit;

  // ---------------------------------------------------------------- 地图
  // 1 游戏单位 = 1/15 m。基地在西，村镇居中，河岸栈桥在东。
  const level = {
    name: '自由远征 · 基地与东岸', w: 3000, h: 1500,
    goal: { x: 2021, y: 760 }, entry: 'base', exit: 'base', theme: '#5d5a42',
    // 二期外围：固定地图只作为基地/村镇/栈桥锚点，越过东、南边界后由
    // expedition-world.js 按种子生成区块。campaign-preview-3d 只读这两个字段。
    seed: SEED, streaming: true,
  };
  const base = { x: 360, y: 760, name: '基地', kind: 'entry' };
  const village = { x: 1250, y: 760, name: '村镇', kind: 'objective' };
  const landing = { x: 1960, y: 760, name: '河岸栈桥', kind: 'objective' };
  const farBank = { x: 2255, y: 700, name: '东岸', kind: 'support' };
  const depot = { x: 392, y: 704, name: '入库点', kind: 'support' };
  const dismantleBench = { x: 510, y: 820, name: '拆解台', kind: 'support' };
  const road = [base, { x: 800, y: 760 }, village, { x: 1750, y: 760 }, landing];
  const detour = [{ x: 1900, y: 760 }, { x: 1900, y: 1300 }, { x: 2300, y: 1300 }, farBank];
  const flank = [];

  // 河道：x 2000..2042，y 0..1150。只在南端留免费绕行口。
  const RIVER = { x0: 2000, x1: 2042, y0: 0, y1: 1150 };
  const BRIDGE = { x: 2021, y: 760, span: 60, width: 30 };
  // 给半径 14 的步兵留下与桥面宽度对应的可走区域。
  const BRIDGE_COLLISION_HALF_GAP = BRIDGE.width / 2 + 14;
  const EXPOSURE = { x0: 2280, x1: 2460, y0: 872, y1: 1100, duration: 6000 };

  // 真实 3D 网格摆放。尺寸单位为米，原点在落地面。全部避开 y=760 的主路。
  // scale 是等比倍数（混元建筑归一化到 5 m 宽），lift 让原点不在脚下的角色落地。
  const TRAIL_SHELTER = {"assetName":"expedition-trail-shelter","visualSha256":"e1b95a9b7f402329545e5eae1af2308615ecf4f59529369a300e3b3bee17843a","visual":{"id":"river-east-trail-shelter","x":2410,"y":1250,"angle":0,"asset":"expedition-trail-shelter"},"covers":[{"x":2385.7,"y":1264.4,"r":4.030508652763322,"footprint":{"w":5.7,"h":5.7},"angle":0,"type":"building","model":null,"ghost":true,"tag":"river-east-trail-shelter:frontLeft","hp":999},{"x":2434.3,"y":1264.4,"r":4.030508652763322,"footprint":{"w":5.7,"h":5.7},"angle":0,"type":"building","model":null,"ghost":true,"tag":"river-east-trail-shelter:frontRight","hp":999},{"x":2385.7,"y":1235.3,"r":4.030508652763322,"footprint":{"w":5.7,"h":5.7},"angle":0,"type":"building","model":null,"ghost":true,"tag":"river-east-trail-shelter:rearLeft","hp":999},{"x":2434.3,"y":1235.3,"r":4.030508652763322,"footprint":{"w":5.7,"h":5.7},"angle":0,"type":"building","model":null,"ghost":true,"tag":"river-east-trail-shelter:rearRight","hp":999},{"x":2410,"y":1235.075,"r":23.561939648509416,"footprint":{"w":47.1,"h":1.5},"angle":0,"type":"building","model":null,"ghost":true,"tag":"river-east-trail-shelter:back","hp":999},{"x":2410,"y":1240.25,"r":20.65102903005078,"footprint":{"w":40.5,"h":8.100000000000001},"angle":0,"type":"building","model":null,"ghost":true,"tag":"river-east-trail-shelter:bench","hp":999}],"anchors":{"approach":{"x":2410,"y":1285.25},"threshold":{"x":2410,"y":1271},"interior":{"x":2410,"y":1260.95},"return":{"x":2410,"y":1285.25}},"interaction":{"x":2410,"y":1260.95,"id":"river-east-trail-shelter:shelter:interior","radius":5.7}};
  const GREENHOUSE = {"visual":{"id":"village-community-greenhouse","asset":"expedition-community-greenhouse","x":1470,"y":970,"angle":0},"covers":[{"x":1436.28,"y":970.0,"r":45.33694850781203,"footprint":{"w":3.6600000000000033,"h":90.6},"angle":0,"type":"building","model":null,"ghost":true,"tag":"village-community-greenhouse:left-wall","hp":999},{"x":1503.72,"y":970.0,"r":45.33694850781203,"footprint":{"w":3.6600000000000033,"h":90.6},"angle":0,"type":"building","model":null,"ghost":true,"tag":"village-community-greenhouse:right-wall","hp":999},{"x":1443.46875,"y":1013.5,"r":9.19662174727764,"footprint":{"w":18.0375,"h":3.600000000000003},"angle":0,"type":"building","model":null,"ghost":true,"tag":"village-community-greenhouse:gable-0-0","hp":999},{"x":1496.53125,"y":1013.5,"r":9.19662174727764,"footprint":{"w":18.0375,"h":3.600000000000003},"angle":0,"type":"building","model":null,"ghost":true,"tag":"village-community-greenhouse:gable-0-1","hp":999},{"x":1443.46875,"y":926.5,"r":9.19662174727764,"footprint":{"w":18.0375,"h":3.600000000000003},"angle":0,"type":"building","model":null,"ghost":true,"tag":"village-community-greenhouse:gable-1-0","hp":999},{"x":1496.53125,"y":926.5,"r":9.19662174727764,"footprint":{"w":18.0375,"h":3.600000000000003},"angle":0,"type":"building","model":null,"ghost":true,"tag":"village-community-greenhouse:gable-1-1","hp":999},{"x":1445.7,"y":967.3,"r":21.264318705286563,"footprint":{"w":10.350000000000003,"h":41.25},"angle":0,"type":"building","model":null,"ghost":true,"tag":"village-community-greenhouse:left-bed","hp":999},{"x":1494.3,"y":967.3,"r":21.264318705286563,"footprint":{"w":10.350000000000003,"h":41.25},"angle":0,"type":"building","model":null,"ghost":true,"tag":"village-community-greenhouse:right-bed","hp":999}],"interaction":{"x":1470,"y":970,"radius":9},"sha256":"d7a7bae51ebfd5c7782113a18a54d16c740d1ab3e743cc50c1e06402364af608"};
  let greenhouseAvailable = false;
  let trailShelterAvailable = false;
  let orchardYardAvailable = {};
  // 跳跃用高度（米）：只有这些矮构件可以被跳过，其余建筑/车辆/人物一律挡路。
  const LOW_COVER_HEIGHT = { bench: .5, 'left-bed': .7, 'right-bed': .7 };
  for (const cover of [...TRAIL_SHELTER.covers, ...GREENHOUSE.covers]) {
    const key = String(cover.tag || '').split(':').pop();
    if (key in LOW_COVER_HEIGHT) cover.height = LOW_COVER_HEIGHT[key];
  }
  const ORCHARD_YARD = [{"id":"repair-yard-service-truck","asset":"expedition-yard-service-truck","farAsset":"expedition-yard-service-truck-far","x":1686,"y":1141,"angle":0},{"id":"village-orchard-a","asset":"expedition-orchard-tree","farAsset":"expedition-orchard-tree-far","x":1515,"y":1211.5,"angle":0.6},{"id":"village-orchard-b","asset":"expedition-orchard-tree","farAsset":"expedition-orchard-tree-far","x":1480.5,"y":1124.5,"angle":1.1},{"id":"village-orchard-c","asset":"expedition-orchard-tree","farAsset":"expedition-orchard-tree-far","x":1507.5,"y":1040.5,"angle":-0.2}];
  const props = [
    ...ORCHARD_YARD,
    TRAIL_SHELTER.visual,
    GREENHOUSE.visual,
    // Fixed-core visual landmark only: keep both southern detour tracks unblocked.
    { id: 'river-service-water-tower', asset: 'expedition-water-tower', x: 2140, y: 1350, angle: 0 },
    // ---- 基地
    { id: 'base-shell', asset: 'expedition-base', x: 300, y: 690, angle: 0 },
    { id: 'depot-kiosk', asset: 'expedition-kiosk', x: 392, y: 672, angle: 0 },
    { id: 'workbench', asset: 'expedition-workbench', x: 318, y: 806, angle: 0 },
    { id: 'dismantle-bench', asset: 'expedition-workbench', x: 510, y: 820, angle: Math.PI },
    { id: 'dismantle-board', asset: 'expedition-board', x: 500, y: 793, angle: 0 },
    { id: 'base-arch', asset: 'expedition-arch', x: 470, y: 760, angle: Math.PI / 2 },
    { id: 'base-board', asset: 'expedition-board', x: 430, y: 716, angle: 0 },
    { id: 'base-police', asset: 'expedition-police-hy3d', x: 236, y: 822, angle: 0.5 },
    { id: 'road-humvee', asset: 'expedition-humvee-hy3d', x: 760, y: 700, angle: Math.PI / 2 },
    { id: 'road-hstvl', asset: 'expedition-hstvl-hy3d', x: 880, y: 700, angle: Math.PI / 2 },// 基地东侧主路北肩（与悍马同列），炮口顺路向东（长轴 6.9m 沿路）
    { id: 'base-parking-bay', asset: 'expedition-parking-bay', x: 236, y: 822, angle: 0.5, scale: 1.65 },
    { id: 'base-patrol', asset: 'expedition-npc-patrol', x: 233, y: 788, angle: 1.2 },
    // ---- 村镇
    { id: 'village-command', asset: 'expedition-b03', x: 1170, y: 630, angle: 0, scale: 1.6 },
    { id: 'village-house', asset: 'expedition-b07', x: 1300, y: 610, angle: 0, scale: 1.4 },
    { id: 'village-flat', asset: 'expedition-b06', x: 1440, y: 636, angle: 0, scale: 2.0 },
    { id: 'village-warehouse', asset: 'expedition-b02', x: 1090, y: 838, angle: Math.PI, scale: 2.4 },
    { id: 'stall', asset: 'expedition-stall', x: 1250, y: 696, angle: 0 },
    { id: 'counter', asset: 'expedition-counter', x: 1326, y: 700, angle: 0 },
    { id: 'village-store', asset: 'expedition-store', x: 1380, y: 820, angle: Math.PI },
    { id: 'village-shop', asset: 'expedition-cityshop', x: 1520, y: 822, angle: Math.PI },
    { id: 'village-office', asset: 'expedition-cityoffice', x: 1640, y: 836, angle: Math.PI },
    { id: 'village-truck', asset: 'expedition-truck', x: 1150, y: 890, angle: 1.2 },
    { id: 'village-board', asset: 'expedition-board', x: 1206, y: 706, angle: 0 },
    { id: 'village-police', asset: 'expedition-police-hy3d', x: 1492, y: 700, angle: Math.PI / 2 },
    { id: 'village-npc', asset: 'expedition-npc', x: 1290, y: 724, angle: 1.6 },// 站在摊亭前，不占主路路面
    { id: 'village-clerk', asset: 'expedition-npc-clerk', x: 1340, y: 723, angle: -1.6 },// 站在柜台前，不占主路路面
    // ---- 路标
    { id: 'return-marker-west-shoulder', asset: 'expedition-return-marker', x: 900, y: 795, angle: .16 },
    { id: 'marker-1', asset: 'expedition-marker', x: 620, y: 724, angle: 0 },
    { id: 'marker-2', asset: 'expedition-marker', x: 1000, y: 724, angle: 0 },
    { id: 'marker-3', asset: 'expedition-marker', x: 1640, y: 724, angle: 0 },
    { id: 'marker-4', asset: 'expedition-marker', x: 1870, y: 1280, angle: 0 },
    { id: 'marker-5', asset: 'expedition-marker', x: 1870, y: 1110, angle: 0 },
    // ---- 河岸
    { id: 'reeds-1', asset: 'expedition-reeds', x: 1978, y: 690, angle: 0 },
    { id: 'reeds-2', asset: 'expedition-reeds', x: 1972, y: 838, angle: 1.1 },
    { id: 'reeds-3', asset: 'expedition-reeds', x: 2066, y: 700, angle: 2.3 },
    { id: 'reeds-4', asset: 'expedition-reeds', x: 2062, y: 830, angle: 0.6 },
    { id: 'reeds-5', asset: 'expedition-reeds', x: 1982, y: 980, angle: 1.9 },
    { id: 'reeds-6', asset: 'expedition-reeds', x: 2060, y: 1010, angle: 0.3 },
    { id: 'reeds-7', asset: 'expedition-reeds', x: 1984, y: 300, angle: 2.6 },
    { id: 'reeds-8', asset: 'expedition-reeds', x: 2058, y: 340, angle: 1.4 },
    { id: 'east-rubble-1', asset: 'expedition-debris-chunk', x: 2111, y: 827, angle: 0.25, scale: 3, lift: -0.06 },
    { id: 'east-rubble-2', asset: 'expedition-debris-chunk', x: 2245, y: 646, angle: -0.7, scale: 3, lift: -0.06 },
    // ---- 东岸（第二趟）
    { id: 'east-factory', asset: 'expedition-factory', x: 2400, y: 700, angle: 0 },// 厂房整体在绕行道东段东侧，不压路面
    { id: 'east-warehouse', asset: 'expedition-b02', x: 2420, y: 610, angle: 0, scale: 2.4 },
    { id: 'east-tower', asset: 'expedition-citytower', x: 2440, y: 830, angle: 0 },
    { id: 'east-house', asset: 'expedition-b07', x: 2200, y: 1230, angle: 0, scale: 1.4 },
    { id: 'east-infected-1', asset: 'expedition-infected', x: 2260, y: 770, angle: 2.4 },
    { id: 'east-infected-2', asset: 'expedition-infected', x: 2380, y: 760, angle: 2.9 },
    { id: 'east-infected-3', asset: 'expedition-infected', x: 2342, y: 1270, angle: 1.2 },// 站在绕行道东段路肩，不占路面
  ];

  // 碰撞代理：建筑外壳、设施和河道。桥面单独按修桥状态开关。
  // 远征的可见模型全部由 layout.props / 区块流式层自己画，碰撞盒只负责挡路。
  // 必须带 ghost:true：3D 底座的 syncObstacles 会给任何非 ghost 的 building 碰撞盒
  // 额外画一个战役掩体（shelter / warehouse），把真实模型整个盖住。
  function rect(x, y, w, h, angle = 0, extra = {}) {
    return { x, y, r: Math.max(w, h) / 2, type: 'building', model: null, footprint: { w, h }, angle, hp: 999, ghost: true, ...extra };
  }
  // ------------------------------------------------------------ 载具位点
  // 载具类道具不再当静态摆件：3D 层跳过它们的绘制，游戏层按同一坐标生成真正可驾驶的载具。
  // 坦克 / 悍马直接套用战役成熟模型（hstv / humvee-hy3d），警车与卡车用各自模型新增可驾驶类型。
  const VEHICLE_TYPE_BY_ASSET = {
    'expedition-hstvl-hy3d': 'hstv',
    'expedition-humvee-hy3d': 'humvee',
    'expedition-police-hy3d': 'police',
    'expedition-truck': 'truck',
    'expedition-yard-service-truck': 'truck',
  };
  function vehicleSites() {
    const list = [];
    const push = (id, asset, x, y, angle) => {
      const type = VEHICLE_TYPE_BY_ASSET[asset];
      if (type) list.push({ id, type, x, y, angle: angle || 0 });
    };
    for (const item of props) push(item.id, item.asset, item.x, item.y, item.angle);
    for (const layout of outerData().layouts) {
      for (const member of layout.members || []) push(member.id, member.asset, member.x, member.y, member.angle);
    }
    return list;
  }
  // outerData() 依赖后面才初始化的 outerCache，这里做惰性缓存，避免暂时性死区。
  let vehicleSiteIdCache = null;
  function vehicleSiteIds() {
    if (!vehicleSiteIdCache) vehicleSiteIdCache = new Set(vehicleSites().map(site => site.id));
    return vehicleSiteIdCache;
  }
  // footprint 单位是游戏单位，1 m = 15 单位。
  const M = 15;
  const covers = [
    rect(300, 690, 4.56 * M, 4.42 * M),      // 基地外壳
    rect(392, 672, 1.92 * M, 1.18 * M),      // 回收终端
    rect(318, 806, 1.85 * M, 0.86 * M),      // 工作台
    rect(430, 716, 1.96 * M, 0.38 * M),      // 告示板
    // 巡逻车 / 悍马 / HSTV-L / 警车 / 卡车已改成可驾驶载具，碰撞由载具自身提供，这里不再放静态碰撞盒。
    rect(1170, 630, 8.0 * M, 6.5 * M),       // 指挥所 B03
    rect(1300, 610, 7.0 * M, 5.2 * M),       // 破损民居 B07
    rect(1440, 636, 10.0 * M, 5.4 * M),      // 公寓 B06
    rect(1090, 838, 12.0 * M, 3.7 * M),      // 仓库 B02
    rect(1250, 696, 3.24 * M, 2.11 * M),     // 摊亭
    rect(1326, 700, 1.72 * M, 0.81 * M),     // 柜台
    rect(1380, 820, 3.11 * M, 1.71 * M),     // 旧摊棚
    rect(1520, 822, 4.10 * M, 4.36 * M),     // 临街商铺
    rect(1640, 836, 4.86 * M, 6.00 * M),     // 办公楼
    rect(1206, 706, 1.96 * M, 0.38 * M),     // 村镇告示板
    rect(2400, 700, 5.51 * M, 3.58 * M),     // 东岸旧厂房（整体在绕行道东段东侧，不压路面）
    rect(2420, 610, 12.0 * M, 3.7 * M),      // 东岸仓库
    rect(2440, 830, 7.08 * M, 7.08 * M),     // 塔楼
    rect(2200, 1230, 7.0 * M, 5.2 * M),      // 南绕民居
    // ---- 补齐碰撞：原先这些实体完全没有碰撞盒，人物可以直接穿过去
    rect(470, 738.1, 0.62 * M, 0.66 * M, Math.PI / 2), // 基地拱门北柱（门洞净宽 2.43m 保持可走）
    rect(470, 781.9, 0.62 * M, 0.66 * M, Math.PI / 2), // 基地拱门南柱
    rect(620, 724, 0.80 * M, 0.55 * M),      // 路标 1
    rect(1000, 724, 0.80 * M, 0.55 * M),     // 路标 2
    rect(1640, 724, 0.80 * M, 0.55 * M),     // 路标 3
    rect(1870, 1280, 0.80 * M, 0.55 * M),    // 路标 4（南绕西段，立在路肩不占路面）
    rect(1870, 1110, 0.80 * M, 0.55 * M),    // 路标 5（南绕西段，立在路肩不占路面）
    rect(900, 795, 1.04 * M, 0.46 * M, 0.16),// 返程路标（南肩，盒体完全在路面外）
    rect(2140, 1350, 3.51 * M, 3.22 * M),    // 河岸水塔（碰撞与可见模型一致，南绕走廊仍留 28 单位）
    rect(1515, 1211.5, 0.9 * M, 0.9 * M, 0, { tag: 'village-orchard-a', tree: true }),    // 果园树干 a
    rect(1480.5, 1124.5, 0.9 * M, 0.9 * M, 0, { tag: 'village-orchard-b', tree: true }),  // 果园树干 b
    rect(1507.5, 1040.5, 0.9 * M, 0.9 * M, 0, { tag: 'village-orchard-c', tree: true }),  // 果园树干 c
    rect(1686, 1141, 2.71 * M, 5.26 * M),    // 果园维修场工程车
    rect(233, 788, 0.92 * M, 0.36 * M, 1.2, { npc: 'base-patrol' }),  // 基地巡逻兵
    rect(1290, 724, 0.92 * M, 0.36 * M, 1.6, { npc: 'village-npc' }), // 村镇居民（摊亭前，不占主路）
    rect(1340, 723, 0.92 * M, 0.36 * M, -1.6, { npc: 'village-clerk' }),// 村镇店员（柜台前，不占主路）
    // ---- 体检补齐：拆解台、拆解告示板、东岸感染者原先没有碰撞盒，人物可以直接穿过去
    rect(510, 820, 1.85 * M, 0.86 * M, Math.PI),// 拆解台（工作台同款 1.85×0.86m）
    rect(500, 793, 1.96 * M, 0.38 * M),      // 拆解告示板（南肩，盒体在路面外）
    rect(2260, 770, 1.00 * M, 0.36 * M, 2.4, { npc: 'east-infected-1' }),// 东岸感染者 1（朝向与模型一致）
    rect(2380, 760, 1.00 * M, 0.36 * M, 2.9, { npc: 'east-infected-2' }),// 东岸感染者 2（朝向与模型一致）
    rect(2342, 1270, 1.00 * M, 0.36 * M, 1.2, { npc: 'east-infected-3' }),// 东岸感染者 3（绕行道东段路肩，朝向与模型一致）
  ];
  // 河道段在桥口精确截断，不留其他可穿过的接缝。
  function riverRect(y0, y1, extra = {}) {
    return rect((RIVER.x0 + RIVER.x1) / 2, (y0 + y1) / 2, RIVER.x1 - RIVER.x0, y1 - y0, 0,
      { river: true, ...extra });
  }
  const bridgeTop = BRIDGE.y - BRIDGE_COLLISION_HALF_GAP;
  const bridgeBottom = BRIDGE.y + BRIDGE_COLLISION_HALF_GAP;
  const riverCovers = [riverRect(RIVER.y0, bridgeTop), riverRect(bridgeBottom, RIVER.y1)];
  const bridgeCover = riverRect(bridgeTop, bridgeBottom, { bridge: true });

  // 物资点：首趟固定三处，全部在安全路线上。
  const supplySites = [
    { id: 'village-crate', x: 1188, y: 704, name: '村镇物资箱' },
    { id: 'stall-crate', x: 1300, y: 792, name: '摊亭物资箱' },
    { id: 'landing-crate', x: 1950, y: 760, name: '栈桥物资箱' },
  ];
  // 第二趟才开放的东岸物资。
  const eastSites = [
    { id: 'east-crate', x: 2255, y: 700, name: '东岸物资箱' },
    { id: 'east-crate-2', x: 2240, y: 1300, name: '南绕物资箱' },
  ];

  // ---------------------------------------------------------------- 存档
  function hash(text) {
    let value = 2166136261;
    for (let i = 0; i < text.length; i++) { value ^= text.charCodeAt(i); value = Math.imul(value, 16777619); }
    return (value >>> 0).toString(16).padStart(8, '0');
  }
  function encode(state) {
    const payload = JSON.stringify({ schema: SCHEMA, savedAt: Date.now(), state });
    return JSON.stringify({ payload, checksum: hash(payload) });
  }
  function decode(raw) {
    const wrapper = JSON.parse(raw);
    if (!wrapper?.payload || hash(wrapper.payload) !== wrapper.checksum) throw new Error('远征存档校验失败');
    const data = JSON.parse(wrapper.payload);
    if (![1, SCHEMA].includes(data.schema) || !data.state) throw new Error('远征存档结构或版本无效');
    return { schema: data.schema, state: data.state };
  }
  function fresh() {
    return {
      seed: SEED, generatorVersion: GENERATOR_VERSION,
      position: null, inventory: [],
      trip: 0, stored: 0, scrap: 0, coins: 0, repairKits: 0,
      picked: [], dismantled: [], bridgeRepaired: false, toolTaken: false, shopBought: [],
      explored: [], lastDeposit: null, completedTrips: 0, failedTrips: 0, lastFailure: null,
      visitedRegions: [], visitedBiomes: [],
      felled: [], treeHp: {},
    };
  }
  function normalize(saved) {
    const next = { ...fresh(), ...(saved || {}) };
    next.seed = Number.isFinite(next.seed) ? next.seed : SEED;
    next.generatorVersion = next.generatorVersion || GENERATOR_VERSION;
    next.inventory = Array.isArray(next.inventory) ? next.inventory.filter(id => typeof id === 'string') : [];
    next.explored = Array.isArray(next.explored) ? next.explored : [];
    next.picked = Array.isArray(next.picked) ? next.picked : [];
    next.dismantled = Array.isArray(next.dismantled) ? next.dismantled : [];
    // 外围到访记录是二期新增的可选字段：旧档没有就按空数组补齐，不影响原有进度。
    next.visitedRegions = Array.isArray(next.visitedRegions) ? next.visitedRegions.filter(id => typeof id === 'string') : [];
    next.visitedBiomes = Array.isArray(next.visitedBiomes) ? next.visitedBiomes.filter(id => typeof id === 'string') : [];
    // 砍伐记录同样是可选字段：旧档没有就按空补齐，不影响原有进度。
    next.felled = Array.isArray(next.felled) ? next.felled.filter(id => typeof id === 'string') : [];
    next.treeHp = next.treeHp && typeof next.treeHp === 'object' && !Array.isArray(next.treeHp)
      ? Object.fromEntries(Object.entries(next.treeHp).filter(([id, hp]) => typeof id === 'string' && Number.isInteger(hp) && hp > 0))
      : {};
    if (!next.position || !Number.isFinite(next.position.x) || !Number.isFinite(next.position.y)) next.position = null;
    return next;
  }
  let lastSaveError = '';
  let saveBlocked = false;
  let persistDisabled = false;
  function load() {
    saveBlocked = false;
    let raw = null;
    try {
      raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const decoded = decode(raw);
        lastSaveError = '';
        return normalize(decoded.state);
      }
    } catch (error) {
      lastSaveError = 'v2 主档损坏：' + error.message;
      try {
        const backup = localStorage.getItem(BACKUP_KEY);
        if (backup) {
          const decoded = decode(backup);
          lastSaveError = 'v2 主档损坏，已从 v2 备份恢复';
          return normalize(decoded.state);
        }
      } catch (inner) {
        lastSaveError = 'v2 主档与备份均不可用：' + inner.message;
      }
      // 有损坏 v2 时绝不静默回退到 v1 或覆盖原档；先保护现场，等待人工处理。
      saveBlocked = true;
      return fresh();
    }
    // 只有从未建立 v2 时才迁移 v1；v1 键保留不动，旧入口仍可读旧档。
    try {
      const legacy = localStorage.getItem(SAVE_KEY_V1);
      if (legacy) {
        const decoded = decode(legacy);
        lastSaveError = '已从 v1 远征档迁移到 v2（v1 原档保留）';
        return normalize(decoded.state);
      }
    } catch (error) {
      lastSaveError = 'v1 旧档损坏，已保护原档：' + error.message;
    }
    return fresh();
  }
  function persistable(state, options = {}) {
    const inventory = Array.isArray(options.inventory) ? options.inventory : [...carriedIds];
    const position = options.position || (runtime?.player ? {
      x: Number(runtime.player.x.toFixed(2)), y: Number(runtime.player.y.toFixed(2)),
      angle: Number((runtime.player.angle || 0).toFixed(4)),
    } : state.position);
    return {
      ...state, seed: state.seed || SEED, generatorVersion: state.generatorVersion || GENERATOR_VERSION,
      position, inventory: [...inventory], explored: [...(state.explored || [])],
      phase: options.phase || phase,
      ...(runtime?.player?.expeditionEquipment ? {equipment: global.ExpeditionEquipment.save(runtime.player)} : {}),
    };
  }
  function save(state, options = {}) {
    if (persistDisabled && !options.force) return false;
    if (saveBlocked && !options.force) {
      lastSaveError = '检测到损坏的 v2 存档，已暂停写入以保护原档';
      return false;
    }
    try {
      const next = persistable(state, options);
      const raw = encode(next);
      // 写前自检：解析失败就不落盘，上一份有效档保持原样。
      decode(raw);
      const previous = localStorage.getItem(SAVE_KEY);
      if (previous) {
        let previousValid = false;
        try { decode(previous); previousValid = true; } catch { /* keep existing backup */ }
        if (previousValid) localStorage.setItem(BACKUP_KEY, previous);
      }
      localStorage.setItem(SAVE_KEY, raw);
      lastSaveError = '';
      return true;
    } catch (error) {
      lastSaveError = '保存失败：' + error.message;
      return false;
    }
  }

  // ---------------------------------------------------------------- 运行状态
  let state = null;
  let carried = 0;
  const carriedIds = new Set();
  let phase = 'outbound';
  let exposureMs = 0;
  let lastUpdateAt = null;
  let evacuationRetryAt = 0;
  let message = () => {};
  let runtime = null;
  let lastPersistAt = 0;
  let lastPersistPos = null;
  // 程序化区块的碰撞体。只参与移动/视线，不绘制固定战役掩体模型。
  let worldCovers = [];

  function stageSites() {
    return state.trip === 0 ? supplySites : eastSites;
  }
  const collected = (site, saved = state) => saved.picked.includes(site.id) || (saved.dismantled || []).includes(site.id);
  const bankedAll = (list, saved = state) => list.every(site => collected(site, saved));
  const waiting = (site) => !collected(site) && !carriedIds.has(site.id);

  // ------------------------------------------------------------ 外围六类地区
  // 外围物资与交互站来自世界契约的落点表，任何时候都可拾取与互动；
  // 它们不并入 stageSites()，因此不会改变「两趟完成」的旧判定，也不会动旧存档结构。
  const outerCache = { seed: null, layouts: [], sites: [], stations: [] };
  function outerData() {
    if (outerCache.seed === SEED) return outerCache;
    const world = global.ExpeditionWorld;
    const layouts = world?.outerRegionLayouts ? world.outerRegionLayouts(SEED) : [];
    const sites = [];
    const stations = [];
    for (const layout of layouts) {
      for (const crate of layout.crates) sites.push({ id: crate.id, x: crate.x, y: crate.y, name: crate.name, region: layout.id });
      if (layout.station) stations.push({ id: layout.station.id, x: layout.station.x, y: layout.station.y, region: layout.id, name: layout.name });
    }
    outerCache.seed = SEED;
    outerCache.layouts = layouts;
    outerCache.sites = sites;
    outerCache.stations = stations;
    return outerCache;
  }
  let lastWhere = null;
  function outerSummary() {
    const data = outerData();
    return {
      crates: data.sites.length,
      waiting: data.sites.filter(waiting).length,
      regionsTotal: 8,
      regionsVisited: state ? state.visitedRegions.length : 0,
      biomesTotal: 6,
      biomesVisited: state ? state.visitedBiomes.length : 0,
    };
  }

  function activePickups() {
    return [...stageSites(), ...outerData().sites].filter(waiting)
      .map(site => ({ id: site.id, x: site.x, y: site.y, type: 'supply', active: true, r: 15, site }));
  }
  function inRiver(x, y) {
    return x > RIVER.x0 - 14 && x < RIVER.x1 + 14 && y > RIVER.y0 - 14 && y < RIVER.y1 + 14;
  }
  function inExposureArea(player) {
    return state.trip >= 1 && player.x >= EXPOSURE.x0 && player.x <= EXPOSURE.x1 &&
      player.y >= EXPOSURE.y0 && player.y <= EXPOSURE.y1;
  }

  // 只读区域标签，用于 HUD/验收区分手工核心、外围荒野、节点和感染带。
  function regionAt(player) {
    if (!player) return null;
    if (player.x >= 0 && player.x < level.w && player.y >= 0 && player.y < level.h) return 'core';
    const world = global.ExpeditionWorld;
    if (!world) return 'outer';
    const chunk = world.chunkOf(player.x, player.y);
    const data = world.generateChunk(SEED, chunk.cx, chunk.cy);
    if (data.infection >= 4) return 'infected';
    if ((chunk.cx * 2 + chunk.cy * 3) % 3 === 0) return 'outpost';
    return data.biome === 'riverbank' ? 'riverbank' : 'wilds';
  }
  // 二期新增：地貌与地区的中文定位，供 HUD 与验收使用。
  function whereAt(player) {
    const world = global.ExpeditionWorld;
    if (!player || !world?.locate) return null;
    return world.locate(SEED, player.x, player.y);
  }

  function fixedCoversNow() {
    const list = [...covers, ...riverCovers];
    if (trailShelterAvailable) list.push(...TRAIL_SHELTER.covers);
    if (greenhouseAvailable) list.push(...GREENHOUSE.covers);
    for (const item of ORCHARD_YARD) {
      if (!orchardYardAvailable[item.asset]) continue;
      // 维修场的工程车已改成可驾驶载具，碰撞由载具自身提供；果树仍需静态树干碰撞盒。
      if (VEHICLE_TYPE_BY_ASSET[item.asset]) continue;
      // 已砍倒或被载具撞毁的果树不再占位（3D 层会留树桩）。
      if (state && state.felled.includes(item.id)) continue;
      list.push(rect(item.x, item.y, .42 * M, .42 * M, item.angle, { ghost:true, tag:item.id }));
    }
    if (!state.bridgeRepaired) list.push(bridgeCover);
    return list;
  }
  const felledIds = () => (state && Array.isArray(state.felled) ? state.felled : []);
  function coversNow() {
    // 已砍倒的树不再参与碰撞：3D 层重建区块之前也不会出现「看不见的墙」。
    const felled = felledIds();
    return [...fixedCoversNow(), ...worldCovers].filter(cover => {
      const id = cover.stream || cover.tag;
      return !(id && felled.includes(id));
    });
  }
  function setWorldCovers(list) {
    worldCovers = Array.isArray(list) ? list : [];
    worldCoversVersion++;
    if (runtime) runtime.setCovers(coversNow());
  }

  // ---------------------------------------------------------------- 砍伐
  // 斧头可以砍树：外围自然件与果园树都带可识别的 id，砍倒后写入存档并通知 3D 层。
  const TREE_HP = 3;
  const TREE_TYPES = new Set(['tree', 'low-tree', 'jungle-tree', 'dead-tree']);
  const chopId = cover => cover.stream || cover.tag || '';
  const isTree = cover => {
    const id = chopId(cover);
    if (!id) return false;
    if (TREE_TYPES.has(cover.type)) return true;
    return /-orchard-[a-z]$/.test(id);
  };
  function chopTarget(player) {
    if (!state || !player) return null;
    let best = null, bestGap = 70;
    for (const cover of coversNow()) {
      if (!isTree(cover) || cover.hp <= 0) continue;
      const gap = Math.hypot(player.x - cover.x, player.y - cover.y) - (cover.r || 0);
      if (gap < bestGap) { bestGap = gap; best = cover; }
    }
    return best;
  }
  function chop(player, id) {
    if (!state || !id) return false;
    const gear = global.ExpeditionEquipment;
    const axe = gear ? gear.entries.findIndex(entry => entry.id === 'axe') : -1;
    // 手上不是斧头时自动切到斧头，砍伐动作要看得见工具。
    if (axe >= 0 && player?.expeditionEquipment && player.weapon !== axe) gear.set(player, axe);
    const left = (state.treeHp[id] ?? TREE_HP) - 1;
    if (left > 0) {
      const next = { ...state, treeHp: { ...state.treeHp, [id]: left } };
      if (!save(next)) { message(lastSaveError); return false; }
      state = next;
      message(`砍了一斧 · 还需 ${left} 下`);
      return true;
    }
    const treeHp = { ...state.treeHp };
    delete treeHp[id];
    const next = { ...state, felled: [...state.felled, id], treeHp, scrap: state.scrap + 1 };
    if (!save(next)) { message(lastSaveError); return false; }
    state = next;
    runtime.setCovers(coversNow());
    if (runtime.onFelled) runtime.onFelled([id]);
    runtime.refresh();
    message('树木已砍倒 · 废料 +1');
    return true;
  }

  // ------------------------------------------------------------ 载具撞毁
  // 载具可以直接撞毁一般障碍物：外围与核心的自然件（树、灌木、石块、碎件）和果园树。
  // 建筑、设施、河面、桥、拱门立柱一律挡路，不能撞。
  function crushableByVehicle(cover) {
    if (!cover || cover.hp <= 0 || cover.river || cover.bridge) return false;
    if (isTree(cover)) return true;
    // 流式自然件带 stream id 且 type 是自然件类别；地区建筑成员的 type 是 building，不放行。
    return !!cover.stream && cover.type !== 'building' && cover.r <= 70;
  }
  // 一次撞毁一批：写入存档的 felled 列表，3D 层据此重建区块（原位置留树桩、碰撞盒消失）。
  function crush(ids) {
    if (!state || !ids || !ids.length) return false;
    const fresh = [...new Set(ids.filter(Boolean))].filter(id => !state.felled.includes(id));
    if (!fresh.length) return false;
    const next = { ...state, felled: [...state.felled, ...fresh] };
    if (!save(next)) { message(lastSaveError); return false; }
    state = next;
    runtime.setCovers(coversNow());
    if (runtime.onFelled) runtime.onFelled(fresh);
    runtime.refresh();
    return true;
  }

  // ---------------------------------------------------------------- NPC 巡游
  // 远征里的居民 / 巡警 / 店员 / 感染者不再是钉死的摆件：每个 NPC 在自己的出生点周围
  // 随机挑目标点，走过去、停一会儿、再换下一个方向。位置只存在运行期（不写存档），
  // 3D 层每帧按这里的位置摆模型并切换 Idle / Run / Walk 动画，碰撞盒跟着人走。
  // 1 游戏单位 = 1/15 m，所以 1.5 m/s ≈ 22 单位/秒。
  const NPC_ASSETS = new Set([
    'expedition-npc', 'expedition-npc-resident', 'expedition-npc-patrol',
    'expedition-npc-clerk', 'expedition-infected',
  ]);
  // radius：离出生点最远能走多远（游戏单位）；speed：移动速度；pause：到达后停多久（秒）。
  const NPC_PROFILE = {
    'expedition-npc': { radius: 62, speed: 20, pause: [1.6, 4.2], clip: 'Run', rate: .5 },
    'expedition-npc-resident': { radius: 62, speed: 20, pause: [1.6, 4.2], clip: 'Run', rate: .5 },
    'expedition-npc-patrol': { radius: 105, speed: 30, pause: [.9, 2.6], clip: 'Run', rate: .72 },
    'expedition-npc-clerk': { radius: 30, speed: 17, pause: [2.4, 5.0], clip: 'Run', rate: .45 },
    'expedition-infected': { radius: 85, speed: 14, pause: [.5, 1.8], clip: 'Walk', rate: .9 },
  };
  const NPC_BODY_RADIUS = 11; // 约 0.73 m，和步兵碰撞半径同量级
  // 核心区主路沿 y=760 贯穿东西：NPC 不往路面上走，免得挡住车队。
  const onCoreRoad = (x, y) => x > 340 && x < 1990 && Math.abs(y - 760) < 24;
  const npcState = new Map();
  let npcSiteCache = null;
  function npcSites() {
    if (npcSiteCache) return npcSiteCache;
    const list = [];
    const push = (id, asset, x, y, angle) => {
      if (NPC_ASSETS.has(asset)) list.push({ id, asset, x, y, angle: angle || 0 });
    };
    for (const item of props) push(item.id, item.asset, item.x, item.y, item.angle);
    for (const layout of outerData().layouts) {
      for (const member of layout.members || []) push(member.id, member.asset, member.x, member.y, member.angle);
    }
    npcSiteCache = list;
    return list;
  }
  function seedNpcs() {
    npcState.clear();
    for (const site of npcSites()) {
      const profile = NPC_PROFILE[site.asset];
      if (!profile) continue;
      npcState.set(site.id, {
        id: site.id, asset: site.asset, profile,
        homeX: site.x, homeY: site.y, homeAngle: site.angle,
        x: site.x, y: site.y, angle: site.angle,
        targetX: site.x, targetY: site.y, hasTarget: false,
        // 用 id 做种子错开初始等待，避免同一帧所有 NPC 一起起步。
        wait: .4 + ((site.x * 7 + site.y * 13) % 20) / 10, moving: false,
      });
    }
  }
  // 外围 NPC 的碰撞盒由 3D 层按区块生成后整体替换，核心区 NPC 的碰撞盒写死在 covers 里。
  // 这里缓存「id → 碰撞盒」的引用，每帧只改它们的 x / y，碰撞就跟着人走；区块重建后重新链接。
  let npcCoverLinks = new Map();
  let worldCoversVersion = 0;
  let npcCoverVersion = -1;
  function linkNpcCovers() {
    npcCoverLinks = new Map();
    for (const cover of [...covers, ...worldCovers]) {
      const id = cover.npc || cover.stream;
      if (!id || !npcState.has(id)) continue;
      if (!npcCoverLinks.has(id)) npcCoverLinks.set(id, []);
      npcCoverLinks.get(id).push(cover);
    }
    npcCoverVersion = worldCoversVersion;
  }
  function npcBlocked(npc, x, y, solid, player) {
    if (onCoreRoad(x, y)) return true;
    // 别往玩家身上撞：只有「越走越近且已经贴得很近」才算挡路，往外让路是允许的。
    if (player) {
      const before = Math.hypot(player.x - npc.x, player.y - npc.y);
      const after = Math.hypot(player.x - x, player.y - y);
      if (after < 34 && after < before) return true;
    }
    const BC = global.BattleCollision;
    if (!BC) return false;
    const body = { x, y, radius: NPC_BODY_RADIUS };
    for (const cover of solid) {
      if (cover.hp <= 0 || cover.npc === npc.id || cover.stream === npc.id) continue;
      // 远处直接跳过，避免每帧对全图碰撞盒做 SAT。
      if (Math.abs(cover.x - x) > 140 || Math.abs(cover.y - y) > 140) continue;
      if (BC.overlaps(body, BC.shape(cover))) return true;
    }
    return false;
  }
  function stepNpcs(dt) {
    if (!state || !(dt > 0)) return;
    if (!npcState.size) seedNpcs();
    if (!npcState.size) return;
    if (npcCoverVersion !== worldCoversVersion) linkNpcCovers();
    const solid = [...covers, ...worldCovers];
    const player = runtime?.player || null;
    for (const npc of npcState.values()) {
      if (npc.wait > 0) { npc.wait -= dt; npc.moving = false; continue; }
      if (!npc.hasTarget) {
        // 在出生点周围挑一个能走到的目标点；挑不到就原地再等一会儿。
        for (let attempt = 0; attempt < 6; attempt++) {
          const a = Math.random() * Math.PI * 2;
          const d = (0.35 + Math.random() * 0.65) * npc.profile.radius;
          const tx = npc.homeX + Math.cos(a) * d, ty = npc.homeY + Math.sin(a) * d;
          if (npcBlocked(npc, tx, ty, solid, player)) continue;
          npc.targetX = tx; npc.targetY = ty; npc.hasTarget = true;
          break;
        }
        if (!npc.hasTarget) { npc.wait = .6; npc.moving = false; continue; }
      }
      const dx = npc.targetX - npc.x, dy = npc.targetY - npc.y;
      const dist = Math.hypot(dx, dy), step = npc.profile.speed * dt;
      if (dist <= step) {
        npc.x = npc.targetX; npc.y = npc.targetY; npc.hasTarget = false; npc.moving = false;
        const [lo, hi] = npc.profile.pause;
        npc.wait = lo + Math.random() * (hi - lo);
      } else {
        const nx = npc.x + dx / dist * step, ny = npc.y + dy / dist * step;
        if (npcBlocked(npc, nx, ny, solid, player)) {
          npc.hasTarget = false; npc.moving = false; npc.wait = .35;
        } else {
          npc.x = nx; npc.y = ny; npc.angle = Math.atan2(dy, dx); npc.moving = true;
        }
      }
      const links = npcCoverLinks.get(npc.id);
      if (links) for (const cover of links) { cover.x = npc.x; cover.y = npc.y; }
    }
  }
  function npcAt(id) { return npcState.get(id) || null; }

  function begin(options = {}) {
    trailShelterAvailable = options.trailShelterAvailable === true;
    greenhouseAvailable = options.greenhouseAvailable === true;
    orchardYardAvailable = options.orchardYardAvailable || {};
    state = load();
    carriedIds.clear();
    for (const id of state.inventory || []) carriedIds.add(id);
    carried = carriedIds.size;
    worldCovers = [];
    worldCoversVersion++;
    npcState.clear();
    npcCoverVersion = -1;
    seedNpcs();
    phase = carried > 0 ? 'outbound' : (bankedAll(stageSites()) ? 'deposited' : 'outbound');
    exposureMs = 0;
    lastUpdateAt = null;
    lastPersistAt = 0;
    lastPersistPos = null;
    evacuationRetryAt = 0;
    lastAction = { name: '', at: 0 };
    message = options.message || (() => {});
    runtime = {
      player: options.player,
      setCovers: options.setCovers,
      setPickups: options.setPickups,
      refresh: options.refresh,
      onFelled: options.onFelled,
    };
    if(options.player?.ammo && global.ExpeditionEquipment) global.ExpeditionEquipment.initial(options.player,state.equipment);
    // v2 冷启动：恢复上次退出位置；只有位置存在且有限时才覆盖基地出生点。
    if (options.player && state.position) {
      options.player.x = state.position.x;
      options.player.y = state.position.y;
      if (Number.isFinite(state.position.angle)) options.player.angle = state.position.angle;
    }
    runtime.setCovers(coversNow());
    runtime.setPickups(activePickups());
    return state;
  }

  function objectiveCore() {
    const objectives = stageSites();
    const done = bankedAll(objectives);
    const dismantled = (state.dismantled || []).length;
    const status = `背包 ${carried} 件 · 已入库 ${state.stored} 件` + (dismantled ? ` · 已拆解 ${dismantled} 件` : '');
    if (done && state.trip === 0) {
      return { title: '首趟完成 · 在基地按 F 开始第二趟', target: depot, status: `废料 ${state.scrap} · 可在工作台制作修理包` };
    }
    if (done) return { title: '自由远征首轮完成 · 可继续探索或返回菜单', target: depot, status };
    if (carried > 0) return { title: '把物资带回基地入库', target: depot, status };
    const remaining = objectives.filter(waiting);
    if (state.trip === 0) {
      const target = remaining[0]?.id === 'landing-crate' ? landing : village;
      return { title: '沿路标前往村镇与河岸栈桥', target, status: `待拾取 ${remaining.length} 处物资` };
    }
    const nextEast = remaining[0] || farBank;
    if ((runtime?.player?.x ?? 0) > RIVER.x1 + 14) {
      return { title: '沿东岸道路搜集剩余物资', target: nextEast, status: `东岸待拾取 ${remaining.length} 处` };
    }
    if (state.bridgeRepaired) return { title: '通过已修栈桥 · 前往东岸', target: farBank, status };
    if (state.repairKits > 0) return { title: '前往栈桥按 F 修复 · 或向南绕行', target: landing, status };
    return { title: '东岸物资 · 制作修理包或沿南侧绕行', target: landing, status };
  }

  // 在原有目标文案上追加外围进度提示；原有 title / target / status 判定完全不变。
  function objective() {
    const result = objectiveCore();
    const outer = outerSummary();
    result.hint = `外围地区 ${outer.regionsVisited}/${outer.regionsTotal} · 地貌 ${outer.biomesVisited}/${outer.biomesTotal} · 外围物资 ${outer.waiting} 处`;
    return result;
  }

  function settleTrip(next) {
    const sites = next.trip === 0 ? supplySites : eastSites;
    if (bankedAll(sites, next)) {
      next.completedTrips = Math.max(next.completedTrips || 0, next.trip === 0 ? 1 : 2);
    }
    return next;
  }

  function deposit() {
    if (carried <= 0) { message('背包里没有可入库的物资'); return false; }
    const amount = carried;
    const next = settleTrip({ ...state, picked: [...state.picked, ...carriedIds],
      stored: state.stored + amount, scrap: state.scrap + amount,
      coins: state.coins + amount * 4, lastDeposit: { trip: state.trip, amount, at: Date.now() } });
    if (!save(next, { inventory: [] })) { message(lastSaveError + ' · 入库未保存'); return false; }
    state = next;
    carriedIds.clear();
    carried = 0;
    phase = bankedAll(stageSites()) ? 'deposited' : 'outbound';
    runtime.refresh();
    message(`已入库 ${amount} 件 · 库存 ${state.stored} · 废料 +${amount} · 货币 +${amount * 4}`);
    return true;
  }

  function pickUp(site) {
    if (state.picked.includes(site.id) || carriedIds.has(site.id)) return false;
    carriedIds.add(site.id);
    carried += 1;
    runtime.setPickups(activePickups());
    message(`拾取 ${site.name} · 背包 ${carried} 件`);
    return true;
  }

  function failExpedition(player, reason = '警戒区暴露') {
    // 失败只掉一件当趟未入库物资，遗落物仍可下一次拾回。
    const lostId = Array.from(carriedIds).at(-1) || null;
    const remainingIds = Array.from(carriedIds).filter(id => id !== lostId);
    const next = { ...state, failedTrips: (state.failedTrips || 0) + 1,
      lastFailure: { trip: state.trip, reason, lostId, at: Date.now() } };
    if (!save(next, { inventory: remainingIds })) { message(lastSaveError + ' · 撤离未结算'); return false; }
    state = next;
    if (lostId) carriedIds.delete(lostId);
    carried = carriedIds.size;
    exposureMs = 0;
    evacuationRetryAt = 0;
    player.x = base.x;
    player.y = base.y;
    runtime.setPickups(activePickups());
    runtime.refresh();
    const name = [...stageSites(), ...outerData().sites].find(site => site.id === lostId)?.name;
    message(`已紧急撤回基地 · ${name ? '遗落 ' + name + '，可返回拾回' : '未损失物资'} · 仓库与设施保留`);
    return true;
  }

  function persistProgress(player) {
    if (!state || !player) return;
    const now = performance.now();
    const position = { x: Number(player.x.toFixed(2)), y: Number(player.y.toFixed(2)), angle: Number((player.angle || 0).toFixed(4)) };
    if (now - lastPersistAt < 1200 && lastPersistPos &&
      Math.hypot(position.x - lastPersistPos.x, position.y - lastPersistPos.y) < 64) return;
    if (!save(state, { position, inventory: [...carriedIds], phase })) return;
    lastPersistAt = now;
    lastPersistPos = position;
  }

  function update(player) {
    if (!state || !player) return;
    const now = performance.now();
    const delta = lastUpdateAt === null ? 0 : Math.max(0, Math.min(100, now - lastUpdateAt));
    lastUpdateAt = now;
    stepNpcs(delta / 1000);
    if (inExposureArea(player)) {
      exposureMs = Math.min(EXPOSURE.duration, exposureMs + delta);
      if (exposureMs >= EXPOSURE.duration && now >= evacuationRetryAt) {
        if (!failExpedition(player)) evacuationRetryAt = now + 1500;
        return;
      }
    } else {
      exposureMs = 0;
    }
    for (const site of stageSites()) {
      if (!waiting(site) || Math.hypot(player.x - site.x, player.y - site.y) > 34) continue;
      if (inRiver(player.x, player.y)) continue;
      pickUp(site);
    }
    // 外围物资任何时候都可拾取；外圈河面不参与碰撞，所以不需要绕河判定。
    for (const site of outerData().sites) {
      if (!waiting(site) || Math.hypot(player.x - site.x, player.y - site.y) > 34) continue;
      pickUp(site);
    }
    // 到访记录：地区按八类计，地貌只计外围六类。
    const where = whereAt(player);
    if (where) {
      lastWhere = where;
      if (where.region && !state.visitedRegions.includes(where.region)) state.visitedRegions.push(where.region);
      if (!where.inCore && !state.visitedBiomes.includes(where.biome)) state.visitedBiomes.push(where.biome);
    }
    // 探索迷雾：按 200 单位网格记录已走过区域。
    const cell = `${Math.floor(player.x / 200)},${Math.floor(player.y / 200)}`;
    if (!state.explored.includes(cell)) {
      state.explored.push(cell);
      // 世界地图保留已探索区，不再按 400 格滚动覆盖旧记忆。
    }
    // 位置/迷雾/背包的节流落盘，保证异常退出后也能从最近一次有效档恢复。
    persistProgress(player);
  }

  // ---------------------------------------------------------------- 交互
  const SHOP = [{ id: 'repair-kit', name: '栈桥修理包', price: 12 }];
  // 外围交互站规则：action 返回 null 时只显示提示，不结算。
  const OUTER_STATION_RULES = {
    rural: { action: () => null, text: () => '农村 · 田埂告示：果园与温室已恢复，物资可带回基地入库' },
    city: { action: () => 'buy', text: () => `城市警务点 · 购买${SHOP[0].name} ${SHOP[0].price} 货币（余额 ${state.coins}）` },
    factory: {
      action: () => (carried > 0 ? 'dismantle' : null),
      text: () => (carried > 0 ? `工厂拆解台 · 拆解 1 件物资 → 废料 +1（背包 ${carried}）` : '工厂拆解台 · 背包为空'),
    },
    military: { action: () => null, text: () => '军事基地 · 值守亭：外围道路可自由通行，营区两侧有物资箱' },
    wasteland: { action: () => null, text: () => '荒野补给棚 · 可在这里歇脚，碎石场还有物资' },
    infected: { action: () => null, text: () => '感染区 · 危险标识：拿上物资尽快撤离' },
  };
  const near = (player, point, range = 70) => Math.hypot(player.x - point.x, player.y - point.y) <= range;
  // 基地是一个有工作台、拆解台和回收终端的区域，不是单点；冷启动停在基地设施旁
  // 也应能直接开始下一趟，不必再走回出生点。
  const inBase = player => !!player && player.x >= 220 && player.x <= 560 && player.y >= 650 && player.y <= 900;

  function promptFor(player) {
    if (!state || !player) return null;
    if (near(player, depot)) {
      if (carried > 0) return { key: 'F', text: `入库 ${carried} 件物资`, action: 'deposit' };
      if (state.trip === 0 && bankedAll(supplySites)) return { key: 'F', text: '回收终端 · 开始第二趟远征', action: 'next-trip' };
      if (state.trip >= 1 && bankedAll(eastSites)) return { key: 'F', text: '回收终端 · 两趟均已完成', action: null };
      return { key: 'F', text: '回收终端 · 背包为空', action: null };
    }
    if (inExposureArea(player)) {
      const left = Math.max(0, Math.ceil((EXPOSURE.duration - exposureMs) / 1000));
      return { key: '!', text: `警戒区 · 离开区域，${left}秒后紧急撤回基地`, action: null };
    }
    if (trailShelterAvailable && near(player, TRAIL_SHELTER.interaction, TRAIL_SHELTER.interaction.radius)) {
      return { key: 'F', text: '林缘避雨亭 · 可在这里歇脚', action: null };
    }
    if (greenhouseAvailable && near(player, GREENHOUSE.interaction, GREENHOUSE.interaction.radius)) {
      return { key: 'F', text: '村镇温室 · 旧告示：河岸栈桥断开时可从南侧绕行', action: null };
    }
    if (near(player, { x: 318, y: 806 })) {
      return { key: 'F', text: state.scrap >= 2 ? `工作台 · 用 2 废料制作修理包（废料 ${state.scrap}）` : `工作台 · 废料不足（${state.scrap}/2）`, action: state.scrap >= 2 ? 'craft' : null };
    }
    if (near(player, dismantleBench, 66)) {
      return { key: 'F', text: carried > 0 ? `拆解台 · 拆解 1 件物资 → 废料 +1（背包 ${carried}）` : '拆解台 · 背包为空', action: carried > 0 ? 'dismantle' : null };
    }
    if (near(player, { x: 1290, y: 730 }, 96)) {
      const item = SHOP[0];
      return { key: 'F', text: `摊亭 · 购买${item.name} ${item.price} 货币（余额 ${state.coins}）`, action: 'buy' };
    }
    if (near(player, { x: 1960, y: 760 }, 80) && !state.bridgeRepaired) {
      return { key: 'F', text: state.repairKits > 0 ? `修桥 · 消耗 1 个修理包（${state.repairKits}）` : '栈桥缺板 · 需要修理包（可在工作台制作或摊亭购买）', action: state.repairKits > 0 ? 'repair' : null };
    }
    // 外围六类地区的交互站：城市可购买、工厂可拆解，其余为地区提示。
    for (const station of outerData().stations) {
      if (!near(player, station, 78)) continue;
      const rule = OUTER_STATION_RULES[station.region];
      if (!rule) continue;
      return { key: 'F', text: rule.text(), action: rule.action(), station: station.id };
    }
    // 砍伐排在所有设施之后：站在树旁按 F 用斧头砍树。
    const tree = chopTarget(player);
    if (tree) {
      const id = chopId(tree);
      const left = state.treeHp[id] ?? TREE_HP;
      return { key: 'F', text: `砍伐树木 · 斧头（还需 ${left} 下）`, action: 'chop', tree: id };
    }
    return null;
  }

  let lastAction = { name: '', at: 0 };
  function interact(player) {
    const prompt = promptFor(player);
    if (!prompt) { message('附近没有可互动目标'); return false; }
    if (!prompt.action) { message(prompt.text); return false; }
    // 重复确认保护：同一动作 400 ms 内只结算一次。
    const now = performance.now();
    if (lastAction.name === prompt.action && now - lastAction.at < 400) return false;
    lastAction = { name: prompt.action, at: now };
    if (prompt.action === 'deposit') return deposit();
    if (prompt.action === 'next-trip') return nextTrip(player);
    if (prompt.action === 'chop') return chop(player, prompt.tree);
    if (prompt.action === 'dismantle') {
      if (carried <= 0) { message('背包里没有可拆解的物资'); return false; }
      const id = Array.from(carriedIds).at(-1);
      const remainingIds = Array.from(carriedIds).filter(carriedId => carriedId !== id);
      const next = settleTrip({ ...state, scrap: state.scrap + 1, dismantled: [...(state.dismantled || []), id] });
      if (!save(next, { inventory: remainingIds })) { message(lastSaveError); return false; }
      state = next;
      carriedIds.delete(id);
      carried = carriedIds.size;
      phase = bankedAll(stageSites()) ? 'deposited' : 'outbound';
      runtime.setPickups(activePickups());
      runtime.refresh();
      message(`已拆解 1 件物资 · 废料 ${state.scrap} · 背包 ${carried}`);
      return true;
    }
    if (prompt.action === 'craft') {
      if (state.scrap < 2) { message('废料不足'); return false; }
      const next = { ...state, scrap: state.scrap - 2, repairKits: state.repairKits + 1 };
      if (!save(next)) { message(lastSaveError); return false; }
      state = next;
      runtime.refresh();
      message(`制作完成 · 修理包 ${state.repairKits} 个 · 废料 ${state.scrap}`);
      return true;
    }
    if (prompt.action === 'buy') {
      const item = SHOP[0];
      if (state.coins < item.price) { message(`货币不足 · 需要 ${item.price}，余额 ${state.coins}`); return false; }
      const next = { ...state, coins: state.coins - item.price, repairKits: state.repairKits + 1,
        shopBought: [...state.shopBought, { id: item.id, at: Date.now() }] };
      if (!save(next)) { message(lastSaveError); return false; }
      state = next;
      runtime.refresh();
      message(`已购买${item.name} · 余额 ${state.coins} · 修理包 ${state.repairKits}`);
      return true;
    }
    if (prompt.action === 'repair') {
      if (state.repairKits < 1) { message('没有修理包'); return false; }
      const next = { ...state, repairKits: state.repairKits - 1, bridgeRepaired: true };
      if (!save(next)) { message(lastSaveError); return false; }
      state = next;
      runtime.setCovers(coversNow());
      runtime.refresh();
      message('栈桥已修好 · 可直接过河');
      return true;
    }
    return false;
  }

  function nextTrip(player = runtime?.player) {
    if (carried > 0) { message('请先把背包物资入库'); return false; }
    if (state.trip >= 1) { message(bankedAll(eastSites) ? '两趟均已完成，可自由探索' : '继续本趟东岸探索'); return false; }
    if (!bankedAll(supplySites)) { message('请先收齐并入库首趟三处物资'); return false; }
    if (player && !inBase(player)) { message('请先回到基地再开始第二趟'); return false; }
    const next = { ...state, trip: 1, completedTrips: Math.max(state.completedTrips || 0, 1) };
    if (!save(next, { inventory: [] })) { message(lastSaveError); return false; }
    state = next;
    carried = 0;
    phase = bankedAll(stageSites()) ? 'deposited' : 'outbound';
    if (player) { player.x = base.x; player.y = base.y; }
    exposureMs = 0;
    lastUpdateAt = null;
    runtime.setPickups(activePickups());
    runtime.refresh();
    message('第二趟出发 · 修桥直达东岸，或沿南侧免费绕行');
    return true;
  }

  function snapshot() {
    return {
      ...state, carried, phase,
      bridgeModel: state.bridgeRepaired ? 'expedition-bridge-intact' : 'expedition-bridge-gap',
      lastSaveError, where: lastWhere, outer: outerSummary(),
    };
  }

  // 出战准备（简报）页专用：只读地按存档推演一遍开局状态。
  // 不写盘、不改运行态：临时借用运行态变量算完目标、定位与待拾取清单后立刻还原，
  // begin() 仍会自己 load()，因此简报页看到的内容与真正开局的判定完全一致。
  function briefing() {
    const saved = load();
    const pos = saved.position && Number.isFinite(saved.position.x) && Number.isFinite(saved.position.y)
      ? { x: saved.position.x, y: saved.position.y, angle: Number.isFinite(saved.position.angle) ? saved.position.angle : 0 }
      : null;
    let archived = false;
    try { archived = !!localStorage.getItem(SAVE_KEY) || !!localStorage.getItem(SAVE_KEY_V1); } catch { /* ignore */ }
    const keep = { state, carried, phase, lastWhere, runtime };
    const added = [];
    for (const id of saved.inventory || []) if (!carriedIds.has(id)) { carriedIds.add(id); added.push(id); }
    const noop = () => {};
    try {
      state = saved;
      carried = carriedIds.size;
      phase = carried > 0 ? 'outbound' : (bankedAll(stageSites()) ? 'deposited' : 'outbound');
      // 目标文案里的「是否已在东岸」按存档落点判断：简报页要显示玩家上次停在哪里。
      runtime = pos ? { player: pos, setCovers: noop, setPickups: noop, refresh: noop, onFelled: noop } : null;
      lastWhere = pos ? whereAt(pos) : null;
      const data = outerData();
      return {
        state: saved, carried, phase, position: pos, where: lastWhere,
        objective: objective(), outer: outerSummary(),
        bridgeModel: saved.bridgeRepaired ? 'expedition-bridge-intact' : 'expedition-bridge-gap',
        lastSaveError, archived,
        stage: stageSites().map(site => ({ id: site.id, name: site.name, x: site.x, y: site.y, waiting: waiting(site) })),
        pickups: activePickups().map(p => ({ id: p.id, x: p.x, y: p.y, name: p.site.name })),
        stations: data.stations, regions: data.layouts,
      };
    } finally {
      for (const id of added) carriedIds.delete(id);
      state = keep.state; carried = keep.carried; phase = keep.phase; lastWhere = keep.lastWhere; runtime = keep.runtime;
    }
  }

  // 只读验收探针：仅读取当前状态，不修改任何玩法数据。
  function probe() {
    if (!state) return null;
    return {
      trip: state.trip,
      carried,
      stored: state.stored,
      scrap: state.scrap,
      coins: state.coins,
      repairKits: state.repairKits,
      bridgeRepaired: state.bridgeRepaired,
      picked: [...state.picked, ...carriedIds],
      dismantled: [...(state.dismantled || [])],
      explored: state.explored.length,
      failedTrips: state.failedTrips,
      lastFailure: state.lastFailure ? { ...state.lastFailure } : null,
      completedTrips: state.completedTrips,
      exposureMs,
      phase,
      lastSaveError,
      player: runtime?.player ? { x: Math.round(runtime.player.x), y: Math.round(runtime.player.y), angle: Number((runtime.player.angle || 0).toFixed(3)) } : null,
      activePickups: activePickups().map(site => site.id),
      worldCovers: worldCovers.length,
      seed: state.seed,
      generatorVersion: state.generatorVersion,
      region: regionAt(runtime?.player),
      objective: objective().title,
      where: lastWhere,
      outer: outerSummary(),
      visitedRegions: [...(state.visitedRegions || [])],
      visitedBiomes: [...(state.visitedBiomes || [])],
    };
  }

  global.ExpeditionMode = Object.freeze({
    layout: Object.freeze({
      level, entry: base, checkpoint: village, exit: depot, compound: landing, rally: farBank,
      trainingRange: null, southYard: farBank, eastDepot: depot,
      road, flank, bypass: detour, trenches: [], trainingVehicles: [],
      props, bridge: BRIDGE, river: RIVER,
      vehicles: vehicleSites(),
      seed: SEED, streaming: true,
      landmarks: [base, village, landing, farBank, depot],
      navigation: { entry: base, approach: village, objective: landing, exit: depot, landmarks: [base, village, landing, depot], route: road },
      isAirborne: () => false,
    }),
    begin, update, interact, promptFor, deposit, nextTrip, snapshot, briefing, objective, probe,
    where: whereAt, outer: () => outerData(), outerSummary,
    covers: coversNow, fixedCovers: fixedCoversNow, pickups: activePickups, setWorldCovers,
    felled: felledIds, chopTarget, vehicles: vehicleSites, vehicleSiteIds, crushableByVehicle, crush,
    npcs: () => [...npcState.values()].map(npc => ({
      id: npc.id, asset: npc.asset, x: npc.x, y: npc.y, angle: npc.angle, moving: npc.moving,
      homeX: npc.homeX, homeY: npc.homeY, clip: npc.profile.clip, rate: npc.profile.rate,
    })),
    npcAt, stepNpcs, npcProfile: asset => NPC_PROFILE[asset] || null,
    reload: () => { state = load(); return state; },
    saveNow: () => save(state, {
      inventory: [...carriedIds],
      position: runtime?.player ? {
        x: Number(runtime.player.x.toFixed(2)), y: Number(runtime.player.y.toFixed(2)),
        angle: Number((runtime.player.angle || 0).toFixed(4)),
      } : undefined,
    }),
    hasSave: () => { try { return !!localStorage.getItem(SAVE_KEY); } catch { return false; } },
    hasLegacySave: () => { try { return !!localStorage.getItem(SAVE_KEY_V1); } catch { return false; } },
    clearSave: () => { try { persistDisabled = true; localStorage.removeItem(SAVE_KEY); localStorage.removeItem(BACKUP_KEY); } catch { /* ignore */ } },
    reset: () => {
      state = fresh(); carriedIds.clear(); carried = 0; worldCovers = []; phase = 'outbound';
      worldCoversVersion++; npcState.clear(); npcCoverVersion = -1;
      exposureMs = 0; lastUpdateAt = null; evacuationRetryAt = 0;
      lastPersistAt = 0; lastPersistPos = null;
      return state;
    },
    get state() { return state; },
    get carried() { return carried; },
  });

  // 退出页面/切后台时补一次落盘；saveNow 在暂停菜单返回主菜单前也会调用。
  if (typeof addEventListener === 'function') {
    addEventListener('pagehide', () => {
      if (state && runtime?.player) save(state, {
        inventory: [...carriedIds],
        position: {
          x: Number(runtime.player.x.toFixed(2)), y: Number(runtime.player.y.toFixed(2)),
          angle: Number((runtime.player.angle || 0).toFixed(4)),
        },
      });
    });
  }
})(window);
