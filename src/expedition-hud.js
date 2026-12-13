(function (g) {
  'use strict';

  // 自由远征 HUD：只突出地区、返程目标、背包、仓库、废料和当前交互。
  // 战役的护甲 / 手雷 / 增援点 / 呼叫增援在这里不成立，全部不再绘制。
  const FONT = '"Microsoft YaHei",sans-serif';
  const UNIT = 15;
  const C = {
    panel: '#0e1b1df2', edge: '#4f7f76', soft: '#335650',
    title: '#e9f7ee', muted: '#9dbdb3', gold: '#f3ce84', mint: '#96e3cb',
    red: '#ffa18d', blue: '#9ed3fa', crate: '#ffd978', warn: '#ff9d86',
  };
  const DIRECTIONS = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
  const dirOf = (dx, dy) => DIRECTIONS[(Math.round(Math.atan2(dy, dx) * 4 / Math.PI) + 10) % 8];
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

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
  function diamond(ctx, x, y, r, fill, edge) {
    ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = 1.2; ctx.stroke(); }
  }
  function bar(ctx, x, y, w, progress, ink, h = 5) {
    ctx.fillStyle = '#24393b'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = ink; ctx.fillRect(x, y, w * clamp(progress, 0, 1), h);
  }

  // ---------------------------------------------------------------- 目标横幅
  function objectiveBanner(ctx, W, o) {
    const { objective, player } = o;
    if (!objective) return;
    const actor = player.inVehicle || player;
    const target = objective.target;
    const w = 430, h = objective.hint ? 88 : 66;
    const x = Math.round((W - w) / 2), y = 12;
    panel(ctx, x, y, w, h, C.panel, '#6f8f6a');
    diamond(ctx, x + 20, y + 23, 6, C.gold, '#2b2208');
    label(ctx, objective.title, x + 34, y + 29, 18, C.gold, 'left', true, w - 52);
    if (objective.status) label(ctx, objective.status, x + 20, y + 51, 13, C.title, 'left', false, w - 150);
    if (target) {
      const dx = target.x - actor.x, dy = target.y - actor.y;
      const text = dirOf(dx, dy) + ' · ' + Math.round(Math.hypot(dx, dy) / UNIT) + ' m';
      label(ctx, text, x + w - 18, y + 51, 13, C.mint, 'right', true);
    }
    if (objective.hint) label(ctx, objective.hint, x + 20, y + 72, 12, C.muted, 'left', false, w - 40);
  }

  // ---------------------------------------------------------------- 左下：生命与装备
  function vitals(ctx, W, H, o) {
    const { player, equipment } = o;
    const w = 252, h = 80, x = 14, y = H - 14 - h;
    panel(ctx, x, y, w, h);
    const hp = Math.max(0, Math.ceil(player.hp));
    const ink = hp <= 30 ? C.red : C.mint;
    label(ctx, '生命', x + 14, y + 25, 15, C.title, 'left', true);
    label(ctx, hp + ' / 100', x + w - 14, y + 25, 15, ink, 'right', true);
    bar(ctx, x + 14, y + 33, w - 28, hp / 100, ink);
    const entry = equipment?.entries?.[player.weapon];
    label(ctx, '装备', x + 14, y + 61, 13, C.muted);
    label(ctx, entry ? entry.name : '—', x + 52, y + 61, 14, C.gold, 'left', true);
    label(ctx, entry ? equipment.describe(player, player.weapon) : '', x + w - 14, y + 61, 13, C.title, 'right');
    label(ctx, 'I 装备 · Q / E 切换', x + 14, y + 73, 11, C.muted);
  }

  // ---------------------------------------------------------------- 右下：物资
  function cargo(ctx, W, H, o) {
    const { state: s, layout } = o;
    const w = 252, h = 114, x = W - 14 - w, y = H - 14 - h;
    panel(ctx, x, y, w, h);
    label(ctx, s.atBoard ? 'B 建设  H 地堡  Lv.'+s.baseLevel : '物资 · 基地 Lv.'+s.baseLevel, x + 14, y + 24, 14, s.atBoard?C.gold:C.title, 'left', true);
    label(ctx, s.atBoard&&s.life?globalThis.ExpeditionLife.clock(s.life.minute).slice(-5):'第 ' + ((s.trip || 0) + 1) + ' 趟', x + w - 14, y + 24, 13, C.mint, 'right', true);
    ctx.fillStyle = '#ffffff14'; ctx.fillRect(x + 14, y + 32, w - 28, 1);
    const half = (w - 28) / 2;
    const cell = (cx, row, name, value, ink) => {
      const cy = y + 53 + row * 24;
      label(ctx, name, cx, cy, 13, C.muted);
      label(ctx, String(value), cx + 62, cy, 16, ink, 'left', true);
    };
    cell(x + 14, 0, '背包', s.carried, s.carried > 0 ? C.crate : C.title);
    cell(x + 14 + half, 0, '仓库', s.stored, C.title);
    cell(x + 14, 1, '废料', s.scrap, C.title);
    cell(x + 14 + half, 1, '货币', s.coins, C.gold);
    cell(x + 14, 2, '修理包', s.repairKits, s.repairKits > 0 ? C.mint : C.muted);
    const bridge = layout.bridge;
    if (bridge) {
      const cy = y + 53 + 2 * 24;
      label(ctx, '栈桥', x + 14 + half, cy, 13, C.muted);
      label(ctx, s.bridgeRepaired ? '已修复' : '未修复', x + 14 + half + 62, cy, 14, s.bridgeRepaired ? C.mint : C.red, 'left', true);
    }
  }

  // ---------------------------------------------------------------- 顶部按键提示
  function keyHints(ctx, W) {
    const text = 'T 全图 · N 小地图 · Tab 进度 · I 装备 · Esc 暂停';
    const w = Math.ceil(widthOf(ctx, text, 13)) + 28, h = 30;
    const x = W - 14 - w, y = 12;
    panel(ctx, x, y, w, h, C.panel, C.soft, 8);
    label(ctx, text, x + 14, y + 20, 13, C.muted);
  }

  // ---------------------------------------------------------------- 交互提示
  function promptBar(ctx, W, H, o, yOverride) {
    const prompt = o.prompt;
    if (!prompt) return;
    const danger = prompt.key === '!';
    const text = (danger ? '' : prompt.key + '  ') + prompt.text;
    const w = Math.min(W - 60, Math.ceil(widthOf(ctx, text, 15, true)) + 40);
    const h = 38, x = Math.round((W - w) / 2), y = yOverride ?? (H - 14 - h);
    panel(ctx, x, y, w, h, danger ? '#2a1310f2' : C.panel, danger ? C.warn : '#6f8f6a', 9);
    if (danger) diamond(ctx, x + 20, y + 19, 6, C.warn, '#2b0f0a');
    label(ctx, text, danger ? x + 34 : W / 2, y + 25, 15, danger ? C.warn : '#f1f7d9', danger ? 'left' : 'center', true, w - (danger ? 48 : 28));
  }

  // ---------------------------------------------------------------- 小地图隐藏时的定位条
  function locateChip(ctx, o) {
    const { state: s, player, layout } = o;
    const p = player.inVehicle || player, home = layout.entry, here = s.where;
    const dx = home.x - p.x, dy = home.y - p.y;
    const dist = Math.round(Math.hypot(dx, dy) / UNIT);
    const text = (here?.regionLabel || '外围') + ' · ' + (here?.biomeLabel || '未知地貌') + ' · 回基地 ' + dirOf(dx, dy) + ' ' + dist + 'm';
    const tail = 'N 显示地图';
    const w = Math.ceil(widthOf(ctx, text, 13, true)) + Math.ceil(widthOf(ctx, tail, 12)) + 46, h = 30;
    panel(ctx, 14, 12, w, h, C.panel, C.soft, 8);
    label(ctx, text, 28, 32, 13, C.gold, 'left', true);
    label(ctx, tail, 14 + w - 14, 32, 12, C.muted, 'right');
  }

  // ---------------------------------------------------------------- Tab：远征进度
  function progressPanel(ctx, W, o) {
    const { state: s, world, objective } = o;
    const w = 306, x = W - 14 - w, y = 50;
    const regions = [...(world.CORE_REGIONS || []), ...(world.OUTER_REGIONS || [])];
    const biomes = world.BIOMES_V2 || [];
    const rows = Math.ceil(regions.length / 2);
    const biomeRows = Math.ceil(biomes.length / 3);
    const h = 178 + rows * 22 + (regions.length % 2 ? 22 : 0) + biomeRows * 22 + (biomes.length % 3 ? 22 : 0);
    panel(ctx, x, y, w, h);
    const ix = x + 16, iw = w - 32;
    label(ctx, '远征进度', ix, y + 27, 16, C.title, 'left', true);
    label(ctx, 'Tab 收起', x + w - 16, y + 26, 12, C.mint, 'right');
    ctx.fillStyle = '#ffffff14'; ctx.fillRect(ix, y + 36, iw, 1);

    label(ctx, '当前目标', ix, y + 58, 12, C.muted, 'left', true);
    label(ctx, objective?.title || '—', ix, y + 78, 14, C.gold, 'left', true, iw);

    label(ctx, '地区 ' + (s.outer?.regionsVisited ?? 0) + ' / ' + (s.outer?.regionsTotal ?? 8), ix, y + 106, 12, C.muted, 'left', true);
    let cy = y + 126;
    regions.forEach((region, i) => {
      const cx = ix + (i % 2) * (iw / 2);
      const on = (s.visitedRegions || []).includes(region.id);
      ctx.beginPath(); ctx.arc(cx + 6, cy - 4, 5, 0, Math.PI * 2);
      ctx.fillStyle = on ? C.mint : '#24393b'; ctx.fill();
      label(ctx, region.name, cx + 18, cy, 13, on ? C.title : C.muted, 'left', false, iw / 2 - 24);
      if (i % 2 === 1) cy += 22;
    });
    if (regions.length % 2) cy += 22;

    label(ctx, '地貌 ' + (s.outer?.biomesVisited ?? 0) + ' / ' + (s.outer?.biomesTotal ?? 6), ix, cy + 6, 12, C.muted, 'left', true);
    cy += 26;
    biomes.forEach((biome, i) => {
      const cx = ix + (i % 3) * (iw / 3);
      const on = (s.visitedBiomes || []).includes(biome);
      ctx.beginPath(); ctx.arc(cx + 6, cy - 4, 5, 0, Math.PI * 2);
      ctx.fillStyle = on ? C.gold : '#24393b'; ctx.fill();
      label(ctx, world.BIOME_LABELS?.[biome] || biome, cx + 18, cy, 13, on ? C.title : C.muted, 'left', false, iw / 3 - 24);
      if (i % 3 === 2) cy += 22;
    });
    if (biomes.length % 3) cy += 22;

    label(ctx, '外围待拾取物资 ' + (s.outer?.waiting ?? 0) + ' 处 · 已探索 ' + (s.explored?.length ?? 0) + ' 格',
      ix, cy + 14, 12, C.muted, 'left', false, iw);
  }

  function crosshair(ctx, o) {
    const { mouse, pointerVisible } = o;
    if (!pointerVisible || mouse.x < 8 || mouse.x > o.W - 8 || mouse.y < 8 || mouse.y > o.H - 8) return;
    ctx.save(); ctx.translate(mouse.x, mouse.y);
    ctx.beginPath();
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(x * 4, y * 4); ctx.lineTo(x * 8, y * 8); }
    ctx.strokeStyle = '#13221d'; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = '#ecf7ee'; ctx.lineWidth = 1; ctx.stroke();
    ctx.restore();
  }

  // ---------------------------------------------------------------- 入口
  function draw(ctx, W, H, o) {
    if (!o || !o.player || !o.state) return;
    ctx.save();
    ctx.globalAlpha = 1; ctx.textBaseline = 'alphabetic'; ctx.lineCap = 'butt'; ctx.shadowBlur = 0; ctx.setLineDash([]);
    if (o.view?.open) {
      // 全图打开时只画地图，不再叠旧 HUD，避免两套导航同时出现。
      g.ExpeditionNavigation.draw(ctx, W, H, o);
      promptBar(ctx, W, H, o, H - 44);
      ctx.restore();
      return;
    }
    objectiveBanner(ctx, W, o);
    keyHints(ctx, W);
    vitals(ctx, W, H, o);
    cargo(ctx, W, H, o);
    if (o.progressOpen) progressPanel(ctx, W, o);
    if (o.view?.hidden) locateChip(ctx, o);
    promptBar(ctx, W, H, o);
    if (o.state.lastSaveError) {
      label(ctx, o.state.lastSaveError, 16, H - 14 - 80 - 12, 12, C.warn, 'left', false, 520);
    }
    g.ExpeditionNavigation.draw(ctx, W, H, o);
    crosshair(ctx, Object.assign({ W, H }, o));
    ctx.restore();
  }

  g.ExpeditionHUD = Object.freeze({ draw });
})(typeof window === 'undefined' ? globalThis : window);
