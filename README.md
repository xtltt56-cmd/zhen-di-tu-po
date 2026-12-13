# 阵地突围

《阵地突围》是一款浏览器端俯视角军事战术射击游戏，包含普通闯关、训练场、丧尸模式、战线模式和同机双人战线模式。

## 日常试玩 16 · 地下基地六区

自由远征的地下基地扩为六张独立地图，从地面基地按 H 进入换乘厅，到对应门前按 F。工坊三级开放，水处理与应急区四级开放。此次更新也包含出战角色选择及地下六区的材质、家具与陈设打磨。

这是日常试玩更新，不是正式发行验收。六区已有离线切换和读档短测，长时间运行与经典模式完整结算仍待验。

## 在线游玩与下载

- [在线运行最新版本](https://xtltt56-cmd.github.io/zhen-di-tu-po/)
- [下载最新 Windows 游戏包（ZIP）](https://github.com/xtltt56-cmd/zhen-di-tu-po/releases/latest/download/zhen-di-tu-po-latest.zip)
- [查看所有版本与更新记录](https://github.com/xtltt56-cmd/zhen-di-tu-po/releases)

每次 `main` 分支有新的提交时，GitHub Actions 会从当前根目录源码重新生成可运行 ZIP，并更新上面的“最新版本”下载地址，同时部署 GitHub Pages。因此用户不需要下载旧的 `release/` 快照来获取新版本。

## 快速开始

直接双击根目录的 `启动阵地突围.bat`，或用浏览器打开 `index.html`。

如果需要使用可分发版本，请下载上方最新 Windows 游戏包，解压后运行其中的 `启动阵地突围.bat`。

## 出战准备

选择模式或关卡后，先查看出战准备页中的任务目标、开局信息、可用单位及操作提示，再点击“确认出战”或按 Enter 进入战斗。按 Esc 或点击返回可回到首页；从选关进入时会回到原选关界面。准备期间不会推进战斗，也不会购买或生成部队。

同机双人模式由红方按 Enter、蓝方点击“蓝方点击准备”分别确认；双方都准备好后才开始计时与获得收入。单方准备后可以再次操作取消。重开对局也会重新等待双方准备。

战役准备页会显示各关固定的进入点、关键地标、主路线和撤离点，但不会预先生成随机障碍或敌军；其余模式仍显示各自的战场关系示意。准备页读取现有游戏配置，不额外更改兵种数值、价格、关卡限制或存档。

## 战役导航与通路

普通闯关的九关均有固定主路线与两处可辨认地标。随机掩体不会封住主路线，关卡生成后会检查进入点、两处地标和撤离点之间是否存在满足主战坦克碰撞半径的通路；与建筑重叠的敌军和补给会重新放到可站立位置。战斗 HUD 显示当前追踪目标的方向和直线距离，小地图标出路线；任务完成后追踪目标切换为撤离点。训练场、丧尸和战线模式的玩法不受这套战役导航规则影响。

可运行 `node tools/test_campaign_navigation.js` 对九关尺寸进行随机布局与封路回归检查。

## 边境哨站 3D 样板

在首页选择「战役行动」，点击「试玩 3D 样板」进入。默认使用 47° 斜俯视透视镜头，按 C 可切换为 63°。沿公路驾驶 CM34 或步行走侧翼战壕，抵达检查点后清理营区，迎击来自北侧的反击，再进入标记的撤离区。按 F 上下车，WASD 移动，鼠标瞄准射击。按 T 查看全图，按 Tab 查看武器库存或载具模块。看图和暂停期间停止作战计时。样板单独结算。

3D 地图规模为 2200 × 1520。除了哨站、公路和步兵侧线，还可沿南部绕行道经过补给场前往东部转运站。完成反击阶段后，沿公路前往东部撤离区。Blender 场景源文件为 `art/preview-3d/border-outpost-terrain.blend`，道路和地标位置取自样板配置。

南侧入口固定部署 CM34、T-90M 和 HSTV-L。出战准备页的「额外试驾载具」可选悍马、M1、BMPT 或阿帕奇，选中的车辆停在入口东南侧。近距离按 F 上下车。步兵按 1–6 或 Q/E 切换武器，手持模型与 HUD 同步。

在仓库根目录运行 `node tools/build_preview_blueprint.mjs`，然后用 Blender 4.5 执行 `blender --background --factory-startup --python-exit-code 1 --python tools/build_preview_terrain.py -- tmp/preview-asset-blueprint.json art/preview-3d`，最后运行 `node tools/pack_preview_assets.mjs` 刷新运行包。

机枪与步枪使用高速示踪线，坦克炮弹、RPG 火箭、制导导弹和手雷使用独立 3D 表现。阿帕奇挂载与飞行导弹共享建模几何，原件位于 `art/preview-3d/projectile-missile.blend`。东部转运站有一辆无人装甲靶车可测试锁定和命中。弹道仍使用关卡平面碰撞，曳光、尾烟和闪光按视距限制渲染。

俯视战场的步兵根据致命伤害播放中弹、车辆撞击或爆炸动作。狙击弹在击倒一名步兵后可继续命中后一名目标，行驶的地面载具只会撞伤敌对步兵。倒地模型和爆炸碎片会自动清理。

3D 模型在确认出战后按当前模式和选定载具加载。3D 显示需要 WebGL 2。若设备不支持，会直接进入 2D 视图。进入 3D 时按建筑轮廓和车体朝向判定碰撞。试玩模型附带在发行包内，Windows 启动脚本和在线页面都使用同一套模型。

在首页选择「训练场」，点击「试玩 3D 训练场」可试驾全部七种载具，并使用固定步兵靶和装甲靶。O 重置靶标，P 恢复补给。在靶区练习前可通过 T 查看导航。

- `art/preview-3d/` 保存可编辑的 Blender 文件与 GLB。双方的步枪兵、机枪兵、狙击兵和工兵分别使用 `soldier-阵营-兵种` 模型，共用骨骼名称。六种手持武器各有独立的 `weapon-*` 文件。
- 替换人物时保留 `UpperBody` 下的 `WeaponSocket` 与原骨骼命名。替换武器时保持原点对齐握持点、模型向 +X。载具模型沿用各自的炮塔、车轮或旋翼节点与前向约定。碰撞轮廓由关卡和载具配置提供。
- 替换 GLB 后运行 `node tools/test_preview_assets.js`、`node tools/pack_preview_assets.mjs`，再在 3D 样板中检查挂点、姿态、比例和碰撞。
- `node tools/test_preview_collision.js` 检查墙角、载具窄口、弹道与固定路线。
- `art/preview-3d/*-runtime.glb` 为运行用轻量载具模型，配对的 `*-runtime.blend` 可继续编辑。用 `tools/optimize_preview_vehicle.py -- 输入.glb 输出文件名（不含扩展名） 目标三角面数` 在 Blender 后台从已绑定 GLB 导出新版本。M1A2、BMPT 和阿帕奇的来源为本机素材库中对应型号的已绑定 GLB。
- `art/preview-3d/infantry-runtime/` 与 `art/preview-3d/weapon-runtime/` 中的步兵和装备将外观颜色合并到各自的一个材质。步兵保留骨骼和持枪挂点。可在现有生成命令中指定相应输出目录，并追加 `--compact-colors` 重建。
- `zombie-walker`、`zombie-runner`、`zombie-brute`、`zombie-titan`、`zombie-factory`、`frontline-hq`、`frontline-wall` 和 `frontline-breach` 的 Blender 源文件供丧尸和战线模式使用。
- `tools/verify_preview_browser.js` 和 `tools/verify_training_3d_browser.js` 覆盖两种 3D 入口的实机验证。`tools/profile_preview_3d_browser.js` 使用第九关的单位总量建立静态渲染压力场景。
- 使用 `npm ci` 与 `npm run build:preview-runtime` 重建固定版本的 3D 运行库。
- 运行 `node tools/build_preview_blueprint.mjs` 生成建模数据。在 Blender 4.5 中执行 `blender --background --factory-startup --python tools/build_preview_blender.py -- tmp/preview-asset-blueprint.json art/preview-3d infantry`。最后的名称对应资产文件名，随后运行 `npm run build:preview-assets` 打包样板使用的 GLB。

### 正式模式的可选 3D

- 战役行动、训练场、丧尸围城、战线指挥及本地双人均可在「出战准备」选择战场显示。支持 WebGL 2 的设备首次默认 3D，各模式分别记住玩家选择；不支持 3D 或缺少必要 3D 资源时可继续经典 2D。战役共用同一套关卡目标、评级与存档。
- 战役、训练及丧尸使用斜俯视镜头，战线指挥及本地双人共用侧视场景，保留现有单位卡与键鼠操作。WebGL 中断时，本局继续使用 2D。
- `art/preview-3d/` 下的 `trench-straight`、`trench-entry`、`road-barrier` 和 `fixed-turret` 包含 Blender 源文件与运行 GLB。战壕和路障使用素材库的 D01、P03 参考。四种丧尸的单材质运行 GLB 位于 `art/preview-3d/zombie-runtime/`，包含 Idle、Run、Attack 和原骨骼，可用现有建模命令加 `--compact-colors` 重建。
- 常用建筑与训练靶的单材质模型位于 `art/preview-3d/scenery-runtime/`。俯视模式合批绘制接触阴影；侧视模式在出战时只加载所需的单位与场景资源，地面贴图由俯视模式单独读取。
- `tools/verify_rollout_3d_browser.js` 验证正式战役胜利与存档、训练靶标、丧尸破防和失守、单人战线 WebGL 回退及双人出兵。在本地 HTTP 地址打开游戏，再运行 `playwright-cli run-code --filename tools/verify_rollout_3d_browser.js`。

## 项目结构

战斗界面：普通战役、训练场与丧尸模式共用新的 HUD。底部展示全部六种步兵武器，Q/E 单次按键循环切换，数字 1–6 直接选择；换弹进度显示在正在装填的武器格上。驾驶悍马时仍使用乘员枪械，驾驶坦克时改为显示 3/4/5 主炮弹种、装填与防御状态。暂停和出战准备期间不会切换玩家武器。

- `index.html`：游戏入口、关卡与 Canvas 运行层。
- `src/`：性能、音频、存档、设置、寻路、战斗反馈和战线双人模式等模块。
- `assets/`：人物、载具、建筑、地形和界面素材。
- `assets/environment-v5/`：战场场景素材；战役、训练场与丧尸模式使用俯视物件，单人/双人战线共用侧视背景。
- `tools/`：平衡分析、回归检查和可视化验证脚本。
- `output/`：平衡分析笔记本、设计说明和已生成的验证记录。
- `release/`：历史可分发快照；客户使用请优先下载上方的 latest Release。

`tools/package_game.py` 是无第三方依赖的分发打包脚本；它只复制运行游戏所需的入口、模块和正式素材，不会把测试截图、浏览器缓存或本地临时目录放进客户下载包。

## 说明

本仓库不包含 `tmp/` 和 `.playwright-cli/`，这些目录只保存本地生成缓存、浏览器状态和临时文件，可能包含敏感令牌或不适合发布的运行数据。
