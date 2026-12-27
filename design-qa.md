# 木屋画面与操作检查

## 固定机位对照

左为 Blender Cycles 参考，右为 Chrome 中的实时三维。两边都用[场景清单](src/view/cabin.json)中同名机位的坐标和视场角，窗扇关闭，炉火点着。源图和实拍都是 1440 × 810，CSS 视口同为 1440 × 810，设备像素比为 1。对照图将两侧等比缩小到 800 × 450。

| 镜头 | 参照 | 并排实拍与观察 |
| --- | --- | --- |
| 入口 | [Cycles](art/cycles/entry.jpg) | 窗框两侧的冷杉遮住海岸，冰山入水处透青光。右手的炉子和左手的台面都在视野内。 [对照](docs/verification/entry.jpg) |
| 炉边 | [Cycles](art/cycles/hearth.jpg) | 烟管衬着窗景和木墙，炉台薄边和柴架之间有空隙。实时火焰偏橙，参考图的火芯更亮，地板上的暖光铺得更广。 [对照](docs/verification/hearth.jpg) |
| 手冲台 | [Cycles](art/cycles/counter.jpg) | 从近处可辨认壶嘴、磨把、滤杯与蓝色陶杯。灯下木纹和台腿接触处的阴影可见。 [对照](docs/verification/counter.jpg) |
| 座位 | [Cycles](art/cycles/seat.jpg) | 两侧冷杉框出冰山，实时画面更容易看清树梢的积雪，水面的倒影被波纹打散。 [对照](docs/verification/seat.jpg) |

[设计图册](docs/design/angles/README.md)另有 A、F、C、D 四个机位。设计稿约为 1672 × 941，实时实拍为 1440 × 810，等比缩到同宽并排检查。D 机位的设计稿里热咖啡已放到边桌，固定机位实拍使用器具的初始位置。 [四组设计稿对照](docs/verification/design-angles.jpg)

## 生产页面实拍

以 1440 × 900、设备像素比 1 运行键盘回放。首屏左下的 12 px 提示为一行，先说如何移动和找劈柴墩。上方用 14 px 系统字显示温度和按钮。提示板的深色底能压住木纹和海面的背景变化。点火后，动作提示位于炉口下方。依次放滤纸、加粉、注水、搁壶和端杯时，动作提示指出当前目标。

- [未点火的入口](docs/verification/cold-start.jpg)
- [点火后的炉门与提示](docs/verification/lit-stove.jpg)
- [水线、滤纸和壶嘴](docs/verification/bloom.jpg)
- [端咖啡坐下的窗景与操作键](docs/verification/seated.jpg)

## 复核事项

- 从入口走完两杯，第一杯在座位放下并取回咖啡、开关窗，再推进三分钟游戏时间。低画质切换、失焦取消劈柴、静音和暂停通过。回放未捕获 HTTP 错误、请求失败或控制台错误。
- 图册中的暖色反射比实时画面广。实时画面在炉门、板岩右缘和炉前地板保留了暖光，周围能看见窗外蓝光。
- 等待最终主线上的后台、拒锁和窄窗口复测。边桌蒸汽须补近处实拍。未检查 Windows、Linux、Safari、Firefox 或实际触屏设备。

`final result: blocked`
