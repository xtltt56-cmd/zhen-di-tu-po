(function (global) {
  'use strict';

  // 自由远征模式层。只提供远征自己的规则：地图、区块与种子、迷雾、基地、
  // 采集与入库、拆解制作、交易、修桥绕行和独立存档。渲染、相机、键鼠、
  // 移动碰撞、地形接地、角色比例与动画、HUD、音效和画质全部走战役 3D 共享层。

  const SAVE_KEY_V1 = 'expedition_freeroam_save_v1';
  const BACKUP_KEY_V1 = SAVE_KEY_V1 + '_backup';
  // v2 使用独立键：旧 v1 入口和旧档保持可读，v2 只记录种子、版本、位置、迷雾、
  // 玩家造成的变化、背包和任务状态，不保存整张生成地图。
  const SAVE_KEY_BASE = 'expedition_freeroam_save_v2';
  const SCHEMA = 2;
  const home = global.ExpeditionBase;
  const DEFAULT_SEED = 20261205;
  // 内测种子入口：只为新档指定种子。已有进度始终绑定原世界，包含种子 0。
  let seedQuery = NaN, seedSlot=NaN;
  try {
    const rawSeed = new URLSearchParams(global.location?.search || '').get('seed');
    seedQuery = /^\d+$/.test(rawSeed) ? Number(rawSeed) : NaN;
    const slot=new URLSearchParams(global.location?.search||'').get('worldSlot');
    seedSlot=/^\d+$/.test(slot)?Number(slot):NaN;
  } catch { /* Node 夹具无 URLSearchParams */ }
  const validSeed = n => Number.isInteger(n) && n >= 0 && n <= 0xffffffff;
  const isolatedSlot = validSeed(seedSlot);
  const initialSeed = isolatedSlot?seedSlot:validSeed(seedQuery)?seedQuery:DEFAULT_SEED;
  const SAVE_KEY = SAVE_KEY_BASE+(isolatedSlot?':seed:'+seedSlot:'');
  const BACKUP_KEY = SAVE_KEY+'_backup';
  let worldSeed = initialSeed;
  const GENERATOR_VERSION = global.ExpeditionWorld?.GENERATOR_VERSION || 'expedition-procgen-2.0.0';
  const UNIT = global.SceneScale.worldUnit;

  // ---------------------------------------------------------------- 地图
  // 1 游戏单位 = 1/15 m。基地在西，村镇居中，河岸栈桥在东。
  const level = {
    name: '自由远征 · 基地与东岸', w: 3000, h: 1500,
    goal: { x: 2021, y: 760 }, entry: 'base', exit: 'base', theme: '#5d5a42',
    // 二期外围：固定地图只作为基地/村镇/栈桥锚点，越过东、南边界后由
    // expedition-world.js 按种子生成区块。campaign-preview-3d 只读这两个字段。
    get seed() { return worldSeed; }, streaming: true,
  };
  const base = { x: 360, y: 760, name: '基地', kind: 'entry' };
  const village = { x: 1250, y: 760, name: '村镇', kind: 'objective' };
  const landing = { x: 1960, y: 760, name: '河岸栈桥', kind: 'objective' };
  const farBank = { x: 2255, y: 700, name: '东岸', kind: 'support' };
  const depot = { x: 392, y: 704, name: '入库点', kind: 'support' };
  const dismantleBench = { x: 510, y: 820, name: '拆解台', kind: 'support' };
  const road = [base, { x: 800, y: 760 }, village, { x: 1750, y: 760 }, landing];
  // 绕开村东建筑外缘 x=1885，给半径 14 的玩家和转向误差留出余量。
  const detour = [{ x: 1915, y: 760 }, { x: 1915, y: 1300 }, { x: 2300, y: 1300 }, farBank];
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
  const neighborhoodHouses=(global.ExpeditionWorld.TOWN_BLOCKS||[]).map(item=>{
    const info=global.ExpeditionWorld.DISTRICT_PARTS[item.part];
    return {...item,asset:info.fallback};
  });
  const props = [
    ...neighborhoodHouses,
    ...ORCHARD_YARD,
    TRAIL_SHELTER.visual,
    GREENHOUSE.visual,
    // Fixed-core visual landmark only: keep both southern detour tracks unblocked.
    { id: 'river-service-water-tower', asset: 'expedition-water-tower', x: 2140, y: 1350, angle: 0 },
    // ---- 基地
    { id: 'base-orchard-a', asset: 'expedition-orchard-tree', farAsset: 'expedition-orchard-tree-far', x: 207, y: 657, angle: 0.2, scale: 1.05 },
    { id: 'base-orchard-b', asset: 'expedition-orchard-tree', farAsset: 'expedition-orchard-tree-far', x: 339, y: 587, angle: 1.4, scale: 0.92 },
    { id: 'base-orchard-c', asset: 'expedition-orchard-tree', farAsset: 'expedition-orchard-tree-far', x: 514, y: 618, angle: 2, scale: 0.96 },
    { id: 'base-orchard-d', asset: 'expedition-orchard-tree', farAsset: 'expedition-orchard-tree-far', x: 157, y: 765, angle: -0.9, scale: 1.13 },
    { id: 'base-orchard-e', asset: 'expedition-orchard-tree', farAsset: 'expedition-orchard-tree-far', x: 589, y: 882, angle: 0.1, scale: 0.83 },
    { id: 'base-orchard-f', asset: 'expedition-orchard-tree', farAsset: 'expedition-orchard-tree-far', x: 389, y: 926, angle: 2, scale: 0.95 },
    { id: 'base-shell', asset: 'expedition-base', x: 300, y: 690, angle: 0 },
    { id: 'depot-kiosk', asset: 'expedition-kiosk', x: 392, y: 672, angle: 0 },
    { id: 'workbench', asset: 'expedition-workbench', x: 318, y: 806, angle: 0 },
    { id: 'dismantle-bench', asset: 'expedition-workbench', x: 510, y: 820, angle: Math.PI },
    { id: 'dismantle-board', asset: 'expedition-board', x: 546, y: 805, angle: 0 },
    { id: 'base-arch', asset: 'expedition-arch', x: 470, y: 760, angle: Math.PI / 2 },
    { id: 'base-board', asset: 'expedition-board', x: 430, y: 716, angle: 0 },
    { id: 'base-police', asset: 'expedition-police-hy3d', x: 236, y: 822, angle: 0.5 },
    { id: 'road-humvee', asset: 'expedition-humvee-hy3d', x: 760, y: 700, angle: Math.PI / 2 },
    { id: 'road-hstvl', asset: 'expedition-hstvl-hy3d', x: 880, y: 700, angle: Math.PI / 2 },// 基地东侧主路北肩（与悍马同列），炮口顺路向东（长轴 6.9m 沿路）
    { id: 'civil-sedan-base', asset: 'civil-sedan', x: 655, y: 892, angle: Math.PI / 2 },
    { id: 'civil-humvee-base', asset: 'civil-humvee', x: 795, y: 892, angle: Math.PI / 2 },
    { id: 'base-parking-bay', asset: 'expedition-parking-bay', x: 236, y: 822, angle: 0.5, scale: 1.65 },
    { id: 'base-patrol', asset: 'expedition-npc-patrol', x: 161, y: 694, angle: 1.2 },
    // ---- 村镇
    { id: 'village-command', asset: 'expedition-b03', x: 1210, y: 606, angle: 0, scale: 1.6 },
    { id: 'village-house', asset: 'expedition-b07', x: 1382, y: 608, angle: 0, scale: 1.4 },
    { id: 'village-flat', asset: 'expedition-b06', x: 1570, y: 602, angle: 0, scale: 2.0 },
    { id: 'village-warehouse', asset: 'expedition-b02', x: 1090, y: 1051, angle: Math.PI, scale: 2.4 },
    { id: 'stall', asset: 'expedition-stall', x: 1250, y: 696, angle: 0 },
    { id: 'counter', asset: 'expedition-counter', x: 1326, y: 700, angle: 0 },
    { id: 'village-store', asset: 'expedition-store', x: 1380, y: 820, angle: Math.PI },
    { id: 'village-shop', asset: 'expedition-cityshop', x: 1518, y: 852, angle: Math.PI },
    { id: 'village-office', asset: 'expedition-cityoffice', x: 1667, y: 861, angle: Math.PI },
    { id: 'village-truck', asset: 'expedition-truck', x: 1150, y: 890, angle: 1.2 },
    { id: 'village-board', asset: 'expedition-board', x: 1206, y: 706, angle: 0 },
    { id: 'village-police', asset: 'expedition-police-hy3d', x: 1492, y: 700, angle: Math.PI / 2 },
    { id: 'village-npc', asset: 'expedition-npc', x: 1290, y: 724, angle: 1.6 },// 站在摊亭前，不占主路路面
    { id: 'village-clerk', asset: 'expedition-npc-clerk', x: 1340, y: 723, angle: -1.6 },// 站在柜台前，不占主路路面
    // ---- 路标
    { id: 'return-marker-west-shoulder', asset: 'expedition-return-marker', x: 900, y: 819, angle: .16 },
    { id: 'marker-1', asset: 'expedition-marker', x: 620, y: 724, angle: 0 },
    { id: 'marker-2', asset: 'expedition-marker', x: 1000, y: 709, angle: 0 },
    { id: 'marker-3', asset: 'expedition-marker', x: 1640, y: 709, angle: 0 },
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
    { id: 'east-factory', asset: 'expedition-factory', x: 2411, y: 711, angle: 0 },// 厂房整体在绕行道东段东侧，不压路面
    { id: 'east-warehouse', asset: 'expedition-b02', x: 2405, y: 540, angle: 0, scale: 2.4 },
    { id: 'east-tower', asset: 'expedition-citytower', x: 2448, y: 913, angle: 0 },
    { id: 'east-house', asset: 'expedition-b07', x: 2200, y: 1198, angle: 0, scale: 1.4 },
    { id: 'east-infected-1', asset: 'expedition-infected', x: 2162, y: 835, angle: 2.4 },
    { id: 'east-infected-2', asset: 'expedition-infected', x: 2588, y: 821, angle: 2.9 },
    { id: 'east-bank-resident', asset: 'expedition-npc-resident', x: 2413, y: 1138, angle: 2.4 },
    { id: 'east-infected-3', asset: 'expedition-infected', x: 2371, y: 1138, angle: 1.2 },// 站在绕行道东段路肩，不占路面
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
    apache: 'apache',
    'civil-sedan': 'civil-sedan',
    'civil-humvee': 'civil-humvee',
    'expedition-hstvl-hy3d': 'hstv',
    'expedition-humvee-hy3d': 'humvee',
    'expedition-police-hy3d': 'police',
    'expedition-truck': 'truck',
    'expedition-yard-service-truck': 'truck',
  };
  function vehicleSites() {
    const list = [];
    const push = (id, asset, x, y, angle, faction) => {
      const type = VEHICLE_TYPE_BY_ASSET[asset];
      if (type) list.push({ id, type, x, y, angle: angle || 0 });
    };
    for (const item of props) push(item.id, item.asset, item.x, item.y, item.angle, item.faction);
    for (const layout of outerData().layouts) {
      for (const member of layout.members || []) push(member.id, member.asset, member.x, member.y, member.angle, member.faction);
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
  const houseCovers=neighborhoodHouses.map(item=>{
      const info=global.ExpeditionWorld.DISTRICT_PARTS[item.part];
      return rect(item.x,item.y,info.w*M,info.d*M,item.angle,{tag:item.id,height:info.h});
    });
  const covers = [
    ...houseCovers,
    rect(207, 657, 0.56 * M, 0.56 * M, 0, { tag: 'base-orchard-a', tree: true }), // 基地树干
    rect(339, 587, 0.56 * M, 0.56 * M, 0, { tag: 'base-orchard-b', tree: true }), // 基地树干
    rect(514, 618, 0.56 * M, 0.56 * M, 0, { tag: 'base-orchard-c', tree: true }), // 基地树干
    rect(157, 765, 0.56 * M, 0.56 * M, 0, { tag: 'base-orchard-d', tree: true }), // 基地树干
    rect(589, 882, 0.56 * M, 0.56 * M, 0, { tag: 'base-orchard-e', tree: true }), // 基地树干
    rect(389, 926, 0.56 * M, 0.56 * M, 0, { tag: 'base-orchard-f', tree: true }), // 基地树干
    rect(300, 690, 4.56 * M, 4.42 * M),      // 基地外壳
    rect(392, 672, 1.92 * M, 1.18 * M),      // 回收终端
    rect(318, 806, 1.85 * M, 0.86 * M),      // 工作台
    rect(430, 716, 1.96 * M, 0.38 * M),      // 告示板
    // 巡逻车 / 悍马 / HSTV-L / 警车 / 卡车已改成可驾驶载具，碰撞由载具自身提供，这里不再放静态碰撞盒。
    rect(1210, 606, 11.4 * M, 8.2 * M, 0, { tag: 'village-command', height: 6.95 }),       // 指挥所 B03
    rect(1382, 608, 9.1 * M, 6.9 * M, 0, { tag: 'village-house', height: 5.27 }),       // 破损民居 B07
    rect(1570, 602, 12.8 * M, 7.8 * M, 0, { tag: 'village-flat', height: 8.52 }),      // 公寓 B06
    rect(1090, 1051, 15.2 * M, 8 * M, 0, { tag: 'village-warehouse', height: 6.65 }),      // 仓库 B02
    rect(1250, 696, 3.24 * M, 2.11 * M),     // 摊亭
    rect(1326, 700, 1.72 * M, 0.81 * M),     // 柜台
    rect(1380, 820, 3.11 * M, 1.71 * M),     // 旧摊棚
    rect(1518, 852, 7.4 * M, 6.5 * M, 0, { tag: 'village-shop', height: 4.9 }),     // 临街商铺
    rect(1667, 861, 8.1 * M, 7.6 * M, 0, { tag: 'village-office', height: 7.95 }),     // 办公楼
    rect(1206, 706, 1.96 * M, 0.38 * M),     // 村镇告示板
    rect(2411, 711, 16 * M, 10.4 * M, 0, { tag: 'east-factory', height: 8.2 }),     // 东岸旧厂房（整体在绕行道东段东侧，不压路面）
    rect(2405, 540, 18 * M, 9 * M, 0, { tag: 'east-warehouse', height: 7.2 }),      // 东岸仓库
    rect(2448, 913, 12.7 * M, 12.7 * M, 0, { tag: 'east-tower', height: 34.8 }),     // 塔楼
    rect(2200, 1198, 8.4 * M, 6.6 * M, 0, { tag: 'east-house', height: 5.08 }),      // 南绕民居
    // ---- 补齐碰撞：原先这些实体完全没有碰撞盒，人物可以直接穿过去
    rect(470, 699.85, 0.62 * M, 0.66 * M, Math.PI / 2, { gatePost: true }), // 基地拱门北柱（两柱中心距 8.02m，净宽 7.40m）
    rect(470, 820.15, 0.62 * M, 0.66 * M, Math.PI / 2, { gatePost: true }), // 基地拱门南柱
    rect(620, 724, 0.80 * M, 0.55 * M),      // 路标 1
    rect(1000, 709, 0.80 * M, 0.55 * M),     // 路标 2
    rect(1640, 709, 0.80 * M, 0.55 * M),     // 路标 3
    rect(1870, 1280, 0.80 * M, 0.55 * M),    // 路标 4（南绕西段，立在路肩不占路面）
    rect(1870, 1110, 0.80 * M, 0.55 * M),    // 路标 5（南绕西段，立在路肩不占路面）
    rect(900, 819, 1.04 * M, 0.46 * M, 0.16),// 返程路标（南肩，盒体完全在路面外）
    rect(2140, 1350, 3.51 * M, 3.22 * M),    // 河岸水塔（碰撞与可见模型一致，南绕走廊仍留 28 单位）
    rect(1515, 1211.5, 0.9 * M, 0.9 * M, 0, { tag: 'village-orchard-a', tree: true }),    // 果园树干 a
    rect(1480.5, 1124.5, 0.9 * M, 0.9 * M, 0, { tag: 'village-orchard-b', tree: true }),  // 果园树干 b
    rect(1507.5, 1040.5, 0.9 * M, 0.9 * M, 0, { tag: 'village-orchard-c', tree: true }),  // 果园树干 c
    rect(161, 694, 0.92 * M, 0.36 * M, 1.2, { npc: 'base-patrol' }),  // 基地巡逻兵
    rect(1290, 724, 0.92 * M, 0.36 * M, 1.6, { npc: 'village-npc' }), // 村镇居民（摊亭前，不占主路）
    rect(1340, 723, 0.92 * M, 0.36 * M, -1.6, { npc: 'village-clerk' }),// 村镇店员（柜台前，不占主路）
    // ---- 体检补齐：拆解台、拆解告示板、东岸感染者原先没有碰撞盒，人物可以直接穿过去
    rect(510, 820, 1.85 * M, 0.86 * M, Math.PI),// 拆解台（工作台同款 1.85×0.86m）
    rect(546, 805, 1.96 * M, 0.38 * M),      // 拆解告示板（南肩，盒体在路面外）
    rect(2162, 835, 1.00 * M, 0.36 * M, 2.4, { npc: 'east-infected-1' }),// 东岸感染者 1（朝向与模型一致）
    rect(2588, 821, 1.00 * M, 0.36 * M, 2.9, { npc: 'east-infected-2' }),// 东岸感染者 2（朝向与模型一致）
    rect(2413, 1138, .92 * M, .4 * M, 2.4, { npc: 'east-bank-resident' }),
    rect(2371, 1138, 1.00 * M, 0.36 * M, 1.2, { npc: 'east-infected-3' }),// 东岸感染者 3（绕行道东段路肩，朝向与模型一致）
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
  class UnsupportedWorld extends Error {}
  function decode(raw) {
    const wrapper = JSON.parse(raw);
    if (!wrapper?.payload || hash(wrapper.payload) !== wrapper.checksum) throw new Error('远征存档校验失败');
    const data = JSON.parse(wrapper.payload);
    if (![1, SCHEMA].includes(data.schema)) throw new UnsupportedWorld('不支持此存档版本');
    if (!data.state || typeof data.state !== 'object' || Array.isArray(data.state)) throw new Error('远征存档结构无效');
    const { seed, generatorVersion, baseLevel } = data.state;
    if (baseLevel !== undefined && (!Number.isInteger(baseLevel) || baseLevel<1 || baseLevel>4))
      throw new UnsupportedWorld('不支持的基地等级');
    if (seed !== undefined && !validSeed(seed)) throw new UnsupportedWorld('远征种子无效');
    if (generatorVersion !== undefined && generatorVersion !== GENERATOR_VERSION)
      throw new UnsupportedWorld('生成器版本不匹配');
    return { schema: data.schema, state: data.state };
  }
  function fresh() {
    return {
      baseLevel: 1, trackedSite: null, life: global.ExpeditionLife?.normalize(null,1),
      seed: initialSeed, generatorVersion: GENERATOR_VERSION,
      position: null, inventory: [],
      trip: 0, stored: 0, scrap: 0, coins: 0, repairKits: 0,
      picked: [], dismantled: [], bridgeRepaired: false, toolTaken: false, shopBought: [],
      explored: [], lastDeposit: null, completedTrips: 0, failedTrips: 0, lastFailure: null,
      visitedRegions: [], visitedBiomes: [], settlementsVisited: [], observations: [],
      felled: [], treeHp: {}, infectedCivilians: {}, defeatedNpcs: [],
    };
  }
  function normalize(saved) {
    const next = { ...fresh(), ...(saved || {}) };
    next.b1=saved?.b1===true;
    if(global.ExpeditionRoster)next.character=global.ExpeditionRoster.get(next.character).id;
    if(global.ExpeditionLife)next.life=global.ExpeditionLife.normalize(saved?.life,next.baseLevel);
    if (typeof next.trackedSite !== 'string') next.trackedSite = null;
    if (saved && saved.seed === undefined) next.seed = DEFAULT_SEED;
    next.generatorVersion = next.generatorVersion || GENERATOR_VERSION;
    next.inventory = Array.isArray(next.inventory) ? [...new Set(next.inventory.filter(id => typeof id === 'string'))] : [];
    next.explored = Array.isArray(next.explored) ? next.explored : [];
    next.picked = Array.isArray(next.picked) ? next.picked : [];
    next.dismantled = Array.isArray(next.dismantled) ? next.dismantled : [];
    // 外围到访记录是二期新增的可选字段：旧档没有就按空数组补齐，不影响原有进度。
    next.visitedRegions = Array.isArray(next.visitedRegions) ? next.visitedRegions.filter(id => typeof id === 'string') : [];
    next.visitedBiomes = Array.isArray(next.visitedBiomes) ? next.visitedBiomes.filter(id => typeof id === 'string') : [];
    next.settlementsVisited=Array.isArray(next.settlementsVisited)?[...new Set(next.settlementsVisited.filter(id=>typeof id==='string'&&dynamicSeedId(id,next.seed)&&!id.includes('/')))]:[];
    // 砍伐记录同样是可选字段：旧档没有就按空补齐，不影响原有进度。
    next.felled = Array.isArray(next.felled) ? next.felled.filter(id => typeof id === 'string') : [];
    next.treeHp = next.treeHp && typeof next.treeHp === 'object' && !Array.isArray(next.treeHp)
      ? Object.fromEntries(Object.entries(next.treeHp).filter(([id, hp]) => typeof id === 'string' && Number.isInteger(hp) && hp > 0))
      : {};
    const ambientPrefix = 'ambient:' + (global.ExpeditionWildlife?.RULE_VERSION ?? 1) + ':' + next.generatorVersion + ':' + next.seed + '/';
    next.defeatedNpcs = Array.isArray(next.defeatedNpcs)
      ? [...new Set(next.defeatedNpcs.filter(id => typeof id === 'string' && (
          /^[a-z0-9][a-z0-9-]{0,95}$/.test(id) ||
          (dynamicSeedId(id,next.seed)) ||
          (id.startsWith(ambientPrefix) && /^-?\d+,-?\d+\/\d+$/.test(id.slice(ambientPrefix.length))))))]
      : [];
    next.observations=Array.isArray(next.observations)?[...new Set(next.observations.filter(id=>typeof id==='string'&&dynamicSeedId(id,next.seed)))]:[];
    const conversions = next.infectedCivilians;
    next.infectedCivilians = conversions && typeof conversions === 'object' && !Array.isArray(conversions)
      ? Object.fromEntries(Object.entries(conversions).filter(([id, entry]) =>
          (/^[a-z0-9][a-z0-9-]{0,95}$/.test(id) || (dynamicSeedId(id,next.seed))) && entry?.seed === next.seed &&
          [entry.x, entry.y, entry.angle].every(Number.isFinite)))
      : {};
    if (!next.position || !Number.isFinite(next.position.x) || !Number.isFinite(next.position.y)) next.position = null;
    return next;
  }
  let lastSaveError = '';
  let saveBlocked = false;
  let persistDisabled = false;
  function selectWorld(seed) {
    if (worldSeed === seed) return;
    worldSeed = seed;
    npcSiteCache = null;
    vehicleSiteIdCache = null;
    lastWhere = null;
  }
  function load() {
    saveBlocked = false;
    let raw = null;
    try {
      raw = localStorage.getItem(SAVE_KEY);
      if (raw === null && localStorage.getItem(BACKUP_KEY) !== null) throw new Error('缺少主档');
      if (raw !== null) {
        const decoded = decode(raw);
        lastSaveError = '';
        return normalize(decoded.state);
      }
    } catch (error) {
      if (error instanceof UnsupportedWorld) {
        saveBlocked = true;
        lastSaveError = error.message + '，已暂停写入以保护原档';
        return fresh();
      }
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
      const legacy = isolatedSlot?null:localStorage.getItem(SAVE_KEY_V1);
      if (legacy) {
        const decoded = decode(legacy);
        lastSaveError = '已从 v1 远征档迁移到 v2（v1 原档保留）';
        return normalize(decoded.state);
      }
    } catch (error) {
      saveBlocked = true;
      lastSaveError = 'v1 旧档不可用，已保护原档：' + error.message;
    }
    return fresh();
  }
  function persistable(state, options = {}) {
    const position = options.position || (runtime?.player ? {
      x: Number(runtime.player.x.toFixed(2)), y: Number(runtime.player.y.toFixed(2)),
      angle: Number((runtime.player.angle || 0).toFixed(4)),
    } : state.position);
    return {
      ...state, seed: state.seed ?? worldSeed, generatorVersion: state.generatorVersion || GENERATOR_VERSION,
      position, inventory: [...state.inventory], explored: [...(state.explored || [])],
      phase: options.phase || phase,
      ...(runtime?.player?.expeditionEquipment ? {equipment: global.ExpeditionEquipment.save(runtime.player)} : {}),
    };
  }
  function save(state, options = {}) {
    if (persistDisabled && !options.force) return false;
    if (saveBlocked && !options.force) {
      if (!lastSaveError) lastSaveError = '存档不可用，已暂停写入以保护原档';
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
        try {
          const saved = decode(previous).state;
          if ((saved.seed ?? DEFAULT_SEED) !== state.seed) throw new UnsupportedWorld('远征世界已切换，请重新加载');
          if ((saved.baseLevel ?? 1) > state.baseLevel) throw new UnsupportedWorld('基地已升级，请重新加载');
          if((saved.life?.revision||0)>(options.lifeRevision??state.life?.revision??0))throw new UnsupportedWorld('居民或作息已更新，请重新加载');
          previousValid = true;
        } catch (error) {
          if (error instanceof UnsupportedWorld) throw error;
          // 损坏的主档不能覆盖可用备份。
        }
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
  // 背包顺序决定遇险时掉落哪件。背包很小，直接从同一份有序 ID 列表派生数量和归属。
  const carriedCount = () => state?.inventory.length ?? 0;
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
  let homeBodies = [];
  function syncHome() {
    homeBodies = home?.bodies(state.baseLevel) || [];
  }

  function stageSites() {
    return state.trip === 0 ? supplySites : eastSites;
  }
  const collected = (site, saved = state) => saved.picked.includes(site.id) || (saved.dismantled || []).includes(site.id);
  const bankedAll = (list, saved = state) => list.every(site => collected(site, saved));
  const waiting = (site) => !collected(site) && !state.inventory.includes(site.id);

  // ------------------------------------------------------------ 外围六类地区
  // 外围物资与交互站来自世界契约的落点表，任何时候都可拾取与互动；
  // 它们不并入 stageSites()，因此不会改变「两趟完成」的旧判定，也不会动旧存档结构。
  const outerCache = { seed: null, layouts: [], sites: [], stations: [] };
  function outerData() {
    if (outerCache.seed === worldSeed) return outerCache;
    const world = global.ExpeditionWorld;
    const layouts = world?.outerRegionLayouts ? world.outerRegionLayouts(worldSeed) : [];
    const sites = [];
    const stations = [];
    for (const layout of layouts) {
      for (const crate of layout.crates) sites.push({ id: crate.id, x: crate.x, y: crate.y, name: crate.name, region: layout.id });
      if (layout.station) stations.push({ id: layout.station.id, x: layout.station.x, y: layout.station.y, region: layout.id, name: layout.name });
    }
    outerCache.seed = worldSeed;
    outerCache.layouts = layouts;
    outerCache.sites = sites;
    outerCache.stations = stations;
    return outerCache;
  }

  const dynamicId = id => /^os[23]:\d+:-?\d+,-?\d+(?:\/[a-z0-9-]+)?$/.test(id)
    || /^os4:\d+:[a-z]+:(?:ordinary|infected)(?::[a-z0-9-]+)?(?:\/[a-z0-9-]+)?$/.test(id);
  const dynamicSeedId=(id,seed)=>dynamicId(id)&&id.split(':',3)[1]===String(seed);
  function allOuterData() {
    const fixed=outerData(),world=global.ExpeditionWorld;
    const discovered=world?.discoveredSettlements?.(worldSeed,state?.settlementsVisited)||[];
    return discovered.length?{...fixed,layouts:fixed.layouts.concat(discovered),stations:fixed.stations.concat(discovered.flatMap(s=>s.services||[]))}:fixed;
  }
  let dynamicKey='',nearSettlements=[],dynamicLoot=[];
  function refreshDynamic(player) {
    const world=global.ExpeditionWorld;
    if(!player||!world?.settlementsNear)return false;
    const {cx,cy}=world.chunkOf(player.x,player.y), key=worldSeed+':'+world.chunkKey(cx,cy);
    if(key===dynamicKey)return false;
    dynamicKey=key;
    const local=world.settlementsNear(worldSeed,(cx+.5)*world.CHUNK_SIZE,(cy+.5)*world.CHUNK_SIZE,world.CHUNK_SIZE*2);
    nearSettlements=local;
    dynamicLoot=local.flatMap(site=>site.crates);
    const keep=new Set();
    for(const site of local)for(const m of site.members){
      if(!NPC_ASSETS.has(m.asset))continue;
      keep.add(m.id);
      if(!npcState.has(m.id))restoreNpc(m);
    }
    for(const id of npcState.keys())if(dynamicId(id)&&!keep.has(id))npcState.delete(id);
    npcCoverVersion=-1;
    return true;
  }
  function protectDynamicResume(player){
    const w=global.ExpeditionWorld,c=global.BattleCollision;
    if(!c||!w?.settlementsNear)return;
    const near=w.settlementsNear(worldSeed,player.x,player.y,230);
    const shapes=near.flatMap(s=>s.members.filter(m=>m.cover&&!NPC_ASSETS.has(m.asset)).map(m=>c.shape({
      x:m.x,y:m.y,footprint:m.box,angle:m.angle,r:m.radius
    })));
    const clear=point=>shapes.every(shape=>c.clearance(point,shape)>(player.r||14));
    if(clear(player))return;
    for(let d=18;d<=216;d+=18)for(let i=0;i<16;i++){
      const a=i*Math.PI/8,point={x:player.x+d*Math.cos(a),y:player.y+d*Math.sin(a)};
      if(clear(point)){player.x=point.x;player.y=point.y;return;}
    }
    const site=near[0];
    if(site&&clear(site)){player.x=site.x;player.y=site.y;}
  }
  function dynamicSite(id){return global.ExpeditionWorld?.settlementById?.(worldSeed,id)?.crates.find(s=>s.id===id);}
  function nearbyLoot(player){
    const w=global.ExpeditionWorld;
    if(!player||!w?.settlementsNear)return [];
    const p=w.chunkOf(player.x,player.y);
    if(dynamicKey===worldSeed+':'+w.chunkKey(p.cx,p.cy))return dynamicLoot;
    return w.settlementsNear(worldSeed,player.x,player.y,w.CHUNK_SIZE*2).flatMap(s=>s.crates);
  }

  let lastWhere = null;
  function outerSummary() {
    const data = outerData();
    return {
      crates: data.sites.length,
      waiting: data.sites.filter(waiting).length,
      regionsTotal: global.ExpeditionWorld.CORE_REGIONS.length + global.ExpeditionWorld.OUTER_REGIONS.length,
      regionsVisited: state ? state.visitedRegions.length : 0,
      settlementsDiscovered: state?.settlementsVisited?.length||0,
      biomesTotal: 6,
      biomesVisited: state ? state.visitedBiomes.length : 0,
    };
  }

  function activePickups() {
    return [...stageSites(), ...outerData().sites,...nearbyLoot(runtime?.player)].filter(waiting)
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
    const data = world.generateChunk(worldSeed, chunk.cx, chunk.cy);
    if (data.infection >= 4) return 'infected';
    if ((chunk.cx * 2 + chunk.cy * 3) % 3 === 0) return 'outpost';
    return data.biome === 'riverbank' ? 'riverbank' : 'wilds';
  }
  // 二期新增：地貌与地区的中文定位，供 HUD 与验收使用。
  function whereAt(player) {
    const world = global.ExpeditionWorld;
    if (!player || !world?.locate) return null;
    return world.locate(worldSeed, player.x, player.y);
  }

  function fixedCoversNow() {
    const list = [...covers, ...riverCovers, ...homeBodies];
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
    if (runtime) {
      linkNpcCovers();
      runtime.setCovers(coversNow());
    }
  }

  // ---------------------------------------------------------------- 砍伐
  // 斧头可以砍树：外围自然件与果园树都带可识别的 id，砍倒后写入存档并通知 3D 层。
  const TREE_HP = 3;
  const TREE_CONTACT_GAP = 24;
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
    let best = null, bestGap = TREE_CONTACT_GAP;
    for (const cover of coversNow()) {
      if (!isTree(cover) || cover.hp <= 0) continue;
      const gap = Math.hypot(player.x - cover.x, player.y - cover.y) - (cover.r || 0);
      if (gap < bestGap) { bestGap = gap; best = cover; }
    }
    return best;
  }
  function chop(player,id) {
    if(!state||!player||player.dead||player.hp<=0||player.inVehicle||player.jumpZ>0||player.reload>0||player.fire>0)return false;
    const motion=global.ExpeditionActionMotion;
    if(!motion||motion.active(player))return false;
    const gear=global.ExpeditionEquipment;
    const axe=gear?.entries.findIndex(entry=>entry.id==='axe')??-1;
    const tree=chopTarget(player);
    if(axe<0||!player.expeditionEquipment||!tree||chopId(tree)!==id)return false;
    if(player.weapon!==axe)gear.set(player,axe);
    return motion.begin(player,'chop',{
      angle:Math.atan2(tree.y-player.y,tree.x-player.x),valid:()=>!!state&&player.weapon===axe,
      contact:()=>settleChop(player,id)
    });
  }
  function settleChop(player,id) {
    // 同一棵树必须在接触帧仍可达；离开或其他角色先砍倒时不结算。
    const tree=coversNow().find(cover=>isTree(cover)&&chopId(cover)===id);
    if(!state||!tree||tree.hp<=0||Math.hypot(player.x-tree.x,player.y-tree.y)-(tree.r||0)>=TREE_CONTACT_GAP)return false;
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
  const INFECTED_ASSET = 'expedition-infected';
  const INFECTED_CONTACT = 32;
  const NPC_ACTIVATION_RADIUS = 360;
  const INFECTED_FOOTPRINT = { w: M, h: .36 * M };
  const NPC_BODY_RADIUS = 11; // 约 0.73 m，和步兵碰撞半径同量级
  // 核心区主路沿 y=760 贯穿东西：NPC 不往路面上走，免得挡住车队。
  const onCoreRoad = (x, y) => x > 340 && x < 1990 && Math.abs(y - 760) < 24;
  const npcState = new Map();
  const coreNpcBodies = covers.filter(c => c.npc).map(c => [c, { ...c }]);
  let defeatedNpcs = new Set();
  const isNpcDefeated = id => defeatedNpcs.has(id);
  let npcSiteCache = null;
  function npcSites() {
    if (npcSiteCache) return npcSiteCache;
    const list = [];
    const push = (id, asset, x, y, angle, faction) => {
      if (NPC_ASSETS.has(asset)) list.push({ id, asset, x, y, angle: angle || 0, faction });
    };
    for (const item of props) push(item.id, item.asset, item.x, item.y, item.angle);
    for (const layout of outerData().layouts) {
      for (const member of layout.members || []) push(member.id, member.asset, member.x, member.y, member.angle, member.faction);
    }
    npcSiteCache = list;
    return list;
  }
  function restoreNpcs() {
    npcState.clear();
    npcCoverLinks.clear();
    npcCoverVersion = -1;
    defeatedNpcs = new Set(state.defeatedNpcs);
    for (const [body, original] of coreNpcBodies) Object.assign(body, original);
    for (const site of npcSites()) restoreNpc(site);
    dynamicKey='';
  }
  function restoreNpc(site) {
      const profile = NPC_PROFILE[site.asset];
      if (!profile) return;
      npcState.set(site.id, {
        id: site.id, asset: site.asset, profile, faction:site.faction,
        homeX: site.x, homeY: site.y, homeAngle: site.angle || 0,
        x: site.x, y: site.y, angle: site.angle || 0,
        targetX: site.x, targetY: site.y, hasTarget: false,
        // 用 id 做种子错开初始等待，避免同一帧所有 NPC 一起起步。
        wait: .4 + ((site.x * 7 + site.y * 13) % 20) / 10, moving: false,
      });
      const npc = npcState.get(site.id);
      if (neutralRole(npc) === 'civilian' && Object.hasOwn(state.infectedCivilians, site.id)) {
        applyInfection(npc, state.infectedCivilians[site.id]);
      }
      if (isNpcDefeated(site.id)) Object.assign(npc, { dead: true, hp: 0, reaction: 'down' });
  }
  // 外围 NPC 的碰撞盒由 3D 层按区块生成后整体替换，核心区 NPC 的碰撞盒写死在 covers 里。
  // 这里缓存「id → 碰撞盒」的引用，每帧只改它们的 x / y，碰撞就跟着人走；区块重建后重新链接。
  let npcCoverLinks = new Map();
  let worldCoversVersion = 0;
  let npcCoverVersion = -1;
  function mountWildNpc(site) {
    const profile=NPC_PROFILE[site.asset]; if(!profile||npcState.has(site.id)||isNpcDefeated(site.id))return false;
    npcState.set(site.id,{id:site.id,asset:site.asset,profile,ambientRole:site.role,faction:site.faction,
      dead:false,homeX:site.x,homeY:site.y,homeAngle:0,x:site.x,y:site.y,angle:0,hasTarget:false,wait:.5,moving:false});
    npcCoverVersion=-1;
    return true;
  }
  function unmountWildNpc(id) {
    if(npcState.get(id)?.ambientRole){npcState.delete(id);npcCoverVersion=-1}
  }
  function linkNpcCovers() {
    const previous = npcCoverLinks;
    npcCoverLinks = new Map();
    for (const cover of [...covers, ...worldCovers]) {
      const id = cover.npc || cover.stream;
      if (!id || !npcState.has(id)) continue;
      if (!npcCoverLinks.has(id)) npcCoverLinks.set(id, []);
      npcCoverLinks.get(id).push(cover);
    }
    for (const id of previous.keys()) {
      if (npcCoverLinks.has(id)) continue;
      const npc = npcState.get(id);
      if (npc && !npc.dead) Object.assign(npc, {
        moving: false, hasTarget: false, focusId: null, attackWindup: 0,
        reaction: null, attackerId: null, alarmed: 0, displayGear: null,
      });
    }
    npcCoverVersion = worldCoversVersion;
    for (const [id, links] of npcCoverLinks) {
      const npc = npcState.get(id);
      for (const cover of links) {
        cover.x = npc.x;
        cover.y = npc.y;
        if (npc.converted) syncConvertedCover(cover, npc);
        if (npc.dead) cover.hp = 0;
      }
    }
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
      const limit=NPC_BODY_RADIUS+(cover.footprint?Math.hypot(cover.footprint.w,cover.footprint.h)*.5:cover.r);
      if (Math.abs(cover.x - x) > limit || Math.abs(cover.y - y) > limit) continue;
      if (BC.overlaps(body, BC.shape(cover))) return true;
    }
    return false;
  }
  // An infected only acquires living people. If they are at the controls, their
  // current vehicle is its target; parked shells are never scanned as candidates.
  const neutralRole=n=>n.faction==='ally'?'military-ally':n.faction==='enemy'?'military-enemy':
    n.asset==='expedition-infected'?'infected':n.ambientRole==='patrol'?'patrol':n.ambientRole==='scavenger'?'scavenger':
    n.asset==='expedition-npc-clerk'?'shopkeeper':n.asset==='expedition-npc-patrol'?'police':'civilian';
  function npcRule(n,R) {
    const role=neutralRole(n);
    return n.neutralProfile?.role===role?n.neutralProfile:
      (n.neutralProfile=R.profile(worldSeed>>>0,{id:n.id,role,canDefend:role==='military-ally'||role==='military-enemy'?true:undefined}));
  }
  function syncConvertedCover(cover, npc) {
    cover.footprint = INFECTED_FOOTPRINT;
    cover.r = Math.max(INFECTED_FOOTPRINT.w, INFECTED_FOOTPRINT.h) / 2;
    cover.x = npc.x;
    cover.y = npc.y;
    cover.angle = npc.angle;
    cover.hp = npc.dead ? 0 : 999;
  }
  function applyInfection(npc, location) {
    const { x, y, angle } = location;
    Object.assign(npc, {
      asset: INFECTED_ASSET, profile: NPC_PROFILE[INFECTED_ASSET], converted: true,
      x, y, angle, homeX: x, homeY: y, homeAngle: angle,
      hp: 65, dead: false, moving: false, hasTarget: false, wait: .4,
      neutralProfile: null, attackerId: null, focusId: null, reaction: null,
      threat: null, attackWindup: 0, attackWait: 0, neutralCooldown: 0,
      displayGear: null, alarmed: 0, impact: 0,
    });
    for (const cover of npcCoverLinks.get(npc.id) || []) syncConvertedCover(cover, npc);
  }
  function activeEncounter(npc, player) {
    return !!player && player.hp > 0 && npcCoverLinks.has(npc.id) &&
      Math.hypot(player.x - npc.x, player.y - npc.y) <= NPC_ACTIVATION_RADIUS;
  }
  function hurtEncounterNpc(n, amount, sourceId, infecting = false) {
    if(!n||n.dead||!Number.isFinite(amount)||amount<=0)return false;
    if (infecting && neutralRole(n) === 'civilian') {
      const source = npcState.get(sourceId), player = runtime?.player;
      if (!source || source.dead || neutralRole(source) !== 'infected' ||
          !activeEncounter(source, player) || !activeEncounter(n, player) ||
          Math.hypot(source.x - n.x, source.y - n.y) > INFECTED_CONTACT ||
          !runtime.encounterVisible?.(source, n) || Object.hasOwn(state.infectedCivilians, n.id)) return false;
      const infection = { seed: worldSeed, sourceId, x: n.x, y: n.y, angle: n.angle };
      const next = { ...state, infectedCivilians: { ...state.infectedCivilians, [n.id]: infection } };
      if (!save(next)) { message(lastSaveError); return false; }
      state = next;
      applyInfection(n, infection);
      return true;
    }
    const hp = Math.max(0, (n.hp ?? (neutralRole(n) === 'police' ? 90 : 65)) - amount);
    if (hp === 0) {
      // 先提交差量，再撤下实体。写入失败时保留原角色及碰撞。
      const next = { ...state, defeatedNpcs: [...state.defeatedNpcs, n.id] };
      if (!save(next)) { message(lastSaveError); return false; }
      state = next;
      defeatedNpcs.add(n.id);
    }
    n.hp = hp;
    n.alarmed=8;n.attackerId=sourceId;n.hasTarget=false;n.wait=0;n.impact=.24;
    if(n.hp===0){
      n.dead=true;n.moving=false;n.reaction='down';n.attackWindup=0;
      n.focusId=null;n.displayGear=null;
      for(const cover of npcCoverLinks.get(n.id)||[]) cover.hp=0;
    }
    return true;
  }
  function noticeCivilianHit(cover,amount) {
    const n=npcState.get(cover?.npc||cover?.stream);
    if (!n || !npcCoverLinks.get(n.id)?.includes(cover)) return false;
    return hurtEncounterNpc(n,amount,'current-player');
  }
  function encounterNeighbors() {
    const bins=new Map(), key=(x,y)=>x+':'+y, size=150;
    for (const id of npcCoverLinks.keys()) {
      const n = npcState.get(id);
      if (!n || n.dead) continue;
      const k=key(Math.floor(n.x/size),Math.floor(n.y/size));
      if(!bins.has(k))bins.set(k,[]);
      bins.get(k).push(n);
    }
    return n=>{
      const x=Math.floor(n.x/size),y=Math.floor(n.y/size),list=[];
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)
        for(const t of bins.get(key(x+dx,y+dy))||[]) if(t!==n&&!t.dead)list.push(t);
      return list;
    };
  }
  function stepNeutral(n,dt,player,solid,status,neighbors){
    const R=global.ExpeditionNeutralNpc;
    if(!R||!npcCoverLinks.has(n.id))return false;
    const prev=n.reaction,profile=npcRule(n,R),playerAlive=player&&player.hp>0;
    n.alarmed=Math.max(0,(n.alarmed||0)-dt);
    n.impact=Math.max(0,(n.impact||0)-dt);
    n.neutralCooldown=Math.max(0,(n.neutralCooldown||0)-dt);
    const sight=(a,b)=>runtime.encounterVisible?.(a,b)??false;
    const encounters=[];
    for(const t of neighbors(n)){
      const gap=Math.hypot(t.x-n.x,t.y-n.y),tp=npcRule(t,R);
      const retaliation=n.alarmed>0&&n.attackerId===t.id;
      if(gap>138||R.encounter(profile,tp,retaliation)==='ignore')continue;
      if(((profile.role==='infected'&&tp.role==='civilian')||(tp.role==='infected'&&profile.role==='civilian'))&&
        (!activeEncounter(n,player)||!activeEncounter(t,player)))continue;
      encounters.push({profile:tp,distance:gap,retaliation,visible:sight(n,t)});
    }
    const pick=R.pickEncounter(profile,encounters);
    let target=pick?npcState.get(pick.id):null, decision;
    if(target){
      decision={action:pick.action,targetId:target.id,gear:profile.gear};
    }else{
      if(profile.role==='infected'){n.focusId=null;n.reaction=null;n.attackWindup=0;return false;}
      const near=playerAlive&&Math.hypot(player.x-n.x,player.y-n.y)<130&&sight(n,player);
      decision=R.decide(profile,{playerOnFoot:playerAlive&&!player.inVehicle,playerNearby:near,
        playerWeaponStatus:status,playerId:'current-player',
        protectedSite:!!global.ExpeditionWorld?.regionAtPoint?.(n.x,n.y,worldSeed),
        threat:n.alarmed>0&&n.attackerId==='current-player'&&playerAlive?
          {id:'current-player',nearby:near,imminent:true}:undefined});
      if(decision.targetId==='current-player')target=player;
    }
    if(n.focusId!==decision.targetId){n.attackWindup=0;n.focusId=decision.targetId;}
    n.reaction=decision.action;n.displayGear=decision.gear;
    if(!target){
      if(prev&&prev!=='idle'){n.hasTarget=false;n.wait=.35}
      return false;
    }
    n.wait=0;n.hasTarget=false;
    const fleeing=decision.action==='flee';
    const isDefense=decision.action==='defend'||decision.action==='engage';
    const gear=decision.gear||(profile.role==='infected'?'infected':'unarmed');
    const infecting=gear==='infected'&&target!==player&&neutralRole(target)==='civilian';
    const contact=infecting?(n.attackWindup>0?INFECTED_CONTACT:21)
      :gear==='axe'||gear==='infected'||gear==='unarmed'?32:78;
    const moveSpeed=infecting?54:n.profile.speed*(fleeing?2.1:1.55);
    const dx=target.x-n.x,dy=target.y-n.y,gap=Math.hypot(dx,dy);
    if(isDefense&&gap<contact){
      n.angle=Math.atan2(dy,dx);n.moving=false;
      if(n.neutralCooldown<=0){
        if(n.attackWindup>0){
          n.attackWindup-=dt;
          if(n.attackWindup<=0&&sight(n,target)){
            const amount=gear==='axe'?11:gear==='infected'?8:gear==='bow'?7:gear==='pistol'?8:5;
            const landed=target===player?runtime.neutralHit?.(n,gear):hurtEncounterNpc(target,amount,n.id,infecting);
            if(landed){runtime.encounterImpact?.(n,target);n.neutralCooldown=1.55;}
          }
        }else n.attackWindup=infecting?.22:.35;
      }
      return true;
    }
    n.attackWindup=0;
    if(gap<1||!(fleeing||isDefense))return true;
    for(const angle of [0,.65,-.65,1.15,-1.15]){
      const bearing=Math.atan2(dy,dx)+(fleeing?Math.PI:0)+angle;
      const x=n.x+Math.cos(bearing)*moveSpeed*dt,y=n.y+Math.sin(bearing)*moveSpeed*dt;
      if(npcBlocked(n,x,y,solid,player))continue;
      n.x=x;n.y=y;n.angle=bearing;n.moving=true;return true;
    }
    n.moving=false;return true;
  }
  function stepInfected(npc, dt, player, solid) {
    const previous = npc.threat;
    npc.threat = null;
    if (!player || player.hp <= 0 || !npcCoverLinks.has(npc.id)) return false;
    npc.attackWait = Math.max(0, (npc.attackWait || 0) - dt);
    const target = runtime?.infectedTarget?.() || null;
    if (!target || !runtime.infectedContact?.(npc, target)) {
      if (previous) { npc.hasTarget = false; npc.wait = .25; }
      return false;
    }
    const dx = target.x - npc.x, dy = target.y - npc.y;
    const gap = Math.hypot(dx, dy);
    if (gap > 180 + target.radius || Math.hypot(npc.x - npc.homeX, npc.y - npc.homeY) > 300) {
      if (previous) { npc.hasTarget = false; npc.wait = .25; }
      return false;
    }
    npc.threat = target.vehicle ? 'occupied-vehicle' : 'on-foot';
    npc.hasTarget = false; npc.angle = Math.atan2(dy, dx);
    if (gap <= 23 + target.radius) {
      npc.moving = false;
      if (npc.attackWait <= 0 && runtime.infectedAttack?.(npc, target)) npc.attackWait = 1.1;
      return true;
    }
    const ratio = Math.min(1, 54 * dt / (gap || 1));
    const nx = npc.x + dx * ratio, ny = npc.y + dy * ratio;
    const move = (x, y) => !npcBlocked(npc, x, y, solid, null);
    if (move(nx, ny)) { npc.x = nx; npc.y = ny; npc.moving = true; }
    else if (move(nx, npc.y)) { npc.x = nx; npc.moving = true; }
    else if (move(npc.x, ny)) { npc.y = ny; npc.moving = true; }
    else npc.moving = false;
    return true;
  }
  function stepNpcs(dt) {
    if (!state || !(dt > 0)) return;
    if (!npcState.size) restoreNpcs();
    if (!npcState.size) return;
    if (npcCoverVersion !== worldCoversVersion) linkNpcCovers();
    const solid = [...covers, ...homeBodies, ...worldCovers];
    const player = runtime?.player || null;
    const weaponStatus=global.ExpeditionNeutralNpc?.weaponStatus(player,global.ExpeditionEquipment?.entries);
    const neighbors=encounterNeighbors();
    for (const id of npcCoverLinks.keys()) {
      const npc = npcState.get(id);
      if (!npc || npc.dead) continue;
      if (npc.asset === 'expedition-infected' ? (stepNeutral(npc,dt,player,solid,weaponStatus,neighbors)||stepInfected(npc,dt,player,solid)) : stepNeutral(npc,dt,player,solid,weaponStatus,neighbors)) {
        for(const cover of npcCoverLinks.get(npc.id) || []) { cover.x=npc.x; cover.y=npc.y; if(npc.converted)cover.angle=npc.angle; }
        continue;
      }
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
      if (links) for (const cover of links) { cover.x = npc.x; cover.y = npc.y; if(npc.converted)cover.angle=npc.angle; }
    }
  }
  function npcAt(id) { return npcState.get(id) || null; }

  function begin(options = {}) {
    trailShelterAvailable = options.trailShelterAvailable === true;
    greenhouseAvailable = options.greenhouseAvailable === true;
    orchardYardAvailable = options.orchardYardAvailable || {};
    state = load();
    if(global.ExpeditionRoster)state.character=global.ExpeditionRoster.current.id;
    persistDisabled = false;
    selectWorld(state.seed);
    worldCovers = [];
    syncHome();
    worldCoversVersion++;
    restoreNpcs();
    phase = carriedCount() > 0 ? 'outbound' : (bankedAll(stageSites()) ? 'deposited' : 'outbound');
    exposureMs = 0;
    lastUpdateAt = null;
    lastPersistAt = 0;
    lastPersistPos = null;
    evacuationRetryAt = 0;
    lastAction = { name: '', at: 0 };
    message = options.message || (() => {});
    runtime = {
      player: options.player,
      vehicles: options.vehicles || (()=>[]),
      openBunker: options.openBunker, openHome: options.openHome, canBuild: options.canBuild,
      setCovers: options.setCovers,
      setPickups: options.setPickups,
      refresh: options.refresh,
      onFelled: options.onFelled,
      neutralHit: options.neutralHit,
      encounterVisible: options.encounterVisible,
      encounterImpact: options.encounterImpact,
      infectedTarget: options.infectedTarget,
      infectedContact: options.infectedContact,
      infectedAttack: options.infectedAttack,
    };
    if(options.player?.ammo && global.ExpeditionEquipment) global.ExpeditionEquipment.initial(options.player,state.equipment);
    // v2 冷启动：恢复上次退出位置；只有位置存在且有限时才覆盖基地出生点。
    if (options.player && state.position) {
      options.player.x = state.position.x;
      options.player.y = state.position.y;
      // 旧门外侧现在是柱脚。只修正实际相交的落点，保持存档与其余坐标不变。
      const bc = global.BattleCollision;
      if (bc && gatePosts.some(post => bc.clearance(options.player, bc.shape(post)) < (options.player.r || 0))) {
        options.player.y = base.y;
      }
      if (Number.isFinite(state.position.angle)) options.player.angle = state.position.angle;
    }
    // Old save positions remain unchanged unless a new settlement building occupies the exact point.
    if(state.position&&options.player)protectDynamicResume(options.player);
    // Publish the restored NPC's collider before the first movement/render frame.
    linkNpcCovers();
    if (state.position && options.player) {
      home?.restore(options.player, coversNow(), runtime.vehicles());
      state.position = {...state.position,x:options.player.x,y:options.player.y};
    }
    runtime.setCovers(coversNow());
    runtime.setPickups(activePickups());
    return state;
  }

  function objectiveCore() {
    const objectives = stageSites();
    const done = bankedAll(objectives);
    const dismantled = (state.dismantled || []).length;
    const status = `背包 ${carriedCount()} 件 · 已入库 ${state.stored} 件` + (dismantled ? ` · 已拆解 ${dismantled} 件` : '');
    if (done && state.trip === 0) {
      return { title: '首趟完成 · 在基地按 F 开始第二趟', target: depot, status: `废料 ${state.scrap} · 可在工作台制作修理包` };
    }
    if (done) return { title: '自由远征首轮完成 · 可继续探索或返回菜单', target: depot, status };
    if (carriedCount() > 0) return { title: '把物资带回基地入库', target: depot, status };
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
  function homeReport() {
    return home.report(state,supplySites,eastSites,outerData());
  }
  function canManage(p=runtime?.player) {
    if (!home || !state || !p || p.dead || p.hp<=0 || p.inVehicle || !inBase(p)) return false;
    const b=home.board, bc=global.BattleCollision;
    return p.y>b.y && near(p,b,145) && !serviceWalls.some(c=>bc.segmentContact(p,{x:b.x,y:b.y+b.h/2},bc.shape(c))<=1);
  }
  function household(action,id){
    if(!canManage()||!global.ExpeditionBunker?.atQuarters())return '请先进入起居舱。';
    const life=global.ExpeditionLife.change(state,action,id);
    if(!life)return '床位不足或申请已变更。';
    life.revision=state.life.revision+1;
    const next={...state,life};
    if(!save(next,{lifeRevision:state.life.revision}))return lastSaveError||'保存失败，未变更日程。';
    state=next;
    return '';
  }
  function manage(action, value) {
    if (!canManage()) return '请步行到地堡升降井旁。';
    const report=homeReport();
    const next={...state};
    if (action==='build') {
      if (!report.ready || value!==report.level+1) return '请先完成本级建设条件。';
      if (runtime.canBuild && !runtime.canBuild(value)) return '建筑资源未完整加载，请恢复资源后重试。';
      const hit=home.obstruction(value,[runtime.player,...runtime.vehicles(),...npcState.values()]);
      if (hit) return hit.name+'施工区被占用，请先腾空 ('+hit.x+', '+hit.y+')。';
      next.baseLevel=value;
    } else if (action==='craft') {
      if (report.level<3 || !(global.ExpeditionBunker?.active() ? global.ExpeditionBunker.atWorkshop() : canReachStation(runtime.player,workbench,70))) return '请到地下工坊或地面工作台前制作。';
      if (!Number.isSafeInteger(value) || value<1 || value>Math.floor(state.scrap/2)) return '数量无效或废料不足。';
      next.scrap-=value*2;
      next.repairKits+=value;
    } else if (action==='track') {
      if (value!==null && !report.known.some(s=>s.id===value && s.status==='待回收' && (!s.region || report.level===4))) return '该地点暂不可追踪。';
      next.trackedSite=value;
    } else return '未知操作。';
    if (!save(next)) return lastSaveError;
    state=next;
    if (action==='build') {
      syncHome();
      runtime.setCovers(coversNow());
    }
    return '';
  }
  function objective() {
    const result = objectiveCore();
    if (state.trackedSite && !carriedCount()) {
      const dynamicTarget=dynamicSite(state.trackedSite||"");
      const target=[...stageSites(), ...outerData().sites,...(dynamicTarget?[dynamicTarget]:[])].find(s=>s.id===state.trackedSite && waiting(s));
      if (target && (!target.region || state.baseLevel===4 && (state.visitedRegions.includes(target.region)||state.settlementsVisited.includes(target.region))
          && state.explored.includes(Math.floor(target.x/200)+','+Math.floor(target.y/200)))) {
        result.title='追踪 · '+target.name;
        result.target=target;
      }
    }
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
    if (carriedCount() <= 0) { message('背包里没有可入库的物资'); return false; }
    const amount = carriedCount();
    const next = settleTrip({ ...state, inventory: [], picked: [...state.picked, ...state.inventory],
      stored: state.stored + amount, scrap: state.scrap + amount,
      coins: state.coins + amount * 4, lastDeposit: { trip: state.trip, amount, at: Date.now() } });
    if (!save(next)) { message(lastSaveError + ' · 入库未保存'); return false; }
    state = next;
    phase = bankedAll(stageSites()) ? 'deposited' : 'outbound';
    runtime.refresh();
    message(`已入库 ${amount} 件 · 库存 ${state.stored} · 废料 +${amount} · 货币 +${amount * 4}`);
    return true;
  }

  function pickUp(site) {
    if (state.picked.includes(site.id) || state.inventory.includes(site.id)) return false;
    state.inventory = [...state.inventory, site.id];
    if (state.trackedSite===site.id) state.trackedSite=null;
    runtime.setPickups(activePickups());
    message(`拾取 ${site.name} · 背包 ${carriedCount()} 件`);
    return true;
  }

  function failExpedition(player, reason = '警戒区暴露') {
    // 失败只掉一件当趟未入库物资，遗落物仍可下一次拾回。
    const lostId = state.inventory.at(-1) || null;
    const remainingIds = state.inventory.filter(id => id !== lostId);
    // 物资、失败记录和复出点一次提交，读档不能再回到出事地点。
    const position = { x: base.x, y: base.y, angle: player.angle || 0 };
    const next = { ...state, position, inventory: remainingIds, failedTrips: (state.failedTrips || 0) + 1,
      lastFailure: { trip: state.trip, reason, lostId, at: Date.now() } };
    if (!save(next, { position })) { message(lastSaveError + ' · 撤离未结算'); return false; }
    state = next;
    exposureMs = 0;
    evacuationRetryAt = 0;
    player.x = base.x;
    player.y = base.y;
    runtime.setPickups(activePickups());
    runtime.refresh();
    const name = ([...stageSites(), ...outerData().sites].find(site => site.id === lostId)||dynamicSite(lostId||''))?.name;
    message(`已紧急撤回基地 · ${name ? '遗落 ' + name + '，可返回拾回' : '未损失物资'} · 仓库与设施保留`);
    return true;
  }

  function settleDefeat() {
    const player = runtime?.player;
    if (!player || !(player.hp <= 0)) return false;
    // 结算页、重试和关闭页面可能先后到达，只有成功落盘才锁定本次结算。
    if (!runtime.defeatSettled) runtime.defeatSettled = failExpedition(player, '远征遇险');
    return runtime.defeatSettled;
  }

  function persistProgress(player) {
    if (!state || !player) return;
    const now = performance.now();
    const position = { x: Number(player.x.toFixed(2)), y: Number(player.y.toFixed(2)), angle: Number((player.angle || 0).toFixed(4)) };
    if (now - lastPersistAt < 1200 && lastPersistPos &&
      Math.hypot(position.x - lastPersistPos.x, position.y - lastPersistPos.y) < 64) return;
    if (!save(state, { position, phase })) return;
    lastPersistAt = now;
    lastPersistPos = position;
  }

  function update(player) {
    if (!state || !player) return;
    const now = performance.now();
    const delta = lastUpdateAt === null ? 0 : Math.max(0, Math.min(100, now - lastUpdateAt));
    lastUpdateAt = now;
    if(state.life&&player.hp>0&&!global.document?.hidden)state.life.minute+=delta/1000;
    if(refreshDynamic(player))runtime?.setPickups(activePickups());
    stepNpcs(delta / 1000);
    if (player.hp <= 0) return;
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
      if (!waiting(site) || Math.hypot(player.x - site.x, player.y - site.y) > (global.ExpeditionRoster?.current.reach ?? 34)) continue;
      if (inRiver(player.x, player.y)) continue;
      pickUp(site);
    }
    // 外围物资任何时候都可拾取；外圈河面不参与碰撞，所以不需要绕河判定。
    for (const site of [...outerData().sites,...dynamicLoot]) {
      if (!waiting(site) || Math.hypot(player.x - site.x, player.y - site.y) > (global.ExpeditionRoster?.current.reach ?? 34)) continue;
      pickUp(site);
    }
    // 到访记录：地区按八类计，地貌只计外围六类。
    const where = whereAt(player);
    if (where) {
      lastWhere = where;
      if(where.region){const visited=dynamicId(where.region)?state.settlementsVisited:state.visitedRegions;
        if(!visited.includes(where.region))visited.push(where.region);
      }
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
      action: () => (carriedCount() > 0 ? 'dismantle' : null),
      text: () => (carriedCount() > 0 ? `工厂拆解台 · 拆解 1 件物资 → 废料 +1（背包 ${carriedCount()}）` : '工厂拆解台 · 背包为空'),
    },
    'military-soviet': { action: () => null, text: () => '苏军军事基地 · 警戒营区' },
    military: { action: () => null, text: () => '军事基地 · 值守亭：沿主路可到跑道、机库及北侧雷达区，物资箱在营区和后勤区' },
    wasteland: { action: () => null, text: () => '荒野补给棚 · 可在这里歇脚，碎石场还有物资' },
    infected: { action: () => null, text: () => '感染区 · 危险标识：拿上物资尽快撤离' },
  };
  const near = (player, point, range = 70) => Math.hypot(player.x - point.x, player.y - point.y) <= range;
  // 基地是一个有工作台、拆解台和回收终端的区域，不是单点；冷启动停在基地设施旁
  // 也应能直接开始下一趟，不必再走回出生点。
  const inBase = player => !!player && player.x >= 220 && player.x <= 560 && player.y >= 650 && player.y <= 900;

  const gatePosts = covers.filter(c => c.gatePost);
  const workbench = props.find(item => item.id === 'workbench');
  const kiosk = props.find(item => item.id === 'depot-kiosk');
  // 操作面朝向院内。视线只检查附近固定实体，巡逻员经过不应切断交互。
  const serviceWalls = covers.filter(c => !c.npc && !c.tree && inBase(c));
  function canReachStation(player, point, range, fromSouth = false) {
    if (!near(player, point, range)) return false;
    if (fromSouth ? player.y < kiosk.y : player.y > point.y) return false;
    const bc = global.BattleCollision;
    if (!bc) return true;
    for (const wall of serviceWalls) {
      const box = bc.shape(wall);
      if (bc.clearance(player, box) <= 0) return false;
      if (wall.x === point.x && wall.y === point.y) continue;
      if (bc.segmentContact(player, point, box) <= 1) return false;
    }
    return true;
  }

  function promptFor(player) {
    if (!state || !player) return null;
    if (canManage(player) && near(player,home.board,51))
      return {key:'F',text:'乘升降机进入地堡 B1',action:'bunker'};
    if (canReachStation(player, depot, 70, true)) {
      if (carriedCount() > 0) return { key: 'F', text: `入库 ${carriedCount()} 件物资`, action: 'deposit' };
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
    if (canReachStation(player, workbench, 70)) {
      return { key: 'F', text: state.scrap >= 2 ? `工作台 · 用 2 废料制作修理包（废料 ${state.scrap}）` : `工作台 · 废料不足（${state.scrap}/2）`, action: state.scrap >= 2 ? 'craft' : null };
    }
    if (canReachStation(player, dismantleBench, 66)) {
      return { key: 'F', text: carriedCount() > 0 ? `拆解台 · 拆解 1 件物资 → 废料 +1（背包 ${carriedCount()}）` : '拆解台 · 背包为空', action: carriedCount() > 0 ? 'dismantle' : null };
    }
    if (near(player, { x: 1290, y: 730 }, 96)) {
      const item = SHOP[0];
      return { key: 'F', text: `摊亭 · 购买${item.name} ${item.price} 货币（余额 ${state.coins}）`, action: 'buy' };
    }
    if (near(player, { x: 1960, y: 760 }, 80) && !state.bridgeRepaired) {
      return { key: 'F', text: state.repairKits > 0 ? `修桥 · 消耗 1 个修理包（${state.repairKits}）` : '栈桥缺板 · 需要修理包（可在工作台制作或摊亭购买）', action: state.repairKits > 0 ? 'repair' : null };
    }
    // 外围六类地区的交互站：城市可购买、工厂可拆解，其余为地区提示。
    for(const site of nearSettlements){
      if(site.variant!=='ordinary'||!site.services?.length||player.inVehicle)continue;
      for(const station of site.services){
        if(!near(player,station,station.service==='observe'?12:32))continue;
        const bc=global.BattleCollision;
        if(bc&&worldCovers.some(body=>body.hp>0&&Number.isFinite(bc.segmentContact(player,station,bc.shape(body),4))))continue;
        if(station.service==='buy')return {key:'F',text:site.name+' · 购买'+SHOP[0].name+' '+SHOP[0].price+' 货币（余额 '+state.coins+'）',action:'buy',station:station.id};
        if(station.service==='dismantle')return {key:'F',text:site.name+' · '+(carriedCount()>0?'拆解一件物资':'背包为空'),action:carriedCount()>0?'dismantle':null,station:station.id};
        if(station.service==='observe'||station.service==='survey')return {key:'F',text:site.name+' · '+(state.observations.includes(station.id)?'已记录':'记录观测结果'),action:'observe-site',station:station.id,region:site.id};
      }
    }
    for (const station of outerData().stations) {
      if (!near(player, station, 78)) continue;
      const rule = OUTER_STATION_RULES[station.region];
      if (!rule) continue;
      return { key: 'F', text: rule.text(), action: rule.action(), station: station.id };
    }
    // An outlying counter is available only with its model and verified live approach.
    if (!player.inVehicle && global.BattleCollision) {
      const collision = global.BattleCollision;
      for (const body of worldCovers) {
        const spot = body.villageService;
        if (!spot || body.hp<=0 || !near(player, spot, 24)) continue;
        if (worldCovers.some(c => c.hp>0 && Number.isFinite(
          collision.segmentContact(player, spot, collision.shape(c), player.r || 14)))) continue;
        const item=SHOP[0];
        return { key:'F', text:'草甸集市 · 购买'+item.name+' '+item.price+' 货币（余额 '+state.coins+'）', action:'buy', station:spot.id };
      }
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
    // 砍伐由动作时钟负责去重；其他互动仍保留 400 ms 防止重复结算。
    if (prompt.action === 'chop') return chop(player, prompt.tree);
    const now = performance.now();
    // 入库后提示立刻切到第二趟，同一终端的双击仍算一次操作。
    const doubleDeposit = lastAction.name === 'deposit' && prompt.action === 'next-trip';
    if ((lastAction.name === prompt.action || doubleDeposit) && now - lastAction.at < 400) return false;
    lastAction = { name: prompt.action, at: now };
    if (prompt.action === 'bunker') return runtime.openBunker?.() ?? false;
    if (prompt.action === 'home') return runtime.openHome?.() ?? false;
    if (prompt.action === 'deposit') return deposit();
    if (prompt.action === 'next-trip') return nextTrip(player);
    if (prompt.action === 'dismantle') {
      if (carriedCount() <= 0) { message('背包里没有可拆解的物资'); return false; }
      const id = state.inventory.at(-1);
      const remainingIds = state.inventory.filter(carriedId => carriedId !== id);
      const next = settleTrip({ ...state, inventory: remainingIds, scrap: state.scrap + 1, dismantled: [...(state.dismantled || []), id] });
      if (!save(next)) { message(lastSaveError); return false; }
      state = next;
      phase = bankedAll(stageSites()) ? 'deposited' : 'outbound';
      runtime.setPickups(activePickups());
      runtime.refresh();
      message(`已拆解 1 件物资 · 废料 ${state.scrap} · 背包 ${carriedCount()}`);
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
    if(prompt.action==='observe-site'){
      const site=global.ExpeditionWorld?.settlementById(worldSeed,prompt.region);
      if(!site||state.observations.includes(prompt.station)){message('这一处已记录');return false;}
      const next={...state,observations:[...state.observations,prompt.station]};
      if(!save(next)){message(lastSaveError);return false;}
      state=next;
      message(site.name+(site.kind==='wetland'?' · 水岸、水塘位置已记录':' · 已记录地貌与已探查路线'));
      runtime.refresh();return true;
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
    if (carriedCount() > 0) { message('请先把背包物资入库'); return false; }
    if (state.trip >= 1) { message(bankedAll(eastSites) ? '两趟均已完成，可自由探索' : '继续本趟东岸探索'); return false; }
    if (!bankedAll(supplySites)) { message('请先收齐并入库首趟三处物资'); return false; }
    if (player && !inBase(player)) { message('请先回到基地再开始第二趟'); return false; }
    const position = { x: base.x, y: base.y, angle: player?.angle || 0 };
    const next = { ...state, position, trip: 1, completedTrips: Math.max(state.completedTrips || 0, 1) };
    if (!save(next, { position })) { message(lastSaveError); return false; }
    state = next;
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
      ...state, atBoard:canManage(), inventory: [...state.inventory], carried: carriedCount(), phase,
      bridgeModel: state.bridgeRepaired ? 'expedition-bridge-intact' : 'expedition-bridge-gap',
      lastSaveError, where: lastWhere, outer: outerSummary(),
    };
  }

  // 出战准备（简报）页专用：只读地按存档推演一遍开局状态。
  // 不写盘、不改运行态：临时借用运行态变量算完目标、定位与待拾取清单后立刻还原，
  // begin() 仍会自己 load()，因此简报页看到的内容与真正开局的判定完全一致。
  function prepareRoads() {
    const seed=briefing().state.seed;
    return global.ExpeditionWorld?.prepareRoadConnections?.(seed)||Promise.resolve(false);
  }
  function briefing() {
    const saved = load();
    const previousSeed = worldSeed;
    const pos = saved.position && Number.isFinite(saved.position.x) && Number.isFinite(saved.position.y)
      ? { x: saved.position.x, y: saved.position.y, angle: Number.isFinite(saved.position.angle) ? saved.position.angle : 0 }
      : null;
    let archived = false;
    try { archived = !!localStorage.getItem(SAVE_KEY) || !!localStorage.getItem(BACKUP_KEY) || (!isolatedSlot && !!localStorage.getItem(SAVE_KEY_V1)); } catch { /* ignore */ }
    const keep = { state, phase, lastWhere, runtime };
    const noop = () => {};
    try {
      selectWorld(saved.seed);
      state = saved;
      phase = carriedCount() > 0 ? 'outbound' : (bankedAll(stageSites()) ? 'deposited' : 'outbound');
      // 目标文案里的「是否已在东岸」按存档落点判断：简报页要显示玩家上次停在哪里。
      runtime = pos ? { player: pos, setCovers: noop, setPickups: noop, refresh: noop, onFelled: noop } : null;
      lastWhere = pos ? whereAt(pos) : null;
      const data = outerData();
      if(global.document)global.ExpeditionWorld?.prepareRoadConnections?.(saved.seed)
        ?.catch(error=>global.console?.warn?.('远征路网预热失败，出战时会重试',error));
      return {
        state: saved, carried: carriedCount(), phase, position: pos, where: lastWhere,
        objective: objective(), outer: outerSummary(),
        bridgeModel: saved.bridgeRepaired ? 'expedition-bridge-intact' : 'expedition-bridge-gap',
        lastSaveError, archived,
        stage: stageSites().map(site => ({ id: site.id, name: site.name, x: site.x, y: site.y, waiting: waiting(site) })),
        pickups: activePickups().map(p => ({ id: p.id, x: p.x, y: p.y, name: p.site.name })),
        stations: allOuterData().stations, regions: allOuterData().layouts,
      };
    } finally {
      selectWorld(previousSeed);
      state = keep.state; phase = keep.phase; lastWhere = keep.lastWhere; runtime = keep.runtime;
    }
  }

  // 只读验收探针：仅读取当前状态，不修改任何玩法数据。
  function probe() {
    if (!state) return null;
    return {
      trip: state.trip,
      carried: carriedCount(),
      stored: state.stored,
      scrap: state.scrap,
      coins: state.coins,
      repairKits: state.repairKits,
      bridgeRepaired: state.bridgeRepaired,
      picked: [...state.picked, ...state.inventory],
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

  // 预览、简报与开局必须先选择同一份存档的世界。
  selectWorld(load().seed);
  global.ExpeditionMode = Object.freeze({
    layout: Object.freeze({
      level, entry: base, checkpoint: village, exit: depot, compound: landing, rally: farBank,
      trainingRange: null, southYard: farBank, eastDepot: depot,
      road, flank, bypass: detour, trenches: [], trainingVehicles: [],
      props, bridge: BRIDGE, river: RIVER,
      get vehicles() { return vehicleSites(); },
      get seed() { return worldSeed; }, streaming: true,
      landmarks: [base, village, landing, farBank, depot],
      navigation: { entry: base, approach: village, objective: landing, exit: depot, landmarks: [base, village, landing, depot], route: road },
      isAirborne: () => false,
    }),
    homeReport, manage, household, canManage, begin, update, interact, promptFor, deposit, nextTrip, settleDefeat, snapshot, briefing, prepareRoads, objective, probe,
    where: whereAt, outer: allOuterData, outerSummary,
    covers: coversNow, fixedCovers: fixedCoversNow, pickups: activePickups, setWorldCovers,
    felled: felledIds, chopTarget, vehicles: vehicleSites, vehicleSiteIds, crushableByVehicle, crush,
    npcs: () => [...npcState.values()].map(npc => ({
      id: npc.id, asset: npc.asset, role:npc.ambientRole||null, reaction:npc.reaction||null, targetId:npc.focusId||null, hp:npc.hp??null, dead:!!npc.dead, gear:npc.displayGear||null, x: npc.x, y: npc.y, angle: npc.angle, moving: npc.moving,
      converted: !!npc.converted, homeX: npc.homeX, homeY: npc.homeY, clip: npc.profile.clip, rate: npc.profile.rate,
    })),
    npcAt, isNpcDefeated, noticeCivilianHit, mountWildNpc, unmountWildNpc, stepNpcs, npcProfile: asset => NPC_PROFILE[asset] || null,
    reload: () => {
      state = load();
      selectWorld(state.seed);
      syncHome();
      // 同世界重读保留当前流式层已经挂载的野外位点。
      const ambient = [...npcState.values()].filter(n => n.ambientRole);
      restoreNpcs();
      for (const n of ambient) {
        if (!n.id.startsWith('ambient:') || !n.id.includes(':' + worldSeed + '/')) continue;
        mountWildNpc({ id:n.id, asset:n.asset, role:n.ambientRole, faction:n.faction, x:n.homeX, y:n.homeY });
      }
      linkNpcCovers();
      return state;
    },
    saveNow: () => save(state, {
      position: runtime?.player ? {
        x: Number(runtime.player.x.toFixed(2)), y: Number(runtime.player.y.toFixed(2)),
        angle: Number((runtime.player.angle || 0).toFixed(4)),
      } : undefined,
    }),
    hasSave: () => { try { return !!localStorage.getItem(SAVE_KEY) || !!localStorage.getItem(BACKUP_KEY); } catch { return false; } },
    hasLegacySave: () => { try { return !isolatedSlot && !!localStorage.getItem(SAVE_KEY_V1); } catch { return false; } },
    clearSave: () => { try { persistDisabled = true; localStorage.removeItem(SAVE_KEY); localStorage.removeItem(BACKUP_KEY); } catch { /* ignore */ } },
    reset: () => {
      state = fresh(); worldCovers = []; phase = 'outbound';
      worldCoversVersion++;
      selectWorld(state.seed);
      syncHome();
      restoreNpcs();
      linkNpcCovers();
      exposureMs = 0; lastUpdateAt = null; evacuationRetryAt = 0;
      lastPersistAt = 0; lastPersistPos = null;
      return state;
    },
    get state() { return state; },
    get carried() { return carriedCount(); },
  });

  // 退出页面/切后台时补一次落盘；saveNow 在暂停菜单返回主菜单前也会调用。
  if (typeof addEventListener === 'function') {
    addEventListener('pagehide', () => {
      if (runtime?.player?.hp <= 0) {
        settleDefeat();
        return;
      }
      if (state && runtime?.player) save(state, {
        position: {
          x: Number(runtime.player.x.toFixed(2)), y: Number(runtime.player.y.toFixed(2)),
          angle: Number((runtime.player.angle || 0).toFixed(4)),
        },
      });
    });
  }
})(window);
