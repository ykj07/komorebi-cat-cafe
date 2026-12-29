# 森间猫咖 · 日光小筑 3D (Komorebi Cat Café v10.0)

一款使用 **Three.js (WebGL 3D) + Vite + TypeScript + Web Audio API** 打造的治愈系 3D 开放山谷与海岸探索 × 放置经营小游戏。

🔗 **在线直达游玩（v10.0 绘本光影精雕版）**：https://ykj07.github.io/komorebi-cat-cafe/?v=10.0

## v10.0 绘本光影精雕大升级（全山谷高精森林 + 动漫骨骼主角 + 渐变天空与光尘）

- **👧 动漫骨骼主角换装**：主角替换为 17 骨骼 PBR 动漫少女（`anime-gamer-girl`，支持 `idle-a / walk / jog` 平滑过渡），彻底告别粗糙卡通造型。
- **🌲 全山谷森林 & 景观全员精模化**：所有基础几何体松树、橡树、秋枫树、河岸岩石全部换装高精 PBR 3D 模型（`pine_tree_hd` / `oak_tree_hd` / `maple_tree_hd` / `rock_hd`）；北侧凉亭换为白色雕花木质凉亭（`gazebo_hd`）；庭院新增高精法式圆桌（`bistro_table_hd`）、吧台手冲咖啡机（`coffee_maker_hd`）、蓝紫盛放绣球花丛（`hydrangea_hd`）与日式石灯笼（`lantern_hd`）。
- **🌤️ 512px 绘本草地/石板/陶瓦/水波纹理 + 渐变天空穹顶 + 2048px 阴影**：草地、石板、屋顶瓦片与河面全部升级至 512px 精细手绘法线/凹凸贴图；新增随昼夜流转的渐变天空着色器与庭院浮光微尘。

## v9.1 灵敏度修复 + 骨骼动画步态 + 高精小生物

- **🎯 镜头灵敏度**：第一人称视角改为指数平滑阻尼 + 单帧位移上限，消除抖动/甩飞；新增灵敏度滑杆（0.3–2.0）、快捷 −/+ 按钮与 Y 轴反转，狙击镜自动降灵敏度。
- **🚶 主角骨骼动画**：主角换为带骨骼的写实人物（Idle / Walk / Run 动画交叉淡入，播放速度与真实移速匹配），加入加减速惯性与转弯侧倾。
- **🦊 野生动物真实步态**：赤狐、柴犬、花鹿、羊驼使用骨骼走/跑/吃草动画，先转身再起步；白鹳、火烈鸟、鹦鹉拥有扑翼动画。
- **🐝 高精蜜蜂/蝴蝶/采集物**：蜜蜂、蝴蝶、蜂巢、蘑菇、蓝莓、松果换成 PBR 精模；猫咪与访客改为朝向前进方向的灵动小跑与步伐摆动。

## v9.0 全场高精 PBR 3D 模型大换血（21 个全贴图精模 + Meshoptimizer 极速优化）

- **🐱 5 只猫咖猫咪全员替换为写实高精 PBR 模型**：
  - 橘猫年糕（`cat_mochi.glb`）、奶牛猫奥利奥（`cat_oreo.glb`）、布偶猫云朵（`cat_cloud.glb`）、三花猫团子（`cat_dango.glb`）、黑猫煤球（`cat_soot.glb`）全部升级为带 3 通道 PBR 贴图（反照率 / 法线 / 粗糙度）的精细雕塑 3D 猫咪！
- **🐻 5 种动物访客 + 主角 + 野生动物群全面高精化**：
  - 动物访客（柴犬、小赤狐、白兔、小棕熊、猫头鹰）与可操控主角（红帽衫 3D 动漫少年 `player_avatar.glb`）全部换装高精 PBR 模型；
  - 山谷新增高精花鹿（`deer_hd.glb`）、赤狐、柴犬、骨骼动画白羊驼及灯塔上空盘旋的 3D 海鸥（`seagull_hd.glb`）。
- **🎯 第一人称 Blender 精雕 AWP 狙击枪 & AK-47 步枪**：
  - 物品栏 3 号槽升级为 **Blender 精雕军绿 AWP 狙击枪（`awp_hd.glb`）**（含战术手套、长枪管、高倍光学瞄具、拉栓柄），支持右键 / `F` 切换 **4× 光学密位狙击镜** 射击草坪木靶与海面浮标；
  - 物品栏 4 号槽升级为 **Blender 精雕 AK-47 步枪（`ak47_hd.glb`）**。
- **🏝️ 海岸灯塔、双帆游艇、海岸椰树、早樱树、垂柳与石砌许愿井全套换精模**：
  - 南部海湾灯塔升级为带黄铜舷窗、木门与浪花底座的螺旋红白灯塔（`lighthouse_hd.glb`），港湾停泊高精双帆游艇（`sailboat_hd.glb`），搭配高精椰树、早樱树、溪岸垂柳与石砌许愿井。
- **⚡ 60FPS 性能优化**：所有高精模型均经 **Meshoptimizer 误差保留简化（每模型 ~4,200 平滑三角面）+ 512px WebP 3 通道 PBR 贴图压缩**（总资源从 28.9 MB 压至 3.8 MB），兼顾细腻画面与秒开流畅度。

## 3D 模型开源协议致谢

- 高精 PBR 动物、角色、灯塔、帆船、树木与许愿井 `.glb` 模型源自 **Mint Free 3D Models**（`mintdotgg/free-3d-models`，**CC0-1.0 Universal** 公共领域协议）；
- Blender 精雕 AWP 狙击枪与 AK-47 步枪模型源自 `StarKnightt/counter-strike-in-browser`（**MIT License**）；
- 骨骼动画羊驼/幼鹿/小丑鱼/手枪/钓竿模型源自 **Quaternius**（**CC0-1.0 Universal**）；
- 骨骼动画主角模型源自 `kelvinbiffi/agentopolis`（**MIT License**）；柴犬源自 **Quaternius**（CC0）；
- 赤狐 `Fox.glb` 源自 **Khronos glTF-Sample-Assets**（CC0 / CC-BY 4.0，原作者 PixelMannen & tomkranis）；
- 白鹳、火烈鸟、鹦鹉源自 **three.js examples**（MIT License，原作 mirada / ro.me）。

## 本地运行与构建

```bash
npm install
npm run dev
npm run build
```
