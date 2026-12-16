(function (global) {
  'use strict';

  // The home screen delegates to the existing buttons; it never creates a second
  // game loop, writes progress, or duplicates mode initialization.
  // The packager changes this marker only in the staged Phase 1 build.
  const enableExpeditionPreview = true; // release-channel-marker
  const modes = [
    { id: 'expedition', name: '自由远征', icon: 'expedition', action: '开始远征', primary: true,
      description: '从自己的基地出发，沿路标走到村镇和河岸栈桥，带回物资入库；沿途有固定地标，向外还会遇见按世界种子生成的聚落。',
      details: '主玩法 · 独立远征存档 · 固定地标 · 外围聚落 · 六类地貌', controls: 'WASD 移动 · 空格跳跃 · F 交互/砍树 · T 地图 · Esc 暂停' },
    { id: 'campaign', name: '战役行动', icon: 'tank', target: 'start', action: '开始行动',
      description: '亲自进入战场，驾驶载具完成九关突围任务。',
      details: '9 个关卡 / 单人作战 / 自动存档', controls: 'WASD 移动 · 鼠标射击 · F 互动' },
    { id: 'frontline', name: '战线指挥', icon: 'squad', target: 'frontline', action: '选择战役',
      description: '集结步兵与装甲部队，争夺战壕，突破敌军总部。',
      details: '7 场战役 / 战壕指挥 / 逐关解锁', controls: '鼠标部署 · 战壕箭头指挥推进与后撤' },
    { id: 'duel', name: '本地双人', icon: 'duel', target: 'frontline-duel', action: '开始对抗',
      description: '同一台电脑，红蓝双方以相同的经济与兵种争夺战线。',
      details: '同机双人 / 红蓝对抗 / 对称经济', controls: '红方键盘 · 蓝方鼠标' },
    { id: 'zombie', name: '丧尸围城', icon: 'bio', target: 'zombie', action: '进入围城',
      description: '守住兵工厂，集结援军、修筑防线，迎击不断升级的尸潮。',
      details: '无限挑战 / 血月尸潮 / 城区防守', controls: 'WASD 移动 · 鼠标射击 · 功能键选择援军' },
    { id: 'training', name: '训练场', icon: 'target', target: 'training', action: '进入训练场',
      description: '熟悉武器与各种载具，在不会还击的标靶间自由练习。',
      details: '自由训练 / 载具试驾 / 固定标靶', controls: 'F 上下车 · O 重置标靶 · P 补给' },
  ].filter(mode => enableExpeditionPreview || mode.id !== 'expedition');
  const arcadeModes = modes.filter(mode=>['duel','frontline','zombie'].includes(mode.id));
  const mainModes = [...modes.filter(mode=>!arcadeModes.includes(mode)),
    {id:'arcade',name:'娱乐模式',icon:'duel',action:'选择娱乐玩法',description:'在同一处选择双人对抗、战壕模式或丧尸围城。',details:'三种独立玩法 · 各自保留进度',controls:'选择玩法后查看原有出战说明'},
    {id:'guide',name:'游戏图鉴',icon:'archive',action:'打开图鉴',description:'查阅阵地突围中的载具、单位、武器与聚落。',details:'四类条目 · 支持分类与搜索',controls:'图鉴只用于查阅，不改变关卡解锁或存档'},
  ];
  const icons = {
    archive:'<path d="M3 5a3 3 0 0 1 3-2h6v17H6a3 3 0 0 0-3 2zm18 0a3 3 0 0 0-3-2h-6v17h6a3 3 0 0 1 3 2zM6 7h3m-3 4h3m6-4h3m-3 4h3"/>',
    expedition: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5 5-2ZM12 1v2m0 18v2M1 12h2m18 0h2"/>',
    tank: '<path d="M3 14h16l2 3-2 3H5l-3-3zM8 14V9h7l3 5M14 9V7h9"/><circle cx="6" cy="17" r="1"/><circle cx="11" cy="17" r="1"/><circle cx="16" cy="17" r="1"/>',
    squad: '<circle cx="12" cy="6" r="3"/><circle cx="4" cy="10" r="2"/><circle cx="20" cy="10" r="2"/><path d="M7 21v-7a5 5 0 0 1 10 0v7M1 21v-5a3 3 0 0 1 4-3M23 21v-5a3 3 0 0 0-4-3M10 16v5m4-5v5"/>',
    duel: '<circle cx="7" cy="7" r="3"/><circle cx="17" cy="7" r="3"/><path d="M2 21v-5a5 5 0 0 1 10 0v5M12 21v-5a5 5 0 0 1 10 0v5"/>',
    bio: '<circle cx="12" cy="12" r="2"/><path d="M8 3a5 5 0 0 0 8 0M4 10a5 5 0 0 0 4 9M20 10a5 5 0 0 1-4 9M8 3c-4 1-5 6-1 9m9-9c4 1 5 6 1 9M4 10c-4 3-2 9 3 10m13-10c4 3 2 9-3 10M8 19c1 4 7 4 8 0"/>',
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/><path d="M12 1v5m0 12v5M1 12h5m12 0h5"/>',
  };
  function icon(name) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
  }
  let installed = false;
  function install(state) {
    function initialize() {
      try { mount(state); }
      catch (error) {
        console.error('首页初始化失败', error);
        global.GameHomeBoot?.fail('首页初始化失败，请重新加载；若仍失败，请检查游戏文件是否完整。');
      }
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initialize, { once: true });
    } else initialize();
  }
  function mount(state) {
    if (installed) return;
    const menu = document.querySelector('#menu');
    const legacy = menu?.querySelector('.panel');
    const required = ['start', 'continue-campaign', 'level-select', 'frontline', 'frontline-duel', 'zombie', 'training', 'help', 'settings', 'audio-toggle'];
    // Do not reveal a partial menu or fall back to the old visual surface.
    if (!legacy || required.some(id => !document.getElementById(id))) throw new Error('缺少游戏模式入口');
    if (getComputedStyle(menu).getPropertyValue('--home-style-ready').trim() !== '1') throw new Error('首页样式未加载');
    const home = document.createElement('div');
    home.className = 'command-home';
    home.innerHTML = `
      <div class="home-backdrop" aria-hidden="true"></div>
      <div class="home-atmosphere" aria-hidden="true"></div>
      <header class="home-brand"><h1>阵地突围</h1><p>联合兵种作战</p></header>
      <nav class="home-modes" aria-label="选择游戏模式">
        ${mainModes.map(mode => `<button type="button" class="home-mode" data-mode="${mode.id}" aria-pressed="false">${icon(mode.icon)}<span>${mode.name}</span>${mode.primary ? '<small class="home-mode-tag">主玩法</small>' : ''}</button>`).join('')}
      </nav>
      <div class="home-tools" aria-label="游戏工具"></div>
      <main class="home-brief" aria-labelledby="home-title">
        <h2 id="home-title"></h2><p class="home-description"></p>
        <p class="home-details"></p><p class="home-progress"></p>
        <div class="home-actions"><button type="button" id="home-launch" class="home-action primary"></button><button type="button" id="home-levels" class="home-action">选择关卡</button><button type="button" id="home-preview" class="home-action" hidden>试玩 3D 样板</button></div>
      </main>
      <footer class="home-footer"><span class="home-save">本机自动存档</span><span class="home-controls"></span></footer>`;
    let expedition = null;
    if (enableExpeditionPreview) {
      expedition = document.createElement('dialog');
      expedition.className = 'home-expedition-dialog';
      expedition.setAttribute('aria-labelledby', 'expedition-heading');
      expedition.innerHTML = '<p class="expedition-kicker">主玩法</p><h2 id="expedition-heading">自由远征</h2><p>从基地出发，沿路标走到村镇和河岸栈桥，拾取物资后返回基地入库；核心区外可探索固定地标与按世界种子生成的聚落。</p><ol><li><strong>基地整备</strong><span>从自己的基地轻装出发。</span></li><li><strong>探索搜集</strong><span>沿路标到村镇、河岸栈桥拾取物资，再深入外围寻找新聚落。</span></li><li><strong>撤离带回</strong><span>把物资带回基地，在回收终端入库。</span></li></ol><div class="expedition-launch-row"><button type="button" class="home-action primary" id="expedition-start">开始远征</button><form method="dialog"><button autofocus class="home-action">返回主菜单</button></form></div>';
      const options=document.createElement('details');
      options.innerHTML='<summary>种子世界（独立存档）</summary><p id="expedition-slot-info"></p><div class="expedition-launch-row"><label>种子 <input id="expedition-world-seed" type="text" inputmode="numeric" maxlength="10" placeholder="0–4294967295"></label><button id="expedition-seed-random" class="home-action" type="button">抽取种子</button><button id="expedition-seed-open" class="home-action" type="button">进入种子世界</button><button id="expedition-main-slot" class="home-action" type="button" hidden>回主世界</button></div><p id="expedition-seed-status" role="status"></p>';
      const url=new URL(location.href),slot=url.searchParams.get('worldSlot');
      const valid=/^\d+$/.test(slot||'')&&Number(slot)<=0xffffffff;
      const field=options.querySelector('#expedition-world-seed');
      options.querySelector('#expedition-slot-info').textContent=valid?'当前独立世界：种子 '+slot+'。普通开始会继续此世界。':'当前为主世界。打开其他种子不会覆盖主世界进度。';
      if(valid)options.open=true;
      if(valid)field.value=slot;
      const route=v=>{const next=new URL(location.href);next.searchParams.delete('seed');next.searchParams.delete('fromDaily');if(v===null)next.searchParams.delete('worldSlot');else next.searchParams.set('worldSlot',String(v));location.assign(next.href);};
      options.querySelector('#expedition-seed-random').onclick=()=>{field.value=String(crypto.getRandomValues(new Uint32Array(1))[0]);};
      options.querySelector('#expedition-seed-open').onclick=()=>{
        if(!/^\d{1,10}$/.test(field.value.trim())||Number(field.value)>0xffffffff){options.querySelector('#expedition-seed-status').textContent='请输入 0 到 4294967295 的整数。';return;}
        route(Number(field.value));
      };
      const back=options.querySelector('#expedition-main-slot');
      back.hidden=!valid;back.onclick=()=>route(null);
      expedition.appendChild(options);
      home.appendChild(expedition);
    }
    const arcade=document.createElement('dialog');
    arcade.id='home-arcade-dialog';arcade.className='home-aux home-arcade-dialog';
    arcade.setAttribute('aria-labelledby','home-arcade-heading');
    arcade.innerHTML='<div class="aux-head"><div><p>ARCADE · 阵地突围</p><h2 id="home-arcade-heading">娱乐模式</h2></div><form method="dialog"><button type="submit" class="home-action">返回</button></form></div><div class="arcade-choices">'+
      arcadeModes.map(mode=>'<button type="button" class="arcade-option" data-arcade-mode="'+mode.id+'">'+icon(mode.icon)+'<strong>'+({duel:'双人模式',frontline:'战壕模式',zombie:'丧尸围城'}[mode.id])+'</strong><span>'+mode.description+'</span><small>'+mode.details+'</small></button>').join('')+'</div>';
    home.appendChild(arcade);
    const guide=global.GameFieldGuide?.create(state.catalog);
    if(guide)home.appendChild(guide.dialog);
    menu.appendChild(home);
    for (const id of ['audio-toggle', 'settings', 'help']) home.querySelector('.home-tools').appendChild(document.getElementById(id));
    document.getElementById('settings').textContent = '设置';
    legacy.hidden = true;
    legacy.setAttribute('aria-hidden', 'true');
    let selected = mainModes[0];
    try { const last=sessionStorage.getItem('breakout-home-mode');
      selected = mainModes.find(mode => mode.id === (arcadeModes.some(mode=>mode.id===last)?'arcade':last)) || selected; } catch { /* Storage can be disabled in offline browsers. */ }
    const launch = home.querySelector('#home-launch');
    const levels = home.querySelector('#home-levels');
    const preview = home.querySelector('#home-preview');

    function campaignProgress() {
      const save = state.campaign();
      return { ...save, hasProgress: save.maxUnlocked > 0 || save.completed >= 0 };
    }
    function render() {
      home.dataset.mode = selected.id;
      home.querySelector('#home-title').textContent = selected.name;
      home.querySelector('.home-description').textContent = selected.description;
      home.querySelector('.home-details').textContent = selected.details;
      home.querySelector('.home-controls').textContent = selected.controls;
      let progress = '';
      launch.textContent = selected.action;
      if (selected.id === 'campaign') {
        const save = campaignProgress();
        if (save.hasProgress) {
          launch.textContent = `继续行动 · 第 ${save.maxUnlocked + 1} 关`;
          progress = `已完成 ${save.completed + 1} / ${save.total} 关 · 已保留护甲成长`;
        }
      } else if (selected.id === 'frontline') {
        const save = state.frontline();
        progress = `已解锁 ${save.maxUnlocked + 1} / ${save.total} 场战役`;
      }
      const progressNode = home.querySelector('.home-progress');
      progressNode.textContent = progress;
      progressNode.hidden = !progress;
      levels.hidden = selected.id !== 'campaign';
      preview.hidden = !state.preview?.[selected.id];
      preview.textContent = selected.id==='training'?'试玩 3D 训练场':'试玩 3D 样板';
      for (const button of home.querySelectorAll('.home-mode')) button.setAttribute('aria-pressed', String(button.dataset.mode === selected.id));
      const status = global.GameSaveSystem?.status();
      home.querySelector('.home-save').textContent = selected.id === 'expedition' ? '独立远征存档' : status?.lastRecovery || '本机自动存档';
      home.querySelector('.home-save').title = selected.id === 'expedition' ? '远征使用独立存档键，不影响一期模式。' : '战役通关后保存解锁进度；存档属于当前浏览器，不包含战斗中途状态。';
    }
    home.querySelector('.home-modes').addEventListener('click', event => {
      const button = event.target.closest('[data-mode]');
      if (!button) return;
      selected = mainModes.find(mode => mode.id === button.dataset.mode) || selected;
      try { sessionStorage.setItem('breakout-home-mode', selected.id); } catch { /* Selection still works without storage. */ }
      render();
    });
    home.querySelector('.home-modes').addEventListener('keydown', event => {
      const keys = ['ArrowUp', 'ArrowDown', 'Home', 'End'];
      if (!keys.includes(event.key)) return;
      event.preventDefault();
      const buttons = [...home.querySelectorAll('.home-mode')];
      const index = buttons.indexOf(document.activeElement);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
      buttons[next].focus();
      buttons[next].click();
    });
    arcade.addEventListener('click',event=>{
      const option=event.target.closest('[data-arcade-mode]');
      if(!option)return;
      const mode=arcadeModes.find(m=>m.id===option.dataset.arcadeMode);
      const original=mode&&document.getElementById(mode.target);
      if(!original)return;
      arcade.close();
      original.click();
    });
    [arcade,guide?.dialog].filter(Boolean).forEach(dialog=>dialog.addEventListener('close',()=>{
      if(!menu.classList.contains('hidden')&&!document.querySelector('dialog[open]'))launch.focus();
    }));
    launch.addEventListener('click', () => {
      if(selected.id==='arcade'){if(!arcade.open)arcade.showModal();return;}
      if(selected.id==='guide'){guide?.open();return;}

      if (expedition && selected.id === 'expedition') { if (!expedition.open) expedition.showModal(); return; }
      const target = selected.id === 'campaign' && campaignProgress().hasProgress ? 'continue-campaign' : selected.target;
      document.getElementById(target).click();
    });
    // 远征从对话框直接进入共享战役 3D 运行层，不再跳到独立原型页面。
    expedition?.querySelector('#expedition-start')?.addEventListener('click', () => {
      expedition.close();
      state.expedition?.();
    });
    expedition?.addEventListener('close', () => launch.focus());
    levels.addEventListener('click', () => document.getElementById('level-select').click());
    preview.addEventListener('click', () => state.preview?.[selected.id]?.());
    new MutationObserver(() => {
      if (!menu.classList.contains('hidden')) render();
    }).observe(menu, { attributes: true, attributeFilter: ['class'] });
    render();
    installed = true;
    global.GameHomeBoot.complete();
  }
  global.GameHomeScreen = Object.freeze({ install });
})(window);
