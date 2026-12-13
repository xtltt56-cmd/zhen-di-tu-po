(function(global){
  'use strict';
  const home=global.ExpeditionBase;

  function create(T,terrain,kit,own,fade,hides){
    const units=SceneScale.metre, scale=SceneScale.worldUnit;
    const pieces=new Map();
    const finish=global.ShelterFinish.create(T,own);
    const mesh=(m,lod)=>kit?.getObjectByName('SM_'+m.key+lod);
    const ready=level=>home.sites(level).every(m=>mesh(m,0)?.isMesh);
    let active=[],current=0;
    // Local metres. One instanced batch per building keeps the existing fade and LOD boundaries.
    const trimBox=own(new T.BoxGeometry());
    function dress(item){
      const {m,root,fadeMaterials}=item, rows=[];
      const {paint,steel,graphite:ink,edge,brass:gold}=global.ShelterFinish.palette;
      const enamel=0xe9debd,glass=0x72b8bc,brick=0xb75938;
      const box=(x,y,z,w,h,d,color,rx=0)=>rows.push({x,y,z,w,h,d,color,rx});
      switch(m.key){
        case 'Lift':
          item.lights=[];
          for(let i=0;i<4;i++){
            const mat=own(new T.MeshBasicMaterial({color:gold}));
            fadeMaterials.push(mat);
            const bar=new T.Mesh(trimBox,mat);
            bar.position.set((i-1.5)*.49,2.91,.83);bar.scale.set(.39,.07,.28);
            root.add(bar);item.lights.push(bar);
          }
          return;
        case 'Stock':
        case 'Rack': {
          // Tension bands, buckles and painted delivery slips on the stacked crates.
          if(m.key==='Stock'){
            // Rain fly over the rear row; all four uprights stay inside the cargo footprint.
            for(const s of [-1,1]){
              for(const t of [-1,1])box(s*3.48,1.49,-.84+t*1.095,.115,2.98,.11,steel);
              box(0,2.91,-.84+s*1.095,7.08,.14,.14,brick);
              box(0,3.11,-.84+s*.57,7.12,.095,1.2,0xb79561,s*.30);
              for(let i=-3;i<=3;i++)box(i*1.1,3.165,-.84+s*.57,.066,.043,1.21,paint,s*.30);
            }
            box(0,3.33,-.84,7.12,.095,.12,brick);
            item.visualHeight=3.4;
          }
          const stock=m.key==='Stock',y=stock?2.22:1.72,d=stock?4.08:1.14;
          for(let i=-1;i<=1;i++){
            const x=i*(stock?2.36:1.34);
            for(const s of [-1,1]){
              const u=x+s*(stock?.82:.46);
              box(u,y,0,.082,.065,d,ink);
              box(u,y*.53,d/2,.082,y*.95,.06,ink);
              box(u,y*.68,d/2+.04,.14,.17,.04,gold);
            }
            box(x,y+.02,0,stock?.89:.56,.04,stock?1.6:.62,i===0?brick:enamel);
            for(const s of [-1,1])box(x+s*.13,y+.047,0,.075,.018,stock?1.15:.4,ink);
          }
          break;
        }
        case 'Hall':
        case 'Intake':
        case 'Pump':{
          const w=m.w/15,d=m.h/15,y={Hall:4.25,Intake:3.25,Pump:2.1}[m.key];
          // Service bridge between the fan banks and paired return pipes.
          box(0,y+.09,0,1.18,.22,d-.21,ink);
          for(let i=0;i<d*2-1;i++)box(0,y+.215,i*.5-d/2+.45,1.14,.047,.29,edge);
          for(const s of [-1,1]){
            box(s*.62,y+.81,0,.078,.08,d-.28,gold);
            for(let i=-2;i<=2;i++)box(s*.62,y+.39,i*(d-.42)/4,.07,.86,.07,steel);
            const u=s*(w/2-.41);
            box(u,y+.21,0,.38,.46,d-.4,m.key==='Pump'?glass:brick);
            for(let i=-2;i<=2;i++)box(u,y+.24,i*(d-.7)/4,.44,.54,.105,enamel);
          }
          break;
        }
        case 'Depot':
        case 'Garage':{
          const shop=m.key==='Garage',z=shop?5.31:5.03,y=shop?4.54:4.39;
          // Clerestory over the workshop. Leave the depot ridge clear for the level 4 array.
          if(shop){
            box(0,5.69,0,13.2,1.06,2.48,paint);
            for(const s of [-1,1]){
              box(0,5.92,s*1.26,12.99,.54,.065,glass);
              for(let i=-6;i<=6;i++)box(i,5.91,s*1.31,.074,.64,.09,ink);
              box(0,6.19,s*.72,13.48,.12,1.51,steel,s*.16);
              for(let i=-5;i<=5;i++){
                box(i*1.19,5.115,s*3.17,.88,.095,2.05,glass,s*.175);
                box(i*1.19,5.18,s*2.96,.91,.047,.064,ink,s*.175);
              }
            }
            item.visualHeight=6.4;
          }
          for(const s of [-1,1]){
            box(0,y,s*z,shop?17.6:15.9,.23,.28,shop?gold:brick);
            for(let i=-3;i<=3;i++){
              const u=i*2.4;
              box(u,y-.15,s*z,.57,.12,.33,enamel);
              if(!shop)box(u,5.40,s*2.62,.11,.16,5.39,edge,s*.344);
            }
          }
          break;
        }
        case 'Solar':
          // Sunlit cell dividers follow the two slopes of the existing PV array.
          for(const s of [-1,1]){
            for(let i=-6;i<=6;i++)box(i*1.042,5.86,s*2.045,.046,.047,3.28,enamel,s*.341);
            for(let i=0;i<6;i++){
              const z=.51+i*.61;
              box(0,6.596-z*.355,s*z,12.55,.061,.052,i===5?gold:0x6b989e);
            }
          }
          break;
        case 'Garden':
          for(let i=-2;i<=2;i++){
            const u=i*1.3;
            for(const s of [-1,1]){
              box(u,.8,s*1.88,.065,1.05,.065,edge);
              box(u,1.33,s*.94,.072,.08,1.94,edge,s*.17);
            }
          }
          box(0,1.49,0,5.42,.11,.11,paint);
          for(const s of [-1,1])box(0,1.18,s*1.88,5.46,.082,.09,paint);
          item.visualHeight=1.56;
          break;
        default:return;
      }
      const mat=own(finish.coat(new T.MeshStandardMaterial(),'steel'));
      fadeMaterials.push(mat);
      const detail=new T.InstancedMesh(trimBox,mat,rows.length),obj=new T.Object3D();
      detail.name='trim:'+m.key;
      rows.forEach(({x,y,z,w,h,d,color,rx},i)=>{
        obj.position.set(x,y,z);obj.scale.set(w,h,d);obj.rotation.x=rx;obj.updateMatrix();
        detail.setMatrixAt(i,obj.matrix);detail.setColorAt(i,new T.Color(color));
      });
      detail.castShadow=detail.receiveShadow=true;
      root.add(detail);item.detail=detail;
    }
    function make(m){
      const root=new T.Group();
      root.name='home:'+m.key;
      root.position.set(m.x*scale,0,m.y*scale);
      root.scale.setScalar(units);
      if(m.key==='Canvas')root.position.y=-.245*units;
      const source=mesh(m,0);
      const material=own(source?source.material.clone():new T.MeshStandardMaterial({color:0x97866a}));
      if(source){
        if(m.key!=='Canvas')finish.coat(material);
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
      if(m.key==='Canvas'&&source){
        // The fitted canopy has a baked texture, the cheaper proxies use vertex colours.
        item.materials=[material,...[1,2].map(l=>mesh(m,l)?own(mesh(m,l).material.clone()):material)];
        item.fadeMaterials=item.materials;
      }
      global.ShelterFinish.portal(T,root,finish,own,item.fadeMaterials,m);
      if(source)dress(item);
      pieces.set(m.key,item);
      return item;
    }
    function sync(level,actor){
      if(level!==current){
        for(const v of active)terrain.remove(v.root);
        active=home.sites(level).map(m=>pieces.get(m.key)||make(m));
        for(const v of active)terrain.add(v.root);
        const lift=pieces.get('Lift');
        lift?.lights?.forEach((bar,i)=>bar.material.color.setHex(i<level?0xffc256:0x223432));
        current=level;
      }
      for(const v of active){
        const {m,root,shape,source}=v;
        const dist=Math.hypot(actor.x-m.x,actor.y-m.y);
        root.visible=dist<1150;
        if(!root.visible)continue;
        if(source){
          const lod=dist<310?0:dist<610?1:2;
          if(v.detail)v.detail.visible=lod<2;
          if(v.materials)root.children[0].material=v.materials[lod];
          root.children[0].geometry=(mesh(m,lod)||source).geometry;
        }
        fade(v,dist<380 && hides(shape,(v.visualHeight||m.height)*units,actor));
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
