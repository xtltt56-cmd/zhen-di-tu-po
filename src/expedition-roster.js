// 角色只影响远征玩家。待选项随简报重建，进入世界后才交给存档。
(function (global) {
  'use strict';
  const profiles = [
    ['field', '外勤员', '平稳呼吸，步幅均衡', 100, 34],
    ['ranger', '先遣队员', '身体前倾，长步探路', 106, 31],
    ['guard', '重装队员', '收肩稳步，负重缓行', 93, 39],
    ['scout', '斥候', '轻包快步，摆臂灵活', 109, 29],
    ['porter', '行商', '侧身护包，重心靠前', 94, 38],
    ['farmer', '乡野居民', '微俯身，步伐舒缓', 96, 37],
    ['urban', '城镇居民', '抬头轻步，自然摆臂', 104, 32],
    ['patrol', '巡查员', '目视前方，短步巡行', 98, 35],
    ['blue', '蓝铃', '挺身小步，轻摆衣裙', 102, 33],
    ['red', '赤发力士', '沉肩阔步，大幅摆臂', 91, 41],
    ['ember', '赤发健将', '前压重心，跨步疾行', 111, 28],
    ['walker', '漫游者', '头向左偏，含胸慢行', 89, 43],
    ['runner', '疾行者', '俯身冲刺，急促呼吸', 114, 26],
    ['brute', '巨汉', '压低肩背，慢步重踏', 87, 45],
    ['titan', '巨像', '厚重呼吸，缓慢摆臂', 85, 47],
  ].map(([id,name,style,pace,reach])=>Object.freeze({
    id,name,style,pace,reach,speed:pace/100,
    asset:id==='field'?'soldier-ally-tactical-hy3d':'avatar-'+id
  }));
  const get=id=>profiles.find(p=>p.id===id)||profiles[0];
  let current=profiles[0];

  function mount(root, saved) {
    current=get(saved);
    const open=document.createElement('button');
    open.type='button';
    open.className='exp-avatar-open';
    open.setAttribute('aria-haspopup','dialog');
    function refresh(){
      open.dataset.avatar=current.id;
      open.innerHTML='<img alt="" src="assets/roster/'+current.id+'.webp">'+
        '<span><small>出战角色</small><strong>'+current.name+'</strong></span><b>更换角色 ›</b>';
    }
    refresh();
    root.querySelector('.exp-intel').prepend(open);
    open.onclick=()=>{
      const dialog=document.createElement('dialog');
      dialog.className='exp-roster';
      dialog.setAttribute('aria-labelledby','roster-title');
      dialog.innerHTML='<header><div><small>自由远征　/　出战准备</small><h2 id="roster-title">选择角色</h2></div>'+
        '<button type="button" data-close>返回　Esc</button></header>'+
        '<p>点击角色后，在准备页确认出战。步速相对外勤员计算，拾取半径以地图单位计。基地与背包共用。</p>'+
        '<div class="roster-grid">'+profiles.map(p=>
          '<button type="button" data-id="'+p.id+'" aria-pressed="'+(current===p)+'">'+
          '<img src="assets/roster/'+p.id+'.webp" alt=""><strong>'+p.name+'</strong>'+
          '<span>'+p.style+'</span><small>步速 '+p.pace+'%　拾取 '+p.reach+'</small></button>'
        ).join('')+'</div>';
      document.body.append(dialog);
      dialog.onclick=event=>{
        const btn=event.target.closest('button');
        if(!btn)return;
        if(btn.dataset.id){current=get(btn.dataset.id);refresh();}
        dialog.close();
      };
      dialog.onclose=()=>{dialog.remove();open.focus({preventScroll:true});};
      dialog.showModal();
      dialog.querySelector('[aria-pressed=true]').focus();
    };
  }
  global.ExpeditionRoster=Object.freeze({mount,get,get current(){return current;}});
})(window);
