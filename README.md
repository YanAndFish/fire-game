# 极夜木屋

在桌面浏览器中走进极夜里的木屋。劈柴生火，手冲咖啡，再端着杯子到窗前看雪。场景布局见[设计图册](docs/design/README.md)。

## 启动

使用 Node.js 24 以上版本和 pnpm 12.9.1。在仓库根目录执行下面两条命令。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

用支持 WebGL 2 的桌面浏览器打开终端给出的地址。

| 操作 | 用法 |
| --- | --- |
| 移动 | WASD |
| 环顾 | 按住左键拖动，或按方向键 |
| 操作 | 瞄准后按 E，或用左键点物品。劈柴需要按住。 |
| 喝咖啡 | 入座后按 F，或点击喝咖啡按钮 |
| 起身 | 入座后按空格，或点击起身按钮 |
| 暂停 | Esc，或点右上角的暂停按钮 |
| 声音 | M，或点右上角的声音按钮 |
| 帮助 | H，或点右上角的帮助按钮。面板里有下一步提示和画质开关。 |

从入口右侧的木墩开始。劈好后低头拾柴，把柴放进炉膛。拿上入口小桌的桦皮卷和火柴盒，回炉边放入桦皮并划火柴。左边的小窗可以开关。室温显示在墙上温度计和左上角。

烧水时可以磨豆。水开后提壶，先在滤杯中注入少量热水闷蒸。等提示变化后按住 E 注水，松手即可停下。水凉了就把壶放回炉顶加热。冲好后把壶放回手冲台，再拿起杯子到窗边坐下。入座后可转头、开关窗，也可把咖啡放在边桌上。

喝完后起身，从手冲台提起水壶。重新装水、烧水和备料，就能在同一局冲第二杯。

画面卡顿时，按 H 打开帮助，开启 **低画质**。再点一次可恢复默认画质。低画质减小渲染分辨率，界面文字大小与操作方式保持一致。

## 验证生产构建

运行 `pnpm test` 检查行走、模拟和模型。运行 `pnpm build` 生成 `dist/`，再运行 `pnpm preview` 预览生产构建。

构建会在模型旁生成 `cabin.glb.gz`。本地生产预览会为支持 gzip 的浏览器发送压缩副本。如果使用其他静态服务器，请为 `cabin.glb` 启用 gzip 并设置对应的响应头。

安装 Chrome 后运行 `pnpm test:e2e`。测试会构建并启动本机预览，用键盘在同一局冲两杯咖啡。测试也会检查坐姿操作、画质切换、静音和暂停。使用 Chromium 或其他位置的 Chrome 时，将 `CHROME_BIN` 设为浏览器可执行文件的绝对路径。要保存实拍，将 `CABIN_SCREENSHOTS` 设为输出目录。

实拍、四个 Blender 机位的对照和测试结果见[画面与操作检查](design-qa.md)。

## 在 Blender 重建木屋

使用 Blender 5.2。将 `CABIN_CACHE` 指向工作卷上的专用制作目录。如果终端找不到 `blender`，将 `BLENDER_BIN` 设为 Blender 可执行文件的绝对路径。

```sh
CABIN_CACHE=/path/to/work-volume/cabin-cache ./tools/scene/build.sh
```

脚本读取 `art/` 中的松木、羊毛毯和极夜天幕贴图。几何、材质和环境遮蔽由 `tools/scene/` 生成。大工程和临时文件都写入制作目录，打开其中的 `cabin.blend` 即可修改模型。

默认在 `public/cabin/` 下生成模型 `cabin.glb`、火焰贴图 `flame.png` 和反弹光数据 `indirect.bin`。调整固定灯的位置、亮度或家具布局后请一起重新生成这三个文件。

Cycles 使用 CPU 渲染四个镜头，输出到 `art/cycles/`。用 `--output /path/to/output` 指定另一处输出目录。用 `--views seat --width 960 --samples 4` 只渲染座位小图。只导出模型时传入空的 `--views`。

## 检查光照和材质

站在门旁朝水槽看，入口壁灯能照到前腿外侧和靠门的短横撑。桌面下方更深的位置会被木板遮住。[同机位实拍](docs/verification/low.jpg)和[关闭入口灯直射的实拍](docs/verification/low-dark.jpg)都保留了固定灯的一次反弹光。

- 壁灯和台灯的光强与有效范围由 `lights` 中的 `intensity` 和 `reach` 控制。点光源按距离平方衰减，接近有效范围时逐渐减到零。详见 [Three.js 点光源](https://threejs.org/docs/pages/PointLight.html)。
- 固定家具的阴影在加载时计算。反弹光按 `indirect` 中的空间尺寸和采样数量烘焙。游戏按位置和表面朝向取样。移动水壶会改变它的受光，桌上没有随壶移动的实时投影。
- 钢盆、铸铁和黄铜用不同的法线与粗糙度贴图控制高光。氧化区和裸露金属的反光有区别。详见 [Filament 材质参数](https://google.github.io/filament/main/materials.html)。
- 杯子的釉层使用独立的清漆高光，织物边缘使用纤维反光。参数说明见 [Three.js 物理材质](https://threejs.org/docs/pages/MeshPhysicalMaterial.html)。
- 金属和器皿反射加载时拍下的室内环境。固定窗用镜像相机跟随玩家移动。小窗转开后单独按玻璃朝向计算环境反光。

## 读取坐标和节点

[场景清单](src/view/cabin.json)以米为单位。原点在房间中央地面，Y 轴向上，入口朝向 −Z。Blender 将浏览器坐标 `(x, y, z)` 转成 `(x, -z, y)`。

- `cameras` 给出各镜头的位置、目标和垂直视场角。浏览器在窄屏下加大视场角。
- `anchors` 使用世界坐标，和 GLB 中的同名节点一一对应。
- `colliders` 的 `min` 和 `max` 是碰撞盒的两个对角。GLB 中的对应节点以 `Collider_` 开头。

| 节点 | 操作 |
| --- | --- |
| `WindowSash`、`Curtain` | 窗扇绕本地 Y 轴转动 65 度时向室外开启。窗帘的原点在悬挂处。 |
| `Axe`、`ChopLog`、`SplitLogs` | 斧柄末端是挥斧轴心。整段木头和劈好的柴分别显示。 |
| `StoveDoor`、`FireLog1` 至 `FireLog3`、`FireTinder` | 炉门沿左铰链旋转。三段木柴和火绒可单独显示。 |
| `FireSource`、`StoveTop`、`Mercury` | 火苗中心在炉床上方。壶底落在炉顶锚点。温度计从红柱底部向上缩放。 |
| `Kettle`、`KettleLid`、`Spout`、`Faucet` | 移动壶底时盖子和出水口跟随。水龙头的出水位置固定。 |
| `HandMill`、`GrinderHandle` | 磨把绕手磨中心的本地 Y 轴转动。 |
| `Brewer`、`FilterPaper`、`CoffeeGrounds`、`WetGrounds` | 滤杯里只有一张纸。粉床有干湿两种外观。 |
| `Cup`、`CoffeeInCup` | 杯底是拾放原点，杯内液面跟随杯子。 |
| `Seat`、`SideTable` | 标记椅面和边几上的放杯位置。 |
