# 极夜木屋

在桌面浏览器里查看极夜海湾、松木小屋和手冲器具。场景预览可切换四个镜头，按住鼠标左键拖动环顾。场景布局见[设计图册](docs/design/README.md)。

## 启动

使用 Node.js 24 以上版本和 pnpm 12.9.1。在仓库根目录执行下面两条命令。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

用支持 WebGL 2 的桌面浏览器打开终端给出的地址。键位用于检查场景和照明。

| 按键 | 作用 | Cycles 参考图 |
| --- | --- | --- |
| 1 | 从入口看全景窗 | [入口](art/cycles/entry.jpg) |
| 2 | 看炉膛和炉顶 | [炉边](art/cycles/hearth.jpg) |
| 3 | 看手冲台 | [台面](art/cycles/counter.jpg) |
| 4 | 坐在椅子上看海湾 | [座位](art/cycles/seat.jpg) |
| F | 切换炉火照明 | |
| O | 开关左窗 | |

运行 `pnpm test` 检查模拟、模型和滤纸尺寸。运行 `pnpm build` 生成 `dist/`。

## 在 Blender 重建木屋

使用 Blender 5.2。将 `CABIN_CACHE` 指向工作卷上的专用制作目录。如果终端找不到 `blender`，将 `BLENDER_BIN` 设为 Blender 可执行文件的绝对路径。

```sh
CABIN_CACHE=/path/to/work-volume/cabin-cache ./tools/scene/build.sh
```

脚本读取 `art/` 中的松木、羊毛毯和极夜天幕贴图。几何、材质和环境遮蔽由 `tools/scene/` 生成。大工程和临时文件都写入制作目录，打开其中的 `cabin.blend` 即可修改模型。

默认写入 `public/cabin/cabin.glb` 和 `public/cabin/flame.png`。Cycles 使用 CPU 渲染四个镜头，输出到 `art/cycles/`。用 `--output /path/to/output` 指定另一处输出目录。用 `--views seat --width 960 --samples 4` 只渲染座位小图。只导出模型时传入空的 `--views`。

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
