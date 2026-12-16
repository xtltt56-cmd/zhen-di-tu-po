(function (global) {
  'use strict';

  // 自由远征 · 出战准备（简报）页。
  // 只在 #preparation[data-mode=expedition] 下生效：战役、训练、前线、丧尸的准备页完全不受影响。
  // 数据来自 ExpeditionMode.briefing()（只读推演存档），世界预览与游戏内全图同源；
  // 未探索区保留迷雾，不泄露没走过地方的物资箱与交互站。
  const UNIT = 15;            // 1 米 = 15 游戏单位
  const MAP_W = 760, MAP_H = 396;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dir8 = (dx, dy) => ['东', '东南', '南', '西南', '西', '西北', '北', '东北'][((Math.round(Math.atan2(dy, dx) * 4 / Math.PI) % 8) + 8) % 8];
  const meter = n => Math.round(n / UNIT);
  const ratio = (value, total) => (total > 0 ? Math.min(100, Math.max(0, Math.round(value / total * 100))) : 0);

  const CONTROLS = [
    ['W A S D', '移动'],
    ['空格', '跳跃（可越过矮石块 / 倒木）'],
    ['F', '交互 · 拾取 · 入库 · 砍树 · 修桥'],
    ['Q / E', '切换装备'],
    ['I', '装备栏'],
    ['R / G', '换弹 / 手雷'],
    ['C', '切换镜头角度'],
    ['T', '全图 · 实时跟踪'],
    ['N', '显示 / 隐藏小地图'],
    ['Tab', '远征进度面板'],
    ['滚轮 · 拖拽 · 方向键', '全图缩放与平移'],
    ['= / -', '全图缩放'],
    ['0 / R', '全图全览 / 跟随'],
    ['Esc', '关闭全图 / 暂停'],
  ];
  const TIPS = [
    '背包里的物资要带回基地，在回收终端按 F 入库才算数：每件入库同时进仓库、废料 +1、货币 +4。',
    '固定地标之外还能逐步发现新的种子聚落；地图保留探索记录，未到访的随机地点不会提前显示。',
    '工作台用 2 废料制作修理包，拆解台拆 1 件物资得 1 废料，摊亭 12 货币卖修理包；修好栈桥可直达东岸，否则走南侧绕行道。',
    '远征独立存档，与战役进度互不影响。第二趟起进入警戒区会暴露，失败只丢掉背包里最后一件物资，遗落物可返回拾回。',
  ];

  let live = null; // 当前简报页的 { canvas, data }，窗口尺寸变化时重画

  // ------------------------------------------------------------ 读取只读数据
  function read() {
    const mode = global.ExpeditionMode;
    if (!mode?.briefing || !global.ExpeditionWorld || !global.ExpeditionNavigation?.drawBriefing) return null;
    const b = mode.briefing();
    if (!b) return null;
    const layout = mode.layout, home = layout.entry;
    const pos = b.position || { x: home.x, y: home.y, angle: 0 };
    const chunk = global.ExpeditionWorld.chunkOf(pos.x, pos.y);
    const saved = b.state;
    return {
      b, layout, home, pos, chunk,
      dist: meter(Math.hypot(home.x - pos.x, home.y - pos.y)),
      dir: dir8(home.x - pos.x, home.y - pos.y),
      where: b.where,
      place: b.where ? `${b.where.regionLabel || '外围'} · ${b.where.biomeLabel || '未知地貌'}` : '基地 · 核心区',
      equipment: describeEquipment(saved.equipment),
    };
  }

  function describeEquipment(eq) {
    const entry = global.ExpeditionEquipment?.entries?.[eq?.selected];
    if (!entry) return null;
    const detail = entry.kind === 'melee' ? '近战 · 无弹药'
      : entry.kind === 'throw' ? `${eq.grenades ?? 0} 枚`
      : `${eq.ammo?.[eq.selected] ?? 0} / ${eq.reserve?.[eq.selected] ?? 0}`;
    return { name: entry.name, detail, grenades: eq.grenades ?? 0 };
  }

  // ------------------------------------------------------------ 结构
  function fact(label, value, tone) {
    return `<div${tone ? ` class="${tone}"` : ''}><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;
  }
  function stock(label, value, tone, detail) {
    return `<li class="${tone || ''}"><span>${esc(label)}</span><b>${esc(value)}</b>${detail ? `<small>${esc(detail)}</small>` : ''}</li>`;
  }
  function progress(label, value, text, ink) {
    const bar = value === null ? '' : `<i class="${ink}" style="--exp-bar:${ratio(value, 1)}%"></i>`;
    return `<div class="exp-progress"><div><span>${esc(label)}</span><b>${esc(text)}</b></div>${bar}</div>`;
  }

  function columns(d) {
    const { b, layout, home } = d;
    const s = b.state, outer = b.outer, obj = b.objective;
    const bridge = layout.bridge;
    const trip = s.trip === 0 ? '首趟' : `第 ${s.trip + 1} 趟`;
    const done = `已完成 ${s.completedTrips || 0} 趟 · 失败 ${s.failedTrips || 0} 次`;
    const save = b.lastSaveError ? b.lastSaveError
      : b.archived ? '独立远征存档 · 读取正常' : '尚无存档 · 本次为首次出战';
    const deposit = s.lastDeposit && Number.isFinite(s.lastDeposit.at)
      ? `第 ${(s.lastDeposit.trip || 0) + 1} 趟入库 ${s.lastDeposit.amount} 件 · ${new Date(s.lastDeposit.at).toLocaleString('zh-CN', { hour12: false })}`
      : '本次尚未入库';

    const facts = [
      fact('当前位置', d.place, 'exp-strong'),
      fact('所在区块', `区块 ${d.chunk.cx}, ${d.chunk.cy}`),
      fact('回基地', `${d.dir} ${d.dist} m`, 'exp-strong'),
      fact('第几趟', `${trip}（${done}）`),
      fact('栈桥', s.bridgeRepaired ? '已修复 · 可直过河' : '未修复 · 可南绕'),
      fact('外围物资', `${outer.waiting} 处待拾取 / 共 ${outer.crates} 处`),
      fact('上次入库', deposit),
      fact('存档', save, b.lastSaveError ? 'exp-warn' : ''),
    ].join('');

    const stocks = [
      stock('背包', `${b.carried} 件`, b.carried > 0 ? 'exp-crate' : ''),
      stock('仓库', `${s.stored} 件`),
      stock('废料', String(s.scrap)),
      stock('货币', String(s.coins), 'exp-gold'),
      stock('修理包', String(s.repairKits), s.repairKits > 0 ? 'exp-mint' : 'exp-dim'),
      stock('当前装备', d.equipment ? d.equipment.name : '—', '', d.equipment ? d.equipment.detail : ''),
    ].join('');

    const bars = [
      progress('已探索', null, `${(s.explored || []).length} 格`, ''),
      progress('固定地区', outer.regionsVisited / (outer.regionsTotal || 8), `${outer.regionsVisited} / ${outer.regionsTotal}`, 'exp-gold'),
      progress('地貌', outer.biomesVisited / (outer.biomesTotal || 6), `${outer.biomesVisited} / ${outer.biomesTotal}`, 'exp-mint'),
      progress('外围物资', (outer.crates - outer.waiting) / (outer.crates || 1), `已拾 ${outer.crates - outer.waiting} / ${outer.crates}`, 'exp-crate'),
    ].join('');

    const controls = CONTROLS.map(([key, text]) => `<div><dt><kbd>${esc(key)}</kbd></dt><dd>${esc(text)}</dd></div>`).join('');
    const tips = TIPS.map(tip => `<li>${esc(tip)}</li>`).join('');
    const caption = '已探索区按地貌着色，未探索区保留迷雾；物资箱与交互站只显示走过的地方。';

    return `
      <header class="exp-goal">
        <div><span class="exp-tag">本次目标</span><h1 id="prep-title" tabindex="-1">${esc(obj.title)}</h1></div>
        <div><p class="exp-goal-status">${esc(obj.status)}</p><p class="exp-goal-hint">${esc(obj.hint)}</p></div>
      </header>
      <main class="prep-mission exp-main">
        <figure class="exp-figure">
          <div class="exp-maphead"><span>自由远征 · 世界预览</span><span>北 ↑　未探索区域保留迷雾</span></div>
          <canvas class="exp-map" width="${MAP_W}" height="${MAP_H}" role="img" aria-label="${esc(caption)}"></canvas>
          <figcaption>${esc(caption)}</figcaption>
        </figure>
        <section class="exp-keys"><h3>操作提示</h3><dl class="prep-controls exp-controls">${controls}</dl></section>
        <ul class="prep-tips exp-tips">${tips}</ul>
      </main>
      <aside class="prep-intel exp-intel">
        <section class="prep-section"><h3>本次出战</h3><dl class="prep-facts">${facts}</dl></section>
        <section class="prep-section"><h3>物资</h3><ul class="exp-stock">${stocks}</ul></section>
        <section class="prep-section"><h3>探索进度</h3><div class="exp-bars">${bars}</div></section>
      </aside>`;
  }

  // ------------------------------------------------------------ 绘制世界预览
  function paint() {
    if (!live) return;
    const { canvas, data } = live;
    if (!canvas.isConnected) { live = null; return; }
    const cssW = Math.max(320, Math.round(canvas.clientWidth || MAP_W));
    const cssH = Math.round(cssW * MAP_H / MAP_W);
    const dpr = Math.min(3, Math.max(1, global.devicePixelRatio || 1));
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    canvas.style.height = cssH + 'px';
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    global.ExpeditionNavigation.drawBriefing(ctx, cssW, cssH, {
      state: data.b.state, player: data.pos, layout: data.layout, world: global.ExpeditionWorld,
      stations: data.b.stations, regions: data.b.regions, pickups: data.b.pickups,
    });
  }

  // ------------------------------------------------------------ 入口
  function decorate(root) {
    const columnsEl = root?.querySelector('.prep-columns');
    if (!columnsEl) return false;
    const data = read();
    if (!data) return false; // 读不到存档时保留通用准备页，不让玩家卡在空白页
    columnsEl.classList.add('exp-columns');
    columnsEl.innerHTML = columns(data);
    global.ExpeditionRoster?.mount(columnsEl,data.b.state.character);
    live = { canvas: columnsEl.querySelector('canvas.exp-map'), data };
    paint();
    return true;
  }

  // 窗口尺寸变化后重画一次：canvas 按 CSS 宽度定分辨率，避免拉伸发糊。
  if (typeof addEventListener === 'function') {
    addEventListener('resize', () => { if (live && global.GamePreparation?.isOpen()) paint(); });
  }

  global.ExpeditionBriefing = Object.freeze({ decorate, paint });
})(window);
