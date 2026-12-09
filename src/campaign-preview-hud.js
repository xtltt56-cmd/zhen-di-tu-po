(function (global) {
  'use strict';

  const color={
    ink:'#f2f4ee',muted:'#c3cec8',gold:'#f3ce84',mint:'#96e3cb',
    blue:'#9ed3fa',red:'#ffa18d',panel:'#101c1ae8',edge:'#a9cabb4a',
  };
  const routes=[['road','#dbc087','公路'],['flank','#70b9a8','步兵侧线'],['bypass','#c49173','补给绕行']];
  const directions=['北','东北','东','东南','南','西南','西','西北'];
  const weaponLabels=['步枪','霰弹','机枪','狙击','火箭','导弹'];
  const fraction=(value,max=1)=>Math.max(0,Math.min(1,value/(max||1)));
  const seconds=time=>time>0?time.toFixed(1)+' 秒':'就绪';

  function draw(ctx,W,H,state){
    const {player:p,layout,objective,mouse}=state,v=p.inVehicle;
    const actor=v||p,crew=v?1+v.crew.filter(unit=>!unit.dead).length:0;
    const inset=20;
    ctx.save();
    ctx.globalAlpha=1;
    ctx.textBaseline='alphabetic';
    ctx.lineCap='butt';
    ctx.shadowBlur=0;
    ctx.setLineDash([]);

    function text(value,x,y,size=14,ink=color.ink,align='left',bold=false){
      ctx.font=`${bold?'600 ':''}${size}px "Microsoft YaHei", sans-serif`;
      ctx.textAlign=align;
      ctx.fillStyle=ink;
      ctx.fillText(value,x,y);
    }
    function panel(x,y,w,h,fill=color.panel,border=color.edge){
      ctx.beginPath();ctx.roundRect(x+.5,y+.5,w-1,h-1,9);
      ctx.fillStyle=fill;ctx.fill();
      ctx.lineWidth=1;ctx.strokeStyle=border;ctx.stroke();
    }
    function meter(x,y,w,progress,ink,h=3){
      ctx.fillStyle='#42534d';ctx.fillRect(x,y,w,h);
      ctx.fillStyle=ink;ctx.fillRect(x,y,w*fraction(progress),h);
    }
    function dot(x,y,r,ink){
      ctx.fillStyle=ink;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
    }
    function diamond(x,y,r,ink){
      ctx.fillStyle=ink;ctx.beginPath();
      ctx.moveTo(x,y-r);ctx.lineTo(x+r,y);ctx.lineTo(x,y+r);ctx.lineTo(x-r,y);
      ctx.closePath();ctx.fill();
    }

    function map(x,y,w,detailed){
      const scale=w/layout.level.w,h=layout.level.h*scale;
      const mx=site=>x+site.x*scale,my=site=>y+site.y*scale;
      ctx.save();
      ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
      ctx.fillStyle='#172724';ctx.fillRect(x,y,w,h);
      ctx.strokeStyle='#9ec0ae24';ctx.lineWidth=1;ctx.beginPath();
      for(let col=200;col<layout.level.w;col+=200){ctx.moveTo(x+col*scale,y);ctx.lineTo(x+col*scale,y+h)}
      for(let row=200;row<layout.level.h;row+=200){ctx.moveTo(x,y+row*scale);ctx.lineTo(x+w,y+row*scale)}
      ctx.stroke();
      const tiles=detailed?state.covers:state.covers.filter(cover=>cover.type==='building');
      for(const cover of tiles){
        const stage=global.BuildingDamage.stage(cover);
        if(cover.hp<=0&&stage!=='ruined')continue;
        ctx.fillStyle=stage==='ruined'?'#716557':stage==='damaged'?'#b29869':
          cover.type==='building'?'#527266':'#455a50';
        if(cover.footprint){
          const {w,h}=cover.footprint;
          ctx.fillRect(mx(cover)-w*scale/2,my(cover)-h*scale/2,w*scale,h*scale);
        }else dot(mx(cover),my(cover),cover.r*scale,ctx.fillStyle);
      }
      for(const [key,ink] of routes){
        ctx.strokeStyle=ink;ctx.lineWidth=detailed?2:1.2;
        ctx.setLineDash(key==='road'?[]:detailed?[7,5]:[3,3]);
        ctx.beginPath();
        layout[key].forEach((site,index)=>index?ctx.lineTo(mx(site),my(site)):ctx.moveTo(mx(site),my(site)));
        ctx.stroke();
      }
      ctx.setLineDash([]);
      if(state.zombieMode){
        ctx.lineWidth=1;
        for(const piece of state.defenses){
          ctx.strokeStyle=piece.breached?'#ffa18d9a':piece.level>=2?'#adc6aaaf':'#a4bb8b75';
          ctx.beginPath();
          ctx.moveTo(mx(piece.a),my(piece.a));ctx.lineTo(mx(piece.b),my(piece.b));ctx.stroke();
        }
      }
      const landmarks=(layout.landmarks||(state.training?[layout.entry,layout.trainingRange]:
        [layout.entry,layout.checkpoint,layout.compound,layout.southYard,layout.eastDepot,layout.exit])).filter(Boolean);
      if(detailed)for(const site of new Set([...landmarks,objective.target])){
        dot(mx(site),my(site),3,color.muted);
        const right=site.x>layout.level.w*.76;
        text(site.name,mx(site)+(right?-9:9),my(site)-7,13,color.ink,right?'right':'left');
      }
      for(const ally of state.allies)if(!ally.dead&&!ally.inVehicle)dot(mx(ally),my(ally),detailed?3.1:1.8,color.blue);
      for(const vehicle of state.vehicles)if(!vehicle.dead&&vehicle!==v){
        const size=detailed?6:3.4;
        ctx.fillStyle='#d1ddd5';ctx.fillRect(mx(vehicle)-size/2,my(vehicle)-size/2,size,size);
      }
      for(const enemy of state.spotted)dot(mx(enemy),my(enemy),detailed?3.7:2.1,color.red);
      diamond(mx(objective.target),my(objective.target),detailed?6:4.5,color.gold);
      ctx.translate(mx(actor),my(actor));ctx.rotate(actor.angle+Math.PI/2);
      const r=detailed?9:5.4;
      ctx.beginPath();ctx.moveTo(0,-r);ctx.lineTo(r*.7,r*.65);ctx.lineTo(0,r*.32);ctx.lineTo(-r*.7,r*.65);ctx.closePath();
      ctx.fillStyle=color.mint;ctx.fill();ctx.strokeStyle='#132724';ctx.lineWidth=1.4;ctx.stroke();
      ctx.restore();
      ctx.strokeStyle=color.edge;ctx.lineWidth=1;ctx.strokeRect(x+.5,y+.5,w-1,h-1);
    }

    function largeMap(){
      const w=650,h=530,left=(W-w)/2,top=(H-h)/2;
      const mapWidth=Math.min(w-24,Math.floor(433*layout.level.w/layout.level.h));
      ctx.fillStyle='#08110fc2';ctx.fillRect(0,0,W,H);
      panel(left,top,w,h,'#101c1a');
      text((layout.official?layout.level.name:state.training?'自由训练':'边境哨站')+' · 战术地图',left+15,top+27,19,color.ink,'left',true);
      text('T / Esc 关闭',left+w-15,top+26,14,color.mint,'right');
      map(left+(w-mapWidth)/2,top+42,mapWidth,true);
      const legendY=top+h-34;
      routes.forEach(([key,ink,label],i)=>{
        if(!layout[key].length)return;
        const x=left+17+i*112;
        ctx.fillStyle=ink;ctx.fillRect(x,legendY-4,14,2);
        text(label,x+20,legendY,13,color.muted);
      });
      const marks=[['你',color.mint],['友军',color.blue],['载具','#d1ddd5'],['已侦察敌军',color.red],['目标',color.gold]];
      marks.forEach(([label,ink],i)=>{
        const x=left+[342,383,434,485,585][i];
        if(i===2){ctx.fillStyle=ink;ctx.fillRect(x-3,legendY-7,6,6)}
        else if(i===4)diamond(x,legendY-4,4,ink);
        else dot(x,legendY-4,3,ink);
        text(label,x+8,legendY,13,color.muted);
      });
      text('查看地图时战斗暂停',left+17,top+h-12,13,color.muted);
      text('北 ↑',left+w-17,top+h-12,13,color.muted,'right');
    }

    if(state.mapOpen){
      largeMap();
      ctx.restore();
      return;
    }

    if(!state.expeditionNavigation){
    panel(inset,inset,177,145);
    text('战术地图',inset+9,inset+19,14,color.ink,'left',true);
    text('T 放大',inset+168,inset+19,13,color.mint,'right');
    const miniWidth=Math.min(161,Math.floor(111*layout.level.w/layout.level.h));
    map(inset+(177-miniWidth)/2,inset+26,miniWidth,false);
    }

    const missionX=(W-310)/2;
    panel(missionX,inset,310,53);
    diamond(missionX+16,inset+18,4,color.gold);
    text(objective.title,missionX+29,inset+23,17,color.gold,'left',true);
    const bearing=Math.atan2(objective.target.y-actor.y,objective.target.x-actor.x);
    const direction=directions[(Math.round(bearing*4/Math.PI)+10)%8];
    const distance=Math.round(Math.hypot(objective.target.x-actor.x,objective.target.y-actor.y));
    if(objective.status)text(objective.status,missionX+13,inset+43,13,color.muted);
    text(`${direction} · 距离 ${distance}`,objective.status?missionX+297:missionX+13,inset+43,13,color.muted,objective.status?'right':'left');

    const upper=W-inset-163;
    panel(upper,inset,163,29);
    text(state.detailsOpen?'Tab 收起':'Tab 速查',upper+10,inset+19,13,color.mint);
    text('Esc 暂停',W-inset-10,inset+19,13,color.muted,'right');

    const bottom=H-inset,healthY=bottom-(v?75:63),healthW=v?266:220;
    panel(inset,healthY,healthW,bottom-healthY);
    const hpColor=p.hp<=30?color.red:color.mint;
    text(v?v.name:'生命',inset+11,healthY+22,15,color.ink,'left',true);
    text(v?`${Math.ceil(v.hp)} / ${v.max}`:`${Math.ceil(p.hp)} / 100`,inset+healthW-11,healthY+22,15,v?(v.disabled?color.red:color.mint):hpColor,'right',true);
    meter(inset+11,healthY+29,healthW-22,v?v.hp/v.max:p.hp/100,v?(v.disabled?color.red:color.mint):hpColor);
    if(v){
      text(`乘员 ${crew}/${v.capacity} · 生命 ${Math.ceil(p.hp)}`,inset+11,healthY+53,13,color.muted);
      const condition=v.disabled?'机动瘫痪':v.stationary>=2&&v.lastDamage<=0&&v.hp<v.max?'维修中':'F 下车';
      text(condition,inset+healthW-11,healthY+53,13,v.disabled?color.red:color.mint,'right');
      const damaged=state.modules.filter(module=>module.hp<module.max*.65);
      if(damaged.length&&!state.detailsOpen)text(damaged.slice(0,2).map(module=>module.label).join(' / ')+' 受损',inset+11,healthY+69,12,color.red);
    }else{
      text(`护甲 ${Math.ceil(p.armor)}`,inset+11,healthY+52,13,color.blue);
      text(`G 手雷 ${p.grenades}`,inset+healthW-11,healthY+52,13,color.muted,'right');
    }

    const wx=W-inset-246,wy=bottom-88;
    panel(wx,wy,246,88);
    if(!v||v.openTop){
      const weapon=state.weapons[p.weapon],loading=p.reload>0;
      const ammo=p.ammo[p.weapon],reserve=p.reserve[p.weapon];
      text(weapon.name,wx+12,wy+24,17,color.ink,'left',true);
      text(state.expeditionKit?ExpeditionEquipment.describe(p,p.weapon):`${ammo} / ${reserve}`,wx+234,wy+26,state.expeditionKit?16:22,ammo?color.ink:color.red,'right',true);
      meter(wx+12,wy+34,222,loading?1-p.reload/p.reloadTotal:ammo/weapon.cap,loading?color.gold:color.mint);
      const status=weapon.kind==='melee'?'左键挥击':weapon.kind==='throw'?'左键 / G 使用':loading?`${state.weapons[p.reloadWeapon].name}换弹 ${seconds(p.reload)}`:!ammo&&!reserve?'弹药耗尽':'R 换弹';
      text(status,wx+12,wy+55,13,loading?color.gold:color.muted);
      if(!state.expeditionKit)text('弹匣 / 备弹',wx+234,wy+55,12,color.muted,'right');
      if(state.expeditionKit)text('I 装备 · Q / E 切换',wx+12,wy+77,12,color.mint);
      else for(let i=0;i<state.weapons.length;i++){
        const x=wx+12+i*37;
        const selected=i===p.weapon;
        if(selected)panel(x,wy+63,34,18,'#78cbbf40','#8bdfcaa0');
        text(`${i+1} ${weaponLabels[i]}`,x+17,wy+77,11,selected?color.mint:color.muted,'center',selected);
      }
    }else if(v.main){
      text('主炮',wx+12,wy+24,17,color.ink,'left',true);
      text(seconds(v.fire),wx+234,wy+24,17,v.fire>0?color.gold:color.mint,'right',true);
      meter(wx+12,wy+34,222,1-fraction(v.fire,v.reload),v.fire>0?color.gold:color.mint);
      for(const [i,kind] of ['he','heat','ap'].entries()){
        const x=wx+11+i*75,selected=kind===v.ammoType;
        if(selected)panel(x,wy+48,73,26,'#78cbbf40','#8bdfcaa0');
        text(`${i+3} ${state.shells[kind].name}`,x+37,wy+66,13,selected?color.mint:color.muted,'center',selected);
      }
    }else{
      text(v.type==='bmpt'?'双联机炮':'机炮',wx+12,wy+24,17,color.ink,'left',true);
      text(v.overheated?'冷却中':`热量 ${Math.round(fraction(v.heat)*100)}%`,wx+234,wy+24,16,v.overheated?color.red:color.gold,'right');
      meter(wx+12,wy+34,222,v.heat,v.overheated?color.red:color.gold);
      if(v.type==='bmpt')text(`毒刺 · ${v.missileReload>0?'装填 '+seconds(v.missileReload):v.missileAmmo+'/4 · '+seconds(v.missileFire)}`,wx+12,wy+64,14,color.mint);
      else if(v.airborne)text(`导弹 ${seconds(v.missileFire)} · 干扰弹 ${v.flares}/4`,wx+12,wy+64,14,color.mint);
      else text(`侧机枪 · ${crew>=4?'双侧可用':crew===3?'单侧可用':'需要至少 3 人'}`,wx+12,wy+64,14,color.muted);
    }

    if(state.boardable){
      panel((W-226)/2,bottom-37,226,35);
      text('F  登上 '+state.boardable.name,W/2,bottom-14,15,color.mint,'center',true);
    }

    if(state.detailsOpen){
      const width=250,left=W-inset-width,top=inset+33;
      const supportHeight=!v&&state.zombieMode?132:0;
      panel(left,top,width,v?214:264+supportHeight+ (state.zombieMode?10:0));
      text(v?'载具模块':'装备速查',left+12,top+23,16,color.ink,'left',true);
      const rows=v?state.modules:state.weapons.slice(0,6);
      for(const [i,item] of rows.entries()){
        const row=top+46+i*21;
        if(v){
          text(item.label,left+12,row,13,color.muted);
          meter(left+86,row-8,102,item.hp/item.max,item.hp<item.max*.65?color.red:color.mint,5);
          text(Math.ceil(item.hp/item.max*100)+'%',left+237,row,13,color.ink,'right');
        }else{
          text(`${i+1}  ${item.name}`,left+12,row,13,i===p.weapon?color.mint:color.ink);
          text(`${p.ammo[i]} / ${p.reserve[i]}`,left+237,row,13,color.muted,'right');
        }
      }
      const support=state.autoType?' · '+state.autoType:'';
      text(`增援点 ${Math.floor(p.spawnPoints)}${support}`,left+12,top+(v?181:175),13,color.gold);
      if(state.pitch)text(`C 镜头 ${state.pitch}°`,left+237,top+(v?181:175),13,color.muted,'right');
      const supportY=top+(v?201:196);
      if(v)text(state.zombieMode?'F1–F12 呼叫增援':'F1–F4 呼叫增援',left+12,supportY,13,color.muted);
      else state.reinforcements.forEach(([label,cost],i)=>{
        text(`F${i+1}  ${label}`,left+12,supportY+i*18,12,label===state.autoType?color.mint:color.muted);
        text(cost,left+237,supportY+i*18,12,color.muted,'right');
      });
    }

    if(state.pointerVisible&&mouse.x>8&&mouse.x<W-8&&mouse.y>8&&mouse.y<H-8){
      ctx.translate(mouse.x,mouse.y);
      ctx.beginPath();
      for(const [x,y] of [[1,0],[-1,0],[0,1],[0,-1]]){ctx.moveTo(x*4,y*4);ctx.lineTo(x*8,y*8)}
      ctx.strokeStyle='#13221d';ctx.lineWidth=3;ctx.stroke();
      ctx.strokeStyle='#ecf7ee';ctx.lineWidth=1;ctx.stroke();
    }
    ctx.restore();
  }

  global.CampaignPreviewHUD=Object.freeze({draw});
})(globalThis);
