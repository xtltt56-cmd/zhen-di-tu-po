(function (g) {
  'use strict';
  const categories = { vehicles:'载具', units:'单位', weapons:'武器', settlements:'聚落' };
  const tips = {
    'civil-sedan':'无警灯或执法涂装的民用四座轿车。轻便，适合聚落间通勤。','civil-humvee':'民用五座四驱车，耐久和防护更高，转向不及轿车轻快。',
    humvee:'高机动地面载具，适合在不同区域间快速往返。', humvee_aa:'在战线玩法中负责提供防空支援。', apc:'兼顾运输和地面支援，适合搭载步兵转移。', hstv:'机动型轻坦，适合需要频繁换位的关卡。', m1:'重型主战坦克，适合担任正面推进的主力。', t90m:'主战坦克，兼顾正面压制与装甲防护。', bmpt:'重装支援载具，适合伴随友方部队推进。', apache:'空中支援载具，可越过部分地面障碍。', police:'自由远征的巡逻警车，可用于个人移动。', truck:'聚落中的货运载具，适合在各区域间转移。',
    rifle:'基础步兵，擅长占点和协同推进。', mg:'持续压制敌方步兵，为队友创造推进机会。', sniper:'远距离支援，单次攻击间隔较长。', engineer:'负责支援、场景维修或攻坚，具体能力按模式而异。', commander:'为附近友方部队提供指挥支援。', flamer:'丧尸围城中的近距离范围支援单位。', trenchMg:'战壕升级后出现的固定机枪阵位。', trenchAt:'高级战壕的固定反装甲阵位。', turret:'战役中出现的固定守备单位，不会移动。',
    walker:'基础感染者，常成群出现。', runner:'移动更快，会较早接近防线。', brute:'体型更大、生命更高的感染者。', titan:'大型围城单位，耐久显著高于一般感染者。',
    'expedition-npc':'自由远征中出现的普通中立居民。','expedition-npc-resident':'居住在农村和城区的中立居民。','expedition-npc-patrol':'在聚落或基地附近活动的巡逻角色。','expedition-npc-clerk':'在村镇商铺旁活动的中立店员。','expedition-infected':'远征感染区域的敌对角色。围城单位另有独立条目。',
    base:'自由远征的出发和返程地点，可在此入库、拆解和整备。',town:'核心路线上的聚落，有商铺、居民和可搜集物资。',rural:'农舍、温室与果园构成的乡村聚落。',city:'由商铺、公寓、办公楼和塔楼组成的外围城区。',factory:'有厂房、仓储和设备的外围工业区。',military:'外围基地，有值守点、仓储建筑及载具。',wasteland:'聚落稀疏的外围地带，可发现避难棚、水塔等地标。',infected:'有废弃建筑及感染者活动的区域，适合谨慎搜集物资。'
  };
  const gearTips={rifle:'适合一般距离交战的通用装备。',shotgun:'偏近距离，适合狭小空间。',lmg:'适合持续压制，机动性不及轻装备。',sniper:'偏远距离使用，射击间隔较长。',rpg:'游戏内的范围支援装备。',stinger:'游戏内的对空装备。',grenade:'可投掷的范围道具。',revolver:'自由远征中可使用的手枪。',handcannon:'自由远征的重型手枪。',bow:'自由远征的轻型远程装备。',crossbow:'自由远征的弩，节奏比弓更慢。',knife:'近距离防身工具。',axe:'可作为近战工具，也可用于远征采集。'};
  const npcNames={'expedition-npc':'普通居民','expedition-npc-resident':'市民／村民','expedition-npc-patrol':'巡警／巡逻人员','expedition-npc-clerk':'店员','expedition-infected':'远征感染者'};
  const images={base:'assets/buildings-v4/command-post.png',town:'assets/buildings-v4/damaged-house.png',rural:'assets/buildings-v4/damaged-house.png',city:'assets/buildings-v4/apartment-block.png',factory:'assets/buildings-v4/industrial-hall.png',military:'assets/buildings-v4/command-post.png',infected:'assets/buildings-v4/damaged-house.png'};
  const canonical=id=>id==='aaHumvee'?'humvee_aa':id;
  function build(s={},gRef=g) {
    const items=Object.fromEntries(Object.keys(categories).map(k=>[k,new Map()]));
    function set(group, id, label, detail, extra={}) {
      if(!id||typeof label!=='string'||!label.trim())return;
      const map=items[group],current=map.get(id);
      if(current){
        if(extra.mode&&!current.modes.includes(extra.mode))current.modes.push(extra.mode);
        return;
      }
      map.set(id,{id,name:label,description:detail,...extra,modes:extra.mode?[extra.mode]:[]});
    }
    const vehicles=(map,mode)=>Object.entries(map||{}).forEach(([key,v])=>{
      const id=canonical(key), pic=['apache','apc','bmpt','hstv','humvee_aa','humvee','m1','t90m','civil-sedan','civil-humvee'].includes(id)?'assets/vehicles-v2/'+id+'.png':null;
      set('vehicles',id,v.name||id,tips[id]||'已在游戏载具配置中登记。载具属性以所选模式为准。',{mode,pic});
    });
    const units=(map,mode)=>Object.entries(map||{}).forEach(([id,v])=>{
      const pic=['rifle','mg','sniper','engineer'].includes(id)?'assets/infantry-v2/friendly-'+id+'.png':
        id==='trenchMg'?'assets/frontline/trench-mg-v2.svg':id==='trenchAt'?'assets/frontline/trench-at-v2.svg':null;
      set('units',id,v.name||id,tips[id]||'已在游戏单位配置中登记。其作用以对应模式为准。',{mode,pic});
    });
    const expeditionTypes=new Set((gRef.ExpeditionMode?.layout?.vehicles||[]).map(v=>v.type));
    for(const [id,vehicle] of Object.entries(s.vehicles||{})){
      if(!['police','truck','civil-sedan','civil-humvee'].includes(id))vehicles({[id]:vehicle},'战役行动');
      if(expeditionTypes.has(id)||['police','truck','civil-sedan','civil-humvee'].includes(id))vehicles({[id]:vehicle},'自由远征');
    }
    vehicles(s.frontlineVehicles,'战壕模式');
    units(s.frontlineUnits,'战壕模式');
    for(const [id,v] of Object.entries(s.reinforcements||{})){
      if(v.ally)set('units',v.ally,s.reinforcementNames?.[id]||v.ally,tips[v.ally]||'丧尸围城的支援单位。',{mode:'丧尸围城'});
      if(v.vehicle)vehicles({[v.vehicle]:{name:s.reinforcementNames?.[id]||v.vehicle}},'丧尸围城');
    }
    for(const unit of gRef.FrontlineDuelSystem?.catalog?.()||[]){
      if(unit.kind==='vehicle')vehicles({[unit.id]:unit},'双人模式');else units({[unit.id]:unit},'双人模式');
    }
    for(const [id,z] of Object.entries(s.zombies||{})){
      set('units',id,z.name||id,tips[id]||'丧尸围城中的敌对单位。',{mode:'丧尸围城',pic:z.art||null});
    }
    set('units','turret','战役固定炮塔',tips.turret,{mode:'战役行动'});
    const world=gRef.ExpeditionWorld;
    const regions=[...(world?.CORE_REGIONS||[]),...(world?.OUTER_REGIONS||[])];
    for(const r of regions)set('settlements',r.id,r.name,tips[r.id]||'已在远征地图中登记的特色区域。',{mode:'自由远征',pic:images[r.id],count:r.members?.length});
    const npcAssets=new Set([...(gRef.ExpeditionMode?.layout?.props||[]),...regions.flatMap(r=>r.members||[])].map(x=>x.asset).filter(x=>typeof x==='string'&&(/^expedition-npc(?:$|-)/.test(x)||x==='expedition-infected')));
    for(const id of npcAssets)set('units',id,npcNames[id]||id,tips[id]||'自由远征的聚落角色。',{mode:'自由远征'});
    for(const w of gRef.ExpeditionEquipment?.entries||[])set('weapons',w.id,w.name,gearTips[w.id]||'已在远征装备配置中登记。',{mode:'自由远征'});
    const legacy=['rifle','shotgun','lmg','sniper','rpg','stinger'];
    for(const [i,w] of (s.weaponSpecs||[]).entries()){
      const id=w.id||legacy[i]||'legacy-'+i;
      set('weapons',id,w.name,gearTips[id]||'已在游戏装备配置中登记。',{mode:'战役行动'});
    }
    set('weapons','grenade','手雷',gearTips.grenade,{mode:'战役行动'});
    return Object.fromEntries(Object.entries(items).map(([k,map])=>[k,[...map.values()]]));
  }
  function node(tag,cls,txt) {
    const el=document.createElement(tag);if(cls)el.className=cls;if(txt)el.textContent=txt;return el;
  }
  function create(provider) {
    const dlg=node('dialog','home-aux home-field-guide');
    dlg.id='home-field-guide';dlg.setAttribute('aria-labelledby','home-field-guide-title');
    dlg.innerHTML='<div class="aux-head"><div><p>FIELD GUIDE · 阵地突围</p><h2 id="home-field-guide-title">游戏图鉴</h2></div><form method="dialog"><button type="submit" class="home-action" aria-label="关闭图鉴">返回</button></form></div><div class="guide-filter"><div role="group" aria-label="图鉴分类" class="guide-categories"></div><label>搜索图鉴 <input type="search" maxlength="80" placeholder="例如：CM34、巡警、工厂"></label></div><p class="guide-result" role="status" aria-live="polite"></p><div class="guide-grid"></div>';
    const tabs=dlg.querySelector('.guide-categories'), q=dlg.querySelector('input'),grid=dlg.querySelector('.guide-grid'),live=dlg.querySelector('.guide-result');
    let which='vehicles',data={};
    function paint(){
      const term=q.value.trim().toLowerCase();
      const entries=term?Object.entries(data).flatMap(([group,rows])=>rows.map(e=>({...e,group}))).filter(e=>[e.name,e.id,e.description,categories[e.group],...e.modes].some(x=>x.toLowerCase().includes(term))):(data[which]||[]).map(e=>({...e,group:which}));
      for(const x of tabs.children)x.setAttribute('aria-pressed',String(!term&&x.dataset.group===which));
      live.textContent=term?'匹配 '+entries.length+' 条':categories[which]+' · '+entries.length+' 项';
      const cards=entries.map(entry=>{
        const card=node('article','guide-card'); card.dataset.entry=entry.id;
        const pic=node('div','guide-picture');
        if(entry.pic){
          const img=node('img');img.alt='';img.src=entry.pic;img.loading='lazy';img.addEventListener('error',()=>{img.remove();pic.textContent=categories[entry.group]},{once:true});pic.append(img);
        }else{pic.textContent=categories[entry.group];pic.classList.add('guide-no-photo');}
        const body=node('div','guide-card-copy');
        body.append(node('h3','',entry.name),node('p','',entry.description),node('small','',entry.modes.join(' · ')));
        card.append(pic,body);return card;
      });
      grid.replaceChildren(...(cards.length?cards:[node('p','guide-empty','没有匹配条目。试试更短的名称或另一个关键词。')]));
    }
    for(const [group,label] of Object.entries(categories)){
      const tab=node('button','home-action',label);tab.type='button';tab.dataset.group=group;
      tab.onclick=()=>{which=group;q.value='';paint();};tabs.append(tab);
    }
    q.addEventListener('input',paint);
    const open=()=>{data=build(provider?.()||{});q.value='';paint();if(!dlg.open)dlg.showModal();};
    return {dialog:dlg,open};
  }
  g.GameFieldGuide=Object.freeze({create,build});
})(window);
