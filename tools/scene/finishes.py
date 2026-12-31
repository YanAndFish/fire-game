"""按表面的成形方式生成细节贴图。绿色通道表示粗糙度，蓝色通道表示金属度。"""

import numpy as np


def finishes(save, normals):
    """用同一组高度和磨损分布决定高光的形状和明暗。"""
    rng = np.random.default_rng(3854)
    size = 256
    y,x = np.mgrid[:size,:size]
    grain = rng.standard_normal(x.shape)

    def noise(radius):
        """将周期噪声按指定半径平滑，拼接处两边的取样相连。"""
        frequency = np.fft.fftfreq(size)
        weight = np.exp(-2*np.pi**2*radius**2*(frequency[:,None]**2+frequency[None,:]**2))
        values = np.fft.ifft2(np.fft.fft2(grain)*weight).real
        return values/np.std(values)

    def surface(name, relief, roughness, metal=0):
        """输出法线和共用 UV 的材质参数。"""
        normals(name+"-normal",relief,1)
        save(name+"-finish",np.dstack((np.ones_like(x),roughness,metal+np.zeros_like(x))),raw=True)

    fine, medium, wide = noise(.93),noise(3.4),noise(13)
    # 铸铁上的砂眼收光，发黑层覆盖较薄的凸起会露出金属。
    pits = np.clip(-fine-1.15,0,1)
    scale = np.clip(.45+.21*medium+.13*wide+.32*pits,0,1)
    surface("Iron",.087*fine-.22*pits+.095*medium,.39+.31*scale+.022*grain,.85-.71*scale)
    save("casting",(.074-.039*scale)[...,None]*[.88,.93,1.08])

    # 槽体有同向的浅抛光纹和干燥后留下的水印。小五金的抛光纹更细。
    lines = rng.standard_normal((size,1)) + .46*grain
    stains = np.zeros_like(grain)
    for _ in range(42):
        u,v = rng.uniform(0,size,2)
        r = rng.uniform(1.2,6)
        distance = np.hypot((x-u+128)%256-128,(y-v+128)%256-128)
        stains += np.exp(-((distance-r)/.84)**2) * rng.uniform(.18,1)
    surface("Steel",.024*lines+.024*stains,.282+.042*lines+.021*wide+.17*stains,.97-.14*stains)
    surface("Pewter",.013*grain+.042*fine,.236+.041*fine+.046*medium,.91-.04*wide)
    # 烧成的瓷釉有轻微的橘皮起伏。素陶底部的小孔会打散反光。
    surface("Enamel",.019*medium+.007*fine,.18+.016*medium+.008*grain)
    surface("Clay",.107*grain+.067*fine,.76+.082*fine)
    surface("Leather",.19*np.abs(fine+.21*medium)+.13*medium,.53+.064*medium+.061*grain)
    surface("Slate",.15*np.tanh(2*medium+.94*wide)+.026*grain,.58+.076*medium+.052*grain)

    # 布面交替露出经纬纱，毛毯的起绒盖住一部分编织纹。
    along = np.cos(np.pi*x/4)
    across = np.cos(np.pi*y/4)
    loops = np.cos(np.pi*x/2+.24*fine)+np.sin(np.pi*y/2+.42*medium)
    surface("Linen",.24*np.abs(along-across)+.038*grain,.82+.062*along*across+.043*fine)
    # 粗纱有长短不一的竹节。经线比纬线深，交叉处交替凸起。
    warp = np.cos(np.pi*x/4+.16*medium)
    weft = np.cos(np.pi*y/4+.21*fine)
    slub = .52*grain.mean(axis=0)[None,:]+.32*grain.mean(axis=1)[:,None]
    thread = .074*(warp+weft)+.078*np.abs(warp-weft)+slub+.056*grain
    save("flax",(.77+thread+.025*wide)[...,None]*[1,.966,.913])
    surface("Flax",thread+.11*np.abs(warp-weft),.79+.054*fine-.09*thread)
    surface("Rug",.19*loops+.11*grain+.12*fine,.86+.039*loops+.032*medium)
    surface("Wool",.14*grain+.13*fine+.064*loops,.89+.038*fine+.018*loops)
    surface("Twill",.1*grain+.143*np.cos((abs(x%32-16)+y)*np.pi/4),.82+.055*medium+.034*grain)
