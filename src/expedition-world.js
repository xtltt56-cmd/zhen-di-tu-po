(function (global) {
  'use strict';

  // 自由远征 v2 世界契约。此文件只定义可复现的种子、带符号区块坐标、稳定对象 ID、
  // 共享边采样、稀疏状态差量和 v1 存档迁移；不负责渲染、加载或玩法结算。
  // 渲染层必须用同一组函数生成地形、道路锚点和对象，不能另造随机源。

  const CONTRACT_VERSION = 2;
  const GENERATOR_VERSION = 'expedition-procgen-2.0.0';
  const CHUNK_SIZE = 256;
  const CORE_SEED = 20261205;
  const TERRAIN_GRID = 128;
  const TERRAIN_HEIGHT = 24;
  const FIXED_TEST_SEEDS = Object.freeze([1, 7, 20261205, 424242, 999999]);
  const BIOMES = Object.freeze(['woodland', 'wilds', 'riverbank']);

  const AUTHORED_IDS = Object.freeze([
    'village-crate', 'stall-crate', 'landing-crate', 'east-crate', 'east-crate-2',
    'base-shell', 'depot-kiosk', 'workbench', 'dismantle-bench', 'dismantle-board',
    'base-arch', 'base-board', 'base-police', 'base-parking-bay', 'base-patrol',
    'village-command', 'village-house', 'village-flat', 'village-warehouse',
    'stall', 'counter', 'village-store', 'village-shop', 'village-office',
    'village-truck', 'village-board', 'village-npc', 'village-clerk',
    'marker-1', 'marker-2', 'marker-3', 'marker-4', 'marker-5',
    'reeds-1', 'reeds-2', 'reeds-3', 'reeds-4', 'reeds-5', 'reeds-6',
    'reeds-7', 'reeds-8', 'east-rubble-1', 'east-rubble-2',
    'east-factory', 'east-warehouse', 'east-tower', 'east-house',
    'east-infected-1', 'east-infected-2', 'east-infected-3',
  ]);

  function hashText(text) {
    let value = 2166136261;
    for (let i = 0; i < text.length; i++) {
      value ^= text.charCodeAt(i);
      value = Math.imul(value, 16777619);
    }
    return value >>> 0;
  }
  function hashParts(parts) { return hashText(parts.join('|')); }
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function round2(value) { return Math.round(value * 100) / 100; }
  function round3(value) { return Math.round(value * 1000) / 1000; }

  function chunkCoord(value) { return Math.floor(value / CHUNK_SIZE); }
  function chunkKey(cx, cy) { return `${cx},${cy}`; }
  function parseChunkKey(key) {
    const match = /^(-?\d+),(-?\d+)$/.exec(String(key));
    if (!match) return null;
    return { cx: Number(match[1]), cy: Number(match[2]) };
  }
  function chunkOf(x, y) { return { cx: chunkCoord(x), cy: chunkCoord(y) }; }
  function chunkBounds(cx, cy) {
    return { x0: cx * CHUNK_SIZE, y0: cy * CHUNK_SIZE, x1: (cx + 1) * CHUNK_SIZE, y1: (cy + 1) * CHUNK_SIZE };
  }

  function chunkSeed(seed, cx, cy) {
    return hashParts([GENERATOR_VERSION, 'chunk', seed >>> 0, cx, cy]);
  }
  function stableId(kind, seed, cx, cy, ordinal) {
    return `v${CONTRACT_VERSION}:${kind}:${seed >>> 0}:${cx},${cy}:${String(ordinal).padStart(3, '0')}`;
  }
  function isAuthoredId(id) { return AUTHORED_IDS.includes(String(id)) || isOuterAuthoredId(id); }

  function gridValue(seed, ix, iy) {
    return (hashParts(['terrain', GENERATOR_VERSION, seed >>> 0, ix, iy]) % 10000) / 10000;
  }
  function smooth(value) { return value * value * (3 - 2 * value); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  // 只用全局坐标求高度，相邻区块在共享边天然取到同一个值。
  function terrainHeight(x, y, seed) {
    const gx = x / TERRAIN_GRID;
    const gy = y / TERRAIN_GRID;
    const x0 = Math.floor(gx), y0 = Math.floor(gy);
    const tx = smooth(gx - x0), ty = smooth(gy - y0);
    const top = lerp(gridValue(seed, x0, y0), gridValue(seed, x0 + 1, y0), tx);
    const bottom = lerp(gridValue(seed, x0, y0 + 1), gridValue(seed, x0 + 1, y0 + 1), tx);
    return round2(lerp(top, bottom, ty) * TERRAIN_HEIGHT);
  }
  function straightBlock(cx,cy) {
    const x=cx*256,y=cy*256;
    if(districtContains('town',x,y)||districtContains('rural',x,y)&&x<-768)return true;
    return (districtContains('city',x,y)||districtContains('factory',x,y)) &&
      !((cx>=12&&cx<=14&&cy>=1&&cy<=3)||(cx>=10&&cx<=12&&cy>=6&&cy<=8));
  }
  function edgeRoadY(seed, boundaryX, cy) {
    // 尽端路也要保持最后一个路口笔直，否则大车转弯会扫到末排建筑。
    const exit=ROAD_EXITS.some(([x,lo,hi])=>boundaryX===x&&cy*256>=lo&&cy*256<hi);
    if(exit||(boundaryX!==5632&&straightBlock(boundaryX/256,cy)&&straightBlock(boundaryX/256-1,cy)))
      return cy*256+108+hashParts(['avenue',seed>>>0,cy])%23;
    const span = CHUNK_SIZE - 96;
    const value = hashParts(['road-y', GENERATOR_VERSION, seed >>> 0, boundaryX, cy]) % (span + 1);
    return round2(cy * CHUNK_SIZE + 48 + value);
  }
  function edgeRoadX(seed, boundaryY, cx) {
    const south=straightBlock(cx,boundaryY/256),north=straightBlock(cx,boundaryY/256-1);
    // 新区出口维持直线，老城区与任务区接缝仍使用原种子。
    const extension=cx>=22||cx< -3||(cx>=2&&cx<7);
    if((north&&south)||(extension&&(north||south)))
      return cx*256+112+hashParts(['boulevard',seed>>>0,cx])%19;
    const span = CHUNK_SIZE - 96;
    const value = hashParts(['road-x', GENERATOR_VERSION, seed >>> 0, boundaryY, cx]) % (span + 1);
    return round2(cx * CHUNK_SIZE + 48 + value);
  }
  function biomeAt(seed, cx, cy) {
    const index = ((cx * 3 + cy * 5 + (seed >>> 0)) % BIOMES.length + BIOMES.length) % BIOMES.length;
    return BIOMES[index];
  }
  function infectionAt(seed, cx, cy) {
    const distance = Math.max(Math.abs(cx), Math.abs(cy));
    return Math.min(5, 1 + (distance > 2 ? 1 : 0) + (hashParts(['infection', seed >>> 0, cx, cy]) % 3));
  }

  function edgeSamples(seed, cx, cy) {
    const bounds = chunkBounds(cx, cy);
    const fractions = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];
    const sample = (x, y) => ({ x: round2(x), y: round2(y), h: terrainHeight(x, y, seed) });
    return {
      west: fractions.map(t => sample(bounds.x0, bounds.y0 + t * CHUNK_SIZE)),
      east: fractions.map(t => sample(bounds.x1, bounds.y0 + t * CHUNK_SIZE)),
      south: fractions.map(t => sample(bounds.x0 + t * CHUNK_SIZE, bounds.y0)),
      north: fractions.map(t => sample(bounds.x0 + t * CHUNK_SIZE, bounds.y1)),
    };
  }

  function objectKind(biome, roll) {
    const table = {
      woodland: ['tree', 'tree', 'rock', 'bush', 'log'],
      wilds: ['rock', 'rock', 'debris', 'dead-tree', 'grass'],
      riverbank: ['reed', 'reed', 'rock', 'driftwood', 'bush'],
    };
    const list = table[biome] || table.wilds;
    return list[roll % list.length];
  }

  function generateChunk(seed, cx, cy) {
    const key = chunkKey(cx, cy);
    const chunkSeedValue = chunkSeed(seed, cx, cy);
    const random = mulberry32(chunkSeedValue);
    const bounds = chunkBounds(cx, cy);
    const biome = biomeAt(seed, cx, cy);
    const count = 6 + Math.floor(random() * 5);
    const objects = [];
    for (let i = 0; i < count; i++) {
      const kind = objectKind(biome, Math.floor(random() * 5));
      const x = bounds.x0 + 16 + random() * (CHUNK_SIZE - 32);
      const y = bounds.y0 + 16 + random() * (CHUNK_SIZE - 32);
      objects.push({
        id: stableId(kind, seed, cx, cy, i),
        kind,
        x: round2(x),
        y: round2(y),
        z: terrainHeight(x, y, seed),
        rotation: round3(random() * Math.PI * 2),
        chunk: key,
      });
    }
    const westRoadY = edgeRoadY(seed, bounds.x0, cy);
    const eastRoadY = edgeRoadY(seed, bounds.x1, cy);
    const southRoadX = edgeRoadX(seed, bounds.y0, cx);
    const northRoadX = edgeRoadX(seed, bounds.y1, cx);
    const edges = edgeSamples(seed, cx, cy);
    const heights = [
      ...objects.map(o => o.z),
      ...edges.west.map(p => p.h), ...edges.east.map(p => p.h),
      ...edges.south.map(p => p.h), ...edges.north.map(p => p.h),
    ];
    return {
      contractVersion: CONTRACT_VERSION,
      generatorVersion: GENERATOR_VERSION,
      seed: seed >>> 0,
      key,
      coord: { cx, cy },
      bounds,
      biome,
      infection: infectionAt(seed, cx, cy),
      terrain: {
        edge: edges,
        minHeight: round2(Math.min(...heights)),
        maxHeight: round2(Math.max(...heights)),
      },
      roads: {
        horizontal: { from: { x: bounds.x0, y: westRoadY }, to: { x: bounds.x1, y: eastRoadY } },
        vertical: { from: { x: southRoadX, y: bounds.y0 }, to: { x: northRoadX, y: bounds.y1 } },
      },
      objects,
    };
  }

  function generateRegion(seed, coords) {
    const list = coords.map(item => {
      const parsed = Array.isArray(item) ? { cx: item[0], cy: item[1] } : item;
      return generateChunk(seed, parsed.cx, parsed.cy);
    });
    list.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    return { contractVersion: CONTRACT_VERSION, generatorVersion: GENERATOR_VERSION, seed: seed >>> 0, chunks: list };
  }
  function chunkSignature(seed, cx, cy) { return hashText(JSON.stringify(generateChunk(seed, cx, cy))).toString(16).padStart(8, '0'); }

  function checkRegionSeams(seed, coords) {
    const chunks = new Map();
    for (const item of coords) {
      const parsed = Array.isArray(item) ? { cx: item[0], cy: item[1] } : item;
      chunks.set(chunkKey(parsed.cx, parsed.cy), generateChunk(seed, parsed.cx, parsed.cy));
    }
    const errors = [];
    let checked = 0;
    for (const chunk of chunks.values()) {
      const east = chunks.get(chunkKey(chunk.coord.cx + 1, chunk.coord.cy));
      const north = chunks.get(chunkKey(chunk.coord.cx, chunk.coord.cy + 1));
      if (east) {
        checked++;
        for (let i = 0; i < chunk.terrain.edge.east.length; i++) {
          const a = chunk.terrain.edge.east[i], b = east.terrain.edge.west[i];
          if (a.h !== b.h) errors.push(`${chunk.key}->${east.key} east/west height ${i}`);
        }
        if (chunk.roads.horizontal.to.y !== east.roads.horizontal.from.y) errors.push(`${chunk.key}->${east.key} east/west road`);
      }
      if (north) {
        checked++;
        for (let i = 0; i < chunk.terrain.edge.north.length; i++) {
          const a = chunk.terrain.edge.north[i], b = north.terrain.edge.south[i];
          if (a.h !== b.h) errors.push(`${chunk.key}->${north.key} south/north height ${i}`);
        }
        if (chunk.roads.vertical.to.x !== north.roads.vertical.from.x) errors.push(`${chunk.key}->${north.key} south/north road`);
      }
    }
    return { ok: errors.length === 0, checked, errors };
  }

  function emptyDelta(seed) {
    return {
      schema: CONTRACT_VERSION,
      contractVersion: CONTRACT_VERSION,
      generatorVersion: GENERATOR_VERSION,
      seed: (seed === undefined ? CORE_SEED : seed) >>> 0,
      revision: 0,
      player: null,
      inventory: { stored: 0, scrap: 0, coins: 0, repairKits: 0 },
      progress: { trip: 0, completedTrips: 0, failedTrips: 0, lastDeposit: null, lastFailure: null },
      authored: { bridgeRepaired: false, toolTaken: false, shopBought: [] },
      collected: { picked: [], dismantled: [] },
      world: { chunks: {}, legacyExplored: [], mappedLegacyCells: 0, unmappedLegacyExplored: [] },
    };
  }

  function chunkDelta(delta, cx, cy, create = false) {
    const key = chunkKey(cx, cy);
    let entry = delta.world.chunks[key];
    if (!entry && create) {
      entry = { explored: false, picked: [], dismantled: [], landmarks: {} };
      delta.world.chunks[key] = entry;
    }
    return entry || null;
  }
  function markExplored(delta, x, y) {
    const point = chunkOf(x, y);
    const entry = chunkDelta(delta, point.cx, point.cy, true);
    entry.explored = true;
    return point;
  }
  function recordCollected(delta, id, x, y, mode = 'picked') {
    if (isAuthoredId(id)) {
      const list = delta.collected[mode];
      if (!list.includes(id)) list.push(id);
      return { scope: 'authored', id };
    }
    const point = chunkOf(x, y);
    const entry = chunkDelta(delta, point.cx, point.cy, true);
    const list = entry[mode];
    if (!list.includes(id)) list.push(id);
    return { scope: 'procedural', id, chunk: chunkKey(point.cx, point.cy) };
  }
  function isCollected(delta, id, x, y, mode = 'picked') {
    if (isAuthoredId(id)) return delta.collected[mode].includes(id);
    const point = chunkOf(x, y);
    const entry = chunkDelta(delta, point.cx, point.cy, false);
    return Boolean(entry && entry[mode].includes(id));
  }

  function validateDelta(delta) {
    if (!delta || typeof delta !== 'object') return { ok: false, code: 'not_object', reason: '存档不是对象' };
    if (delta.schema !== CONTRACT_VERSION) return { ok: false, code: 'unsupported_schema', reason: `不支持的存档 schema：${delta.schema}` };
    if (delta.generatorVersion !== GENERATOR_VERSION) return { ok: false, code: 'unsupported_generator', reason: `不支持的世界生成器：${delta.generatorVersion}` };
    if (!Number.isInteger(delta.seed)) return { ok: false, code: 'invalid_seed', reason: '世界种子无效' };
    if (!delta.inventory || !delta.progress || !delta.authored || !delta.collected || !delta.world) {
      return { ok: false, code: 'invalid_shape', reason: '存档结构不完整' };
    }
    return { ok: true, delta };
  }

  function encodeDelta(delta) {
    const payload = JSON.stringify(delta);
    return JSON.stringify({ payload, checksum: hashText(payload).toString(16).padStart(8, '0') });
  }
  function decodeDelta(raw) {
    const wrapper = JSON.parse(raw);
    if (!wrapper || typeof wrapper.payload !== 'string') throw new Error('存档包装无效');
    const checksum = hashText(wrapper.payload).toString(16).padStart(8, '0');
    if (checksum !== wrapper.checksum) throw new Error('存档校验失败');
    const delta = JSON.parse(wrapper.payload);
    const checked = validateDelta(delta);
    if (!checked.ok) throw new Error(checked.reason);
    return delta;
  }

  function migrateV1(state) {
    if (!state || typeof state !== 'object') return { ok: false, code: 'not_object', reason: '旧档不是对象' };
    if (state.schema === CONTRACT_VERSION) {
      const checked = validateDelta(state);
      return checked.ok ? { ok: true, migrated: false, delta: state } : checked;
    }
    if (state.schema !== undefined && state.schema !== 1) {
      return { ok: false, code: 'unsupported_schema', reason: `未知存档版本：${state.schema}` };
    }
    if (!Number.isInteger(state.seed) && state.seed !== undefined) {
      return { ok: false, code: 'invalid_seed', reason: '旧档种子无效' };
    }
    const delta = emptyDelta(Number.isInteger(state.seed) ? state.seed : CORE_SEED);
    delta.inventory = {
      stored: Number(state.stored) || 0,
      scrap: Number(state.scrap) || 0,
      coins: Number(state.coins) || 0,
      repairKits: Number(state.repairKits) || 0,
    };
    delta.progress = {
      trip: Number(state.trip) || 0,
      completedTrips: Number(state.completedTrips) || 0,
      failedTrips: Number(state.failedTrips) || 0,
      lastDeposit: state.lastDeposit ? { ...state.lastDeposit } : null,
      lastFailure: state.lastFailure ? { ...state.lastFailure } : null,
    };
    delta.authored = {
      bridgeRepaired: Boolean(state.bridgeRepaired),
      toolTaken: Boolean(state.toolTaken),
      shopBought: Array.isArray(state.shopBought) ? state.shopBought.map(item => ({ ...item })) : [],
    };
    delta.collected = {
      picked: Array.isArray(state.picked) ? Array.from(new Set(state.picked)) : [],
      dismantled: Array.isArray(state.dismantled) ? Array.from(new Set(state.dismantled)) : [],
    };
    delta.world.legacyExplored = Array.isArray(state.explored) ? [...state.explored] : [];
    let mapped = 0;
    for (const cell of delta.world.legacyExplored) {
      const parsed = parseChunkKey(cell);
      if (!parsed) { delta.world.unmappedLegacyExplored.push(cell); continue; }
      // 旧档每格约 200 单位，用格中心映射到新的 256 区块；原始格仍完整保留。
      const point = { x: parsed.cx * 200 + 100, y: parsed.cy * 200 + 100 };
      markExplored(delta, point.x, point.y);
      mapped++;
    }
    delta.world.mappedLegacyCells = mapped;
    delta.legacy = { schema: 1, source: 'v1', preserved: JSON.parse(JSON.stringify(state)) };
    return { ok: true, migrated: true, delta };
  }

  function loadDelta(rawOrState) {
    if (typeof rawOrState === 'string') {
      try { return { ok: true, migrated: false, delta: decodeDelta(rawOrState) }; }
      catch (error) { return { ok: false, code: 'decode_failed', reason: error.message }; }
    }
    return migrateV1(rawOrState);
  }

  // ---------------------------------------------------------------------------
  // 二期全量扩展（兼容分支）：六类地貌 + 八类地区。
  // 约束：CONTRACT_VERSION、GENERATOR_VERSION 与既有 v2 字段一律不变；
  //       新增装饰只用 100 起的序号，新增物资与交互用新的 authored ID，
  //       因此旧存档的 explored / picked / dismantled 与桥状态继续有效。
  // ---------------------------------------------------------------------------
  const BIOMES_V2 = Object.freeze(['desert', 'grassland', 'river', 'wetland', 'jungle', 'wilds']);
  const BIOME_LABELS = Object.freeze({
    desert: '沙漠', grassland: '草地', river: '河流', wetland: '湿地', jungle: '丛林', wilds: '荒野',
    woodland: '林地', riverbank: '河岸', core: '核心区',
  });
  const CORE_MAP = Object.freeze({ w: 3000, h: 1500 });
  // 外圈河道延续核心河道（x 2000..2042），水面只渲染、不参与碰撞，保证两岸可通行。
  const OUTER_RIVER = Object.freeze({ x0: 2000, x1: 2042 });
  const BIOME_ZONES = Object.freeze([
    { biome: 'grassland', cx: -3, cy: 3, jitter: 1.1 },
    { biome: 'grassland', cx: 3, cy: 8, jitter: 1.1 },
    { biome: 'grassland', cx: 13, cy: 2, jitter: 0.9 },
    { biome: 'jungle', cx: -3, cy: -3, jitter: 1.1 },
    { biome: 'desert', cx: 11, cy: -3, jitter: 1.1 },
    { biome: 'wetland', cx: 9, cy: 8, jitter: 0.9 },
    { biome: 'wilds', cx: 16, cy: 2, jitter: 1.1 },
    { biome: 'wilds', cx: 4, cy: -3, jitter: 0.9 },
    { biome: 'wilds', cx: 11, cy: 6, jitter: 0.9 },
  ]);
  function inCoreChunk(cx, cy) {
    return cx >= 0 && cy >= 0 && cx * CHUNK_SIZE < CORE_MAP.w && cy * CHUNK_SIZE < CORE_MAP.h;
  }
  function biomeV2At(seed, cx, cy) {
    const bounds = chunkBounds(cx, cy);
    if (bounds.x0 <= OUTER_RIVER.x0 && bounds.x1 >= OUTER_RIVER.x1) return 'river';
    const jitter = (hashParts(['biome-v2', GENERATOR_VERSION, seed >>> 0, cx, cy]) % 1000) / 1000;
    let best = BIOME_ZONES[0];
    let bestScore = Infinity;
    for (const zone of BIOME_ZONES) {
      const score = Math.hypot(cx - zone.cx, cy - zone.cy) + (jitter - 0.5) * zone.jitter;
      if (score < bestScore) { bestScore = score; best = zone; }
    }
    return best.biome;
  }
  function segmentDistance(px, py, road) {
    if (!road) return Infinity;
    const dx = road.to.x - road.from.x;
    const dy = road.to.y - road.from.y;
    const length2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((px - road.from.x) * dx + (py - road.from.y) * dy) / length2));
    return Math.hypot(px - (road.from.x + dx * t), py - (road.from.y + dy * t));
  }

  // 轴对齐长方体（中心 cx,cy，全宽 w、全高 h）到一组道路线段的最小净距。
  // 凸多边形之间的最小距离必然落在「顶点-边」上：线段端点→盒、盒角点→线段，再补一个线段与盒相交判定。
  // 长条形建筑（仓库 12×3.7m）必须用这个函数判压路，只按短边算外接圆会漏掉两端压到路面的情况。
  function boxRoadDistance(box, cx, cy, roads) {
    const list = Array.isArray(roads) ? roads : [roads];
    const hw = box.w / 2, hh = box.h / 2;
    const pointBox = (px, py) => Math.hypot(Math.max(0, Math.abs(px - cx) - hw), Math.max(0, Math.abs(py - cy) - hh));
    let best = Infinity;
    for (const road of list) {
      if (!road) continue;
      const ax = road.from.x, ay = road.from.y, dx = road.to.x - ax, dy = road.to.y - ay;
      const ex=road.to.x,ey=road.to.y;
      const sx=Math.max(0,Math.min(ax,ex)-cx-hw,cx-Math.max(ax,ex)-hw);
      const sy=Math.max(0,Math.min(ay,ey)-cy-hh,cy-Math.max(ay,ey)-hh);
      const lower=sx*sx+sy*sy;
      if(lower>=best*best)continue;
      if(!dx||!dy){
        if(lower===0)return 0;
        best=Math.sqrt(lower);continue;
      }
      let start = 0, end = 1, hit = true;
      for (const [p, v, bound] of [[ax - cx, dx, hw], [ay - cy, dy, hh]]) {
        if (Math.abs(v) < 1e-9) { if (Math.abs(p) > bound) { hit = false; break; } continue; }
        const t0 = (-bound - p) / v, t1 = (bound - p) / v;
        start = Math.max(start, Math.min(t0, t1));
        end = Math.min(end, Math.max(t0, t1));
        if (start > end) { hit = false; break; }
      }
      if (hit) return 0;
      best = Math.min(best, pointBox(ax, ay), pointBox(road.to.x, road.to.y));
      for (const [px, py] of [[cx - hw, cy - hh], [cx + hw, cy - hh], [cx + hw, cy + hh], [cx - hw, cy + hh]]) {
        best = Math.min(best, segmentDistance(px, py, road));
      }
    }
    return best;
  }
  // 外圈地貌装饰：只做视觉与少量遮挡，不切断道路，不参与旧存档。
  // 只有「有建筑的地区」铺路：农村 / 城区 / 工厂 / 军事基地 / 感染区各占 3×3 区块。
  // 荒野地貌（沙漠、湿地、丛林、荒野、河道）与荒野区不铺路，也不再给装饰件留路基。
  // Infill is separate from the original placement pass. Existing citizens, shops,
  // vehicles and saved crates retain their original seed, ID and coordinates.
  const ORIGINAL_BOUNDS = {
    city:    { x0:3072, x1:5632, y0:0, y1:1536,
      // The western edge includes the existing undeveloped buffer at chunk 16,2.
      hole:{ x0:4096, x1:5120, y0:512, y1:1280 } },
    factory: { x0:2560, x1:5632, y0:1536, y1:4096 },
  };
  // 分区边界与竖向道路共用坐标。老城区的物资、交互点仍由原来的布点器负责。
  const EXTENSIONS = {
    city: {x0:5632,x1:10240,y0:0,y1:1536},
    factory: {x0:5632,x1:7424,y0:1536,y1:4096},
    rural: {x0:-2304,x1:-768,y0:256,y1:1024},
    town: {x0:512,x1:1792,y0:1536,y1:2816},
  };
  const ROAD_EXITS=[
    [EXTENSIONS.town.x0,EXTENSIONS.town],[EXTENSIONS.town.x1,EXTENSIONS.town],
    [EXTENSIONS.city.x1,EXTENSIONS.city],[EXTENSIONS.factory.x1,EXTENSIONS.factory],
    [EXTENSIONS.rural.x0,EXTENSIONS.rural],
  ].map(([x,a])=>[x,a.y0,a.y1]);
  const DISTRICT_BOUNDS={
    city:{...ORIGINAL_BOUNDS.city,x1:EXTENSIONS.city.x1},
    factory:{...ORIGINAL_BOUNDS.factory,x1:EXTENSIONS.factory.x1},
    rural:{...EXTENSIONS.rural,x1:0},town:EXTENSIONS.town,
  };
  const CITY_STREETS=[
    ['市政服务区',['TownHall','TownClinic','CityClock','CityOffice']],
    ['商业步行街',['CityStore','CityCafe','CityCorner']],
    ['滨园住宅区',['CityCourt','CityFlats','TownInn']],
    ['中央商务区',['CitySpire','CityOffice','CityClock']],
    ['货运仓储区',['WorksDepot','WorksStore','WorksOffice']],
    ['花园社区',['TownCottage','TownHome','TownSilver','TownMarket']],
  ];
  const bandsCache=new Map();
  function districtBands(seed,id){
    const key=(seed>>>0)+':'+id;
    if(bandsCache.has(key))return bandsCache.get(key);
    const a=EXTENSIONS[id];
    if(!a)return [];
    const edges=[a.x0];
    for(let cx=a.x0/256;cx<a.x1/256;cx++){
      if(districtRoadEnabled(cx,a.y0/256,'y'))edges.push(edgeRoadX(seed,a.y0+256,cx));
    }
    edges.push(a.x1);
    const names=id==='factory'?['装卸场','加工车间','动力站','物流园']:
      id==='town'?['南街','南市集','果园新村']:['果林','农庄','谷仓区','田园'];
    const bands=edges.slice(1).map((x1,i)=>({x0:edges[i],x1,y0:a.y0,y1:a.y1,
      name:id==='city'?CITY_STREETS[Math.min(i,CITY_STREETS.length-1)][0]:names[i%names.length]}));
    if(bandsCache.size>=16)bandsCache.clear();
    bandsCache.set(key,bands);
    return bands;
  }
  function districtName(seed,id,x,y){
    const a=EXTENSIONS[id];
    if(!a||x<a.x0||x>=a.x1||y<a.y0||y>=a.y1)return id==='city'?(x<4100?'老城中心':'东环街区'):'';
    return districtBands(seed,id).find(b=>x<b.x1)?.name||'';
  }
  // 直接从两侧道路反算街坊。所有尺寸使用同一米制表，未放下的地块留作退界。
  function extendDistrict(seed,id,placed,occupied){
    const a=EXTENSIONS[id];
    if(!a)return;
    const roads=[],rows=[a.y0];
    for(let cy=a.y0/256-1;cy<=a.y1/256;cy++){
      if(cy>=a.y0/256&&cy<a.y1/256&&districtRoadEnabled(a.x0/256,cy,'x'))
        rows.push(edgeRoadY(seed,a.x0+256,cy));
      for(let cx=a.x0/256-1;cx<=a.x1/256;cx++){
        if(!chunkHasRoads(cx,cy))continue;
        const x=cx*256,y=cy*256;
        if(districtRoadEnabled(cx,cy,'x'))roads.push({from:{x,y:edgeRoadY(seed,x,cy)},to:{x:x+256,y:edgeRoadY(seed,x+256,cy)}});
        if(districtRoadEnabled(cx,cy,'y'))roads.push({from:{x:edgeRoadX(seed,y,cx),y},to:{x:edgeRoadX(seed,y+256,cx),y:y+256}});
      }
    }
    rows.push(a.y1);
    const palettes={
      factory:[['WorksDepot','WorksBay','WorksStore'],['WorksMill','WorksHall','WorksStore'],['WorksPlant','WorksTanks','WorksOffice'],['WorksDepot','WorksOffice']],
      rural:[['TownBarn','TownHome','TownCottage'],['TownHome','TownSilver','TownCottage'],['TownBarn','TownCottage','TownHome']],
      town:[['TownHome','TownCottage'],['TownMarket','TownInn','TownClinic'],['TownSilver','TownHome','TownCottage']]
    };
    const occupiedHere=occupied.concat(placed),gap=id==='rural'?60:35;
    for(const [col,band] of districtBands(seed,id).entries()){
      const types=id==='city'?CITY_STREETS[Math.min(col,CITY_STREETS.length-1)][1]:palettes[id][col%palettes[id].length];
      const left=band.x0+(band.x0===a.x0?30:61),right=band.x1-(band.x1===a.x1?30:61);
      for(let r=1;r<rows.length;r++){
        const low=rows[r-1]+(r===1?30:61),high=rows[r]-(r===rows.length-1?30:61);
        const depth=high-low;
        if(depth<96||right-left<110)continue;
        const sides=depth>=262?[0,1]:[r===1?1:0];
        for(const side of sides){
          const order=hashParts(['frontage',seed>>>0,id,col,r,side]);
          let start=left;
          for(let j=0;start+110<=right;j++){
            let found=false;
            for(let k=0;k<types.length;k++){
              const part=types[(order+j+k)%types.length],info=DISTRICT_PARTS[part];
              const box={w:info.w*15,h:info.d*15};
              if(start+box.w>right||box.h>depth)continue;
              const x=start+box.w/2,y=side?high-box.h/2:low+box.h/2;
              if(occupiedHere.some(o=>Math.abs(x-o.x)<(box.w+o.box.w)*.5+gap&&Math.abs(y-o.y)<(box.h+o.box.h)*.5+gap))continue;
              const clear=boxRoadDistance(box,x,y,roads);
              if(clear<58)continue;
              const item={id:[id,'block',col,r,side,j].join('-'),part,asset:info.fallback,angle:side?Math.PI:0,scale:1,
                x,y,box,cover:{w:info.w,h:info.d},radius:Math.hypot(box.w,box.h)*.5,coverRadius:Math.min(box.w,box.h)*.5,
                roadClear:round2(clear),clear:round2(clear),chunk:chunkKey(chunkCoord(x),chunkCoord(y)),z:round2(terrainHeight(x,y,seed)),district:band.name};
              placed.push(item);occupiedHere.push(item);
              start+=box.w+gap;found=true;break;
            }
            if(!found)start+=32;
          }
        }
      }
    }
  }

  // Keep the old wasteland and its pickups within the eastern ring road.
  function districtContains(id,x,y,halfW=0,halfD=0) {
    const b=DISTRICT_BOUNDS[id];
    if(!b||x-halfW<b.x0||x+halfW>=b.x1||y-halfD<b.y0||y+halfD>=b.y1)return false;
    const h=b.hole;
    return !h||x+halfW<h.x0||x-halfW>=h.x1||y+halfD<h.y0||y-halfD>=h.y1;
  }
  const TOWN_BLOCKS = [
    ['orchard-01','TownHome',1008,131],['orchard-02','TownMarket',1166,132],
    ['orchard-03','TownCottage',1313,134],['orchard-04','TownHome',1475,134],
    ['orchard-05','TownSilver',1640,130],['orchard-06','TownCottage',1808,134],
    ['garden-01','TownCottage',1006,1341],['garden-02','TownHome',1166,1340],
    ['garden-03','TownMarket',1321,1341],['garden-04','TownSilver',1471,1342],
    ['garden-05','TownHome',1637,1342],['garden-06','TownCottage',1806,1340],
    ['north-01','TownSilver',1025,368],['north-02','TownCottage',1217,362],
    ['north-03','TownHome',1403,369],['north-04','TownInn',1613,361],
    ['west-01','TownCottage',1046,607],['east-01','TownMarket',1750,611],
    ['east-02','TownSilver',1818,365],['east-03','TownCottage',1822,850],
    ['south-01','TownHome',1032,852],['south-02','TownInn',1322,1057],
    ['south-03','TownSilver',1603,1023],['south-04','TownCottage',1797,1020],
  ].map(([suffix,part,x,y])=>({id:'village-'+suffix,part,x,y,angle:y>760?Math.PI:0}));
  const DISTRICT_PARTS = {
  "TownHall": {
    "w": 11.4,
    "d": 8.2,
    "h": 6.95,
    "pack": "hy-town",
    "fallback": "expedition-b07"
  },
  "TownHome": {
    "w": 9.1,
    "d": 6.9,
    "h": 5.27,
    "pack": "hy-town",
    "fallback": "expedition-b07"
  },
  "TownInn": {
    "w": 12.8,
    "d": 7.8,
    "h": 8.52,
    "pack": "hy-town",
    "fallback": "expedition-b07"
  },
  "TownBarn": {
    "w": 15.2,
    "d": 8,
    "h": 6.65,
    "pack": "hy-town",
    "fallback": "expedition-b02"
  },
  "TownMarket": {
    "w": 7.4,
    "d": 6.5,
    "h": 4.9,
    "pack": "hy-town",
    "fallback": "expedition-cityshop"
  },
  "TownClinic": {
    "w": 8.1,
    "d": 7.6,
    "h": 7.95,
    "pack": "hy-town",
    "fallback": "expedition-cityoffice"
  },
  "TownCottage": {
    "w": 8.4,
    "d": 6.6,
    "h": 5.08,
    "pack": "hy-town",
    "fallback": "expedition-b07"
  },
  "TownSilver": {
    "w": 8.8,
    "d": 6.8,
    "h": 5.24,
    "pack": "hy-town",
    "fallback": "expedition-b07"
  },
  "WorksHall": {
    "w": 16,
    "d": 10.4,
    "h": 8.2,
    "pack": "hy-factory",
    "fallback": "expedition-factory"
  },
  "WorksDepot": {
    "w": 18,
    "d": 9,
    "h": 7.2,
    "pack": "hy-factory",
    "fallback": "expedition-b02"
  },
  "WorksBay": {
    "w": 16,
    "d": 15.2,
    "h": 9.4,
    "pack": "hy-factory",
    "fallback": "expedition-factory"
  },
  "WorksMill": {
    "w": 21,
    "d": 12.4,
    "h": 9.2,
    "pack": "hy-factory",
    "fallback": "expedition-factory"
  },
  "WorksStore": {
    "w": 13.6,
    "d": 8.8,
    "h": 7.3,
    "pack": "hy-factory",
    "fallback": "expedition-factory"
  },
  "WorksPlant": {
    "w": 10.8,
    "d": 8,
    "h": 14.1,
    "pack": "hy-factory",
    "fallback": "expedition-factory"
  },
  "WorksTanks": {
    "w": 14.7,
    "d": 6.6,
    "h": 7.14,
    "pack": "hy-factory",
    "fallback": "expedition-factory"
  },
  "WorksOffice": {
    "w": 10.9,
    "d": 8.65,
    "h": 8.31,
    "pack": "hy-factory",
    "fallback": "expedition-cityoffice"
  },
  "CitySpire": {
    "w": 13.2,
    "d": 13.2,
    "h": 36.4,
    "pack": "hy-city",
    "fallback": "expedition-citytower"
  },
  "CityClock": {
    "w": 12.7,
    "d": 12.7,
    "h": 34.8,
    "pack": "hy-city",
    "fallback": "expedition-citytower"
  },
  "CityCourt": {
    "w": 17.6,
    "d": 9.6,
    "h": 12.2,
    "pack": "hy-city",
    "fallback": "expedition-b06"
  },
  "CityFlats": {
    "w": 16.8,
    "d": 9.4,
    "h": 12.1,
    "pack": "hy-city",
    "fallback": "expedition-b06"
  },
  "CityOffice": {
    "w": 12.2,
    "d": 9.2,
    "h": 11.6,
    "pack": "hy-city",
    "fallback": "expedition-cityoffice"
  },
  "CityStore": {
    "w": 8.8,
    "d": 7.7,
    "h": 5.2,
    "pack": "hy-city",
    "fallback": "expedition-cityshop"
  },
  "CityCafe": {
    "w": 8.2,
    "d": 7.1,
    "h": 5.14,
    "pack": "hy-city",
    "fallback": "expedition-cityshop"
  },
  "CityCorner": {
    "w": 11.2,
    "d": 9.2,
    "h": 9.1,
    "pack": "hy-city",
    "fallback": "expedition-cityoffice"
  }
};
  const DISTRICT_ANCHORS = {
    'village-command':'TownHall','village-house':'TownHome','village-flat':'TownInn',
    'village-warehouse':'TownBarn','village-shop':'TownMarket','village-office':'TownClinic',
    'east-house':'TownCottage','east-tower':'CityClock','east-warehouse':'WorksDepot','east-factory':'WorksHall',
    'city-tower-a':'CitySpire','city-tower-b':'CityClock','city-apartment-a':'CityCourt',
    'city-apartment-b':'CityFlats','city-office':'CityOffice','city-shop-a':'CityStore','city-shop-b':'CityCafe',
    'factory-workshop':'WorksHall','factory-warehouse':'WorksDepot',
  };
  // The underlying world keeps the old road samples (they seed persistent
  // anchors). Only every second line is paved through the large urban blocks.
  function districtRoadEnabled(cx,cy,axis) {
    const id=roadRegionAtChunk(cx,cy);
    if(!DISTRICT_BOUNDS[id]||id==='rural'&&cx>=-3)return true;
    if(id==='town'&&axis==='y')return cx%2===1;
    if(id==='rural'&&axis==='y')return cx%2===0;
    // Long commercial fronts with cross streets at 51.2 m and avenues at 34.1 m.
    if(id==='city'&&axis==='y')return cx%3===0;
    return ((axis==='x'?cy:cx)&1)===0;
  }
  function neighborhood(seed,region,placed,occupied) {
    const d=ORIGINAL_BOUNDS[region.id];
    if(!d)return;
    const city=region.id==='city', segments=[];
    // A cross street in the adjoining district can end at this block's edge.
    for(let x=d.x0-256;x<=d.x1;x+=256)for(let y=d.y0-256;y<=d.y1;y+=256){
      const cx=x/256,cy=y/256;
      if(x>=d.x1||!chunkHasRoads(cx,cy))continue;
      if(districtRoadEnabled(cx,cy,'x'))segments.push({from:{x,y:edgeRoadY(seed,x,cy)},to:{x:x+256,y:edgeRoadY(seed,x+256,cy)}});
      if(districtRoadEnabled(cx,cy,'y'))segments.push({from:{x:edgeRoadX(seed,y,cx),y},to:{x:edgeRoadX(seed,y+256,cx),y:y+256}});
    }
    // Keep the former positions of NPCs, vehicles, services and all persisted loot.
    // Place complete buildings in descending order of area, without shrinking doors.
    const fixed=occupied.filter(a=>!DISTRICT_ANCHORS[a.id]);
    const anchors=placed.filter(a=>DISTRICT_ANCHORS[a.id]);
    const types=Object.keys(DISTRICT_PARTS).filter(key=>DISTRICT_PARTS[key].pack==='hy-'+region.id);
    const area=key=>DISTRICT_PARTS[key].w*DISTRICT_PARTS[key].d;
    const queue=anchors.map(a=>[DISTRICT_ANCHORS[a.id],a]);
    for(const k of types)if(!queue.some(([key])=>key===k))queue.push([k,null]);
    queue.sort((a,b)=>area(b[0])-area(a[0]));
    const sites=[];
    for(let x=d.x0+64;x<=d.x1-64;x+=city?12:20)for(let y=d.y0+64;y<=d.y1-64;y+=city?12:20){
      if(!districtContains(region.id,x,y,60,50))continue;
      const near=segments.filter(r=>Math.abs(r.from.x-x)<510&&Math.abs(r.from.y-y)<510);
      const distance=Math.min(...near.map(r=>segmentDistance(x,y,r)));
      if(distance>=93)sites.push({x,y,near,rank:hashParts([seed,region.id,x,y])});
    }
    const cache=new Map();
    function fit(part,anchor){
      const {w,d:depth,fallback}=DISTRICT_PARTS[part];
      const box={w:w*15,h:depth*15};
      if(!cache.has(part)){
        const slots=[];
        for(const site of sites){
          const {x,y,near}=site;
          if(x-box.w/2<d.x0+12||x+box.w/2>d.x1-12||y-box.h/2<d.y0+12||y+box.h/2>d.y1-12)continue;
          if(x+box.w/2+18>=d.x1||!districtContains(region.id,x,y,box.w/2+18,box.h/2+18))continue;
          // Most new street sections are straight. Test their AABBs first.
          let clear=Infinity;
          for(const r of near){
            const a=r.from,b=r.to;
            if(a.x===b.x||a.y===b.y){
              const dx=Math.max(0,a.x-x-box.w/2,x-b.x-box.w/2);
              const dy=Math.max(0,a.y-y-box.h/2,y-b.y-box.h/2);
              clear=Math.min(clear,Math.sqrt(dx*dx+dy*dy));
            }else clear=Math.min(clear,boxRoadDistance(box,x,y,[r]));
            if(clear<53)break;
          }
          if(clear>=53)slots.push({...site,clear});
        }
        // A rejected lot never becomes free during this placement pass.
        slots.sort((a,b)=>((a.rank>>>0)%271-(b.rank>>>0)%271)*.049+a.clear-b.clear);
        cache.set(part,slots);
      }
      let best=null,score=Infinity;
      const options=cache.get(part);
      for(let i=anchor?0:(options.next||0);i<options.length;i++){
        const site=options[i];
        if(!anchor)options.next=i+1;
        const {x,y,rank,clear}=site;
        const n=anchor?Math.hypot(x-anchor.x,y-anchor.y):((rank>>>0)%271)*.049+clear;
        if(n>=score)continue;
        if(fixed.some(o=>Math.abs(x-o.x)<(o.box.w+box.w)*.5+33&&Math.abs(y-o.y)<(o.box.h+box.h)*.5+33))continue;
        best=site;score=n;
        if(!anchor)break;
      }
      if(!best)return false;
      const {x,y,rank,clear}=best;
      const item=anchor||{id:region.id+'-lot-'+x+'-'+y,asset:fallback,part,angle:rank&1?0:Math.PI,scale:1};
      Object.assign(item,{x,y,scale:1,box,cover:{w,h:depth},radius:Math.hypot(box.w,box.h)*.5,
        coverRadius:Math.min(box.w,box.h)*.5,roadClear:round2(clear),clear:round2(clear),
        chunk:chunkKey(chunkCoord(x),chunkCoord(y)),z:round2(terrainHeight(x,y,seed))});
      if(!anchor)placed.push(item);
      fixed.push(item);
      return true;
    }
    for(const [part,anchor] of queue){
      if(!fit(part,anchor)&&anchor)throw new Error('No building lot for '+anchor.id);
    }
    const cycle=city?['CityCorner','CityStore','CityCafe','CityCourt','CityCafe','CityStore','CityFlats','CityOffice']:
      ['WorksStore','WorksTanks','WorksHall','WorksPlant','WorksOffice','WorksDepot'];
    // Fill street frontages, then exhaust smaller corner lots without shrinking any shell.
    const infill=city?['CityCorner','CityStore','CityCafe']:['WorksOffice','WorksTanks','WorksStore'];
    for(const order of [cycle,infill]){
      let added;
      do {
        added=false;
        for(const part of order)if(fit(part,null))added=true;
      } while(added);
    }
  }

  const ROAD_REGIONS = new Set(['rural', 'city', 'factory', 'infected']);
  function roadRegionAtChunk(cx, cy) {
    if(districtContains('town',cx*256,cy*256))return 'town';
    for (const region of OUTER_REGIONS) {
      if (!ROAD_REGIONS.has(region.id)) continue;
      const district=DISTRICT_BOUNDS[region.id];
      if(district&&districtContains(region.id,cx*256,cy*256))return region.id;
      if (Math.abs(cx - region.chunk[0]) <= 1 && Math.abs(cy - region.chunk[1]) <= 1) return region.id;
    }
    return null;
  }
  function chunkHasRoads(cx, cy) { return roadRegionAtChunk(cx, cy) !== null; }
  const EXTRA_ORDINAL = 100;
  const EXTRA_KINDS = Object.freeze({
    desert: ['dune', 'dune', 'sand-rock', 'dry-shrub', 'dry-shrub'],
    grassland: ['hedge', 'grass-tuft', 'grass-tuft', 'flower', 'low-tree'],
    river: ['bank-rock', 'reed', 'driftwood', 'reed', 'bank-rock'],
    wetland: ['reed', 'reed', 'mud-mound', 'boardwalk', 'reed'],
    jungle: ['jungle-tree', 'jungle-tree', 'fern', 'log', 'jungle-tree'],
    wilds: ['scree', 'boulder', 'dead-tree', 'scrap', 'scree'],
  });
  const EXTRA_BLOCKS = Object.freeze(['jungle-tree', 'low-tree', 'dead-tree', 'boulder', 'sand-rock', 'bank-rock', 'hedge', 'log', 'scrap']);
  const BANK_KINDS = Object.freeze(['reed', 'reed', 'bank-rock', 'driftwood']);
  function generateChunkExtras(seed, cx, cy) {
    const biome = biomeV2At(seed, cx, cy);
    const bounds = chunkBounds(cx, cy);
    const random = mulberry32(hashParts(['extras', GENERATOR_VERSION, seed >>> 0, cx, cy]));
    const horizontal = { from: { x: bounds.x0, y: edgeRoadY(seed, bounds.x0, cy) }, to: { x: bounds.x1, y: edgeRoadY(seed, bounds.x1, cy) } };
    const vertical = { from: { x: edgeRoadX(seed, bounds.y0, cx), y: bounds.y0 }, to: { x: edgeRoadX(seed, bounds.y1, cx), y: bounds.y1 } };
    // 无路区块（荒野地貌、荒野区）不再避让旧路基，装饰件自然铺满。
    const roadsHere = chunkHasRoads(cx, cy);
    const offRoad = (x, y, margin) => !roadsHere ||
      (segmentDistance(x, y, horizontal) >= margin && segmentDistance(x, y, vertical) >= margin);
    const objects = [];
    const push = (kind, ordinal, x, y, rotation, scale) => {
      objects.push({
        id: stableId(kind, seed, cx, cy, ordinal), kind, biome,
        x: round2(x), y: round2(y), z: round2(terrainHeight(x, y, seed)),
        rotation, scale, blocks: EXTRA_BLOCKS.includes(kind), chunk: chunkKey(cx, cy),
      });
    };
    const table = EXTRA_KINDS[biome];
    // 地区成员优先：装饰件不能长进建筑、载具或物资箱的占地里。
    // 地区占 3×3 区块，成员可能落在相邻区块，所以按「本区块 ±200 单位」收集，而不是只看本区块。
    const occupancy = outerOccupancy(seed).filter(item =>
      item.x > bounds.x0 - 200 && item.x < bounds.x1 + 200 && item.y > bounds.y0 - 200 && item.y < bounds.y1 + 200);
    // 占地用长方体判定：长条建筑两端也要留出装饰件的生长空间。
    const clearOfMembers = (x, y) => !occupancy.some(item =>
      Math.abs(item.x - x) < item.box.w / 2 + 18 && Math.abs(item.y - y) < item.box.h / 2 + 18);
    const count = 8 + Math.floor(random() * 6);
    for (let i = 0; i < count; i++) {
      const kind = table[Math.floor(random() * table.length)];
      let x = 0;
      let y = 0;
      let found = false;
      // 道路带斜向穿过区块，随机点命中率只有 3%~7%，所以每件最多重试 40 次。
      for (let attempt = 0; attempt < 40 && !found; attempt++) {
        x = bounds.x0 + 20 + random() * (CHUNK_SIZE - 40);
        y = bounds.y0 + 20 + random() * (CHUNK_SIZE - 40);
        if (!offRoad(x, y, 86)) continue;
        if (!clearOfMembers(x, y)) continue;
        if (biome === 'river' && x > OUTER_RIVER.x0 - 18 && x < OUTER_RIVER.x1 + 18) continue;
        found = true;
      }
      if (!found) continue;
      push(kind, EXTRA_ORDINAL + i, x, y, round3(random() * Math.PI * 2), round2(0.8 + random() * 0.6));
    }
    // 河岸带：沿两岸补芦苇与岸石，水面边缘放漂木，保证河道区块不会空场。
    const westBank = bounds.x0 < OUTER_RIVER.x0 && bounds.x1 >= OUTER_RIVER.x0;
    const eastBank = bounds.x0 >= OUTER_RIVER.x1 && bounds.x0 - OUTER_RIVER.x1 <= 8;
    if (westBank || eastBank) {
      const bankCount = 4 + Math.floor(random() * 3);
      for (let i = 0; i < bankCount; i++) {
        const kind = BANK_KINDS[Math.floor(random() * BANK_KINDS.length)];
        for (let attempt = 0; attempt < 24; attempt++) {
          const x = westBank ? OUTER_RIVER.x0 - 8 - random() * 130 : OUTER_RIVER.x1 + 8 + random() * 130;
          const y = bounds.y0 + 16 + random() * (CHUNK_SIZE - 32);
          if (x < bounds.x0 + 10 || x > bounds.x1 - 10 || !offRoad(x, y, 62)) continue;
          if (!clearOfMembers(x, y)) continue;
          push(kind, 200 + i, x, y, round3(random() * Math.PI * 2), round2(0.85 + random() * 0.5));
          break;
        }
      }
    }
    if (biome === 'river') {
      const edgeCount = 2 + Math.floor(random() * 2);
      for (let i = 0; i < edgeCount; i++) {
        const kind = i % 2 ? 'driftwood' : 'reed';
        for (let attempt = 0; attempt < 24; attempt++) {
          const x = random() < 0.5 ? OUTER_RIVER.x0 + 3 + random() * 9 : OUTER_RIVER.x1 - 12 + random() * 9;
          const y = bounds.y0 + 16 + random() * (CHUNK_SIZE - 32);
          if (!offRoad(x, y, 62)) continue;
          if (!clearOfMembers(x, y)) continue;
          push(kind, 300 + i, x, y, round3(random() * Math.PI * 2), round2(0.85 + random() * 0.5));
          break;
        }
      }
    }
    return objects;
  }

  // 八类地区：基地与小镇沿用核心图，六类外围地区按区块落点。
  const CORE_REGIONS = Object.freeze([
    { id: 'base', name: '玩家基地', biome: 'core', rect: { x0: 220, x1: 560, y0: 650, y1: 900 } },
    { id: 'town', name: '小镇', biome: 'core', rect: { x0: 920, x1: 1932, y0: 58, y1: 1422 } },
  ]);
  // Authored airfield at the existing expedition military site. All coordinates are game units.
  // Roads, markings, occupied footprints and streamed props share this layout.
  const AIRFIELD_ASSET_PREFIX = 'expedition-airfield-';
  const MILITARY_AREA = Object.freeze({ x0: -384, x1: 1968, y0: -2240, y1: -64 });
  const AIRFIELD_PERIMETER = [
    [-352,-1856],[-138,-2184],[1572,-2184],[1912,-1856],
    [1912,-320],[1680,-128],[-106,-128],[-352,-328],
  ];
  const AIRFIELD_SURFACES = [];
  const airfieldRect = (kind,x0,y0,x1,y1) => AIRFIELD_SURFACES.push({
    kind, points:[[x0,y0],[x1,y0],[x1,y1],[x0,y1]], bounds:{x0,y0,x1,y1},
  });
  function airfieldStrip(kind,points,width) {
    for (let i=1;i<points.length;i++) {
      const [x0,y0]=points[i-1], [x1,y1]=points[i];
      const length=Math.hypot(x1-x0,y1-y0);
      const dx=(y1-y0)/length*width/2, dy=-(x1-x0)/length*width/2;
      const polygon=[[x0+dx,y0+dy],[x1+dx,y1+dy],[x1-dx,y1-dy],[x0-dx,y0-dy]];
      AIRFIELD_SURFACES.push({kind,points:polygon,bounds:{
        x0:Math.min(...polygon.map(p=>p[0])),x1:Math.max(...polygon.map(p=>p[0])),
        y0:Math.min(...polygon.map(p=>p[1])),y1:Math.max(...polygon.map(p=>p[1])),
      }});
    }
  }
  function airfieldRoad(points,width=58) {
    airfieldStrip('road',points,width);
    const r=width/2;
    for (const [x,y] of points.slice(1,-1)) {
      const disc=Array.from({length:16},(_,i)=>[x+r*Math.cos(i*Math.PI/8),y+r*Math.sin(i*Math.PI/8)]);
      AIRFIELD_SURFACES.push({
        kind:'road',points:disc,bounds:{x0:x-r,x1:x+r,y0:y-r,y1:y+r},
      });
    }
  }
  airfieldRoad([[-280,-1700],[-120,-2015],[310,-2040],[1460,-2040],[1800,-1800],[1830,-483],[1758,-268],[1700,-254],[1550,-254],[130,-235],[-267,-460],[-270,-1700]]);
  airfieldRoad([[-290,-1344],[1828,-1344]],74);
  airfieldRoad([[-286,-890],[1828,-890]],66);
  airfieldRoad([[288,-1990],[288,-1344],[288,-1060],[288,-890],[288,-754]]);
  airfieldRoad([[1018,-2038],[1018,-1960]],56);
  airfieldRoad([[1488,-1970],[1488,-1344],[1488,-1060],[1488,-890]]);
  airfieldRoad([[920,0],[920,-615],[786,-737],[786,-890]],72);
  airfieldRoad([[1550,0],[1550,-235],[1550,-451],[1680,-574],[1827,-574]],66);
  airfieldRoad([[-215,-713],[597,-713],[676,-800],[676,-889]],49);
  airfieldRoad([[-191,-530],[548,-530],[710,-410],[918,-410]],48);
  airfieldRoad([[503,-710],[503,-410],[595,-311],[918,-311]],48);
  airfieldRoad([[920,-564],[1110,-480],[1737,-480],[1800,-574]],49);
  airfieldRoad([[1260,-684],[1000,-684],[920,-612]],48);
  airfieldRoad([[1050,-892],[1050,-686],[1110,-621],[1730,-621]],48);
  // Canal at the south frontage, with two connected deck crossings.
  // The same bank profiles drive the water mesh, minimap and terrain depression.
  const airfieldBanks = [
    [[-342,-268,5],[-285,-200,22],[-211,-152,24],[-142,-102,18],[-55,-78,25],
     [53,-91,17],[139,-87,21],[255,-67,16],[345,-80,21],[433,-96,15],[553,-74,24],
     [660,-86,19],[767,-69,22],[852,-83,22],[990,-83,22],[1120,-71,20],[1216,-94,17],
     [1310,-81,26],[1432,-70,16],[1494,-83,22],[1615,-83,22],[1680,-67,19],[1822,-79,2]],
    [[-174,-125,4],[-123,-67,14],[-40,-40,7],[46,-42,9],[111,-56,7],[157,-84,4]],
    [[310,-77,4],[359,-48,9],[428,-43,7],[480,-52,10],[542,-75,5]],
  ];
  for (const bank of airfieldBanks) for(let i=1;i<bank.length;i++){
    const [a,b,r]=bank[i-1], [x,y,w]=bank[i];
    AIRFIELD_SURFACES.push({kind:'drain',points:[[a,b-r],[x,y-w],[x,y+w],[a,b+r]],
      bounds:{x0:a,y0:Math.min(b-r,y-w),x1:x,y1:Math.max(b+r,y+w)}});
  }
  for (const x of [920,1550]) {
    airfieldRect('bridge',x-39,-115,x+39,-49);
    airfieldRect('white',x-35,-113,x-32,-51);
    airfieldRect('white',x+32,-113,x+35,-51);
  }
  airfieldRect('apron',332,-1830,1675,-1366);
  airfieldRect('apron',-223,-1872,250,-1380);
  airfieldRect('apron',1116,-833,1748,-532);
  airfieldRect('apron',1068,-448,1710,-262);
  airfieldRect('apron',601,-700,970,-553);
  airfieldRect('runway',-279,-1231,1824,-1007);
  for (const y of [-1213,-1025]) airfieldRect('white',-261,y-2,1806,y+2);
  for (let x=-190;x<1740;x+=105) airfieldRect('white',x,-1122,x+48,-1116);
  for (const x of [-245,1716]) {
    for (let j=0;j<10;j++) airfieldRect('white',x,-1204+j*17,x+49,-1197+j*17);
    airfieldRect('white',x+62,-1186,x+96,-1179);
    airfieldRect('white',x+62,-1062,x+96,-1055);
  }
  for (const x of [30,466,913,1306,1580]) {
    for (const y of [-1182,-1056]) airfieldRect('white',x,y,x+48,y+5);
  }
  for (const x of [27,287,755,1150,1488,1688]) {
    const north=[[x-39,-1344],[x,-1301],[x,-1233]];
    const south=[[x,-1006],[x,-939],[x+39,-890]];
    airfieldRoad(north,58); airfieldRoad(south,58);
    airfieldStrip('yellow',north,4); airfieldStrip('yellow',south,4);
  }
  airfieldStrip('yellow',[[342,-1396],[1660,-1396]],4);
  // Turning arcs and bay outlines are rendered in the existing paint batches.
  const arc=(kind,x,y,rx,ry,start,end,width=2)=>{
    const points=Array.from({length:17},(_,i)=>{
      const a=start+(end-start)*i/16;
      return [x+rx*Math.cos(a),y+ry*Math.sin(a)];
    });
    airfieldStrip(kind,points,width);
  };
  for (const x of [411,644,877,1110,1343,1576]) {
    arc('yellow',x,-1491,94,91,0,Math.PI);
    for (const edge of [x-94,x+94]) airfieldRect('yellow',edge-1,-1564,edge+1,-1491);
  }
  for (const y of [-1344,-890]) {
    for (const x of [-226,83,349,607,904,1190,1470,1720]) airfieldRect('yellow',x,y-1,x+106,y+1);
  }
  for(const [x,y] of [[430,-636],[430,-588]]) arc('white',x,y,13,13,0,Math.PI*2,1.25);
  arc('white',430,-612,8,8,0,Math.PI*2,1.25);
  for (let i=0;i<6;i++) {
    const x=411+i*233;
    airfieldStrip('yellow',[[x,-1396],[x,-1478],[x-32,-1510]],4);
    airfieldRect('yellow',x-38,-1514,x+18,-1510);
  }
  for (const x of [1194,1373,1555]) for (const y of [-772,-581]) {
    const ring=Array.from({length:25},(_,i)=>{
      const a=i*Math.PI/12; return [x+51*Math.cos(a),y+51*Math.sin(a)];
    });
    airfieldStrip('yellow',ring,4.0);
    airfieldRect('yellow',x-20,y-27,x-15,y+27);
    airfieldRect('yellow',x+15,y-27,x+20,y+27);
    airfieldRect('yellow',x-20,y-2,x+20,y+2);
  }
  airfieldRect('court',384,-676,475,-551);
  for (const x of [390,469]) airfieldRect('white',x-1,-670,x+1,-555);
  for (const y of [-669,-612,-557]) airfieldRect('white',391,y-1,468,y+1);
  for (let i=0;i<12;i++) {
    const x=1105+i*45;
    airfieldRect('yellow',x,-411,x+2,-353);
    airfieldRect('yellow',x,-344,x+2,-286);
  }

  const SOVIET_AREA = Object.freeze({x0:-4224,x1:-3200,y0:-3200,y1:-2176});
  function sovietContains(x,y,m=0){const a=SOVIET_AREA;return x>=a.x0-m&&x<=a.x1+m&&y>=a.y0-m&&y<=a.y1+m;}
  airfieldRect('apron',-4090,-3020,-3320,-2330);
  airfieldRect('yellow',-3900,-2673,-3524,-2669);
  airfieldRect('yellow',-3900,-2902,-3524,-2898);
  function airfieldContains(x,y) {
    if(sovietContains(x,y))return true;
    let inside=false;
    for (let i=0,j=AIRFIELD_PERIMETER.length-1;i<AIRFIELD_PERIMETER.length;j=i++) {
      const [ax,ay]=AIRFIELD_PERIMETER[i], [bx,by]=AIRFIELD_PERIMETER[j];
      if ((ay>y)!==(by>y) && x<(bx-ax)*(y-ay)/(by-ay)+ax) inside=!inside;
    }
    return inside;
  }
  function airfieldSurfaceAt(x,y,margin=0) {
    if (!sovietContains(x,y,margin) && (x<MILITARY_AREA.x0-margin||x>MILITARY_AREA.x1+margin||
        y<MILITARY_AREA.y0-margin||y>20+margin)) return false;
    return AIRFIELD_SURFACES.some(({kind,bounds:b,points})=>{
      if (kind==='white'||kind==='yellow'||x<b.x0-margin||x>b.x1+margin||y<b.y0-margin||y>b.y1+margin) return false;
      for (let i=0;i<points.length;i++) {
        const [ax,ay]=points[i], [bx,by]=points[(i+1)%points.length];
        if ((bx-ax)*(y-ay)-(by-ay)*(x-ax)<-margin*Math.hypot(bx-ax,by-ay)) return false;
      }
      return true;
    });
  }
  function airfieldGrade(x,y) {
    const {x0,x1,y0,y1}=sovietContains(x,y,40)?SOVIET_AREA:MILITARY_AREA;
    return Math.max(0,Math.min(1,(x-x0+36)/70,(x1-x+36)/70,(y-y0+36)/70,(y1-y+92)/86));
  }
  function airfieldCanalDepth(x,y) {
    if (x<-342||x>1822||y<-292||y>-22) return 0;
    let bank=0;
    for (const profile of airfieldBanks) for (let i=1;i<profile.length;i++) {
      const [a,b,r]=profile[i-1], [end,c,w]=profile[i];
      if (x<a||x>end) continue;
      const t=(x-a)/(end-a);
      const edge=Math.abs(y-b-(c-b)*t)-(r+(w-r)*t);
      bank=Math.max(bank,Math.min(1,1-edge/13));
      break;
    }
    const approaches=Math.max(0,Math.min(1,(Math.abs(x-920)-39)/13,(Math.abs(x-1550)-39)/13));
    return 14*bank*approaches;
  }
  const AIRFIELD_FEATURES = [];
  function airfieldMember(id,asset,x,y,w,h,extra={}) {
    AIRFIELD_FEATURES.push({id,asset,x,y,span:[w,h],...extra});
  }
  const airfieldNew = (id,asset,x,y,w,h,extra={}) =>
    airfieldMember(id,AIRFIELD_ASSET_PREFIX+asset,x,y,w,h,extra);
  for (const [i,x] of [496,793,1090].entries()) {
    airfieldNew('airfield-hangar-'+i,'hangar',x,-1699,14,12,{wallShell:true});
  }
  airfieldNew('airfield-east-maintenance','maintenance',1525,-1693,17,11,{wallShell:true});
  airfieldNew('airfield-tower','tower',902,-792,5.3,5.2,{blocked:true});
  airfieldNew('airfield-radome','radome',1018,-1973,7.4,7.4,{blocked:true});
  airfieldNew('airfield-dish-west','dish',1260,-1983,5.8,5.8,{blocked:true,angle:.23});
  airfieldNew('airfield-dish-east','dish',1369,-1954,5.8,5.8,{blocked:true,angle:-.35});
  airfieldNew('airfield-mast-north','mast',1494,-1924,2.6,2.6,{blocked:true});
  airfieldNew('airfield-mast-south','mast',615,-773,2.6,2.6,{blocked:true});
  airfieldNew('airfield-tank-west','fuel',-133,-1733,6.1,6.1,{blocked:true});
  airfieldNew('airfield-tank-east','fuel',-23,-1733,6.1,6.1,{blocked:true});
  airfieldMember('military-command','expedition-b03',750,-681,10,8.7,{scale:1.42,blocked:true});
  airfieldMember('military-armory','expedition-b02',1186,-332,12,6.2,{scale:2.15,blocked:true});
  airfieldMember('military-guard-post',AIRFIELD_ASSET_PREFIX+'gatehouse',837,-215,3.4,3.1,{station:true,blocked:true});
  airfieldMember('military-arch','expedition-arch',773,-169,3.45,.58,{passable:true});
  airfieldMember('airfield-guard-two',AIRFIELD_ASSET_PREFIX+'gatehouse',1635,-195,3.4,3.1,{blocked:true});
  airfieldMember('military-bay-a','expedition-parking-bay',1323,-320,1.71,3.09,{passable:true,assembly:"bay-a"});
  airfieldMember('military-bay-b','expedition-parking-bay',1425,-320,1.71,3.09,{passable:true,assembly:"bay-b"});
  airfieldMember('military-humvee','expedition-humvee-hy3d',1323,-320,2.56,4.93,{assembly:"bay-a"});
  airfieldMember('military-hstvl','expedition-hstvl-hy3d',1425,-320,2.58,6.9,{assembly:"bay-b"});
  airfieldMember('military-patrol-a','expedition-npc-patrol',853,-264,.92,.4,{blocked:true,faction:'ally'});
  airfieldMember('military-patrol-b','expedition-npc-patrol',764,-774,.92,.4,{blocked:true,faction:'ally'});
  airfieldMember('military-sign-a','expedition-marker',817,-154,.8,.55,{blocked:true});
  airfieldMember('airfield-apache-a','apache',1555,-772,9.5,10.4,{angle:Math.PI});
  airfieldMember('airfield-apache-b','apache',1555,-581,9.5,10.4,{angle:Math.PI});
  for (const [i,x] of [411,644,877,1110,1343,1576].entries()) {
    airfieldNew('airfield-aircraft-'+i,'aircraft',x,-1495,9.9,11.2,{angle:Math.PI,blocked:true});
    if(i===5) airfieldMember('airfield-f35','expedition-airfield-f35',1220,-715,15.7,12.43,{angle:Math.PI/2,blocked:true,fallback:'expedition-airfield-aircraft'});
  }
  for (const [i,[x,y]] of [[-88,-631],[113,-631],[285,-631],[-88,-462],[113,-462],[285,-462],[-95,-342],[101,-342],[309,-339]].entries()) {
    airfieldNew('airfield-barracks-'+i,'barracks',x,y,9.42,5.67,{angle:i===8?Math.PI/2:0,blocked:true});
  }
  for (const [i,[x,y]] of [[85,-1531],[196,-1694],[54,-1956],[475,-1950],[673,-1969],[1644,-1910],[1769,-1515],[1674,-324],[1471,-212],[615,-341]].entries()) {
    airfieldNew('airfield-service-'+i,'service',x,y,7.02,5.58,{angle:i%2?Math.PI/2:0,blocked:true});
  }
  for (const [i,[x,y]] of [[104,-1616],[0,-1510],[1608,-410],[1704,-426],[1484,-368],[1134,-407],[1700,-1603],[1308,-1760],[344,-1764]].entries()) {
    airfieldNew('airfield-cargo-'+i,'cargo',x,y,3.1,2.2,{angle:i%2?Math.PI/2:0,blocked:true});
  }
  for (const [i,[x,y]] of [[-146,-1602],[-82,-1463],[172,-1435],[430,-340],[576,-586],[1101,-192],[1742,-699]].entries()) {
    airfieldNew('airfield-workshop-'+i,'service',x,y,7.02,5.58,{angle:i===6?Math.PI/2:0,blocked:true});
  }
  for(const [i,[x,y]] of [[-174,-1817],[-97,-1817],[-40,-1600],[36,-1659],[113,-1802],[197,-1802],
     [-186,-1466],[-169,-1409],[43,-1440],[165,-1520],[785,-1915],[1261,-1702],[1336,-1814],
     [1182,-407],[1244,-407],[1324,-410],[1390,-412],[1484,-307],[1530,-411],[1573,-317]].entries()){
    airfieldNew('airfield-pallet-'+i,'cargo',x,y,3.1,2.2,{blocked:true});
  }
  for (const [i,[x,y]] of AIRFIELD_PERIMETER.entries()) {
    const [ex,ey]=AIRFIELD_PERIMETER[(i+1)%AIRFIELD_PERIMETER.length];
    const length=Math.hypot(ex-x,ey-y), angle=Math.atan2(ey-y,ex-x);
    const ranges=y===-128&&ey===-128?[[x,1598],[1502,968],[872,ex]]:null;
    const sections=ranges?ranges.map(([a,b])=>[a,y,b,y]):[[x,y,ex,ey]];
    let n=0;
    for (const [sx,sy,tx,ty] of sections) {
      const count=Math.ceil(Math.hypot(tx-sx,ty-sy)/140);
      for (let k=0;k<count;k++) {
        const t=(k+.5)/count, segment=Math.hypot(tx-sx,ty-sy)/count;
        airfieldNew('airfield-wall-'+i+'-'+n++,'wall',sx+(tx-sx)*t,sy+(ty-sy)*t,segment/15,.88,
          {angle,blocked:true,assembly:"perimeter",stretch:segment/15/8});
      }
    }
    airfieldNew('airfield-perimeter-tower-'+i,'guard-tower',x,y,3.7,3.7,{angle,blocked:true,assembly:"perimeter"});
    if(length>1200 && y!==-128) {
      airfieldNew('airfield-perimeter-watch-'+i,'guard-tower',(x+ex)/2,(y+ey)/2,3.7,3.7,{angle,blocked:true,assembly:"perimeter"});
    }
  }
  for (const x of [872,968,1502,1598]) {
    airfieldNew('airfield-gate-pier-'+x,'guard-tower',x,-128,2,2,{scale:.55,blocked:true,assembly:"perimeter"});
  }

  function militaryAirfieldLayout(seed,region) {
    const members=region.members.map(item=>{
      const {x,y,span:[w,h]}=item;
      const point=chunkOf(x,y);
      return {...item, span:{w,h}, z:round2(terrainHeight(x,y,seed)), cover:item.blocked?{w,h}:null,
        box:{w:w*15,h:h*15}, radius:Math.hypot(w,h)*7.5,
        chunk:chunkKey(point.cx,point.cy)};
    });
    const crates=[[1068,-505],[-156,-530]].map(([x,y],i)=>({
      id:'military-crate-'+(i+1),x,y,name:'军事基地物资箱',chunk:chunkKey(chunkCoord(x),chunkCoord(y)),
    }));
    const station=members.find(item=>item.station);
    return {id:region.id,name:region.name,biome:region.biome,chunk:region.chunk,area:MILITARY_AREA,members,crates,missing:[],
      station:{id:'military-station',x:station.x,y:station.y,asset:station.asset,name:region.name}};
  }


  const OUTER_REGIONS = Object.freeze([
    {
      id: 'rural', name: '农村', biome: 'grassland', chunk: [-2, 2], crates: 2,
      members: [
        // cover=碰撞盒（米），span=模型实际占地（米，仅用于落点间距与地形整平），scale=把模型放大到碰撞盒。
        { id: 'rural-farmhouse-a', asset: 'expedition-b07', scale: 1.4, cover: [7.0, 5.2], far: true },
        { id: 'rural-farmhouse-b', asset: 'expedition-b03', scale: 1.6, cover: [8.0, 6.5], far: true },
        { id: 'rural-greenhouse', asset: 'expedition-community-greenhouse', cover: [4.74, 6.11], far: true },
        { id: 'rural-orchard-a', asset: 'expedition-orchard-tree', cover: [0.9, 0.9], span: [5.4, 5.4] },
        { id: 'rural-orchard-b', asset: 'expedition-orchard-tree', cover: [0.9, 0.9], span: [5.4, 5.4] },
        { id: 'rural-orchard-c', asset: 'expedition-orchard-tree', cover: [0.9, 0.9], span: [5.4, 5.4] },
        { id: 'rural-board', asset: 'expedition-board', cover: [1.96, 0.38], station: true },
        { id: 'rural-villager-a', asset: 'expedition-npc-resident', cover: [0.92, 0.4] },
        { id: 'rural-villager-b', asset: 'expedition-npc-resident', cover: [0.92, 0.4] },
      ],
    },
    {
      id: 'city', name: '城市', biome: 'grassland', chunk: [13, 2], crates: 2,
      members: [
        { id: 'city-tower-a', asset: 'expedition-citytower', cover: [7.08, 7.08], far: true },
        { id: 'city-tower-b', asset: 'expedition-citytower', cover: [7.08, 7.08], far: true },
        { id: 'city-apartment-a', asset: 'expedition-b06', scale: 2.0, cover: [10.0, 5.4], far: true },
        { id: 'city-apartment-b', asset: 'expedition-b06', scale: 2.0, cover: [10.0, 5.4], far: true },
        { id: 'city-office', asset: 'expedition-cityoffice', cover: [4.86, 6.0], far: true },
        { id: 'city-shop-a', asset: 'expedition-cityshop', cover: [4.10, 4.36] },
        { id: 'city-shop-b', asset: 'expedition-cityshop', cover: [4.10, 4.36] },
        // 混元警车（sidecar 包内已有）：2.13×1.62×4.90m，碰撞盒按真实包围盒给。
        { id: 'city-police-post', asset: 'expedition-police-hy3d', cover: [2.13, 4.90], station: true },
        { id: 'city-patrol-a', asset: 'expedition-npc-patrol', cover: [0.92, 0.4] },
        { id: 'city-citizen-a', asset: 'expedition-npc-resident', cover: [0.92, 0.4] },
        { id: 'city-citizen-b', asset: 'expedition-npc', cover: [0.92, 0.4] },
        { id: 'city-sign-a', asset: 'expedition-marker', cover: [0.8, 0.55] },
      ],
    },
    {
      id: 'factory', name: '工厂', biome: 'wilds', chunk: [11, 7], crates: 2,
      members: [
        { id: 'factory-workshop', asset: 'expedition-factory', cover: [5.51, 3.58], far: true },
        { id: 'factory-warehouse', asset: 'expedition-b02', scale: 2.4, cover: [12.0, 3.7], far: true },
        // 碎石件原点比底面高 0.06 模型米：lift 按「模型本地米」给，放大 8 倍后正好贴地。
        { id: 'factory-yard-a', asset: 'expedition-debris-chunk', scale: 8, lift: 0.06, cover: [1.2, 1.2], far: true },
        { id: 'factory-yard-b', asset: 'expedition-debris-chunk', scale: 8, lift: 0.06, cover: [1.2, 1.2], far: true },
        { id: 'factory-yard-c', asset: 'expedition-debris-chunk', scale: 8, lift: 0.06, cover: [1.2, 1.2], far: true },
        { id: 'factory-bench', asset: 'expedition-workbench', cover: [1.85, 0.86], station: true },
        { id: 'factory-board', asset: 'expedition-board', cover: [1.96, 0.38] },
        { id: 'factory-truck', asset: 'expedition-yard-service-truck', cover: [2.72, 5.27] },
      ],
    },
    {
      id: 'military', name: '军事基地', biome: 'wilds', chunk: [3, -2], crates: 2,
      members: AIRFIELD_FEATURES,
    },
    {
      id:'military-soviet',name:'苏军军事基地',biome:'wilds',chunk:[-15,-11],crates:0,
      members:[
        {id:'soviet-gate',asset:'expedition-airfield-gatehouse',cover:[4.0,4.0],station:true},
        {id:'soviet-su35',asset:'expedition-airfield-su35',fallback:'expedition-airfield-aircraft',cover:[21.9,18.86]},
        {id:'soviet-hangar',asset:'expedition-airfield-hangar',cover:[14,12]},
        {id:'soviet-radar',asset:'expedition-airfield-dish',cover:[5.0,5.0],far:true},
        {id:'soviet-barracks',asset:'expedition-airfield-barracks',cover:[9.42,5.67]},
        {id:'soviet-depot',asset:'expedition-airfield-service',cover:[7.02,5.58]},
        {id:'soviet-watch',asset:'expedition-airfield-guard-tower',cover:[3.7,3.7],far:true},
        {id:'soviet-patrol-a',asset:'expedition-npc-patrol',faction:'enemy',span:[.92,.4]},
        {id:'soviet-patrol-b',asset:'expedition-npc-patrol',faction:'enemy',span:[.92,.4],far:true},
      ],
    },
    {
      id: 'wasteland', name: '荒野区', biome: 'wilds', chunk: [18, 3], crates: 2,
      members: [
        { id: 'wasteland-shelter', asset: 'expedition-trail-shelter', scale: 1.4, cover: [6.0, 4.1], station: true },
        { id: 'wasteland-scree-a', asset: 'expedition-debris-chunk', scale: 8, lift: 0.06, cover: [1.2, 1.2], far: true },
        { id: 'wasteland-scree-b', asset: 'expedition-debris-chunk', scale: 8, lift: 0.06, cover: [1.2, 1.2], far: true },
        { id: 'wasteland-scree-c', asset: 'expedition-debris-chunk', scale: 8, lift: 0.06, cover: [1.2, 1.2], far: true },
        { id: 'wasteland-scree-d', asset: 'expedition-debris-chunk', scale: 8, lift: 0.06, cover: [1.2, 1.2], far: true },
        { id: 'wasteland-wreck', asset: 'expedition-truck', cover: [2.78, 5.40], far: true },
        { id: 'wasteland-water-tower', asset: 'expedition-water-tower', cover: [3.5, 3.2], far: true },
        { id: 'wasteland-marker', asset: 'expedition-marker', cover: [0.8, 0.55] },
      ],
    },
    {
      id: 'infected', name: '感染区', biome: 'wilds', chunk: [15, -2], crates: 2,
      members: [
        { id: 'infected-house-a', asset: 'expedition-b07', scale: 1.4, cover: [7.0, 5.2], far: true },
        { id: 'infected-house-b', asset: 'expedition-b07', scale: 1.4, cover: [7.0, 5.2], far: true },
        { id: 'infected-sign-a', asset: 'expedition-board', cover: [1.96, 0.38], station: true },
        { id: 'infected-sign-b', asset: 'expedition-board', cover: [1.96, 0.38] },
        { id: 'infected-unit-a', asset: 'expedition-infected', scale: 1.0, cover: [1.0, 0.4] },
        { id: 'infected-unit-b', asset: 'expedition-infected', scale: 1.0, cover: [1.0, 0.4] },
        { id: 'infected-unit-c', asset: 'expedition-infected', scale: 1.0, cover: [1.0, 0.4] },
        { id: 'infected-return', asset: 'expedition-return-marker', cover: [1.04, 0.46] },
      ],
    },
  ]);
  const OUTER_AUTHORED_IDS = Object.freeze(OUTER_REGIONS.flatMap(region => [
    `${region.id}-station`,
    ...Array.from({ length: region.crates || 0 }, (unused, index) => `${region.id}-crate-${index + 1}`),
  ]));
  function isOuterAuthoredId(id) { return OUTER_AUTHORED_IDS.includes(String(id)); }
  function regionAtChunk(cx, cy) {
    const region = OUTER_REGIONS.find(item => item.chunk[0] === cx && item.chunk[1] === cy);
    return region ? region.id : null;
  }
  // 地区落点：一个地区占 3×3 区块（避开核心图与外圈河道），以交互站为中心聚落，
  // 落点必须满足「不压路、不互相重叠、都在区块内」，保证每处都能实际走到。
  function regionArea(region) {
    return DISTRICT_BOUNDS[region.id]||anchorArea(region);
  }
  function anchorArea(region) {
    if (region.id === 'military') return MILITARY_AREA;
    if (region.id === 'military-soviet') return SOVIET_AREA;
    const [cx, cy] = region.chunk;
    return {
      x0: (cx - 1) * CHUNK_SIZE, y0: (cy - 1) * CHUNK_SIZE,
      x1: (cx + 2) * CHUNK_SIZE, y1: (cy + 2) * CHUNK_SIZE,
    };
  }
  function regionLayout(seed, regionId) {
    const region = OUTER_REGIONS.find(item => item.id === regionId);
    if (!region) return null;
    if (region.id === 'military') return militaryAirfieldLayout(seed,region);
    if (region.id === 'military-soviet') {
      const points=[[-3712,-2290],[-3712,-2792],[-3712,-3050],[-4030,-3070],[-4020,-2750],[-3380,-2800],[-3420,-2365],[-3850,-2420],[-3540,-2420]];
      const members=region.members.map((m,i)=>{const [x,y]=points[i];const [w,h]=m.span||m.cover;return {...m,x,y,z:round2(terrainHeight(x,y,seed)),angle:0,span:{w,h},cover:m.cover?{w,h}:null,box:{w:w*15,h:h*15},radius:Math.hypot(w,h)*7.5,chunk:chunkKey(chunkCoord(x),chunkCoord(y))};});
      const crates=[];
      const gate=members[0];return {id:region.id,name:region.name,biome:region.biome,chunk:region.chunk,area:SOVIET_AREA,members,crates,missing:[],station:{id:'military-soviet-station',x:gate.x,y:gate.y,asset:gate.asset,name:region.name}};
    }
    const area = anchorArea(region);
    const center = { x: region.chunk[0] * CHUNK_SIZE + CHUNK_SIZE / 2, y: region.chunk[1] * CHUNK_SIZE + CHUNK_SIZE / 2 };
    const roads = [];
    for (let cy = region.chunk[1] - 1; cy <= region.chunk[1] + 1; cy++) {
      for (let cx = region.chunk[0] - 1; cx <= region.chunk[0] + 1; cx++) {
        const chunk = generateChunk(seed, cx, cy);
        roads.push(chunk.roads.horizontal, chunk.roads.vertical);
      }
    }
    const slots = [];
    for (let x = area.x0 + 14; x <= area.x1 - 14; x += 26) {
      for (let y = area.y0 + 14; y <= area.y1 - 14; y += 26) {
        let clear = Infinity;
        for (const road of roads) clear = Math.min(clear, segmentDistance(x, y, road));
        if (clear < 56) continue;
        slots.push({ x: round2(x), y: round2(y), clear: round2(clear), used: false });
      }
    }
    const placed = [];
    // 已占位列表同时包含地区成员与物资箱：物资箱只进 pickups，不算地区成员（否则 3D 层会去找不存在的资产）。
    const occupied = [];
    const missing = [];
    // span=落点间距与地形整平用的模型占地（米），cover=真正参与玩法的碰撞盒（米）。
    // 没有 span 时按 cover 算；果树这类「冠幅大、树干小」的成员用 span 防止树冠互相穿插。
    const spanHalf = member => { const span = member.span || member.cover; return span ? Math.min(span[0], span[1]) * 15 / 2 : 8; };
    const coverHalf = member => (member.cover ? Math.min(member.cover[0], member.cover[1]) * 15 / 2 : 0);
    // 落点用长方体判距：长条形建筑（仓库 12×3.7m）只按短边算圆会让两栋楼互相穿插、压到路面。
    const boxOf = member => { const span = member.span || member.cover || [1.2, 1.2]; return { w: span[0] * 15, h: span[1] * 15 }; };
    // 成员占地边缘到道路中心线的最小净距：外圈路肩半宽 23 + 通行余量。
    // 旧规则按「中心距 ≥ 40 + 短边半径」判，长条建筑朝向路时两端会直接压到路面。
    const ROAD_CLEAR = 46;
    const fits = (slot, box, roadNeed, margin) => {
      if (slot.used) return false;
      if (boxRoadDistance(box, slot.x, slot.y, roads) < roadNeed) return false;
      return !occupied.some(item =>
        Math.abs(item.x - slot.x) < (item.box.w + box.w) / 2 + margin &&
        Math.abs(item.y - slot.y) < (item.box.h + box.h) / 2 + margin);
    };
    const take = (member, anchor, shrink, asCrate = false) => {
      const box = boxOf(member);
      const radius = round2(spanHalf(member) * 1.15 * shrink);
      const roadNeed = ROAD_CLEAR * shrink;
      let best = null;
      let bestScore = Infinity;
      for (const slot of slots) {
        if (!fits(slot, box, roadNeed, 14 * shrink)) continue;
        const distance = Math.hypot(slot.x - anchor.x, slot.y - anchor.y);
        const score = member.far ? distance - slot.clear * 0.6 : distance + slot.clear * 0.35;
        if (score < bestScore) { bestScore = score; best = slot; }
      }
      if (!best) return null;
      best.used = true;
      const item = {
        id: member.id, asset: member.asset, fallback: member.fallback || null, procedural: member.procedural || null,
        role: member.role || 'prop', ...(member.faction ? {faction:member.faction} : {}),
        x: best.x, y: best.y, angle: 0, scale: member.scale || 1, lift: member.lift || 0,
        radius, coverRadius: member.cover ? round2(coverHalf(member) * 1.15) : 0,
        span: member.span ? { w: member.span[0], h: member.span[1] } : null,
        box, clear: best.clear, roadClear: round2(boxRoadDistance(box, best.x, best.y, roads)), station: Boolean(member.station),
        cover: member.cover ? { w: member.cover[0], h: member.cover[1] } : null,
        passable: Boolean(member.passable),
        pillars: member.pillars ? member.pillars.map(pillar => ({ dx: pillar[0], w: pillar[1], h: pillar[2] })) : null,
        z: round2(terrainHeight(best.x, best.y, seed)),
      };
      const point = chunkOf(best.x, best.y);
      item.chunk = chunkKey(point.cx, point.cy);
      occupied.push(item);
      if (!asCrate) placed.push(item);
      return item;
    };
    const stationMember = region.members.find(member => member.station) || region.members[0];
    const stationItem = take(stationMember, center, 1);
    if (!stationItem) missing.push(stationMember.id);
    const anchor = stationItem ? { x: stationItem.x, y: stationItem.y } : center;
    for (const member of region.members) {
      if (member === stationMember) continue;
      if (!take(member, anchor, 1) && !take(member, anchor, 0.7)) missing.push(member.id);
    }
    const crates = [];
    for (let index = 0; index < (region.crates || 0); index++) {
      const id = `${region.id}-crate-${index + 1}`;
      const item = take({ id, cover: [1.2, 1.2] }, anchor, 1, true);
      if (!item) { missing.push(id); continue; }
      crates.push({ id, x: item.x, y: item.y, name: `${region.name}物资箱`, chunk: item.chunk });
    }
    neighborhood(seed,region,placed,occupied);
    extendDistrict(seed,region.id,placed,occupied);
    return {
      id: region.id, name: region.name, biome: region.biome, chunk: region.chunk, area:regionArea(region),
      members: placed, crates, missing,
      station: stationItem
        ? { id: `${region.id}-station`, x: stationItem.x, y: stationItem.y, asset: stationItem.asset, name: region.name }
        : null,
    };
  }
  // 复用最近一次布局。小镇南街只参与流式索引，不重复创建核心区站点。
  let latestLayout;
  function streamLayouts(seed){
    if(latestLayout?.seed!==(seed>>>0)){
      const regions=OUTER_REGIONS.map(region=>regionLayout(seed,region.id));
      const south={id:'town',name:'小镇',area:EXTENSIONS.town,members:[],crates:[]};
      extendDistrict(seed,'town',south.members,[]);
      latestLayout={seed:seed>>>0,regions,south,all:[...regions,south]};
    }
    return latestLayout;
  }
  function townExtension(seed){return streamLayouts(seed).south;}
  function outerRegionLayouts(seed){return streamLayouts(seed).regions;}
  const regionIndexCache = new Map();
  function outerRegionIndex(seed) {
    const cacheKey = seed >>> 0;
    if (regionIndexCache.has(cacheKey)) return regionIndexCache.get(cacheKey);
    const index = new Map();
    for (const layout of streamLayouts(seed).all) {
      for (const member of layout.members) {
        if (!index.has(member.chunk)) index.set(member.chunk, []);
        index.get(member.chunk).push({ ...member, region: layout.id, regionName: layout.name });
      }
    }
    if(regionIndexCache.size>=2)regionIndexCache.clear();
    regionIndexCache.set(cacheKey, index);
    return index;
  }
  // 全部外围地区的占位表（成员 + 物资箱），带长方体占地。
  // 外圈装饰件避让、3D 层道具避让都用它：地区占 3×3 区块，只查本区块会漏掉落在相邻区块的成员。
  const occupancyCache = new Map();
  function outerOccupancy(seed) {
    const cacheKey = seed >>> 0;
    if (occupancyCache.has(cacheKey)) return occupancyCache.get(cacheKey);
    const list = [];
    for (const layout of streamLayouts(seed).all) {
      for (const member of layout.members) {
        list.push({ id: member.id, kind: 'member', region: layout.id, x: member.x, y: member.y, box: member.box, radius: member.radius });
      }
      for (const crate of layout.crates) {
        list.push({ id: crate.id, kind: 'crate', region: layout.id, x: crate.x, y: crate.y, box: { w: 18, h: 18 }, radius: 9 });
      }
    }
    if(occupancyCache.size>=2)occupancyCache.clear();
    occupancyCache.set(cacheKey, list);
    return list;
  }

  const SETTLEMENT_MACRO = 6 * CHUNK_SIZE;
  const SETTLEMENT_PAD = 120;
  const RARE_SETTLEMENT_MACRO = 3 * SETTLEMENT_MACRO;
  const settlementCache = new Map();
  const byMacro = (x) => Math.floor(x / SETTLEMENT_MACRO);
  const overlaps = (a,b,pad=0) => a.x0 < b.x1+pad && a.x1 > b.x0-pad && a.y0 < b.y1+pad && a.y1 > b.y0-pad;
  function settlementKind(random) {
    const v=random(); return v<.54?'village':v<.85?'town':v<.95?'city':'base';
  }
  function generatedSettlement(seed,mx,my,rare=false) {
    seed>>>=0;
    const templates=global.ExpeditionSettlementContent?.templates;
    if(!templates||rare&&!global.ExpeditionRareCityPrototype)return null;
    const id=(rare?'os3:':'os2:')+seed+':'+chunkKey(mx,my);
    if(settlementCache.has(id))return settlementCache.get(id);
    const random=mulberry32(hashParts(['settlement-v1',seed,mx,my]));
    const kind=rare?'city':settlementKind(random),template=rare?global.ExpeditionRareCityPrototype:templates[kind];
    const infected=random()<.30;
    const radius=template?.radius, halfW=template?.halfWidth||radius, halfH=template?.halfHeight||radius;
    const grid=rare?RARE_SETTLEMENT_MACRO:SETTLEMENT_MACRO;
    let result=null;
    if(Number.isFinite(radius)&&radius>0&&radius<=(rare?1600:600)&&random()<(rare?.16:.82)){
      const heightGrid=new Map(),biomeGrid=new Map();
      const hgrid=(ix,iy)=>{
        const key=chunkKey(ix,iy);let v=heightGrid.get(key);
        if(v===undefined){v=gridValue(seed,ix,iy);heightGrid.set(key,v);}return v;
      };
      const baseHeight=(x,y)=>{
        const gx=x/TERRAIN_GRID,gy=y/TERRAIN_GRID,x0=Math.floor(gx),y0=Math.floor(gy);
        const sx=smooth(gx-x0),sy=smooth(gy-y0);
        return round2(lerp(lerp(hgrid(x0,y0),hgrid(x0+1,y0),sx),lerp(hgrid(x0,y0+1),hgrid(x0+1,y0+1),sx),sy)*TERRAIN_HEIGHT);
      };
      const baseBiome=(cx,cy)=>{
        const key=chunkKey(cx,cy);let v=biomeGrid.get(key);
        if(v===undefined){v=biomeV2At(seed,cx,cy);biomeGrid.set(key,v);}return v;
      };
      const keep=[{x0:0,y0:0,x1:CORE_MAP.w,y1:CORE_MAP.h},EXTENSIONS.town,...OUTER_REGIONS.map(regionArea)];
      const meadow=({1:[-3582,63408],7:[-78590,86416],20261205:[-45822,54160]})[seed];
      if(meadow)keep.push({x0:meadow[0]-780,x1:meadow[0]+780,y0:meadow[1]-780,y1:meadow[1]+780});
      if(!rare){
        const parent=generatedSettlement(seed,Math.floor(mx/3),Math.floor(my/3),true);
        if(parent)keep.push(parent.area);
      }
      const marginX=halfW+SETTLEMENT_PAD,marginY=halfH+SETTLEMENT_PAD;
      for(let i=0;i<(rare?56:32);i++){
        const x=Math.round(mx*grid+marginX+(grid-2*marginX)*random()),y=Math.round(my*grid+marginY+(grid-2*marginY)*random());
        const area={x0:x-halfW,y0:y-halfH,x1:x+halfW,y1:y+halfH};
        if(keep.some(rect=>overlaps(area,rect,160)))continue;
        if(area.x0<OUTER_RIVER.x1+100&&area.x1>OUTER_RIVER.x0-100)continue;
        let dry=true;
        for(let cy=chunkCoord(area.y0);cy<=chunkCoord(area.y1)&&dry;cy++)
          for(let cx=chunkCoord(area.x0);cx<=chunkCoord(area.x1);cx++)
            if(['wetland','river'].includes(baseBiome(cx,cy))){dry=false;break;}
        if(!dry)continue;
        // Coarse checks of the whole clearing plus exact support footprints for the models.
        let good=true;
        for(let a=-2;a<=2&&good;a++)for(let b=-2;b<=2;b++){
          const px=x+halfW*a/2,py=y+halfH*b/2,z=baseHeight(px,py);
          if(Math.max(Math.abs(z-baseHeight(px+48,py)),Math.abs(z-baseHeight(px,py+48)))>7.0){good=false;break;}
        }
        if(!good)continue;
        const rows=[...template.members,...(infected?template.infectedMarkers||[]:[])];
        for(const m of rows){
          const px=x+m.dx,py=y+m.dy,sx=m.w*7.5,sy=m.h*7.5;
          const points=[[-sx,-sy],[-sx,sy],[sx,-sy],[sx,sy],[0,0]].map(([a,b])=>baseHeight(px+a,py+b));
          if(Math.max(...points)-Math.min(...points)>(rare?16:12)){good=false;break;}
        }
        if(!good)continue;
        const name=(infected?'感染·':'')+(rare?'外围大城市':template.name);
        const chunk=chunkOf(x,y);
        const member=(m,npc=false)=>{
          const px=x+m.dx,py=y+m.dy,p=chunkOf(px,py),w=m.w||.9,h=m.h||.5;
          return {id:id+'/'+m.slot,asset:npc&&infected?'expedition-infected':m.asset,
            x:px,y:py,z:baseHeight(px,py),angle:m.angle||0,scale:m.scale||1,lift:m.lift||0,chunk:chunkKey(p.cx,p.cy),
            cover:m.blocked===false?null:{w,h},box:{w:w*15,h:h*15},radius:Math.hypot(w,h)*7.5,
            part:m.part||null,wallShell:!!m.wallShell,faction:infected?undefined:m.faction,
            generated:true,region:id,regionName:name};
        };
        result={id,kind,variant:infected?'infected':'ordinary',name,macro:[mx,my],area,x,y,
          chunk:[chunk.cx,chunk.cy],members:[...rows.map(m=>member(m)),...template.npcs.map(m=>member(m,true))],
          crates:template.crates.map(m=>({id:id+'/'+m.slot,x:x+m.dx,y:y+m.dy,name:name+'物资箱',region:id})),
          biome:biomeV2At(seed,chunk.cx,chunk.cy),sizeTier:rare?'campaign':'local',
          districts:rare?template.districts:undefined,
          roads:(template.roads||[
            {from:{x:-halfW-40,y:0},to:{x:halfW+40,y:0},width:32},
            {from:{x:0,y:-halfH-40},to:{x:0,y:halfH+40},width:32},
          ]).map(r=>({width:r.width,from:{x:r.from.x+x,y:r.from.y+y},to:{x:r.to.x+x,y:r.to.y+y}}))};
        break;
      }
    }
    if(settlementCache.size>=512)settlementCache.delete(settlementCache.keys().next().value);
    settlementCache.set(id,result); return result;
  }
  function legacySettlementsNear(seed,x,y,distance=0){
    const query={x0:x-distance-1,x1:x+distance+1,y0:y-distance-1,y1:y+distance+1}, out=[];
    for(let my=byMacro(query.y0);my<=byMacro(query.y1);my++)for(let mx=byMacro(query.x0);mx<=byMacro(query.x1);mx++){
      const site=generatedSettlement(seed,mx,my); if(site&&overlaps(query,site.area))out.push(site);
    }
    for(let my=Math.floor(query.y0/RARE_SETTLEMENT_MACRO);my<=Math.floor(query.y1/RARE_SETTLEMENT_MACRO);my++)
      for(let mx=Math.floor(query.x0/RARE_SETTLEMENT_MACRO);mx<=Math.floor(query.x1/RARE_SETTLEMENT_MACRO);mx++){
        const site=generatedSettlement(seed,mx,my,true);if(site&&overlaps(query,site.area))out.push(site);
      }
    return out;
  }
  function legacySettlementById(seed,id){
    const hit=/^os([23]):(\d+):(-?\d+),(-?\d+)(?:\/[a-z0-9-]+)?$/.exec(id);
    return hit&&+hit[2]===(seed>>>0)?generatedSettlement(seed,+hit[3],+hit[4],hit[1]==='3'):null;
  }
  function settlementsNear(seed,x,y,distance=0){
    const legacy=legacySettlementsNear(seed,x,y,distance);
    const q={x0:x-distance-1,x1:x+distance+1,y0:y-distance-1,y1:y+distance+1};
    return legacy.concat(roadPlans.get(seed>>>0)?.typed?.sites.filter(s=>overlaps(q,s.area))||[]);
  }
  const typedSiteId=id=>/^os4:\d+:[a-z]+:(?:ordinary|infected)(?::[a-z0-9-]+)?/.exec(String(id))?.[0];
  function settlementById(seed,id){
    const typed=typedSiteId(id);
    if(typed)return roadPlans.get(seed>>>0)?.typed?.byId.get(typed)||null;
    return legacySettlementById(seed,id);
  }
  function settlementMembersForChunk(seed,cx,cy){
    const key=chunkKey(cx,cy);
    return settlementsNear(seed,(cx+.5)*CHUNK_SIZE,(cy+.5)*CHUNK_SIZE,CHUNK_SIZE/2)
      .flatMap(site=>site.members.filter(m=>m.chunk===key));
  }
  function settlementOccupancy(seed,cx,cy){
    return settlementsNear(seed,(cx+.5)*CHUNK_SIZE,(cy+.5)*CHUNK_SIZE,CHUNK_SIZE/2+230)
      .flatMap(site=>[...site.members,...site.crates.map(c=>({...c,box:{w:18,h:18},radius:9}))]);
  }
  function discoveredSettlements(seed,ids){
    return [...new Set(ids||[])].map(id=>settlementById(seed,id)).filter(Boolean);
  }




  // Roads are planned once per seed in this release's finite serviced region.
  // Mesh/physics/map queries then consume precisely the same clipped geometry.
  const ROAD_GRID=72, ROAD_LIMIT=9216, CONNECTOR_WIDTH=42, ROAD_PAD=CONNECTOR_WIDTH/2+9;
  const roadPlans=new Map();
  function clipConnector(a,b,bounds) {
    let enter=0,leave=1;
    for(const [start,diff,min,max] of [[a.x,b.x-a.x,bounds.x0,bounds.x1],[a.y,b.y-a.y,bounds.y0,bounds.y1]]){
      if(!diff){if(start<min||start>max)return null;continue;}
      const p=(min-start)/diff,q=(max-start)/diff;
      enter=Math.max(enter,Math.min(p,q));leave=Math.min(leave,Math.max(p,q));
      if(leave-enter<1e-9)return null;
    }
    const at=t=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
    return {from:at(enter),to:at(leave),startCap:enter===0,endCap:leave===1};
  }
  function* buildRoadPlan(seed){
    const startTime=global.performance?.now?.()||0;
    const min=-ROAD_LIMIT,max=ROAD_LIMIT,N=Math.floor((max-min)/ROAD_GRID)+1,total=N*N;
    const blocked=new Uint8Array(total),heights=new Float32Array(total),parent=new Int32Array(total),anchorIndex=new Int32Array(total);
    parent.fill(-2);anchorIndex.fill(-1);
    const xOf=k=>min+(k%N)*ROAD_GRID, yOf=k=>min+Math.floor(k/N)*ROAD_GRID;
    const gid=(x,y)=>y*N+x;
    const grid=(v)=>Math.round((v-min)/ROAD_GRID);
    const range=(a,b)=>[Math.max(0,Math.ceil((a-min)/ROAD_GRID)),Math.min(N-1,Math.floor((b-min)/ROAD_GRID))];
    const chunkMin=chunkCoord(min)-5,chunkSpan=chunkCoord(max)-chunkMin+6;
    const keyFor=(x,y)=>(chunkCoord(y)-chunkMin)*chunkSpan+chunkCoord(x)-chunkMin;
    const solid=new Array(chunkSpan*chunkSpan), wet=new Uint8Array(chunkSpan*chunkSpan);
    wet.fill(2);
    const tb=Math.floor(min/TERRAIN_GRID)-3,ts=Math.ceil(max/TERRAIN_GRID)-tb+4;
    const samples=new Float64Array(ts*ts);samples.fill(NaN);
    const sample=(x,y)=>{
      const k=(y-tb)*ts+x-tb;let h=samples[k];
      if(!Number.isFinite(h)){h=gridValue(seed,x,y);samples[k]=h;}return h;
    };
    const height=(x,y)=>{
      const gx=x/TERRAIN_GRID,gy=y/TERRAIN_GRID,ix=Math.floor(gx),iy=Math.floor(gy),a=smooth(gx-ix),b=smooth(gy-iy);
      return round2(lerp(lerp(sample(ix,iy),sample(ix+1,iy),a),lerp(sample(ix,iy+1),sample(ix+1,iy+1),a),b)*TERRAIN_HEIGHT);
    };
    const box=(x0,y0,x1,y1)=>{
      const r={x0,y0,x1,y1};
      for(let cy=chunkCoord(y0);cy<=chunkCoord(y1);cy++)for(let cx=chunkCoord(x0);cx<=chunkCoord(x1);cx++){
        const key=(cy-chunkMin)*chunkSpan+cx-chunkMin;(solid[key]??=[]).push(r);
      }
      const [left,right]=range(x0,x1),[top,bottom]=range(y0,y1);
      for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++)blocked[gid(x,y)]=1;
    };
    // Do not create crossings over the real outer water band or alter existing core routes.
    box(0,0,CORE_MAP.w,CORE_MAP.h);
    box(OUTER_RIVER.x0-ROAD_PAD,min-100,OUTER_RIVER.x1+ROAD_PAD,max+100);
    for(const a of [MILITARY_AREA,SOVIET_AREA])box(a.x0-ROAD_PAD,a.y0-ROAD_PAD,a.x1+ROAD_PAD,a.y1+ROAD_PAD);
    const addFootprint=m=>{
      if(!m.box||m.kind==='crate')return;
      const ca=Math.abs(Math.cos(m.angle||0)),sa=Math.abs(Math.sin(m.angle||0));
      const w=(ca*m.box.w+sa*m.box.h)/2+ROAD_PAD,h=(sa*m.box.w+ca*m.box.h)/2+ROAD_PAD;
      box(m.x-w,m.y-h,m.x+w,m.y+h);
    };
    yield;
    for(const m of outerOccupancy(seed))addFootprint(m);
    yield;
    const sites=[], q=ROAD_LIMIT-4*ROAD_GRID, boxSite={x0:-q,x1:q,y0:-q,y1:q};
    for(const rare of [false,true]){
      const gs=rare?RARE_SETTLEMENT_MACRO:SETTLEMENT_MACRO;
      for(let my=Math.floor(-q/gs);my<=Math.floor(q/gs);my++)for(let mx=Math.floor(-q/gs);mx<=Math.floor(q/gs);mx++){
        const s=generatedSettlement(seed,mx,my,rare);
        if(s&&overlaps(boxSite,s.area)&&s.roads.length)sites.push(s);
        yield;
      }
    }
    for(const s of sites)for(const m of s.members)if(m.cover&&m.box.w*m.box.h>450)addFootprint(m);
    const legacy=({1:[-3582,63408],7:[-78590,86416],20261205:[-45822,54160]})[seed];
    if(legacy&&Math.max(...legacy.map(Math.abs))<=max+1000)box(legacy[0]-780,legacy[1]-780,legacy[0]+780,legacy[1]+780);
    const wetAt=(x,y)=>{
      const k=keyFor(x,y);let v=wet[k];
      if(v===2){v=['river','wetland'].includes(biomeV2At(seed,chunkCoord(x),chunkCoord(y)))?1:0;wet[k]=v;}
      return v===1;
    };
    const clear=(x,y)=>!wetAt(x,y)&&!(solid[keyFor(x,y)]||[]).some(r=>x>=r.x0&&x<=r.x1&&y>=r.y0&&y<=r.y1);
    const intersectsSolid=(a,b)=>{
      for(let cy=chunkCoord(Math.min(a.y,b.y));cy<=chunkCoord(Math.max(a.y,b.y));cy++)
        for(let cx=chunkCoord(Math.min(a.x,b.x));cx<=chunkCoord(Math.max(a.x,b.x));cx++){
          const k=(cy-chunkMin)*chunkSpan+cx-chunkMin;
          if(solid[k]?.some(r=>clipConnector(a,b,r)))return true;
        }
      return false;
    };
    const pass=(a,b)=>{
      if(!clear(a.x,a.y)||!clear(b.x,b.y)||intersectsSolid(a,b))return false;
      const parts=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/18));
      let prev=height(a.x,a.y);
      for(let i=1;i<=parts;i++){
        const x=a.x+(b.x-a.x)*i/parts,y=a.y+(b.y-a.y)*i/parts,z=height(x,y);
        if(Math.abs(z-prev)>4.2||!clear(x,y))return false;prev=z;
      }return true;
    };
    for(let k=0;k<total;k++){
      if((k&511)===0)yield;
      if(blocked[k])continue;const x=xOf(k),y=yOf(k);
      if(wetAt(x,y))blocked[k]=1;else heights[k]=height(x,y);
    }
    const fixed=[];
    const putOld=(cx,cy,axis,road)=>{
      if(!road||!districtRoadEnabled(cx,cy,axis))return;
      const cont=(a,b)=>chunkHasRoads(a,b)&&districtRoadEnabled(a,b,axis);
      const dx=axis==='x'?1:0,dy=axis==='y'?1:0,d=Math.hypot(road.to.x-road.from.x,road.to.y-road.from.y)||1;
      const offset=Math.min(.45,46/d),a=cont(cx-dx,cy-dy)?0:offset,b=cont(cx+dx,cy+dy)?1:1-offset;
      for(let i=0;i<=8;i++){const t=a+(b-a)*i/8;fixed.push({x:road.from.x+(road.to.x-road.from.x)*t,y:road.from.y+(road.to.y-road.from.y)*t,kind:'fixed-district-road',chunk:[cx,cy],axis});}
    };
    for(let cy=-18;cy<=19;cy++)for(let cx=-20;cx<=29;cx++){
      if((cx&7)===0)yield;
      if(!chunkHasRoads(cx,cy))continue;
      const roads=generateChunk(seed,cx,cy).roads;
      putOld(cx,cy,'x',roads.horizontal);putOld(cx,cy,'y',roads.vertical);
    }
    const queue=new Int32Array(total);let head=0,tail=0;
    const node=k=>({x:xOf(k),y:yOf(k)});
    const nearby=(p,steps,filter)=>{
      let best=-1,distance=Infinity;
      const ix=grid(p.x),iy=grid(p.y);
      if(ix<0||iy<0||ix>=N||iy>=N)return -1;
      for(let y=Math.max(0,iy-steps);y<=Math.min(N-1,iy+steps);y++)for(let x=Math.max(0,ix-steps);x<=Math.min(N-1,ix+steps);x++){
        const k=gid(x,y),v=node(k),d=(v.x-p.x)**2+(v.y-p.y)**2;
        if(d<distance&&!blocked[k]&&filter(k)&&pass(v,p)){best=k;distance=d;}
      }return best;
    };
    for(const [i,p] of fixed.entries()){
      if((i&31)===0)yield;
      const k=nearby(p,1,k=>parent[k]===-2);
      if(k>=0){parent[k]=-1;anchorIndex[k]=i;queue[tail++]=k;}
    }
    const offsets=[[0,-1],[-1,0],[1,0],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
    const canCross=(a,b)=>{
      if(Math.abs(heights[a]-heights[b])>Math.hypot(xOf(a)-xOf(b),yOf(a)-yOf(b))*.205)return false;
      const u=node(a),v=node(b);
      if(intersectsSolid(u,v))return false;
      const allowance=Math.hypot(v.x-u.x,v.y-u.y)*.25*.29;
      let prev=heights[a];
      for(const t of [.25,.5,.75,1]){
        const x=u.x+(v.x-u.x)*t,y=u.y+(v.y-u.y)*t,z=t===1?heights[b]:height(x,y);
        if(Math.abs(z-prev)>allowance||!clear(x,y))return false;
        prev=z;
      }return true;
    };
    while(head<tail){
      if((head&511)===0)yield;
      const k=queue[head++],x=k%N,y=Math.floor(k/N);
      for(const [dx,dy] of offsets){
        const nx=x+dx,ny=y+dy;if(nx<0||nx>=N||ny<0||ny>=N)continue;
        const n=gid(nx,ny);
        if(blocked[n]||parent[n]!==-2||!canCross(k,n))continue;
        parent[n]=k;queue[tail++]=n;
      }
    }
    const byChunk=new Map(),connections=new Map(),used=new Set(),unconnected=[];
    const publish=(id,a,b,settlementId,networkRole=null)=>{
      if(used.has(id)||Math.hypot(a.x-b.x,a.y-b.y)<.1)return;used.add(id);
      for(let cy=chunkCoord(Math.min(a.y,b.y));cy<=chunkCoord(Math.max(a.y,b.y));cy++)
        for(let cx=chunkCoord(Math.min(a.x,b.x));cx<=chunkCoord(Math.max(a.x,b.x));cx++){
          const part=clipConnector(a,b,chunkBounds(cx,cy));if(!part)continue;
          const key=chunkKey(cx,cy);if(!byChunk.has(key))byChunk.set(key,[]);
          byChunk.get(key).push({id:id+'@'+key,parentId:id,...part,originalFrom:a,originalTo:b,width:CONNECTOR_WIDTH,
            kind:'settlement-connector',settlementId,...(networkRole?{networkRole}:{})});
        }
    };
    for(const site of sites){
      yield;
      const ends=site.roads.flatMap(r=>[r.from,r.to]);
      let entry=null,k=-1,best=Infinity;
      for(const p of ends){
        const n=nearby(p,1,k=>parent[k]!==-2);
        if(n<0)continue;
        let steps=0;for(let t=n;parent[t]>=0;t=parent[t])steps++;
        const d=steps*ROAD_GRID+Math.hypot(xOf(n)-p.x,yOf(n)-p.y);
        if(d<best){best=d;entry=p;k=n;}
      }
      if(k<0){unconnected.push(site.id);continue;}
      const points=[entry,node(k)];
      publish('entry:'+site.id,entry,points[1],site.id);
      while(parent[k]>=0){
        const n=parent[k],a=node(k),b=node(n);
        publish('trunk:'+k+'>'+n,a,b,site.id);points.push(b);k=n;
      }
      const target=fixed[anchorIndex[k]];points.push({x:target.x,y:target.y});
      publish('join:'+k,node(k),target,site.id);
      connections.set(site.id,{settlementId:site.id,from:entry,target,points,width:CONNECTOR_WIDTH});
    }
    // Physical missing link between the authored base east road and the east side of the old rural
    // street component. The core part uses the public east exit, outside the southern base wall.
    // The streamed half is accepted only if it reaches the real trimmed old-road geometry.
    let baseSpur=null;
    const baseTie={x:725,y:760,kind:'core-main-road'};
    const pavedRural=fixed.filter(a=>roadRegionAtChunk(a.chunk[0],a.chunk[1])==='rural'&&a.x<=-120&&a.x>=-1152&&a.y>=705);
    for(const y of [1100,1120,1144,1172,1200]){
      if(baseSpur)break;
      const roadCorner={x:725,y},checkStart={x:-2,y};
      for(const westernX of [-480,-540,-600,-660,-720]){
        const turn={x:westernX,y};
        if(!pass(checkStart,turn))continue;
        const candidates=pavedRural.filter(a=>Math.hypot(a.x-turn.x,a.y-turn.y)<=440)
          .sort((a,b)=>Math.hypot(a.x-turn.x,a.y-turn.y)-Math.hypot(b.x-turn.x,b.y-turn.y));
        const target=candidates.find(a=>pass(turn,a));
        if(!target)continue;
        const split={x:0,y};
        const points=[baseTie,roadCorner,split,turn,target];
        for(let n=1;n<points.length;n++)publish('base-spur:'+n,points[n-1],points[n],'core-base-rural','base-spur');
        baseSpur={from:baseTie,target,points,width:CONNECTOR_WIDTH};
        break;
      }
    }
    const old={byChunk,connections,baseSpur,unconnected,planned:sites.length,edges:used.size,reached:tail,
      buildMs:startTime?(global.performance?.now?.()||startTime)-startTime:null};
    const expansion=global.ExpeditionSettlementExpansion;
    if(expansion){const typed=yield* expansion.plan(global.ExpeditionWorld,seed,old,legacySettlementsNear,legacySettlementById);
      if(typed){old.typed=typed;
        for(const [key,pieces] of typed.byRoad){
          const existing=old.byChunk.get(key);
          old.byChunk.set(key,existing?existing.concat(pieces):pieces);
        }
      }
    }
    return old;
  }
  const preparingRoads=new Map();
  function keepRoadPlan(seed,plan){
    if(roadPlans.size>=2)roadPlans.delete(roadPlans.keys().next().value);
    roadPlans.set(seed,plan);return plan;
  }
  function getRoadPlan(seed){
    seed>>>=0;
    if(!roadPlans.has(seed)){
      const it=buildRoadPlan(seed);let current;
      do{current=it.next();}while(!current.done);
      keepRoadPlan(seed,current.value);
    }
    return roadPlans.get(seed);
  }
  function prepareRoadConnections(seed){
    seed>>>=0;
    if(roadPlans.has(seed))return Promise.resolve(true);
    if(!preparingRoads.has(seed)){
      const it=buildRoadPlan(seed);
      const next=()=>new Promise((resolve,reject)=>{
        const work=()=>{
          try{
            const until=(global.performance?.now?.()||Date.now())+6;
            let current;
            do{current=it.next();}while(!current.done&&(global.performance?.now?.()||Date.now())<until);
            if(current.done){keepRoadPlan(seed,current.value);resolve(true);}
            else setTimeout(work,0);
          }catch(e){reject(e);}
        };
        setTimeout(work,0);
      });
      preparingRoads.set(seed,next().finally(()=>preparingRoads.delete(seed)));
    }
    return preparingRoads.get(seed);
  }
  function roadConnectionsReady(seed){return roadPlans.has(seed>>>0);}
  function roadConnectionsForChunk(seed,cx,cy){
    const limit=global.ExpeditionSettlementExpansion?.limit||ROAD_LIMIT;
    if(Math.max(Math.abs(cx*CHUNK_SIZE),Math.abs(cy*CHUNK_SIZE))>limit+CHUNK_SIZE)return [];
    return roadPlans.get(seed>>>0)?.byChunk.get(chunkKey(cx,cy))||[];
  }
  function roadConnectionForSettlement(seed,id){
    const tid=typedSiteId(id);if(tid)return getRoadPlan(seed).typed?.links.get(tid)||null;
    const site=settlementById(seed,id);
    if(!site||Math.max(Math.abs(site.x),Math.abs(site.y))>ROAD_LIMIT)return null;
    return getRoadPlan(seed).connections.get(site.id)||null;
  }
  function settlementCoverage(seed){const p=getRoadPlan(seed).typed;
    return {seed:seed>>>0,entries:p?.entries||[],missing:p?.missing||[],addedCount:p?.addedCount||0};
  }
  function roadBaseSpur(seed){return roadPlans.get(seed>>>0)?.baseSpur||null;}
  function roadConnectionStats(seed){
    const {planned,edges,unconnected,reached,buildMs}=getRoadPlan(seed);
    return {planned,connected:planned-unconnected.length,edges,unconnected:[...unconnected],reached,buildMs,servicedLimit:ROAD_LIMIT};
  }

  function regionAtPoint(x, y, seed) {
    if(districtContains('town',x,y))return CORE_REGIONS.find(r=>r.id==='town');
    for (const region of CORE_REGIONS) {
      const rect = region.rect;
      if (x >= rect.x0 && x <= rect.x1 && y >= rect.y0 && y <= rect.y1) return region;
    }
    for (const region of OUTER_REGIONS) {
      if(DISTRICT_BOUNDS[region.id]&&!districtContains(region.id,x,y))continue;
      const area = regionArea(region);
      if (x >= area.x0 && x <= area.x1 && y >= area.y0 && y <= area.y1) return region;
    }
    return seed===undefined?null:settlementsNear(seed,x,y).find(s=>x>=s.area.x0&&x<=s.area.x1&&y>=s.area.y0&&y<=s.area.y1)||null;
  }
  function locate(seed, x, y) {
    const point = chunkOf(x, y);
    const core = inCoreChunk(point.cx, point.cy);
    // 核心图是固定 3D 关卡（基地/村镇/河道），地貌统一记为 core，外围才用六类地貌。
    const biome = core ? 'core' : biomeV2At(seed, point.cx, point.cy);
    const region = regionAtPoint(x, y, seed);
    const district = region ? districtName(seed,region.id,x,y) : null;
    return {
      cx: point.cx, cy: point.cy, inCore: core, biome, biomeLabel: BIOME_LABELS[biome] || biome,
      region: region ? region.id : null,
      district, regionLabel: region ? region.name+(district?' · '+district:'') : (core ? '核心区' : BIOME_LABELS[biome] || '外围'),
    };
  }

  global.ExpeditionWorld = Object.freeze({
    CONTRACT_VERSION, GENERATOR_VERSION, CHUNK_SIZE, CORE_SEED, FIXED_TEST_SEEDS, BIOMES,
    AUTHORED_IDS, hashText, chunkCoord, chunkKey, parseChunkKey, chunkOf, chunkBounds,
    chunkSeed, stableId, isAuthoredId, terrainHeight, edgeRoadY, biomeAt, infectionAt,
    edgeSamples, generateChunk, generateRegion, chunkSignature, checkRegionSeams,
    emptyDelta, chunkDelta, markExplored, recordCollected, isCollected,
    validateDelta, encodeDelta, decodeDelta, migrateV1, loadDelta,
    BIOMES_V2, BIOME_LABELS, CORE_MAP, OUTER_RIVER, CORE_REGIONS, OUTER_REGIONS, OUTER_AUTHORED_IDS,
    TOWN_BLOCKS, townExtension, districtBands, DISTRICT_PARTS, DISTRICT_ANCHORS, districtRoadEnabled, districtContains,
    MILITARY_AREA, AIRFIELD_PERIMETER, AIRFIELD_SURFACES, airfieldContains, airfieldSurfaceAt, airfieldGrade, airfieldCanalDepth,
    inCoreChunk, biomeV2At, segmentDistance, boxRoadDistance, generateChunkExtras, regionAtChunk, regionArea, regionLayout,
    settlementCoverage, prepareRoadConnections, roadConnectionsReady, roadConnectionsForChunk, roadConnectionForSettlement, roadBaseSpur, roadConnectionStats,
    SETTLEMENT_MACRO, RARE_SETTLEMENT_MACRO, generatedSettlement, settlementsNear, settlementMembersForChunk, settlementOccupancy, settlementById, discoveredSettlements,
    outerRegionLayouts, outerRegionIndex, outerOccupancy, regionAtPoint, locate, isOuterAuthoredId, chunkHasRoads, roadRegionAtChunk, ROAD_REGIONS,
  });
})(typeof window !== 'undefined' ? window : globalThis);

