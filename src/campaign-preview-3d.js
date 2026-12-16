(function (global) {
  'use strict';
  const SCALE = SceneScale.worldUnit;
  const PITCH = [47, 63];
  const TROOPS=['rifle','mg','sniper','engineer'];
  const WEAPONS=['rifle','shotgun','lmg','sniper','rpg','stinger'];
  const GEAR={mg:'lmg',sniper:'sniper',engineer:'rpg'};
  const VEHICLES={
    'civil-sedan':{scale:.4,wheels:4,pickHeight:.66},'civil-humvee':{scale:.4,wheels:4,pickHeight:.72},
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
    'civil-sedan':['expedition-civil-sedan.js','ExpeditionCivilSedanGLB'],
    'civil-humvee':['expedition-civil-humvee.js','ExpeditionCivilHumveeGLB'],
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
  const CABINET_ASSET='expedition-factory-utility-cabinet';
  const BASE_WORKBENCH_ASSET='expedition-base-workbench-ex-p01';
  const WETLAND_DECK='expedition-wetland-ex-wt01', WETLAND_STONES='expedition-wetland-ex-wt01-stones';
  const EXPEDITION_MODELS=[WETLAND_DECK,WETLAND_STONES,CABINET_ASSET,BASE_WORKBENCH_ASSET,'expedition-terrain','expedition-bridge-intact','expedition-bridge-gap',
    'expedition-crate','expedition-base','expedition-store','expedition-arch','expedition-board',
    'expedition-factory','expedition-kiosk','expedition-workbench','expedition-stall',
    'expedition-counter','expedition-marker','expedition-return-marker','expedition-reeds','expedition-b02','expedition-b03',
    'expedition-b06','expedition-b07','expedition-police','expedition-truck','expedition-cityshop',
    'expedition-cityoffice','expedition-citytower','expedition-npc','expedition-infected',
    'expedition-npc-resident','expedition-npc-patrol','expedition-npc-clerk',
    'expedition-parking-bay','expedition-debris-chunk','expedition-trail-shelter','expedition-community-greenhouse','expedition-water-tower',
    'expedition-yard-service-truck','expedition-yard-service-truck-far','expedition-orchard-tree','expedition-orchard-tree-far'];
  const HY_DISTRICTS=['hy-town','hy-city','hy-factory','hy-outpost','hy-homestead'];
  const HY_SITE=['hy-site','hy-repairs'];
  const AIRFIELD_MODELS=['f35','su35','hangar','maintenance','barracks','service','tower','radome','dish','mast','fuel','aircraft','cargo','wall','guard-tower','gatehouse']
    .map(key=>'expedition-airfield-'+key);
  const EXPEDITION_IDLE_MODELS=new Set(['expedition-npc','expedition-npc-resident','expedition-npc-patrol','expedition-npc-clerk','expedition-infected']);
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
    const selected=mode==='expedition' && global.ExpeditionRoster?.current.asset;
    const names=[
      ...(selected?[selected]:[]),
      'cm34',...additionalVehicles,...BUILDINGS,...DAMAGE_MODELS,'road-barrier',
      ...(mode==='preview'?['hstv','t90m','border-outpost-terrain']:[]),
      'd01-straight','d01-entry',
      ...(mode!=='preview'?['trench-straight','trench-entry','fixed-turret']:[]),
      ...(isTraining?['training-target']:[]),
      ...(mode==='zombie'?['zombie-walker','zombie-runner','zombie-brute','zombie-titan','zombie-factory','frontline-wall','frontline-breach']:[]),
      ...(mode==='expedition'?['civil-sedan','civil-humvee','apache',...HY_SITE,...HY_DISTRICTS,'hy-shelter',...AIRFIELD_MODELS,...EXPEDITION_MODELS,...NATURE_MODELS,...EXTRA_MODELS,...expeditionGear().map(e=>e.asset),'soldier-ally-tactical-hy3d','expedition-police-hy3d','expedition-humvee-hy3d',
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
    const libraryReady=loadAssets([...new Set(names)],progress,{allowVehicleFallback:true,selectedActor:selected||null});
    const roadReady=mode==='expedition'?Promise.resolve().then(()=>global.ExpeditionMode?.prepareRoads?.()):null;
    return Promise.all([libraryReady,roadReady]).then(([library])=>{
      if(selected&&!library.assets[selected])throw Error('出战角色模型未就绪，请重新选择或重试。');
      if(mode==='expedition'&&!library.assets['expedition-terrain'])throw Error('远征地形未就绪，请重试。');
      return library;
    });
  }

  async function loadAssets(names,progress,{allowVehicleFallback=false,selectedActor=null}={}){
    names=[...new Set([...names,...names.map(name=>detailedModels[name]).filter(Boolean)])];
    const isDetail=name=>name.endsWith('-hy3d')&&Object.hasOwn(sidecars,name);
    const isExpedition=name=>EXPEDITION_MODELS.includes(name);
    const isEquipment=name=>expeditionGear().some(e=>e.asset===name);
    const optional=name=>HY_DISTRICTS.includes(name)||HY_SITE.includes(name)||PROP_MODELS.includes(name)||isDetail(name)||AIRFIELD_MODELS.includes(name)||isExpedition(name)||isEquipment(name)||NATURE_MODELS.includes(name)||EXTRA_MODELS.includes(name)||allowVehicleFallback&&Object.hasOwn(sidecars,name);
    const runtime=cached('runtime',()=>loadVendor('three-preview.js',()=>global.PreviewThree));
    const pack=cached('pack',()=>loadVendor('campaign-preview-assets.js',()=>global.PreviewAssetData));
    // 只有请求了远征模型时才加载远征包，避免拖慢战役与样板的首帧。
    const expeditionPack=names.some(isExpedition)
      ?cached('expedition-pack',()=>loadVendor('expedition-assets.js',()=>global[EXPEDITION_KEY],20000),25000).catch(()=>Object.create(null))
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
      if(name.startsWith('avatar-')){
        encoded=await loadSidecar(['expedition-'+name+'.js','ExpeditionAvatar_'+name.slice(7)],18000);
      }else if(PROP_MODELS.includes(name)){
        const props=await cached('prop-pack',()=>loadSidecar(['campaign-preview-props.js','PreviewSceneProps'],5500),6000);
        encoded=props[name];
      }else if(isEquipment(name)){
        encoded=(await cached('expedition-equipment-pack',()=>loadVendor('expedition-equipment-assets.js',()=>global.PreviewExpeditionEquipmentData,8000),9000))[name];
      }else if(name===WETLAND_DECK){
        encoded=await loadSidecar(['expedition-wetland-deck.js','PreviewExpeditionWetlandDeck'],5500);
      }else if(name===WETLAND_STONES){
        encoded=await loadSidecar(['expedition-wetland-stones.js','PreviewExpeditionWetlandStones'],5500);
      }else if(name===BASE_WORKBENCH_ASSET){
        encoded=await loadSidecar(['expedition-base-workbench-ex-p01.js','PreviewExpeditionBaseWorkbenchEX01'],5500);
      }else if(name===CABINET_ASSET){
        encoded=await loadSidecar(['expedition-cabinet-asset.js','PreviewExpeditionCabinetData']);
      }else if(name==='hy-shelter'||HY_DISTRICTS.includes(name)){
        encoded=await loadSidecar(['expedition-'+name+'.js','ExpeditionHY_'+name.slice(3)],18000);
      }else if(HY_SITE.includes(name)){
        encoded=(await cached('hy-site-pack',()=>loadVendor('expedition-airfield-hy.js',()=>global.ExpeditionAirfieldHY,18000),19000))[name];
      }else if(name==='expedition-airfield-f35'||name==='expedition-airfield-su35'){
        encoded=(await cached('hy-aircraft-pack',()=>loadVendor('expedition-hy-aircraft.js',()=>global.ExpeditionHYAircraft,5500),6500))[name];
      }else if(AIRFIELD_MODELS.includes(name)){
        encoded=(await cached('expedition-airfield-pack',()=>loadVendor('expedition-airfield-assets.js',()=>global.PreviewExpeditionAirfieldData,5500),6500))[name];
      }else if(isExpedition(name)){
        const hy3d=hy3dActorPack&&HY3D_ACTOR_MODELS.includes(name)?await hy3dActorPack:null;
        const hy3dBuilding=hy3dBuildingPack&&HY3D_BUILDING_MODELS.includes(name)?await hy3dBuildingPack:null;
        encoded=(hy3d&&hy3d[name])??(hy3dBuilding&&hy3dBuilding[name])??(expeditionPack?(await expeditionPack)[name]:undefined);
      }else if(NATURE_MODELS.includes(name)){
        encoded=(await cached('nature-pack',()=>loadVendor('expedition-nature-assets.js',()=>global[NATURE_KEY],12000),15000))[name];
      }else if(EXTRA_MODELS.includes(name)){
        encoded=(await cached('extra-pack',()=>loadVendor('expedition-extra-assets.js',()=>global[EXTRA_KEY],9000),12000))[name];
      }else encoded=name.startsWith('d01-')?
        (await cached('trench-d01',()=>loadVendor('campaign-preview-trench-d01.js',()=>global.PreviewTrenchD01)))[name]:
        sidecars[name]?await loadSidecar(sidecars[name],name===selectedActor?18000:optional(name)?5500:undefined):data[name];
      if(!encoded)throw new Error('模型不存在');
      const asset=await loader.parseAsync(decodeBytes(encoded).buffer,'');
      if(!asset.scene)throw new Error('模型场景为空');
      asset.scene.animations=asset.animations;
      return NATURE_MODELS.includes(name)||EXTRA_MODELS.includes(name)?normalizeNatureAsset(T,asset.scene):asset.scene;
    },(HY_DISTRICTS.includes(name)||HY_SITE.includes(name)||isExpedition(name))?24000:name===selectedActor?20000:optional(name)?6500:undefined).finally(()=>progress?.(++settled,names.length))));
    const failed=names.filter((name,index)=>results[index].status==='rejected'&&!optional(name));
    if(failed.length){
      const labels=failed.map(name=>modelLabels[name]||(name.startsWith('avatar-')?'出战角色':name.startsWith('soldier')?'步兵模型':name.startsWith('weapon')?'武器模型':name.startsWith('projectile')?'弹体模型':'建筑模型'));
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
    // Auto allocates the sampling budget to native pixels. Explicit quality presets keep MSAA.
    const aa=(global.GameSettings?.get('renderQuality')||'auto')!=='auto';
    const context=canvas.getContext('webgl2',{antialias:aa,alpha:false});
    return context?{canvas,context,release:()=>context.getExtension('WEBGL_lose_context')?.loseContext()}:null;
  }

  function create(hud, layout, {assets,ground:groundImage}, onUnavailable, surface) {
    const T=global.PreviewThree,{canvas,context,release}=surface;
    // 远征 NPC 的巡游：位置由 ExpeditionMode.stepNpcs 推进，这里只负责把模型摆到对应坐标、
    // 朝向行进方向，并在 Idle 与移动动画之间按权重过渡。移动片段与播放速率来自模式层的档案，
    // 居民 / 巡警 / 店员只有 Run，就放慢播放当成快走；感染者有真正的 Walk。
    function makeNpcActor(id,name,root,source){
      root.userData.expeditionNpc={id,asset:name};
      const profile=global.ExpeditionMode?.npcProfile?.(name);
      const idle=source.animations?.find(clip=>clip.name==='Idle')||null;
      const move=profile?(source.animations?.find(clip=>clip.name===profile.clip)||source.animations?.find(clip=>clip.name===(profile.clip==='Walk'?'Run':'Walk'))||null):null;
      const mixer=idle?new T.AnimationMixer(root):null;
      const idleAction=mixer&&idle?mixer.clipAction(idle):null;
      const moveAction=mixer&&move?mixer.clipAction(move):null;
      if(idleAction)idleAction.setEffectiveWeight(1).play();
      if(moveAction){moveAction.timeScale=profile.rate;moveAction.setEffectiveWeight(0);moveAction.play()}
      return {id,asset:name,root,mixer,idleAction,moveAction,blend:0};
    }
    // The humanoid and Hunyuan rigs face +Z. The legacy walker and unknown rigs retain +X.
    const npcForwardZ=new Set(['EX-N01_Rig','EX-UN01_Rig','EX-UN02_Rig','Expedition_Neutral_Humanoid','Z01_Hunyuan_walker']);
    function syncNpcActor(actor,dt){
      const npc=global.ExpeditionMode?.npcAt?.(actor.id);
      if(!npc)return;
      if(npc.converted&&actor.asset!==npc.asset){
        const source=assets[npc.asset], parent=actor.root.parent;
        if(source&&parent){
          const replacement=cloneAsset(npc.asset);
          replacement.position.copy(actor.root.position);
          replacement.scale.copy(actor.root.scale);
          replacement.quaternion.copy(actor.root.quaternion);
          actor.mixer?.stopAllAction();
          actor.mixer?.uncacheRoot(actor.root);
          actor.root.removeFromParent();
          parent.add(replacement);
          Object.assign(actor,makeNpcActor(actor.id,npc.asset,replacement,source));
        }
      }
      actor.root.visible=!npc.dead;
      if(npc.dead)return;
      actor.root.rotation.x=(npc.impact||0)*.85-(npc.attackWindup>0?.045:0);
      actor.root.position.x=npc.x*SCALE;
      actor.root.position.z=npc.y*SCALE;
      actor.root.rotation.y=(npcForwardZ.has(actor.root.children[0]?.name)?Math.PI/2:0)-npc.angle;
      if(actor.mixer){
        // 0.25 s 左右的过渡，避免起步 / 停下时动作硬切。
        actor.blend=Math.max(0,Math.min(1,actor.blend+(npc.moving?dt*4:-dt*4)));
        actor.idleAction?.setEffectiveWeight(1-actor.blend);
        actor.moveAction?.setEffectiveWeight(actor.blend);
        actor.mixer.update(dt);
      }
    }
    const renderer = new T.WebGLRenderer({canvas,context,antialias:context.getContextAttributes()?.antialias,alpha:false});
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
    // The key light must also face the subject when shadow maps are disabled.
    lights.position.set(-17,24,14);
    lights.castShadow=true;
    lights.shadow.mapSize.set(768,768);
    lights.shadow.autoUpdate=false;
    Object.assign(lights.shadow.camera,{left:-21,right:21,top:21,bottom:-21,near:1,far:65});
    lights.shadow.camera.updateProjectionMatrix();
    lights.shadow.bias=-.0004;
    lights.shadow.normalBias=.045;
    scene.add(new T.HemisphereLight(0xf0f4ff, 0x918672, 1.32), lights, lights.target);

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
    let followX = 0, followZ = 0, followFloor=0,streetZoom=0;
    let bufferWidth=0,bufferHeight=0,lastShadow=0;
    const nativeScale=Math.min(window.devicePixelRatio||1,1.25);
    const maxResolution=(global.GameSettings?.qualityMultiplier()??1)*nativeScale;
    let resolution=software?Math.min(.58,maxResolution):maxResolution;
    let measuredFrom=0,measuredFrames=0,measuredWork=0,slowIntervals=0;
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
    roadMap.name='Battlefield road';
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
        // 多材质 GLB 将地面与河岸拆成同名组下的两个子网格。只给土地区域铺图。
        const groundPart=object.parent?.name==='BattlefieldGround'&&object.material?.name==='Expedition | ground';
        const roadPart=object.material?.name==='Expedition | road'||object.material?.name==='Expedition | detour';
        if(groundPart||roadPart){
          // 原地面 UV 已重复 2.6 次，而路面没有 UV。使用米制投影，接缝两侧保持连续。
          const geo=own(object.geometry.clone()),pos=geo.attributes.position;
          const uv=new T.Float32BufferAttribute(new Float32Array(pos.count*2),2);
          for(let i=0;i<pos.count;i++){
            const x=pos.getX(i),z=pos.getZ(i);
            if(roadPart)uv.setXY(i,x/3.8,z/3.8);
            else uv.setXY(i,x*SceneScale.metre/(layout.level.w*SCALE),1-z*SceneScale.metre/(layout.level.h*SCALE));
          }
          geo.setAttribute('uv',uv);object.geometry=geo;
          // 源地面法线朝下，保留 GLB 的双面设置，不修改共享的原始模型和战役材质。
          const material=own((groundPart?fieldMaterial:object.name==='Expedition_Road'?roadSurface:roadShoulder).clone());
          material.side=object.material.side;
          material.name=object.material.name;
          object.material=material;
        }else if(object.name==='BattlefieldGround')object.material=fieldMaterial;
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
    // Share immutable GLB buffers. Streamed batches release only their own instance attributes.
    const streetMaterials=new Map();
    function scannedRoad(id){
      if(streetMaterials.has(id))return streetMaterials.get(id);
      const road=assets['hy-'+id]?.getObjectByName(({town:'TownRoad',city:'CityRoad',factory:'WorksRoad'})[id]);
      if(!road?.material.map)return null;
      const map=own(road.material.map.clone());
      map.wrapS=1002;map.wrapT=1001;map.needsUpdate=true;
      const mat=own(new T.MeshStandardMaterial({map,roughness:.93,side:2}));
      mat.name='scanned-road:'+id;
      streetMaterials.set(id,mat);
      return mat;
    }
    function streetscape(parent,id,release){
      const kit=assets['hy-'+id],buffers=new Map();
      function put(name,x,y,z,angle=0,sx=1,sy=sx,sz=sx){
        const src=kit?.getObjectByName(name);
        if(!src?.isMesh)return;
        if(!buffers.has(src))buffers.set(src,[]);
        const f=SceneScale.metre;
        const m=new T.Matrix4().makeRotationY(angle).scale(new T.Vector3(sx*f,sy*f,sz*f));
        m.setPosition(x*SCALE,z,y*SCALE);buffers.get(src).push(m);
      }
      function flush(){
        for(const [src,matrices] of buffers){
          const batch=new T.InstancedMesh(src.geometry,src.material,matrices.length);
          matrices.forEach((m,i)=>batch.setMatrixAt(i,m));
          batch.name='streetscape:'+id+':'+src.name;
          batch.receiveShadow=true;batch.castShadow=true;
          parent.add(batch);release(batch);
        }
        buffers.clear();
      }
      return {put,flush};
    }
    function streetDetail(parent,release){
      const pos=[],rgb=[],index=[];
      function slab(x,y,z,w,d,height,color,angle=0){
        const base=pos.length/3,co=Math.cos(angle),si=Math.sin(angle);
        for(const k of [0,1])for(const j of [-1,1])for(const i of [-1,1]){
          const u=w*i*.5,v=d*j*.5;
          pos.push((x+u*co-v*si)*SCALE,z+k*height,(y+u*si+v*co)*SCALE);
          rgb.push(...color);
        }
        for(const q of [4,6,5,5,6,7,0,4,1,4,5,1,2,3,6,6,3,7,0,2,4,2,6,4,1,5,3,3,5,7])index.push(base+q);
      }
      function flush(){
        if(!pos.length)return;
        const geo=new T.BufferGeometry();release(geo);
        geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
        geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
        geo.setIndex(index);geo.computeVertexNormals();
        if(!streetMaterials.has('concrete'))streetMaterials.set('concrete',own(new T.MeshStandardMaterial({roughness:1,vertexColors:true,side:2})));
        const mesh=new T.Mesh(geo,streetMaterials.get('concrete'));
        mesh.name='district-footways';mesh.receiveShadow=true;parent.add(mesh);
      }
      return {slab,flush};
    }
    // 核心镇的庭院跨越多个街坊。只更新可见实例列表，保留原网格及贴图。
    const villageBatches=[];
    function cullVillage(px,pz){
      for(const {batch,mid,instances} of villageBatches){
        let near=0,far=0,changed=false,changedMid=false;
        for(const item of instances){
          if(!frustum.intersectsBox(item.bounds)){item.slot=null;continue;}
          const r=item.far?6.8:8.1;
          item.far=!!mid&&((item.x-px)**2+(item.z-pz)**2>r*r);
          const slot=item.far?-(++far):near++;
          if(slot===item.slot)continue;
          if(item.far){mid.setMatrixAt(-slot-1,item.matrix);changedMid=true;}
          else{batch.setMatrixAt(slot,item.matrix);changed=true;}
          item.slot=slot;
        }
        batch.count=near;batch.visible=near>0;
        if(changed)batch.instanceMatrix.needsUpdate=true;
        if(mid){mid.count=far;mid.visible=far>0;if(changedMid)mid.instanceMatrix.needsUpdate=true;}
      }
    }
    function villageLots(){
      const courtyards=new T.Group();courtyards.name='village-plots';terrain.add(courtyards);
      const {put,flush}=streetscape(courtyards,'town',own);
      const kerb=streetDetail(terrain,own);
      const surface=scannedRoad('town');
      const positions=[],uv=[],ix=[];
      function lane(x,y,w,d,top){
        const across=w>d,L=Math.max(w,d),W=Math.min(w,d),i=positions.length/3;
        for(const a of [-1,1])for(const b of [-1,1]){
          positions.push((x+(across?a:b)*w*.5)*SCALE,top,(y+(across?b:a)*d*.5)*SCALE);
          uv.push((a+1)*L/(2*W*5.6),.5+b*.285);
        }
        ix.push(i,i+1,i+2,i+1,i+3,i+2);
        for(const s of [-1,1])for(let t=-L/2+6;t<L/2-3;t+=12){
          const px=x+(across?t:s*(W/2+.35)),py=y+(across?s*(W/2+.35):t);
          if((!across&&[231,488,760,937,962,1249].some(q=>Math.abs(py-q)<39))||
            (across&&[944,1910].some(q=>Math.abs(px-q)<32))||(!across&&Math.abs(py-1300)<35))continue;
          kerb.slab(px,py,.006,across?11.8:1.75,across?1.75:11.8,top+.029,Math.round((t+L/2)/12)%4===0?[.57,.265,.085]:[.59,.545,.452]);
        }
      }
      // Orchard and garden streets run between real-size house rows.
      lane(1431,231,990,67,.044);lane(1431,1249,990,67,.044);
      for(const x of [941,1911]){
        lane(x,349,50,271,.033);lane(x,1100,50,329,.033);
      }
      lane(1386,760,1074,66,.084);lane(1428,488,956,48,.036);
      lane(949,615,43,264,.031);lane(1908,614,42,265,.031);
      lane(1142,962,427,36,.036);lane(939,875,35,188,.031);
      lane(1910,865,37,176,.031);lane(1720,937,389,32,.036);
      for(const x of [996,1816])for(let j=-4;j<=4;j++)
        kerb.slab(x,760+j*5.75,.086,12,2.8,.004,[.74,.712,.63]);
      const g=own(new T.BufferGeometry());
      g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      g.setIndex(ix);g.computeVertexNormals();
      const paving=new T.Mesh(g,surface);paving.name='scanned-road:town';paving.receiveShadow=true;terrain.add(paving);
      // Fit the square around the existing stalls. Leave the player entrance and main road open.
      for(const [x,y,sx,sz] of [[1226,699,2.46,.97],[1463,698,2.61,.96],[1360,820,1.53,1.04],[1630,696,1.07,.91]])
        put('TownSquare',x,y,.015,0,sx,.058,sz);
      for(const [x,y,scale] of [[1110,688,.73],[1400,684,.74],[1570,689,.74],[1713,683,.95],[1118,385,.73],[1303,415,.68],[1492,433,.68],[1729,394,.73],[974,915,.68],[1285,897,.73],[1710,1024,.68],[1893,1053,.68]])
        put('Orchard',x,y,.011,x*.17,scale*.86);
      for(const [x,y,rot,s] of [[1041,448,0,.94],[1355,447,0,.82],[1686,610,1.57,.56],[1817,916,0,.78],[1236,892,1.57,1.03],[1105,287,0,1.2],[1282,286,0,.84],[1555,278,0,.85],[1698,282,0,1.07],[1504,1093,0,.75],[1755,450,.1,.81],[1212,908,0,.85]])
        put('KitchenGarden',x,y,.012,rot,s);
      for(const [x,y] of [[1034,681],[1458,685],[1661,684],[1776,686],[1052,540],[1259,534],[1432,534],[1629,527],[1068,915],[1525,1010],[1629,926],[1733,912],[1287,983]])
        put('VillageHedge',x,y,.008,0,1.03,.76,.85);
      for(const [x,y] of [[996,975],[1176,842],[1115,546],[1583,829],[1687,529],[1162,434]])put('VillageCrates',x,y,.011,.02,.65);
      put('MarketAwning',1361,703,.013,.01,.75);
      put('VillageShed',1846,616,.005,0,.88);put('VillageShed',1240,1142,.005,0,.85);
      put('PatchWall',972,610,.003,0,.75);put('PatchWall',1872,620,.003,0,.91);
      put('OrchardCorner',1265,847,.01,0,.95);put('OrchardCorner',1518,405,.01,0,.79);
      for(const item of layout.props){
        const m=districtWorld.DISTRICT_PARTS[partFor(item)];
        if(!m||!item.id.startsWith('village-'))continue;
        const w=m.w*15,d=m.d*15,dir=item.y>760?-1:1;
        put('TownPlot',item.x,item.y,.011,0,(w+32)/90,.033,(d+30)/60);
        if(item.y<190||item.y>1300){
          const y=item.y+dir*(d*.5+9);
          put('VillageHedge',item.x-w*.32,y,.011,0,.78,.69,.69);
          put('KitchenGarden',item.x+w*.28,item.y-dir*(d*.5+7),.011,0,.62,.72,.58);
          put('Orchard',item.x+w*.44,y,.014,item.x*.09,.6);
          kerb.slab(item.x,y,.009,w+12,16,.015,[.394,.358,.288]);
        }
        kerb.slab(item.x,item.y+dir*(d*.5+7),.016,20,13,.013,[.454,.392,.307]);
      }
      kerb.flush();flush();
      registerVillageBatches(courtyards);
    }
    function registerVillageBatches(group){
      for(const batch of group.children.slice()){
        if(!batch.isInstancedMesh)continue;
        const key=batch.name.split(':').pop();
        const proxy=assets['hy-outpost']?.getObjectByName(key+'Mid');
        const mid=proxy&&batch.name.startsWith('streetscape:town:')?
          own(new T.InstancedMesh(proxy.geometry,batch.material,batch.count)):null;
        batch.geometry.computeBoundingBox();
        // The list changes every frame. Its aggregate sphere must not be frozen to the first subset.
        batch.frustumCulled=false;
        if(mid){
          mid.name=batch.name+':mid';mid.frustumCulled=false;
          mid.receiveShadow=batch.receiveShadow;mid.castShadow=batch.castShadow;group.add(mid);
        }
        const instances=Array.from({length:batch.count},(_,slot)=>{
          const matrix=new T.Matrix4();batch.getMatrixAt(slot,matrix);
          const bounds=batch.geometry.boundingBox.clone().applyMatrix4(matrix).expandByScalar(.18);
          return {matrix,bounds,slot,far:false,x:matrix.elements[12],z:matrix.elements[14]};
        });
        villageBatches.push({batch,mid,instances});
      }
    }

    const districtViews=new Map();
    const districtWorld=global.ExpeditionWorld;
    const partFor=item=>item.part||districtWorld?.DISTRICT_ANCHORS?.[item.id];
    function districtModel(item,sceneryOnly=false) {
      const part=partFor(item), info=districtWorld?.DISTRICT_PARTS?.[part];
      if(!info)return null;
      const source=assets[info.pack],skin=source?.getObjectByName(part),trim=source?.getObjectByName(part+'Trim');
      const root=new T.Group(),fit=item.part?(item.scale||1):1;
      if(skin?.isMesh&&skin.material.map&&trim?.isMesh){
        root.name='district:'+item.id+':'+part;
        root.add(skin.clone(),trim.clone());
        const repair=part==='TownHall'&&assets['hy-outpost']?.getObjectByName('HallRepair');
        if(repair)root.add(repair.clone());
      }else{
        // Legacy prefabs remain the normal fallback, including slots with their own scale.
        if(!assets[info.fallback])return null;
        const old=cloneProp(info.fallback);old.scale.setScalar(1);old.position.set(0,0,0);old.updateMatrixWorld(true);
        const box=new T.Box3().setFromObject(old);
        const size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3());
        old.scale.set(info.w/size.x,info.h/size.y,info.d/size.z);
        old.position.set(-center.x*old.scale.x,-box.min.y*old.scale.y,-center.z*old.scale.z);
        root.add(old);root.name='district-fallback:'+item.id;
      }
      root.scale.setScalar(SceneScale.metre*fit);
      root.rotation.y=-(item.angle||0);
      // 远景与活动区共用源网格，不注册交互、淡出或碰撞，也不克隆材质。
      if(sceneryOnly){
        root.name='horizon-'+root.name;
        root.traverse(n=>{if(n.isMesh)n.receiveShadow=true;});
        return root;
      }
      const entry={root,district:true,height:info.h*SceneScale.metre*fit,
        shape:BattleCollision.shape({x:item.x,y:item.y,footprint:{w:info.w*15*fit,h:info.d*15*fit},r:0,angle:item.angle||0,type:'building'})};
      entry.fadeMaterials=[];
      root.traverse(n=>{
        if(!n.isMesh)return;
        n.castShadow=true;n.receiveShadow=true;
        n.material=n.material.clone();entry.fadeMaterials.push(n.material);
      });
      districtViews.set(item.id,entry);
      return root;
    }
    function retireDistrict(id){
      const entry=districtViews.get(id);if(!entry)return;
      for(const material of entry.fadeMaterials)material.dispose();
      districtViews.delete(id);
    }
    function townStreets(){
      if(!assets['hy-town'])return;

      // Blend the new village into the fixed core without replacing the river or the quest road.
      const meadow=assets['hy-site']?.getObjectByName('hyMeadow');
      if(meadow?.material.map){
        const verts=[],uv=[],rgba=[],ix=[];
        for(let j=0;j<=48;j++)for(let i=0;i<=56;i++){
          const x=810+i*21,y=4+j*31;
          verts.push(x*SCALE,.006,y*SCALE);
          uv.push(x/226+y/684,y/125-x/658);
          const k=j*57+i;
          const opacity=Math.min(1,i/6,(56-i)/6,j/5,(48-j)/6)*Math.min(1,Math.max(0,(Math.abs(y-760)-27)/36));
          rgba.push(.91,.95,.85,.86*opacity);
          if(i&&j)ix.push(k-58,k-1,k,k-58,k,k-57);
        }
        const mesh=own(new T.BufferGeometry());
        mesh.setAttribute('position',new T.Float32BufferAttribute(verts,3));
        mesh.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
        mesh.setAttribute('color',new T.Float32BufferAttribute(rgba,4));
        mesh.setIndex(ix);mesh.computeVertexNormals();
        const map=own(meadow.material.map.clone());map.wrapS=map.wrapT=1002;map.needsUpdate=true;
        const m=own(new T.MeshStandardMaterial({map,vertexColors:true,transparent:true,depthWrite:false,roughness:1}));
        const turf=new T.Mesh(mesh,m);turf.receiveShadow=true;turf.name='district-ground:TownMeadow';terrain.add(turf);
      }
      const native=assets['hy-repairs'];
      if(native){
        const mat=own(new T.MeshStandardMaterial({vertexColors:true,roughness:1,side:2}));
        const grow=new T.Group();grow.name='village-foliage';terrain.add(grow);
        const rows=[[1119,431],[1304,317],[1493,318],[1721,294],[1857,289],[1107,536],[1466,536],[1681,532],[1874,436],[914,564],[922,392],[1498,1071],[968,965],[1244,1109],[1384,915],[1758,1110],[1010,920],[912,904],[1740,933],[1350,893],[1586,907]];
        for(const [name,count,scale] of [['tree',1,.71],['shrub',3,.69],['tuft',5,.85]]){
          const src=native.getObjectByName('native_'+name);if(!src?.isMesh)continue;
          // Limit frustum work to nearby lots rather than drawing every tree in town.
          for(const west of [true,false])for(const north of [true,false]){
          const localRows=rows.filter(([x,y])=>(x<1400)===west&&(y<760)===north);
          if(!localRows.length)continue;
          const batch=new T.InstancedMesh(src.geometry,mat,localRows.length*count);
          let n=0;
          for(const [x,y] of localRows)for(let i=0;i<count;i++){
            const r=i*2.39+x*.12,offset=name==='tree'?0:6+i*2;
            const t=scale*(.86+.19*Math.cos(x+y+3*i))*SceneScale.metre;
            const a=new T.Matrix4().makeRotationY(r).scale(new T.Vector3(t,t,t));
            a.setPosition((x+Math.cos(r)*offset)*SCALE,.005,(y+Math.sin(r)*offset)*SCALE);batch.setMatrixAt(n++,a);
          }
          batch.name='district-plant:'+name;batch.castShadow=name==='tree';batch.receiveShadow=true;grow.add(own(batch));
          }
        }
        registerVillageBatches(grow);
      }
      villageLots();
      const beds=new T.Group();terrain.add(beds);
      const source=assets['hy-town'].getObjectByName('TownGarden');
      if(source)for(const [x,y] of [[1020,270],[1190,270],[1370,270],[1030,1152],[1210,1166],[1630,270]]){
        const bed=source.clone();bed.position.set(x*SCALE,.028,y*SCALE);bed.scale.set(.84,.24,.63);
        bed.name='district-ground:TownGarden';bed.receiveShadow=true;beds.add(bed);
      }
    }
    if(layout.props)townStreets();

    // Reuse the town atlas for the captured walls. Only the new fixtures need a separate GLB.
    const outpost=assets['hy-outpost'],townKit=assets['hy-town'];
    function stationModel(item){
      const id=item.id;
      if(id==='depot-kiosk'){
        const canopy=outpost?.getObjectByName('DepotCanopy');
        if(!canopy)return null;
        const terminal=cloneProp(item.asset);
        const roof=canopy.clone();
        roof.castShadow=roof.receiveShadow=true;
        terminal.add(roof);
        return terminal;
      }
      const piece=id==='stall'?'MarketRoof':id==='base-shell'?'RelayTrim':id==='base-arch'?'LanePortal':
        (id==='base-board'||id==='dismantle-board'||id==='village-board')?'FieldBoard':null;
      if(!piece)return null;
      const fixture=outpost?.getObjectByName(piece);
      const group=new T.Group();
      group.name='station:'+id;
      if(id==='base-shell'){
        const shell=townKit?.getObjectByName('TownHome');
        if(!shell?.material?.map||!fixture)return null;
        const skin=shell.clone();
        skin.geometry.computeBoundingBox();
        const size=skin.geometry.boundingBox.getSize(new T.Vector3());
        skin.scale.set(4.56/size.x,3.70/size.y,4.42/size.z);
        group.add(skin);
      }
      if(fixture)group.add(fixture.clone());
      else if(id==='base-arch'){
        // Optional art can fail offline. Preserve the actual new lane clearance in that case.
        group.name='station-fallback:base-arch';
        for(const side of [-1,1]){
          models.box(group,0x65655a,side*4.01,.54,0,.62,1.08,.66);
          models.box(group,0x35534b,side*4.01,1.91,0,.36,1.66,.37);
          models.box(group,0xf4af47,side*4.01,2.82,0,.28,.16,.28);
        }
      }else return null;
      group.traverse(o=>{if(o.isMesh){o.receiveShadow=true;o.castShadow=true;}});
      if(id==='base-shell'){
        const entry={root:group,district:true,height:3.7*SceneScale.metre,fadeMaterials:[],
          shape:BattleCollision.shape({x:item.x,y:item.y,footprint:{w:4.56*15,h:4.42*15},r:0,angle:0,type:'building'})};
        for(const o of group.children){
          o.material=o.material.clone();entry.fadeMaterials.push(o.material);
        }
        districtViews.set(id,entry);
      }
      return group;
    }
    function stationTree(id,far){
      if(!/^base-orchard-[abde]$/.test(id))return null;
      const shell=outpost?.getObjectByName(far?'GroveTreeMid':'GroveTree');
      const tree=townKit?.getObjectByName('Orchard');
      if(!shell?.isMesh||!tree?.material.map)return null;
      const mesh=shell.clone();mesh.material=tree.material;
      mesh.castShadow=mesh.receiveShadow=true;
      // Keep the mesh below a group so static batching cannot detach felled-tree animations.
      const root=new T.Group();root.name='station:'+id;root.add(mesh);return root;
    }
    function stationYard(){
      const yard=new T.Group();yard.name='station:yard';terrain.add(yard);
      const {put,flush}=streetscape(yard,'town',own);
      const edging=streetDetail(yard,own);
      for(const [x,y,a,k] of [[298,641,0,.92],[254,683,1.57,.84],[449,646,0,.91],[562,690,1.57,.94],[254,890,0,.89],[334,882,0,.77],[571,852,1.57,.84]]){
        put('VillageHedge',x,y,.004,a,k,.59,.69);
      }
      flush();registerVillageBatches(yard);
      // Contiguous clipped motor court. UVs are in world metres; each slab shares the same grain.
      const apron=[],tex=[],faces=[];
      const paving=roadMap;
      const surfaceMix=own(new T.MeshStandardMaterial({map:paving,roughness:.95,color:0xf1e5ce,side:2}));
      surfaceMix.name='station:gravel';
      surfaceMix.color.multiplyScalar(1.15);
      function pad(x,y,w,d,cut){
        const i=apron.length/3,a=w*.5,b=d*.5;
        for(const [dx,dy] of [[-a+cut,-b],[-a,-b+cut],[-a,b-cut],[-a+cut,b],[a-cut,b],[a,b-cut],[a,-b+cut],[a-cut,-b]]){
          apron.push((x+dx)*SCALE,.019,(y+dy)*SCALE);tex.push((x+dx)/72,(y+dy)/72);
        }
        for(let j=1;j<7;j++)faces.push(i,i+j,i+j+1);
      }
      pad(339,717,227,158,22);pad(285,844,224,96,22);pad(516,810,104,72,13);
      const apronGeo=own(new T.BufferGeometry());
      apronGeo.setAttribute('position',new T.Float32BufferAttribute(apron,3));
      apronGeo.setAttribute('uv',new T.Float32BufferAttribute(tex,2));apronGeo.setIndex(faces);apronGeo.computeVertexNormals();
      const hardstand=new T.Mesh(apronGeo,surfaceMix);hardstand.name='station:motor-court';hardstand.receiveShadow=true;yard.add(hardstand);
      // Inset service steps and expansion joints, outside vehicle and interaction clearances.
      for(const [cx,cy,w,d] of [[300,718,74,33],[392,677,46,33],[318,808,51,31],[510,819,49,31],[430,716,35,14],[546,805,35,14]]){
        for(let i=0;i<4;i++)for(let j=0;j<2;j++){
          const c=.435+.016*((i+2*j)%3);
          edging.slab(cx+(i-1.5)*w/4,cy+(j-.5)*d/2,.019,w/4-.21,d/2-.22,.014,[c,c*.96,c*.84]);
        }
      }
      for(const [x,y,w,d] of [[246,737,1,93],[365,675,1,51],[396,697,55,1],[293,868,105,1],[190,790,1,37]]){
        edging.slab(x,y,.022,w,d,.003,[.85,.75,.46]);
      }
      const stone=[.41,.398,.328],paint=[.86,.65,.26],steel=[.079,.094,.092];
      // Road edges, in world coordinates. Taper independently past the two boards.
      const lane=[[313,751,769],[334,735,787],[392,727,796],[444,722,805],
        [462,706,812],[478,706,812],[519,712,801],[557,720,799],[620,731,796],
        [688,731,793],[770,731,789],[849,727,793]];
      for(const s of [-1,1]){
        const y=760+60.15*s;
        for(let i=0;i<6;i++){
          const x=450+i*8;
          edging.slab(x,y,.022,7.85,5.9,.045,i%2?paint:stone);
        }
        for(let j=0;j<6;j++)edging.slab(471,760+s*(48+j*.81),.061,10,.39,.005,steel);
        const side=s<0?1:2;
        for(let j=2;j<lane.length-1;j++){
          const a=lane[j-1],b=lane[j],dx=b[0]-a[0],dy=b[side]-a[side];
          const length=Math.hypot(dx,dy),n=Math.ceil(length/16);
          for(let k=0;k<n;k++){
            const t=(k+.5)/n;
            edging.slab(a[0]+dx*t,a[side]+dy*t-s*4,.059,length/n-2,.78,.004,stone,Math.atan2(dy,dx));
          }
        }
      }
      for(const [x,y,w] of [[300,731,59],[392,684,33],[318,813,32],[510,826,32]]){
        edging.slab(x,y,.022,w,3,.021,steel);
        for(let i=0;i<w-1;i+=1.35)edging.slab(x-w/2+.9+i,y,.044,.44,2.96,.006,stone);
      }
      edging.flush();
      const surface=scannedRoad('town');
      if(!surface)return;
      const pos=[],uv=[],idx=[];
      for(const [x,north,south] of lane){
        const offset=pos.length/3;
        for(const y of [north,south]){
          pos.push(x*SCALE,.057,y*SCALE);
          uv.push((x-849)/291,.5+(y-760)/100);
        }
        if(offset)idx.push(offset-2,offset-1,offset,offset-1,offset+1,offset);
      }
      const g=own(new T.BufferGeometry());
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
      const street=new T.Mesh(g,surface);street.name='station:road';street.receiveShadow=true;yard.add(street);
    }
    if(layout.props)stationYard();
    const homeView=layout.streaming && global.ExpeditionBase ?
      global.ExpeditionBaseView.create(T,terrain,assets['hy-homestead'],own,fadeObstruction,hidesActor) : null;

    function makeLodger(row){
      const key=assets[row.asset]?row.asset:'expedition-npc-resident';
      return makeNpcActor('lodger-'+row.id,key,cloneAsset(key),assets[key]);
    }
    const lodgers=homeView&&global.ExpeditionLife?.view(T,terrain,makeLodger,'G',SCALE);
    const expeditionProps=new Map();
    const restoredFelled=new Set(layout.props?(global.ExpeditionMode?.felled?.()||[]):[]);
    // 载具位点不再摆静态道具：游戏层会按 layout.vehicles 生成可驾驶载具 actor。
    // 已砍倒 / 被载具撞毁的核心道具（果园树）不走这里跳过：下方每帧的 felled 循环
    // 会让它们倒下、沉地并留下树桩，观感比直接消失好。
    const vehiclePropIds=new Set((layout.vehicles||[]).map(site=>site.id));
    for(const item of layout.props||[]){
      if(vehiclePropIds.has(item.id))continue;
      const name=(item.id==='workbench'||item.id==='dismantle-bench')&&item.asset==='expedition-workbench'&&assets[BASE_WORKBENCH_ASSET]
        ?BASE_WORKBENCH_ASSET:(item.asset==='expedition-npc'&&assets['expedition-npc-resident']?'expedition-npc-resident':item.asset);
      const source=assets[name];
      if(!source&&item.id!=='base-arch')continue;
      // NPCs need their skinned hierarchy and idle mixer; static props use the
      // same per-material batching path as campaign props so the expedition
      // does not spend hundreds of draw calls on separate Blender primitives.
      const site=districtModel(item);
      const root=site||stationTree(item.id,false)||stationModel(item)||(EXPEDITION_IDLE_MODELS.has(name)?cloneAsset(name):cloneProp(name));
      // Authored in metres; the shared scene unit is SceneScale.metre per metre.
      // `scale` keeps proportions uniform, `lift` drops models whose origin is above the feet.
      const unit=SceneScale.metre*(item.scale||1);
      if(!site)root.scale.setScalar(unit);
      const lift=name!==item.asset?0:(item.lift||0);
      root.position.set(item.x*SCALE,-lift*unit,item.y*SCALE);
      root.rotation.y=-(item.angle||0);
      terrain.add(root);
      const npc=EXPEDITION_IDLE_MODELS.has(name)?makeNpcActor(item.id,name,root,source):null;
      const idle=EXPEDITION_IDLE_MODELS.has(name)?source.animations?.find(clip=>clip.name==='Idle'):null;
      const mixer=npc?null:(idle?new T.AnimationMixer(root):null);
      if(mixer)mixer.clipAction(idle).play();
      const farRoot=stationTree(item.id,true)||(item.farAsset&&assets[item.farAsset]?cloneProp(item.farAsset):null);
      if(farRoot){
        farRoot.scale.copy(root.scale);farRoot.position.copy(root.position);farRoot.rotation.copy(root.rotation);
        farRoot.visible=false;terrain.add(farRoot);
      }
      // Trees already felled in the loaded save start at the end pose.
      expeditionProps.set(item.id,{id:item.id,root,asset:name,mixer,npc,farRoot,farActive:false,baseY:root.position.y,fall:restoredFelled.has(item.id)?1:0});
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
    // The fixed core GLB is not part of outsideCore streaming. Read just
    // the bounded western spur chunks for this one core overlay and its
    // decorative scatter mask. Never filter layout.props or layout.covers.
    const coreSpurWorld=layout.streaming?global.ExpeditionWorld:null;
    const coreSpurSeed=Number.isFinite(layout.seed)?layout.seed:coreSpurWorld?.CORE_SEED;
    const coreSpurBlocks=[];
    if(coreSpurWorld?.roadConnectionsReady?.(coreSpurSeed)===true){
      for(let cy=2;cy<=4;cy++)for(let cx=0;cx<=2;cx++){
        const roads=coreSpurWorld.roadConnectionsForChunk(coreSpurSeed,cx,cy)
          .filter(r=>r.networkRole==='base-spur'&&r.kind==='settlement-connector');
        if(roads.length)coreSpurBlocks.push({cx,cy,roads});
      }
    }
    const coreSpurMask=(x,y)=>coreSpurBlocks.some(({roads})=>roads.some(r=>
      coreSpurWorld.segmentDistance(x,y,r)<r.width*.5+16));
    const scatter=layout.props&&assets['hy-repairs']?new Map():null;
    const foliageRoutes=[[layout.road,49],[layout.flank,20],[layout.bypass,44]];
    const scatterCount=Math.min(480,Math.round(120*layout.level.w*layout.level.h/(1500*1120)));
    const scatterCovers=layout.covers||[];
    for (let i=0;i<scatterCount;i++) {
      const dx=(i*719+27)%(layout.level.w-10), dz=(i*491+109)%(layout.level.h-10);
      const px=dx*SCALE, pz=dz*SCALE;
      if(coreSpurMask(dx,dz))continue;
      if (scatterCovers.some(p=>Math.hypot(dx-p.x,dz-p.y)<p.r+10)) continue;
      if (layout.river&&dx>layout.river.x0-24&&dx<layout.river.x1+24&&dz<layout.river.y1+24) continue;
      if(trenchCuts.some(t=>px>=t.x0-.55&&px<=t.x1+.55&&pz>=t.z0-.55&&pz<=t.z1+.55))continue;
      if (foliageRoutes.some(([route,radius])=>route.some((point,index)=>
        index>0&&nearSegment(dx,dz,route[index-1],point,radius)))) continue;
      if(scatter){
        if((dx>169&&dx<454&&dz>635&&dz<899)||(dx>455&&dx<574&&dz>706&&dz<850))continue;
        const kind=i%5===0?'shrub':'tuft';
        const src=assets['hy-repairs'].getObjectByName('native_'+kind);
        if(src?.isMesh){
          if(!scatter.has(src))scatter.set(src,[]);
          const t=SceneScale.metre*(kind==='tuft'?.8+i%7*.08:.54+i%7*.043);
          const matrix=new T.Matrix4().makeRotationY(i*2.39996).scale(new T.Vector3(t,t,t));
          matrix.setPosition(px,.004,pz);scatter.get(src).push(matrix);
          continue;
        }
      }
      const patch=(i%5)*.046;
      models.ball(terrain, i%3 ? 0x66694b : 0x8b8264,px,.04,pz,.09+patch,.04+patch*.3,.13+patch).rotation.y=i;
      if (i%5===0) {
        models.cylinder(terrain, 0x605e45,px,.2,pz,.046,.38,.046);
        models.ball(terrain, 0x596447,px,.41,pz,.27,.21,.236);
      }
    }

    if(scatter?.size){
      const plants=new T.Group();plants.name='station:groundcover';terrain.add(plants);
      const material=own(new T.MeshStandardMaterial({vertexColors:true,roughness:1,side:2}));
      for(const [source,matrices] of scatter){
        const batch=own(new T.InstancedMesh(source.geometry,material,matrices.length));
        matrices.forEach((m,j)=>batch.setMatrixAt(j,m));
        batch.name='meadow:'+source.name;batch.receiveShadow=true;plants.add(batch);
      }
      registerVillageBatches(plants);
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
        const opacity=hides ? (object.district ? .058 : .27) : 1;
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
          if(name==='soldier-ally-tactical-hy3d'&&mat.map&&mat.isMeshStandardMaterial){
              // Lift the dark fabric midtones without affecting other actors' source textures.
              if(!texturedMaterials.has(mat)){
                const copy=own(mat.clone());copy.color.multiplyScalar(1.38);
                texturedMaterials.set(mat,copy);
              }
              node.material=texturedMaterials.get(mat);
            }else if(finish&&node.geometry.attributes.uv&&mat.isMeshStandardMaterial){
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
      if(layout.official&&vehicle)return asset?.authoredChassis&&asset.visualHeight?asset.visualHeight:1.44;
      if(layout.official&&!asset?.visualHeight)return 1.43;
      return asset?.visualHeight??SceneScale.metre*(vehicle?SceneScale.height[unit.type]:SceneScale.infantry)
    }
    function fitExpeditionAircraft(asset) {
      // Fit the airframe uniformly; scaling the rotor hierarchy per-axis
      // distorts the helicopter and turns a rotating disc into an oval.
      const model=asset.root;
      if(!model.getObjectByName('Hull_Mesh'))asset.rotors?.[0]?.scale.multiplyScalar(.72);
      model.updateMatrixWorld(true);
      const bounds=new T.Box3().setFromObject(model,true);
      const size=bounds.getSize(new T.Vector3());
      const hullMesh=model.getObjectByName('Hull_Mesh');
      const hullBounds=new T.Box3();
      if(hullMesh)hullBounds.setFromObject(hullMesh,true);
      else for(const part of model.children){
        if(!asset.rotors?.includes(part))hullBounds.expandByObject(part,true);
      }
      const hullSize=hullBounds.getSize(new T.Vector3());
      if (![hullSize.x,size.y].every(n=>Number.isFinite(n)&&n>0))return asset;
      const limitX=SceneScale.hull('apache').w*SCALE;
      const limitY=SceneScale.metre*SceneScale.height.apache;
      // Shared visual allowance keeps parked silhouettes clear at the two fixed bays.
      const fit=.84*Math.min(limitX/hullSize.x,limitY/size.y);
      const root=models.group();
      model.scale.multiplyScalar(fit);
      model.position.y-=bounds.min.y*fit;
      root.add(model);
      asset.root=root;
      asset.visualHeight=size.y*fit;
      asset.visualSize=[size.x*fit,asset.visualHeight,size.z*fit];
      asset.pickHeight=asset.visualHeight*.60;
      return asset;
    }
    function fitVehicle(asset,key,modelKey){
      if(!layout.official&&key==='apache')return fitExpeditionAircraft(asset);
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
      // One rest-pose metre scale for regular infantry across campaign, preview and expedition.
      const size=restSize(root,key);
      const height=SceneScale.infantry*SceneScale.metre;
      root.scale.multiplyScalar(height/size.y);
      return height;
    }
    function rigAsset(key, vehicle, detailed=false) {
      // A missing optional patrol mesh must not send the entire expedition to 2D.
      // Prefer the existing offline patrol car; keep a painted shell if both visuals fail.
      const patrolFallback=vehicle&&key==='police'&&!detailed&&!assets[key];
      if(vehicle&&!assets[key]&&(key==='civil-sedan'||key==='civil-humvee'||(patrolFallback&&!assets['expedition-police']))){
        const r=models.group(), paint=patrolFallback?0xd8e2e8:key==='civil-sedan'?0x668a9e:0xad8257;
        models.box(r,paint,0,.31,0,1.85,.5,.88);
        models.box(r,paint,.02,.62,0,1.05,.43,.74);
        if(patrolFallback){
          models.box(r,0x1555aa,.02,.875,-.128,.13,.09,.25);
          models.box(r,0xd32f39,.02,.875,.128,.13,.09,.25);
        }
        for(const x of [-.57,.57])for(const z of [-.45,.45])models.ball(r,0x282727,x,.20,z,.22,.20,.12);
        return fitVehicle({root:r,pickHeight:.58,wheels:[],detailed:false},key,key+'-neutral-fallback');
      }
      // The primary Expedition preload can omit the legacy Humvee; its optional
      // higher-detail sidecar must always have the existing 3D Humvee fallback.
      if(vehicle&&key==='humvee'&&!assets.humvee&&!assets[detailedModels.humvee]){
        const simple=models.humvee();
        simple.root.traverse(node=>{
          node.userData.rest=node.quaternion.clone();
          if(node.isMesh){node.castShadow=true;node.receiveShadow=true;}
        });
        return fitVehicle({...simple,detailed:false},key,'humvee-fallback');
      }
      if(vehicle&&!assets[key]&&Object.hasOwn(sidecars,key)){
        const simplified=key==='apache'?models.apache():models.tracked(key);
        simplified.root.traverse(node=>{
          node.userData.rest=node.quaternion.clone();
          if(node.isMesh){node.castShadow=true;node.receiveShadow=true}
        });
        return fitVehicle(simplified,key,key+'-fallback');
      }
      const source=patrolFallback?'expedition-police':detailed&&!key.startsWith('avatar-')?detailedModels[key]:key;
      const model=cloneAsset(source);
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
        const motion=global.InfantryAnimation.make(T,model,assets[source].animations);
        const visualHeight=fitInfantry(root,source);
        return {root,model,motion,mixer:motion.mixer,pickHeight:visualHeight*.64,
          visualHeight,socket:joint('WeaponSocket'),detailed};
      }
      const visualHeight=fitInfantry(model,key);
      return {root:model,pickHeight:visualHeight*.64,visualHeight,phase:0,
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
      if(!districtWorld.districtRoadEnabled(cx,cy,axis))return null;
      if (!road) return null;
      const continues=(x,y)=>chunkHasRoads(x,y)&&districtWorld.districtRoadEnabled(x,y,axis);
      const trimStart = axis === 'x' ? !continues(cx - 1, cy) : !continues(cx, cy - 1);
      const trimEnd = axis === 'x' ? !continues(cx + 1, cy) : !continues(cx, cy + 1);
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
          for (const member of world.settlementMembersForChunk(streamSeed,cx+dx,cy+dy)) list.push(member);
        }
        if(padCache.size>=512)padCache.delete(padCache.keys().next().value);
        padCache.set(key, list);
      }
      return padCache.get(key);
    }
    // 地面高度（游戏单位）：道路压成平整路基，建筑与物资箱落位处压出地基，其余按地貌起伏。
    // Local terrain envelopes baked from the HY surface. Grid coordinates in the GLB
    // provide the height source for actors, vehicles, streamed ground and planted meshes.
    const hySite=assets['hy-site'], hyKit=assets['hy-repairs'];
    const hyPart=name=>hySite?.getObjectByName(name)||hyKit?.getObjectByName(name);
    const hyZones=hySite?[
      ['hyRidge',-512,-2816,1024,-2048,288,144],
      ['hyRidge',1024,-2816,2304,-2048,288,144,true],
      ['hyValley',-1024,-256,0,256,240,144],
      ['hyBluff',-1024,-2048,-256,-1280,144,144],
      ['hyBluff',-1024,-1280,-256,-512,144,144,true],
    ].map(([name,x0,y0,x1,y1,w,h,flip])=>({name,x0,y0,x1,y1,w,h,flip,mesh:hyPart(name)}))
      .filter(zone=>zone.mesh?.geometry?.attributes.position.count===(zone.w+1)*(zone.h+1)):[];
    const hyZoneAt=(x,y)=>hyZones.find(t=>x>=t.x0&&x<t.x1&&y>=t.y0&&y<t.y1);
    function hyWeight(t,x,y) {
      let d=Math.min(x-t.x0,t.x1-x,y-t.y0,t.y1-y);
      if(t.name==='hyRidge')d=Math.min(d,-2198-y);
      if(t.name==='hyBluff')d=Math.min(d,-373-x);
      if(t.name==='hyValley')d=Math.min(d,Math.max(-360-x,y+103));
      return smooth01(d/80);
    }
    function hyElevation(t,x,y) {
      const u=(x-t.x0)/(t.x1-t.x0)*t.w, raw=(y-t.y0)/(t.y1-t.y0)*t.h;
      const v=t.flip?t.h-raw:raw;
      const ix=Math.min(Math.floor(u),t.w-1),iy=Math.min(Math.floor(v),t.h-1);
      const a=iy*(t.w+1)+ix, b=a+t.w+1, h=t.mesh.geometry.attributes.position;
      const dx=u-ix, dy=v-iy;
      return (1-dy)*((1-dx)*h.getY(a)+dx*h.getY(a+1))+dy*((1-dx)*h.getY(b)+dx*h.getY(b+1));
    }
    const builtDistricts=layout.streaming?global.ExpeditionWorld.OUTER_REGIONS
      .filter(r=>['city','factory','rural'].includes(r.id)).map(r=>global.ExpeditionWorld.regionArea(r))
      .concat(global.ExpeditionWorld.townExtension(streamSeed).area):[];
    function groundHeightGame(gx,gz) {
      const natural=baseHeightGame(gx,gz), zone=hyZoneAt(gx,gz);
      for(const b of builtDistricts){
        const edge=Math.min(gx-b.x0,b.x1-gx,gz-b.y0,b.y1-gz);
        if(edge>-84)return natural+(5-natural)*smooth01((edge+84)/84);
      }
      if(!zone)return natural;
      const weight=hyWeight(zone,gx,gz);
      return natural+(4+hyElevation(zone,gx,gz)*15-natural)*weight;
    }

    function baseHeightGame(gx, gz) {
      const world = global.ExpeditionWorld;
      const grade = world.airfieldGrade(gx,gz);
      if (grade>=1) { lastRoadDistance=Infinity; return 4-world.airfieldCanalDepth(gx,gz); }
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
        if(member.waterCompatible)continue;
        const d = Math.hypot(gx - member.x, gz - member.y) - member.radius;
        if (d < 46) padFactor = Math.min(padFactor, smooth01((d - 6) / 40));
      }
      let natural = (base + relief * padFactor)*(1-grade)+4*grade;
      for(const m of memberPadsNear(point.cx,point.cy)){
        // Type-v4 pads grade only measured building footprints; ordinary roads and old regions stay unchanged.
        const typed=m.region?.startsWith('os4:')&&m.cover&&m.box.w*m.box.h>=2600;
        if(!partFor(m)&&!typed)continue;
        const angle=typed?m.angle||0:0, ca=Math.cos(angle), sa=Math.sin(angle), dx=gx-m.x,dz=gz-m.y;
        const edge=Math.max(Math.abs(dx*ca+dz*sa)-m.box.w*.5,Math.abs(-dx*sa+dz*ca)-m.box.h*.5);
        if(edge<24)natural+=(m.z-natural)*(1-smooth01((edge-7)/17));
      }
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

    // Site-specific fit for the verified default wetland. Never supplies floor without a live mesh.
    const wetlandDeckSite=Object.freeze({seed:20261205,cx:8,cy:11,x:2184,y:2848});
    let wetlandDeckFloor=null;
    const dynamicWetDecks=new Map();
    function footLevel(x,z){
      if (layout.streaming) {
        const ground=streamHeightAtGame(x / SCALE, z / SCALE);
        let level=ground;
        const deckTop=(cx,cz,h,a)=>{
          const dx=x-cx,dz=z-cz;if(Math.abs(dx)>2||Math.abs(dz)>2)return;
          const c=Math.cos(a),s=Math.sin(a),u=(s*dx-c*dz)/SceneScale.metre,v=(-c*dx-s*dz)/SceneScale.metre;
          let top=null;
          if(v>=-2.425&&v<-.975&&Math.abs(u)<=.78)top=.35*(v+2.425)/1.45;
          if(v>=-.975&&v<=.975&&Math.abs(u)<=1.3)top=.35;
          if(top!==null)level=Math.max(level,h+top*SceneScale.metre);
        };
        if(wetlandDeckFloor)deckTop(wetlandDeckSite.x*SCALE,wetlandDeckSite.y*SCALE,wetlandDeckFloor.y,0);
        for(const d of dynamicWetDecks.values())deckTop(d.x,d.z,d.y,d.angle);
        return level;
      }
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
      const cabinetGuide = global.ExpeditionCabinetSite;
      const cabinetSlots = assets[CABINET_ASSET] && cabinetGuide
        ? cabinetGuide.shortlist(world, seed, groundMeshHeight) : [];
      const coreX = layout.level.w, coreY = layout.level.h;
      let villages = global.ExpeditionVillageRegistry?.create(seed, world, global.BattleCollision, assets);
      let protectResume = true;
      const groups = new Map();
      const dataCache = new Map();
      const visited = new Set();
      const cacheLimit = 32;
      const frontierGeometries = [];
      const frontierMeshes = [];
      const stats = { loaded: 0, unloaded: 0, peakActive: 0, peakCached: 0, peakVisited: 0, rebuilds: 0, current: null, lastKey: null,
        outposts: 0, hotspots: 0, regions: {}, biomes: {}, regionMembers: 0, missingAssets: [] };
      let lastCovers = null;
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
            if (material) {
                material.map=texture; material.needsUpdate=true;
                for(const [key,mat] of hyMaterials)if(key.endsWith(material.uuid)){
                  mat.map=texture;mat.needsUpdate=true;
                }
              }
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
        } else if (kind.startsWith('airfield-')) {
          ctx.fillStyle='#e6e6e1'; ctx.fillRect(0,0,256,256);
          speckle(3100,['rgba(8,8,8,.24)','rgba(255,255,255,.40)','rgba(83,76,62,.22)'],.55,2.9);
          speckle(50,['rgba(72,68,60,.10)','rgba(123,119,111,.13)'],4,20);
          if (kind==='airfield-apron'||kind==='airfield-bridge') {
            band(0,3,'rgba(71,67,60,.42)');
            ctx.fillStyle='rgba(68,66,62,.31)'; ctx.fillRect(0,0,256,3);
          }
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
        map.wrapS = kind.startsWith('airfield-') ? T.RepeatWrapping : 1001; map.wrapT = T.RepeatWrapping;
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
      const ambient = new Map(), ambientPlans = new Map();
      const wildlife = global.ExpeditionWildlife?.create({
        seed, world, activationRadius:1, generatedAreasForChunk:({cx,cy})=>world.settlementsNear(seed,(cx+.5)*world.CHUNK_SIZE,(cy+.5)*world.CHUNK_SIZE,world.CHUNK_SIZE*.6).map(site=>site.area),
        fixedAreas:[],
        isWalkable:({x,y})=>{const p=world.chunkOf(x,y);return !!outsideCore(world.chunkBounds(p.cx,p.cy));}
      });
      const wildAssets={scavenger:'expedition-npc-resident',patrol:'expedition-npc-patrol',infected:'expedition-infected'};
      function removeAmbient(id) {
        const e=ambient.get(id);if(!e)return;
        terrain.remove(e.root);
        for(const actor of e.actors){actor.mixer?.stopAllAction();actor.mixer?.uncacheRoot(actor.mixer.getRoot());}
        global.ExpeditionMode?.unmountWildNpc?.(id);
        ambient.delete(id);
      }
      function syncAmbient(dt, gx,gy, covers) {
        if(!wildlife)return;
        for(const [id,e] of ambient)if(!groups.has(e.chunk)||global.ExpeditionMode?.isNpcDefeated(id))removeAmbient(id);
        for(const key of ambientPlans.keys())if(!groups.has(key))ambientPlans.delete(key);
        const pending=[];
        for(const [key,r] of groups){
          if(!ambientPlans.has(key))ambientPlans.set(key,wildlife.planChunk(r.cx,r.cy));
          pending.push(...ambientPlans.get(key).map(n=>({...n,renderChunk:key})));
        }
        pending.sort((a,b)=>Math.hypot(a.x-gx,a.y-gy)-Math.hypot(b.x-gx,b.y-gy)||a.id.localeCompare(b.id));
        for(const n of pending){
          if(ambient.size>=12)break;
          if(ambient.has(n.id)||global.ExpeditionMode?.isNpcDefeated(n.id)||!assets[wildAssets[n.role]])continue;
          const overlaps=(c,margin)=>c.hp>0&&Math.hypot(c.x-n.x,c.y-n.y)<(c.r||12)+margin;
          if(covers.some(c=>overlaps(c,15)))continue;
          const root=new T.Group(), actors=[], bodies=[];
          const member={...n,asset:wildAssets[n.role],radius:11,coverRadius:11,cover:{w:.83,h:.60},scale:1,angle:0};
          placeRegionMember(root,root,member,bodies,[],actors);
          if(actors.length!==1)continue;
          for(const b of bodies)b.npc=n.id;
          global.ExpeditionMode?.mountWildNpc?.(member);
          terrain.add(root);
          ambient.set(n.id,{root,actors,bodies,chunk:n.renderChunk});
        }
        for(const e of ambient.values()){
          covers.push(...e.bodies);
          for(const actor of e.actors)syncNpcActor(actor,dt);
        }
        stats.ambientNpcs=ambient.size;
      }
      const missingAssets = new Set();

      function chunkData(cx, cy) {
        const key = world.chunkKey(cx, cy);
        if (dataCache.has(key)) return dataCache.get(key);
        const data = world.generateChunk(seed, cx, cy);
        dataCache.set(key, data);
        for (const candidate of dataCache.keys()) {
          if (dataCache.size <= cacheLimit) break;
          if (!groups.has(candidate)) dataCache.delete(candidate);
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
            let elevation=groundMeshHeight(gx,gy);
            if(nx===48&&nz===48){
              if((i===0||i===nx)&&j%2) elevation=(groundMeshHeight(gx,gy-(y1-y0)/nz)+groundMeshHeight(gx,gy+(y1-y0)/nz))*.5;
              if((j===0||j===nz)&&i%2) elevation=(groundMeshHeight(gx-(x1-x0)/nx,gy)+groundMeshHeight(gx+(x1-x0)/nx,gy))*.5;
            }
            positions.push(gx*SCALE,elevation,gy*SCALE);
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
        const vertices=geometry.getAttribute('position');
        return { mesh, geometry, sample(x,y){
          if(x<x0||x>x1||y<y0||y>y1)return null;
          const gx=(x-x0)*nx/(x1-x0),gy=(y-y0)*nz/(y1-y0);
          const i=Math.min(nx-1,Math.floor(gx)),j=Math.min(nz-1,Math.floor(gy));
          const idx=j*(nx+1)+i;
          return global.ExpeditionVehicleGround?.cellHeight(gx-i,gy-j,vertices.getY(idx),vertices.getY(idx+1),vertices.getY(idx+nx+1),vertices.getY(idx+nx+2))??null;
        }};
      }

      // A second UV set blends scanned albedo into the stock ground at the perimeter.
      const hyMaterials=new Map();
      function hyGround(ground,bounds,zone) {
        if(!hySite)return;
        const centerX=(bounds.x0+bounds.x1)/2,centerY=(bounds.y0+bounds.y1)/2;
        if(!zone&&(centerX<-1280||centerX>2560||centerY<-3072||centerY>512))return;
        const tile=zone?.mesh||hyPart('hyMeadow');
        if(!tile?.material.map)return;
        const pos=ground.geometry.attributes.position;
        const uvw=new Float32Array(3*pos.count), verge=new Float32Array(3*pos.count);
        let max=0;
        for(let i=0;i<pos.count;i++){
          const x=pos.getX(i)/SCALE,y=pos.getZ(i)/SCALE;
          let u,v,w;
          if(zone){
            u=(x-zone.x0)/(zone.x1-zone.x0);
            v=(y-zone.y0)/(zone.y1-zone.y0);if(zone.flip)v=1-v;
            w=hyWeight(zone,x,y);
          }else{
            u=x/259+y/684;
            v=y/114-x/417;
            w=.58*smooth01(Math.min(x+380,1950-x,y+2232,-1-y)/90);
          }
          // One continuous meadow sample on both sides of the biome border.
          const apron=smooth01(Math.min(x+1280,2560-x,y+3072,512-y)/255);
          const outside=x<0?smooth01(-x/96):0;
          const influence=apron*Math.max(outside,smooth01(-y/135));
          verge.set([x/259+y/684,y/114-x/417,influence],3*i);
          uvw.set([u,v,w],3*i);max=Math.max(max,w,influence);
        }
        if(max<.001)return;
        const key=tile.name+'-'+ground.mesh.material.uuid;
        if(!hyMaterials.has(key)){
          const mat=own(ground.mesh.material.clone());
          mat.name='HY ground '+tile.name;
          mat.customProgramCacheKey=()=> 'hy-airfield-01';
          mat.onBeforeCompile=shader=>{
            shader.uniforms.siteMap={value:tile.material.map};
            shader.uniforms.vergeMap={value:hyPart('hyMeadow')?.material.map||tile.material.map};
            shader.uniforms.siteField={value:zone?0:1};
            shader.vertexShader='attribute vec3 hyUv; attribute vec3 hyVerge; varying vec3 vSite; varying vec3 vVerge;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvSite=hyUv; vVerge=hyVerge;');
            shader.fragmentShader='uniform sampler2D siteMap; uniform sampler2D vergeMap; varying vec3 vVerge; uniform float siteField; varying vec3 vSite;\n'+shader.fragmentShader.replace('#include <color_fragment>',
              '#include <color_fragment>\nvec2 huv=mix(vSite.xy,abs(fract(vSite.xy*.5)*2.-1.)*.93+.035,siteField);vec3 hyCol=texture2D(siteMap,huv).rgb; vec2 vuv=abs(fract(vVerge.xy*.5)*2.-1.)*.93+.035; vec3 meadow=texture2D(vergeMap,vuv).rgb; vec3 soil=texture2D(vergeMap,abs(fract(vVerge.yx*2.87)*2.-1.)*.91+.044).rgb; meadow=meadow*vec3(.94,1.04,.93)*(.68+1.16*soil); diffuseColor.rgb=mix(diffuseColor.rgb,meadow,.83*vVerge.z); vec3 micro=clamp(diffuseColor.rgb,vec3(.026),vec3(.85));hyCol*=mix(vec3(.68)+1.27*micro,vec3(.66,.93,.63)+.84*micro,siteField); diffuseColor.rgb=mix(diffuseColor.rgb,hyCol,clamp(vSite.z,0.0,1.0));');
          };
          hyMaterials.set(key,mat);
        }
        ground.mesh.material=hyMaterials.get(key);
        ground.geometry.setAttribute('hyVerge',new T.Float32BufferAttribute(verge,3));
        ground.geometry.setAttribute('hyUv',new T.Float32BufferAttribute(uvw,3));
        ground.mesh.name='hy-ground:'+tile.name;
      }
      function hyArchitecture(member,parent,roof,x,y,z,unit){
        if(member.region?.startsWith('os4:'))return false;
        if(!hySite||!hyKit)return false;
        const kind=member.asset.replace('expedition-airfield-','');
        const seq=Number(member.id.split('-').at(-1))||0;
        const parts={
          hangar:['hyHangar'+'ABC'[seq%3],'linerArch'],maintenance:['hyMaintenance'],
          barracks:['hyQuarters'+'ABC'[seq%3],'linerQuarters'],
          service:[['hyOffice','hyDepot','hyWorkshop'][seq%3],'linerService'],
          radome:['hyRoundhouse','linerRound'],fuel:['hyReservoir','linerFuel'],
          gatehouse:['hyGate'],
        }[kind];
        if(!parts||!parts.every(k=>hyPart(k)))return false;
        for(const key of parts){
          const obj=hyPart(key).clone(true);
          obj.name='hy-part:'+member.id+':'+key;
          const trim=key.startsWith('liner');
          const lift=trim?0:roof?.065:kind==='gatehouse'?.245:.04;
          obj.position.set(x,y+lift*unit,z);
          obj.scale.setScalar(unit);
          obj.rotation.y=-(member.angle||0);
          obj.traverse(child=>{if(child.isMesh){child.castShadow=true;child.receiveShadow=true;}});
          (roof||parent).add(obj);
        }
        // Retain the playable shell under open roofs and the window frames on the gatehouse.
        return !roof&&kind!=='gatehouse';
      }
      // Ground fades into the unchanged core at the bridge landings. Keep roads and pickups above it.
      function hyLanding() {
        if(!hySite)return;
        const biome=world.biomeV2At(seed,5,-1);
        const mesh=gridMesh(0,2048,0,188,128,12,groundMaterialFor(biome),uvTileFor(biome),biome);
        const base=mesh.mesh.material;
        const m=own(base.clone());hyMaterials.set('landing-'+base.uuid,m);m.transparent=true;m.depthWrite=false;
        m.customProgramCacheKey=()=> 'hy-landing';
        m.onBeforeCompile=shader=>{
          shader.vertexShader='varying vec2 landingCoord;\n'+shader.vertexShader.replace('#include <begin_vertex>',
            '#include <begin_vertex>\nlandingCoord=position.xz/'+SCALE.toFixed(8)+';');
          shader.fragmentShader='varying vec2 landingCoord;\n'+shader.fragmentShader.replace('#include <color_fragment>',[
            '#include <color_fragment>',
            'float xx=landingCoord.x;float yy=landingCoord.y;',
            'float end=140.+17.*sin(xx*.043)+11.*sin(xx*.014);',
            'float lane=min(abs(xx-920.),abs(xx-1550.));',
            'float trail=(1.-smoothstep(29.,40.+.12*yy,lane))*(1.-smoothstep(0.,128.,yy));',
            'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.158,.164,.145),.86*trail);',
            'diffuseColor.a*=smoothstep(0.,100.,min(xx,2048.-xx))*(1.-smoothstep(7.,end,yy));'
          ].join('\n'));
        };
        mesh.mesh.name='hy-bridge-apron';
        mesh.mesh.material=m;mesh.mesh.position.y=.007;
        terrain.add(mesh.mesh);frontierGeometries.push(mesh.geometry);
        frontierMeshes.push({ground:mesh.mesh,biome,groundSample:()=>null});
      }
      const hyObserver=new T.Vector2();
      const nativeMat=hyKit?own(new T.MeshStandardMaterial({roughness:1,vertexColors:true,side:2})):null;
      // Fade only near-camera leaves over the character, without hiding the whole grove.
      if(nativeMat)nativeMat.onBeforeCompile=shader=>{
        shader.uniforms.hyObserver={value:hyObserver};
        shader.vertexShader='uniform vec2 hyObserver; varying float leafMask;\n'+shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\nvec2 rel=instanceMatrix[3].xz-hyObserver;leafMask=smoothstep(0.34,1.0,length((rel-vec2(0.,.34))*vec2(.91,.63)));');
        shader.fragmentShader='varying float leafMask;\n'+shader.fragmentShader.replace('#include <alphatest_fragment>',
          '#include <alphatest_fragment>\nif(leafMask < .99 && fract(dot(floor(gl_FragCoord.xy),vec2(.75487766,.56984029)))>leafMask) discard;');
      };
      function hyPlanting(group,bounds,geo,ground,membersNearby,onConnector=()=>false) {
        if(!hyKit||bounds.x1<-1024||bounds.x0>=2048||bounds.y0>=256||bounds.y1<=-2816)return;
        const batches=new Map(),zone=hyZoneAt(bounds.x0+128,bounds.y0+128);
        const rand=(n,salt)=>hash2(Math.floor(bounds.x0)+n*23+salt,Math.floor(bounds.y0)+n*41+salt*13);
        const put=(name,x,y,r,angle)=>{
          const roadRoom=(name==='tree'?25:name==='shrub'?13:10)*r;
          if(onConnector(x,y,roadRoom))return;
          const src=hyPart('native_'+name);
          if(!src?.isMesh||!src.geometry.attributes.color)return;
          const foot=ground.sample(x,y)??groundMeshHeight(x,y);
          const dy=banks&&world.airfieldCanalDepth(x,y)>0?Math.max(foot,3*SCALE):foot;
          const q=src.quaternion.clone().setFromAxisAngle(new T.Vector3(0,1,0),angle);
          const scale=SceneScale.metre*r;
          const m=new T.Matrix4().compose(new T.Vector3(x*SCALE,dy-.014,y*SCALE),q,new T.Vector3(scale,scale,scale));
          if(!batches.has(name))batches.set(name,[]);
          batches.get(name).push(m);
        };
        const banks=bounds.y1>=-256&&bounds.y0<0;
        const street=world.roadRegionAtChunk(bounds.x0/256,bounds.y0/256);
        const verge=['city','factory','town','rural'].includes(street);
        const count=zone?36:banks?54:verge?16:0;
        for(let i=0;i<count;i++){
          const x=bounds.x0+rand(i,1)*256, y=bounds.y0+rand(i,2)*256;
          const side=world.airfieldContains(x,y);
          if(!zone&&!side&&!banks&&!verge)continue;
          if(verge&&roadsNear(bounds.x0/256,bounds.y0/256).some(road=>roadDistance(x,y,road)<67))continue;
          const n=rand(i,3),a=rand(i,4)*6.283185,s=.66+rand(i,5)*.68;
          const kind=verge?(n<.41?'shrub':'tuft'):n<(side?.055:.08)?'tree':n<.32?'shrub':n<(side?.39:.63)?'rocks':'tuft';
          const clearance=kind==='tree'?29:kind==='shrub'?12:6;
          if(world.airfieldSurfaceAt(x,y,clearance)||membersNearby.some(o=>Math.abs(o.x-x)<o.box.w*.5+clearance&&Math.abs(o.y-y)<o.box.h*.5+clearance))continue;
          if(zone?.name==='hyValley'&&hyElevation(zone,x,y)<.42)continue;
          if(banks&&y>-145&&(Math.abs(x-920)<72||Math.abs(x-1550)<72))continue;
          put(kind,x,y,s*(kind==='tree'?.80:1),a);
        }
        if(banks&&!zone)for(const patch of world.AIRFIELD_SURFACES){
          if(patch.kind!=='drain'||patch.bounds.x1<=bounds.x0||patch.bounds.x0>=bounds.x1)continue;
          const [[a,b],[x,c],[,e],[,f]]=patch.points;
          const n=Math.ceil((x-a)/9);
          for(let k=0;k<n;k++)for(let j=0;j<2;j++){
            const u=(k+.43)/n, px=a+u*(x-a), delay=rand(k+Math.round(a),11+j);
            if(px<bounds.x0||px>=bounds.x1||Math.abs(px-920)<46||Math.abs(px-1550)<46)continue;
            const py=(j?f+(e-f)*u:b+(c-b)*u)+(j?1:-1)*(3+delay*11);
            if(py<bounds.y0||py>=bounds.y1||world.airfieldContains(px,py))continue;
            const kind=delay>.78?'shrub':delay>.48?'tuft':'rocks';
            put(kind,px,py,kind==='rocks'?.55+delay*.35:.82+delay*.34,delay*12);
          }
        }
        for(const [kind,matrices] of batches){
          const source=hyPart('native_'+kind), mesh=new T.InstancedMesh(source.geometry,nativeMat,matrices.length);
          matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));
          mesh.name='hy-foliage:'+kind;mesh.castShadow=kind==='tree';mesh.receiveShadow=true;
          group.add(mesh);geo.push(mesh);
        }
      }

      // Extend only the visible ground beyond the simulation ring. These tiles do not
      // register visits, collisions, resource pickups, population or save data.
      const scenery=new Map();
      let sceneryKey='';
      function clearScenery(key) {
        const entry=scenery.get(key);
        if(entry){terrain.remove(entry.root);for(const g of entry.owned)g.dispose();scenery.delete(key);}
      }
      // A single spatially indexed centerline controls the ribbon and the natural
      // prop/collider mask. Never trim the authored covers or terrain around it.
      const connectorChunkCache=new Map();
      function connectorSegments(cx,cy){
        if(world.roadConnectionsReady?.(seed)===false)return [];
        const key=world.chunkKey(cx,cy);
        if(connectorChunkCache.has(key))return connectorChunkCache.get(key);
        const rows=(world.roadConnectionsForChunk?.(seed,cx,cy)||[]).filter(row=>
          row?.kind==='settlement-connector'&&
          [row.from?.x,row.from?.y,row.to?.x,row.to?.y,row.width].every(Number.isFinite)&&
          row.width>0&&Math.hypot(row.to.x-row.from.x,row.to.y-row.from.y)>.01);
        if(connectorChunkCache.size>=96)connectorChunkCache.delete(connectorChunkCache.keys().next().value);
        connectorChunkCache.set(key,rows);
        return rows;
      }
      function addConnectorSurface(group,owned,rows,cx,cy){
        if(!rows.length)return;
        const ends=new Map(),style=roadStyleFor('rural'),tile=style.tile;
        for(const road of rows){
          const {from,to,width}=road,dx=to.x-from.x,dy=to.y-from.y;
          const size=Math.hypot(dx,dy),points=roadPoints(from,to,Math.max(1,Math.ceil(size/10)));
          // World-aligned texture phase within a straight segment: the two
          // independently loaded halves of a chunk seam use the same UVs.
          const phase=(from.x*dx+from.y*dy)/size;
          const shoulder=ribbonMeshLocal(points,width+10,.023,style.shoulder,5,style.tile,'',phase);
          const surface=ribbonMeshLocal(points,width,.048,style.surface,5,style.tile,'',phase);
          shoulder.mesh.name='settlement-connector-shoulder:'+road.id;
          surface.mesh.name='settlement-connector:'+road.id;
          group.add(shoulder.mesh,surface.mesh);owned.push(shoulder.geometry,surface.geometry);
          for(const [p,cap,sign] of [[from,road.startCap,1],[to,road.endCap,-1]]){
            if(cap===false)continue;
            // Own a bend/end once, including when it lies precisely on a
            // chunk seam. The round join fills the normal wedges of the two
            // straight ribbons and matches the line-distance clearance.
            const chunk=world.chunkOf(p.x,p.y);
            if(chunk.cx!==cx||chunk.cy!==cy)continue;
            const key=p.x.toFixed(4)+','+p.y.toFixed(4),prior=ends.get(key);
            const dir=[dx/size,dy/size],ray=[dir[0]*sign,dir[1]*sign];
            if(!prior)ends.set(key,{p,width,dir,rays:[ray]});
            else {prior.rays.push(ray);prior.width=Math.max(prior.width,width);}
          }
        }
        if(!ends.size)return;
        const pos=[],uv=[],idx=[],box=world.chunkBounds(cx,cy);
        for(const {p,width,dir,rays} of ends.values()){
          const same=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])<1e-4;
          const joins=rays.filter((a,i)=>rays.findIndex(b=>same(a,b))===i);
          if(Math.min(Math.abs(p.x-box.x0),Math.abs(p.x-box.x1),Math.abs(p.y-box.y0),Math.abs(p.y-box.y1))<.001){
            for(let y=cy-1;y<=cy+1;y++)for(let x=cx-1;x<=cx+1;x++){
              if(x===cx&&y===cy)continue;
              for(const r of connectorSegments(x,y))for(const [end,other,cap] of [[r.from,r.to,r.startCap],[r.to,r.from,r.endCap]]){
                if(cap===false||Math.hypot(end.x-p.x,end.y-p.y)>.001)continue;
                const n=Math.hypot(other.x-p.x,other.y-p.y),a=[(other.x-p.x)/n,(other.y-p.y)/n];
                if(!joins.some(b=>same(a,b)))joins.push(a);
              }
            }
          }
          // A clipped seam or ordinary straight grid segment needs no cap.
          // The existing road at a terminal is itself the connecting surface.
          if(joins.length<2||joins.length===2&&joins[0][0]*joins[1][0]+joins[0][1]*joins[1][1]<-.995)continue;
          const add=(x,y)=>{
            pos.push(x*SCALE,streamHeightAtGame(x,y)+.051,y*SCALE);
            uv.push(.5+(-dir[1]*(x-p.x)+dir[0]*(y-p.y))/width,(x*dir[0]+y*dir[1])/tile);
          };
          const base=pos.length/3,radius=width*.5;
          add(p.x,p.y);
          for(let i=0;i<16;i++){const a=i*Math.PI/8;add(p.x+Math.cos(a)*radius,p.y+Math.sin(a)*radius);}
          for(let i=0;i<16;i++)idx.push(base,base+1+(i+1)%16,base+1+i);
        }
        if(!idx.length)return;
        const geom=new T.BufferGeometry();
        geom.setAttribute('position',new T.Float32BufferAttribute(pos,3));
        geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geom.setIndex(idx);geom.computeVertexNormals();
        const mesh=new T.Mesh(geom,style.surface);mesh.name='settlement-connector-junction:'+world.chunkKey(cx,cy);
        mesh.receiveShadow=true;group.add(mesh);owned.push(geom);
      }
      function connectorMask(cx,cy){
        if(!world.roadConnectionsForChunk)return ()=>false;
        const nearby=[];
        for(let y=cy-1;y<=cy+1;y++)for(let x=cx-1;x<=cx+1;x++)nearby.push(...connectorSegments(x,y));
        if(!nearby.length)return ()=>false;
        return (x,y,room=12)=>nearby.some(r=>world.segmentDistance(x,y,r)<r.width*.5+5+room);
      }
      function addStreetSurface(group,geometries,data,cx,cy){
        // 只有「有建筑的地区」铺路：荒野地貌与荒野区不再出现小路；路面按地区风格区分。
        const roadRegion = typeof world.roadRegionAtChunk === 'function' ? world.roadRegionAtChunk(cx, cy) : null;
        if (roadRegion) {
          const style = roadStyleFor(roadRegion);
          for (const [road, axis] of [[data.roads.horizontal, 'x'], [data.roads.vertical, 'y']]) {
            const trimmed = trimmedRoad(road, cx, cy, axis);
            if (!trimmed) continue;
            const points = roadPoints(trimmed.from, trimmed.to, 24);
            // 城镇外环与厂区用 5.6 米车行道，路肩与路缘沿同一截面布置。
            const urban=['city','factory','town'].includes(roadRegion)||roadRegion==='rural'&&cx< -3;
            const shoulder = ribbonMeshLocal(points,urban?91:46,.01,style.shoulder,5,style.tile,urban?axis:'');
            const original=urban&&scannedRoad(roadRegion==='rural'?'town':roadRegion);
            const surface = ribbonMeshLocal(points,urban?84:38,urban&&axis==='x' ? .032 : .02,original||style.surface,5,original?224:style.tile,urban?axis:'');
            if(original)surface.mesh.name=original.name;
            group.add(shoulder.mesh, surface.mesh);
            geometries.push(shoulder.geometry, surface.geometry);
          }
        }
      }
      function backgroundTerrain(cx,cy) {
        if(!hySite)return;
        const next=cx+','+cy;
        if(next===sceneryKey)return;
        sceneryKey=next;
        const keep=new Set();
        const nearStreet=builtDistricts.some(a=>cx*256>=a.x0-512&&cx*256<=a.x1+256&&cy*256>=a.y0-512&&cy*256<=a.y1+256);
        if(nearStreet||(cx>=-5&&cx<=9&&cy>=-12&&cy<=1)||(cx>=8&&cx<=21&&cy>=-1&&cy<=15)){
          for(let j=-3;j<=(nearStreet?2:1);j++)for(let i=-3;i<=3;i++){
            if(Math.abs(i)<=1&&Math.abs(j)<=1)continue;
            if((Math.abs(i)>2||j<-2)&&cy>-8&&(cx>=0||nearStreet))continue;
            const key=world.chunkKey(cx+i,cy+j), b=world.chunkBounds(cx+i,cy+j);
            if(!outsideCore(b))continue;
            keep.add(key);if(scenery.has(key))continue;
            const zone=hyZoneAt(b.x0+128,b.y0+128);
            const biome=world.biomeV2At(seed,cx+i,cy+j);
            const n=zone?48:24;
            const ground=gridMesh(b.x0,b.x1,b.y0,b.y1,n,n,groundMaterialFor(biome),uvTileFor(biome),biome);
            hyGround(ground,b,zone);
            const root=new T.Group(),owned=[ground.geometry];
            root.name='airfield-horizon:'+key;root.add(ground.mesh);
            addAirfieldSurfaces(root,b,owned);
            // 放远镜头后，屏幕边缘可越过 3×3 活动区。远景接上相同路面和建筑，
            // 保持游戏逻辑的区块数、探索标记和碰撞范围不变。
            const bx=cx+i,by=cy+j;
            addConnectorSurface(root,owned,connectorSegments(bx,by),bx,by);
            if(nearStreet&&world.chunkHasRoads(bx,by)){
              addStreetSurface(root,owned,chunkData(bx,by),bx,by);
              for(const member of regionIndex.get(key)||[]){
                if(!partFor(member))continue;
                const model=districtModel(member,true);
                if(!model)continue;
                model.position.set(member.x*SCALE,streamHeightAtGame(member.x,member.y),member.y*SCALE);
                root.add(model);
              }
            }
            terrain.add(root);scenery.set(key,{root,owned});
          }
        }
        for(const key of scenery.keys())if(!keep.has(key))clearScenery(key);
      }

      const airfieldMaterialCache = new Map();
      function airfieldMaterial(kind) {
        if (!airfieldMaterialCache.has(kind)) {
          const colors = {
            road:0x777972, apron:0xa3a29a, runway:0x53565a, white:0xe6e0cd,
            yellow:0xe1ae46, drain:0x3d676c, bridge:0x898b84, court:0x676b61,
          };
          const textured = ['road','apron','runway','bridge'].includes(kind);
          const material = own(new T.MeshStandardMaterial({
            color:colors[kind], map:textured ? roadTexture('airfield-'+kind) : null,
            roughness:kind==='drain'?.42:.92,
          }));
          if(kind==='drain'&&hyPart('hyCreek')){
            const scan=hyPart('hyCreek').material.map;
            const water=own(scan.clone()); water.wrapS=water.wrapT=1002;
            water.repeat.set(1.14,1.52);water.needsUpdate=true;
            material.map=water;material.color.set(0x75a1b0);material.roughness=.32;
            material.customProgramCacheKey=()=> 'hyCreek02';
            material.onBeforeCompile=shader=>{
              shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',[
                '#include <map_fragment>',
                'float f=dot(diffuseColor.rgb,vec3(.26,.48,.26));',
                'float rip=.5+.5*sin(vMapUv.y*158.+sin(vMapUv.x*43.)+sin(vMapUv.y*69.+vMapUv.x*22.));',
                'diffuseColor.rgb=vec3(.021,.080,.117)+vec3(.13,.21,.17)*f+vec3(.006,.014,.017)*rip;'
              ].join('\n'));
            };
          }
          airfieldMaterialCache.set(kind,material);
        }
        return airfieldMaterialCache.get(kind);
      }

      function clipAirfieldPolygon(points, limits) {
        for (const [axis,limit,sign] of limits) {
          const current=points;
          points=[];
          for (let i=0;i<current.length;i++) {
            const a=current[i], b=current[(i+1)%current.length];
            const ad=(a[axis]-limit)*sign, bd=(b[axis]-limit)*sign;
            if (ad>=0) points.push(a);
            if ((ad>=0)!==(bd>=0)) {
              const t=ad/(ad-bd);
              points.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);
            }
          }
        }
        return points;
      }

      function addAirfieldSurfaces(group, bounds, geometries) {
        const layers = {road:.013,apron:.019,runway:.026,court:.027,drain:.028,bridge:.039,white:.052,yellow:.052};
        const batches=new Map();
        for (const [order,patch] of world.AIRFIELD_SURFACES.entries()) {
          const x0=Math.max(bounds.x0,patch.bounds.x0), x1=Math.min(bounds.x1,patch.bounds.x1);
          const y0=Math.max(bounds.y0,patch.bounds.y0), y1=Math.min(bounds.y1,patch.bounds.y1);
          if (x1<=x0||y1<=y0) continue;
          if (!batches.has(patch.kind)) batches.set(patch.kind,{positions:[],uvs:[],indices:[]});
          const data=batches.get(patch.kind);
          // Subdivide only where the estate meets natural terrain; the flat apron is already grade-matched.
          const step=patch.kind==='drain'?11:y1>-150?8:
            world.airfieldGrade(x0,y0)===1&&world.airfieldGrade(x1,y1)===1?256:24;
          for (let y=y0;y<y1;y+=step) for (let x=x0;x<x1;x+=step) {
            const part=clipAirfieldPolygon(patch.points,[[0,x,1],[0,Math.min(x+step,x1),-1],[1,y,1],[1,Math.min(y+step,y1),-1]]);
            if (part.length<3) continue;
            const base=data.positions.length/3;
            for (const [gx,gz] of part) {
              // Match the terrain grid exactly on the approach into the flat core map.
              const floor=patch.kind==='drain'?(4+.14*Math.sin(gx*.24+gz*.46)+.1*Math.cos(gx*.19-gz*.31))*SCALE:groundMeshHeight(gx,gz);
              data.positions.push(gx*SCALE,floor+layers[patch.kind]+order*.000009+(gz>-50&&patch.kind==='road'?.047:0),gz*SCALE);
              data.uvs.push(gx/104,gz/104);
            }
            for (let i=1;i<part.length-1;i++) data.indices.push(base,base+i+1,base+i);
          }
        }
        for (const [kind,{positions,uvs,indices}] of batches) {
          if (!indices.length) continue;
          const geometry=new T.BufferGeometry();
          geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
          geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
          geometry.setIndex(indices);
          geometry.computeVertexNormals();
          const mesh=new T.Mesh(geometry,airfieldMaterial(kind));
          mesh.name='airfield-surface:'+kind;
          mesh.receiveShadow=true;
          group.add(mesh);
          geometries.push(geometry);
        }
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
      function decorateLots(group,geometries,id,members,roads,bounds,placed){
        const village=id==='rural'||id==='town';
        if(village)id='town';
        if(!scannedRoad(id))return;
        const release=v=>geometries.push(v),street=streetscape(group,id,release),curb=streetDetail(group,release);
        const city=id==='city',put=street.put;
        const kits=new Map([[id,street]]);
        function extra(kit){
          if(!kits.has(kit))kits.set(kit,streetscape(group,kit,release));
          return kits.get(kit).put;
        }
        const paving=city?[.39,.348,.287]:[.31,.282,.235],light=[.69,.644,.552];
        for(const m of members){
          const part=partFor(m);
          if(!part)continue;
          const {x,y,box}=m,w=box.w,d=box.h;
          const z=streamHeightAtGame(x,y),n=Math.floor(propHash(m.id)*100000);
          const dir=m.angle?1:-1;
          const v=dir*(d/2+7);
          if(village||m.district==='花园社区'){
            const plant=extra('town');
            curb.slab(x,y,z-.023,w+16,d+20,.037,[.348,.315,.225]);
            curb.slab(x,y+v,z+.017,23,14,.019,paving);
            plant('VillageHedge',x-w*.296,y+v,z+.016,0,w/154,.75,.58);
            plant(part==='TownMarket'?'MarketAwning':'KitchenGarden',x+w*.295,y+v,z+.016,0,.7,.86,.48);
            plant(n%2?'OrchardCorner':'Orchard',x-w*.28,y-v,z+.016,0,.64,.94,.42);
            plant(part==='TownBarn'?'VillageCrates':'VillageShed',x+w*.29,y-v,z+.016,0,.71,.82,.5);
            continue;
          }
          if(city&&m.district!=='货运仓储区'){
            if(m.district==='商业步行街'){
              extra('town')('MarketAwning',x-w*.275,y+v,z+.045,m.angle,.93,1,.58);
              for(let i=-2;i<=2;i++)curb.slab(x+i*5.3,y+v,z+.046,4.9,11,.011,i%2?light:[.39,.21,.124]);
            }else if(m.district==='滨园住宅区'){
              put('CourtTrees',x-w*.5-6,y,z+.021,0,.46,.87,.95);
            }else if(m.district==='中央商务区'||m.district==='市政服务区'){
              for(const sign of [-1,1]){
                curb.slab(x+sign*w*.29,y+v,z+.029,w*.33,12,.023,[.18,.199,.212]);
                curb.slab(x+sign*w*.29,y+v,z+.053,w*.33-3,1.2,.009,[.71,.58,.33]);
              }
            }
            // Low planters are confined to the collision margin. Keep the entrances clear.
            curb.slab(x,y,z-.021,w+24,d+23,.041,paving);
            for(let i=-w/2;i<w/2-4;i+=10)curb.slab(x+i+4.9,y-v,z+.019,9.63,12,.012,[.485,.439,.359]);
            put('Promenade',x,y+v,z+.022,0,w/98,.66,.76);
            // Stone coping and a recessed planted strip leave the entrance axis open.
            for(const side of [-1,1]){
              const xx=x+side*w*.34,yy=y-v;
              curb.slab(xx,yy,z+.035,w*.225,8,.047,[.46,.43,.36]);
              curb.slab(xx,yy,z+.079,w*.215,6,.009,[.161,.159,.097]);
            }
            put('CityVerge',x+w*.273,y-v,z+.028,0,w/138,.64,.83);
            put('CourtPlanter',x-w*.36,y-v,z+.033,0,.55,.81,.49);
            if(n%3!==1)put('TreeRow',x+w*.5+6,y,z+.025,0,.47,.69,d/74);
            else put('CourtTrees',x+w*.5+5,y+d*.12,z+.026,.08,.51,.79,.59);
            if(part==='CityFlats'||part==='CityCourt'){
              put('RoofMachinery',x+w*.29,y-4,z+districtWorld.DISTRICT_PARTS[part].h*.6*(m.part?m.scale:1)*.925,0,.7,.59,.71);
            }
          }else{
            const put=extra('factory');
            put('Apron',x,y,z+.019,0,(w+30)/90,.053,(d+27)/60);
            const side=(n%2?-1:1);
            const kit=['TankFence','ServiceRack','Pallets'][n%3];
            const length=kit==='TankFence'?96:kit==='ServiceRack'?68:43;
            put(kit,x,y+v,z+.017,0,w*.91/length,.77,.72);
            put('Pipes',x+side*(w/2+6),y,z+.022,0,.74,.87,d*.85/70);
            put(part==='WorksPlant'?'Cooling':n%2?'ScrapBin':'Freight',x-side*(w/2+5),y,z+.023,Math.PI/2,Math.min(.9,d/61),.84,.43);
            for(let j=0;j<3;j++)curb.slab(x-w*.33+w*.33*j,y-v,z+.028,1.14,11,.006,[.69,.404,.08]);
            for(const t of [-1,1])for(let i=0;i<6;i++)
              curb.slab(x+t*(w*.5-5-i*3.25),y-v,z+.031,2.32,7,.009,i%2?[.71,.43,.07]:[.073,.077,.069],t*.29);
          }
        }
        const h=roads.horizontal,v=roads.vertical;
        const cx=bounds.x0/256,cy=bounds.y0/256;
        const junction=districtWorld.districtRoadEnabled(cx,cy,'x')&&districtWorld.districtRoadEnabled(cx,cy,'y');
        const sx=(h.to.y-h.from.y)/256,sy=(v.to.x-v.from.x)/256;
        const x=(v.from.x+sy*(h.from.y-v.from.y-sx*h.from.x))/(1-sx*sy),y=h.from.y+(x-h.from.x)*sx;
        const z=streamHeightAtGame(x,y);
        // Maintain an unbroken intersection, then add ramps and crossings away from its centre.
        if(junction&&Math.abs(sx)<.04&&Math.abs(sy)<.04){
          // 不在交叉中心叠加两份车道线。沿混元路面无标线的区域采样。
          const pad=ribbonMeshLocal([{x:x-43,y},{x:x+43,y}],86,.035,scannedRoad(id),3,224,'x');
          const uv=pad.geometry.attributes.uv;
          for(let i=0;i<uv.count;i++)uv.setY(i,.14+uv.getY(i)*.235);
          pad.mesh.name='district-junction:'+id;group.add(pad.mesh);geometries.push(pad.geometry);
          for(const u of [-1,1])for(const v of [-1,1]){
            // 四角收圆、无障碍下缘、雨水篦子，中心留给车身扫掠。
            for(let i=0;i<6;i++){
              const a=(i+.5)*Math.PI/12;
              const tx=x+u*(61-17*Math.cos(a)),ty=y+v*(61-17*Math.sin(a));
              curb.slab(tx,ty,z+.016,5.1,3.8,.043,paving,-u*v*(Math.PI/2-a));
            }
            curb.slab(x+u*72,y+v*39,z+.035,8,3.9,.006,[.075,.084,.082]);
            for(let i=-2;i<=2;i++)curb.slab(x+u*72+i*1.37,y+v*39,z+.041,.48,3.75,.004,[.27,.28,.273]);
            if(city){
              curb.slab(x+u*58,y+v*46,z+.041,10,5,.017,[.704,.418,.092]);
              curb.slab(x+u*46,y+v*58,z+.041,5,10,.017,[.704,.418,.092]);
            }
          }
          for(const sign of [-1,1]){
            curb.slab(x+sign*69,y-sign*19,z+.036,2.1,32,.007,light);
            curb.slab(x+sign*19,y+sign*69,z+.036,32,2.1,.007,light);
          }
        }
        if(city&&junction){
          for(const sign of [-1,1])for(let i=-6;i<=6;i++){
            const u=sign*58;
            curb.slab(x+u,y+sx*u+i*5.2,z+.037,10,2.8,.005,light,Math.atan(sx));
            curb.slab(x+sy*u+i*5.2,y+u,z+.037,2.8,10,.005,light,-Math.atan(sy));
          }
        }
        for(const [road,axis] of [[h,0],[v,1]]){
          const r=trimmedRoad(road,bounds.x0/256,bounds.y0/256,axis?'y':'x');if(!r)continue;
          const dx=r.to.x-r.from.x,dy=r.to.y-r.from.y,len=Math.hypot(dx,dy),a=Math.atan2(dy,dx);
          const steps=Math.ceil(len/12);
          for(let j=0;j<steps;j++){
            const k=(j+.5)/steps,px=r.from.x+k*dx,py=r.from.y+k*dy;
            if(junction&&Math.abs(axis?py-y:px-x)<61)continue;
            for(const sign of [-1,1]){
              const oz=streamHeightAtGame(px,py);
              // Use the same section as the road mesh at chunk boundaries.
              const edge=(l)=>[px-(axis?sign*l:0),py+(axis?0:sign*l)];
              const [xx,yy]=edge(47.1);
              curb.slab(xx,yy,oz+.008,len/steps-.22,city?8.7:5.3,.049,city?[.406,.378,.346]:[.355,.319,.253],a);
              curb.slab(...edge(42.6),oz+.011,len/steps-.14,1.45,.061,j%4===1&&!city?[.648,.445,.106]:light,a);
              if(!city||j%6!==2)continue;
              const [tx,ty]=edge(64);
              if(placed.some(o=>o.box?Math.abs(o.x-tx)<o.box.w*.5+25&&Math.abs(o.y-ty)<o.box.h*.5+25:Math.hypot(o.x-tx,o.y-ty)<o.r+9))continue;
              if(junction&&roadDistance(tx,ty,axis?h:v)<50)continue;
              curb.slab(tx,ty,oz+.003,26,18,.038,[.27,.264,.181],a);
              put('CourtPlanter',tx,ty,oz+.041,a,.67,.73,.54);
            }
          }
        }
        if(junction&&city){
          // Small garden beds on unused corners only.
          for(const sign of [-1,1]){
            const u=x+sign*76,t=y+76;
            if(u<bounds.x0+21||u>bounds.x1-21||t>bounds.y1-21||roadDistance(u,t,v)<43||roadDistance(u,t,h)<43)continue;
            if(placed.some(o=>Math.hypot(o.x-u,o.y-t)<o.r+30))continue;
            put('StoneWalk',u,t,z+.009,0,.67,.49,.67);put('Porch',u,t,z+.026,.08,.56,.73,.57);
          }
        }
        if(junction&&!city&&!village)for(const sign of [-1,1]){
          const u=x+sign*74,t=y-72;
          if(u<bounds.x0+18||u>bounds.x1-18||t<bounds.y0+18||roadDistance(u,t,h)<44||roadDistance(u,t,v)<44)continue;
          if(!placed.some(o=>Math.hypot(o.x-u,o.y-t)<o.r+25))put('FactoryGreen',u,t,z+.016,0,.74,.72,.74);
        }
        for(const kit of kits.values())kit.flush();
        curb.flush();
      }



      function ribbonMeshLocal(points, widthGame, yOffset, material, columns = 3, tileGame = 96, aligned = '', uvStart = 0) {
        const positions = [], uvs = [], indices = [];
        let travelled = uvStart;
        for (let i = 0; i < points.length; i++) {
          const p = points[i], prev = points[Math.max(0, i - 1)], next = points[Math.min(points.length - 1, i + 1)];
          if (i > 0) travelled += Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y);
          let dx = next.x - prev.x, dy = next.y - prev.y;
          const length = Math.hypot(dx, dy) || 1;
          dx /= length; dy /= length;
          for (let c = 0; c < columns; c++) {
            const ratio = c / (columns - 1);
            const offset = (ratio - .5) * widthGame;
            // Both chunks use the same end section, even when the road bends at the seam.
            const gx = p.x - (aligned==='x'?0:aligned==='y'?1:dy)*offset;
            const gy = p.y + (aligned==='y'?0:aligned==='x'?1:dx)*offset;
            positions.push(gx * SCALE, streamHeightAtGame(gx, gy) + yOffset, gy * SCALE);
            if(material.name?.startsWith('scanned-road:')){
              const along=aligned==='x'?p.x:p.y;
              uvs.push(along/tileGame,.046+ratio*.908);
            }else uvs.push(ratio, travelled / tileGame);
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

      function nearSettlement(x,y){
        return builtDistricts.some(b=>x>=b.x0-310&&x<b.x1+310&&y>=b.y0-310&&y<b.y1+310);
      }
      function addProp(parent, object, covers, placeholderKinds, biome, geometries, placed, accept, village) {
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
            placeholderKinds.model = (placeholderKinds.model || 0) + 1;
            const slot = { x: seat.px, y: seat.py, r: radius };
            if (placed) placed.push(slot);
            const body = cover > 0 ? {
              x: seat.px, y: seat.py, r: cover,
              footprint: { w: cover + 2, h: cover + 4 },
              angle: 0, hp: 999, ghost: true, stream: object.id, type: kind,
              height: assetHeightMetres(model.name, model.scale * scale * seat.fit),
            } : null;
            if (body) covers.push(body);
            function drawSeat(px, py) {
              seat.px = px;
              seat.py = py;
              // Retain procedural tree IDs, placement, collision and felling. Only replace the visible mesh.
              if(nativeMat&&hyPart('native_tree')&&(['tree','low-tree','jungle-tree'].includes(kind)||kind==='dead-tree'&&nearSettlement(seat.px,seat.py))
                &&((seat.px>=-1100&&seat.px<2320&&seat.py>=-2880&&seat.py<256)
                  ||nearSettlement(seat.px,seat.py))){
                const geo=hyPart('native_tree').geometry;
                if(!geo.boundingBox)geo.computeBoundingBox();
                const height=geo.boundingBox.max.y-geo.boundingBox.min.y;
                const size=shape.height*model.scale*scale*seat.fit/height*(kind==="dead-tree" ? .55 : 1);
                const matrix=new T.Matrix4().makeRotationY(rotation).scale(new T.Vector3(size,size,size));
                matrix.setPosition(seat.px*SCALE,streamHeightAtGame(seat.px,seat.py)-.012,seat.py*SCALE);
                (parent.userData.siteTrees??=[]).push(matrix);
              }else flattenAsset(parent, model.name, seat.px * SCALE, streamHeightAtGame(seat.px, seat.py) - model.sink * seat.fit, seat.py * SCALE, rotation, model.scale * scale * seat.fit);
            }
            // Standard placement runs first. Only a blocking extra is rendered late.
            if (!village?.defer(object, slot, body, wide * seat.fit, drawSeat)) drawSeat(seat.px, seat.py);
            return;
          }
          placeholderKinds.skipped = (placeholderKinds.skipped || 0) + 1;
          // 验收用：记录被放弃的道具 id，确认没有旧契约对象因为地区成员避让而整件消失。
          if (placeholderKinds.skippedIds && placeholderKinds.skippedIds.length < 20) placeholderKinds.skippedIds.push(object.id);
          return;
        }
        if (kind === 'tree' || kind === 'low-tree' || kind === 'jungle-tree' || kind === 'dead-tree') {
          if(nativeMat&&hyPart('native_tree')&&nearSettlement(object.x,object.y)){
            const size=scale*(kind==='low-tree'?.63:.86);
            const matrix=new T.Matrix4().makeRotationY(rotation).scale(new T.Vector3(size,size,size));
            matrix.setPosition(x,h-.012,z);(parent.userData.siteTrees??=[]).push(matrix);
          }else{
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
      function flattenAsset(parent, name, x, y, z, rotationY, scale, stretch=1, roof=null) {
        const root = cloneProp(name);
        root.scale.set(scale*stretch,scale,scale);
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
          const target=roof&&mesh.material.name?.startsWith('Airfield roof - ')?roof:parent;
          target.add(flat);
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

      function placeRegionMember(staticProps, actorProps, member, covers, mixers, npcActors, roofs) {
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
        if(member.region?.startsWith('os4:')&&(name===WETLAND_DECK||name===WETLAND_STONES)&&assets[name]){
          const a=member.angle||0, scale=SceneScale.metre;
          const dx=Math.cos(a)*2.425*scale,dz=Math.sin(a)*2.425*scale;
          const floor=groundMeshHeight((x+dx)/SCALE,(z+dz)/SCALE)+.003;
          const view=cloneProp(name);
          view.name=member.id;view.scale.set(-scale,scale,scale);
          view.position.set(x,floor,z);view.rotation.y=Math.PI/2-a;
          actorProps.add(view);
          if(name===WETLAND_DECK)dynamicWetDecks.set(member.id,{x,y:floor,z,angle:a});
          return;
        }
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
          const roof=member.wallShell?new T.Group():null;
          if (roof) {
            roof.name='airfield-roof:'+member.id;
            actorProps.add(roof);
            roofs.push({roof,member});
          }
          const district=districtModel(member);
          if(district){
            district.position.set(x,y,z);actorProps.add(district);
          }else if(!hyArchitecture(member,actorProps,roof,x,y,z,unit))
            flattenAsset(staticProps, name, x, y, z, -(member.angle || 0), unit, member.stretch, roof);
        }
        if (member.wallShell) {
          const {w:width,h:depth}=member.box;
          const addWall=(part,dx,dy,w,h,height=3.22)=>covers.push({
            x:member.x+dx,y:member.y+dy,r:Math.hypot(w,h)/2,footprint:{w,h},angle:0,
            hp:999,ghost:true,stream:member.id+':'+part,type:'building',height,
          });
          addWall('west',-width/2+2.4,0,7,depth);
          addWall('east',width/2-2.4,0,7,depth);
          addWall('rear',0,-depth/2+2.4,width,6.5);
          addWall('door-west',-width/2+13,depth/2-5,12,8);
          addWall('door-east',width/2-13,depth/2-5,12,8);
          addWall('bench-front',-width*.42,depth*.24,11.7,16.2,1.06);
          addWall('bench-rear',-width*.42,-depth*.19,11.7,16.2,1.06);
        }
        if (member.cover && !member.passable) covers.push({
          x: member.x, y: member.y, r: member.coverRadius || member.radius,
          footprint: { w: member.cover.w * 15, h: member.cover.h * 15 },
          angle: member.angle || 0, hp: 999, ghost: true, stream: member.id, type: 'building',
          // Match core walkers. Keep the streamed ID for persistence and movement.
          npc: EXPEDITION_IDLE_MODELS.has(name) ? member.id : undefined,
          height: districtViews.has(member.id)?districtViews.get(member.id).height/SceneScale.metre:assetHeightMetres(name, member.scale || 1),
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
        const members = (regionIndex.get(key)||[]).concat(world.settlementMembersForChunk(seed,cx,cy));
        felledNow = felledSet();
        const regionIds = [...new Set(members.map(member => member.region))];
        const group = new T.Group();
        group.name = 'expedition-chunk:' + key + ':' + biome + (regionIds.length ? ':' + regionIds.join('+') : '');
        const geometries = [];
        const covers = [];
        const mixers = [];
        const npcActors = [];
        const roofs = [];
        const placeholderKinds = { tree: 0, rock: 0, bush: 0, grass: 0, debris: 0, dune: 0, mound: 0, plank: 0, scrap: 0, model: 0, skipped: 0, skippedIds: [] };
        const zone=hyZoneAt(bounds.x0+128,bounds.y0+128);
        const detail=zone?48:24;
        const ground = gridMesh(bounds.x0,bounds.x1,bounds.y0,bounds.y1,detail,detail,groundMaterialFor(biome),uvTileFor(biome),biome);
        hyGround(ground,bounds,zone);
        const districtId=world.roadRegionAtChunk(cx,cy);
        const patchName=districtId==='factory'?'Dust':districtId==='city'?'CityPlot':null;
        const yard=patchName&&assets['hy-'+districtId]?.getObjectByName(patchName);
        if(yard?.material.map){
          const g=ground.geometry,position=g.attributes.position;
          const sample=new Float32Array(position.count*3);
          const pads=memberPadsNear(cx,cy).filter(m=>partFor(m));
          for(let i=0;i<position.count;i++){
            const x=position.getX(i)/SCALE,y=position.getZ(i)/SCALE;
            let factor=0;
            for(const m of pads){
              const d=Math.max(Math.abs(x-m.x)-m.box.w/2,Math.abs(y-m.y)-m.box.h/2);
              factor=Math.max(factor,1-smooth01((d-7)/36));
            }
            const a=builtDistricts.find(b=>b.x0<=x&&b.x1>=x&&b.y0<=y&&b.y1>=y);
            if(a){
              const edge=Math.min(x-a.x0,a.x1-x,y-a.y0,a.y1-y);
              const blend=smooth01((edge+Math.sin(x*.073)*6+Math.cos(y*.062)*8)/68);
              factor=blend*Math.max(districtId==='factory'?.83:.33,factor);
            }else factor=0;
            sample.set([x/132+y/580,y/104-x/615,factor],i*3);
          }
          const key='district-'+patchName+ground.mesh.material.uuid;
          if(!hyMaterials.has(key)){
            const mat=own(ground.mesh.material.clone());mat.name=patchName;
            mat.customProgramCacheKey=()=> 'district-ground-v1';
            mat.onBeforeCompile=shader=>{
              shader.uniforms.courtMap={value:yard.material.map};
              shader.vertexShader='attribute vec3 lotUV; varying vec3 lot;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlot=lotUV;');
              shader.fragmentShader='varying vec3 lot; uniform sampler2D courtMap;\n'+shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nvec3 paving=texture2D(courtMap,abs(fract(lot.xy*.5)*2.-1.)*.68+.16).rgb; diffuseColor.rgb=mix(diffuseColor.rgb,paving*(.77+.81*diffuseColor.rgb),lot.z*.73);');
            };
            hyMaterials.set(key,mat);
          }
          g.setAttribute('lotUV',new T.Float32BufferAttribute(sample,3));
          ground.mesh.material=hyMaterials.get(key);ground.mesh.name='district-ground:'+patchName;
        }
        group.add(ground.mesh);
        geometries.push(ground.geometry);
        addAirfieldSurfaces(group,bounds,geometries);
        addStreetSurface(group,geometries,data,cx,cy);
        addConnectorSurface(group,geometries,connectorSegments(cx,cy),cx,cy);
        const onConnector=connectorMask(cx,cy);
        const localSites=world.settlementsNear(seed,(bounds.x0+bounds.x1)/2,(bounds.y0+bounds.y1)/2,world.CHUNK_SIZE/2+110);
        const onLocalLane=(x,y)=>localSites.some(s=>s.sizeTier==='local'&&!s.id.startsWith('os4:')
          ?(Math.abs(x-s.x)<36&&y>s.area.y0-100&&y<s.area.y1+100)
            ||(Math.abs(y-s.y)<36&&x>s.area.x0-100&&x<s.area.x1+100)
          :s.roads.concat((s.shorePath||[]).slice(1).map((p,i)=>({from:s.shorePath[i],to:p,width:20}))).some(r=>{
          const a=r.from,b=r.to,pad=r.width/2+19;
          return a.x===b.x?Math.abs(x-a.x)<pad&&y>Math.min(a.y,b.y)&&y<Math.max(a.y,b.y)
            :Math.abs(y-a.y)<pad&&x>Math.min(a.x,b.x)&&x<Math.max(a.x,b.x);
        }));
        for(const site of localSites){
          const style=roadStyleFor(site.variant==='infected'?'infected':site.kind==='village'?'rural':'town');
          const addLane=(start,end,center,axis,width,lane)=>{
            if(end-start<3)return;
            const a=axis==='x'?{x:start,y:center}:{x:center,y:start},b=axis==='x'?{x:end,y:center}:{x:center,y:end};
            const points=roadPoints(a,b,Math.max(2,Math.ceil((end-start)/16)));
            const ribbon=ribbonMeshLocal(points,width,axis==='x'?.044:.032,style.surface,5,style.tile);
            ribbon.mesh.name='seed-settlement-lane:'+site.id+':'+lane;
            group.add(ribbon.mesh);geometries.push(ribbon.geometry);
          };
          const paths=(site.shorePath||[]).slice(1).map((p,i)=>({from:site.shorePath[i],to:p,width:20}));
          for(const [lane,r] of site.roads.concat(paths).entries()){
            const {from:a,to:b,width}=r;
            if(a.y===b.y&&a.y>=bounds.y0&&a.y<bounds.y1)addLane(Math.max(bounds.x0,Math.min(a.x,b.x)),Math.min(bounds.x1,Math.max(a.x,b.x)),a.y,'x',width,lane);
            if(a.x===b.x&&a.x>=bounds.x0&&a.x<bounds.x1)addLane(Math.max(bounds.y0,Math.min(a.y,b.y)),Math.min(bounds.y1,Math.max(a.y,b.y)),a.x,'y',width,lane);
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
            if (members.some(member => {
            const own=member.waterCompatible&&member.protectedPool?.x===x&&member.protectedPool?.y===y;
            return !own&&Math.hypot(member.x-x,member.y-y)<member.radius+52;
          })) continue;
            addPool(group, x, y, 46, geometries);
          }
        }
        const wetlandSiteEnabled=seed===wetlandDeckSite.seed && cx===wetlandDeckSite.cx &&
          cy===wetlandDeckSite.cy && !!assets[WETLAND_DECK];
        const props = new T.Group();
        let roadSkipped = 0;
        // 装饰件避让表：先把地区成员与物资箱的长方体占地算进去，装饰件不会长进建筑里，也不会互相穿插。
        // 地区占 3×3 区块，成员可能落在相邻区块，所以按区块外扩 220 单位收集。
        const village = villages?.beginChunk(seed, cx, cy);
        const nativeOccupancy = world.outerOccupancy ? world.outerOccupancy(seed) : [];
        const occupancy = nativeOccupancy.concat(world.settlementOccupancy(seed,cx,cy),village?.footprints||[]);
        const placed = occupancy
          .filter(item => item.x > bounds.x0 - 220 && item.x < bounds.x1 + 220 && item.y > bounds.y0 - 220 && item.y < bounds.y1 + 220)
          .map(item => ({ x: item.x, y: item.y, r: (item.radius || 40) + 6, box: item.box }));
        // 挪位后的落点必须仍在区块内、且不压到道路上。
        hyPlanting(group,bounds,geometries,ground,placed,onConnector);
        const reserved = (x,y) => onLocalLane(x,y) || onConnector(x,y) || world.airfieldContains(x,y) || world.airfieldSurfaceAt(x,y,20)
          || (zone&&hyWeight(zone,x,y)>.2);
        const accept = (px, py) => !reserved(px,py) && !onGeneratedRoad(data, px, py) && px > bounds.x0 + 6 && px < bounds.x1 - 6 && py > bounds.y0 + 6 && py < bounds.y1 - 6;
        for (const object of data.objects) {
          if (onGeneratedRoad(data, object.x, object.y)||reserved(object.x,object.y)||onConnector(object.x,object.y,/tree/i.test(object.kind)?23:13)) { roadSkipped++; continue; }
          const safeRock=wetlandSiteEnabled && object.id==='v2:rock:20261205:8,11:003' && accept(object.x,object.y+32)
            ? {...object, y:object.y+32} : object;
          addProp(props, safeRock, covers, placeholderKinds, biome, geometries, placed, accept);
        }
        // 二期地貌装饰：按区块附加的 dune/芦苇/栈道/泥滩等，编号 100+ 起，不影响旧契约对象。
        const extras = world.generateChunkExtras ? world.generateChunkExtras(seed, cx, cy) : [];
        for (const object of extras) {
          if (reserved(object.x,object.y)||onGeneratedRoad(data,object.x,object.y)||onConnector(object.x,object.y,/tree/i.test(object.kind)?23:13)) { roadSkipped++; continue; }
          addProp(props, object, covers, placeholderKinds, biome, geometries, placed, accept, village);
        }
        village?.flush(placed, covers, accept);
        batchProps(props, geometries);
        const trees=props.userData.siteTrees;
        if(trees?.length){
          const stand=new T.InstancedMesh(hyPart('native_tree').geometry,nativeMat,trees.length);
          trees.forEach((matrix,i)=>stand.setMatrixAt(i,matrix));delete props.userData.siteTrees;
          stand.name='hy-foliage:regional-tree';stand.castShadow=true;stand.receiveShadow=true;
          group.add(stand);geometries.push(stand);
        }
        group.add(props);
        if(['city','factory','town'].includes(districtId)||districtId==='rural'&&cx< -3)decorateLots(group,geometries,districtId,members,data.roads,bounds,placed);
        if (members.length) {
          const staticProps = new T.Group();
          const actorProps = new T.Group();
          for (const member of members) placeRegionMember(staticProps, actorProps, member, covers, mixers, npcActors, roofs);
          for (const {roof} of roofs) batchRegionProps(roof,geometries);
          batchRegionProps(staticProps, geometries);
          group.add(staticProps, actorProps);
        }
        // Art only. Live generated colliders may shift after initial placement; skip on overlap.
        const cabinet = cabinetSlots[0]?.chunk === key
          ? cabinetSlots.find(site=>cabinetGuide.clear(site,covers)) : null;
        if (cabinet) {
          const object = cloneProp(CABINET_ASSET);
          object.name = CABINET_ASSET;
          object.scale.setScalar(SceneScale.metre);
          object.position.set(cabinet.x*SCALE,cabinet.landAt,cabinet.y*SCALE);
          group.add(object);
        }
        if(wetlandSiteEnabled) {
          // Sit the entrance on the visible terrain triangle, not the deck-centre height.
          const lipX=wetlandDeckSite.x*SCALE+2.425*SceneScale.metre, lipZ=wetlandDeckSite.y*SCALE;
          ground.mesh.updateMatrixWorld(true);
          const landing=new T.Raycaster(new T.Vector3(lipX,10,lipZ),new T.Vector3(0,-1,0))
            .intersectObject(ground.mesh,false)[0]?.point.y ?? groundMeshHeight(lipX/SCALE,lipZ/SCALE);
          const floor=landing+.003;
          for(const id of [WETLAND_DECK,WETLAND_STONES]) {
            if(!assets[id]) continue;
            const view=cloneProp(id);
            view.name=id;
            view.scale.set(-SceneScale.metre,SceneScale.metre,SceneScale.metre);
            view.position.set(wetlandDeckSite.x*SCALE,floor,wetlandDeckSite.y*SCALE);
            view.rotation.y=Math.PI/2;
            group.add(view);
            if(id===WETLAND_DECK) wetlandDeckFloor=view.position;
          }
        }
        const villageIds = villages?.mount(key, group, covers, { T, models, districtModel, districtViews, retireDistrict, scale:SCALE, height:streamHeightAtGame });
        terrain.add(group);
        const ids = [...data.objects, ...extras].map(object => object.id).concat(members.map(member => member.id));
        groups.set(key, { key, cx, cy, ids, villageIds, felledApplied: ids.filter(id => felledNow.has(id)), group, geometries, covers, data, biome, regionIds, members: members.length, mixers, npcActors, roofs, placeholderKinds, roadSkipped, ground: ground.mesh, groundSample:ground.sample });
        visited.add(key);
        stats.loaded++;
        stats.peakActive = Math.max(stats.peakActive, groups.size);
        stats.peakVisited = Math.max(stats.peakVisited, visited.size);
      }

      function unload(key) {
        if(key===world.chunkKey(wetlandDeckSite.cx,wetlandDeckSite.cy)) wetlandDeckFloor=null;
        const record = groups.get(key);
        if (!record) return;
        for(const id of record.ids){retireDistrict(id);dynamicWetDecks.delete(id);}
        if (record.villageIds) for(const id of record.villageIds)retireDistrict(id);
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
        hyObserver.set(gx*SCALE,gy*SCALE);
        backgroundTerrain(current.cx,current.cy);
        const desired = [];
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const cx = current.cx + dx, cy = current.cy + dy;
          const key = world.chunkKey(cx, cy);
          if (!outsideCore(world.chunkBounds(cx, cy))) continue;
          desired.push({ key, cx, cy });
          if (!groups.has(key)) build(cx, cy);
        }
        if (protectResume && villages) {
          // Old saves can load inside a newly occupied lot: prefer the old map for this
          // session, without writing new coordinates or deleting any user progress.
          protectResume = false;
          if (!villages.protectsSpawn(gx, gy, [...groups.values()].flatMap(r=>r.covers))) {
            villages = null;
            for (const { key, cx, cy } of desired) { unload(key); build(cx, cy); }
          }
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
          for (const {roof,member} of record.roofs) {
            roof.visible=Math.abs(gx-member.x)>member.box.w/2-6||Math.abs(gy-member.y)>member.box.h/2;
          }
          roadSkipped += record.roadSkipped || 0;
          regionMembers += record.members || 0;
          biomeCounts[record.biome] = (biomeCounts[record.biome] || 0) + 1;
          for (const id of record.regionIds || []) regionCounts[id] = (regionCounts[id] || 0) + 1;
          for (const mixer of record.mixers || []) mixer.update(dt);
          for (const actor of record.npcActors || []) syncNpcActor(actor, dt);
          for (const kind of Object.keys(counts)) counts[kind] += record.placeholderKinds[kind] || 0;
        }
        syncAmbient(dt,gx,gy,covers);
        // 重建区块时 ID 可不变，碰撞体引用必须更新。
        if (!lastCovers || covers.length !== lastCovers.length || covers.some((c,i) => c !== lastCovers[i])) {
          villages?.refresh(groups, covers);
          lastCovers = covers;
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
          frontierMeshes.push({ ground: mesh.mesh, biome, groundSample:mesh.sample });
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
        for(const id of ambient.keys())removeAmbient(id);ambientPlans.clear();
        for (const key of [...groups.keys()]) unload(key);
        for(const key of scenery.keys())clearScenery(key);
        for (const geometry of frontierGeometries) geometry.dispose();
        frontierGeometries.length = 0;
        dataCache.clear();
        streamGroundMaterial.dispose();
        streamGroundMap?.dispose();
        global.ExpeditionMode?.setWorldCovers?.([]);
      }

      loadGroundPhotos();
      buildFrontier();
      if(coreSpurBlocks.length){
        const coreSpur=new T.Group();coreSpur.name='core-west-road-spur';
        for(const {cx,cy,roads} of coreSpurBlocks)addConnectorSurface(coreSpur,frontierGeometries,roads,cx,cy);
        terrain.add(coreSpur);
      }
      hyLanding();
      const initial = global.ExpeditionMode?.probe?.()?.player || layout.entry;
      update(initial.x, initial.y);
      function vehicleSurface(px,pz){
        const gx=px/SCALE,gy=pz/SCALE;
        const {cx,cy}=world.chunkOf(gx,gy);
        const h=groups.get(world.chunkKey(cx,cy))?.groundSample(gx,gy);
        if(Number.isFinite(h))return h;
        for(const record of frontierMeshes){
          const sample=record.groundSample(gx,gy);
          if(Number.isFinite(sample))return sample;
        }
        return footLevel(px,pz);
      }
      return { update, vehicleSurface, stats: () => ({ ...stats }), dispose, groups: () => [...groups.keys()], visited: () => [...visited], covers: () => [...groups.values()].flatMap(record => record.covers) };
    }

    const groundVehicleBasis=new T.Matrix4();
    const groundVehicleForward=new T.Vector3(),groundVehicleUp=new T.Vector3(),groundVehicleSide=new T.Vector3();
    const groundVehicleDimensions=new Map();
    function expeditionVehiclePose(asset,key,x,z,angle,dt,continuous){
      const solver=global.ExpeditionVehicleGround;
      if(!solver)return null;
      const hull=SceneScale.hull(key==='cm34'?'apc':key);
      const cacheKey=key+'|'+!!asset.detailed;
      if(!groundVehicleDimensions.has(cacheKey)){
        const neutral=T.cloneRig(asset.root);
        neutral.position.set(0,0,0);neutral.rotation.set(0,0,0);
        neutral.updateMatrixWorld(true);
        const bounds=new T.Box3().setFromObject(neutral,true);
        const size=bounds.getSize(new T.Vector3());
        if(![bounds.min.y,size.x,size.z].every(Number.isFinite))return null;
        groundVehicleDimensions.set(cacheKey,{bottom:bounds.min.y,
          halfX:Math.max(.3,Math.min(hull.w*SCALE*.50,size.x*.50)),
          halfZ:Math.max(.25,Math.min(hull.h*SCALE*.50,size.z*.50))});
      }
      const shape=groundVehicleDimensions.get(cacheKey);
      const fit=solver.solve({x,z,heading:angle,heightAt:streaming?.vehicleSurface||footLevel,...shape,prior:continuous?asset.terrainPose:null,dt});
      if(!fit){ asset.terrainPose=null;return null; }
      asset.terrainPose={longitudinal:fit.longitudinal,lateral:fit.lateral};
      groundVehicleBasis.makeBasis(groundVehicleForward.fromArray(fit.forward),groundVehicleUp.fromArray(fit.up),groundVehicleSide.fromArray(fit.side));
      asset.root.quaternion.setFromRotationMatrix(groundVehicleBasis);
      return fit.y;
    }

    function putActor(unit, role, dt, keys, player, detail, aiming) {
      if(unit.dead)return;
      let asset=actors.get(unit);
      const vehicle=role==='vehicle';
      const px=unit.x*SCALE,pz=unit.y*SCALE;
      const airborne=layout.isAirborne(unit,player);
      const terrainVehicle=phase==='expedition'&&layout.streaming&&vehicle&&!airborne;
      const floor=airborne?2.35:vehicle&&!terrainVehicle?0:(terrainVehicle?streaming?.vehicleSurface(px,pz)??footLevel(px,pz):footLevel(px,pz));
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
      // 只替换步行主角。居民、同伴、载具仍使用各自的模型。
      const avatar=phase==='expedition'&&role==='player'&&!vehicle&&global.ExpeditionRoster?.current.asset;
      const expeditionSkin=phase==='expedition'&&role!=='enemy'&&!unit.zombie&&!unit.turret&&!!assets['soldier-ally-tactical-hy3d'];
      const key=vehicle?(VEHICLES[unit.type]?unit.type:'cm34'):avatar?avatar:expeditionSkin?'soldier-ally-tactical-hy3d':'soldier-'+(role==='enemy'?'enemy':'ally')+'-'+troop;
      // 警车 / 卡车这类只有高精度模型的载具没有低模替身，必须始终走 detailed，
      // 否则 rigAsset 会去克隆不存在的 assets[key] 直接抛错。
      const detailed=vehicle?!!assets[detailedModels[key]]&&(!assets[key]||detail.has(unit)):
        !!avatar || balancedInfantry&&!undead&&!fixedTarget&&!emplacement;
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
      const groundFit=terrainVehicle?expeditionVehiclePose(asset,key,px,pz,unit.angle||0,dt,asset.lastGroundFrame===frameNumber-1&&moved<4):null;
      const elevation=groundFit??TrenchTerrain.settle(asset,floor,dt,vehicle?initialized:grounded,airborne||vehicle);
      asset.lastGroundFrame=frameNumber;
      root.position.set(px,elevation,pz);
      // 跳跃：人物整体抬升，接触阴影留在地面。
      const hop=(unit.jumpZ||0)*SCALE;
      if(hop>0)root.position.y=elevation+hop;
      paintContact(px,pz,vehicle?.97:.38,vehicle?.63:.29,unit.angle,
        vehicle&&!terrainVehicle?0:floor);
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
        if(groundFit===null)root.rotation.set(0,-(unit.angle||0),0);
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
        const motion=phase==='expedition'?global.ExpeditionActionMotion?.sample(unit):null;
        if(asset.motion){
          const turn=global.InfantryAnimation.angle;
          const shot=!motion&&item?.kind!=='melee'&&unit.fire>(asset.fire||0)+.035;
          const struck=(unit.hit||unit.flash||0)>(asset.wound||0)+.025;
          asset.fire=unit.fire;asset.wound=unit.hit||unit.flash||0;
          asset.aimFor=shot||role==='player'&&aiming?.40:Math.max(0,(asset.aimFor||0)-dt);
          const active=!motion&&asset.aimFor>0;
          const aimAngle=motion?.angle??unit.angle??0;
          const motionAngle=moved>.004?Math.atan2(dz,dx):aimAngle;
          const target=motion||(active&&Math.abs(turn(motionAngle,aimAngle))>1.07)?aimAngle:motionAngle;
          asset.heading=(asset.heading??target)+turn(asset.heading??target,target)*Math.min(1,dt*(active?16:11));
          root.rotation.y=-asset.heading;
          asset.playing=asset.motion.update(dt,{dx,dz,aim:active,fire:shot,impact:struck,motion,turn:active?-turn(asset.heading,aimAngle):0});
          if(role==='enemy')pickable.push({unit,asset});
          return
        }
        if (moved>.001) {
          if (role==='player'&&(keys.a||keys.d||keys.w||keys.s)) {
            asset.moveAngle=Math.atan2(Number(!!keys.s)-Number(!!keys.w),Number(!!keys.d)-Number(!!keys.a));
          } else asset.moveAngle=unit.angle||0;
        }
        const baseAngle=moved>.003 ? (asset.moveAngle??unit.angle??0) : unit.angle||0;
        const facing=motion?.angle??baseAngle;
        root.rotation.y=-facing;
        const yaw=motion?motion.arc*.18:-((unit.angle||0)-baseAngle);
        asset.phase+=moved*5.3;
        const stride=Math.min(.70,(moved/Math.max(dt,.016))*.114);
        pose(asset.torso,vertical,yaw);
        if(!motion&&item?.kind!=='melee'&&unit.fire>(asset.fire||0)+.04)asset.recoil=.10;
        asset.fire=unit.fire;
        asset.recoil=Math.max(0,(asset.recoil||0)-dt*.65);
        asset.arms.forEach((arm,i)=>pose(arm,swing,motion?motion.arc*(i===0?.92:.34):asset.recoil));
        if(motion)asset.playing={upper:motion.kind,actionPhase:motion.phase};
        else if(asset.playing?.actionPhase)asset.playing=null;
        if(asset.weapon)asset.weapon.position.x=motion?0:-asset.recoil*.28;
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
      homeView?.sync(global.ExpeditionMode.state.baseLevel,actor);
      const dt=lastFrame ? Math.min(.06,(frame.now-lastFrame)/1000) : .016;
      if(lodgers&&global.ExpeditionMode.state.life){
        const people=global.ExpeditionLife.residents(global.ExpeditionMode.state.life);
        lodgers.sync(people,dt,Math.hypot(actor.x-330,actor.y-749)<1050);
      }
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
          // Hold thin trim at ~1,050 px for a 1280 px viewport; ease downward only under sustained load.
          if(fps<23)slowIntervals++;else if(fps>28)slowIntervals=0;
          const floor=software?.58:slowIntervals>=3?.72:.82;
          resolution=Math.max(Math.min(maxResolution,floor,resolution),resolution-.09)
        }else if(fps>40&&!software){
          slowIntervals=0;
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
          const next=entry.id.startsWith('base-orchard-')?(entry.farActive?12:15):(entry.farActive?30:36);
          entry.farActive=(root.position.x-px)**2+(root.position.z-pz)**2>(next*SceneScale.metre)**2;
          root.visible=!entry.farActive;farRoot.visible=entry.farActive;
        }
        if(entry.npc){syncNpcActor(entry.npc,dt);continue}
        if(mixer&&(root.position.x-px)**2+(root.position.z-pz)**2<25**2)mixer.update(dt);
      }
      const smoothing=initialized?1-Math.exp(-dt*11):1;
      followX+=(px-followX)*smoothing;
      followZ+=(pz-followZ)*smoothing;
      const driven=frame.player.inVehicle;
      const groundY=driven&&!(phase==='expedition'&&layout.streaming&&!layout.isAirborne(driven,frame.player))?0:(driven?streaming?.vehicleSurface(px,pz)??footLevel(px,pz):footLevel(px,pz));
      const terrainFocus=layout.streaming&&hyZoneAt(px/SCALE,pz/SCALE);
      followFloor+=(groundY*(terrainFocus?.98:.52)-followFloor)*smoothing;
      const a=PITCH[view]*Math.PI/180;
      let approachDistance=0;
      for(const b of builtDistricts){
        const dx=Math.max(b.x0-px/SCALE,0,px/SCALE-b.x1);
        const dz=Math.max(b.y0-pz/SCALE,0,pz/SCALE-b.y1);
        approachDistance=Math.max(approachDistance,1-smooth01(Math.hypot(dx,dz)/270));
      }
      streetZoom+=(approachDistance-streetZoom)*(initialized?1-Math.exp(-dt*3):1);
      // Keep the campaign lens in Expedition. Ease out slightly near dense blocks,
      // especially while driving, without shrinking the actor as the district streams in.
      const districtAllowance=phase==='expedition'?(view?(driven?3.3:2.2):(driven?2.6:.8)):(view?6.6:driven?4.9:1.55);
      const distance=(view ? 17 : 14.8)+streetZoom*districtAllowance;
      const focusZ=followZ-2.15;
      camera.position.set(followX,followFloor+Math.sin(a)*distance,focusZ+Math.cos(a)*distance);
      camera.lookAt(followX,followFloor,focusZ);
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      cullVillage(px,pz);
      if(!initialized||frame.now-lastShadow>125){
        lights.position.set(followX-17,24,focusZ+14);
        lights.target.position.set(followX,0,focusZ);
        if(renderer.shadowMap.enabled)lights.shadow.needsUpdate=true;
        lastShadow=frame.now
      }
      contacts.count=0;
      syncObstacles(frame.covers,actor);
      for(const view of districtViews.values()){
        const q=view.root.position;
        const near=Math.abs(q.x-px)<10&&q.z>=pz-7&&q.z<pz+view.height+16;
        fadeObstruction(view,near&&hidesActor(view.shape,view.height+q.y,actor));
      }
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
      for(const id of districtViews.keys())retireDistrict(id);
      expeditionProps.clear();
      lodgers?.dispose();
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
      inspectExpeditionNpc:id=>{
        const matches=[];
        scene.traverse(node=>{
          const visual=node.userData.expeditionNpc;
          if(visual?.id===id)matches.push({asset:visual.asset,visible:node.visible});
        });
        return matches;
      },
      streamStats:()=>streaming?.stats()||null,
      streamChunks:()=>streaming?.groups()||[],
      streamVisited:()=>streaming?.visited()||[],
      streamCovers:()=>streaming?.covers()||[],
      debugScene:()=>scene,
      homeReady:level=>homeView?.ready(level),
      // Rebuild the current player's rig with independent bones, sharing the
      // exact geometry, cloth texture, material treatment and animation set.
      makeLodger,
      interiorKit:()=>assets['hy-shelter'],
      interiorPlayer:unit=>{
        const surface=actors.get(unit);
        if(!surface?.assetKey || unit.inVehicle)throw Error('地面主角尚未就绪');
        const key=surface.assetKey;
        const rig=rigAsset(key,false,!!surface.detailed);
        rig.assetKey=key;
        return rig;
      },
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
       cameraView:()=>view===1?'wide':'near',
       setCameraView:value=>{if(value==='near'||value==='wide')view=Number(value==='wide');return PITCH[view];},
    };
  }

  global.CampaignPreview3D = Object.freeze({ preload, loadAssets, openSurface, create });
})(globalThis);
