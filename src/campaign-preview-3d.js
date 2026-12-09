(function (global) {
  'use strict';
  const SCALE = SceneScale.worldUnit;
  const PITCH = [47, 63];
  const TROOPS=['rifle','mg','sniper','engineer'];
  const WEAPONS=['rifle','shotgun','lmg','sniper','rpg','stinger'];
  const GEAR={mg:'lmg',sniper:'sniper',engineer:'rpg'};
  const VEHICLES={
    humvee:{wheels:4,pickHeight:.66},cm34:{wheels:8,pickHeight:.85},
    hstv:{scale:2.45,pickHeight:.78},t90m:{pickHeight:.82},
    m1:{scale:2.68,pickHeight:.77},bmpt:{scale:2.22,pickHeight:.84},
    apache:{scale:2.40,pickHeight:.73,rotors:true},
    // 自由远征里可驾驶的警车与卡车：模型长轴在 Z，需要 scale 触发「转 90° 让长轴朝 X」。
    police:{scale:.40,wheels:4,pickHeight:.66},
    truck:{scale:.40,wheels:6,pickHeight:.78},
  };
  const BUILDING_HEIGHTS={warehouse:2.58,shelter:1.93,command:2.65,bunker:1.28};
  const BUILDINGS=Object.keys(BUILDING_HEIGHTS);
  const DAMAGE_MODELS=['shelter-damaged','warehouse-damaged','building-rubble'];
  const PICKUP_MODELS={med:['pickup-medkit',0xe99b85],armor:['pickup-armor',0x89adac],point:['pickup-support',0xe2ba62]};
  const PROP_MODELS=['tunnel-entrance','evac-beacon',...Object.values(PICKUP_MODELS).map(([name])=>name)];
  const detailedModels={
    // sidecars['humvee-hy3d'] 指向的全局名在该 sidecar 里并不存在（文件只导出
    // PreviewExpeditionHumveeHy3d），所以直接用真正存在的那把键，悍马才有高精度模型。
    'humvee':'expedition-humvee-hy3d',
    'police':'expedition-police-hy3d',
    'truck':'expedition-truck',
    ...Object.fromEntries(['ally','enemy'].flatMap(side=>TROOPS.map(troop=>
      ['soldier-'+side+'-'+troop,'soldier-'+side+'-rifle-hy3d']))),
    'soldier-ally-tactical-hy3d':'soldier-ally-tactical-hy3d',
  };
  const sidecars={
    hstv:['campaign-preview-hstv-hy3d.js','PreviewHstvHy3dAssetData'],
    t90m:['campaign-preview-t90m.js','PreviewT90mAssetData'],
    m1:['campaign-preview-m1.js','PreviewM1AssetData'],
    bmpt:['campaign-preview-bmpt.js','PreviewBmptAssetData'],
    apache:['campaign-preview-apache.js','PreviewApacheAssetData'],
    'humvee-hy3d':['campaign-preview-humvee-hy3d.js','PreviewHumveeHy3dAssetData'],
    'soldier-ally-rifle-hy3d':['campaign-preview-soldier-ally-hy3d.js','PreviewAllyRifleHy3d'],
    'soldier-enemy-rifle-hy3d':['campaign-preview-soldier-enemy-hy3d.js','PreviewEnemyRifleHy3d'],
    'soldier-ally-tactical-hy3d':['campaign-preview-soldier-ally-tactical-hy3d.js','PreviewExpeditionTacticalCharacter'],
    'expedition-police-hy3d':['campaign-preview-police-hy3d.js','PreviewExpeditionPoliceHy3d'],
    'expedition-humvee-hy3d':['campaign-preview-humvee-hy3d.js','PreviewExpeditionHumveeHy3d'],
    'expedition-hstvl-hy3d':['campaign-preview-hstvl-hy3d.js','PreviewExpeditionHstvlHy3d'],
  };
  const pending=new Map();
  // 自由远征使用的原创网格。放在同一个离线包里，缺件时按可选件处理。
  const EXPEDITION_MODELS=['expedition-terrain','expedition-bridge-intact','expedition-bridge-gap',
    'expedition-crate','expedition-base','expedition-store','expedition-arch','expedition-board',
    'expedition-factory','expedition-kiosk','expedition-workbench','expedition-stall',
    'expedition-counter','expedition-marker','expedition-return-marker','expedition-reeds','expedition-b02','expedition-b03',
    'expedition-b06','expedition-b07','expedition-police','expedition-truck','expedition-cityshop',
    'expedition-cityoffice','expedition-citytower','expedition-npc','expedition-infected',
    'expedition-npc-resident','expedition-npc-patrol','expedition-npc-clerk',
    'expedition-parking-bay','expedition-debris-chunk','expedition-trail-shelter','expedition-community-greenhouse','expedition-water-tower',
    'expedition-yard-service-truck','expedition-yard-service-truck-far','expedition-orchard-tree','expedition-orchard-tree-far'];
  const EXPEDITION_IDLE_MODELS=new Set(['expedition-npc-resident','expedition-npc-patrol','expedition-npc-clerk','expedition-infected']);
  const EXPEDITION_KEY='PreviewExpeditionAssetData';
  // Hunyuan high-poly runtime actors (zombie / villager / citizen / police) ship in their own offline
  // pack. When a name is present there it wins over the low-poly model of the same name in
  // expedition-assets.js; when the pack or a single entry is missing the original model is used.
  const HY3D_ACTOR_KEY='PreviewExpeditionHy3dActorData';
  const HY3D_ACTOR_MODELS=['expedition-infected','expedition-npc-resident','expedition-npc','expedition-npc-clerk','expedition-npc-patrol'];
  // Hunyuan high-poly buildings and the orchard tree use the same "optional override" pattern.
  // Every runtime copy is normalised to the bounding box of the low-poly asset it replaces, so
  // the world contract (scale / cover / placement) stays exactly as authored.
  const HY3D_BUILDING_KEY='PreviewExpeditionHy3dBuildingData';
  const HY3D_BUILDING_MODELS=['expedition-b07','expedition-factory','expedition-citytower','expedition-orchard-tree','expedition-orchard-tree-far'];
  // 外圈自然件：Kenney Nature Kit（CC0）精选件，打包在 expedition-nature-assets.js 里离线可用。
  // 缺包或单件解析失败时按可选件处理，addProp 会回退到程序化占位体，不会卡住整图。
  const NATURE_MODELS=['nature-tree-oak','nature-tree-default','nature-tree-detailed','nature-tree-tall','nature-tree-simple','nature-tree-small','nature-tree-fat','nature-tree-plateau','nature-tree-pinedefaulta','nature-tree-pinedefaultb','nature-tree-pinerounda','nature-tree-pineroundb','nature-tree-pineroundc','nature-tree-pinesmalla','nature-tree-pinesmallb','nature-tree-pinetalla','nature-tree-palm','nature-tree-palmbend','nature-tree-palmshort','nature-tree-palmtall','nature-tree-simple-dark','nature-tree-blocks-dark','nature-tree-cone-dark','nature-tree-default-dark','nature-tree-thin-dark','nature-rock-largea','nature-rock-largeb','nature-rock-largec','nature-rock-larged','nature-rock-largee','nature-rock-largef','nature-rock-talla','nature-rock-tallb','nature-rock-tallc','nature-rock-smalla','nature-rock-smallb','nature-rock-smallflata','nature-stone-largea','nature-stone-largeb','nature-stone-largec','nature-stone-talla','nature-stone-tallb','nature-stone-smalla','nature-plant-bush','nature-plant-bushdetailed','nature-plant-bushlarge','nature-plant-bushsmall','nature-plant-flatshort','nature-plant-flattall','nature-grass','nature-grass-large','nature-grass-leafs','nature-grass-leafslarge','nature-flower-reda','nature-flower-yellowa','nature-flower-purplea','nature-flower-redb','nature-cactus-short','nature-cactus-tall','nature-lily-large','nature-lily-small','nature-mushroom-red','nature-mushroom-tan','nature-hanging-moss','nature-log','nature-log-large','nature-log-stack','nature-stump-old','nature-stump-oldtall','nature-stump-round','nature-stump-rounddetailed'];
  const NATURE_SETS={
    broadleaf:['nature-tree-oak','nature-tree-default','nature-tree-detailed','nature-tree-tall','nature-tree-simple','nature-tree-fat','nature-tree-plateau'],
    broadleafSmall:['nature-tree-small','nature-tree-simple','nature-tree-fat','nature-tree-plateau'],
    conifer:['nature-tree-pinedefaulta','nature-tree-pinedefaultb','nature-tree-pinerounda','nature-tree-pineroundb','nature-tree-pineroundc','nature-tree-pinetalla'],
    coniferSmall:['nature-tree-pinesmalla','nature-tree-pinesmallb','nature-tree-pineroundb','nature-tree-pineroundc'],
    palm:['nature-tree-palm','nature-tree-palmbend','nature-tree-palmtall','nature-tree-palmshort'],
    dead:['nature-tree-simple-dark','nature-tree-cone-dark','nature-tree-default-dark','nature-tree-thin-dark'],
    rock:['nature-rock-largea','nature-rock-largeb','nature-rock-largec','nature-rock-larged','nature-rock-largee','nature-rock-largef'],
    rockSmall:['nature-rock-smalla','nature-rock-smallb','nature-rock-smallflata'],
    rockTall:['nature-rock-talla','nature-rock-tallb','nature-rock-tallc'],
    stone:['nature-stone-largea','nature-stone-largeb','nature-stone-largec'],
    stoneSmall:['nature-stone-smalla','nature-rock-smalla','nature-rock-smallb'],
    stoneTall:['nature-stone-talla','nature-stone-tallb','nature-rock-talla','nature-rock-tallb'],
    bush:['nature-plant-bush','nature-plant-bushdetailed','nature-plant-bushlarge'],
    bushSmall:['nature-plant-bushsmall','nature-plant-bush','nature-plant-flatshort'],
    fern:['nature-plant-flattall','nature-plant-flatshort','nature-plant-bushdetailed','nature-grass-leafslarge'],
    grass:['nature-grass','nature-grass-large','nature-grass-leafs','nature-grass-leafslarge'],
    flower:['nature-flower-reda','nature-flower-yellowa','nature-flower-purplea','nature-flower-redb'],
    cactus:['nature-cactus-short','nature-cactus-tall'],
    debris:['nature-log','nature-log-large','nature-log-stack','nature-stump-old','nature-stump-oldtall','nature-stump-round','nature-stump-rounddetailed'],
    stump:['nature-stump-round','nature-stump-rounddetailed','nature-stump-old'],
    // 四类外圈道具改用程序化建模的真实网格（见 tools/build-extra-props.mjs），尺寸单位是米。
    dune:['extra-dune'],
    mound:['extra-mud-mound'],
    plank:['extra-boardwalk'],
    scrap:['extra-scrap-pile'],
  };
  const NATURE_KEY='PreviewNatureAssetData';
  // 外圈四类道具（沙丘/泥滩/栈道/废料堆）原先只有运行时拼的占位几何，这里改用
  // tools/build-extra-props.mjs 程序化建模出来的真实网格 GLB（带法线和顶点色）。
  const EXTRA_MODELS=['extra-dune','extra-mud-mound','extra-boardwalk','extra-scrap-pile'];
  const EXTRA_KEY='PreviewExtraAssetData';
  // 自然件材质按底色共享：不同模型只要底色相同就用同一个材质实例，
  // 这样 addProp 落位后的合批才能把跨模型的网格真正并成一次绘制。
  const natureMaterials=new Map();
  function normalizeNatureAsset(T,scene){
    scene.traverse(node=>{
      if(!node.isMesh)return;
      const geometry=node.geometry;
      if(!geometry.hasAttribute('color')){
        // 补一份全白顶点色，保证同材质合批时属性集合一致（mergeGeometries 要求属性对齐）。
        geometry.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count*3).fill(1),3));
      }
      const source=node.material;
      const color=source&&source.color?source.color:new T.Color(0xffffff);
      const key=color.getHexString();
      let material=natureMaterials.get(key);
      if(!material){
        material=new T.MeshStandardMaterial({color:color.clone(),roughness:.92,metalness:0,vertexColors:true});
        natureMaterials.set(key,material);
      }
      node.material=material;
    });
    return scene;
  }
  const expeditionGear=()=>global.ExpeditionEquipment?.entries||[];
  const modelLabels={cm34:'CM34',hstv:'HSTV-L',t90m:'T-90M',humvee:'悍马',m1:'M1A2',bmpt:'BMPT',apache:'阿帕奇',
    'border-outpost-terrain':'战场地形',ground:'地面贴图','zombie-factory':'兵工厂','frontline-hq':'战线总部',
    'zombie-walker':'普通丧尸','zombie-runner':'疾行丧尸','zombie-brute':'大型丧尸','zombie-titan':'泰坦丧尸',
    'frontline-wall':'防守墙段','frontline-breach':'防线破口','road-barrier':'混凝土路障',
    'd01-straight':'下沉战壕直段','d01-entry':'下沉战壕坡口',
    'trench-straight':'战壕直段','trench-entry':'战壕入口','fixed-turret':'固定火力点',
    'expedition-terrain':'远征地形','expedition-bridge-intact':'栈桥完整态','expedition-bridge-gap':'栈桥缺板态',
    'expedition-crate':'远征物资箱','expedition-base':'基地外壳','expedition-store':'旧摊棚',
    'expedition-arch':'基地旧门框','expedition-board':'招募告示板','expedition-factory':'东岸旧厂房',
    'expedition-kiosk':'回收终端','expedition-workbench':'工作台','expedition-stall':'摊亭',
    'expedition-counter':'村镇柜台','expedition-marker':'路标','expedition-reeds':'河岸香蒲',
    'expedition-b02':'仓库 B02','expedition-b03':'指挥所 B03','expedition-b06':'公寓 B06',
    'expedition-b07':'破损民居 B07','expedition-police':'巡逻车','expedition-truck':'货运卡车',
    'expedition-cityshop':'临街商铺','expedition-cityoffice':'办公楼','expedition-citytower':'塔楼',
    'expedition-npc':'旧居民','expedition-infected':'感染者',
    'expedition-npc-resident':'村民','expedition-npc-patrol':'巡警','expedition-npc-clerk':'店员',
    'expedition-parking-bay':'停车位','expedition-debris-chunk':'碎石道具'};

  function decodeBytes(encoded) {
    if(Uint8Array.fromBase64)return Uint8Array.fromBase64(encoded);
    const raw=atob(encoded),bytes=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
    return bytes;
  }

  // Keep these scripts usable when the launcher opens the game through file://.
  function loadVendor(file,read,timeoutMs=15000) {
    return new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      const finish=error=>{
        clearTimeout(timer);
        script.onload=script.onerror=null;
        script.remove();
        if(error){reject(error);return}
        const value=read();
        if(value)resolve(value);
        else reject(new Error('离线资源内容为空'));
      };
      const timer=setTimeout(()=>finish(new Error('读取离线资源超时')),timeoutMs);
      script.onload=()=>finish();
      script.onerror=()=>finish(new Error('无法读取离线资源'));
      script.src=new URL('src/vendor/'+file,document.baseURI).href;
      document.head.append(script);
    });
  }

  function loadSidecar([file,key],timeoutMs) {
    return loadVendor(file,()=>{
      const value=global[key];
      delete global[key];
      return value;
    },timeoutMs);
  }

  function cached(name,load,timeoutMs=20000) {
    if(!pending.has(name)){
      let timer;
      const timeout=new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(new Error('资源解码超时')),timeoutMs);
      });
      const job=Promise.race([Promise.resolve().then(load),timeout])
        .catch(error=>{pending.delete(name);throw error})
        .finally(()=>clearTimeout(timer));
      pending.set(name,job);
    }
    return pending.get(name);
  }

  function preload(additionalVehicles, progress, isTraining=false, mode='preview') {
    const names=[
      'cm34',...additionalVehicles,...BUILDINGS,...DAMAGE_MODELS,'road-barrier',
      ...(mode==='preview'?['hstv','t90m','border-outpost-terrain']:[]),
      'd01-straight','d01-entry',
      ...(mode!=='preview'?['trench-straight','trench-entry','fixed-turret']:[]),
      ...(isTraining?['training-target']:[]),
      ...(mode==='zombie'?['zombie-walker','zombie-runner','zombie-brute','zombie-titan','zombie-factory','frontline-wall','frontline-breach']:[]),
      ...(mode==='expedition'?[...EXPEDITION_MODELS,...NATURE_MODELS,...EXTRA_MODELS,...expeditionGear().map(e=>e.asset),'soldier-ally-tactical-hy3d','expedition-police-hy3d','expedition-humvee-hy3d',
        // 远征载具直接套用战役成熟模型：HSTV-L 走战役 sidecar（hstv）。
        // 悍马走 detailedModels.humvee → expedition-humvee-hy3d（已在上面列出）；
        // sidecars['humvee-hy3d'] 指向的全局名并不存在，不能再列。
        'hstv']:[]),
      ...['ally','enemy'].flatMap(side=>TROOPS.map(type=>'soldier-'+side+'-'+type)),
      ...WEAPONS.map(type=>'weapon-'+type),
      ...['shell','rocket','missile','grenade'].map(type=>'projectile-'+type),
      'ground',...PROP_MODELS,
    ];
    // These vehicle sidecars improve visuals only; the campaign has a low-detail 3D substitute.
    return loadAssets([...new Set(names)],progress,{allowVehicleFallback:true})
  }

  async function loadAssets(names,progress,{allowVehicleFallback=false}={}){
    names=[...new Set([...names,...names.map(name=>detailedModels[name]).filter(Boolean)])];
    const isDetail=name=>name.endsWith('-hy3d')&&Object.hasOwn(sidecars,name);
    const isExpedition=name=>EXPEDITION_MODELS.includes(name);
    const isEquipment=name=>expeditionGear().some(e=>e.asset===name);
    const optional=name=>PROP_MODELS.includes(name)||isDetail(name)||isExpedition(name)||isEquipment(name)||NATURE_MODELS.includes(name)||EXTRA_MODELS.includes(name)||allowVehicleFallback&&Object.hasOwn(sidecars,name);
    const runtime=cached('runtime',()=>loadVendor('three-preview.js',()=>global.PreviewThree));
    const pack=cached('pack',()=>loadVendor('campaign-preview-assets.js',()=>global.PreviewAssetData));
    // 只有请求了远征模型时才加载远征包，避免拖慢战役与样板的首帧。
    const expeditionPack=names.some(isExpedition)
      ?cached('expedition-pack',()=>loadVendor('expedition-assets.js',()=>global[EXPEDITION_KEY],20000),25000)
      :null;
    // Hunyuan high-poly actors: optional, so a missing pack only falls back to the low-poly models.
    const hy3dActorPack=names.some(name=>HY3D_ACTOR_MODELS.includes(name))
      ?cached('hy3d-actor-pack',()=>loadVendor('expedition-hy3d-actors.js',()=>global[HY3D_ACTOR_KEY],9000).catch(()=>null),12000)
      :null;
    const hy3dBuildingPack=names.some(name=>HY3D_BUILDING_MODELS.includes(name))
      ?cached('hy3d-building-pack',()=>loadVendor('expedition-hy3d-buildings.js',()=>global[HY3D_BUILDING_KEY],9000).catch(()=>null),12000)
      :null;
    let T,data;
    try{
      [T,data]=await Promise.all([runtime,pack]);
    }catch(error){
      throw new Error('3D 资源包加载失败，可再次确认出战。',{cause:error});
    }
    const loader=new T.GLTFLoader();
    let settled=0;
    const results=await Promise.allSettled(names.map(name=>cached(name,async()=>{
      if(name==='ground'){
        const encoded=await loadSidecar(['campaign-preview-ground.js','PreviewGroundData']);
        const image=new Image();
        image.src='data:image/png;base64,'+encoded;
        // decode() can stay pending on large data URLs; fall back to the load event.
        await Promise.race([
          image.decode().catch(()=>{}),
          new Promise((resolve,reject)=>{
            if(image.complete&&image.naturalWidth)return resolve();
            image.addEventListener('load',()=>resolve(),{once:true});
            image.addEventListener('error',()=>reject(new Error('地面贴图解码失败')),{once:true});
          }),
        ]);
        if(!image.naturalWidth)throw new Error('地面贴图解码失败');
        return image;
      }
      let encoded;
      if(PROP_MODELS.includes(name)){
        const props=await cached('prop-pack',()=>loadSidecar(['campaign-preview-props.js','PreviewSceneProps'],5500),6000);
        encoded=props[name];
      }else if(isEquipment(name)){
        encoded=(await cached('expedition-equipment-pack',()=>loadVendor('expedition-equipment-assets.js',()=>global.PreviewExpeditionEquipmentData,8000),9000))[name];
      }else if(isExpedition(name)){
        const hy3d=hy3dActorPack?await hy3dActorPack:null;
        const hy3dBuilding=hy3dBuildingPack?await hy3dBuildingPack:null;
        encoded=(hy3d&&hy3d[name])??(hy3dBuilding&&hy3dBuilding[name])??(expeditionPack?(await expeditionPack)[name]:undefined);
      }else if(NATURE_MODELS.includes(name)){
        encoded=(await cached('nature-pack',()=>loadVendor('expedition-nature-assets.js',()=>global[NATURE_KEY],12000),15000))[name];
      }else if(EXTRA_MODELS.includes(name)){
        encoded=(await cached('extra-pack',()=>loadVendor('expedition-extra-assets.js',()=>global[EXTRA_KEY],9000),12000))[name];
      }else encoded=name.startsWith('d01-')?
        (await cached('trench-d01',()=>loadVendor('campaign-preview-trench-d01.js',()=>global.PreviewTrenchD01)))[name]:
        sidecars[name]?await loadSidecar(sidecars[name],optional(name)?5500:undefined):data[name];
      if(!encoded)throw new Error('模型不存在');
      const asset=await loader.parseAsync(decodeBytes(encoded).buffer,'');
      if(!asset.scene)throw new Error('模型场景为空');
      asset.scene.animations=asset.animations;
      return NATURE_MODELS.includes(name)||EXTRA_MODELS.includes(name)?normalizeNatureAsset(T,asset.scene):asset.scene;
    },optional(name)?6500:undefined).finally(()=>progress?.(++settled,names.length))));
    const failed=names.filter((name,index)=>results[index].status==='rejected'&&!optional(name));
    if(failed.length){
      const labels=failed.map(name=>modelLabels[name]||(name.startsWith('soldier')?'步兵模型':name.startsWith('weapon')?'武器模型':name.startsWith('projectile')?'弹体模型':'建筑模型'));
      throw new Error(`${[...new Set(labels)].join('、')}加载失败，可再次确认出战。`,{cause:results[names.indexOf(failed[0])].reason});
    }
    const unavailable=names.filter((name,index)=>results[index].status==='rejected');
    if(unavailable.length)console.warn('部分高精度模型未加载，使用简化外观 · '+unavailable.map(name=>modelLabels[name]||name).join('、'));
    const assets=Object.fromEntries(names.flatMap((name,index)=>results[index].status==='fulfilled'?[[name,results[index].value]]:[]));
    const ground=assets.ground;
    delete assets.ground;
    return {assets,ground};
  }

  function openSurface() {
    const canvas = document.createElement('canvas');
    canvas.className = 'preview-world';
    canvas.setAttribute('aria-hidden', 'true');
    const context=canvas.getContext('webgl2',{antialias:true,alpha:false});
    return context?{canvas,context,release:()=>context.getExtension('WEBGL_lose_context')?.loseContext()}:null;
  }

  function create(hud, layout, {assets,ground:groundImage}, onUnavailable, surface) {
    const T=global.PreviewThree,{canvas,context,release}=surface;
    // 远征 NPC 的巡游：位置由 ExpeditionMode.stepNpcs 推进，这里只负责把模型摆到对应坐标、
    // 朝向行进方向，并在 Idle 与移动动画之间按权重过渡。移动片段与播放速率来自模式层的档案，
    // 居民 / 巡警 / 店员只有 Run，就放慢播放当成快走；感染者有真正的 Walk。
    function makeNpcActor(id,name,root,source){
      const profile=global.ExpeditionMode?.npcProfile?.(name);
      const idle=source.animations?.find(clip=>clip.name==='Idle')||null;
      const move=profile?source.animations?.find(clip=>clip.name===profile.clip)||null:null;
      const mixer=idle?new T.AnimationMixer(root):null;
      const idleAction=mixer&&idle?mixer.clipAction(idle):null;
      const moveAction=mixer&&move?mixer.clipAction(move):null;
      if(idleAction)idleAction.setEffectiveWeight(1);
      if(moveAction){moveAction.timeScale=profile.rate;moveAction.setEffectiveWeight(0);moveAction.play()}
      return {id,root,mixer,idleAction,moveAction,blend:0};
    }
    function syncNpcActor(actor,dt){
      const npc=global.ExpeditionMode?.npcAt?.(actor.id);
      if(!npc)return;
      actor.root.position.x=npc.x*SCALE;
      actor.root.position.z=npc.y*SCALE;
      actor.root.rotation.y=-npc.angle;
      if(actor.mixer){
        // 0.25 s 左右的过渡，避免起步 / 停下时动作硬切。
        actor.blend=Math.max(0,Math.min(1,actor.blend+(npc.moving?dt*4:-dt*4)));
        actor.idleAction?.setEffectiveWeight(1-actor.blend);
        actor.moveAction?.setEffectiveWeight(actor.blend);
        actor.mixer.update(dt);
      }
    }
    const renderer = new T.WebGLRenderer({canvas,context,antialias:true,alpha:false});
    const gl=renderer.getContext();
    const info=gl.getExtension('WEBGL_debug_renderer_info');
    const software=info&&/swiftshader|llvmpipe|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
    renderer.setPixelRatio(1);
    const chosenQuality=global.GameSettings?.get('renderQuality')||'auto';
    const adaptive=chosenQuality==='auto';
    renderer.shadowMap.enabled=!software&&chosenQuality!=='low';
    const scene = new T.Scene();
    scene.background = new T.Color(0x8d907d);
    scene.fog = new T.Fog(0x8d907d, 31, 85);
    const camera = new T.PerspectiveCamera(44, hud.width / hud.height, .12, 115);
    const lights = new T.DirectionalLight(0xffe1b0, 1.75);
    lights.castShadow=true;
    lights.shadow.mapSize.set(768,768);
    lights.shadow.autoUpdate=false;
    Object.assign(lights.shadow.camera,{left:-21,right:21,top:21,bottom:-21,near:1,far:65});
    lights.shadow.camera.updateProjectionMatrix();
    lights.shadow.bias=-.0004;
    lights.shadow.normalBias=.045;
    scene.add(new T.HemisphereLight(0xe7eee3, 0x75674f, 1.13), lights, lights.target);

    const models = global.CampaignPreviewModels.create(T);
    const projectiles = global.CampaignPreviewProjectiles.create(T,models,scene,SCALE);
    const trenchCuts=TrenchTerrain.layout(layout.trenches,SCALE);
    const balancedInfantry=!!(assets['soldier-ally-rifle-hy3d']&&assets['soldier-enemy-rifle-hy3d']);
    const portals=assets['tunnel-entrance']?CampaignPreviewMap.portals(layout):[];
    const openingUniforms=new Float32Array(portals.flatMap(portal=>[portal.x*SCALE,portal.y*SCALE,portal.fx,portal.fz]));
    const propTemplates=new Map();
    const terrain = new T.Group();
    scene.add(terrain);
    const actors = new Map();
    const fallen = new Map();
    const obstacles = new Map();
    const ephemeral = new Map();
    const texturedMaterials=new Map();
    const pickable = [];
    const extra = [];
    const target = new T.Vector3();
    const pointer = new T.Vector2();
    const ray = new T.Raycaster();
    const ground = new T.Plane(new T.Vector3(0, 1, 0), 0);
    const tmp = new T.Vector3();
    const vertical = new T.Vector3(0,1,0), swing = new T.Vector3(0,0,1);
    const frustum=new T.Frustum(),viewProjection=new T.Matrix4(),actorBounds=new T.Sphere();
    const obstacleBounds=new T.Sphere();
    let view = 0;
    let initialized = false;
    let disposed = false;
    let phase = 'approach';
    let lastFrame = 0;
    let practice;
    let followX = 0, followZ = 0, followFloor=0;
    let bufferWidth=0,bufferHeight=0,lastShadow=0;
    const nativeScale=Math.min(window.devicePixelRatio||1,1.25);
    const maxResolution=(global.GameSettings?.qualityMultiplier()??1)*nativeScale;
    let resolution=software?Math.min(.58,maxResolution):maxResolution;
    let measuredFrom=0,measuredFrames=0,measuredWork=0;
    let frameNumber=0;
    let streaming=null;
    const handleLoss = event => {
      event.preventDefault();
      if (!disposed) onUnavailable();
    };
    canvas.addEventListener('webglcontextlost', handleLoss);

    const own = resource => (extra.push(resource), resource);
    function surfaceTexture(kind){
      const bitmap=document.createElement('canvas');
      bitmap.width=bitmap.height=512;
      const ctx=bitmap.getContext('2d');
      let seed=kind==='vehicle'?84117:kind==='building'?92471:112937;
      const rng=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
      ctx.fillStyle=kind==='building'?'#e7e3d7':'#f5f2eb';
      ctx.fillRect(0,0,512,512);
      for(let i=0;i<6900;i++){
        const shade=i%3?'rgba(33,36,30,.09)':'rgba(255,255,234,.31)';
        ctx.fillStyle=shade;
        const spread=kind==='building'&&i%5===0?20:5;
        ctx.fillRect(rng()*512,rng()*512,.5+rng()*spread,.5+rng()*(kind==='cloth'?2:5))
      }
      if(kind==='vehicle'){
        ctx.fillStyle='rgba(47,53,36,.16)';
        for(let i=0;i<17;i++){
          const x=rng()*512,y=rng()*512;
          ctx.beginPath();ctx.ellipse(x,y,29+rng()*55,14+rng()*43,rng()*3,0,Math.PI*2);ctx.fill()
        }
        for(let i=0;i<100;i++){
          const size=1+rng()*27;
          ctx.fillStyle=i%3?'rgba(46,46,37,.21)':'rgba(255,251,227,.55)';
          ctx.fillRect(rng()*512,rng()*512,size,.5+rng()*2.3)
        }
      }else if(kind==='building'){
        for(let i=0;i<54;i++){
          ctx.fillStyle='rgba(55,50,35,.08)';
          ctx.fillRect(rng()*512,rng()*512,2+rng()*4,20+rng()*110)
        }
      }else{
        ctx.fillStyle='rgba(56,57,48,.11)';
        for(let i=0;i<512;i+=5)ctx.fillRect(0,i,512,1)
      }
      const map=own(new T.CanvasTexture(bitmap));
      map.colorSpace=T.SRGBColorSpace;
      map.flipY=false;
      return map
    }
    const finishMaps={
      vehicle:surfaceTexture('vehicle'),
      building:surfaceTexture('building'),
      cloth:surfaceTexture('cloth'),
    };

    const groundDepth = layout.level.h * SCALE;
    const groundMap=own(new T.Texture(groundImage));
    groundMap.name='Battlefield ground';
    groundMap.colorSpace=T.SRGBColorSpace;
    groundMap.wrapS=groundMap.wrapT=T.RepeatWrapping;
    groundMap.repeat.set(5*layout.level.w/1500,4*layout.level.h/1120);
    groundMap.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    groundMap.needsUpdate=true;
    const fieldMaterial = own(new T.MeshStandardMaterial({map:groundMap,roughness:1}));
    // Original tile generated locally; no extra asset download or collision change.
    const roadCanvas=document.createElement('canvas');
    roadCanvas.width=roadCanvas.height=256;
    const roadCtx=roadCanvas.getContext('2d');
    let roadSeed=51197;
    const roadRand=()=>((roadSeed=(Math.imul(1664525,roadSeed)+1013904223)>>>0)/4294967296);
    roadCtx.fillStyle='#8b826c';
    roadCtx.fillRect(0,0,256,256);
    for(let i=0;i<1900;i++){
      const x=roadRand()*256,y=roadRand()*256;
      const width=.5+roadRand()*(i<180?13:3.4),height=.5+roadRand()*(i<180?7:2.4);
      roadCtx.fillStyle=i%4===0?'rgba(217,202,172,.43)':i%4===1?'rgba(72,64,52,.36)':'rgba(106,96,76,.27)';
      for(const dx of [0,-256])for(const dy of [0,-256]){
        roadCtx.fillRect(x+dx,y+dy,width,height);
      }
    }
    const roadMap=own(new T.CanvasTexture(roadCanvas));
    roadMap.wrapS=roadMap.wrapT=T.RepeatWrapping;
    roadMap.colorSpace=T.SRGBColorSpace;
    roadMap.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
    const roadShoulder=own(new T.MeshStandardMaterial({map:roadMap,color:0xada387,roughness:1}));
    const roadSurface=own(new T.MeshStandardMaterial({map:roadMap,color:0xe6dbc5,roughness:1}));
    if(portals.length){cutGround(fieldMaterial);cutGround(roadShoulder);cutGround(roadSurface)}
    // 自由远征：使用自己的原创地形网格，地面材质仍走共享地表贴图。
    const expeditionTerrain=layout.props?assets['expedition-terrain']:null;
    if(expeditionTerrain){
      const authored=expeditionTerrain.clone(true);
      // Authored in metres over the whole map; scale to the shared scene unit so
      // the river, road and banks land exactly on their game coordinates.
      authored.scale.setScalar(SceneScale.metre);
      authored.updateMatrixWorld(true);
      authored.traverse(object=>{
        if(!object.isMesh)return;
        object.receiveShadow=true;
        object.castShadow=false;
        if(object.name==='BattlefieldGround')object.material=fieldMaterial;
      });
      terrain.add(authored);
    }else if(layout.official)buildLiveTerrain(fieldMaterial);
    else{
    const authoredTerrain=assets['border-outpost-terrain'].clone(true);
    authoredTerrain.updateMatrixWorld(true);
    authoredTerrain.traverse(object=>{
      if(!object.isMesh)return;
      object.receiveShadow=true;
      const authoredName=object.name.replaceAll('_',' ');
      if(authoredName.startsWith('Field fortifications'))object.visible=false;
      else if(/^(Dirt approach|Service road|Supply bypass) /.test(authoredName))cutAuthoredPath(object);
      if(object.name==='BattlefieldGround')object.material=fieldMaterial;
    });
    terrain.add(authoredTerrain);
    }
    const tunnelViews=portals.map(portal=>{
      const root=cloneProp('tunnel-entrance');
      root.position.set(portal.x*SCALE,0,portal.y*SCALE);
      root.rotation.y=portal.angle;
      terrain.add(root);
      const view={root,portals:[portal]};
      prepareFade(view,node=>node.material.name.startsWith('Soil ')||node.material.name==='Concrete | tunnel shade');
      return view;
    });
    addFieldTrenches();
    // 自由远征的固定道具：基地外壳、设施、路标和河岸植被。全部是真实网格，
    // 原点在落地面，按米制尺寸直接摆放，不改交易点、碰撞或存档 ID。
    const expeditionProps=new Map();
    // 载具位点不再摆静态道具：游戏层会按 layout.vehicles 生成可驾驶载具 actor。
    // 已砍倒 / 被载具撞毁的核心道具（果园树）不走这里跳过：下方每帧的 felled 循环
    // 会让它们倒下、沉地并留下树桩，观感比直接消失好。
    const vehiclePropIds=new Set((layout.vehicles||[]).map(site=>site.id));
    for(const item of layout.props||[]){
      if(vehiclePropIds.has(item.id))continue;
      const name=item.asset==='expedition-npc'&&assets['expedition-npc-resident']?'expedition-npc-resident':item.asset;
      const source=assets[name];
      if(!source)continue;
      // NPCs need their skinned hierarchy and idle mixer; static props use the
      // same per-material batching path as campaign props so the expedition
      // does not spend hundreds of draw calls on separate Blender primitives.
      const root=EXPEDITION_IDLE_MODELS.has(name)?cloneAsset(name):cloneProp(name);
      // Authored in metres; the shared scene unit is SceneScale.metre per metre.
      // `scale` keeps proportions uniform, `lift` drops models whose origin is above the feet.
      const unit=SceneScale.metre*(item.scale||1);
      root.scale.setScalar(unit);
      const lift=name!==item.asset?0:(item.lift||0);
      root.position.set(item.x*SCALE,-lift*unit,item.y*SCALE);
      root.rotation.y=-(item.angle||0);
      terrain.add(root);
      const npc=EXPEDITION_IDLE_MODELS.has(name)?makeNpcActor(item.id,name,root,source):null;
      const idle=EXPEDITION_IDLE_MODELS.has(name)?source.animations?.find(clip=>clip.name==='Idle'):null;
      const mixer=npc?null:(idle?new T.AnimationMixer(root):null);
      if(mixer)mixer.clipAction(idle).play();
      const farRoot=item.farAsset&&assets[item.farAsset]?cloneProp(item.farAsset):null;
      if(farRoot){
        farRoot.scale.copy(root.scale);farRoot.position.copy(root.position);farRoot.rotation.copy(root.rotation);
        farRoot.visible=false;terrain.add(farRoot);
      }
      expeditionProps.set(item.id,{id:item.id,root,asset:name,mixer,npc,farRoot,farActive:false,baseY:root.position.y});
    }
    // 栈桥两态：外观随真实修桥状态切换，模型缺失时保留碰撞与规则。
    let bridgeView=null;
    if(layout.bridge){
      const {x,y}=layout.bridge;
      bridgeView={x:x*SCALE,z:y*SCALE,intact:null,gap:null,active:null};
      for(const [key,name] of [['intact','expedition-bridge-intact'],['gap','expedition-bridge-gap']]){
        if(!assets[name])continue;
        const root=cloneAsset(name);
        root.scale.setScalar(SceneScale.metre);
        root.position.set(bridgeView.x,0,bridgeView.z);
        // The authored span runs along Blender Y, which is game Z; turn it across the river.
        root.rotation.y=Math.PI/2;
        root.visible=false;
        terrain.add(root);
        bridgeView[key]=root;
      }
    }
    function showBridge(repaired){
      if(!bridgeView)return;
      const next=repaired?bridgeView.intact:bridgeView.gap;
      if(bridgeView.active===next)return;
      if(bridgeView.active)bridgeView.active.visible=false;
      if(next)next.visible=true;
      bridgeView.active=next;
    }
    showBridge(!!layout.bridgeRepaired);
    // The border fence and tree line belong to the outpost map only.
    if(!layout.props)for(let i=1;i<15;i++){
      const z=groundDepth/15*i;
      models.box(terrain,0x665f49,-.06,.41,z,.12,.82,.12);
      for(const y of [.28,.62])models.box(terrain,0x4c4e3f,-.06,y,z-1.4,.023,.024,groundDepth/15);
      const treeZ=(i*6.71)%groundDepth;
      const treeX=-1.7-(i%4)*1.65;
      models.cylinder(terrain,0x584a36,treeX,.71,treeZ,.112,1.45,.112);
      models.ball(terrain,i%2?0x677052:0x536143,treeX,1.85,treeZ,.68,1.0,.61);
      models.ball(terrain,0x596646,treeX+.33,2.22,treeZ+.19,.57,.68,.54)
    }
    const foliageRoutes=[[layout.road,49],[layout.flank,20],[layout.bypass,44]];
    const scatterCount=Math.min(480,Math.round(120*layout.level.w*layout.level.h/(1500*1120)));
    const scatterCovers=layout.covers||[];
    for (let i=0;i<scatterCount;i++) {
      const dx=(i*719+27)%(layout.level.w-10), dz=(i*491+109)%(layout.level.h-10);
      const px=dx*SCALE, pz=dz*SCALE;
      if (scatterCovers.some(p=>Math.hypot(dx-p.x,dz-p.y)<p.r+10)) continue;
      if (layout.river&&dx>layout.river.x0-24&&dx<layout.river.x1+24&&dz<layout.river.y1+24) continue;
      if(trenchCuts.some(t=>px>=t.x0-.55&&px<=t.x1+.55&&pz>=t.z0-.55&&pz<=t.z1+.55))continue;
      if (foliageRoutes.some(([route,radius])=>route.some((point,index)=>
        index>0&&nearSegment(dx,dz,route[index-1],point,radius)))) continue;
      const patch=(i%5)*.046;
      models.ball(terrain, i%3 ? 0x66694b : 0x8b8264,px,.04,pz,.09+patch,.04+patch*.3,.13+patch).rotation.y=i;
      if (i%5===0) {
        models.cylinder(terrain, 0x605e45,px,.2,pz,.046,.38,.046);
        models.ball(terrain, 0x596447,px,.41,pz,.27,.21,.236);
      }
    }

    // Keep the shared terrain asset intact. Only surfaces at ground level inside the ramp opening are cut.
    function cutGround(material){
      const {halfWidth,rear,front}=CampaignPreviewMap.portalCut;
      material.customProgramCacheKey=()=>`tunnel-openings-${portals.length}`;
      material.onBeforeCompile=shader=>{
        shader.uniforms.tunnelOpenings={value:openingUniforms};
        shader.vertexShader='varying vec3 vTunnelWorld;\n'+shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\nvTunnelWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        shader.fragmentShader=`varying vec3 vTunnelWorld;\nuniform vec4 tunnelOpenings[${portals.length}];\n`+
          shader.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
            if (vTunnelWorld.y < 0.075) {
              for (int i = 0; i < ${portals.length}; i++) {
                vec2 offset = vTunnelWorld.xz - tunnelOpenings[i].xy;
                vec2 forward = tunnelOpenings[i].zw;
                float along = dot(offset, forward);
                float across = dot(offset, vec2(forward.y, -forward.x));
                if (abs(across) < ${halfWidth} && along > ${rear} && along < ${front}) discard;
              }
            }`);
      };
      return material;
    }

    function cloneProp(name){
      if(!propTemplates.has(name)){
        const source=assets[name],template=models.group();
        source.updateMatrixWorld(true);
        source.traverse(node=>{
          if(!node.isMesh)return;
          const mesh=node.clone(false);
          // Solid-color props have no maps. Drop unused UVs before batching mixed
          // Blender meshes, but never strip UVs from textured expedition GLBs.
          const mat=mesh.material;
          const textured=mat&&!Array.isArray(mat)&&!!(mat.map||mat.normalMap||mat.roughnessMap||mat.metalnessMap||mat.aoMap||mat.emissiveMap||mat.alphaMap);
          if(mesh.geometry.hasAttribute('uv')&&!textured)mesh.geometry=own(mesh.geometry.clone()).deleteAttribute('uv');
          node.matrixWorld.decompose(mesh.position,mesh.quaternion,mesh.scale);
          template.add(mesh);
        });
        models.batch(template,name==='tunnel-entrance');
        propTemplates.set(name,template);
      }
      return propTemplates.get(name).clone(true);
    }

    function planeMesh(polygons,y,material,w,d,roadUV=false){
      const positions=[],uvs=[];
      for(const polygon of polygons)for(const piece of TrenchTerrain.withoutCut(polygon,trenchCuts)){
        for(let i=1;i<piece.length-1;i++)for(const [x,z] of [piece[0],piece[i],piece[i+1]]){
          positions.push(x,y,z);
          if(roadUV)uvs.push(x*.25,z*.25); else uvs.push((x+12)/(w+24),1-(z+12)/(d+24));
        }
      }
      const geometry=own(new T.BufferGeometry());
      geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
      geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
      geometry.computeVertexNormals();
      const mesh=new T.Mesh(geometry,material);
      mesh.receiveShadow=true;
      terrain.add(mesh);
    }

    function buildLiveTerrain(fieldMaterial){
      const w=layout.level.w*SCALE,d=layout.level.h*SCALE;
      planeMesh([[[-12,-12],[-12,d+12],[w+12,d+12],[w+12,-12]]],0,fieldMaterial,w,d);
      const ribbons=width=>layout.road.slice(1).flatMap((b,i)=>{
        const a=layout.road[i],ax=a.x*SCALE,az=a.y*SCALE,bx=b.x*SCALE,bz=b.y*SCALE;
        const dx=bx-ax,dz=bz-az,length=Math.hypot(dx,dz);
        if(length<.01)return [];
        const nx=dz/length*width/2,nz=-dx/length*width/2;
        return [[[ax+nx,az+nz],[ax-nx,az-nz],[bx-nx,bz-nz],[bx+nx,bz+nz]]];
      });
      planeMesh(ribbons(3.18),.018,roadShoulder,w,d,true);
      planeMesh(ribbons(2.77),.027,roadSurface,w,d,true);
    }

    function cutAuthoredPath(source){
      const attribute=source.geometry.attributes.position,index=source.geometry.index;
      const points=[],uvs=[],position=new T.Vector3(),vertices=[];
      for(let i=0;i<attribute.count;i++){
        position.fromBufferAttribute(attribute,i).applyMatrix4(source.matrixWorld);
        vertices.push(position.clone());
      }
      for(let i=0;i<(index?.count??attribute.count);i+=3){
        const ids=index?[index.getX(i),index.getX(i+1),index.getX(i+2)]:[i,i+1,i+2];
        const [a,b,c]=ids.map(id=>vertices[id]);
        const polygon=[a,b,c].map(p=>[p.x,p.z]);
        const area=(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);
        if(Math.abs(area)<1e-9)continue;
        for(const part of TrenchTerrain.withoutCut(polygon,trenchCuts)){
          for(let n=1;n<part.length-1;n++)for(const [x,z] of [part[0],part[n],part[n+1]]){
            const u=((x-a.x)*(c.z-a.z)-(z-a.z)*(c.x-a.x))/area;
            const v=((b.x-a.x)*(z-a.z)-(b.z-a.z)*(x-a.x))/area;
            points.push(x,a.y+u*(b.y-a.y)+v*(c.y-a.y),z);
            uvs.push(x*.25,z*.25);
          }
        }
      }
      const geometry=own(new T.BufferGeometry());
      geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
      geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
      geometry.computeVertexNormals();
      const clipped=new T.Mesh(geometry,roadSurface);
      clipped.receiveShadow=true;
      terrain.add(clipped);
      source.visible=false;
    }

    function addFieldTrenches(){
      const batches=new Map();
      for(const cut of trenchCuts){
        for(const [name,x,span,angle] of [
          ['d01-entry',cut.x0+cut.ramp/2,cut.ramp,0],
          ['d01-straight',cut.x,cut.length-2*cut.ramp,0],
          ['d01-entry',cut.x1-cut.ramp/2,cut.ramp,Math.PI],
        ]){
          const module=cloneAsset(name);
          module.position.set(x,0,cut.z);
          module.rotation.y=angle;
          module.scale.set(span/TrenchTerrain.moduleLength,SceneScale.metre,cut.width/TrenchTerrain.moduleWidth);
          module.updateMatrixWorld(true);
          module.traverse(part=>{
            if(!part.isMesh)return;
            const geometry=part.geometry.index?part.geometry.toNonIndexed():part.geometry.clone();
            geometry.applyMatrix4(part.matrixWorld);
            if(!batches.has(part.material))batches.set(part.material,[]);
            batches.get(part.material).push(geometry);
          });
        }
      }
      for(const [material,parts] of batches){
        const geometry=own(T.mergeGeometries(parts));
        for(const part of parts)part.dispose();
        const surface=new T.Mesh(geometry,material);
        surface.castShadow=true;surface.receiveShadow=true;
        terrain.add(surface);
      }
    }

    function nearSegment(x,z,a,b,r) {
      const dx=b.x-a.x, dz=b.y-a.y;
      const u=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.y)*dz)/(dx*dx+dz*dz)));
      return Math.hypot(x-a.x-u*dx,z-a.y-u*dz)<r;
    }

    function marker(point, color, size) {
      const group = models.group();
      group.position.set(point.x*SCALE,.064,point.y*SCALE);
      terrain.add(group);
      const ring = new T.Mesh(own(new T.RingGeometry(size-.055,size,48)), models.material(color,{unlit:true}));
      ring.rotation.x = -Math.PI/2;
      group.add(ring);
      return { ring, group };
    }

    function showPracticeArea(){
      if(practice)return;
      practice=marker(layout.trainingRange,0x80c6b6,2.4);
      const pads=models.group();
      for(const [,x,y] of layout.trainingVehicles){
        for(const side of [-1,1]){
          models.box(pads,0xbeb18b,x*SCALE+side*.72,.025,y*SCALE,.04,.014,2.82);
        }
        models.box(pads,0xbeb18b,x*SCALE,.025,y*SCALE+1.40,1.48,.014,.04);
      }
      terrain.add(pads);
      models.batch(pads,false);
    }
    const approach = marker(layout.checkpoint,0xe9c278,2.45);
    const extraction = marker(layout.exit,0x76bcb2,2.23);
    if(layout.props){
      // 远征的目标圈由模式层驱动：只保留入库圈，其余按阶段显隐。
      approach.group.visible=false;
      extraction.ring.material=models.material(0x8fe8d1,{unlit:true});
    }else if(layout.level.exit==='heli'){
      models.box(extraction.group,0x666b5e,0,.004,0,3.38,.007,3.33);
      for(const side of [-1,1])models.box(extraction.group,0xbac1a8,side*.53,.014,0,.091,.009,1.34);
      models.box(extraction.group,0xbac1a8,0,.014,0,1.07,.009,.091);
      for(let k=0;k<8;k++){
        const a=k*Math.PI/4;
        models.box(extraction.group,0xbcc4a8,Math.cos(a)*1.64,.02,Math.sin(a)*1.64,.23,.027,.15).rotation.y=-a;
      }
    }
    let beaconLens;
    if(layout.props){
      // 远征不使用哨站的撤离信标。
    }else if(assets['evac-beacon']){
      const beacon=cloneProp('evac-beacon');
      beacon.position.set(1.87,-.058,1.44);
      extraction.group.add(beacon);
      const lens=beacon.children.find(node=>node.material.name==='Beacon | status lens');
      if(lens)beaconLens=lens.material=own(lens.material.clone());
    }else{
      for(const side of [-1,1]){
        models.box(extraction.group,0x3c4840,side*1.87,.066,1.44,.18,.11,.17);
        models.ball(extraction.group,0x9ed8bf,side*1.87,.137,1.44,.057,.034,.057);
      }
    }
    if(!layout.props){
      const pole = models.cylinder(terrain,0x7f7870,layout.checkpoint.x*SCALE, .91, layout.checkpoint.y*SCALE, .047,1.82,.047);
      models.box(terrain,0xb28c4f,pole.position.x+.23,1.72,pole.position.z,.46,.24,.035);
    }
    models.batch(terrain,false);

    const contactGeometry = own(new T.CircleGeometry(1,20).rotateX(-Math.PI/2));
    const contactMat = own(new T.MeshBasicMaterial({color:0x302c20,transparent:true,opacity:.22,depthWrite:false}));
    const contactLimit=512;
    const contacts=own(new T.InstancedMesh(contactGeometry,contactMat,contactLimit));
    const contactPose=new T.Object3D();
    contacts.instanceMatrix.setUsage(T.DynamicDrawUsage);
    contacts.count=0;
    contacts.frustumCulled=false;
    scene.add(contacts);
    function paintContact(x,z,sx,sz,angle=0,floor=0){
      if(contacts.count===contactLimit)return;
      contactPose.position.set(x,floor+.014,z);
      contactPose.scale.set(sx,1,sz);
      contactPose.rotation.y=-angle;
      contactPose.updateMatrix();
      contacts.setMatrixAt(contacts.count++,contactPose.matrix);
    }


    function prepareFade(object,include=()=>true){
      object.fadeMaterials=[];
      object.root.traverse(node=>{
        if(!node.isMesh||!include(node))return;
        node.material=own(node.material.clone());
        object.fadeMaterials.push(node.material)
      })
    }

    function hidesActor(shape,height,actor){
      const view={x:camera.position.x/SCALE,y:camera.position.z/SCALE};
      const time=BattleCollision.segmentContact(actor,view,shape);
      return Number.isFinite(time)&&.72+(camera.position.y-.72)*time<height+.23;
    }

    function fadeObstruction(object,hides){
      for(const material of object.fadeMaterials||[]){
        const opacity=hides?.27:1;
        material.opacity+= (opacity-material.opacity)*(initialized?.23:1);
        const fading=material.opacity<.985;
        if(fading!==material.transparent){
          material.transparent=fading;
          material.depthWrite=!fading;
          material.needsUpdate=true;
        }
        if(!fading)material.opacity=1;
      }
    }

    function syncObstacles(covers, actor) {
      const px=actor.x*SCALE,pz=actor.y*SCALE;
      for (const cover of covers) {
        // 生成区块的树干/岩石只参与碰撞与视线，视觉已经由流式区块自己绘制。
        if (cover.ghost) continue;
        let entry=obstacles.get(cover);
        if(entry){entry.seen=frameNumber;if(entry.active)entry.active.root.visible=false}
        const stage=BuildingDamage.stage(cover);
        const worldX=cover.x*SCALE,worldZ=cover.y*SCALE;
        const distance=Math.hypot(worldX-px,worldZ-pz);
        obstacleBounds.center.set(worldX,1,worldZ);
        obstacleBounds.radius=cover.r*SCALE+2.4;
        if((cover.hp<=0&&stage!=='ruined')||distance>=27||!frustum.intersectsSphere(obstacleBounds))continue;
        if(!entry){entry={variants:new Map(),seen:frameNumber};obstacles.set(cover,entry)}
        let object=entry.variants.get(stage);
        if(!object){
          const footprint=cover.footprint||{w:cover.r*1.68,h:cover.r*1.34};
          const width=footprint.w*SCALE,depth=footprint.h*SCALE;
          const building=cover.type==='building';
          const intact=cover.model||(building?(cover.r>=83?'warehouse':'shelter'):
            cover.type==='wall'&&assets['road-barrier']?'road-barrier':null);
          const model=stage==='ruined'?'building-rubble':stage==='damaged'?intact+'-damaged':intact;
          const root=model?cloneAsset(model):models.fieldCover({...cover,footprint},SCALE);
          const radius=cover.r*SCALE;
          root.position.set(worldX,0,worldZ);
          root.rotation.y=-(cover.angle||0);
          terrain.add(root);
          object={root,stage,height:stage==='ruined'?.31:coverTop({...cover,model:intact}),
            sx:cover.footprint?width*.63:radius,sz:cover.footprint?depth*.68:radius};
          if(building&&model){
            root.scale.x=width/5.6;
            root.scale.z=depth/3.56;
            if(stage!=='ruined'){
              if(!layout.official)root.scale.y=object.height/BUILDING_HEIGHTS[intact];
              prepareFade(object)
            }
          }else if(model==='road-barrier'){
            root.scale.x=width/2.42;root.scale.z=depth/.88;
          }
          entry.variants.set(stage,object);
        }
        entry.active=object;
        object.root.visible=true;
        paintContact(worldX,worldZ,object.sx,object.sz);
        if(object.fadeMaterials)fadeObstruction(object,distance<6&&hidesActor(BattleCollision.shape(cover),object.height,actor));
      }
      for(const [cover,entry] of obstacles)if(entry.seen!==frameNumber){
        for(const variant of entry.variants.values())terrain.remove(variant.root);
        obstacles.delete(cover)
      }
    }

    function cloneAsset(name) {
      const model=T.cloneRig(assets[name]);
      model.traverse(node=>{
        if(node.isMesh){
          node.castShadow=true;node.receiveShadow=true;
          const mat=node.material;
          const finish=BUILDINGS.includes(name)?'building':name.startsWith('soldier-')&&!name.endsWith('-hy3d')?'cloth':
            VEHICLES[name]&&name!=='cm34'&&!sidecars[name]?'vehicle':null;
          if(finish&&node.geometry.attributes.uv&&mat.isMeshStandardMaterial){
            if(!texturedMaterials.has(mat)){
              const copy=own(mat.clone());
              copy.map=finishMaps[finish];
              texturedMaterials.set(mat,copy)
            }
            node.material=texturedMaterials.get(mat)
          }
        }
        if(node.isBone)node.userData.rest=node.quaternion.clone()
      });
      return model;
    }
    function pose(bone,axis,angle) {
      if(!bone)return;
      bone.quaternion.copy(bone.userData.rest);
      bone.rotateOnAxis(axis,angle);
    }
    const restSizes=new Map();
    function restSize(root,key,chassis=false){
      if(!restSizes.has(key)){
        root.updateMatrixWorld(true);
        const source=chassis===true?(root.getObjectByName('Hull_Mesh')||root.getObjectByName('T90M_Hull')||root):chassis||root;
        const bounds=new T.Box3().setFromObject(source,true);
        restSizes.set(key,bounds.getSize(new T.Vector3()));
      }
      return restSizes.get(key);
    }
    function coverTop(cover){
      const kind=cover.model||cover.structure||(cover.r>=83?'warehouse':'shelter');
      return layout.official?BUILDING_HEIGHTS[kind]||1.3:SceneScale.metre*(SceneScale.building[kind]||2.2)
    }
    function actorTop(unit,vehicle){
      const asset=actors.get(unit);
      if(layout.official)return asset?.authoredChassis&&asset.visualHeight?asset.visualHeight:vehicle?1.44:1.43;
      return asset?.visualHeight??SceneScale.metre*(vehicle?SceneScale.height[unit.type]:SceneScale.infantry)
    }
    function fitVehicle(asset,key,modelKey){
      if(layout.official&&!asset.authoredChassis)return asset;
      const size=restSize(asset.root,modelKey),type=key==='cm34'?'apc':key;
      // Measure the rolling hull separately from optional decorative attachments.
      const chassis=restSize(asset.root,modelKey+'-chassis',asset.authoredChassis||true);
      if(![chassis.x,size.y,chassis.z].every(n=>Number.isFinite(n)&&n>0))return asset;
      const hull=SceneScale.hull(type);
      const scales=new T.Vector3(hull.w*SCALE/chassis.x,SceneScale.metre*SceneScale.height[type]/size.y,hull.h*SCALE/chassis.z);
      asset.root.scale.multiply(scales);
      asset.visualHeight=SceneScale.metre*SceneScale.height[type];
      asset.visualSize=[hull.w*SCALE,asset.visualHeight,hull.h*SCALE];
      asset.pickHeight=asset.visualHeight*.60;
      return asset
    }
    function fitInfantry(root,key){
      if(layout.official)return 1.35;
      const size=restSize(root,key);
      const height=SceneScale.infantry*SceneScale.metre;
      root.scale.multiplyScalar(height/size.y);
      return height;
    }
    function rigAsset(key, vehicle, detailed=false) {
      if(vehicle&&!assets[key]&&Object.hasOwn(sidecars,key)){
        const simplified=key==='apache'?models.apache():models.tracked(key);
        simplified.root.traverse(node=>{
          node.userData.rest=node.quaternion.clone();
          if(node.isMesh){node.castShadow=true;node.receiveShadow=true}
        });
        return fitVehicle(simplified,key,key+'-fallback');
      }
      const model=cloneAsset(detailed?detailedModels[key]:key);
      const joint=global.InfantryAnimation.joints(model);
      if(vehicle){
        const profile=detailed?{...VEHICLES[key],scale:.40}:VEHICLES[key];
        let root=model;
        if(profile.scale){
          // Hunyuan's forward axis becomes +Z after glTF import.
          root=models.group();
          model.rotation.y=Math.PI/2;
          model.scale.setScalar(profile.scale);
          root.add(model);
        }
        return fitVehicle({
          root,pickHeight:profile.pickHeight,detailed,
          authoredChassis:key==='cm34'&&(model.getObjectByName('CM34_Hull')||model.getObjectByName('CM34 Hull')),
          turret:joint('Turret'),wheels:Array.from({length:profile.wheels||0},(_,i)=>joint('Wheel.'+(i+1))),
          steer:detailed?[joint('Steer.1'),joint('Steer.2')]:null,
          rotors:profile.rotors?[joint('Rotor.Main'),joint('Rotor.Tail')]:null,
        },key,detailed?detailedModels[key]:key);
      }
      if(detailed){
        const root=models.group();root.add(model);
        model.rotation.y=Math.PI/2;model.scale.setScalar(.92);
        const motion=global.InfantryAnimation.make(T,model,assets[detailedModels[key]].animations);
        const visualHeight=fitInfantry(root,detailedModels[key]);
        return {root,model,motion,mixer:motion.mixer,pickHeight:layout.official?1.04:visualHeight*.64,
          visualHeight,socket:joint('WeaponSocket'),detailed};
      }
      const visualHeight=fitInfantry(model,key);
      return {root:model,pickHeight:layout.official?.84:visualHeight*.64,visualHeight,phase:0,
        torso:joint('UpperBody'),head:joint('Head'),socket:joint('WeaponSocket'),
        legs:['R','L'].map(side=>({leg:joint('Thigh.'+side),shin:joint('Shin.'+side)})),
        arms:['R','L'].map(side=>joint('ForeArm.'+side))};
    }

    function equip(asset, type, item=null) {
      if(!asset.socket)return;
      if(asset.weaponType===type)return;
      if(asset.weapon)asset.socket.remove(asset.weapon);
      const source=item&&assets[item.asset];
      const fallback=assets['weapon-'+type]||(!item?assets['weapon-rifle']:null);
      asset.weapon=(source||fallback)?.clone(true)||null;
      asset.weaponType=type;
      asset.equipmentVisual=source?item.prop:null;
      if(!asset.weapon)return;
      if(source)asset.weapon.scale.multiplyScalar(item.scale);
      asset.weapon.traverse(node=>{if(node.isMesh){node.castShadow=true;node.receiveShadow=true}});
      if(asset.motion)global.InfantryAnimation.equipSocket(T,asset.socket,asset.weapon);
      else asset.socket.add(asset.weapon);
      asset.weaponType=type;
    }

    // 自由远征二期：固定地图（基地/村镇/栈桥）之外的地面由「契约地形 + 地貌起伏 + 道路路基」共同决定。
    // 固定图边界先铺 72/36 单位的过渡带，再把高度交给 expedition-world 的连续噪声与本文件的地貌起伏。
    // 这样旧地图内的 D01 战壕高度完全不变，越界后的道路、碰撞和人物接地共用一套坐标。
    const streamSeed = Number.isFinite(layout.seed) ? layout.seed : (global.ExpeditionWorld?.CORE_SEED ?? 0);
    const noiseSeed = streamSeed >>> 0;
    function hash2(ix, iy) {
      let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263) ^ noiseSeed;
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    }
    function valueNoise(x, y) {
      const x0 = Math.floor(x), y0 = Math.floor(y);
      const tx = x - x0, ty = y - y0;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const a = hash2(x0, y0), b = hash2(x0 + 1, y0), c = hash2(x0, y0 + 1), d = hash2(x0 + 1, y0 + 1);
      const top = a + (b - a) * sx, bottom = c + (d - c) * sx;
      return top + (bottom - top) * sy;
    }
    const smooth01 = t => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };
    function riverBand(gx) {
      const river = global.ExpeditionWorld?.OUTER_RIVER;
      if (!river) return 0;
      const half = (river.x1 - river.x0) / 2;
      const d = Math.abs(gx - (river.x0 + river.x1) / 2);
      return d <= half ? 1 : Math.max(0, 1 - (d - half) / 26);
    }
    // 六类地貌的起伏（游戏单位）：沙丘、缓坡、洼地水塘、丛林土丘、荒野岩脊、河道下切。
    // 只做视觉与接地的统一高度，不改世界契约里的地形字段，旧档与旧区块字节保持不变。
    const RELIEF = {
      desert(gx, gz) {
        const warp = valueNoise(gx / 240, gz / 240) * 3.2;
        const ridge = Math.sin((gx * 0.9 + gz * 0.42) / 46 + warp);
        return Math.pow(ridge * .5 + .5, 1.7) * 26 + valueNoise(gx / 85, gz / 85) * 5 - 8;
      },
      grassland(gx, gz) { return valueNoise(gx / 300, gz / 300) * 13 + valueNoise(gx / 95, gz / 95) * 3 - 5; },
      jungle(gx, gz) { return valueNoise(gx / 150, gz / 150) * 17 + valueNoise(gx / 55, gz / 55) * 5 - 9; },
      wilds(gx, gz) {
        const ridge = 1 - Math.abs(valueNoise(gx / 170, gz / 170) * 2 - 1);
        return ridge * 20 + valueNoise(gx / 70, gz / 70) * 4 - 9;
      },
      wetland(gx, gz) {
        const pool = valueNoise(gx / 130, gz / 130);
        const dip = pool > .52 ? -Math.min(1, (pool - .52) / .16) * 14 : 0;
        return dip + valueNoise(gx / 60, gz / 60) * 4 - 2;
      },
      river(gx, gz) { return -16 * riverBand(gx) + valueNoise(gx / 120, gz / 120) * 4; },
    };
    // 地貌权重：读契约的 biomeV2At，在全局网格上做双线性插值。
    // 网格锚定在世界坐标上、节点落在区块边界两侧的正中，相邻区块在边界处取到同一套节点，
    // 顶点色与地形起伏跨区块连续；过渡带 128 单位（约 8.5 米），地貌交界不会看成一条硬线。
    const weightCache = new Map();
    const WEIGHT_STEP = 128, WEIGHT_OFFSET = WEIGHT_STEP / 2;
    function biomeWeightsAt(gx, gz) {
      const world = global.ExpeditionWorld;
      const fx = (gx - WEIGHT_OFFSET) / WEIGHT_STEP, fy = (gz - WEIGHT_OFFSET) / WEIGHT_STEP;
      const i0 = Math.floor(fx), j0 = Math.floor(fy);
      const key = i0 + ',' + j0;
      let nodes = weightCache.get(key);
      if (!nodes) {
        if (weightCache.size > 480) weightCache.clear();
        nodes = [];
        for (let j = 0; j <= 1; j++) for (let i = 0; i <= 1; i++) {
          const cell = world.chunkOf((i0 + i) * WEIGHT_STEP + WEIGHT_OFFSET, (j0 + j) * WEIGHT_STEP + WEIGHT_OFFSET);
          nodes.push(world.biomeV2At(streamSeed, cell.cx, cell.cy));
        }
        weightCache.set(key, nodes);
      }
      const tx = fx - i0, ty = fy - j0;
      const weights = {};
      const add = (index, weight) => { const biome = nodes[index]; weights[biome] = (weights[biome] || 0) + weight; };
      add(0, (1 - tx) * (1 - ty));
      add(1, tx * (1 - ty));
      add(2, (1 - tx) * ty);
      add(3, tx * ty);
      const band = riverBand(gx);
      if (band > 0) {
        for (const biome of Object.keys(weights)) weights[biome] *= 1 - band;
        weights.river = (weights.river || 0) + band;
      }
      return weights;
    }
    const roadCache = new Map();
    // 只有「有建筑的地区」铺路（农村 / 城区 / 工厂 / 军事基地 / 感染区，各占 3×3 区块）；
    // 荒野地貌（沙漠、湿地、丛林、荒野、河道）与荒野区不铺路，路基平整带与道具避让一并关掉。
    const worldRoads = global.ExpeditionWorld;
    const chunkHasRoads = (cx, cy) => typeof worldRoads.chunkHasRoads === 'function' ? worldRoads.chunkHasRoads(cx, cy) : true;
    // 道路在地区边缘前收尾：有路区块的邻块无路时，把这一端缩短，避免在荒野边界上齐刷刷截断。
    const ROAD_END_TRIM = 46;
    function trimmedRoad(road, cx, cy, axis) {
      if (!road) return null;
      const trimStart = axis === 'x' ? !chunkHasRoads(cx - 1, cy) : !chunkHasRoads(cx, cy - 1);
      const trimEnd = axis === 'x' ? !chunkHasRoads(cx + 1, cy) : !chunkHasRoads(cx, cy + 1);
      if (!trimStart && !trimEnd) return road;
      const length = Math.hypot(road.to.x - road.from.x, road.to.y - road.from.y) || 1;
      const cut = Math.min(.45, ROAD_END_TRIM / length);
      const t0 = trimStart ? cut : 0, t1 = trimEnd ? 1 - cut : 1;
      const at = t => ({ x: road.from.x + (road.to.x - road.from.x) * t, y: road.from.y + (road.to.y - road.from.y) * t });
      return { from: at(t0), to: at(t1) };
    }
    function roadsNear(cx, cy) {
      const key = cx + ',' + cy;
      if (!roadCache.has(key)) {
        const world = global.ExpeditionWorld;
        const list = [];
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx, ny = cy + dy;
          if (!chunkHasRoads(nx, ny)) continue;
          const chunk = world.generateChunk(streamSeed, nx, ny);
          const horizontal = trimmedRoad(chunk.roads.horizontal, nx, ny, 'x');
          const vertical = trimmedRoad(chunk.roads.vertical, nx, ny, 'y');
          if (horizontal) list.push(horizontal);
          if (vertical) list.push(vertical);
        }
        roadCache.set(key, list);
      }
      return roadCache.get(key);
    }
    const padCache = new Map();
    function memberPadsNear(cx, cy) {
      const key = cx + ',' + cy;
      if (!padCache.has(key)) {
        const world = global.ExpeditionWorld;
        const index = world.outerRegionIndex(streamSeed);
        const list = [];
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          for (const member of index.get(world.chunkKey(cx + dx, cy + dy)) || []) list.push(member);
        }
        padCache.set(key, list);
      }
      return padCache.get(key);
    }
    // 地面高度（游戏单位）：道路压成平整路基，建筑与物资箱落位处压出地基，其余按地貌起伏。
    function groundHeightGame(gx, gz) {
      const world = global.ExpeditionWorld;
      const base = world.terrainHeight(gx, gz, streamSeed);
      const point = world.chunkOf(gx, gz);
      const weights = biomeWeightsAt(gx, gz);
      let relief = 0;
      for (const biome in weights) {
        const w = weights[biome];
        if (w > .002 && RELIEF[biome]) relief += w * RELIEF[biome](gx, gz);
      }
      let padFactor = 1;
      for (const member of memberPadsNear(point.cx, point.cy)) {
        const d = Math.hypot(gx - member.x, gz - member.y) - member.radius;
        if (d < 46) padFactor = Math.min(padFactor, smooth01((d - 6) / 40));
      }
      const natural = base + relief * padFactor;
      // 道路路基：34 单位内按距离加权取各条路的路基高度，交叉口处平滑过渡不出台阶。
      let nearest = Infinity, weightSum = 0, heightSum = 0;
      for (const road of roadsNear(point.cx, point.cy)) {
        const dx = road.to.x - road.from.x, dy = road.to.y - road.from.y;
        const t = Math.max(0, Math.min(1, ((gx - road.from.x) * dx + (gz - road.from.y) * dy) / (dx * dx + dy * dy || 1)));
        const px = road.from.x + dx * t, py = road.from.y + dy * t;
        const d = Math.hypot(gx - px, gz - py);
        if (d < nearest) nearest = d;
        const w = Math.pow(Math.max(0, 1 - d / 34), 4);
        if (w <= 0) continue;
        weightSum += w;
        heightSum += w * world.terrainHeight(px, py, streamSeed);
      }
      lastRoadDistance = nearest;
      if (!weightSum || nearest > 82) return natural;
      const roadHeight = heightSum / weightSum;
      return roadHeight + (natural - roadHeight) * smooth01((nearest - 34) / 48);
    }
    // 外圈路面只有 46 单位宽，路基平整带（34 单位）已完全盖住路面，
    // 地面网格不用再下沉；人物与道具走 streamHeightAtGame 的逻辑高度。
    let lastRoadDistance = Infinity;
    const ROAD_SINK = 0;
    function groundMeshHeight(gx, gz) {
      const height = streamHeightAtGame(gx, gz);
      return height - ROAD_SINK * (1 - smooth01((lastRoadDistance - 46) / 14));
    }
    // 资产真实高度（米）：跳跃判定用，只有比起跳高度矮的障碍才可以被越过。
    // 资产缺失时返回 undefined（视为挡路），避免把「没有模型」误判成「可以跳过」。
    const heightCache = new Map();
    function assetHeightMetres(name, scale = 1) {
      let base = heightCache.get(name);
      if (base === undefined) {
        const source = assets[name];
        if (!source) base = null;
        else {
          source.updateMatrixWorld(true);
          const box = new T.Box3().setFromObject(source);
          base = (box.max.y - box.min.y) / SceneScale.metre;
        }
        heightCache.set(name, base);
      }
      return base === null ? undefined : base * scale;
    }
    // 程序化占位体的可见高度（米）：只有矮的可以被跳过，高大的（树、树干）一律挡路。
    function placeholderHeight(kind, scale = 1) {
      const world = kind === 'scrap' ? .20
        : kind === 'log' || kind === 'driftwood' ? .12
        : kind === 'rock' || kind === 'sand-rock' || kind === 'bank-rock' ? .27
        : kind === 'boulder' ? .27 * 1.7
        : kind === 'hedge' ? .44
        : null;
      return world === null ? undefined : world * scale / SceneScale.metre;
    }
    // 存档里已砍倒的 id：流式区块重建时据此跳过原树、改放树桩。
    function felledSet() {
      const list = global.ExpeditionMode?.felled?.();
      return new Set(Array.isArray(list) ? list : []);
    }

    function streamHeightAtGame(gx, gz) {
      const world = global.ExpeditionWorld;
      if (!layout.streaming || !world) return 0;
      const coreX = layout.level.w, coreY = layout.level.h;
      const edgeX = Math.max(0, gx - coreX) || Math.max(0, -gx);
      const edgeZ = Math.max(0, gz - coreY) || Math.max(0, -gz);
      const blendX = gx > coreX ? Math.min(1, edgeX / 72) : gx < 0 ? Math.min(1, edgeX / 72) : 0;
      const blendZ = gz > coreY ? Math.min(1, edgeZ / 36) : gz < 0 ? Math.min(1, edgeZ / 36) : 0;
      const blend = Math.max(blendX, blendZ);
      if (blend <= 0) return 0;
      return groundHeightGame(gx, gz) * SCALE * blend;
    }

    // Preserve the already-verified D01 elevation; the prop adds only its own visual ramp.
    function footLevel(x,z){
      if (layout.streaming) return streamHeightAtGame(x / SCALE, z / SCALE);
      return Math.min(TrenchTerrain.elevation(trenchCuts,x,z),CampaignPreviewMap.portalFloor(portals,{x:x/SCALE,y:z/SCALE})??Infinity);
    }

    // ------------------------------------------------------------ 区块流式加载
    // 只在二期远征打开。固定地图作为核心锚点，核心之外按玩家所在区块维护 3×3
    // 活动窗口；区块内容由「种子 + 生成器版本 + 坐标」重新生成，不保存整图。
    function createChunkStreaming() {
      const world = global.ExpeditionWorld;
      if (!layout.streaming || !world) return null;
      const seed = Number.isFinite(layout.seed) ? layout.seed : world.CORE_SEED;
      const chunkSize = world.CHUNK_SIZE;
      const coreX = layout.level.w, coreY = layout.level.h;
      const groups = new Map();
      const dataCache = new Map();
      const visited = new Set();
      const cacheLimit = 32;
      const frontierGeometries = [];
      const frontierMeshes = [];
      const stats = { loaded: 0, unloaded: 0, peakActive: 0, peakCached: 0, peakVisited: 0, rebuilds: 0, current: null, lastKey: null,
        outposts: 0, hotspots: 0, regions: {}, biomes: {}, regionMembers: 0, missingAssets: [] };
      let lastCoverSignature = '';
      let lastTick = 0;
      const streamGroundMaterial = own(fieldMaterial.clone());
      const streamGroundMap = fieldMaterial.map ? own(fieldMaterial.map.clone()) : null;
      if (streamGroundMap) {
        streamGroundMap.repeat.set(1, 1);
        streamGroundMap.needsUpdate = true;
        streamGroundMaterial.map = streamGroundMap;
      }
      // ---- 二期：六类地貌的地面（起伏 + 地表细节贴图 + 顶点色过渡）、水面与外围地区资产索引
      // 地面色由顶点色按地貌权重平滑过渡，地表细节由各地貌自己的程序贴图提供：
      // 沙纹、草叶、泥滩、落叶、龟裂，避免核心地表贴图的色调盖掉地貌辨识。
      const BIOME_TINT = {
        desert: 0xdcc48c, grassland: 0x86a65c, river: 0x74905e, wetland: 0x5f7753,
        jungle: 0x3f6636, wilds: 0x948a6c, woodland: 0x6f8450, riverbank: 0x7f8a66,
      };
      const BIOME_TINT_COLOR = Object.fromEntries(Object.entries(BIOME_TINT).map(([biome, hex]) => [biome, new T.Color(hex)]));
      const GROUND_ROUGHNESS = { desert: 1, grassland: .95, river: .7, wetland: .55, jungle: .9, wilds: 1 };
      // 六类地貌全部接入素材库生成的 sRGB 底色贴图：沙漠干沙、湿地露泥/浅水底、丛林腐殖土、
      // 草地草皮、河岸砾石、荒野干裂土。贴图随工程打包，按相对路径加载；
      // 缺失或加载失败时回退到本地程序贴图，不影响启动。
      const PHOTO_GROUND = {
        desert: 'assets/ground/desert-sand-basecolor.png',
        wetland: 'assets/ground/wetland-mud-basecolor.png',
        jungle: 'assets/ground/jungle-humus-basecolor.png',
        grassland: 'assets/ground/grassland-meadow-basecolor.png',
        river: 'assets/ground/river-bank-basecolor.png',
        wilds: 'assets/ground/wilds-dryland-basecolor.png',
      };
      // 贴图周期按实机画面定：战术镜头离地约 25 米，2 米一周期会被 mipmap 平均成纯色，
      // 放大到约 8 米一周期（120 游戏单位）才能看清砂纹、泥滩和落叶层。
      const PHOTO_TILE = 120;   // 贴图世界坐标锚定周期（1 米 ≈ 15 游戏单位）
      const DETAIL_TILE = 160;  // 程序贴图沿用原来的世界尺度
      const photoGround = new Map();   // biome → { texture, average }
      const groundPhotoState = new Map(); // biome → 'loading' | 'ready' | 'missing'，供验收读取
      const toLinear = v => v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4);
      async function loadGroundPhotos() {
        if (disposed) return;
        const loader = new T.TextureLoader();
        const local = location.protocol === 'file:';
        for (const biome of Object.keys(PHOTO_GROUND)) groundPhotoState.set(biome, 'loading');
        if (local && !window.__expeditionOfflineGround) await new Promise(resolve => {
          const script = document.createElement('script');
          script.src = 'src/expedition-ground-offline.js';
          script.onload = script.onerror = () => { script.remove(); resolve(); };
          document.head.appendChild(script);
        });
        if (disposed) return;
        for (const [biome, url] of Object.entries(PHOTO_GROUND)) {
          const fail = () => groundPhotoState.set(biome, 'missing');
          const input = local ? window.__expeditionOfflineGround?.[biome] : url;
          if (!input) { fail(); continue; }
          loader.load(input, loaded => {
            if (disposed) { loaded?.dispose?.(); return; }
            let canvas, data;
            try {
              const image = loaded?.image || loaded;
              canvas = document.createElement('canvas');
              const size = 1024;
              canvas.width = canvas.height = size;
              const ctx = canvas.getContext('2d');
              ctx.drawImage(image, 0, 0, size, size);
              data = ctx.getImageData(0, 0, size, size).data;
            } catch {
              fail();
              return;
            } finally {
              loaded?.dispose?.();
            }
            const texture = own(new T.CanvasTexture(canvas));
            texture.wrapS = texture.wrapT = 1002;
            texture.colorSpace = T.SRGBColorSpace;
            texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
            texture.needsUpdate = true;
            let r = 0, g = 0, b = 0, n = 0;
            for (let i = 0; i < data.length; i += 4 * 97) { r += toLinear(data[i] / 255); g += toLinear(data[i + 1] / 255); b += toLinear(data[i + 2] / 255); n++; }
            const average = new T.Color().setRGB(r / n, g / n, b / n);
            photoGround.set(biome, { texture, average });
            groundPhotoState.set(biome, 'ready');
            const material = biomeMaterials.get(biome);
            if (material) { material.map = texture; material.needsUpdate = true; }
            refreshGroundColors();
          }, undefined, fail);
        }
      }
      const groundTextures = new Map();
      const proceduralAverage = new Map();   // biome → 程序贴图的线性平均亮度，用于交界处亮度归一化
      function groundDetailTexture(biome) {
        if (groundTextures.has(biome)) return groundTextures.get(biome);
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 256;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#d6d6d6';
        ctx.fillRect(0, 0, 256, 256);
        let noise = 90210;
        const rand = () => ((noise = (Math.imul(1664525, noise) + 1013904223) >>> 0) / 4294967296);
        const shade = (value, alpha) => `rgba(${value},${value},${value},${alpha.toFixed(2)})`;
        // 程序贴图按世界坐标平铺：每个笔触都在 ±256 的偏移上各画一次，平铺接缝处才连续，不会出现网格线。
        const wrap = draw => { for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) draw(dx, dy); };
        for (let i = 0; i < 1800; i++) {
          const value = 165 + Math.floor(rand() * 80);
          ctx.fillStyle = shade(value, .18 + rand() * .3);
          const x = rand() * 256, y = rand() * 256, size = 2 + rand() * 6;
          wrap((dx, dy) => ctx.fillRect(x + dx, y + dy, size, size));
        }
        if (biome === 'desert') {
          // 沙纹：沿盛行风向的细密波纹；波长取 256 的整数分之一，左右平铺才接得上。
          for (let i = 0; i < 46; i++) {
            ctx.strokeStyle = shade(150 + Math.floor(rand() * 40), .35);
            ctx.lineWidth = 1 + rand() * 2;
            const base = rand() * 256, phase = rand() * Math.PI * 2;
            wrap((dx, dy) => {
              ctx.beginPath();
              for (let x = 0; x <= 256; x += 8) {
                const y = base + dy + Math.sin(x / 256 * Math.PI * 4 + phase) * 5 + Math.sin(x / 256 * Math.PI * 10 + phase * 2) * 3;
                if (x === 0) ctx.moveTo(x + dx, y); else ctx.lineTo(x + dx, y);
              }
              ctx.stroke();
            });
          }
        } else if (biome === 'grassland') {
          // 草叶：短竖线 + 深浅草斑
          for (let i = 0; i < 2600; i++) {
            ctx.strokeStyle = shade(140 + Math.floor(rand() * 90), .3);
            ctx.lineWidth = 1;
            const x = rand() * 256, y = rand() * 256, h = 3 + rand() * 6, lean = (rand() - .5) * 3;
            wrap((dx, dy) => {
              ctx.beginPath();
              ctx.moveTo(x + dx, y + dy);
              ctx.lineTo(x + lean + dx, y - h + dy);
              ctx.stroke();
            });
          }
        } else if (biome === 'wetland' || biome === 'river') {
          // 泥滩：湿斑 + 苔点
          for (let i = 0; i < 60; i++) {
            ctx.fillStyle = shade(120 + Math.floor(rand() * 30), .28);
            const x = rand() * 256, y = rand() * 256, rx = 8 + rand() * 22, ry = 5 + rand() * 14, rot = rand() * 3;
            wrap((dx, dy) => { ctx.beginPath(); ctx.ellipse(x + dx, y + dy, rx, ry, rot, 0, Math.PI * 2); ctx.fill(); });
          }
          for (let i = 0; i < 700; i++) {
            ctx.fillStyle = shade(185 + Math.floor(rand() * 60), .35);
            const x = rand() * 256, y = rand() * 256, w = 2 + rand() * 2, h = 2 + rand() * 2;
            wrap((dx, dy) => ctx.fillRect(x + dx, y + dy, w, h));
          }
        } else if (biome === 'jungle') {
          // 落叶与根须
          for (let i = 0; i < 1500; i++) {
            ctx.fillStyle = shade(130 + Math.floor(rand() * 90), .32);
            const x = rand() * 256, y = rand() * 256, rx = 3 + rand() * 5, ry = 1.5 + rand() * 2.5, rot = rand() * 3;
            wrap((dx, dy) => { ctx.beginPath(); ctx.ellipse(x + dx, y + dy, rx, ry, rot, 0, Math.PI * 2); ctx.fill(); });
          }
          for (let i = 0; i < 26; i++) {
            ctx.strokeStyle = shade(110 + Math.floor(rand() * 30), .4);
            ctx.lineWidth = 2;
            const x = rand() * 256, y = rand() * 256;
            const bendX = (rand() - .5) * 60, bendY = (rand() - .5) * 60, endX = (rand() - .5) * 90, endY = (rand() - .5) * 90;
            wrap((dx, dy) => {
              ctx.beginPath();
              ctx.moveTo(x + dx, y + dy);
              ctx.quadraticCurveTo(x + bendX + dx, y + bendY + dy, x + endX + dx, y + endY + dy);
              ctx.stroke();
            });
          }
        } else {
          // 荒野：龟裂 + 碎石
          for (let i = 0; i < 90; i++) {
            ctx.strokeStyle = shade(105 + Math.floor(rand() * 30), .42);
            ctx.lineWidth = 1 + rand();
            const points = [];
            let x = rand() * 256, y = rand() * 256;
            points.push([x, y]);
            for (let step = 0; step < 4; step++) {
              x += (rand() - .5) * 46;
              y += (rand() - .5) * 46;
              points.push([x, y]);
            }
            wrap((dx, dy) => {
              ctx.beginPath();
              ctx.moveTo(points[0][0] + dx, points[0][1] + dy);
              for (const [px, py] of points.slice(1)) ctx.lineTo(px + dx, py + dy);
              ctx.stroke();
            });
          }
          for (let i = 0; i < 900; i++) {
            ctx.fillStyle = shade(150 + Math.floor(rand() * 90), .4);
            const x = rand() * 256, y = rand() * 256, r = .8 + rand() * 2.4;
            wrap((dx, dy) => { ctx.beginPath(); ctx.arc(x + dx, y + dy, r, 0, Math.PI * 2); ctx.fill(); });
          }
        }
        // 采样平均亮度：与贴图地貌在交界处对齐亮度，避免不同贴图的区块之间出现亮度台阶。
        const pixels = ctx.getImageData(0, 0, 256, 256).data;
        let sum = 0, count = 0;
        for (let i = 0; i < pixels.length; i += 4 * 11) { sum += toLinear(pixels[i] / 255); count++; }
        proceduralAverage.set(biome, new T.Color().setRGB(sum / count, sum / count, sum / count));
        const texture = own(new T.CanvasTexture(canvas));
        texture.wrapS = texture.wrapT = T.RepeatWrapping;
        texture.colorSpace = T.SRGBColorSpace;
        // 贴图地貌的网格按 PHOTO_TILE 铺 UV；回退到程序贴图时把 repeat 缩回原来的世界尺度。
        if (PHOTO_GROUND[biome]) texture.repeat.set(PHOTO_TILE / DETAIL_TILE, PHOTO_TILE / DETAIL_TILE);
        texture.needsUpdate = true;
        groundTextures.set(biome, texture);
        return texture;
      }
      const biomeMaterials = new Map();
      function groundMaterialFor(biome) {
        if (!biomeMaterials.has(biome)) {
          const photo = photoGround.get(biome);
          const material = own(new T.MeshStandardMaterial({
            map: photo ? photo.texture : groundDetailTexture(biome), vertexColors: true,
            roughness: GROUND_ROUGHNESS[biome] ?? 1, metalness: 0,
          }));
          biomeMaterials.set(biome, material);
        }
        return biomeMaterials.get(biome);
      }
      const uvTileFor = biome => PHOTO_GROUND[biome] ? PHOTO_TILE : DETAIL_TILE;
      const WHITE = new T.Color(0xffffff);
      // 材质贴图的平均色（线性空间）：顶点色按它归一化，相邻不同贴图的区块在交界处亮度一致，不再出现台阶。
      const scratchColor = new T.Color();
      function groundAverage(biome) {
        const photo = photoGround.get(biome);
        if (photo) return photo.average;
        if (!proceduralAverage.has(biome)) groundDetailTexture(biome);
        return proceduralAverage.get(biome) || WHITE;
      }
      // 顶点色：贴图地貌自身让出底色（白），其余地貌按「地貌色 × 程序贴图平均亮度」取值，保持现有观感。
      function tintAt(gx, gz, target, materialBiome) {
        const weights = biomeWeightsAt(gx, gz);
        const base = groundAverage(materialBiome);
        const ownPhoto = !!photoGround.get(materialBiome);
        let r = 0, g = 0, b = 0;
        for (const biome in weights) {
          const weight = weights[biome];
          if (ownPhoto && biome === materialBiome) { r += weight; g += weight; b += weight; continue; }
          let color;
          const photo = photoGround.get(biome);
          if (photo) color = photo.average;
          else {
            const tint = BIOME_TINT_COLOR[biome] || BIOME_TINT_COLOR.wilds;
            const average = groundAverage(biome);
            color = scratchColor.setRGB(tint.r * average.r, tint.g * average.g, tint.b * average.b);
          }
          // 除数只防真正的零：贴图地貌的暗通道平均色可能只有 0.01，抬到 0.05 会让交界两侧的顶点色对不上。
          r += color.r / Math.max(1e-4, base.r) * weight;
          g += color.g / Math.max(1e-4, base.g) * weight;
          b += color.b / Math.max(1e-4, base.b) * weight;
        }
        target.setRGB(r, g, b);
      }
      // 贴图到位后重算已建区块的顶点色：贴图地貌自身从地貌色改为白色底。
      function refreshGroundColors() {
        const tint = new T.Color();
        for (const record of [...groups.values(), ...frontierMeshes]) {
          const mesh = record.ground;
          if (!mesh) continue;
          const position = mesh.geometry.attributes.position, color = mesh.geometry.attributes.color;
          for (let i = 0; i < position.count; i++) {
            tintAt(position.getX(i) / SCALE, position.getZ(i) / SCALE, tint, record.biome);
            color.setXYZ(i, tint.r, tint.g, tint.b);
          }
          color.needsUpdate = true;
        }
      }
      // 有建筑地区的道路按地区风格区分：农村夯土、城区沥青、厂区水泥、军用硬化、感染区破损沥青。
      // 贴图沿路长方向平铺（u 横跨路宽、v 沿路长），所有笔触都在 y、y±256 各画一次，保证接缝处连续。
      const ROAD_STYLES = {
        rural: { surface: 'dirt', shoulder: 'dirt', tile: 64, surfaceColor: 0xe2d7bf, shoulderColor: 0x9c9079 },
        city: { surface: 'asphalt', shoulder: 'curb', tile: 96, surfaceColor: 0xffffff, shoulderColor: 0xd9d9d3 },
        factory: { surface: 'concrete', shoulder: 'curb', tile: 96, surfaceColor: 0xffffff, shoulderColor: 0xcfcec8 },
        military: { surface: 'tarmac', shoulder: 'gravel', tile: 96, surfaceColor: 0xffffff, shoulderColor: 0xdcd8cc },
        infected: { surface: 'cracked', shoulder: 'dirt', tile: 96, surfaceColor: 0xf2eee6, shoulderColor: 0x857c6c },
      };
      const roadTextureCache = new Map();
      function roadTexture(kind) {
        if (roadTextureCache.has(kind)) return roadTextureCache.get(kind);
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 256;
        const ctx = canvas.getContext('2d');
        let seed = 20871 + kind.length * 977 + kind.charCodeAt(0) * 131;
        const rand = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
        const wrapY = draw => { for (const dy of [-256, 0, 256]) draw(dy); };
        const speckle = (count, colors, minSize, maxSize) => {
          for (let i = 0; i < count; i++) {
            const x = rand() * 256, y = rand() * 256;
            const w = minSize + rand() * (maxSize - minSize), h = minSize + rand() * (maxSize - minSize) * .7;
            ctx.fillStyle = colors[i % colors.length];
            wrapY(dy => ctx.fillRect(x, y + dy, w, h));
          }
        };
        const band = (x0, x1, color) => { ctx.fillStyle = color; ctx.fillRect(x0, 0, x1 - x0, 256); };
        const dashes = (x0, x1, color, ranges) => {
          ctx.fillStyle = color;
          for (const [y0, y1] of ranges) ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
        };
        if (kind === 'asphalt') {
          ctx.fillStyle = '#3b3e43'; ctx.fillRect(0, 0, 256, 256);
          speckle(2600, ['rgba(255,255,255,.05)', 'rgba(0,0,0,.22)', 'rgba(120,124,130,.18)'], .6, 2.6);
          band(0, 10, 'rgba(28,28,30,.5)'); band(246, 256, 'rgba(28,28,30,.5)');
          band(14, 22, 'rgba(232,232,224,.82)'); band(234, 242, 'rgba(232,232,224,.82)');
          dashes(126, 130, 'rgba(236,236,228,.86)', [[0, 96], [128, 224]]);
        } else if (kind === 'concrete') {
          ctx.fillStyle = '#8f8d86'; ctx.fillRect(0, 0, 256, 256);
          speckle(1800, ['rgba(255,255,255,.08)', 'rgba(40,40,36,.14)', 'rgba(150,148,140,.2)'], .6, 3.2);
          band(126, 130, 'rgba(48,48,44,.42)');
          for (const y of [0, 128]) { ctx.fillStyle = 'rgba(48,48,44,.5)'; ctx.fillRect(0, y, 256, 3); ctx.fillRect(0, y + 253, 256, 3); }
          // 两侧黄黑警示条：斜纹周期 32，整除 256，沿路长无缝。
          for (const [x0, x1] of [[8, 28], [228, 248]]) {
            ctx.fillStyle = 'rgba(214,170,40,.9)'; ctx.fillRect(x0, 0, x1 - x0, 256);
            ctx.fillStyle = 'rgba(30,30,28,.86)';
            for (let y = -32; y < 288; y += 32) {
              ctx.beginPath();
              ctx.moveTo(x0, y + 16); ctx.lineTo(x1, y); ctx.lineTo(x1, y + 16); ctx.lineTo(x0, y + 32);
              ctx.closePath(); ctx.fill();
            }
          }
          speckle(160, ['rgba(70,66,58,.25)', 'rgba(52,50,44,.22)'], 3, 9);
        } else if (kind === 'tarmac') {
          ctx.fillStyle = '#484b4e'; ctx.fillRect(0, 0, 256, 256);
          speckle(2400, ['rgba(255,255,255,.05)', 'rgba(0,0,0,.2)', 'rgba(130,134,138,.18)'], .6, 2.8);
          band(64, 92, 'rgba(20,20,22,.16)'); band(164, 192, 'rgba(20,20,22,.16)');
          band(12, 19, 'rgba(228,228,220,.8)'); band(237, 244, 'rgba(228,228,220,.8)');
          dashes(125, 131, 'rgba(224,186,52,.86)', [[0, 64], [128, 192]]);
        } else if (kind === 'cracked') {
          ctx.fillStyle = '#3a3937'; ctx.fillRect(0, 0, 256, 256);
          speckle(2200, ['rgba(255,255,255,.05)', 'rgba(0,0,0,.24)', 'rgba(120,116,108,.2)'], .6, 3);
          for (let i = 0; i < 6; i++) {
            const x = rand() * 256, y = rand() * 256, w = 24 + rand() * 46, h = 18 + rand() * 40;
            ctx.fillStyle = 'rgba(96,94,88,.32)';
            wrapY(dy => ctx.fillRect(x, y + dy, w, h));
          }
          ctx.strokeStyle = 'rgba(18,18,16,.75)'; ctx.lineWidth = 1.4;
          for (let i = 0; i < 26; i++) {
            let x = rand() * 256, y = rand() * 256;
            const steps = 3 + Math.floor(rand() * 4);
            const path = [];
            for (let s = 0; s <= steps; s++) { path.push([x, y]); x += (rand() - .5) * 46; y += 10 + rand() * 22; }
            wrapY(dy => {
              ctx.beginPath();
              ctx.moveTo(path[0][0], path[0][1] + dy);
              for (const [px, py] of path.slice(1)) ctx.lineTo(px, py + dy);
              ctx.stroke();
            });
          }
          dashes(126, 130, 'rgba(214,210,198,.5)', [[0, 40], [72, 96], [160, 208]]);
          speckle(120, ['rgba(88,80,66,.4)', 'rgba(58,54,46,.4)'], 2, 7);
        } else if (kind === 'curb') {
          ctx.fillStyle = '#a9a9a3'; ctx.fillRect(0, 0, 256, 256);
          speckle(900, ['rgba(255,255,255,.1)', 'rgba(40,40,36,.16)'], .6, 2.4);
          for (const y of [0, 64, 128, 192]) { ctx.fillStyle = 'rgba(52,52,48,.45)'; ctx.fillRect(0, y, 256, 2); }
          band(0, 6, 'rgba(60,60,56,.35)');
        } else if (kind === 'gravel') {
          ctx.fillStyle = '#8d8a80'; ctx.fillRect(0, 0, 256, 256);
          speckle(2000, ['rgba(226,220,204,.35)', 'rgba(92,88,76,.34)', 'rgba(150,146,132,.3)'], .8, 4.4);
        } else {
          ctx.fillStyle = '#b4a98f'; ctx.fillRect(0, 0, 256, 256);
          speckle(2200, ['rgba(232,222,198,.45)', 'rgba(120,108,86,.32)', 'rgba(160,148,122,.3)'], .6, 10);
          band(60, 84, 'rgba(96,84,64,.2)'); band(172, 196, 'rgba(96,84,64,.2)');
        }
        const map = own(new T.CanvasTexture(canvas));
        // 精简版 three 未导出 ClampToEdgeWrapping，直接用其数值（1001）；沿路长方向重复平铺。
        map.wrapS = 1001; map.wrapT = T.RepeatWrapping;
        map.colorSpace = T.SRGBColorSpace;
        map.needsUpdate = true;
        roadTextureCache.set(kind, map);
        return map;
      }
      const roadStyleCache = new Map();
      function roadStyleFor(styleId) {
        const id = ROAD_STYLES[styleId] ? styleId : 'rural';
        if (!roadStyleCache.has(id)) {
          const style = ROAD_STYLES[id];
          roadStyleCache.set(id, {
            tile: style.tile,
            surface: own(new T.MeshStandardMaterial({ map: roadTexture(style.surface), color: style.surfaceColor, roughness: 1 })),
            shoulder: own(new T.MeshStandardMaterial({ map: roadTexture(style.shoulder), color: style.shoulderColor, roughness: 1 })),
          });
        }
        return roadStyleCache.get(id);
      }
      const BIOME_PALETTE = {        desert: { trunk: 0x8d7c5e, canopy: 0xa3965f, canopy2: 0xb0a26c, rock: 0xbfa97e, rock2: 0xa8926a, bush: 0x9d9160, grass: 0xb9a96e, wood: 0x9f9174, tall: .78, crown: .55 },
        grassland: { trunk: 0x584a36, canopy: 0x4f6c39, canopy2: 0x5e7c44, rock: 0x7a735f, rock2: 0x645e4f, bush: 0x5a6642, grass: 0x80914f, wood: 0x5c5546, tall: 1, crown: 1 },
        river: { trunk: 0x4f4634, canopy: 0x476c45, canopy2: 0x577c50, rock: 0x5f645a, rock2: 0x4e534a, bush: 0x516541, grass: 0x718c57, wood: 0x6d624a, tall: 1, crown: .95 },
        wetland: { trunk: 0x403b2d, canopy: 0x3c5437, canopy2: 0x48623f, rock: 0x51574a, rock2: 0x43493e, bush: 0x415338, grass: 0x617c4c, wood: 0x514c3c, tall: 1.05, crown: .9 },
        jungle: { trunk: 0x3e3425, canopy: 0x2d4c27, canopy2: 0x37582d, rock: 0x4b5043, rock2: 0x3e4339, bush: 0x304c2b, grass: 0x416438, wood: 0x473f30, tall: 1.55, crown: 1.35 },
        wilds: { trunk: 0x5b4f3d, canopy: 0x5c643d, canopy2: 0x687045, rock: 0x7c7667, rock2: 0x676153, bush: 0x5e613d, grass: 0x8c885a, wood: 0x5c5546, tall: .9, crown: .7 },
      };
      BIOME_PALETTE.woodland = BIOME_PALETTE.grassland;
      BIOME_PALETTE.riverbank = BIOME_PALETTE.river;
      // 水面只渲染不参与碰撞：外圈河道延续核心河道，湿地按洼地铺浅水。
      // 精简版 three 未导出 DoubleSide 常量，直接用其数值（FrontSide 0 / BackSide 1 / DoubleSide 2）。
      const waterMaterial = own(new T.MeshStandardMaterial({
        color: 0x3f7289, roughness: .35, metalness: .05, transparent: true, opacity: .8, side: 2,
      }));
      const regionIndex = world.outerRegionIndex ? world.outerRegionIndex(seed) : new Map();
      const missingAssets = new Set();

      function chunkData(cx, cy) {
        const key = world.chunkKey(cx, cy);
        if (dataCache.has(key)) return dataCache.get(key);
        const data = world.generateChunk(seed, cx, cy);
        dataCache.set(key, data);
        while (dataCache.size > cacheLimit) {
          const oldest = dataCache.keys().next().value;
          if (groups.has(oldest)) break;
          dataCache.delete(oldest);
        }
        stats.peakCached = Math.max(stats.peakCached, dataCache.size);
        return data;
      }

      function outsideCore(bounds) {
        return bounds.x1 <= 0 || bounds.y1 <= 0 || bounds.x0 >= coreX || bounds.y0 >= coreY;
      }

      function gridMesh(x0, x1, y0, y1, nx, nz, material = groundMaterialFor('wilds'), uvTile = DETAIL_TILE, materialBiome = 'wilds') {
        const positions = [], uvs = [], colors = [], indices = [];
        const tint = new T.Color();
        for (let j = 0; j <= nz; j++) {
          const gy = y0 + (y1 - y0) * j / nz;
          for (let i = 0; i <= nx; i++) {
            const gx = x0 + (x1 - x0) * i / nx;
            positions.push(gx * SCALE, groundMeshHeight(gx, gy), gy * SCALE);
            // 世界坐标锚定 UV：相邻区块共用同一纹理相位，贴图地貌约 2 米一重复。
            uvs.push(gx / uvTile, gy / uvTile);
            tintAt(gx, gy, tint, materialBiome);
            colors.push(tint.r, tint.g, tint.b);
          }
        }
        for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
          const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
          indices.push(a, c, b, b, c, d);
        }
        const geometry = new T.BufferGeometry();
        geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
        geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
        geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
        geometry.setIndex(indices);
        geometry.computeVertexNormals();
        const mesh = new T.Mesh(geometry, material);
        mesh.receiveShadow = true;
        return { mesh, geometry };
      }

      function roadPoints(from, to, segments = 8) {
        const points = [];
        for (let i = 0; i <= segments; i++) {
          const t = i / segments;
          points.push({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
        }
        return points;
      }

      // 路面按道路自身坐标铺贴图：u 横跨路宽，v 沿路长平铺，才能画出边线、车道线与路缘。
      function ribbonMeshLocal(points, widthGame, yOffset, material, columns = 3, tileGame = 96) {
        const positions = [], uvs = [], indices = [];
        let travelled = 0;
        for (let i = 0; i < points.length; i++) {
          const p = points[i], prev = points[Math.max(0, i - 1)], next = points[Math.min(points.length - 1, i + 1)];
          if (i > 0) travelled += Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y);
          let dx = next.x - prev.x, dy = next.y - prev.y;
          const length = Math.hypot(dx, dy) || 1;
          dx /= length; dy /= length;
          for (let c = 0; c < columns; c++) {
            const ratio = c / (columns - 1);
            const offset = (ratio - .5) * widthGame;
            const gx = p.x - dy * offset, gy = p.y + dx * offset;
            positions.push(gx * SCALE, streamHeightAtGame(gx, gy) + yOffset, gy * SCALE);
            uvs.push(ratio, travelled / tileGame);
          }
        }
        for (let i = 0; i < points.length - 1; i++) for (let c = 0; c < columns - 1; c++) {
          const a = i * columns + c, b = a + 1, d = a + columns, e = d + 1;
          indices.push(b, e, a, a, e, d);
        }
        const geometry = new T.BufferGeometry();
        geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
        geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
        geometry.setIndex(indices);
        geometry.computeVertexNormals();
        const mesh = new T.Mesh(geometry, material);
        mesh.receiveShadow = true;
        return { mesh, geometry };
      }

      function batchProps(parent, ownedGeometries) {
        const byMaterial = new Map();
        for (const child of parent.children.slice()) {
          if (!child.isMesh || Array.isArray(child.material) || child.material.transparent) continue;
          if (!byMaterial.has(child.material)) byMaterial.set(child.material, []);
          byMaterial.get(child.material).push(child);
        }
        for (const [material, objects] of byMaterial) {
          if (objects.length === 1) {
            objects[0].castShadow = false;
            objects[0].receiveShadow = true;
            continue;
          }
          const sources = objects.map(object => {
            object.updateMatrix();
            const copy = object.geometry.index ? object.geometry.toNonIndexed() : object.geometry.clone();
            copy.applyMatrix4(object.matrix);
            return copy;
          });
          const merged = T.mergeGeometries(sources);
          sources.forEach(geometry => geometry.dispose());
          if (!merged) continue;
          const mesh = new T.Mesh(merged, material);
          mesh.castShadow = false;
          mesh.receiveShadow = true;
          parent.remove(...objects);
          parent.add(mesh);
          ownedGeometries.push(merged);
        }
      }

      function roadDistance(px, py, road) {
        if (!road) return Infinity;
        const ax = road.from.x, ay = road.from.y, bx = road.to.x, by = road.to.y;
        const dx = bx - ax, dy = by - ay;
        const length2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length2));
        return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
      }

      function onGeneratedRoad(data, x, y) {
        // 生成物不能压在道路上：外圈道路半宽 23 + 步兵半径 14 + 树木/岩石半径 9，再留余量。
        // 无路区块（荒野地貌、荒野区）没有路面，自然也不用避让。
        if (!data || !data.key || !chunkHasRoads(Number(data.key.split(',')[0]), Number(data.key.split(',')[1]))) return false;
        return roadDistance(x, y, data.roads.horizontal) < 56 ||
          roadDistance(x, y, data.roads.vertical) < 56;
      }

      function addWater(parent, gameX, gameY, radiusMetres, geometries) {
        const segments = 16;
        const positions = [gameX * SCALE, streamHeightAtGame(gameX, gameY) + .04, gameY * SCALE];
        const indices = [];
        for (let i = 0; i <= segments; i++) {
          const angle = i / segments * Math.PI * 2;
          const gx = gameX + Math.cos(angle) * radiusMetres * 15;
          const gy = gameY + Math.sin(angle) * radiusMetres * 15;
          positions.push(gx * SCALE, streamHeightAtGame(gx, gy) + .04, gy * SCALE);
        }
        for (let i = 0; i < segments; i++) indices.push(0, i + 1, i + 2);
        const geometry = new T.BufferGeometry();
        geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
        geometry.setIndex(indices);
        geometry.computeVertexNormals();
        const mesh = new T.Mesh(geometry, waterMaterial);
        mesh.receiveShadow = true;
        parent.add(mesh);
        geometries.push(geometry);
      }

      // 洼地水塘：水面取洼地底以上固定高度，四周地形自然抬升成岸线。
      function addPool(parent, gameX, gameY, radiusGame, geometries) {
        const segments = 18;
        const level = streamHeightAtGame(gameX, gameY) + .1;
        const positions = [gameX * SCALE, level, gameY * SCALE];
        const indices = [];
        for (let i = 0; i <= segments; i++) {
          const angle = i / segments * Math.PI * 2;
          positions.push((gameX + Math.cos(angle) * radiusGame) * SCALE, level, (gameY + Math.sin(angle) * radiusGame) * SCALE);
        }
        for (let i = 0; i < segments; i++) indices.push(0, i + 1, i + 2);
        const geometry = new T.BufferGeometry();
        geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
        geometry.setIndex(indices);
        geometry.computeVertexNormals();
        const mesh = new T.Mesh(geometry, waterMaterial);
        mesh.receiveShadow = true;
        parent.add(mesh);
        geometries.push(geometry);
      }

      // 河道水面：沿水带铺随河床起伏的水面，只渲染不参与碰撞。
      function waterSheet(parent, x0, x1, y0, y1, cols, rows, offset, geometries) {
        const positions = [], indices = [];
        for (let j = 0; j <= rows; j++) {
          const gy = y0 + (y1 - y0) * j / rows;
          for (let i = 0; i <= cols; i++) {
            const gx = x0 + (x1 - x0) * i / cols;
            positions.push(gx * SCALE, streamHeightAtGame(gx, gy) + offset, gy * SCALE);
          }
        }
        for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
          const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
          indices.push(a, c, b, b, c, d);
        }
        const geometry = new T.BufferGeometry();
        geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
        geometry.setIndex(indices);
        geometry.computeVertexNormals();
        const mesh = new T.Mesh(geometry, waterMaterial);
        mesh.receiveShadow = true;
        parent.add(mesh);
        geometries.push(geometry);
      }

      // —— 外圈自然件：CC0 模型优先，缺件或放不下时回退程序化占位体 ——
      // 碰撞体积按模型实际占地算：能走到树冠下的乔木只挡树干，矮树/岩石/仙人掌按占地挡，
      // 这样人物不会穿进模型，也不会被看不见的墙挡住。
      const TREE_VARIANTS = {
        desert: [['cactus', 3.2]],
        jungle: [['palm', 2.2], ['broadleaf', 2.2]],
        wilds: [['conifer', 2.0], ['dead', 2.1]],
        wetland: [['conifer', 2.0], ['broadleaf', 2.1]],
        river: [['conifer', 2.0], ['broadleaf', 2.2]],
        grassland: [['broadleaf', 2.2], ['conifer', 2.0]],
      };
      const NATURE_PLANS = {
        'low-tree': { variants: [['broadleafSmall', 2.2], ['coniferSmall', 2.0]], sink: .05, solid: true },
        'jungle-tree': { variants: [['palm', 2.3], ['broadleaf', 2.3], ['palm', 2.3]], sink: .05, solid: true },
        'dead-tree': { variants: [['dead', 2.1]], sink: .05, solid: true },
        rock: { variants: [['rock', 1.25], ['stone', 1.25]], sink: .04, solid: true },
        'sand-rock': { variants: [['stone', 1.2], ['rock', 1.15]], sink: .04, solid: true },
        'bank-rock': { variants: [['rockSmall', 1.5], ['stoneSmall', 1.5]], sink: .03, solid: true },
        boulder: { variants: [['rockTall', 1.7], ['stoneTall', 1.7]], sink: .06, solid: true },
        scree: { variants: [['rockSmall', 1.3], ['stoneSmall', 1.3]], sink: .02, solid: true },
        hedge: { variants: [['bush', 2.6]], sink: .02, solid: true },
        bush: { variants: [['bush', 2.2], ['bushSmall', 2.4]], sink: .02, solid: false },
        fern: { variants: [['fern', 2.4]], sink: .02, solid: false },
        'dry-shrub': { variants: [['cactus', 3.0], ['bushSmall', 2.4], ['cactus', 3.0]], sink: .03, solid: true },
        grass: { variants: [['grass', 2.0], ['grass', 1.7]], sink: .02, solid: false },
        'grass-tuft': { variants: [['grass', 1.8]], sink: .02, solid: false },
        flower: { variants: [['flower', 2.2]], sink: .02, solid: false },
        log: { variants: [['debris', 1.4]], sink: .03, solid: true, factor: .6 },
        driftwood: { variants: [['debris', 1.4]], sink: .03, solid: true, factor: .6 },
        debris: { variants: [['debris', 1.2]], sink: .03, solid: true, factor: .6 },
        stump: { variants: [['stump', 1.7]], sink: .02, solid: false },
        // 米制建模的道具：缩放 0.6 即 1 米 = SceneScale.metre 个世界单位。
        dune: { variants: [['dune', .6]], sink: .0, solid: false },
        'mud-mound': { variants: [['mound', .6]], sink: .0, solid: false },
        boardwalk: { variants: [['plank', .6]], sink: .0, solid: false },
        scrap: { variants: [['scrap', .72]], sink: .0, solid: true, factor: .8 },
      };
      const natureShapes = new Map();
      // 本次 build 使用的已砍倒集合（每个区块构建时刷新一次）。
      let felledNow = new Set();
      function natureShape(name) {
        let shape = natureShapes.get(name);
        if (shape) return shape;
        shape = { radius: 0, height: 0, canopyBottom: 0 };
        const source = assets[name];
        if (source) {
          source.updateMatrixWorld(true);
          const box = new T.Box3().setFromObject(source);
          const radius = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2;
          // 树冠底：离轴较远的最低顶点，低于人物身高就说明不能从冠下穿过。
          let canopy = Infinity;
          const point = new T.Vector3();
          source.traverse(node => {
            if (!node.isMesh) return;
            const position = node.geometry.attributes.position;
            if (!position) return;
            for (let i = 0; i < position.count; i++) {
              point.fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld);
              if (Math.hypot(point.x, point.z) > radius * .45 && point.y < canopy) canopy = point.y;
            }
          });
          shape = { radius, height: box.max.y - box.min.y, canopyBottom: Number.isFinite(canopy) ? canopy : 0 };
        }
        natureShapes.set(name, shape);
        return shape;
      }
      function propHash(id) {
        let hash = 2166136261;
        const text = String(id || '');
        for (let i = 0; i < text.length; i++) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 16777619); }
        return ((hash >>> 0) % 100000) / 100000;
      }
      function naturePick(kind, biome, hash) {
        const plan = kind === 'tree'
          ? { variants: TREE_VARIANTS[biome] || TREE_VARIANTS.grassland, sink: .05, solid: true }
          : NATURE_PLANS[kind];
        if (!plan) return null;
        const [set, scale] = plan.variants[Math.floor(hash * plan.variants.length) % plan.variants.length];
        const names = NATURE_SETS[set];
        if (!names || !names.length) return null;
        const name = names[Math.floor(hash * 7919) % names.length];
        if (!assets[name]) return null;
        return { name, scale, sink: plan.sink || .02, solid: !!plan.solid, factor: plan.factor || .85 };
      }

      function addProp(parent, object, covers, placeholderKinds, biome, geometries, placed, accept) {
        const palette = BIOME_PALETTE[biome] || BIOME_PALETTE.grassland;
        const scale = Number.isFinite(object.scale) ? Math.max(.65, Math.min(1.6, object.scale)) : 1;
        const x = object.x * SCALE, z = object.y * SCALE;
        const h = streamHeightAtGame(object.x, object.y);
        const rotation = Number.isFinite(object.rotation) ? object.rotation : 0;
        const kind = object.kind;
        let blocks = false;
        let coverRadius = 9;
        const model = naturePick(kind, biome, propHash(object.id));
        if (felledNow.has(object.id)) {
          // 已砍倒的树：只留一个真实树桩模型，不再占位、不推碰撞盒。
          const stump = naturePick('stump', biome, propHash(object.id));
          if (stump) {
            flattenAsset(parent, stump.name, x, h - stump.sink, z, rotation, stump.scale * scale);
            placeholderKinds.model = (placeholderKinds.model || 0) + 1;
          }
          return;
        }
        if (model) {
          const shape = natureShape(model.name);
          const base = shape.radius * model.scale * scale / SCALE * model.factor;
          // 树冠高于人物时可以走到冠下：落位避让只按树干算，树冠允许互相搭接，不会因此少树。
          const walkUnder = shape.canopyBottom * model.scale * scale > 1.25;
          const guard = walkUnder ? Math.min(base, 12) : base;
          // 对地区成员/物资箱按长方体占地避让：长条建筑两端也要让出来，否则装饰件会插进墙里。
          const wide = Math.max(guard, base);
          // 避让：原地放不下先沿八个方向外移（保持体积），再缩小，最后才整件放弃，
          // 这样既不会互相穿插，也不会凭空少掉掩体。
          const clashes = (px, py, r, wideR) => placed && placed.some(other => other.box
            ? Math.abs(other.x - px) < other.box.w / 2 + wideR && Math.abs(other.y - py) < other.box.h / 2 + wideR
            : Math.hypot(other.x - px, other.y - py) < (other.r + r) * .82);
          let seat = null;
          for (let ring = 0; ring < 5 && !seat; ring++) {
            const shift = ring * wide * 1.15;
            const steps = ring ? 8 : 1;
            for (let i = 0; i < steps && !seat; i++) {
              const angle = i * Math.PI / 4 + (ring > 1 ? Math.PI / 8 : 0);
              const px = object.x + Math.cos(angle) * shift, py = object.y + Math.sin(angle) * shift;
              if (accept && !accept(px, py)) continue;
              if (clashes(px, py, guard, wide)) continue;
              seat = { px, py, fit: 1 };
            }
          }
          if (!seat) for (const fit of [.7, .5, .4]) {
            if (clashes(object.x, object.y, guard * fit, wide * fit)) continue;
            seat = { px: object.x, py: object.y, fit };
            break;
          }
          if (seat) {
            const radius = guard * seat.fit;
            const under = walkUnder && shape.canopyBottom * model.scale * scale * seat.fit > 1.25;
            const cover = model.solid ? Math.max(6, Math.min(32, Math.round(under ? Math.min(7, radius) : radius))) : 0;
            flattenAsset(parent, model.name, seat.px * SCALE, streamHeightAtGame(seat.px, seat.py) - model.sink * seat.fit, seat.py * SCALE, rotation, model.scale * scale * seat.fit);
            placeholderKinds.model = (placeholderKinds.model || 0) + 1;
            if (placed) placed.push({ x: seat.px, y: seat.py, r: radius });
            if (cover > 0) covers.push({
              x: seat.px, y: seat.py, r: cover,
              footprint: { w: cover + 2, h: cover + 4 },
              angle: 0, hp: 999, ghost: true, stream: object.id, type: kind,
              height: assetHeightMetres(model.name, model.scale * scale * seat.fit),
            });
            return;
          }
          placeholderKinds.skipped = (placeholderKinds.skipped || 0) + 1;
          // 验收用：记录被放弃的道具 id，确认没有旧契约对象因为地区成员避让而整件消失。
          if (placeholderKinds.skippedIds && placeholderKinds.skippedIds.length < 20) placeholderKinds.skippedIds.push(object.id);
          return;
        }
        if (kind === 'tree' || kind === 'low-tree' || kind === 'jungle-tree' || kind === 'dead-tree') {
          const tall = (kind === 'dead-tree' ? 1.05 : kind === 'low-tree' ? .85 : 1.45) * palette.tall;
          const crown = (kind === 'jungle-tree' ? 1.3 : kind === 'low-tree' ? .7 : 1) * palette.crown;
          models.cylinder(parent, palette.trunk, x, h + tall * .5 * scale, z, .105 * scale, tall * scale, .13 * scale);
          if (kind === 'dead-tree') {
            const branch = models.box(parent, palette.trunk, x + .18 * scale, h + .78 * scale, z, .72 * scale, .075 * scale, .085 * scale);
            branch.rotation.y = rotation;
            branch.rotation.z = .38;
            const branch2 = models.box(parent, palette.trunk, x - .14 * scale, h + .45 * scale, z + .10 * scale, .55 * scale, .065 * scale, .08 * scale);
            branch2.rotation.y = rotation + 1.1;
            branch2.rotation.z = -.42;
          } else {
            models.ball(parent, palette.canopy, x, h + (tall + .48 * crown) * scale, z, .62 * crown * scale, .72 * crown * scale, .62 * crown * scale);
            models.ball(parent, palette.canopy2, x + .20 * crown * scale, h + (tall + .18 * crown) * scale, z - .18 * crown * scale, .44 * crown * scale, .50 * crown * scale, .44 * crown * scale);
            if (kind === 'jungle-tree') models.ball(parent, palette.canopy2, x - .26 * scale, h + (tall + .34) * scale, z + .20 * scale, .56 * scale, .46 * scale, .56 * scale);
          }
          blocks = true;
          coverRadius = 7;
          placeholderKinds.tree++;
        } else if (kind === 'rock' || kind === 'sand-rock' || kind === 'bank-rock' || kind === 'boulder') {
          const size = kind === 'boulder' ? 1.7 : kind === 'sand-rock' ? 1.15 : 1;
          models.ball(parent, palette.rock, x, h + .22 * size * scale, z, .42 * size * scale, .27 * size * scale, .36 * size * scale);
          models.ball(parent, palette.rock2, x + .18 * size * scale, h + .12 * size * scale, z - .12 * size * scale, .24 * size * scale, .18 * size * scale, .21 * size * scale);
          blocks = true;
          coverRadius = kind === 'boulder' ? 13 : 9;
          placeholderKinds.rock++;
        } else if (kind === 'scree') {
          for (let i = 0; i < 3; i++) models.ball(parent, i % 2 ? palette.rock2 : palette.rock, x + (i - 1) * .22 * scale, h + .07 * scale, z + (i % 2 ? .12 : -.1) * scale, .2 * scale, .12 * scale, .17 * scale);
          placeholderKinds.rock++;
        } else if (kind === 'dune') {
          // 沙丘只做低矮沙垄：高度压到人物脚踝以下，走过去不会把脚埋进沙里；颜色向沙地贴图靠拢。
          // 球体绕 X 轴放倒，让两极落在沙垄两端埋进地里，避免极点处出现黑点。
          const duneA = models.ball(parent, 0xcf9a5e, x, h + .02, z, 2.6 * scale, 1.7 * scale, .16 * scale);
          duneA.rotation.x = Math.PI / 2;
          const duneB = models.ball(parent, 0xc48e55, x + .9 * scale, h + .02, z + .4 * scale, 1.5 * scale, 1.1 * scale, .12 * scale);
          duneB.rotation.x = Math.PI / 2;
          placeholderKinds.dune++;
        } else if (kind === 'bush' || kind === 'dry-shrub' || kind === 'fern' || kind === 'hedge') {
          if (kind === 'hedge') {
            models.ball(parent, palette.bush, x, h + .22 * scale, z, .95 * scale, .44 * scale, .5 * scale);
            blocks = true;
          } else if (kind === 'fern') {
            models.ball(parent, palette.bush, x, h + .10 * scale, z, .55 * scale, .18 * scale, .55 * scale);
            models.ball(parent, palette.canopy2, x + .12 * scale, h + .20 * scale, z - .1 * scale, .3 * scale, .16 * scale, .3 * scale);
          } else {
            const size = kind === 'dry-shrub' ? .7 : 1;
            models.ball(parent, palette.bush, x, h + .14 * size * scale, z, .33 * size * scale, .20 * size * scale, .33 * size * scale);
          }
          placeholderKinds.bush++;
        } else if (kind === 'grass' || kind === 'grass-tuft' || kind === 'reed' || kind === 'flower') {
          if (kind === 'reed' && assets['expedition-reeds']) {
            // 芦苇优先复用已有合格资产，保持外圈水岸的辨识度。
            const reeds = cloneProp('expedition-reeds');
            reeds.scale.setScalar(SceneScale.metre * 1.6 * scale);
            reeds.position.set(x, h, z);
            reeds.rotation.y = rotation;
            parent.add(reeds);
          } else {
            const tall = kind === 'reed' ? .62 : .36;
            const blades = kind === 'reed' ? 4 : 3;
            for (let i = 0; i < blades; i++) {
              models.cylinder(parent, palette.grass, x + (i - 1) * .07 * scale, h + tall * .5 * scale, z + (i % 2 ? .05 : -.05) * scale, .026 * scale, tall * scale, .026 * scale);
            }
            if (kind === 'flower') {
              models.ball(parent, 0xd9c96a, x + .06 * scale, h + .38 * scale, z + .04 * scale, .09 * scale, .07 * scale, .09 * scale);
              models.ball(parent, 0xcf7f6a, x - .05 * scale, h + .34 * scale, z - .05 * scale, .08 * scale, .06 * scale, .08 * scale);
            }
            placeholderKinds.grass++;
          }
        } else if (kind === 'mud-mound') {
          const mound = models.ball(parent, 0x4b4636, x, h + .03, z, 1.5 * scale, 1.2 * scale, .12 * scale);
          mound.rotation.x = Math.PI / 2;
          if (geometries) addWater(parent, object.x, object.y, 1.25 * scale, geometries);
          placeholderKinds.mound++;
        } else if (kind === 'boardwalk') {
          for (const offset of [-.42, 0, .42]) {
            const plank = models.box(parent, palette.wood, x + Math.cos(rotation) * offset * scale, h + .05 * scale, z + Math.sin(rotation) * offset * scale, .36 * scale, .05 * scale, 1.5 * scale);
            plank.rotation.y = rotation;
          }
          placeholderKinds.plank++;
        } else if (kind === 'scrap') {
          const first = models.box(parent, 0x4a4741, x, h + .10 * scale, z, .46 * scale, .20 * scale, .32 * scale);
          first.rotation.y = rotation;
          const second = models.box(parent, 0x5a5650, x + .22 * scale, h + .06 * scale, z + .12 * scale, .28 * scale, .12 * scale, .22 * scale);
          second.rotation.y = rotation + .7;
          blocks = true;
          placeholderKinds.scrap++;
        } else if (kind === 'log' || kind === 'debris' || kind === 'driftwood') {
          const long = kind === 'driftwood' ? 1.15 : .92;
          const piece = models.box(parent, kind === 'driftwood' ? 0x8a7b5f : palette.wood, x, h + .075 * scale, z, long * scale, .12 * scale, .17 * scale);
          piece.rotation.y = rotation;
          blocks = kind !== 'debris';
          placeholderKinds.debris++;
        } else {
          models.box(parent, 0x6c6854, x, h + .10 * scale, z, .28 * scale, .20 * scale, .28 * scale);
          placeholderKinds.debris++;
        }
        if (blocks) covers.push({
          x: object.x, y: object.y, r: coverRadius * scale,
          footprint: { w: (coverRadius + 2) * scale, h: (coverRadius + 4) * scale },
          angle: 0, hp: 999, ghost: true, stream: object.id, type: kind,
          height: placeholderHeight(kind, scale),
        });
      }

      // 外围地区资产：静态件摊平后按材质合批，带骨骼的 NPC 单独成组并挂 Idle。
      function flattenAsset(parent, name, x, y, z, rotationY, scale) {
        const root = cloneProp(name);
        root.scale.setScalar(scale);
        root.position.set(x, y, z);
        root.rotation.y = rotationY;
        root.updateMatrix();
        const meshes = [];
        root.traverse(node => { if (node.isMesh) meshes.push(node); });
        for (const mesh of meshes) {
          mesh.updateMatrix();
          // 必须把世界矩阵分解回 position/quaternion/scale：合批流程会调用 updateMatrix()，
          // 直接写 matrix 会被单位矩阵覆盖，资产会全部堆到世界原点。
          const flat = new T.Mesh(mesh.geometry, mesh.material);
          new T.Matrix4().copy(mesh.matrix).premultiply(root.matrix).decompose(flat.position, flat.quaternion, flat.scale);
          parent.add(flat);
        }
      }

      function batchRegionProps(parent, ownedGeometries) {
        const byMaterial = new Map();
        for (const child of parent.children.slice()) {
          if (!child.isMesh || Array.isArray(child.material) || child.material.transparent) continue;
          if (!byMaterial.has(child.material)) byMaterial.set(child.material, []);
          byMaterial.get(child.material).push(child);
        }
        for (const [material, objects] of byMaterial) {
          const sources = objects.map(object => {
            object.updateMatrix();
            const copy = object.geometry.index ? object.geometry.toNonIndexed() : object.geometry.clone();
            copy.applyMatrix4(object.matrix);
            return copy;
          });
          const merged = T.mergeGeometries(sources);
          sources.forEach(geometry => geometry.dispose());
          if (!merged) continue;
          const mesh = new T.Mesh(merged, material);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          parent.remove(...objects);
          parent.add(mesh);
          ownedGeometries.push(merged);
        }
      }

      function placeRegionMember(staticProps, actorProps, member, covers, mixers, npcActors) {
        // 外围地区的载具位点（军事基地坦克/悍马、城市警车、工厂与荒野卡车）由游戏层生成可驾驶载具。
        if (vehiclePropIds.has(member.id)) return;
        let name = member.asset;
        if (!assets[name] && member.fallback && assets[member.fallback]) name = member.fallback;
        const x = member.x * SCALE, z = member.y * SCALE;
        const h = streamHeightAtGame(member.x, member.y);
        const unit = SceneScale.metre * (member.scale || 1);
        if (felledNow.has(member.id)) {
          // 已砍倒的地区成员（果园树）：原位置只留树桩，不推碰撞盒。
          const stump = ['nature-stump-round', 'nature-stump-old', 'nature-stump-oldtall'].find(item => assets[item]);
          if (stump) flattenAsset(staticProps, stump, x, h, z, 0, SceneScale.metre * 1.6);
          return;
        }
        // lift 为正表示把模型整体抬高（米），用于原点不在脚底的资产（公告板、拱门）。
        const y = h + (member.lift || 0) * unit;
        if (!assets[name]) {
          // 混元件缺失时改用战役底座里的程序化模型（坦克/装甲车等）：按碰撞盒等比适配并贴地，
          // 这样碰撞体与可见模型严格一致，不会出现「看不见的墙」或人物穿进车体。
          const build = member.procedural && models[member.procedural];
          if (!build) { missingAssets.add(member.asset); return; }
          const root = build();
          const box = new T.Box3().setFromObject(root);
          const size = box.getSize(new T.Vector3());
          const center = box.getCenter(new T.Vector3());
          const fit = member.cover
            ? Math.min(member.cover.w * SceneScale.metre / (size.x || 1), member.cover.h * SceneScale.metre / (size.z || 1))
            : unit;
          root.scale.setScalar(fit);
          root.position.set(x - center.x * fit, y - box.min.y * fit, z - center.z * fit);
          root.rotation.y = -(member.angle || 0);
          staticProps.add(root);
          models.batch(root);
        } else if (EXPEDITION_IDLE_MODELS.has(name)) {
          const root = cloneAsset(name);
          root.scale.setScalar(unit);
          root.position.set(x, y, z);
          root.rotation.y = -(member.angle || 0);
          actorProps.add(root);
          // 外围 NPC 同样参与巡游：模型位置由模式层推进，这里只挂动画并登记到区块记录。
          const npc = makeNpcActor(member.id, name, root, assets[name]);
          npcActors.push(npc);
        } else {
          flattenAsset(staticProps, name, x, y, z, -(member.angle || 0), unit);
        }
        if (member.cover && !member.passable) covers.push({
          x: member.x, y: member.y, r: member.coverRadius || member.radius,
          footprint: { w: member.cover.w * 15, h: member.cover.h * 15 },
          angle: member.angle || 0, hp: 999, ghost: true, stream: member.id, type: 'building',
          height: assetHeightMetres(name, member.scale || 1),
        });
        // 拱门这类「有门洞」的构件：按柱子分别推碰撞盒，门洞保持可走（人物净宽 2.43m、净高 2.35m）。
        // 柱子在模型本地 X 方向偏移 dx 米，模型本地 X 对应世界方向 (cos angle, sin angle)。
        if (member.pillars) {
          const c = Math.cos(member.angle || 0), s = Math.sin(member.angle || 0);
          for (const pillar of member.pillars) {
            covers.push({
              x: member.x + pillar.dx * 15 * c, y: member.y + pillar.dx * 15 * s,
              r: Math.hypot(pillar.w, pillar.h) * 15 / 2,
              footprint: { w: pillar.w * 15, h: pillar.h * 15 },
              angle: member.angle || 0, hp: 999, ghost: true, stream: member.id + ':pillar', type: 'building',
            });
          }
        }
      }

      function build(cx, cy) {
        const key = world.chunkKey(cx, cy);
        if (groups.has(key)) return;
        const data = chunkData(cx, cy);
        const bounds = data.bounds;
        if (!outsideCore(bounds)) return;
        const biome = world.biomeV2At ? world.biomeV2At(seed, cx, cy) : data.biome;
        const members = regionIndex.get(key) || [];
        felledNow = felledSet();
        const regionIds = [...new Set(members.map(member => member.region))];
        const group = new T.Group();
        group.name = 'expedition-chunk:' + key + ':' + biome + (regionIds.length ? ':' + regionIds.join('+') : '');
        const geometries = [];
        const covers = [];
        const mixers = [];
        const npcActors = [];
        const placeholderKinds = { tree: 0, rock: 0, bush: 0, grass: 0, debris: 0, dune: 0, mound: 0, plank: 0, scrap: 0, model: 0, skipped: 0, skippedIds: [] };
        const ground = gridMesh(bounds.x0, bounds.x1, bounds.y0, bounds.y1, 24, 24, groundMaterialFor(biome), uvTileFor(biome), biome);
        group.add(ground.mesh);
        geometries.push(ground.geometry);
        // 只有「有建筑的地区」铺路：荒野地貌与荒野区不再出现小路；路面按地区风格区分。
        const roadRegion = typeof world.roadRegionAtChunk === 'function' ? world.roadRegionAtChunk(cx, cy) : null;
        if (roadRegion) {
          const style = roadStyleFor(roadRegion);
          for (const [road, axis] of [[data.roads.horizontal, 'x'], [data.roads.vertical, 'y']]) {
            const trimmed = trimmedRoad(road, cx, cy, axis);
            if (!trimmed) continue;
            const points = roadPoints(trimmed.from, trimmed.to, 24);
            // 只铺 46 单位宽的窄路，路基平整带已盖住路面，不会被地形顶穿。
            const shoulder = ribbonMeshLocal(points, 46, .01, style.shoulder, 5, style.tile);
            const surface = ribbonMeshLocal(points, 38, .02, style.surface, 5, style.tile);
            group.add(shoulder.mesh, surface.mesh);
            geometries.push(shoulder.geometry, surface.geometry);
          }
        }
        // 外圈河道：河床已在地形里下切，水面沿水带随河床起伏，只渲染不参与碰撞。
        if (biome === 'river' && world.OUTER_RIVER) {
          const river = world.OUTER_RIVER;
          const x0 = Math.max(bounds.x0, river.x0), x1 = Math.min(bounds.x1, river.x1);
          if (x1 - x0 > 8) waterSheet(group, x0, x1, bounds.y0, bounds.y1, 4, 16, .12, geometries);
        }
        // 湿地洼地：地形已挖出水塘，水面按洼地底以上固定高度铺开，岸线由地形自然形成。
        if (biome === 'wetland') {
          for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
            const x = bounds.x0 + 32 + i * 64, y = bounds.y0 + 32 + j * 64;
            if (onGeneratedRoad(data, x, y) || RELIEF.wetland(x, y) > -9) continue;
            if (members.some(member => Math.hypot(member.x - x, member.y - y) < member.radius + 52)) continue;
            addPool(group, x, y, 46, geometries);
          }
        }
        const props = new T.Group();
        let roadSkipped = 0;
        // 装饰件避让表：先把地区成员与物资箱的长方体占地算进去，装饰件不会长进建筑里，也不会互相穿插。
        // 地区占 3×3 区块，成员可能落在相邻区块，所以按区块外扩 220 单位收集。
        const occupancy = world.outerOccupancy ? world.outerOccupancy(seed) : [];
        const placed = occupancy
          .filter(item => item.x > bounds.x0 - 220 && item.x < bounds.x1 + 220 && item.y > bounds.y0 - 220 && item.y < bounds.y1 + 220)
          .map(item => ({ x: item.x, y: item.y, r: (item.radius || 40) + 6, box: item.box }));
        // 挪位后的落点必须仍在区块内、且不压到道路上。
        const accept = (px, py) => !onGeneratedRoad(data, px, py) && px > bounds.x0 + 6 && px < bounds.x1 - 6 && py > bounds.y0 + 6 && py < bounds.y1 - 6;
        for (const object of data.objects) {
          if (onGeneratedRoad(data, object.x, object.y)) { roadSkipped++; continue; }
          addProp(props, object, covers, placeholderKinds, biome, geometries, placed, accept);
        }
        // 二期地貌装饰：按区块附加的 dune/芦苇/栈道/泥滩等，编号 100+ 起，不影响旧契约对象。
        const extras = world.generateChunkExtras ? world.generateChunkExtras(seed, cx, cy) : [];
        for (const object of extras) {
          addProp(props, object, covers, placeholderKinds, biome, geometries, placed, accept);
        }
        batchProps(props, geometries);
        group.add(props);
        if (members.length) {
          const staticProps = new T.Group();
          const actorProps = new T.Group();
          for (const member of members) placeRegionMember(staticProps, actorProps, member, covers, mixers, npcActors);
          batchRegionProps(staticProps, geometries);
          group.add(staticProps, actorProps);
        }
        terrain.add(group);
        const ids = [...data.objects, ...extras].map(object => object.id).concat(members.map(member => member.id));
        groups.set(key, { key, cx, cy, ids, felledApplied: ids.filter(id => felledNow.has(id)), group, geometries, covers, data, biome, regionIds, members: members.length, mixers, npcActors, placeholderKinds, roadSkipped, ground: ground.mesh });
        visited.add(key);
        stats.loaded++;
        stats.peakActive = Math.max(stats.peakActive, groups.size);
        stats.peakVisited = Math.max(stats.peakVisited, visited.size);
      }

      function unload(key) {
        const record = groups.get(key);
        if (!record) return;
        terrain.remove(record.group);
        for (const mixer of record.mixers || []) {
          mixer.stopAllAction();
          mixer.uncacheRoot(mixer.getRoot());
        }
        for (const actor of record.npcActors || []) {
          if (!actor.mixer) continue;
          actor.mixer.stopAllAction();
          actor.mixer.uncacheRoot(actor.mixer.getRoot());
        }
        for (const geometry of record.geometries) geometry.dispose();
        groups.delete(key);
        stats.unloaded++;
      }

      function update(gx, gy) {
        const current = world.chunkOf(gx, gy);
        const keyNow = world.chunkKey(current.cx, current.cy);
        const now = performance.now();
        const dt = lastTick ? Math.min(.1, (now - lastTick) / 1000) : .016;
        lastTick = now;
        const desired = [];
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const cx = current.cx + dx, cy = current.cy + dy;
          const key = world.chunkKey(cx, cy);
          if (!outsideCore(world.chunkBounds(cx, cy))) continue;
          desired.push({ key, cx, cy });
          if (!groups.has(key)) build(cx, cy);
        }
        const desiredKeys = new Set(desired.map(item => item.key));
        for (const key of [...groups.keys()]) if (!desiredKeys.has(key)) unload(key);
        // 砍伐后重建含该树的区块：重建时跳过已砍 id 并补树桩，碰撞盒随之消失。
        const felled = felledSet();
        for (const record of [...groups.values()]) {
          const wanted = record.ids.filter(id => felled.has(id));
          if (wanted.length === record.felledApplied.length && wanted.every(id => record.felledApplied.includes(id))) continue;
          unload(record.key);
          build(record.cx, record.cy);
          stats.felledRebuilds = (stats.felledRebuilds || 0) + 1;
        }
        const covers = [];
        const counts = { tree: 0, rock: 0, bush: 0, grass: 0, debris: 0, dune: 0, mound: 0, plank: 0, scrap: 0, model: 0, skipped: 0 };
        const biomeCounts = {};
        const regionCounts = {};
        let regionMembers = 0;
        let roadSkipped = 0;
        for (const record of groups.values()) {
          covers.push(...record.covers);
          roadSkipped += record.roadSkipped || 0;
          regionMembers += record.members || 0;
          biomeCounts[record.biome] = (biomeCounts[record.biome] || 0) + 1;
          for (const id of record.regionIds || []) regionCounts[id] = (regionCounts[id] || 0) + 1;
          for (const mixer of record.mixers || []) mixer.update(dt);
          for (const actor of record.npcActors || []) syncNpcActor(actor, dt);
          for (const kind of Object.keys(counts)) counts[kind] += record.placeholderKinds[kind] || 0;
        }
        const signature = covers.map(cover => cover.stream).join('|');
        if (signature !== lastCoverSignature) {
          lastCoverSignature = signature;
          global.ExpeditionMode?.setWorldCovers?.(covers);
        }
        stats.current = keyNow;
        stats.lastKey = keyNow;
        stats.active = groups.size;
        stats.cached = dataCache.size;
        stats.visited = visited.size;
        stats.covers = covers.length;
        // 外圈占位节点已由真实地区资产取代，旧键保留为 0 以免外部读取报错。
        stats.outposts = 0;
        stats.hotspots = 0;
        stats.regions = regionCounts;
        stats.biomes = biomeCounts;
        stats.regionMembers = regionMembers;
        stats.missingAssets = [...missingAssets];
        stats.groundPhotos = Object.fromEntries(groundPhotoState);
        stats.roadSkipped = roadSkipped;
        stats.placeholders = counts;
        stats.skippedProps = [...groups.values()].flatMap(record => record.placeholderKinds.skippedIds || []).slice(0, 40);
        stats.rebuilds = stats.loaded;
      }

      function buildFrontier() {
        const strips = [
          { x0: coreX, x1: coreX + 72, y0: -36, y1: coreY + 36, nx: 8, nz: 64 }, // east
          { x0: -72, x1: 0, y0: -36, y1: coreY + 36, nx: 8, nz: 64 },             // west
          { x0: 0, x1: coreX, y0: -36, y1: 0, nx: 64, nz: 8 },                    // north
          { x0: 0, x1: coreX, y0: coreY, y1: coreY + 36, nx: 64, nz: 8 },         // south
        ];
        for (const strip of strips) {
          const center = world.chunkOf((strip.x0 + strip.x1) / 2, (strip.y0 + strip.y1) / 2);
          const biome = world.biomeV2At ? world.biomeV2At(seed, center.cx, center.cy) : 'wilds';
          const mesh = gridMesh(strip.x0, strip.x1, strip.y0, strip.y1, strip.nx, strip.nz, groundMaterialFor(biome), uvTileFor(biome), biome);
          terrain.add(mesh.mesh);
          frontierGeometries.push(mesh.geometry);
          frontierMeshes.push({ ground: mesh.mesh, biome });
        }
        // 东侧主路过渡：从固定图东边界接到 12,2 区块的可生成道路锚点（该区块属于城区，用城区沥青路面）。
        const road = roadPoints({ x: coreX, y: 760 }, { x: coreX + 72, y: 684 }, 16);
        const style = roadStyleFor('city');
        const shoulder = ribbonMeshLocal(road, 46, .01, style.shoulder, 5, style.tile);
        const surface = ribbonMeshLocal(road, 38, .02, style.surface, 5, style.tile);
        terrain.add(shoulder.mesh, surface.mesh);
        frontierGeometries.push(shoulder.geometry, surface.geometry);
      }

      function dispose() {
        for (const key of [...groups.keys()]) unload(key);
        for (const geometry of frontierGeometries) geometry.dispose();
        frontierGeometries.length = 0;
        dataCache.clear();
        streamGroundMaterial.dispose();
        streamGroundMap?.dispose();
        global.ExpeditionMode?.setWorldCovers?.([]);
      }

      loadGroundPhotos();
      buildFrontier();
      const initial = global.ExpeditionMode?.probe?.()?.player || layout.entry;
      update(initial.x, initial.y);
      return { update, stats: () => ({ ...stats }), dispose, groups: () => [...groups.keys()], visited: () => [...visited], covers: () => [...groups.values()].flatMap(record => record.covers) };
    }

    function putActor(unit, role, dt, keys, player, detail, aiming) {
      if(unit.dead)return;
      let asset=actors.get(unit);
      const vehicle=role==='vehicle';
      const px=unit.x*SCALE,pz=unit.y*SCALE;
      const airborne=layout.isAirborne(unit,player);
      const floor=airborne?2.35:vehicle?0:footLevel(px,pz);
      actorBounds.center.set(px,floor+.8,pz);
      actorBounds.radius=vehicle?(unit.type==='apache'&&!layout.official?6.4:3.6):1.35;
      if(unit.inVehicle||!frustum.intersectsSphere(actorBounds)){
        if(asset){asset.root.visible=false;asset.seen=frameNumber}
        return
      }
      const troop=TROOPS.includes(unit.type)?unit.type:'rifle';
      const undead=unit.zombie&&!!assets['zombie-walker'];
      const emplacement=unit.type==='turret'&&assets['fixed-turret']&&!unit.trainingTarget;
      const fixedTarget=phase==='training'&&role==='enemy'&&unit.trainingTarget;
      // 远征内我方与玩家统一换成混元战术人物（24 骨、13 动作，和步枪兵同规格）。
      const expeditionSkin=phase==='expedition'&&role!=='enemy'&&!unit.zombie&&!unit.turret&&!!assets['soldier-ally-tactical-hy3d'];
      const key=vehicle?(VEHICLES[unit.type]?unit.type:'cm34'):expeditionSkin?'soldier-ally-tactical-hy3d':'soldier-'+(role==='enemy'?'enemy':'ally')+'-'+troop;
      // 警车 / 卡车这类只有高精度模型的载具没有低模替身，必须始终走 detailed，
      // 否则 rigAsset 会去克隆不存在的 assets[key] 直接抛错。
      const detailed=vehicle?!!assets[detailedModels[key]]&&(!assets[key]||detail.has(unit)):
        balancedInfantry&&!undead&&!fixedTarget&&!emplacement;
      const previous=asset;
      if(asset&&!!asset.detailed!==detailed){
        removeActor(asset);
        asset=null;
      }
      if(!asset){
        if(undead){
          const kind=unit.zombieKind||(unit.titan?'titan':unit.large?'brute':'walker');
          const original=assets['zombie-'+kind]||assets['zombie-walker'];
          const root=T.cloneRig(original),mixer=new T.AnimationMixer(root);
          asset={root,mixer,pickHeight:unit.titan?1.35:.84,clips:new Map(original.animations.map(clip=>[clip.name,mixer.clipAction(clip)]))};
        }else if(emplacement){
          asset={root:cloneAsset('fixed-turret'),pickHeight:.65};
          asset.root.scale.setScalar(1.15);
        }else asset=fixedTarget?{root:cloneAsset('training-target'),pickHeight:.92}:rigAsset(key,vehicle,detailed);
        if(key==='humvee'){
          asset.socket=models.group();
          asset.socket.position.set(.23,detailed?.81:1.07,.25);
          asset.root.add(asset.socket);
        }
        if(previous){
          asset.lastX=previous.lastX;asset.lastZ=previous.lastZ;asset.heading=previous.heading;
          asset.root.position.copy(previous.root.position);
        }
        scene.add(asset.root);
        actors.set(unit,asset);
      }
      asset.assetKey=key;
      const root=asset.root;
      const dx=root.visible&&asset.lastX!==undefined?px-asset.lastX:0;
      const dz=root.visible&&asset.lastZ!==undefined?pz-asset.lastZ:0;
      const moved=Math.hypot(dx,dz);
      asset.seen=frameNumber;
      root.visible=true;
      asset.lastX=px; asset.lastZ=pz;
      const occupied=vehicle&&(player.inVehicle===unit||unit.crew?.some(member=>!member.dead));
      const grounded=!vehicle&&asset.lastGroundFrame===frameNumber-1;
      const elevation=TrenchTerrain.settle(asset,floor,dt,vehicle?initialized:grounded,airborne||vehicle);
      asset.lastGroundFrame=frameNumber;
      root.position.set(px,elevation,pz);
      // 跳跃：人物整体抬升，接触阴影留在地面。
      const hop=(unit.jumpZ||0)*SCALE;
      if(hop>0)root.position.y=elevation+hop;
      paintContact(px,pz,vehicle?.97:.38,vehicle?.63:.29,unit.angle,
        vehicle?0:floor);
      if(undead){
        if(moved>.001)asset.heading=Math.atan2(pz-(asset.previousZ??pz),px-(asset.previousX??px));
        asset.previousX=px;asset.previousZ=pz;
        root.rotation.y=-(asset.heading??unit.angle??0);
        const animation=unit._blockedDefense||unit.melee>.25?'Attack':moved>.001?'Run':'Idle';
        if(asset.active!==animation){
          asset.clips.get(asset.active)?.stop();
          asset.clips.get(animation)?.reset().play();
          asset.active=animation;
        }
        asset.mixer.update(dt);
        pickable.push({unit,asset});
        return
      }
      if(fixedTarget||emplacement){
        root.rotation.y=-unit.angle;
        pickable.push({unit,asset});
        return;
      }
      if (vehicle) {
        root.rotation.y=-(unit.angle||0);
        const angle=-((unit.turret||0)-(unit.angle||0));
        const yaw=Math.atan2(Math.sin(angle)*root.scale.x,Math.cos(angle)*root.scale.z);
        asset.travel=(asset.travel||0)+moved;
        pose(asset.turret,vertical,yaw);
        for(const wheel of asset.wheels)pose(wheel,asset.steer?vertical:swing,-asset.travel*(asset.steer?5.1:4.9));
        if(asset.steer){
          const turn=global.InfantryAnimation.angle(asset.driveAngle??unit.angle,unit.angle);
          asset.driveAngle=unit.angle;
          asset.steering=(asset.steering||0)*Math.exp(-dt*8)+Math.max(-.34,Math.min(.34,-turn*2));
          for(const joint of asset.steer)pose(joint,swing,asset.steering);
        }
        if(asset.rotors){
          asset.rotation=(asset.rotation||0)+dt*(occupied?22:0);
          pose(asset.rotors[0],vertical,asset.rotation);
          pose(asset.rotors[1],vertical,-asset.rotation*2.15);
        }
        if(asset.socket){
          asset.socket.visible=occupied;
          asset.socket.rotation.y=yaw;
          if(occupied)equip(asset,WEAPONS[player.weapon]||'rifle');
        }
      } else {
        const item=phase==='expedition'&&role==='player'?expeditionGear()[unit.weapon]:null;
        equip(asset,item?.id||(role==='player'?(WEAPONS[unit.weapon]||'rifle'):(GEAR[troop]||'rifle')),item);
        if(asset.motion){
          const turn=global.InfantryAnimation.angle;
          const shot=unit.fire>(asset.fire||0)+.035;
          const struck=(unit.hit||unit.flash||0)>(asset.wound||0)+.025;
          asset.fire=unit.fire;asset.wound=unit.hit||unit.flash||0;
          asset.aimFor=shot||role==='player'&&aiming?.40:Math.max(0,(asset.aimFor||0)-dt);
          const active=asset.aimFor>0;
          const aimAngle=unit.angle||0;
          const motionAngle=moved>.004?Math.atan2(dz,dx):aimAngle;
          const target=active&&Math.abs(turn(motionAngle,aimAngle))>1.07?aimAngle:motionAngle;
          asset.heading=(asset.heading??target)+turn(asset.heading??target,target)*Math.min(1,dt*(active?16:11));
          root.rotation.y=-asset.heading;
          asset.playing=asset.motion.update(dt,{dx,dz,aim:active,fire:shot,impact:struck,turn:active?-turn(asset.heading,aimAngle):0});
          if(role==='enemy')pickable.push({unit,asset});
          return
        }
        if (moved>.001) {
          if (role==='player'&&(keys.a||keys.d||keys.w||keys.s)) {
            asset.moveAngle=Math.atan2(Number(!!keys.s)-Number(!!keys.w),Number(!!keys.d)-Number(!!keys.a));
          } else asset.moveAngle=unit.angle||0;
        }
        const baseAngle=moved>.003 ? (asset.moveAngle??unit.angle??0) : unit.angle||0;
        root.rotation.y=-baseAngle;
        const yaw=-((unit.angle||0)-baseAngle);
        asset.phase+=moved*5.3;
        const stride=Math.min(.70,(moved/Math.max(dt,.016))*.114);
        pose(asset.torso,vertical,yaw);
        if(unit.fire>(asset.fire||0)+.04)asset.recoil=.10;
        asset.fire=unit.fire;
        asset.recoil=Math.max(0,(asset.recoil||0)-dt*.65);
        for(const arm of asset.arms)pose(arm,swing,asset.recoil);
        if(asset.weapon)asset.weapon.position.x=-asset.recoil*.28;
        pose(asset.head,swing,Math.sin(lastFrame*.003)*.025);
        asset.legs.forEach(({leg,shin},i)=>{
          const step=Math.sin(asset.phase+i*Math.PI)*stride;
          pose(leg,swing,step);pose(shin,swing,-Math.max(0,step)*.47);
        });
      }
      if (role==='enemy') pickable.push({ unit, asset });
    }

    const pickupRing=own(new T.RingGeometry(.38,.42,24).rotateX(-Math.PI/2));
    function syncPickups(frame) {
      for(const item of frame.pickups)if(item.active){
        let view=ephemeral.get(item);
        if(!view){
          const [name,color]=PICKUP_MODELS[item.type]||PICKUP_MODELS.point;
          const root=models.group();
          const mat=models.material(color,{unlit:true});
          // 远征物资使用自己的原创箱体网格；其余模式沿用原有补给模型。
          const assetName=item.type==='supply'?'expedition-crate':name;
          const model=assets[assetName]?cloneProp(assetName):models.box(root,mat,0,.15,0,.37,.24,.28);
          root.add(model);
          const ring=new T.Mesh(pickupRing,mat);
          ring.position.y=.028;
          root.add(ring);
          scene.add(root);
          view={root,model,asset:assets[assetName]?assetName:null};
          ephemeral.set(item,view);
        }
        // Road skins sit slightly above the terrain; keep the marker readable there too.
        view.root.position.set(item.x*SCALE,footLevel(item.x*SCALE,item.y*SCALE)+.045,item.y*SCALE);
        view.model.rotation.y=frame.now*.00085;
        view.seen=frameNumber;
      }
      for(const [item,view] of ephemeral)if(view.seen!==frameNumber){
        scene.remove(view.root);
        ephemeral.delete(item);
      }
    }

    function projectileHeight(owner) {
      const actor=owner?.inVehicle||owner;
      const asset=actors.get(actor),floor=asset?.root.position.y||0;
      return floor+(!layout.official&&asset?asset.pickHeight:actor?.crew?1.04:.94);
    }

    function render(frame) {
      frameNumber++;
      const workStart=performance.now();
      const actor=frame.player.inVehicle||frame.player;
      if(streaming)streaming.update(actor.x,actor.y);
      const dt=lastFrame ? Math.min(.06,(frame.now-lastFrame)/1000) : .016;
      lastFrame=frame.now;
      if(!measuredFrom)measuredFrom=frame.now;
      measuredFrames++;
      const measuredSeconds=(frame.now-measuredFrom)/1000;
      if(adaptive&&measuredSeconds>1){
        const fps=measuredFrames/measuredSeconds;
        const workMs=measuredWork/Math.max(1,measuredFrames);
        // 自适应画质只看「真实渲染耗时」：内嵌浏览器、后台标签会把 rAF 压到 1~2 Hz，
        // 那是合成器节流而不是渲染负担，不能因此把分辨率降到模糊、阴影也关掉。
        // 帧率极低但每帧计算量很小（<11ms）时判定为节流，不降画质。
        const realBottleneck=workMs>11||fps>8;
        if(fps<34&&realBottleneck){
          renderer.shadowMap.enabled=false;
          resolution=Math.max(.62,resolution-.12)
        }else if(fps>54&&!software){
          resolution=Math.min(maxResolution,resolution+.05)
        }
        measuredFrom=frame.now;measuredFrames=0;measuredWork=0
      }
      phase=frame.phase;
      const px=actor.x*SCALE,pz=actor.y*SCALE;
      const felled=new Set(global.ExpeditionMode?.felled?.()||[]);
      for(const entry of expeditionProps.values()){
        const {root,mixer,farRoot}=entry;
        if(felled.has(entry.id)){          // 已砍倒：先沿本地 Z 轴倒下，再沉入地面消失；远景件同步。
          entry.fall=Math.min(1,(entry.fall||0)+dt/.8);
          const t=entry.fall,sink=t>.75?(t-.75)/.25*1.2:0;
          root.rotation.z=-t*1.5;root.position.y=entry.baseY-sink;
          if(farRoot){farRoot.rotation.z=-t*1.5;farRoot.position.y=entry.baseY-sink}
          if(t>=1){
            root.visible=false;if(farRoot)farRoot.visible=false;
            // 倒下的树原地留一个真实树桩模型（核心区固定件没有走流式重建）。
            if(!entry.stump){
              const name=['nature-stump-round','nature-stump-old','nature-stump-oldtall'].find(item=>assets[item]);
              if(name){
                const stump=cloneAsset(name);
                stump.scale.setScalar(SceneScale.metre*1.6);
                stump.position.set(root.position.x,entry.baseY,root.position.z);
                terrain.add(stump);
                entry.stump=stump;
              }
            }
          }
          continue;
        }
        if(farRoot){
          const next=entry.farActive?30:36;
          entry.farActive=(root.position.x-px)**2+(root.position.z-pz)**2>(next*SceneScale.metre)**2;
          root.visible=!entry.farActive;farRoot.visible=entry.farActive;
        }
        if(entry.npc){syncNpcActor(entry.npc,dt);continue}
        if(mixer&&(root.position.x-px)**2+(root.position.z-pz)**2<25**2)mixer.update(dt);
      }
      const smoothing=initialized?1-Math.exp(-dt*11):1;
      followX+=(px-followX)*smoothing;
      followZ+=(pz-followZ)*smoothing;
      const groundY=frame.player.inVehicle?0:footLevel(px,pz);
      followFloor+=(groundY*.52-followFloor)*smoothing;
      const a=PITCH[view]*Math.PI/180;
      const distance=view ? 17 : 14.8;
      const focusZ=followZ-2.15;
      camera.position.set(followX,followFloor+Math.sin(a)*distance,focusZ+Math.cos(a)*distance);
      camera.lookAt(followX,followFloor,focusZ);
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      if(renderer.shadowMap.enabled&&(!initialized||frame.now-lastShadow>125)){
        lights.position.set(followX-17,24,focusZ+14);
        lights.target.position.set(followX,0,focusZ);
        lights.shadow.needsUpdate=true;
        lastShadow=frame.now
      }
      contacts.count=0;
      syncObstacles(frame.covers,actor);
      for(const tunnel of tunnelViews)fadeObstruction(tunnel,!frame.player.inVehicle&&
        (CampaignPreviewMap.portalFloor(tunnel.portals,actor)??0)<-.12);
      pickable.length=0;
      const detail=new Set([actor]);
      const nearbyHumvees=frame.vehicles.filter(unit=>unit.type==='humvee'&&!unit.dead&&
        Math.hypot(unit.x-actor.x,unit.y-actor.y)*SCALE<8).slice(0,2);
      for(const unit of nearbyHumvees)detail.add(unit);
      putActor(frame.player,'player',dt,frame.keys,frame.player,detail,frame.aiming);
      for (const unit of frame.allies) putActor(unit,'ally',dt,frame.keys,frame.player,detail);
      for (const unit of frame.enemies) putActor(unit,'enemy',dt,frame.keys,frame.player,detail);
      for (const unit of frame.vehicles) putActor(unit,'vehicle',dt,frame.keys,frame.player,detail);
      drawFallen(frame.fallen||[]);
      for(const [unit,asset] of actors)if(asset.seen!==frameNumber){
        removeActor(asset);
        actors.delete(unit);
      }
      approach.ring.visible=phase==='approach';
      extraction.group.visible=phase!=='training'&&phase!=='zombie';
      if(phase==='training')showPracticeArea();
      if(frame.factory)syncZombieScenery(frame,actor);
      const canExtract=phase==='extract'||frame.completed;
      extraction.ring.material=models.material(canExtract?0x8fe8d1:0x657c73,{unlit:true});
      if(beaconLens)beaconLens.emissiveIntensity=canExtract?2.5:.12;
      // 远征：桥外观跟随真实修桥状态，目标圈跟随模式层给出的目标。
      if(layout.props){
        showBridge(!!frame.bridgeRepaired);
        extraction.group.visible=true;
        approach.ring.visible=false;
      }
      syncPickups(frame);
      projectiles.render(frame,assets,projectileHeight,dt);
      const cssWidth=hud.clientWidth||hud.width,cssHeight=hud.clientHeight||hud.height;
      const width=Math.round(cssWidth*resolution),height=Math.round(cssHeight*resolution);
      if(width!==bufferWidth||height!==bufferHeight){
        bufferWidth=width;bufferHeight=height;
        renderer.setSize(width,height,false)
      }
      contacts.instanceMatrix.needsUpdate=true;
      renderer.render(scene,camera);
      measuredWork+=performance.now()-workStart;
      initialized=true;
    }

    const defenses=new Map();
    let factoryModel;
    function syncZombieScenery(frame,actor){
      if(!factoryModel){
        const root=cloneAsset('zombie-factory');
        root.scale.setScalar(.94);
        root.position.set(frame.factory.x*SCALE,0,frame.factory.y*SCALE);
        const {min,max}=new T.Box3().setFromObject(root);
        factoryModel={root,height:max.y,shape:BattleCollision.shape({
          x:(min.x+max.x)/(2*SCALE),y:(min.z+max.z)/(2*SCALE),
          footprint:{w:(max.x-min.x)/SCALE,h:(max.z-min.z)/SCALE}
        })};
        prepareFade(factoryModel);
        terrain.add(root);
      }
      fadeObstruction(factoryModel,hidesActor(factoryModel.shape,factoryModel.height,actor));
      for(const piece of frame.defenses){
        let view=defenses.get(piece.id);
        const visible=Math.hypot(piece.x-actor.x,piece.y-actor.y)<740;
        if(!visible){if(view)view.root.visible=false;continue}
        const kind=piece.breached?'breach':piece.level===0?'trench':piece.level>=2?'wall':'fence';
        if(!view||view.kind!==kind){
          if(view)terrain.remove(view.root);
          const root=kind==='fence'?models.group():cloneAsset(kind==='trench'?'trench-straight':'frontline-'+kind);
          if(kind==='fence'){
            for(const x of [-1.08,0,1.08])models.box(root,0x666955,x,.31,0,.062,.62,.078);
            for(const y of [.20,.48])models.box(root,0x747963,0,y,0,2.4,.025,.026);
            models.batch(root,false);
          }
          terrain.add(root);
          view={root,kind};
          defenses.set(piece.id,view)
        }
        view.root.visible=true;
        view.root.position.set(piece.x*SCALE,kind==='trench'?.193:0,piece.y*SCALE);
        view.root.scale.set(piece.length*SCALE/(kind==='trench'?3.6:2.4),kind==='trench'?.44:1,piece.level>=3?1.28:1);
        view.root.rotation.y=-piece.angle;
      }
    }

    function removeActor(asset){
      if(asset.mixer){asset.mixer.stopAllAction();asset.mixer.uncacheRoot(asset.mixer.getRoot())}
      scene.remove(asset.root);
      asset.root.traverse(node=>{if(node.isSkinnedMesh)node.skeleton.dispose()});
    }

    function drawFallen(bodies) {
      if(!bodies.length&&!fallen.size)return;
      const current=new Set(bodies);
      for(const [body,view] of fallen)if(!current.has(body)){
        removeActor(view);fallen.delete(body);
      }
      for(const body of bodies){
        const [slide,lift,tilt,fold]=InfantryDeath.pose(body.kind,body.age);
        const travel=Math.min(body.range,slide);
        const px=(body.x+Math.cos(body.angle)*travel)*SCALE;
        const pz=(body.y+Math.sin(body.angle)*travel)*SCALE;
        const floor=footLevel(px,pz);
        actorBounds.center.set(px,floor+.55,pz);
        actorBounds.radius=2.4;
        let view=fallen.get(body);
        if(!frustum.intersectsSphere(actorBounds)){
          if(view)view.root.visible=false;
          continue
        }
        if(!view){
          const side=body.role==='enemy'?'enemy':'ally';
          const troop=TROOPS.includes(body.unit.type)?body.unit.type:'rifle';
          const undead=body.unit.zombie;
          const zombieKind=body.unit.zombieKind||(body.unit.titan?'titan':body.unit.large?'brute':'walker');
          const zombieKey=assets['zombie-'+zombieKind]?'zombie-'+zombieKind:'zombie-walker';
          const key=undead?zombieKey:'soldier-'+side+'-'+troop;
          const asset=rigAsset(key,false,balancedInfantry&&!undead);
          const root=models.group();root.add(asset.root);scene.add(root);
          const fragments=body.scatter?Array.from({length:6},(_,i)=>
            models.box(root,side==='enemy'?(i%2?0x685648:0x84745b):(i%2?0x5d6f4e:0x748065),
              0,0,0,.15+i%3*.09,.12,.12+i%2*.10)):[];
          view={root,asset,fragments};
          fallen.set(body,view)
        }
        const {root,asset,fragments}=view;
        root.visible=true;root.position.set(px,floor,pz);
        const burst=body.scatter&&body.age>=InfantryDeath.burstAt;
        asset.root.visible=!burst;
        if(!burst&&asset.motion?.death(body.kind,body.age)){
          asset.root.rotation.y=-body.angle;
        }else if(!burst){
          asset.root.position.y=lift;
          asset.root.rotation.set(0,-body.angle,0);
          asset.root.rotateZ(-tilt*Math.PI/180);
          const bend=fold*Math.PI/180;
          for(const arm of asset.arms||[])pose(arm,swing,-bend*.86);
          for(const {leg,shin} of asset.legs||[]){pose(leg,swing,bend*.55);pose(shin,swing,-bend)}
          pose(asset.torso,swing,bend*.27);
        }
        fragments.forEach((fragment,i)=>{
          fragment.visible=burst;
          if(!burst)return;
          const data=InfantryDeath.fragment(body.age,i,body.angle);
          fragment.position.set(data.x*SCALE,data.height+.07,data.y*SCALE);
          fragment.rotation.set(data.rotation,data.rotation*.66,-data.rotation*.32)
        });
      }
    }

    function project(unit, height = 0) {
      const elevation=actors.get(unit)?.root.position.y||0;
      const p=tmp.set(unit.x*SCALE,elevation+height,unit.y*SCALE).project(camera);
      return { x:(p.x+1)*hud.width/2,y:(1-p.y)*hud.height/2,visible:p.z<=1&&p.z>=-1 };
    }

    function aim(mouse, from, canSee) {
      if (!initialized) return null;
      let best=null, threshold=19;
      for (const {unit,asset} of pickable) {
        if (unit.dead) continue;
        const mark=project(unit,asset.pickHeight);
        const distance=Math.hypot(mark.x-mouse.x,(mark.y-mouse.y)*.68);
        if (mark.visible&&distance<threshold&&canSee(from,unit)) { best=unit; threshold=distance; }
      }
      if (best) return { x:best.x,y:best.y,entity:best };
      pointer.set(2*mouse.x/hud.width-1,1-2*mouse.y/hud.height);
      ray.setFromCamera(pointer,camera);
      if (!ray.ray.intersectPlane(ground,target)) return null;
      return {x:target.x/SCALE,y:target.z/SCALE};
    }

    function dispose() {
      if (disposed) return;
      disposed=true;
      canvas.removeEventListener('webglcontextlost',handleLoss);
      canvas.remove();
      hud.classList.remove('preview-hud');
      projectiles.dispose();
      for(const {root,mixer,npc} of expeditionProps.values()){
        for(const target of [mixer,npc?.mixer]){
          if(!target)continue;
          target.stopAllAction();
          target.uncacheRoot(root);
        }
      }
      expeditionProps.clear();
      streaming?.dispose();
      streaming=null;
      for(const asset of actors.values())removeActor(asset);
      actors.clear();
      for(const view of fallen.values())removeActor(view);
      fallen.clear();
      renderer.dispose();
      models.dispose();
      for (const resource of extra) resource.dispose();
      release();
    }

    document.body.insertBefore(canvas,hud);
    hud.classList.add('preview-hud');
    if(layout.streaming) streaming=createChunkStreaming();
    return {
      render, aim, project, dispose, pitch:()=>PITCH[view],
      actorTop,coverTop,
      assetStatus:()=>Object.keys(assets),
      streamStats:()=>streaming?.stats()||null,
      streamChunks:()=>streaming?.groups()||[],
      streamVisited:()=>streaming?.visited()||[],
      streamCovers:()=>streaming?.covers()||[],
      debugScene:()=>scene,
      debugTerrain:()=>terrain,
      debugClips:name=>assets[name]?.animations?.map(clip=>clip.name)||null,
      inspectMotion:unit=>{
        const view=actors.get(unit);
        return view?{asset:view.assetKey||null,detailed:!!view.detailed,pose:view.playing||null,weapon:view.weaponType||null,equipmentVisual:view.equipmentVisual||null,weaponMeshes:view.weapon?(()=>{let n=0;view.weapon.traverse(o=>{if(o.isMesh)n++});return n})():0,elevation:view.root.position.y,
          feet:view.motion?.feet(),heading:view.heading,height:view.visualHeight,size:view.visualSize,
          weaponForward:view.weapon&&new T.Vector3(1,0,0).transformDirection(view.weapon.matrixWorld).toArray(),
          wheels:view.wheels?.map(wheel=>wheel?.quaternion.toArray())}:null
      },
      drawStats:()=>({
        views:actors.size,visible:[...actors.values()].filter(asset=>asset.root.visible).length,
        fallen:[...fallen.values()].filter(view=>view.root.visible).length,
        fragmented:[...fallen.values()].filter(view=>view.root.visible&&!view.asset.root.visible).length,
        structures:[...obstacles.values()].map(entry=>entry.active).filter(view=>view?.root.visible&&view.stage!=='intact').map(view=>view.stage),
        triangles:renderer.info.render.triangles,calls:renderer.info.render.calls,
        resolution:[canvas.width,canvas.height],
        tunnels:portals.length,beacon:extraction.group.visible&&!!beaconLens,
        pickups:[...ephemeral].map(([item,view])=>({type:item.type,x:item.x,y:item.y,asset:view.asset})),
        ...(streaming?{streaming:streaming.stats()}:{}),
        ...(layout.props?{expeditionProps:[...expeditionProps].map(([id,v])=>({id,asset:v.asset,idleSeconds:(v.npc?.mixer??v.mixer)?.time??null,...(v.farRoot?{lod:v.farActive?"far":"near"}:{})}))}:{}),
      }),
      resume:()=>{lastFrame=measuredFrom=measuredFrames=0},
      toggleCamera:()=>{view=1-view;return PITCH[view];},
    };
  }

  global.CampaignPreview3D = Object.freeze({ preload, loadAssets, openSurface, create });
})(globalThis);
