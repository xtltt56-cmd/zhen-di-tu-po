(function (global) {
  'use strict';

  function create(T, { batchMeshes = true } = {}) {
    const geometry = {
      box: new T.BoxGeometry(1, 1, 1),
      tyre: new T.CylinderGeometry(1, 1, 1, 20),
      sphere: new T.SphereGeometry(1, 12, 8),
      bevel: new T.CylinderGeometry(.76, 1, 1, 4).rotateY(Math.PI / 4),
    };
    const materials = new Map();
    const baked = [];
    function material(color, options = {}) {
      const { metalness = 0, roughness = .92, unlit = false } = options;
      const key = [color, metalness, roughness, unlit].join(':');
      if (!materials.has(key)) {
        const Mat = unlit ? T.MeshBasicMaterial : T.MeshStandardMaterial;
        const values = unlit ? { color } : { color, metalness, roughness };
        materials.set(key, new Mat(values));
      }
      return materials.get(key);
    }
    function mesh(parent, shape, mat, x, y, z, sx, sy, sz) {
      const object = new T.Mesh(geometry[shape], typeof mat === 'number' ? material(mat) : mat);
      object.position.set(x, y, z);
      object.scale.set(sx, sy, sz);
      parent.add(object);
      return object;
    }
    const box = (parent, ...args) => mesh(parent, 'box', ...args);
    const ball = (parent, ...args) => mesh(parent, 'sphere', ...args);
    const cylinder = (parent, ...args) => mesh(parent, 'tyre', ...args);
    const group = () => new T.Group();

    function batch(parent, shadows=true) {
      if (!batchMeshes) return;
      const byMaterial = new Map();
      for (const child of parent.children.slice()) {
        if (!child.isMesh || Array.isArray(child.material) || child.material.transparent) continue;
        if (!byMaterial.has(child.material)) byMaterial.set(child.material, []);
        byMaterial.get(child.material).push(child);
      }
      for (const [mat, objects] of byMaterial) {
        if (objects.length===1) {
          objects[0].castShadow=shadows;
          objects[0].receiveShadow=true;
          continue;
        }
        const sources=objects.map(object=>{
          object.updateMatrix();
          const copy=object.geometry.index ? object.geometry.toNonIndexed() : object.geometry.clone();
          return copy.applyMatrix4(object.matrix);
        });
        const combined=T.mergeGeometries(sources);
        sources.forEach(value=>value.dispose());
        if (!combined) continue;
        const mesh=new T.Mesh(combined,mat);
        mesh.castShadow=shadows;
        mesh.receiveShadow=true;
        baked.push(combined);
        parent.remove(...objects);
        parent.add(mesh);
      }
    }

    function soldier(side, type, { integratedWeapon = true } = {}) {
      const root = group();
      const torso = group();
      root.add(torso);
      torso.position.y = .74;
      const uniform = side === 'enemy' ? 0x78664c : 0x647257;
      const vest = side === 'enemy' ? 0x77644c : 0x8e8665;
      const badge = side === 'enemy' ? 0xb87b59 : 0x7bafad;
      const rubber = 0x373b34;
      const skin = 0xb89872;
      ball(torso, uniform, 0, .17, 0, .23, .32, .20);
      box(torso, vest, .084, .18, 0, .30, .35, .34);
      box(torso, 0x434937, -.18, .21, 0, .20, .39, .30);
      for (const s of [-1,1]) {
        box(torso,0x69694e,.046,.373,s*.113,.288,.037,.049);
        box(torso,0x727257,-.173,.17,s*.159,.123,.262,.034);
        for(let i=0;i<4;i++) box(torso,0xaaa178,.245,.095+i*.058,s*.111,.009,.016,.075);
      }
      box(torso, rubber, 0, -.03, 0, .35, .075, .32);
      for (const z of [-.104, 0, .104]) box(torso, 0xaca17a, .249, .11, z, .063, .12, .071);
      box(torso, badge, -.291, .23, 0, .022, .075, .20);
      const head=group();
      head.position.set(.04,.46,0);
      torso.add(head);
      ball(head, skin, .008, .05, 0, .124, .154, .117);
      ball(head, side === 'enemy' ? 0x534331 : 0x545c43, -.021, .154, 0, .152, .111, .15);
      ball(head, 0x38342b, .003, .107, 0, .147, .022, .152);
      box(head, 0x323a36, .108, .075, 0, .043, .05, .199);
      box(head, 0x616350, -.142, .123, -.016, .031, .056, .116);
      for (const side of [-1,1]) {
        box(torso,badge,.021,.299,side*.229,.126,.083,.022);
        if(type==='sniper')box(torso,0x454e34,-.093,.365,side*.139,.22,.085,.16);
      }
      if(type==='mg')box(torso,0x5a5843,.04,.07,-.223,.23,.19,.116);
      const socket=group();
      socket.position.set(.33,.20,.064);
      torso.add(socket);
      const arms=[];
      for (const s of [-1, 1]) {
        const arm=group();
        arm.position.set(.035,.283,s*.208);
        torso.add(arm);
        ball(arm, uniform, 0,0,0, .12, .128, .092);
        const upper = box(arm, uniform, .085, -.103, s*.012, .12, .29, .121);
        upper.rotation.z = .4;
        const wrist=group();
        wrist.position.set(.128,-.126,s*-.068);
        arm.add(wrist);
        const forearm = box(wrist, vest, .115,0,0, .256, .092, .089);
        forearm.rotation.y = s * .32;
        ball(wrist, skin, .216,.002,s*-.042, .054, .045, .047);
        batch(wrist);batch(arm);
        arms.push({arm,wrist});
      }
      if (integratedWeapon) {
        const gunLength = type === 'mg' || type === 'sniper' ? .57 : .43;
        box(torso, 0x353b33, .39, .201, .064, .37, .074, .077);
        box(torso, 0x333a32, .692, .201, .064, gunLength, .034, .041);
        box(torso, 0x2a2f2a, .406, .13, .064, .074, .104, .05);
        box(torso, 0x242b29, .41, .263, .064, type === 'sniper' ? .156 : .063, .034, .042);
        if(type==='mg'){
          box(torso,0x4a4e3c,.22,.15,.13,.18,.13,.15);
          for(let i=0;i<6;i++)box(torso,0xa38a58,.28+i*.021,.185,.17,.014,.033,.026);
          for(const side of [-1,1])box(torso,0x393d35,.61,.14,.064+side*.046,.018,.13,.024).rotation.x=side*.34
        }
      }
      if(type==='engineer'){
        const pack=cylinder(torso,0x4b5941,-.242,.24,.208,.071,.68,.071);
        pack.rotation.z=.215;
        cylinder(torso,0x282e27,-.311,.564,.208,.087,.067,.087).rotation.z=.215;
        for(const h of [.084,.403])box(torso,0x918360,-.222,h,.17,.093,.049,.146)
      }
      const legs = [];
      for (const s of [-1, 1]) {
        const leg = group();
        leg.position.set(-.018, .74, s * .105);
        root.add(leg);
        box(leg, uniform, 0, -.175, 0, .183, .36, .159);
        box(leg, vest, .07, -.295, 0, .067, .102, .13);
        const shin = group();
        shin.position.y = -.34;
        leg.add(shin);
        box(shin, uniform, 0, -.145, 0, .145, .32, .145);
        box(shin, rubber, .044, -.344, 0, .235, .105, .15);
        box(shin, 0x656050, .047, -.388, 0, .236, .026, .151);
        batch(shin);batch(leg);
        legs.push({ leg, shin });
      }
      batch(head);batch(torso);
      return { root, torso, head, socket, arms, legs, phase: 0, height: 1.42, pickHeight: .84 };
    }

    function equipment(type) {
      const root=group();
      const metal=0x333c37, dark=0x232a26, tan=0xa19878, wood=0x8c6548, olive=0x657350;
      const tube=(x,y,z,r,length,color)=> {
        const part=cylinder(root,color,x,y,z,r,length,r);
        part.rotation.z=Math.PI/2;
        return part;
      };
      if(type==='rpg'||type==='stinger'){
        const oliveTube=type==='stinger';
        tube(.17,.035,0,oliveTube?.068:.045,.80,oliveTube?olive:wood);
        tube(.57,.035,0,oliveTube?.081:.077,.17,metal);
        tube(-.25,.035,0,.064,.12,dark);
        box(root,dark,.083,-.049,0,.066,.12,.06);
        box(root,oliveTube?tan:dark,.13,.102,.045,.13,.061,.068);
      }else{
        const long=type==='sniper', pump=type==='shotgun', heavy=type==='lmg';
        const finish=long||pump?wood:metal;
        box(root,finish,-.11,-.014,0,.20,.087,.061);
        box(root,metal,.115,.015,0,.27,heavy?.104:.082,.073);
        box(root,dark,.085,-.072,0,.061,.128,.050).rotation.z=-.25;
        box(root,finish,.309,.006,0,pump?.26:.189,.064,.065);
        tube(long?.48:.40,.024,0,heavy?.029:.023,long?.57:pump?.46:.36,dark);
        if(long){
          tube(.14,.097,0,.028,.20,metal);
          tube(.235,.097,0,.036,.082,dark);
          box(root,dark,.15,.058,0,.104,.03,.04);
        }else if(heavy){
          box(root,olive,.18,-.064,.078,.17,.139,.144);
          for(const side of [-1,1])box(root,dark,.43,-.044,side*.044,.026,.139,.028).rotation.x=side*.23;
        }else if(!pump){
          box(root,dark,.21,-.074,0,.077,.111,.05).rotation.z=.22;
          box(root,tan,.097,.064,0,.102,.038,.049);
        }
      }
      batch(root);
      return root;
    }

    function projectile(type) {
      const root=group();
      const steel=material(0x686c66,{metalness:.45,roughness:.45});
      const olive=material(0x6d7750,{metalness:.24,roughness:.71});
      const nickel=material(0xb3b8ac,{metalness:.39,roughness:.4});
      const dark=0x333d38;
      const tube=(material,x,length,radius,shape='tyre')=>{
        const part=mesh(root,shape,material,x,0,0,radius,length,radius);
        part.rotation.z=-Math.PI/2;
      };
      if(type==='grenade'){
        ball(root,olive,0,0,0,.139,.151,.141);
        box(root,steel,.01,.099,0,.073,.059,.098);
        box(root,dark,.073,.02,0,.027,.112,.065);
      }else if(type==='shell'){
        tube(steel,-.025,.26,.038);
        tube(nickel,.128,.071,.038,'bevel');
        tube(0xab8052,-.117,.029,.043);
      }else{
        const guided=type==='missile';
        const length=guided?.57:.44;
        tube(guided?olive:steel,-.047,length,.051);
        tube(nickel,length*.52,.172,.052,'bevel');
        tube(0xaa935b,.115,.032,.053);
        tube(dark,-length*.52,.064,.057);
        for(const rotation of [0,Math.PI/2]){
          box(root,steel,-length*.43,0,0,.128,.216,.019).rotation.x=rotation;
          if(guided)box(root,olive,.122,0,0,.11,.188,.016).rotation.x=rotation;
        }
      }
      batch(root);
      return root;
    }

    function humvee() {
      const root=group(),wheels=[];
      const main=0x697454, shade=0x4d563f, tyre=0x242823, glass=material(0x415657,{metalness:.28,roughness:.36});
      box(root,shade,0,.34,0,1.96,.29,.80);
      box(root,main,.12,.55,0,1.55,.27,.86);
      box(root,main,.56,.70,0,.61,.14,.86).rotation.z=-.13;
      box(root,shade,.90,.53,0,.105,.25,.82);
      box(root,0x3d4435,.971,.39,0,.084,.086,.91);
      for(let i=-3;i<=3;i++)box(root,tyre,.958,.58,i*.061,.016,.119,.031);
      box(root,main,-.19,.852,0,.77,.35,.75);
      box(root,glass,.218,.890,0,.046,.242,.659).rotation.z=-.16;
      box(root,main,.216,.89,0,.058,.25,.031).rotation.z=-.16;
      box(root,shade,-.20,1.039,0,.82,.064,.84);
      box(root,main,-.715,.668,0,.33,.078,.80);
      for(const side of [-1,1]){
        box(root,main,-.735,.75,side*.372,.37,.164,.082);
        for(const x of [-.39,-.005]){
          box(root,glass,x,.9,side*.379,.299,.186,.027);
          box(root,shade,x,.684,side*.423,.283,.13,.025);
        }
        box(root,0xc7ba8c,.962,.614,side*.306,.024,.078,.127);
        box(root,0x8f5d41,-.973,.572,side*.33,.023,.087,.09);
        for(const x of [-.63,.59]){
          const wheel=group();
          wheel.position.set(x,.245,side*.425);
          root.add(wheel);
          cylinder(wheel,tyre,0,0,0,.249,.188,.249).rotation.x=Math.PI/2;
          cylinder(wheel,shade,0,0,side*.104,.136,.045,.136).rotation.x=Math.PI/2;
          for(const offset of [-.049,.049])box(wheel,0x7b8069,offset,0,side*.13,.030,.031,.013);
          batch(wheel);
          wheels.push(wheel);
        }
      }
      batch(root);
      return {root,wheels,height:1.08,pickHeight:.66};
    }

    function apache() {
      const root=group(),turret=group(),main=group(),tail=group();
      const shell=0x525d48,trim=0x3a4438,dark=0x2a312b,glass=material(0x456266,{metalness:.35,roughness:.28});
      mesh(root,'bevel',shell,.17,.57,0,1.48,.61,.65).rotation.y=Math.PI/2;
      box(root,shell,-.78,.63,0,1.42,.196,.24).rotation.z=-.115;
      box(root,trim,-1.43,.827,0,.25,.49,.129).rotation.z=-.24;
      box(root,glass,.52,.883,0,.41,.24,.49).rotation.z=-.22;
      box(root,glass,.08,.915,0,.39,.274,.45);
      box(root,shell,-1.25,.665,0,.28,.084,1.02);
      for(const side of [-1,1]){
        box(root,shell,-.03,.532,side*.58,.37,.091,.73);
        box(root,trim,-.16,.723,side*.388,.68,.263,.284);
        for(const offset of [.49,.67]){
          const payload=projectile('missile');
          payload.position.set(.09,.42,side*offset);
          payload.scale.setScalar(.66);
          root.add(payload);
        }
        cylinder(root,dark,.313,.209,side*.372,.142,.111,.142).rotation.x=Math.PI/2;
        box(root,trim,.245,.342,side*.299,.094,.28,.068);
      }
      cylinder(root,dark,-.1,.964,0,.063,.25,.063);
      cylinder(root,dark,-1.23,.189,0,.088,.089,.088).rotation.x=Math.PI/2;
      turret.position.set(.68,.32,0);
      cylinder(turret,trim,0,0,0,.106,.128,.106);
      box(turret,dark,.174,-.017,0,.329,.045,.055);
      main.position.set(-.103,1.108,0);
      tail.position.set(-1.47,.944,.112);
      for(let i=0;i<4;i++){
        const blade=group(),heading=i*Math.PI/2;
        blade.rotation.y=heading;
        box(blade,dark,.861,0,0,1.66,.025,.147);
        main.add(blade);
        const tailBlade=group();
        tailBlade.rotation.z=heading;
        box(tailBlade,dark,.192,0,0,.35,.065,.027);
        tail.add(tailBlade);
      }
      cylinder(main,trim,0,0,0,.091,.095,.091);
      cylinder(tail,trim,0,0,0,.071,.094,.071).rotation.x=Math.PI/2;
      root.add(turret,main,tail);
      batch(turret);batch(root);
      return {root,turret,wheels:[],rotors:[main,tail],height:1.2,pickHeight:.79};
    }

    function apc() {
      const root = group();
      const green = material(0x777b55, { metalness: .32 });
      const dark = material(0x414b36, { metalness: .3 });
      const steel = material(0xa3a384, { metalness: .45 });
      const black = material(0x2e3029, { roughness: .99 });
      const optic = material(0x40686b, { metalness: .5, roughness: .3 });
      mesh(root, 'bevel', dark, -.035, .49, 0, 1.28, .35, .76);
      mesh(root, 'bevel', green, .01, .68, 0, 1.36, .37, .76);
      box(root, green, -.145, .817, 0, 1.20, .12, .70);
      const nose = box(root, green, .637, .678, 0, .47, .12, .71);
      nose.rotation.z = -.22;
      box(root, dark, .858, .49, 0, .13, .17, .78);
      box(root, dark, -.782, .61, 0, .075, .37, .75);
      box(root, green, -.834, .598, 0, .04, .29, .53);
      box(root, steel, -.861, .61, .16, .017, .08, .045);
      for (const z of [-.29,.29]) {
        box(root, material(0xd9cb90), .915, .53, z, .03, .065, .105);
        box(root, material(0x773c30), -.838, .68, z, .02, .055, .092);
        box(root, optic, .498, .829, z, .15, .045, .085);
      }
      const wheels = [];
      for (const side of [-1, 1]) {
        box(root, dark, -.04, .594, side * .489, 1.61, .107, .12);
        box(root, green, -.04, .711, side * .455, 1.65, .10, .13);
        box(root, steel, -.045, .664, side * .525, 1.26, .018, .026);
        for (const i of [-.65,-.22,.21,.64]) {
          const pivot = group();
          root.add(pivot);
          pivot.position.set(i, .252, side * .478);
          for (const [r, w, z, mat] of [[.233,.15,0,black],[.139,.048,side*.083,dark],[.089,.028,side*.112,steel],[.043,.03,side*.132,dark]]) {
            cylinder(pivot, mat, 0, 0, z, r, w, r).rotation.x = Math.PI / 2;
          }
          for (let j = 0; j < 18; j++) {
            const a = j * Math.PI / 9;
            box(pivot, 0x45473d, Math.cos(a)*.229, Math.sin(a)*.229, .035, .022, .018, .069).rotation.z = a+.27;
            box(pivot, 0x45473d, Math.cos(a+.10)*.229, Math.sin(a+.10)*.229, -.037, .024, .018, .073).rotation.z = a-.25;
          }
          for (let j=0;j<6;j++){
            const a=j*Math.PI/3;
            cylinder(pivot,dark,Math.cos(a)*.104,Math.sin(a)*.104,side*.135,.011,.014,.011).rotation.x=Math.PI/2;
          }
          batch(pivot);
          wheels.push(pivot);
        }
      }
      for (let i = 0; i < 7; i++) box(root, dark, -.535 + i*.049, .889, -.265, .019, .009, .165);
      cylinder(root, dark, -.05, .903, 0, .309, .10, .309);
      const turret = group();
      turret.position.set(-.035, .956, 0);
      root.add(turret);
      mesh(turret, 'bevel', green, -.04, .151, 0, .68, .31, .72);
      box(turret, dark, .276, .119, 0, .27, .224, .28);
      box(turret, optic, .198, .29, -.221, .18, .126, .111);
      box(turret, dark, -.306, .17, 0, .24, .23, .476);
      cylinder(turret, dark, -.097, .321, -.12, .133, .048, .133);
      cylinder(turret, green, -.18, .332, .136, .101, .047, .101);
      for (const [x, r, length, mat] of [[.508,.069,.45,dark],[.805,.041,.46,steel],[1.067,.057,.094,dark]]) {
        cylinder(turret, mat, x, .146, 0, r, length, r).rotation.z = Math.PI / 2;
      }
      for (const z of [-.348,.348]) {
        for (let i = 0; i < 3; i++) {
          const detail = cylinder(turret, dark, .06-i*.084, .195+i*.023, z, .025, .14, .025);
          detail.rotation.z = -Math.PI / 4;
        }
      }
      for (const z of [-.48,.48]) for (const px of [-.61,-.38,.04,.35,.61]) {
        box(root,steel,px,.734,z,.044,.028,.029);
        box(root,dark,px+.027,.686,z,.125,.015,.016);
      }
      box(root,steel,-.818,.775,0,.014,.018,.38);
      box(root,dark,-.825,.851,-.243,.052,.11,.089);
      for(const z of [-.244,.229]) box(turret,steel,-.253,.283,z,.093,.023,.028);
      box(root, dark, -.613, 1.02, .28, .022, .29, .022).rotation.z = -.21;
      box(root, dark, -.633, 1.26, .28, .012, .32, .012).rotation.z = -.21;
      batch(turret);batch(root);
      return { root, turret, wheels, height: 1.44, pickHeight: .85 };
    }

    function tracked(type) {
      const abrams=type==='m1',bmpt=type==='bmpt',heavy=abrams||bmpt,root=group();
      const paint=material(abrams?0x989077:0x6d7758,{metalness:.32});
      const trim=material(abrams?0x696451:0x4d5944,{metalness:.34});
      const edge=material(0x888b7f,{metalness:.55,roughness:.64});
      const rubber=material(0x292e28,{roughness:1});
      const glass=material(0x4d7174,{metalness:.52,roughness:.24});
      const width=heavy?1.22:.98,length=heavy?2.46:2.07;
      const deck=abrams?.84:.71,trackRadius=abrams?.245:.213;
      const wheels=[];
      mesh(root,'bevel',paint,0,deck-.22,0,length*.66,deck-.12,width*.74);
      box(root,paint,-.16,deck,.0,length*.78,.18,width*.79);
      box(root,paint,length*.37,deck-.084,0,.46,.17,width*.78).rotation.z=-.29;
      box(root,trim,-length*.455,deck-.19,0,.19,.22,width*.79);
      for(const side of [-1,1]){
        const z=side*width*.455;
        box(root,rubber,0,.25,z,length*.90,.38,width*.211);
        for(let i=0;i<Math.floor(length/.065);i++){
          const x=-length*.44+i*.06;
          for(const y of [.043,.455]){
            box(root,i%3?rubber:trim,x,y,z,.049,.029,width*.207);
            box(root,trim,x,y+.021,z,.013,.015,width*.145)
          }
        }
        for(let i=0;i<(heavy?7:6);i++){
          const wheel=group();root.add(wheel);
          wheel.position.set((i/((heavy?7:6)-1)-.5)*length*.78,.25,z);
          cylinder(wheel,rubber,0,0,0,trackRadius,width*.193,trackRadius).rotation.x=Math.PI/2;
          cylinder(wheel,trim,0,0,side*.116,trackRadius*.75,.035,trackRadius*.75).rotation.x=Math.PI/2;
          cylinder(wheel,edge,0,0,side*.139,trackRadius*.33,.027,trackRadius*.33).rotation.x=Math.PI/2;
          for(let n=0;n<6;n++){
            const a=n*Math.PI/3;
            cylinder(wheel,edge,Math.sin(a)*.105,Math.cos(a)*.105,side*.147,.013,.013,.013).rotation.x=Math.PI/2
          }
          batch(wheel);
          wheels.push(wheel);
        }
        const skirts=abrams?7:5;
        for(let i=0;i<skirts;i++){
          const x=(i/(skirts-1)-.5)*length*.76,zOuter=side*width*.535;
          box(root,i%2?paint:trim,x,deck-.15,zOuter,length*.76/skirts+.039,.28,.052);
          box(root,edge,x-.035,deck-.056,zOuter+side*.028,.028,.022,.015);
          box(root,rubber,x+.04,deck-.27,zOuter+side*.028,.071,.013,.012)
        }
        box(root,glass,length*.338,deck+.021,side*width*.25,.147,.047,.105);
        box(root,0xaca58c,length*.465,deck-.17,side*width*.32,.025,.069,.081)
      }
      for(let i=0;i<11;i++)box(root,trim,-.52+i*.043,deck+.099,.34,.022,.015,.17);
      const turret=group();turret.position.set(abrams?.025:.135,deck+.14,0);root.add(turret);
      cylinder(turret,trim,0,.008,0,abrams?.42:.30,.089,abrams?.42:.30);
      mesh(turret,'bevel',paint,-.042,.164,0,abrams?1.34:.82,abrams?.34:.24,width*.93);
      const cheek=abrams?.48:.31;
      for(const side of [-1,1]){
        box(turret,paint,.25,.168,side*width*.32,cheek,.253,width*.255).rotation.y=side*.34;
        box(turret,trim,-.36,.157,side*width*.40,.42,.196,.085);
        for(let i=0;i<4;i++)box(turret,edge,-.50+i*.072,.212,side*width*.447,.016,.049,.016)
      }
      box(turret,trim,.432,.157,0,.31,.19,.25);
      const muzzle=abrams?1.87:bmpt?1.23:1.34;
      for(const lateral of bmpt?[-.116,.116]:[0]){
        for(const [distance,r,barLength,color] of [[.69,.079,.60,trim],[muzzle*.75,.048,muzzle*.52,paint],[muzzle,.068,.12,trim]]){
          cylinder(turret,color,distance,.162,lateral,bmpt?r*.64:r,barLength,bmpt?r*.64:r).rotation.z=Math.PI/2;
        }
      }
      if(bmpt)for(const side of [-1,1]){
        box(turret,trim,.035,.215,side*.52,.57,.23,.24);
        box(turret,edge,.335,.215,side*.52,.04,.168,.173);
      }
      cylinder(turret,trim,-.13,.345,.19,.153,.065,.153);
      box(turret,glass,.163,.353,-.21,.21,.12,.12);
      box(turret,trim,-.55,.295,0,.31,.079,.41);
      for(let i=0;i<5;i++)box(turret,edge,-.66+i*.049,.34,0,.019,.016,.34);
      box(turret,trim,-.51,.52,-.32,.017,.42,.017).rotation.z=.17;
      batch(root);batch(turret);
      return {root,turret,wheels,height:abrams?1.61:1.42,pickHeight:.85};
    }

    function building(cover, scale) {
      const root = group();
      const type = cover.model;
      const warehouse = type === 'warehouse';
      const command = type === 'command';
      const w = cover.footprint.w*scale, d = cover.footprint.h*scale;
      if(type==='bunker'){
        const concrete=0x8f8e80,shade=0x696c62;
        box(root,shade,0,.15,0,w,.30,d);
        box(root,concrete,0,.64,-.085,w*.98,.87,d-.17);
        box(root,concrete,0,1.13,0,w*.94,.29,d*.94);
        box(root,0x343930,-w*.15,.71,d*.49,w*.53,.13,.042);
        box(root,0x484a40,w*.292,.43,d*.49,w*.18,.73,.044);
        box(root,shade,w*.292,.85,d*.493,w*.26,.13,.056);
        batch(root);
        return {root,width:w,depth:d,height:1.28};
      }
      const h = warehouse ? 2.27 : command ? 2.54 : 1.62;
      const wall = warehouse ? 0x9c9881 : command ? 0x9c927b : 0x9b9275;
      const frame = 0x605f50;
      const roof = warehouse ? 0x5d6460 : command ? 0x666a5b : 0x776454;
      box(root, 0x696357, 0, .055, 0, w + .1, .11, d + .1);
      box(root, wall, 0, h/2, 0, w, h, d);
      box(root, 0x736d5b, 0, .13, 0, w+.028, .26, d+.028);
      box(root, roof, 0, h + .077, 0, w+.15, .16, d+.15);
      for (const side of [-1, 1]) {
        const z = side * (d/2 + .018);
        box(root, frame, 0, h-.16, z, w+.017, .073, .044);
        for (const xf of [-.42,-.18,.18,.42]) {
          if (warehouse && Math.abs(xf) < .2) continue;
          box(root, frame, w*xf, h*.58, z, w*.137, h*.234, .057);
          box(root, 0x424d46, w*xf, h*.58, z + side*.034, w*.115, h*.188, .014);
          box(root, 0x99998a, w*xf, h*.58, z + side*.045, .022, h*.19, .02);
        }
        box(root, frame, 0, h*.36, z, w*(warehouse?.34:.17), h*.70, .069);
        if (warehouse) for (let i = 0; i < 7; i++) box(root, 0x77776a, 0, h*.1 + i*h*.083, z+side*.04, w*.324, .03, .022);
        box(root, 0xa29d8b, 0, h*.745, z, w*.37, .045, .078);
      }
      for (const side of [-1, 1]) for (const z of [-d*.42,d*.42])
        box(root, frame, side*(w*.497+.015), h*.47, z, .072, h*.94, .14);
      for (let i = 0; i < Math.round(w/.21); i++)
        box(root, warehouse ? 0x737771 : 0x8c7d67, -w/2 + i*.21, h+.168, 0, .027, .035, d+.14);
      box(root, 0x52574d, -w*.26, h+.23, d*.22, .48, .135, .34);
      for (let i = 0; i < 4; i++) box(root, 0x8f9381, -w*.26, h+.304, d*.12+i*.053, .41, .018, .019);
      if (command) {
        cylinder(root, 0x4d5148, w*.3, h+.62, 0, .029, .93, .029);
        box(root, 0x4d5148, w*.3, h+1.03, 0, .62, .022, .024);
      }
      batch(root);
      return { root, width: w, depth: d, height: h };
    }

    function fieldCover(cover, scale) {
      const root = group();
      const size = cover.r * scale;
      if (cover.type === 'sand') {
        for (let row = 0; row < 3; row++) for (let i = 0; i < 4; i++) {
          const bag = ball(root, (row+i)%2 ? 0x857757 : 0x9b8c64, (i-1.5)*size*.34 + (row%2)*size*.11, .104+row*.162, Math.sin(i)*size*.15, size*.235, .095, size*.33);
          bag.rotation.y = (i%2 ? .18 : -.13);
        }
      } else {
        box(root, 0x686249, 0, .28, 0, size*1.30, .56, size*1.18);
        for (const z of [-.35, 0, .35]) box(root, 0x9a8d63, 0, .572, z*size, size*1.27, .041, size*.028);
        for (const x of [-.49,.49]) box(root, 0x4c573e, x*size, .588, 0, .081, .043, size*1.21);
        box(root, 0x493e31, 0, .31, size*.598, size*.24, .052, .022);
      }
      batch(root);
      return root;
    }

    function trainingTarget(){
      const root=group();
      const body=0xb9a17d,edge=0x494838,frame=0x645e48;
      for(const side of [-1,1]){
        box(root,frame,-.055,.44,side*.20,.085,.86,.073);
        box(root,frame,.02,.045,side*.20,.40,.09,.092);
      }
      box(root,edge,0,.87,0,.080,.64,.66);
      box(root,edge,0,1.27,0,.080,.21,.31);
      for(const side of [-1,1]){
        box(root,body,side*.045,.87,0,.015,.58,.60);
        box(root,body,side*.045,1.27,0,.015,.181,.27);
        for(const [diameter,depth,color] of [[.39,.055,0x634941],[.27,.060,0xd6bb92],[.14,.065,0x924d37]]){
          cylinder(root,color,side*depth,.92,0,diameter,.007,diameter).rotation.z=-Math.PI/2;
        }
      }
      batch(root);
      return root;
    }

    function dispose() {
      Object.values(geometry).forEach(value => value.dispose());
      materials.forEach(value => value.dispose());
      baked.forEach(value=>value.dispose());
    }
    return { mesh, material, box, ball, cylinder, group, soldier, equipment, projectile, apc, tracked, humvee, apache, building, fieldCover, trainingTarget, batch, dispose };
  }

  global.CampaignPreviewModels = Object.freeze({ create });
})(globalThis);
