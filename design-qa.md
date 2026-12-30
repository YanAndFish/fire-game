# 木屋画面与操作检查

## 固定机位对照

表格分别链接 Blender Cycles 参考和 Chrome 实拍。两边都用[场景清单](src/view/cabin.json)中同名机位的坐标和视场角，窗扇关闭，炉火点着。源图和实拍都是 1440 × 810，CSS 视口同为 1440 × 810，设备像素比为 1。

| 镜头 | 参照 | 实拍与观察 |
| --- | --- | --- |
| 入口 | [Cycles](art/cycles/entry.jpg) | 窗框两侧的冷杉遮住海岸，冰山入水处透青光。右手的炉子和左手的台面都在视野内。 [对照](docs/verification/entry.jpg) |
| 炉边 | [Cycles](art/cycles/hearth.jpg) | 烟管衬着窗景和木墙，炉台薄边和柴架之间有空隙。实时火焰偏橙，参考图的火芯更亮，地板上的暖光铺得更广。 [对照](docs/verification/hearth.jpg) |
| 手冲台 | [Cycles](art/cycles/counter.jpg) | 从近处可辨认壶嘴、磨把、滤杯与蓝釉陶杯。灯下木纹和台腿接触处的阴影可见。 [对照](docs/verification/counter.jpg) |
| 座位 | [Cycles](art/cycles/seat.jpg) | 两侧冷杉框出冰山，实时画面更容易看清树梢的积雪，水面的倒影被波纹打散。 [对照](docs/verification/seat.jpg) |

从[设计图册](docs/design/angles/README.md)的六张定稿图中选取 A、F、C、D 四个机位进行对照。设计稿约为 1672 × 941，实时实拍为 1440 × 810，等比缩到同宽并排检查。D 机位的设计稿里热咖啡已放到边桌，固定机位实拍使用器具的初始位置。 [四组设计稿对照](docs/verification/design-angles.jpg)

## 近距离看材质

这些图使用游戏的实时渲染器，拍摄时隐藏界面。近景相机可以靠近物件，实际游玩时玩家会受到家具阻挡。

- [水槽和龙头](docs/verification/tap.jpg)的弯管反射暖灯，钢盆内壁有细纹和水痕。[手冲杯](docs/verification/cup.jpg)的釉面和滤纸反光不同。
- [壁灯](docs/verification/sconce.jpg)的灯丝透过玻璃可见。比较[桌腿外侧受光](docs/verification/low.jpg)和[关闭入口灯直射](docs/verification/low-dark.jpg)，前腿外侧有明显亮度变化，横撑下方有阴影。
- [树墩边几](docs/verification/stump.jpg)的杯印落在锯面上。杯足周围留出平稳的支撑面，边缘有干裂和崩口。[劈柴墩](docs/verification/axe.jpg)的缺口更深，斧痕集中在劈砍区。
- [手冲壶](docs/verification/pot.jpg)和[门把手](docs/verification/handle.jpg)的抛光面能映出灯光。氧化区域较暗，反射更散。铜件反射取自加载时拍下的室内画面。
- [纸火柴盒](docs/verification/matches.jpg)有独立的纸套和内托。[豆罐](docs/verification/beans.jpg)里能看见咖啡豆的中缝。
- [窗外全景](docs/verification/panorama.jpg)中，雪松从近岸延伸到坡下。海面的波纹会扰动冰壁倒影。

## 炉火和手冲近景

用同一台相机对准[设计稿](docs/design/01-hearth.jpg)中长柴搭在短柴上的位置。下表是游戏渲染器在指定燃烧步数的实拍。两根柴同时入炉，每秒对应 20 步。

| 时间 | 可见变化 |
| --- | --- |
| [刚点火](docs/verification/fresh.jpg) | 长柴的树皮有起伏，右边短柴露出锯口。 |
| [25 秒](docs/verification/dark.jpg) | 靠近炭床的木纹开始变黑。 |
| [约 1 分 36 秒](docs/verification/red.jpg) | 树皮裂口透红，远离火心的部分较暗。 |
| [3 分 8 秒](docs/verification/ash.jpg) | 炭皮逐渐覆灰，余火从裂缝透出。 |
| [3 分 52 秒](docs/verification/spent.jpg) | 长柴变细，短柴还在发红。 |

[斜看炉门](docs/verification/angle.jpg)能看到烟渍集中在玻璃边缘。炉膛背面向两侧弯曲。[从手冲台看窗户](docs/verification/glass.jpg)可对照室内倒影。

比较[端杯前](docs/verification/rest.jpg)与[端杯后](docs/verification/hand.jpg)，杯底的黑影随杯子离开台面而消失。移开的滤杯落在桌上时有自己的阴影。[手冲近景](docs/verification/brew.jpg)中水流从壶嘴下落到粉床。

## 生产页面实拍

在 1440 × 900 的桌面窗口里，入口标题位于主窗下方。进入游戏后左上角显示室温，画面中央显示准星。瞄准物品时，下方会显示当前动作和按键。按住劈柴时可从准星外圈和下方进度条查看完成度。

- [进入木屋](docs/verification/welcome.jpg)
- [暂停菜单](docs/verification/menu.jpg)
- [操作指南和下一步提示](docs/verification/guide.jpg)
- [按住劈柴时的进度](docs/verification/chop.jpg)
- [未点火的入口](docs/verification/cold-start.jpg)
- [点火后的炉门与提示](docs/verification/lit-stove.jpg)
- [手冲壶和滤纸](docs/verification/bloom.jpg)
- [端咖啡坐下的窗景与操作键](docs/verification/seated.jpg)
- [放在边桌上的咖啡与杯口蒸汽](docs/verification/side-table.jpg)
- [390 × 780 窗口中浏览器拒绝锁定鼠标后的提示](docs/verification/narrow.jpg)
- [模拟触屏上的方向按钮和暂停图标](docs/verification/touch.jpg)

## 运行检查

- 82 项单测和生产构建通过。入口脚本最小化后约为 710 kB，超过 Vite 默认的 500 kB 提示阈值。经 gzip 压缩后约为 187 kB。
- 在本机 Chrome 禁用着色器磁盘缓存后，放入一根柴并点火。记录点火后的 98 帧，WebGL 新链接 0 个着色程序。最慢一帧为 17.8 毫秒。这次测量不包含加载时预热所用的时间。
- Chrome 在同一局走完两杯。第一杯入座后放下并取回咖啡，开关窗，并推进三分钟游戏时间。点按钮或按 H 收起帮助后，可以直接按空格起身。
- 进入木屋后，Chrome 锁定鼠标。移动鼠标能移开准星，再移回劈柴墩。左键按住时出现进度，松手后取消。浏览器释放鼠标或窗口失焦时，游戏进入暂停菜单。
- 按 Esc 暂停后，音频挂起，室温不变。恢复后可以听到声音。回放还检查了 14 种音效、静音和画质切换。1440 × 900 下，「流畅」将绘制尺寸降为 1008 × 630。界面文字尺寸和相机视野不变。
- 在 390 × 780 窗口模拟浏览器拒绝锁定鼠标。移动鼠标能转头，左键操作准星指向的物品。Chrome 模拟触屏检查了进入游戏、打开指南和返回木屋。
- Windows、Linux、Safari、Firefox 与实际触屏设备未检查。

## 下载量和帧间隔

实测用 Apple M1、16 GB 内存、macOS 27.2.1 和 Chrome 159.0.8154.113。WebGL 使用 ANGLE Metal。默认画质下的视口为 1440 × 900，设备像素比为 1。

木屋模型压缩后为 29,462,188 字节，解压后为 42,142,508 字节。反弹光数据为 291,200 字节。预览启用 gzip 时，含音效的首屏资源约为 29.5 MiB。

从入口看向点燃的炉子，壶口冒出蒸汽，窗外有降雪。每轮测量 60 秒，三轮帧间隔的第 95 百分位分别为 33.3、16.8 和 16.8 毫秒，中位数为 16.8 毫秒。

## 资源与重建

生产页面加载 [GLB 模型](public/cabin/cabin.glb)、[反弹光数据](public/cabin/indirect.bin)、[火焰噪声贴图](public/cabin/flame.png)和 [14 个音效](public/audio/)。GLB 内嵌 64 张贴图。[场景清单](src/view/cabin.json)中的锚点和碰撞盒均可在模型中按名称找到。

按 [Blender 重建步骤](README.md#在-blender-重建木屋)可生成可编辑的 Blender 工程、运行所需的场景资源和四个机位的参考渲染。
