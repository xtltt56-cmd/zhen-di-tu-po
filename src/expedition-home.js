(function(global){
  'use strict';
  const home=global.ExpeditionBase;

  function create(T,terrain,kit,own,fade,hides){
    const units=SceneScale.metre, scale=SceneScale.worldUnit;
    const pieces=new Map();
    const mesh=(m,lod)=>kit?.getObjectByName('SM_'+m.key+lod);
    const ready=level=>home.sites(level).every(m=>mesh(m,0)?.isMesh);
    let active=[],current=0;
    function make(m){
      const root=new T.Group();
      root.name='home:'+m.key;
      root.position.set(m.x*scale,0,m.y*scale);
      root.scale.setScalar(units);
      const source=mesh(m,0);
      const material=own(source?source.material.clone():new T.MeshStandardMaterial({color:0x97866a}));
      if(source){
        const part=source.clone();
        part.material=material;
        part.castShadow=part.receiveShadow=true;
        root.add(part);
      }else{
        for(const b of m.bodies){
          const geo=own(new T.BoxGeometry(b.footprint.w/15,b.height,b.footprint.h/15));
          const box=new T.Mesh(geo,material);
          box.position.set((b.x-m.x)/15,b.height/2,(b.y-m.y)/15);
          root.add(box);
        }
      }
      const shape=BattleCollision.shape({x:m.x,y:m.y,footprint:{w:m.w,h:m.h}});
      const item={m,root,shape,district:true,fadeMaterials:[material],source};
      pieces.set(m.key,item);
      return item;
    }
    function sync(level,actor){
      if(level!==current){
        for(const v of active)terrain.remove(v.root);
        active=home.sites(level).map(m=>pieces.get(m.key)||make(m));
        for(const v of active)terrain.add(v.root);
        current=level;
      }
      for(const v of active){
        const {m,root,shape,source}=v;
        const dist=Math.hypot(actor.x-m.x,actor.y-m.y);
        root.visible=dist<1150;
        if(!root.visible)continue;
        if(source){
          const lod=dist<310?0:dist<610?1:2;
          root.children[0].geometry=(mesh(m,lod)||source).geometry;
        }
        fade(v,dist<380 && hides(shape,m.height*units,actor));
      }
    }
    return {sync,ready};
  }

  function open(mode,vehicles,resume,initial='建设',enter=null){
    const dialog=document.createElement('dialog');
    dialog.className='home-panel';
    dialog.setAttribute('aria-label','基地建设');
    document.body.append(dialog);
    dialog.addEventListener('close',()=>{dialog.remove();if(dialog.returnValue==='down'&&enter)enter();else resume()},{once:true});
    dialog.addEventListener('keydown',e=>e.stopPropagation());
    let page=initial,confirm=false;
    function draw(notice=''){
      const r=mode.homeReport(),s=mode.state;
      const tabs=['建设','台账','工坊','调度'];
      dialog.innerHTML='<header><div><small>自由远征　/　末日地堡</small><h2>Lv.'+r.level+'　'+r.current.name+'</h2></div><button data-close>返回　Esc</button></header><nav></nav><section></section><footer role="status"></footer>';
      dialog.querySelector('[data-close]').onclick=()=>dialog.close();
      const panel=dialog.querySelector('section');
      function add(tag,label,parent=panel){
        const el=document.createElement(tag);el.textContent=label;parent.append(el);return el;
      }
      function button(label,click,parent=panel){
        const b=add('button',label,parent);b.onclick=click;return b;
      }
      if(enter){
        const lift=button('↓ 地下 B1',()=>dialog.close('down'),dialog.querySelector('header'));
        dialog.querySelector('header').insertBefore(lift,dialog.querySelector('[data-close]'));
      }
      tabs.forEach((tab,i)=>{
        const btn=button(tab+(i>=r.level?' · Lv.'+(i+1):''),()=>{page=tab;confirm=false;draw()},dialog.querySelector('nav'));
        btn.disabled=i>=r.level;
        btn.setAttribute('aria-pressed',String(tab===page));
      });
      const status=dialog.querySelector('footer');
      status.textContent=notice||'地面按 H 进入地下层　·　升级同时扩建两层';
      const update=(action,value,msg)=>{
        const error=mode.manage(action,value);
        confirm=false;
        draw(error||msg);
      };
      if(page==='建设'){
        const pair=add('div','');pair.className='home-pair';
        for(const level of [r.level,r.level+1].filter(home.valid)){
          const card=add('article','',pair);
          const img=add('img','',card);
          img.alt=home.levels[level].name+'建筑预览';
          img.src='assets/home-'+level+'.webp';
          add('h3',(level===r.level?'当前':'下一级')+'　Lv.'+level+' '+home.levels[level].name,card);
          add('p',home.levels[level].detail,card);
        }
        add('h3',r.next?'建设进度':'建设完成 · 全部设施已开放');
        for(const goal of r.goals){
          const row=add('div','');row.className='home-row';
          add('span',goal.label,row);
          const bar=add('progress','',row);bar.max=goal.need;bar.value=goal.value;
          add('strong',goal.value+' / '+goal.need,row);
        }
        if(r.next){
          if(r.ready){
            if(confirm){
              add('p','施工范围　'+home.sites(r.level+1).filter(m=>m.from===r.level+1).map(m=>m.name).join('、')+'。不扣除库存，完成后永久保留。');
              button('取消',()=>{confirm=false;draw()});
              button('确认建设',()=>update('build',r.level+1,'已升至 '+r.next.name+'，可打开「'+tabs[r.level]+'」查看新功能。')).className='primary';
            }else button('升级到 Lv.'+(r.level+1),()=>{confirm=true;draw()}).className='primary';
          }else{
            const target=r.known.find(x=>!x.region&&x.status==='待回收');
            if(target)button('追踪 · '+target.name,()=>update('track',target.id,'已设为导航目标，返回游戏查看。'));
            else add('p',s.inventory.length?'先带回背包里的物资并入库或拆解。':s.trip===0?'在终端开启第二趟。':'从外围带回新的物资，已结算地点不重复计数。');
          }
        }
      }else if(page==='台账'){
        add('h3','累计入库 '+s.stored+'　·　拆解 '+s.dismantled.length+'　·　背包 '+s.inventory.length);
        for(const site of r.known.filter(x=>x.status!=='待回收')){
          const row=add('div','');row.className='home-row';
          add('span',site.source+' · '+site.name,row);add('small',site.id,row);add('strong',site.status,row);
        }
      }else if(page==='工坊'){
        add('h3','批量制作修理包　·　废料 '+s.scrap);
        add('p','在地下工坊操作台或地面工作台前制作。每个修理包消耗 2 份废料。');
        const count=add('input','');count.type='number';count.min=1;count.max=Math.floor(s.scrap/2);count.value=1;
        count.setAttribute('aria-label','制作数量');
        const craft=button('制作',()=>update('craft',count.valueAsNumber,'制作已保存。现有修理包 '+(s.repairKits+count.valueAsNumber)+' 个。'));
        const cost=add('p','');
        count.oninput=()=>{
          const n=count.valueAsNumber;craft.disabled=!count.validity.valid||!Number.isInteger(n);
          cost.textContent=craft.disabled?'数量无效或废料不足':'消耗 '+n*2+'　·　剩余 '+(s.scrap-n*2);
        };
        count.oninput();
        add('h3','本次出行 · 基地登记车辆');
        const ids=new Set(mode.layout.vehicles.filter(v=>v.x>=0&&v.x<=919&&v.y>=310&&v.y<=1060).map(v=>v.id));
        for(const v of vehicles.filter(v=>ids.has(v.siteId))){
          add('p',v.siteId+'　'+(v.dead?'不可用':Math.round(v.x)+'，'+Math.round(v.y)));
        }
      }else{
        add('h3','到访地区　·　已结算的物资点');
        for(const region of r.regions){
          add('p',region.name+'　'+region.done+' 处');
          for(const site of r.known.filter(x=>x.region===region.id&&x.status==='待回收')){
            button('追踪 · '+site.name,()=>update('track',site.id,'已追踪 '+site.name));
          }
        }
        if(s.trackedSite)button('取消追踪',()=>update('track',null,'已恢复任务导航。'));
        add('p','仅显示走过区域内已发现的物资。背包有物资时优先引导返库。');
      }
      const focus=dialog.querySelector('nav button[aria-pressed=true]');
      focus.focus({preventScroll:true});
      if(confirm)panel.scrollTop=panel.scrollHeight;
    }
    draw();dialog.showModal();
  }
  global.ExpeditionBaseView=Object.freeze({create,open});
})(globalThis);
