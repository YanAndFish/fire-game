# 极夜木屋

桌面浏览器打开炉边灯光样片后，点按 **炉火** 可以点燃或熄灭。点按 **窗户** 可以开关窄窗扇。炉火熄灭后，窗边冷光和桌灯提供照明。

## 启动

安装 Node.js 24 以上版本和 pnpm 12.9.1。在项目目录执行下面两条命令。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

在支持 WebGL 2 的桌面浏览器中打开终端给出的地址。运行 `pnpm test` 检查炉火参数、窗扇节点和贴图。运行 `pnpm build` 生成 `dist/`。

## 重建灯光样片

使用 Blender 5.2。把 `CABIN_CACHE` 设为工作卷上的绝对路径。如果终端找不到 `blender`，把 `BLENDER_BIN` 设为 Blender 可执行文件的绝对路径。

```sh
CABIN_CACHE=/path/to/work-volume/cabin-cache ./tools/blender/render-sample.sh
```

脚本生成带材质的 `public/cabin/lighting.glb` 和单独加载的火焰贴图 `public/cabin/flame.png`，并将 Blender 工程和贴图源文件放在 `CABIN_CACHE`。脚本用 Cycles CPU 从同一个相机渲染[点火参考图](docs/lighting/fire-on.jpg)和[熄火参考图](docs/lighting/fire-off.jpg)。传入 `--output /path/to/output` 可将导出文件和渲染输出到另一个目录。

## 场景坐标

浏览器使用米制坐标。地面为 `y=0`，主窗位于 `z≈-3`，镜头面向 `-Z`，左侧是手冲台，右侧是炉子。Blender 将浏览器坐标 `(x, y, z)` 转成 `(x, -z, y)`。

| 节点或设置 | 用途 |
| --- | --- |
| `src/view/sample.json` | 供 Blender 和浏览器读取的相机与光源参数 |
| `WindowSash` | 窄窗扇铰链，Three.js 绕本地 Y 轴转动 |
| `WindowInteraction` | 窗把手前的操作位置 |
| `StoveInteraction` | 炉门前的操作位置 |
| `FireEmber_*` | 炉膛内受火势驱动的余烬 |
