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
  function edgeRoadY(seed, boundaryX, cy) {
    const span = CHUNK_SIZE - 96;
    const value = hashParts(['road-y', GENERATOR_VERSION, seed >>> 0, boundaryX, cy]) % (span + 1);
    return round2(cy * CHUNK_SIZE + 48 + value);
  }
  function edgeRoadX(seed, boundaryY, cx) {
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
  const ROAD_REGIONS = new Set(['rural', 'city', 'factory', 'military', 'infected']);
  function roadRegionAtChunk(cx, cy) {
    for (const region of OUTER_REGIONS) {
      if (!ROAD_REGIONS.has(region.id)) continue;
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
    { id: 'town', name: '小镇', biome: 'core', rect: { x0: 1100, x1: 1440, y0: 600, y1: 900 } },
  ]);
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
      members: [
        { id: 'military-command', asset: 'expedition-b03', scale: 1.6, cover: [8.0, 6.5], far: true },
        { id: 'military-armory', asset: 'expedition-b02', scale: 2.4, cover: [12.0, 3.7], far: true },
        { id: 'military-guard-post', asset: 'expedition-kiosk', cover: [1.92, 1.18], station: true },
        // 拱门净宽 2.43m、净高 2.35m，人物可正常穿过：只给两根柱子推碰撞盒，门洞保持可走。
        { id: 'military-arch', asset: 'expedition-arch', span: [3.45, 0.58], pillars: [[-1.46, 0.62, 0.66], [1.46, 0.62, 0.66]] },
        // 停车位是地面标线，标 passable 不参与碰撞；span 给真实占地（1.71×3.09m），
        // 否则落点按默认 1.2m 方块算，标线会贴到路肩上。
        { id: 'military-bay-a', asset: 'expedition-parking-bay', passable: true, span: [1.71, 3.09] },
        { id: 'military-bay-b', asset: 'expedition-parking-bay', passable: true, span: [1.71, 3.09] },
        // 混元悍马（sidecar 包内已有）：2.56×2.05×4.93m。
        { id: 'military-humvee', asset: 'expedition-humvee-hy3d', cover: [2.56, 4.93] },
        // 混元 HSTV-L（sidecar 包内已有）：2.58×2.18×6.90m，长轴沿模型 Z。
        { id: 'military-hstvl', asset: 'expedition-hstvl-hy3d', cover: [2.58, 6.90] },
        { id: 'military-patrol-a', asset: 'expedition-npc-patrol', cover: [0.92, 0.4] },
        { id: 'military-patrol-b', asset: 'expedition-npc-patrol', cover: [0.92, 0.4] },
        { id: 'military-sign-a', asset: 'expedition-marker', cover: [0.8, 0.55] },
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
    const [cx, cy] = region.chunk;
    return {
      x0: (cx - 1) * CHUNK_SIZE, y0: (cy - 1) * CHUNK_SIZE,
      x1: (cx + 2) * CHUNK_SIZE, y1: (cy + 2) * CHUNK_SIZE,
    };
  }
  function regionLayout(seed, regionId) {
    const region = OUTER_REGIONS.find(item => item.id === regionId);
    if (!region) return null;
    const area = regionArea(region);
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
        role: member.role || 'prop',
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
    return {
      id: region.id, name: region.name, biome: region.biome, chunk: region.chunk, area,
      members: placed, crates, missing,
      station: stationItem
        ? { id: `${region.id}-station`, x: stationItem.x, y: stationItem.y, asset: stationItem.asset, name: region.name }
        : null,
    };
  }
  function outerRegionLayouts(seed) { return OUTER_REGIONS.map(region => regionLayout(seed, region.id)); }
  const regionIndexCache = new Map();
  function outerRegionIndex(seed) {
    const cacheKey = seed >>> 0;
    if (regionIndexCache.has(cacheKey)) return regionIndexCache.get(cacheKey);
    const index = new Map();
    for (const layout of outerRegionLayouts(seed)) {
      for (const member of layout.members) {
        if (!index.has(member.chunk)) index.set(member.chunk, []);
        index.get(member.chunk).push({ ...member, region: layout.id, regionName: layout.name });
      }
    }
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
    for (const layout of outerRegionLayouts(seed)) {
      for (const member of layout.members) {
        list.push({ id: member.id, kind: 'member', region: layout.id, x: member.x, y: member.y, box: member.box, radius: member.radius });
      }
      for (const crate of layout.crates) {
        list.push({ id: crate.id, kind: 'crate', region: layout.id, x: crate.x, y: crate.y, box: { w: 18, h: 18 }, radius: 9 });
      }
    }
    occupancyCache.set(cacheKey, list);
    return list;
  }
  function regionAtPoint(x, y) {
    for (const region of CORE_REGIONS) {
      const rect = region.rect;
      if (x >= rect.x0 && x <= rect.x1 && y >= rect.y0 && y <= rect.y1) return region;
    }
    for (const region of OUTER_REGIONS) {
      const area = regionArea(region);
      if (x >= area.x0 && x <= area.x1 && y >= area.y0 && y <= area.y1) return region;
    }
    return null;
  }
  function locate(seed, x, y) {
    const point = chunkOf(x, y);
    const core = inCoreChunk(point.cx, point.cy);
    // 核心图是固定 3D 关卡（基地/村镇/河道），地貌统一记为 core，外围才用六类地貌。
    const biome = core ? 'core' : biomeV2At(seed, point.cx, point.cy);
    const region = regionAtPoint(x, y);
    return {
      cx: point.cx, cy: point.cy, inCore: core, biome, biomeLabel: BIOME_LABELS[biome] || biome,
      region: region ? region.id : null,
      regionLabel: region ? region.name : (core ? '核心区' : BIOME_LABELS[biome] || '外围'),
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
    inCoreChunk, biomeV2At, segmentDistance, boxRoadDistance, generateChunkExtras, regionAtChunk, regionArea, regionLayout,
    outerRegionLayouts, outerRegionIndex, outerOccupancy, regionAtPoint, locate, isOuterAuthoredId, chunkHasRoads, roadRegionAtChunk, ROAD_REGIONS,
  });
})(typeof window !== 'undefined' ? window : globalThis);
