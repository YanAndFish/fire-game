"""为抛光黄铜生成零散的磨痕和氧化斑。"""

import numpy as np


def brass_maps(save, normals):
    """把磨亮的握持区放在贴图中间。两边对应套筒和翻边附近的积垢。"""
    rng = np.random.default_rng(4703)
    size = 512
    v, u = np.mgrid[0:size, 0:size] / size

    def noise(cols, rows):
        """在周期网格上平滑插值，使圆周接缝两侧的斑纹连续。"""
        grid = rng.standard_normal((rows, cols))
        x, y = u * cols, v * rows
        i, j = x.astype(int), y.astype(int)
        a, b = x - i, y - j
        a, b = a*a*(3-2*a), b*b*(3-2*b)
        right, lower = (i + 1) % cols, (j + 1) % rows
        return ((1-b)*((1-a)*grid[j,i] + a*grid[j,right])
                + b*((1-a)*grid[lower,i] + a*grid[lower,right]))

    grain = rng.standard_normal(u.shape)
    tarnish = noise(7, 6) + .67*noise(19, 17) + .48*noise(57, 52) + .36*noise(141, 136)
    edge = np.abs(2*v - 1)**3
    oxide = np.clip(.225*tarnish + .54*edge + .048*grain + .033, 0, 1)
    pits = np.clip(2.3*oxide + .30*grain - 1.73, 0, 1)

    # 细划痕的走向和长度各异，凹处在转动镜头时露出亮边。
    cuts = np.zeros_like(u)
    for _ in range(56):
        x = (u - rng.random() + .5) % 1 - .5
        y = v - rng.random()
        angle = rng.uniform(0, np.pi)
        along = x*np.cos(angle) + y*np.sin(angle)
        across = y*np.cos(angle) - x*np.sin(angle) + along**2*rng.normal(0, .9)
        cut = np.exp(-((along/rng.uniform(.008,.046))**2 + (across/.0013)**2))
        cuts = np.maximum(cuts, cut)

    gold = np.array([.91,.705,.267]) * (1 + .018*grain + .135*cuts)[...,None]
    aged = gold*(1-.8*oxide[...,None]) + np.array([.046,.021,.006])*oxide[...,None]
    save("brass", aged*(1-pits[...,None]) + np.array([.044,.104,.074])*pits[...,None])
    rough = .157 + .077*edge + .395*oxide + .009*grain - .12*cuts
    metal = .985 - .24*oxide - .51*pits
    save("brass-finish", np.dstack((np.ones_like(u), rough, metal)), raw=True)
    normals("brass-relief", .003*grain - .115*cuts - .108*pits, 1.8)
