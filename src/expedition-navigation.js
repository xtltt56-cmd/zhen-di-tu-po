(function (g) {
  'use strict';

  // 自由远征导航：小地图与全图共用同一套世界坐标、道路、河道、迷雾与地标数据。
  // 未探索区一律保留迷雾；外围的物资箱、交互站、地区名只有所在格被走过才会出现。
  const CELL = 200;          // 探索迷雾网格（游戏单位）
  const UNIT = 15;           // 1 米 = 15 游戏单位
  const FONT = '"Microsoft YaHei",sans-serif';
  const MINIMAP_SPAN = 1400; // 小地图横向覆盖的游戏单位
  const ZOOM_MIN = .35, ZOOM_MAX = 32;

  const INK = {
    core: '#3d5143', grassland: '#4f7140', jungle: '#2d5f4b', desert: '#947a44',
    river: '#2f6679', wetland: '#3d6661', wilds: '#5a4750',
  };
  const BIOME_LEGEND = [
    ['core', '核心区'], ['grassland', '草地'], ['jungle', '丛林'], ['desert', '沙漠'],
    ['river', '河流'], ['wetland', '湿地'], ['wilds', '荒野'],
  ];
  const C = {
    fog: '#091316', panel: '#0e1b1df2', edge: '#4f7f76', soft: '#335650',
    title: '#e9f7ee', muted: '#9dbdb3', gold: '#f3ce84', mint: '#96e3cb',
    red: '#ffa18d', blue: '#9ed3fa', road: '#ead09a', detour: '#b9ad8c', trail: '#9d9278', connector: '#d7b886',
    river: '#4f93ab', riverEdge: '#8fd0e2', crate: '#ffd978', station: '#8fd0e2',
  };

  const SITE_TYPES = Object.freeze({
    village:'村庄', town:'小镇', city:'城市', factory:'工厂', shop:'商店',
    outpost:'前哨站', wetland:'湿地观测台', usbase:'美军基地', sovietbase:'苏军基地', infection:'感染区',
  });
  const MAP_SERVICES = Object.freeze({shop:'交易', observation:'观察', factory:'拆解'});
  const siteId = (id, data = {}) => {
    const match = /^os4:(\d+):([a-z]+):(ordinary|infected)(?::[a-z0-9,-]+)*$/.exec(id || '');
    if (!match) return null;
    const kind = data.kind || match[2];
    const faction = String(data.faction || '').toLowerCase();
    const baseType = faction === 'us' ? 'usbase' : faction === 'soviet' ? 'sovietbase' : kind;
    const type = ['base','usbase','sovietbase'].includes(kind) ? baseType : kind;
    const infected = typeof data.infected === 'boolean' ? data.infected : (data.variant || match[3]) === 'infected';
    return {id, seed:match[1], type, infected};
  };
  const showSite = (site, s) => String(s.seed) === site.seed && (s.settlementsVisited || []).includes(site.id);
  const siteTitle = site => (Object.hasOwn(SITE_TYPES, site.type) ? SITE_TYPES[site.type] : '聚落') +
    (site.infected && site.type !== 'infection' ? '（感染）' : '');

  const key = (x, y) => Math.floor(x / CELL) + ',' + Math.floor(y / CELL);
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const dir8 = (dx, dy) => ['东', '东南', '南', '西南', '西', '西北', '北', '东北'][((Math.round(Math.atan2(dy, dx) * 4 / Math.PI) % 8) + 8) % 8];

  function geometry(list, seed, world) {
    const seen = new Set(), cells = [];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const k of list || []) {
      if (typeof k !== 'string' || !/^(-?\d+),(-?\d+)$/.test(k) || seen.has(k)) continue;
      const [i, j] = k.split(',').map(Number);
      if (!Number.isSafeInteger(i) || !Number.isSafeInteger(j) || Math.abs(i) > 1e9 || Math.abs(j) > 1e9) continue;
      seen.add(k);
      const x = i * CELL, y = j * CELL, chunk = world.chunkOf(x + 100, y + 100);
      const biome = world.inCoreChunk(chunk.cx, chunk.cy) ? 'core' : world.biomeV2At(seed, chunk.cx, chunk.cy);
      cells.push({ x, y, biome });
      x0 = Math.min(x0, x); x1 = Math.max(x1, x + CELL);
      y0 = Math.min(y0, y); y1 = Math.max(y1, y + CELL);
    }
    return { seen, cells, x0, y0, x1, y1 };
  }
  function bounds(data, p, home) {
    const x0 = Math.min(data.x0, p.x - 350, home.x - 250), y0 = Math.min(data.y0, p.y - 350, home.y - 250);
    const x1 = Math.max(data.x1, p.x + 350, home.x + 250), y1 = Math.max(data.y1, p.y + 350, home.y + 250);
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
  }

  function view() { return { open: false, hidden: false, mode: 'all', x: 0, y: 0, zoom: 1, scale: 0, rect: null, drag: null }; }
  function recenter(s) { Object.assign(s, { mode: 'follow', x: 0, y: 0, zoom: 1 }); }
  function overview(s) { Object.assign(s, { mode: 'all', x: 0, y: 0, zoom: 1 }); }
  function panBy(s, dxPx, dyPx) {
    const k = Math.max(1e-6, s.scale || .1);
    s.x += dxPx / k; s.y += dyPx / k;
  }
  function zoomBy(s, factor) { s.zoom = clamp(s.zoom * factor, ZOOM_MIN, ZOOM_MAX); }

  // ---------------------------------------------------------------- 绘制工具
  function panel(ctx, x, y, w, h, fill = C.panel, edge = C.edge, radius = 10) {
    ctx.beginPath(); ctx.roundRect(x + .5, y + .5, w - 1, h - 1, radius);
    ctx.fillStyle = fill; ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = edge; ctx.stroke();
  }
  function label(ctx, s, x, y, size = 13, color = C.title, align = 'left', bold = false, maxWidth) {
    ctx.font = (bold ? '600 ' : '') + size + 'px ' + FONT;
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = align; ctx.fillStyle = color;
    if (maxWidth) ctx.fillText(s, x, y, maxWidth); else ctx.fillText(s, x, y);
  }
  function widthOf(ctx, s, size = 13, bold = false) {
    ctx.font = (bold ? '600 ' : '') + size + 'px ' + FONT;
    return ctx.measureText(s).width;
  }
  function stroke(ctx, pts, t, ink, w, dash) {
    if (!pts || pts.length < 2) return;
    ctx.beginPath(); ctx.moveTo(t.tx(pts[0].x), t.ty(pts[0].y));
    for (const p of pts.slice(1)) ctx.lineTo(t.tx(p.x), t.ty(p.y));
    ctx.strokeStyle = ink; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.setLineDash(dash || []); ctx.stroke(); ctx.setLineDash([]);
  }
  function diamond(ctx, x, y, r, fill, edge) {
    ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = 1.2; ctx.stroke(); }
  }
  function arrow(ctx, x, y, angle, r, fill, edge) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
    ctx.beginPath(); ctx.moveTo(r, 0); ctx.lineTo(-r * .62, -r * .66); ctx.lineTo(-r * .28, 0); ctx.lineTo(-r * .62, r * .66); ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
    if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = 1.4; ctx.stroke(); }
    ctx.restore();
  }
  function bar(ctx, x, y, w, progress, ink, h = 4) {
    ctx.fillStyle = '#24393b'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = ink; ctx.fillRect(x, y, w * clamp(progress, 0, 1), h);
  }

  // 目标点落在图外时，在图框边缘画一个指向它的箭头。
  function edgePointer(ctx, m, px, py, tx, ty, ink, text) {
    const dx = tx - px, dy = ty - py;
    if (!dx && !dy) return false;
    const hw = m.w / 2 - 10, hh = m.h / 2 - 10;
    const k = Math.min(hw / Math.abs(dx || 1e-6), hh / Math.abs(dy || 1e-6));
    if (k >= 1) return false;
    const ex = m.x + m.w / 2 + dx * k, ey = m.y + m.h / 2 + dy * k;
    arrow(ctx, ex, ey, Math.atan2(dy, dx), 9, ink, '#0a1719');
    if (text) {
      const left = ex < m.x + m.w / 2;
      label(ctx, text, clamp(ex + (left ? 14 : -14), m.x + 6, m.x + m.w - 6), clamp(ey + 4, m.y + 16, m.y + m.h - 8),
        12, ink, left ? 'left' : 'right', true);
    }
    return true;
  }

  // ---------------------------------------------------------------- 世界绘制
  let cache = null;
  function ensureCache(list, seed, world) {
    if (!cache || cache.list !== list || cache.len !== list.length || cache.tail !== list.at(-1) || cache.seed !== seed) {
      cache = { list, len: list.length, tail: list.at(-1), seed, g: geometry(list, seed, world), terrain: new Map(), connections: new Map(), airfield:null };
    }
    return cache;
  }

  function paintAirfield(ctx, projector, world, visible, seed) {
    const a=world.MILITARY_AREA;
    if (!a || !visible.some(c=>c.x+CELL>a.x0&&c.x<a.x1&&c.y<a.y1&&c.y+CELL>a.y0)) return;
    const colors={road:'#a7a99d',apron:'#adb09b',runway:'#5b656b',court:'#6f866e',drain:'#4f93ab',
      bridge:'#c7c4a7',white:'#d9d9c9',yellow:'#cbbb6c'};
    const order=['road','apron','runway','court','drain','bridge','white','yellow'];
    for (const kind of order) {
      ctx.fillStyle=colors[kind];
      ctx.beginPath();
      for (const patch of world.AIRFIELD_SURFACES) {
        if (patch.kind!==kind) continue;
        const [[x,y],...other]=patch.points;
        ctx.moveTo(projector.tx(x),projector.ty(y));
        for (const [px,py] of other) ctx.lineTo(projector.tx(px),projector.ty(py));
        ctx.closePath();
      }
      ctx.fill();
    }
    const layout=cache.airfield ||= world.regionLayout(seed,'military');
    ctx.fillStyle='#c9bf9a';
    for (const member of layout.members) {
      if (!member.wallShell && !member.cover) continue;
      ctx.save();
      ctx.translate(projector.tx(member.x),projector.ty(member.y));
      ctx.rotate(member.angle||0);
      const w=member.box.w*projector.scale,h=member.box.h*projector.scale;
      ctx.fillRect(-w/2,-h/2,w,h);
      ctx.restore();
    }
  }


  function paintWorld(ctx, m, t, d, o, opt) {
    const { layout, state: s, world } = o;
    const z = CELL * t.scale;
    ctx.save();
    ctx.beginPath(); ctx.rect(m.x, m.y, m.w, m.h); ctx.clip();
    ctx.fillStyle = C.fog; ctx.fillRect(m.x, m.y, m.w, m.h);

    const visible = [];
    for (const c of d.cells) {
      const xx = t.tx(c.x), yy = t.ty(c.y);
      if (xx + z < m.x || xx > m.x + m.w || yy + z < m.y || yy > m.y + m.h) continue;
      ctx.fillStyle = INK[c.biome] || INK.core;
      ctx.fillRect(xx, yy, z + .6, z + .6);
      visible.push(c);
    }

    // 迷雾底纹：极淡的 200 单位网格，让未知区也能估距离，而不是一块死黑。
    {
      const ox = t.tx(0), oy = t.ty(0);
      const i0 = Math.floor((m.x - ox) / t.scale / CELL), i1 = Math.floor((m.x + m.w - ox) / t.scale / CELL);
      const j0 = Math.floor((m.y - oy) / t.scale / CELL), j1 = Math.floor((m.y + m.h - oy) / t.scale / CELL);
      if (i1 - i0 < 400 && j1 - j0 < 400) {
        ctx.strokeStyle = '#9fd8cc10'; ctx.lineWidth = 1; ctx.beginPath();
        for (let i = i0; i <= i1; i++) { const xx = Math.round(t.tx(i * CELL)) + .5; ctx.moveTo(xx, m.y); ctx.lineTo(xx, m.y + m.h); }
        for (let j = j0; j <= j1; j++) { const yy = Math.round(t.ty(j * CELL)) + .5; ctx.moveTo(m.x, yy); ctx.lineTo(m.x + m.w, yy); }
        ctx.stroke();
      }
    }

    if (visible.length) {
      ctx.save();
      ctx.beginPath();
      for (const c of visible) ctx.rect(t.tx(c.x), t.ty(c.y), z + .6, z + .6);
      ctx.clip();

      if (opt.grid) {
        ctx.strokeStyle = '#ffffff12'; ctx.lineWidth = 1; ctx.beginPath();
        for (const c of visible) {
          const xx = Math.round(t.tx(c.x)) + .5, yy = Math.round(t.ty(c.y)) + .5;
          ctx.moveTo(xx, yy); ctx.lineTo(xx + z, yy);
          ctx.moveTo(xx, yy); ctx.lineTo(xx, yy + z);
          ctx.moveTo(xx + z, yy); ctx.lineTo(xx + z, yy + z);
          ctx.moveTo(xx, yy + z); ctx.lineTo(xx + z, yy + z);
        }
        ctx.stroke();
      }

      // 河道：核心段是一条固定矩形，外圈按河道区块补画。
      const r = layout.river;
      if (r) {
        const rx = t.tx(r.x0), rw = Math.max(2, (r.x1 - r.x0) * t.scale);
        ctx.fillStyle = C.river; ctx.fillRect(rx, t.ty(r.y0), rw, (r.y1 - r.y0) * t.scale);
        ctx.fillStyle = C.riverEdge; ctx.fillRect(rx, t.ty(r.y0), Math.max(1, rw * .16), (r.y1 - r.y0) * t.scale);
      }
      const outerRiver = world.OUTER_RIVER;
      if (outerRiver) {
        for (const c of visible) {
          if (c.biome !== 'river') continue;
          const rx = t.tx(outerRiver.x0), rw = Math.max(2, (outerRiver.x1 - outerRiver.x0) * t.scale);
          ctx.fillStyle = C.river; ctx.fillRect(rx, t.ty(c.y), rw, z + .6);
          ctx.fillStyle = C.riverEdge; ctx.fillRect(rx, t.ty(c.y), Math.max(1, rw * .16), z + .6);
        }
      }

      paintAirfield(ctx,t,world,visible,s.seed);

      // 道路：核心主路、南绕行道，以及外围区块自带的连接路。
      stroke(ctx, layout.road, t, C.road, opt.roadWidth);
      if(world?.TOWN_BLOCKS?.length){
        for(const y of [231,488,1249])stroke(ctx,[{x:943,y},{x:1910,y}],t,C.trail,1);
        for(const x of [943,1910])stroke(ctx,[{x,y:231},{x,y:1249}],t,C.trail,1);
      }
      stroke(ctx, layout.bypass, t, C.detour, opt.roadWidth * .8, [opt.roadWidth * 3, opt.roadWidth * 2]);
      const painted = new Set();
      for (const c of visible) {
        if (c.biome === 'core') continue;
        const a = world.chunkOf(c.x, c.y), end = world.chunkOf(c.x + 199, c.y + 199);
        for (let i = a.cx; i <= end.cx; i++) for (let j = a.cy; j <= end.cy; j++) {
          const k = i + ',' + j;
          if (painted.has(k) || !world.chunkHasRoads(i, j)) continue;
          painted.add(k);
          if (!cache.terrain.has(k)) cache.terrain.set(k, world.generateChunk(s.seed, i, j).roads);
          const rs = cache.terrain.get(k);
          for(const [road,axis] of [[rs.horizontal,'x'],[rs.vertical,'y']]){
            if(road&&world.districtRoadEnabled(i,j,axis))stroke(ctx,[road.from,road.to],t,C.trail,1);
          }
        }
      }
      if (opt.connectors && world.roadConnectionsForChunk &&
          (!world.roadConnectionsReady || world.roadConnectionsReady(s.seed))) {
        // Use authored world segments, not straight lines to nearby settlement centres.
        // This pass stays inside the existing explored-cell and map-extent clip.
        const chunks = new Set(), segments = new Set();
        for (const cell of visible) {
          const start = world.chunkOf(cell.x, cell.y);
          const end = world.chunkOf(cell.x + CELL - 1, cell.y + CELL - 1);
          for (let i = start.cx; i <= end.cx; i++) for (let j = start.cy; j <= end.cy; j++) {
            const k = i + ',' + j;
            if (chunks.has(k)) continue;
            chunks.add(k);
            if (!cache.connections.has(k)) cache.connections.set(k, world.roadConnectionsForChunk(s.seed, i, j) || []);
            for (const r of cache.connections.get(k)) {
              if (r?.kind !== 'settlement-connector' || segments.has(r.id)) continue;
              segments.add(r.id);
              stroke(ctx, [r.from, r.to], t, C.connector, clamp(r.width * t.scale * .28, 1.35, 3.2));
            }
          }
        }
      }
      ctx.restore();
    }

    // 已探索区边界：让探索形状读成一片连续领土，而不是零散方块。
    ctx.strokeStyle = '#cdf3e666'; ctx.lineWidth = 1.6; ctx.beginPath();
    for (const c of d.cells) {
      const xx = t.tx(c.x), yy = t.ty(c.y);
      if (xx + z < m.x - 2 || xx > m.x + m.w + 2 || yy + z < m.y - 2 || yy > m.y + m.h + 2) continue;
      const i = Math.floor(c.x / CELL), j = Math.floor(c.y / CELL);
      if (!d.seen.has((i - 1) + ',' + j)) { ctx.moveTo(xx, yy); ctx.lineTo(xx, yy + z); }
      if (!d.seen.has((i + 1) + ',' + j)) { ctx.moveTo(xx + z, yy); ctx.lineTo(xx + z, yy + z); }
      if (!d.seen.has(i + ',' + (j - 1))) { ctx.moveTo(xx, yy); ctx.lineTo(xx + z, yy); }
      if (!d.seen.has(i + ',' + (j + 1))) { ctx.moveTo(xx, yy + z); ctx.lineTo(xx + z, yy + z); }
    }
    ctx.stroke();

    // 外围地区范围：游戏内只有范围内有已探索格才画，避免泄露未发现内容。
    // 简报页（opt.allRegions）要先把六处地区的位置告诉玩家，于是未到访的地区也画虚框，
    // 但不画物资箱与交互站，迷雾与隐藏标记的规则不变。
    const regionBoxes = [], typedRegions = new Map();
    if(opt.labels&&world?.districtBands){
      // 街区只标注已探索部分。复用地标避让，缩小时只画大区名称。
      for(const id of ['city','town','factory','rural']){
        for(const b of world.districtBands(s.seed,id)){
          const w=(b.x1-b.x0)*t.scale;
          if(w<78||!regionSeen(d,b))continue;
          const x0=t.tx(b.x0),y0=t.ty(b.y0),h=(b.y1-b.y0)*t.scale;
          ctx.fillStyle=id==='city'?'#e9bd662b':'#9ad5ac2b';
          ctx.fillRect(x0+2,y0+2,w-4,3);
          regionBoxes.push({name:b.name,x0,y0,w,h,seen:true});
        }
      }
    }
    for (const region of o.regions || []) {
      const area = region.area;
      if (!area) continue;
      const typed = siteId(region.id, region);
      // Unlike fixed legacy regions, a generated settlement's boundary, name and
      // type must never leak from an explored cell merely touching its footprint.
      if (typed) typedRegions.set(typed.id, typed);
      if (typed && !showSite(typed, s)) continue;
      const seen = regionSeen(d, area);
      if (!seen && !opt.allRegions) continue;
      const x0 = t.tx(area.x0), y0 = t.ty(area.y0), w = (area.x1 - area.x0) * t.scale, h = (area.y1 - area.y0) * t.scale;
      ctx.strokeStyle = seen ? '#ffffff30' : '#ffffff1a'; ctx.lineWidth = 1; ctx.setLineDash(seen ? [5, 4] : [2, 5]);
      ctx.strokeRect(x0 + .5, y0 + .5, w, h);
      if(area.hole){
        const gap=area.hole;
        ctx.strokeRect(t.tx(gap.x0)+.5,t.ty(gap.y0)+.5,(gap.x1-gap.x0)*t.scale,(gap.y1-gap.y0)*t.scale);
      }
      ctx.setLineDash([]);
      if (opt.labels && w >= 24) regionBoxes.push({
        name: typed && opt.connectors ? siteTitle(typed) : region.name, x0, y0, w, h, seen,
        infected: typed?.infected,
      });
    }

    // 栈桥：状态与游戏一致（未修复为断口）。
    if (layout.bridge) {
      const b = layout.bridge;
      if (d.seen.has(key(b.x, b.y))) {
        const bw = Math.max(5, b.span * t.scale), bh = Math.max(3, b.width * t.scale);
        const bx = t.tx(b.x) - bw / 2, by = t.ty(b.y) - bh / 2;
        ctx.fillStyle = s.bridgeRepaired ? C.gold : '#e89074';
        if (s.bridgeRepaired) ctx.fillRect(bx, by, bw, bh);
        else { ctx.fillRect(bx, by, bw * .32, bh); ctx.fillRect(bx + bw * .68, by, bw * .32, bh); }
      }
    }

    const inCore = q => q.x >= 0 && q.x < layout.level.w && q.y >= 0 && q.y < layout.level.h;
    const show = q => inCore(q) || d.seen.has(key(q.x, q.y));
    const within = (px, py) => px > m.x - 6 && px < m.x + m.w + 6 && py > m.y - 6 && py < m.y + m.h + 6;
    const hits = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

    const typedServices = [];
    // 交互站（外围地区）：只显示已探索的。新聚落只接收真实服务，不推断门口。
    for (const st of o.stations || []) {
      const id = st.region || String(st.id || '').split('/')[0];
      const typed = typedRegions.get(id) || siteId(id, st);
      const serviceName = typed && Object.hasOwn(MAP_SERVICES, st.service) ? MAP_SERVICES[st.service] : '';
      if (typed && (typed.infected || !serviceName ||
                    !showSite(typed, s) || !d.seen.has(key(st.x, st.y)))) continue;
      if (!show(st)) continue;
      const px = t.tx(st.x), py = t.ty(st.y);
      if (!within(px, py)) continue;
      ctx.beginPath(); ctx.arc(px, py, opt.mark * 3.6, 0, Math.PI * 2);
      ctx.fillStyle = '#0a1517'; ctx.fill();
      ctx.strokeStyle = C.station; ctx.lineWidth = 1.6; ctx.stroke();
      if (serviceName && opt.connectors) typedServices.push({ px, py, serviceName });
    }

    // 待拾取物资箱：只显示已探索的。
    for (const crate of o.pickups || []) {
      const typed = siteId(String(crate.id || '').split('/')[0]);
      if (typed && (!showSite(typed, s) || !d.seen.has(key(crate.x, crate.y)))) continue;
      if (!show(crate)) continue;
      const px = t.tx(crate.x), py = t.ty(crate.y);
      if (!within(px, py)) continue;
      diamond(ctx, px, py, opt.mark * 4.2, C.crate, '#2b2208');
    }

    // 已知地标：核心区地标来自出战简报，始终可见；外围的按迷雾。
    // 栈桥与「河岸栈桥」地标几乎重合，合并成一个标记，修复状态直接写进名字。
    const bridge = layout.bridge;
    const nearBridge = z => bridge && Math.hypot(z.x - bridge.x, z.y - bridge.y) < 120;
    const places = [];
    for (const z of [layout.entry, ...(layout.landmarks || [])]) if (z && !places.includes(z)) places.push(z);
    const placed = [];
    const items = [];
    for (const z of places) {
      if (!show(z)) continue;
      const px = t.tx(z.x), py = t.ty(z.y);
      if (!within(px, py)) continue;
      const home = z === layout.entry, br = !home && nearBridge(z);
      const r = home ? opt.mark * 6.4 : br ? opt.mark * 5 : opt.mark * 3.4;
      items.push({ z, px, py, home, br, box: { x: px - r, y: py - r, w: r * 2, h: r * 2 } });
    }
    for (const it of items) {
      const { px, py, home, br, z } = it;
      if (home) {
        ctx.beginPath(); ctx.arc(px, py, opt.mark * 6.4, 0, Math.PI * 2);
        ctx.fillStyle = C.gold; ctx.fill(); ctx.strokeStyle = '#2b2208'; ctx.lineWidth = 1.5; ctx.stroke();
      } else if (br) {
        diamond(ctx, px, py, opt.mark * 5, s.bridgeRepaired ? C.gold : '#e89074', '#2b2208');
      } else {
        ctx.fillStyle = z === layout.exit ? C.gold : '#9ddbd4';
        ctx.fillRect(px - opt.mark * 3.4, py - opt.mark * 3.4, opt.mark * 6.8, opt.mark * 6.8);
        ctx.strokeStyle = '#0a1517'; ctx.lineWidth = 1; ctx.strokeRect(px - opt.mark * 3.4, py - opt.mark * 3.4, opt.mark * 6.8, opt.mark * 6.8);
      }
    }
    if (opt.labels) {
      // 基地与目标地标先挑位置，支援点其次；四个方向都放不下就不写名字，标记本身仍可辨认。
      const order = items.slice().sort((a, b) =>
        (a.home ? 0 : a.z.kind === 'objective' ? 1 : 2) - (b.home ? 0 : b.z.kind === 'objective' ? 1 : 2));
      for (const it of order) {
        const text = it.z.name ? it.z.name + (it.br ? (s.bridgeRepaired ? ' · 已修复' : ' · 未修复') : '') : '';
        if (!text) continue;
        const tw = widthOf(ctx, text, 12, true);
        const cands = [
          { x: it.px + 8, y: it.py - 19 },
          { x: it.px - 8 - tw, y: it.py - 19 },
          { x: it.px - tw / 2, y: it.py - 24 },
          { x: it.px - tw / 2, y: it.py + 10 },
        ];
        for (const c of cands) {
          const box = { x: c.x - 3, y: c.y, w: tw + 6, h: 16 };
          if (box.x < m.x + 2 || box.x + box.w > m.x + m.w - 2 || box.y < m.y + 2 || box.y + box.h > m.y + m.h - 2) continue;
          if (items.some(o => o !== it && hits(o.box, box)) || placed.some(b => hits(b, box))) continue;
          placed.push(box);
          ctx.fillStyle = '#0a1517b8'; ctx.fillRect(box.x, box.y, box.w, box.h);
          label(ctx, text, c.x, c.y + 12, 12, it.home ? C.gold : C.title, 'left', true);
          break;
        }
      }
      // 服务只标记已探索、可交互的真实站点。缩得太小时保留原圆环。
      for (const { px, py, serviceName } of typedServices) {
        const tw = widthOf(ctx, serviceName, 12, true);
        for (const x of [px + 10, px - 10 - tw]) {
          const box = { x: x - 3, y: py - 10, w: tw + 6, h: 16 };
          if (box.x < m.x + 2 || box.x + box.w > m.x + m.w - 2 ||
              box.y < m.y + 2 || box.y + box.h > m.y + m.h - 2 ||
              placed.some(b => hits(b, box)) || items.some(o => hits(o.box, box))) continue;
          placed.push(box);
          ctx.fillStyle = '#0a1517cc'; ctx.fillRect(box.x, box.y, box.w, box.h);
          label(ctx, serviceName, x, py + 2, 12, C.station, 'left', true);
          break;
        }
      }
      // 地区名：贴在范围框上沿，避开地标标记与已有标签。
      for (const rb of regionBoxes) {
        const tw = widthOf(ctx, rb.name, 12, true);
        const cx = rb.x0 + rb.w / 2;
        const cands = [{ x: cx - tw / 2, y: rb.y0 - 20 }, { x: cx - tw / 2, y: rb.y0 + rb.h + 4 }];
        for (const c of cands) {
          const box = { x: c.x - 4, y: c.y, w: tw + 8, h: 16 };
          if (box.x < m.x + 2 || box.x + box.w > m.x + m.w - 2 || box.y < m.y + 2 || box.y + box.h > m.y + m.h - 2) continue;
          if (placed.some(b => hits(b, box)) || items.some(o => hits(o.box, box))) continue;
          placed.push(box);
          ctx.fillStyle = '#0a1517cc'; ctx.fillRect(box.x, box.y, box.w, box.h);
          label(ctx, rb.name, c.x, c.y + 12, 12, rb.infected ? C.red : rb.seen === false ? '#8fa9a2' : '#cfe9df', 'left', true);
          break;
        }
      }
    }
    ctx.restore();
    return placed;
  }

  function regionSeen(d, area) {
    for (const c of d.cells) {
      const h=area.hole;
      if(h&&c.x>=h.x0&&c.x+CELL<=h.x1&&c.y>=h.y0&&c.y+CELL<=h.y1)continue;
      if (c.x + CELL > area.x0 && c.x < area.x1 && c.y + CELL > area.y0 && c.y < area.y1) return true;
    }
    return false;
  }

  function scaleBar(ctx, m, scale, units, text) {
    const w = units * scale;
    const x = m.x + 10, y = m.y + m.h - 12;
    ctx.fillStyle = '#0a1517cc'; ctx.fillRect(x - 4, y - 15, w + 46, 20);
    ctx.strokeStyle = C.muted; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.lineTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y - 5); ctx.stroke();
    label(ctx, text, x + w + 6, y, 11, C.muted);
  }

  function compass(ctx, x, y) {
    ctx.fillStyle = '#0a1517cc';
    ctx.beginPath(); ctx.arc(x, y, 11, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x, y - 8); ctx.lineTo(x + 4.5, y + 5); ctx.lineTo(x, y + 2); ctx.lineTo(x - 4.5, y + 5); ctx.closePath();
    ctx.fillStyle = C.gold; ctx.fill();
    // “北”带底色，压在边缘指向文字上时也读得清。
    ctx.fillStyle = '#0a1517cc'; ctx.fillRect(x - 9, y + 10, 18, 15);
    label(ctx, '北', x, y + 21, 11, C.muted, 'center', true);
  }

  // ---------------------------------------------------------------- 小地图
  function drawMini(ctx, W, H, o, d) {
    const { state: s, view: v, player, layout } = o;
    const p = player.inVehicle || player, home = layout.entry;
    const PX = 14, PY = 12, PW = 252, PH = 286;
    panel(ctx, PX, PY, PW, PH);
    label(ctx, '远征导航', PX + 12, PY + 22, 15, C.title, 'left', true);
    label(ctx, 'T 全图', PX + PW - 12, PY + 22, 12, C.mint, 'right', true);

    const m = { x: PX + 10, y: PY + 31, w: PW - 20, h: 210 };
    const scale = m.w / MINIMAP_SPAN;
    const t = { scale, tx: q => m.x + m.w / 2 + (q - p.x) * scale, ty: q => m.y + m.h / 2 + (q - p.y) * scale };
    v.scale = scale; v.rect = m;

    paintWorld(ctx, m, t, d, o, { grid: false, roadWidth: 2.6, labels: false, mark: 1 });
    ctx.strokeStyle = C.soft; ctx.lineWidth = 1; ctx.strokeRect(m.x + .5, m.y + .5, m.w - 1, m.h - 1);

    const px = clamp(t.tx(p.x), m.x + 9, m.x + m.w - 9), py = clamp(t.ty(p.y), m.y + 9, m.y + m.h - 9);
    arrow(ctx, px, py, p.angle || 0, 10, C.mint, '#0a1719');

    const dx = home.x - p.x, dy = home.y - p.y;
    const dist = Math.round(Math.hypot(dx, dy) / UNIT);
    edgePointer(ctx, m, p.x, p.y, home.x, home.y, C.gold, '基地 ' + dist + 'm');

    compass(ctx, m.x + m.w - 18, m.y + m.h - 30);
    scaleBar(ctx, m, scale, 750, '50 m');

    const here = s.where;
    const line1 = (here?.regionLabel || '外围') + ' · ' + (here?.biomeLabel || '未知地貌');
    label(ctx, line1, PX + 12, PY + PH - 30, 13, C.gold, 'left', true, PW - 24);
    label(ctx, '区块 ' + (here ? here.cx + ', ' + here.cy : '—') + ' · 回基地 ' + dir8(dx, dy) + ' ' + dist + 'm',
      PX + 12, PY + PH - 11, 12, C.muted, 'left', false, PW - 24);
    label(ctx, 'N 隐藏', PX + PW - 12, PY + PH - 11, 12, C.muted, 'right');
  }

  // ---------------------------------------------------------------- 全图
  function drawFull(ctx, W, H, o, d) {
    const { state: s, view: v, player, layout } = o;
    const p = player.inVehicle || player, home = layout.entry;
    ctx.fillStyle = '#04090bc8'; ctx.fillRect(0, 0, W, H);

    const PW = Math.min(1180, W - 40), PH = Math.min(640, H - 64);
    const PX = Math.round((W - PW) / 2), PY = Math.round((H - PH) / 2);
    panel(ctx, PX, PY, PW, PH, '#0d1a1cf8', C.edge, 14);
    label(ctx, '自由远征 · 世界地图', PX + 22, PY + 33, 20, C.title, 'left', true);
    label(ctx, '北 ↑　未探索区域保留迷雾', PX + PW - 22, PY + 32, 13, C.muted, 'right');

    if (o.world.roadConnectionsForChunk) {
      const titleEnd = PX + 22 + widthOf(ctx, '自由远征 · 世界地图', 20, true);
      const fogStart = PX + PW - 22 - widthOf(ctx, '北 ↑　未探索区域保留迷雾', 13, false);
      const legendW = 18 + widthOf(ctx, '聚落接路', 12, false);
      const room = fogStart - titleEnd;
      const x = Math.round(room >= legendW + 24
        ? (titleEnd + fogStart - legendW) / 2 : PX + (PW - legendW) / 2);
      const oneRow = room >= legendW + 24;
      const y = PY + (oneRow ? 32 : 11);
      ctx.fillStyle = C.connector; ctx.fillRect(x, y - 5, 12, 2);
      label(ctx, '聚落接路', x + 18, y, oneRow ? 12 : 10, C.title);
    }

    const sideW = 258, headH = 48, footH = 44;
    const m = { x: PX + 20, y: PY + headH, w: PW - 20 - 20 - sideW - 18, h: PH - headH - footH };
    const side = { x: PX + PW - 20 - sideW, y: PY + headH, w: sideW, h: PH - headH - footH };

    const b = bounds(d, p, home);
    const scale = (v.mode === 'all'
      ? Math.min(m.w / b.w, m.h / b.h) * .94
      : Math.min(m.w / 1750, m.h / 1100)) * v.zoom;
    const cx = (v.mode === 'all' ? b.x : p.x) + v.x, cy = (v.mode === 'all' ? b.y : p.y) + v.y;
    const t = { scale, tx: q => m.x + m.w / 2 + (q - cx) * scale, ty: q => m.y + m.h / 2 + (q - cy) * scale };
    v.scale = scale; v.rect = m;

    paintWorld(ctx, m, t, d, o, { grid: true, connectors: true, roadWidth: clamp(scale * 7, 1.6, 4.5), labels: true, mark: clamp(scale * 1.6, .9, 1.6) });
    ctx.strokeStyle = C.soft; ctx.lineWidth = 1; ctx.strokeRect(m.x + .5, m.y + .5, m.w - 1, m.h - 1);

    const px = clamp(t.tx(p.x), m.x + 10, m.x + m.w - 10), py = clamp(t.ty(p.y), m.y + 10, m.y + m.h - 10);
    const clamped = px !== t.tx(p.x) || py !== t.ty(p.y);
    // 视野扇形 + 玩家箭头
    ctx.save(); ctx.translate(px, py); ctx.rotate(p.angle || 0);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 46, -.5, .5); ctx.closePath();
    ctx.fillStyle = '#96e3cb22'; ctx.fill(); ctx.restore();
    arrow(ctx, px, py, p.angle || 0, 12, C.mint, '#0a1719');
    if (clamped) label(ctx, '你', px, py - 16, 12, C.mint, 'center', true);

    const dx = home.x - p.x, dy = home.y - p.y;
    const dist = Math.round(Math.hypot(dx, dy) / UNIT);
    edgePointer(ctx, m, p.x, p.y, home.x, home.y, C.gold, '基地 ' + dist + 'm');

    compass(ctx, m.x + m.w - 22, m.y + m.h - 30);
    scaleBar(ctx, m, scale, 750, '50 m');

    drawSidebar(ctx, side, o, d, dist, dir8(dx, dy));

    const fy = PY + PH - footH + 26;
    label(ctx, '滚轮缩放 · 拖拽或方向键平移 · R 跟随 · 0 全览 · T / Esc 关闭', PX + 22, fy, 13, C.muted);
    label(ctx, '缩放 ' + Math.round(v.zoom * 100) + '% · ' + (v.mode === 'all' ? '全览' : '跟随'), PX + PW - 22, fy, 13, C.mint, 'right', true);
  }

  function drawSidebar(ctx, side, o, d, dist, dir) {
    const { state: s, player, layout, world } = o;
    const here = s.where, outer = s.outer || {};
    const x = side.x, w = side.w, pad = 14;
    let y = side.y + 6;
    const ix = x + pad, iw = w - pad * 2;

    function head(text) {
      label(ctx, text, ix, y + 12, 12, C.muted, 'left', true);
      ctx.fillStyle = '#ffffff14'; ctx.fillRect(ix, y + 18, iw, 1);
      y += 28;
    }
    function row(left, right, ink = C.title, size = 14) {
      label(ctx, left, ix, y + 15, size, C.muted);
      label(ctx, right, ix + iw, y + 15, size, ink, 'right', true);
      y += 22;
    }

    head('当前位置');
    label(ctx, here?.regionLabel || '外围', ix, y + 17, 18, C.gold, 'left', true, iw);
    y += 24;
    label(ctx, (here?.biomeLabel || '未知地貌') + ' · 区块 ' + (here ? here.cx + ', ' + here.cy : '—'), ix, y + 13, 13, C.title, 'left', false, iw);
    y += 26;

    head('返程');
    label(ctx, '回基地', ix, y + 17, 14, C.muted);
    label(ctx, dir + ' ' + dist + ' m', ix + iw, y + 18, 19, C.gold, 'right', true);
    y += 28;
    const bridge = layout.bridge;
    if (bridge) {
      const tx = here ? Math.abs(here.cx - world.chunkOf(bridge.x, bridge.y).cx) : 99;
      const text = s.bridgeRepaired ? '栈桥已修复 · 可直过河' : tx <= 2 ? '栈桥未修复 · 可南绕' : '栈桥未修复';
      label(ctx, text, ix, y + 13, 13, s.bridgeRepaired ? C.mint : C.red, 'left', false, iw);
      y += 22;
    }

    head('探索进度');
    row('已探索', d.cells.length + ' 格');
    row('地区', (outer.regionsVisited ?? 0) + ' / ' + (outer.regionsTotal ?? 8), C.gold);
    bar(ctx, ix, y - 2, iw, (outer.regionsVisited ?? 0) / (outer.regionsTotal || 8), C.gold);
    y += 12;
    row('地貌', (outer.biomesVisited ?? 0) + ' / ' + (outer.biomesTotal ?? 6), C.mint);
    bar(ctx, ix, y - 2, iw, (outer.biomesVisited ?? 0) / (outer.biomesTotal || 6), C.mint);
    y += 12;
    row('待拾取物资', (outer.waiting ?? 0) + ' 处', C.crate);

    head('物资');
    const half = iw / 2;
    const cell = (cx, name, value, ink) => {
      label(ctx, name, cx, y + 13, 12, C.muted);
      label(ctx, String(value), cx, y + 33, 19, ink, 'left', true);
    };
    cell(ix, '背包', s.carried, C.crate);
    cell(ix + half, '仓库', s.stored, C.title);
    y += 42;
    cell(ix, '废料', s.scrap, C.title);
    cell(ix + half, '货币', s.coins, C.gold);
    y += 42;
    cell(ix, '修理包', s.repairKits, s.repairKits > 0 ? C.mint : C.muted);
    cell(ix + half, '第几趟', (s.trip || 0) + 1, C.title);
    y += 46;

    head('图例');
    const chip = (cx, cy, ink, text, shape) => {
      if (shape === 'diamond') diamond(ctx, cx + 5, cy - 4, 4.6, ink, '#2b2208');
      else if (shape === 'ring') { ctx.beginPath(); ctx.arc(cx + 5, cy - 4, 4, 0, Math.PI * 2); ctx.strokeStyle = ink; ctx.lineWidth = 1.6; ctx.stroke(); }
      else if (shape === 'circle') { ctx.beginPath(); ctx.arc(cx + 5, cy - 4, 5, 0, Math.PI * 2); ctx.fillStyle = ink; ctx.fill(); ctx.strokeStyle = '#2b2208'; ctx.lineWidth = 1; ctx.stroke(); }
      else if (shape === 'arrow') arrow(ctx, cx + 5, cy - 4, -Math.PI / 2, 6, ink, '#0a1719');
      else if (shape === 'square') { ctx.fillStyle = ink; ctx.fillRect(cx + 1, cy - 8, 8, 8); }
      else { ctx.fillStyle = ink; ctx.fillRect(cx, cy - 9, 10, 10); }
      label(ctx, text, cx + 15, cy, 12, C.title);
    };
    let lx = ix;
    for (const [biome, name] of BIOME_LEGEND) {
      chip(lx, y + 12, INK[biome], name, 'block');
      lx += 62;
      if (lx + 58 > ix + iw) { lx = ix; y += 18; }
    }
    y += 20;
    lx = ix;
    chip(lx, y + 12, C.gold, '基地', 'circle'); lx += 62;
    chip(lx, y + 12, '#9ddbd4', '地标', 'square'); lx += 62;
    chip(lx, y + 12, C.crate, '物资箱', 'diamond'); lx += 66;
    chip(lx, y + 12, C.station, '交互站', 'ring');
    y += 18;
    chip(ix, y + 12, C.mint, '你的位置与朝向', 'arrow');
  }

  // ---------------------------------------------------------------- 出战简报世界预览
  // 整个远征世界的外接范围：核心图 + 六处外围地区。简报页据此决定缩放，不依赖已探索格。
  function worldExtent(o) {
    const L = o.layout.level;
    let x0 = 0, y0 = 0, x1 = L.w, y1 = L.h;
    for (const region of o.regions || []) {
      const a = region.area;
      if (!a) continue;
      x0 = Math.min(x0, a.x0); y0 = Math.min(y0, a.y0); x1 = Math.max(x1, a.x1); y1 = Math.max(y1, a.y1);
    }
    return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
  }

  // 简报页：把整张世界图画进一块无面板画布（页头、图例与说明由 DOM 负责）。
  // 与全图共用迷雾、道路、河道、地标与栈桥状态，只是固定为全览、不接受拖拽缩放。
  function drawBriefing(ctx, W, H, o) {
    const { state: s, player, layout, world } = o;
    if (!s || !player || !layout || !world) return;
    const d = ensureCache(s.explored || [], s.seed, world).g;
    const ext = worldExtent(o);
    const pad = 170;
    const scale = Math.min(W / (ext.w + pad * 2), H / (ext.h + pad * 2));
    const cx = (ext.x0 + ext.x1) / 2, cy = (ext.y0 + ext.y1) / 2;
    const m = { x: 0, y: 0, w: W, h: H };
    const t = { scale, tx: q => W / 2 + (q - cx) * scale, ty: q => H / 2 + (q - cy) * scale };

    ctx.save();
    ctx.textBaseline = 'alphabetic';
    ctx.setLineDash([]);
    const placed = paintWorld(ctx, m, t, d, o, {
      grid: true, labels: true, allRegions: true,
      roadWidth: clamp(scale * 7, 1.6, 4.5), mark: clamp(scale * 1.6, .9, 1.6),
    });

    // 核心图边框：让玩家一眼分清「首趟路线」与外围六地区。
    const L = layout.level;
    ctx.strokeStyle = '#d4b77870'; ctx.lineWidth = 1; ctx.setLineDash([6, 4]);
    ctx.strokeRect(t.tx(0) + .5, t.ty(0) + .5, L.w * scale, L.h * scale); ctx.setLineDash([]);
    const tag = '核心区';
    const tw = widthOf(ctx, tag, 12, true);
    const cands = [
      { x: t.tx(0) + 6, y: t.ty(0) + 4 },
      { x: t.tx(0) + 6, y: t.ty(L.h) - 20 },
      { x: t.tx(L.w) - tw - 6, y: t.ty(0) + 4 },
    ];
    for (const c of cands) {
      const box = { x: c.x - 3, y: c.y, w: tw + 6, h: 16 };
      if (box.x < m.x + 2 || box.x + box.w > m.x + m.w - 2 || box.y < m.y + 2 || box.y + box.h > m.y + m.h - 2) continue;
      if (placed.some(b => box.x < b.x + b.w && box.x + box.w > b.x && box.y < b.y + b.h && box.y + box.h > b.y)) continue;
      ctx.fillStyle = '#0a1517cc'; ctx.fillRect(box.x, box.y, box.w, box.h);
      label(ctx, tag, c.x, c.y + 12, 12, C.gold, 'left', true);
      break;
    }

    ctx.strokeStyle = C.soft; ctx.lineWidth = 1; ctx.strokeRect(m.x + .5, m.y + .5, m.w - 1, m.h - 1);

    const p = player.inVehicle || player;
    const px = clamp(t.tx(p.x), m.x + 10, m.x + m.w - 10), py = clamp(t.ty(p.y), m.y + 10, m.y + m.h - 10);
    ctx.save(); ctx.translate(px, py); ctx.rotate(p.angle || 0);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 40, -.5, .5); ctx.closePath();
    ctx.fillStyle = '#96e3cb1a'; ctx.fill(); ctx.restore();
    arrow(ctx, px, py, p.angle || 0, 12, C.mint, '#0a1719');
    label(ctx, '你', px, py - 16, 12, C.mint, 'center', true);

    // 整张世界图始终完整可见，基地一定在图内，所以不需要图外指向箭头。
    compass(ctx, m.x + m.w - 22, m.y + m.h - 30);
    scaleBar(ctx, m, scale, 750, '50 m');
    ctx.restore();
  }

  // ---------------------------------------------------------------- 入口
  function draw(ctx, W, H, o) {
    const { state: s, view: v, player, layout, world } = o;
    if (!s || !player || !world) return;
    const p = player.inVehicle || player;
    const c = ensureCache(s.explored || [], s.seed, world);
    const d = c.g;
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    ctx.setLineDash([]);
    if (v.open) drawFull(ctx, W, H, o, d);
    else if (!v.hidden) drawMini(ctx, W, H, o, d);
    ctx.restore();
  }

  g.ExpeditionNavigation = Object.freeze({ view, recenter, overview, panBy, zoomBy, draw, geometry, bounds, worldExtent, drawBriefing });
})(typeof window === 'undefined' ? globalThis : window);
