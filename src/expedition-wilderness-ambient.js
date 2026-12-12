/* Deterministic ambient encounter placement. No DOM, AI, combat, or save I/O. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ExpeditionWildlife = api;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  const RULE_VERSION = 1, ACTIVE_CAP = 12, CHUNK_RADIUS = 2;
  const BIOMES = {
    wilds: [0.38, 44, 20, 36], grassland: [0.27, 57, 27, 16],
    desert: [0.16, 40, 38, 22], jungle: [0.29, 26, 11, 63],
    wetland: [0.18, 24, 8, 68], woodland: [0.18, 52, 18, 30],
  };
  const ROLES = ['scavenger', 'patrol', 'infected'];
  const uint32 = value => Number.isInteger(value) && value >= 0 && value <= 0xffffffff;
  function inside(x, y, b, margin = 0) {
    return x >= b.x0 - margin && x <= b.x1 + margin && y >= b.y0 - margin && y <= b.y1 + margin;
  }
  function intersects(a, b, margin) {
    return a.x0 <= b.x1 + margin && a.x1 >= b.x0 - margin && a.y0 <= b.y1 + margin && a.y1 >= b.y0 - margin;
  }
  function create({ world, seed, fixedAreas, generatedAreasForChunk, isWalkable, activationRadius = CHUNK_RADIUS, saved } = {}) {
    if (!world || !uint32(seed) || !Array.isArray(fixedAreas) ||
        typeof generatedAreasForChunk !== 'function' || typeof isWalkable !== 'function') {
      throw new TypeError('World, unsigned seed, explicit fixed/generated protected areas and walkability are required');
    }
    if (![1, 2].includes(activationRadius)) throw new RangeError("Activation radius must be 1 or 2 chunks");
    const validBox = b => b && [b.x0, b.x1, b.y0, b.y1].every(Number.isFinite) && b.x0 < b.x1 && b.y0 < b.y1;
    if (!fixedAreas.every(validBox)) throw new TypeError('Invalid fixed protected area');
    const namespace = `ambient:${RULE_VERSION}:${world.GENERATOR_VERSION}:${seed}`;
    const idPattern = /^-?\d+,-?\d+\/[012]$/;
    const retired = new Set();
    if (saved !== undefined && saved !== null) {
      if (saved.namespace !== namespace || !Array.isArray(saved.retired) ||
          !saved.retired.every(id => typeof id === 'string' && idPattern.test(id))) {
        throw new RangeError('Invalid or incompatible ambient save delta');
      }
      for (const id of saved.retired) retired.add(id);
    }
    const town = world.townExtension?.(seed)?.area;
    const fixed = [
      ...(town ? [town] : []),
      ...world.CORE_REGIONS.map(r => r.rect),
      ...world.OUTER_REGIONS.map(r => world.regionArea(r)),
      ...fixedAreas,
    ].map(b => ({ ...b }));
    const round = n => Math.round(n * 100) / 100;
    function planChunk(cx, cy) {
      if (!Number.isSafeInteger(cx) || !Number.isSafeInteger(cy) ||
          Math.abs(cx) > 0x7ffffffe || Math.abs(cy) > 0x7ffffffe || world.inCoreChunk(cx, cy)) return [];
      const biome = world.biomeV2At(seed, cx, cy);
      const row = BIOMES[biome];
      if (!row) return [];
      const key = world.chunkKey(cx, cy);
      function sample(tag) {
        let h = world.hashText(namespace + '|' + key + '|' + tag);
        h = Math.imul(h ^ h >>> 16, 0x21f0aaad);
        h = Math.imul(h ^ h >>> 15, 0x735a2d97);
        return ((h ^ h >>> 15) >>> 0) / 0x100000000;
      }
      if (sample('placement') >= row[0]) return [];
      const chunk = world.generateChunk(seed, cx, cy);
      const b = chunk.bounds;
      const generated = generatedAreasForChunk({ seed, cx, cy, bounds: b, margin: 28 });
      if (!Array.isArray(generated) || !generated.every(validBox)) throw new TypeError('Invalid generated protected areas');
      const protectedAreas = [...fixed, ...generated].filter(a => intersects(b, a, 28));
      const roads = world.chunkHasRoads(cx, cy) ? Object.values(chunk.roads) : [];
      const { OUTER_RIVER: river } = world;
      function clear(x, y) {
        return !(x >= river.x0 - 12 && x <= river.x1 + 12) &&
          !protectedAreas.some(area => inside(x, y, area, 28)) &&
          roads.every(road => world.segmentDistance(x, y, road) >= 21) &&
          isWalkable({ seed, cx, cy, x, y });
      }
      const roll = 100 * sample('role');
      const role = ROLES[roll < row[1] ? 0 : roll < row[1] + row[2] ? 1 : 2];
      const count = role === 'scavenger' ? 1 : role === 'patrol' ? 2 : 1 + Math.floor(3 * sample('group'));
      for (let attempt = 0; attempt < 12; attempt++) {
        const x = b.x0 + 32 + (b.x1 - b.x0 - 64) * sample('x' + attempt);
        const y = b.y0 + 32 + (b.y1 - b.y0 - 64) * sample('y' + attempt);
        const angle = sample('angle' + attempt) * 2 * Math.PI;
        const points = Array.from({ length: count }, (_, i) => {
          const arc = angle + Math.PI * 2 * i / count, radius = count > 1 ? 8 : 0;
          return { x: round(x + radius * Math.cos(arc)), y: round(y + radius * Math.sin(arc)) };
        });
        if (!points.every(p => clear(p.x, p.y))) continue;
        return points.map((p, i) => ({
          ...p, z: world.terrainHeight(p.x, p.y, seed), role, biome, chunk: key,
          id: namespace + '/' + key + '/' + i, group: namespace + '/' + key,
        }));
      }
      return [];
    }
    let live = new Map();
    function update(x, y) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new TypeError('Invalid player position');
      const { cx, cy } = world.chunkOf(x, y);
      if (!Number.isSafeInteger(cx) || !Number.isSafeInteger(cy) ||
          Math.abs(cx) > 0x7ffffffe || Math.abs(cy) > 0x7ffffffe) throw new RangeError('Position outside the ambient world');
      const groups = [];
      for (let iy = cy - activationRadius; iy <= cy + activationRadius; iy++) {
        for (let ix = cx - activationRadius; ix <= cx + activationRadius; ix++) {
          const list = planChunk(ix, iy).filter(p => !retired.has(p.id.slice(namespace.length + 1)));
          if (!list.length) continue;
          groups.push({
            list, active: list.some(p => live.has(p.id)),
            distance: Math.min(...list.map(p => Math.hypot(p.x - x, p.y - y))),
          });
        }
      }
      groups.sort((a, b) => Number(b.active) - Number(a.active) || a.distance - b.distance ||
        (a.list[0].id < b.list[0].id ? -1 : 1));
      const next = new Map();
      for (const group of groups) {
        if (next.size + group.list.length > ACTIVE_CAP) continue;
        for (const p of group.list) next.set(p.id, live.get(p.id) || p);
      }
      const spawn = [...next.values()].filter(p => !live.has(p.id));
      const despawn = [...live.keys()].filter(id => !next.has(id));
      live = next;
      return { spawn: spawn.map(p => ({ ...p })), despawn, active: [...live.values()].map(p => ({ ...p })) };
    }
    return Object.freeze({
      planChunk, update, retire(id) {
        if (!live.has(id)) return false;
        retired.add(id.slice(namespace.length + 1));
        return true;
      },
      save() { return { namespace, retired: [...retired].sort() }; },
    });
  }
  return Object.freeze({ RULE_VERSION, ACTIVE_CAP, CHUNK_RADIUS, create });
});
