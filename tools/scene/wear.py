"""把鞋底擦痕、杯印和器具划痕烘到常用木面。"""

import numpy as np


def worn_wood(save, wood, grain, counter):
    """沿通道或手冲台前沿分布细痕，同时改变木色和反光。"""
    rng = np.random.default_rng(182 if counter else 831)
    height, width = wood.shape[:2]
    wear = np.zeros((height, width))
    for _ in range(56 if counter else 115):
        x = rng.integers(80, width-80)
        y = rng.integers(height//2 if counter else 44, height-44)
        length = rng.uniform(7, 55 if counter else 78)
        angle = rng.normal(0, .42 if counter else .18)
        # 沿用同一擦动方向的几条浅痕，靠近端点时收细。
        for i in range(rng.integers(1, 5)):
            a = np.linspace(-1, 1, round(length*3))
            curve = a*a*rng.normal(0, 1.5)
            column = (x+a*length).astype(int)
            row = (y + i*4 + angle*a*length + curve).astype(int)
            strength = (1-a*a) * rng.uniform(.18, .62)
            np.maximum.at(wear, (row % height, column), strength)
    wear += .46*np.roll(wear, 1, axis=0)
    # 手磨、杯子和水壶附近留下擦拭后断开的水印，位置以台面中心为原点。
    if counter:
        v,u = np.mgrid[-.455:.455:height*1j, -1.19:1.19:width*1j]
        for z,x,r in ((-.32,.266,.054),(.185,.187,.058),(.585,.132,.095)):
            distance = np.hypot(u-z,v-x)
            arc = np.arctan2(v-x,u-z)
            stain = np.exp(-((distance-r+.0006*np.sin(arc*11))/.0026)**2)
            wear -= stain * (.22+.2*np.sin(arc*2+z*19)+.11*np.sin(arc*7))
        wear += .14*np.exp(-((v-.44)/.026)**2)
    wear *= rng.uniform(.56,1.14,wear.shape)
    name = "Worktop" if counter else "Footpath"
    save(name, wood*(1+wear[...,None]))
    y, x = np.indices(grain.shape)
    # 粗糙度贴图分辨率较低，合并相邻像素以保留细痕。
    patch = sum(np.roll(wear,d,axis=0) for d in (-1,0,1))/3
    scuffs = patch[y*height//grain.shape[0],x*width//grain.shape[1]]
    rough = (.34 if counter else .43) + (.57-grain)*.31 - .63*scuffs
    save(name, np.repeat(rough[...,None],3,axis=2), raw=True)
