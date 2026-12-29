# 木屋画面与操作检查

## 固定机位对照

左为 Blender Cycles 参考，右为 Chrome 中的实时三维。两边都用[场景清单](src/view/cabin.json)中同名机位的坐标和视场角，窗扇关闭，炉火点着。源图和实拍都是 1440 × 810，CSS 视口同为 1440 × 810，设备像素比为 1。对照图将两侧等比缩小到 800 × 450。

| 镜头 | 参照 | 并排实拍与观察 |
| --- | --- | --- |
| 入口 | [Cycles](art/cycles/entry.jpg) | 窗框两侧的冷杉遮住海岸，冰山入水处透青光。右手的炉子和左手的台面都在视野内。 [对照](docs/verification/entry.jpg) |
| 炉边 | [Cycles](art/cycles/hearth.jpg) | 烟管衬着窗景和木墙，炉台薄边和柴架之间有空隙。实时火焰偏橙，参考图的火芯更亮，地板上的暖光铺得更广。 [对照](docs/verification/hearth.jpg) |
| 手冲台 | [Cycles](art/cycles/counter.jpg) | 从近处可辨认壶嘴、磨把、滤杯与米色陶杯。灯下木纹和台腿接触处的阴影可见。 [对照](docs/verification/counter.jpg) |
| 座位 | [Cycles](art/cycles/seat.jpg) | 两侧冷杉框出冰山，实时画面更容易看清树梢的积雪，水面的倒影被波纹打散。 [对照](docs/verification/seat.jpg) |

从[设计图册](docs/design/angles/README.md)的六张定稿图中选取 A、F、C、D 四个机位进行对照。设计稿约为 1672 × 941，实时实拍为 1440 × 810，等比缩到同宽并排检查。D 机位的设计稿里热咖啡已放到边桌，固定机位实拍使用器具的初始位置。 [四组设计稿对照](docs/verification/design-angles.jpg)

## 近距离看材质

这些图使用游戏的实时渲染器，拍摄时隐藏界面。近景相机可以靠近物件，实际游玩时玩家会受到家具阻挡。

- [树墩边几](docs/verification/stump.jpg)的杯印落在锯面上。杯足周围留出平稳的支撑面，边缘有干裂和崩口。[劈柴墩](docs/verification/axe.jpg)的缺口更深，斧痕集中在劈砍区。
- [手冲壶](docs/verification/pot.jpg)和[门把手](docs/verification/handle.jpg)的抛光面能映出灯光。氧化区域较暗，反射更散。环境倒影取自加载时的室内画面，开窗时不会重新采集。
- [纸火柴盒](docs/verification/matches.jpg)有独立的纸套和内托。[豆罐](docs/verification/beans.jpg)里能看见咖啡豆的中缝。
- [窗外全景](docs/verification/panorama.jpg)中，雪松从近岸延伸到坡下。海面的波纹会扰动冰壁倒影。

## 生产页面实拍

以 1440 × 900、设备像素比 1 运行键盘回放。首屏左下的 12 px 提示为一行，先说如何移动和找劈柴墩。上方用 14 px 系统字显示温度和按钮。提示板的深色底能压住木纹和海面的背景变化。点火后，动作提示位于炉口下方。依次放滤纸、加粉、注水、搁壶和端杯时，动作提示指出当前目标。

- [未点火的入口](docs/verification/cold-start.jpg)
- [点火后的炉门与提示](docs/verification/lit-stove.jpg)
- [水线、滤纸和壶嘴](docs/verification/bloom.jpg)
- [端咖啡坐下的窗景与操作键](docs/verification/seated.jpg)
- [放在边桌上的咖啡与杯口蒸汽](docs/verification/side-table.jpg)
- [390 × 780 窗口中的帮助与浏览器拒绝锁定鼠标后的提示](docs/verification/narrow.jpg)

## 运行检查

- 干净目录按锁文件安装，64 项单测和生产构建通过。入口脚本最小化后约为 688 kB，超过 Vite 默认的 500 kB 提示阈值。经 gzip 压缩后约为 179 kB。
- Chrome 在同一局走完两杯。第一杯入座后放下并取回咖啡，开关窗，并推进三分钟游戏时间。点按钮或按 H 收起帮助后，可以直接按空格起身。
- 键盘回放检查低画质、失焦取消劈柴、14 种音效、静音和暂停。1440 × 900 下，低画质将绘制尺寸降为 1008 × 630。界面文字尺寸和相机视野不变。回放没有捕获 HTTP 错误、请求失败或控制台错误。
- 独立桌面 Chrome 两次实际切换标签。进入后台时音频挂起。正常游戏切回时自动恢复，先按 Esc 暂停再切回时须点击回到木屋。测试启动 Chrome 时加入 `--disable-backgrounding-occluded-windows`。
- 拒绝锁定鼠标后，按住左键拖动可转向手冲台。390 × 780 下，温度和工具栏分开显示，帮助按钮和拖动提示都能读到。
- Windows、Linux、Safari、Firefox 与实际触屏设备未检查。

## 下载量和帧间隔

实测用 Apple M1、16 GB 内存、macOS 27.2.1 和 Chrome 159.0.8154.113。WebGL 使用 ANGLE Metal。默认画质下的视口为 1440 × 900，设备像素比为 1。

新建 Chrome 配置后访问本地生产预览。入口页面和 18 个资源共传输 22,940,626 字节，包含响应头。木屋模型的 gzip 响应体为 21,804,081 字节，解压后为 30,399,648 字节。首次启用声音直接使用已经下载的 14 个文件。

在入口固定机位测了三轮，每轮实际运行 60 秒。各轮都维持三块柴、热壶蒸汽和降雪。三轮帧间隔 p95 分别为 16.7、16.7 和 16.8 毫秒。这个结果适用于该设备和机位。

## 资源与重建

生产页面从仓库内的 [GLB 模型](public/cabin/cabin.glb)、[火焰图](public/cabin/flame.png)和 [14 个音效](public/audio/)加载场景。GLB 内嵌 38 张贴图。[场景清单](src/view/cabin.json)中的锚点和碰撞盒均可在模型中按名称找到。

按 [Blender 重建步骤](README.md#在-blender-重建木屋)可生成 `cabin.blend`、GLB、火焰图和参考渲染。用 Blender 5.2.1 导出两次，两份 GLB 的 SHA-256 一致，两份火焰图也一致。
