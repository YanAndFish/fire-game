"""按同一个截面生成树皮和锯口，木段可以沿轴向劈开。"""

from functools import cache
from math import cos, pi, sin
from random import Random

import numpy as np
from mesh import TAU, Vector, linear

# 横切面图集的三个区域依次对应木柴、边几和劈柴墩。
LOG, TABLE, BLOCK = range(3)


def noise(rng, u, v, width, height):
    """在可平铺的随机网格上插值。横纵采样密度决定纹理的走向。"""
    grid = rng.uniform(-1, 1, (height, width))
    x, y = u*width, v*height
    i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    a, b = x-i, y-j
    i, j = i%width, j%height
    k, l = (i+1)%width, (j+1)%height
    return ((1-b)*(grid[j,i]*(1-a)+grid[j,k]*a)
            + b*(grid[l,i]*(1-a)+grid[l,k]*a))


def scales(rng, u, v, width, height):
    """按相邻两片树皮的距离差定位裂隙，返回缝边距离和每片的色差。"""
    cells = rng.uniform(.06, .94, (height, width, 3))
    x, y = u*width, v*height
    i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    closest, second, shade = 10, 10, 0
    for dx in (-1,0,1):
        for dy in (-1,0,1):
            a, b, tone = np.moveaxis(cells[(j+dy)%height,(i+dx)%width],-1,0)
            d = (x-i-dx-a)**2 + (y-j-dy-b)**2
            shade = np.where(d < closest, tone, shade)
            second = np.minimum(second, np.maximum(closest, d))
            closest = np.minimum(closest, d)
    return np.sqrt(second)-np.sqrt(closest), shade


@cache
def bark():
    """生成树皮色彩和高低起伏。网格与法线贴图共用这份高度图。"""
    rng = np.random.default_rng(3934)
    v, u = np.mgrid[0:1:448j,0:1:800j]
    x = u+.015*noise(rng,u,v,9,4)+.004*noise(rng,u,v,48,19)+.0016*noise(rng,u,v,144,85)
    y = v+.031*noise(rng,u,v,15,7)+.011*noise(rng,u,v,97,35)
    edge, shade = scales(rng,x,y,52,5)
    seam, flake = scales(rng,x,y,108,14)
    grain = noise(rng,x,y,265,37)
    flecks = rng.normal(0,.059,x.shape)
    groove = np.exp(-edge*8) + .52*np.exp(-seam*9)
    relief = .46*shade + .37*flake - groove + .31*grain + flecks
    ash = np.clip(.59*noise(rng,x,y,21,17)+.19*grain+.24*shade,0,.6)
    light = np.clip(.206+.245*relief+.12*ash+.41*flecks,.016,.54)
    color = light[...,None]*[1,.64,.42] + ash[...,None]*[0,.069,.088]
    return color, relief


@cache
def end_grain(kind):
    """生成锯口颜色、高度和粗糙度。木柴、边几和劈柴墩各占贴图的一栏。"""
    rng = np.random.default_rng(2167+kind)
    v, u = np.mgrid[0:1:704j,0:1:704j]
    x = 2*u-1.109+.079*noise(rng,u,v,5,4)
    y = 2*v-.939+.059*noise(rng,u,v,4,6)
    radius = np.hypot(x*(1+.084*np.sin(4*y)),y*1.09+.043*np.sin(3*x))
    ring = radius + .014*noise(rng,u,v,17,17)+.005*noise(rng,u,v,51,51)
    years = np.cumsum(rng.uniform(.005,.037,100))
    growth = np.interp(ring, years, np.arange(len(years)))
    late = (growth%1)**3 * np.interp(growth,np.arange(len(years)),rng.uniform(.12,.45,len(years)))
    saw = noise(rng,u,v+.28*u,9,305)
    pores = rng.normal(0,.05,x.shape)
    dust = noise(rng,u,v,21,19)
    # 木材沿纤维干裂，裂隙在髓心附近收窄。用两种尺度让裂纹折转。
    cracks = np.zeros_like(x)
    for angle in (.69,2.97,4.16,4.39,5.57):
        start = rng.uniform(.14,.73)
        run = x*cos(angle)+y*sin(angle)
        width = np.clip((run-start)*.017,0,.006)
        gap = y*cos(angle)-x*sin(angle)+.03*noise(rng,u,v,12,10)+.007*dust+.004*saw
        cracks = np.maximum(cracks, np.clip((width-abs(gap))*580,0,1)*(run>start))
    fiber = .087*saw+.092*dust+pores
    heart = np.clip(1.15-1.52*radius,0,1)
    rough = (.69 if kind==LOG else .59)+.18*dust+.15*saw+.13*pores+.25*cracks
    relief = .59*fiber-.44*late-.88*cracks
    light = (1.02-late+fiber-.19*heart)*(1-.89*cracks)
    color = light[...,None]*[.75,.47,.246] - heart[...,None]*[0,.085,.049]

    if kind:
        # 用切面坐标定位使用痕迹，让颜色、凹陷与反光落在同一处。
        s, t = 2*u-1, 2*v-1
        grime = np.maximum(0,.8*noise(rng,u,v,8,8)+.39*dust+.25*pores)
        stain = .5*grime
        if kind == TABLE:
            distance = np.hypot(s-.166,t-.233)
            ring = np.exp(-((distance-.146+.003*dust)/.011)**2)
            stain += ring*np.clip(.29+.26*dust+1.54*(t-.25),0,.61)
            rough -= .16*np.clip(1-distance*2,0,1)
        cuts = np.zeros_like(s)
        for _ in range(12 if kind == TABLE else 25):
            x0, y0 = rng.uniform(-.78,.78,2)
            angle = rng.uniform(-.76,.42) if kind == BLOCK else rng.uniform(-1.2,1.4)
            run = (s-x0)*cos(angle)+(t-y0)*sin(angle)
            gap = (t-y0)*cos(angle)-(s-x0)*sin(angle)+.003*saw
            span = rng.uniform(.074,.29)
            width = rng.uniform(.009,.031) if kind == BLOCK else .004
            cuts = np.maximum(cuts, np.clip(1-(run/span)**2-abs(gap)/width,0,1))
        relief -= (1.85 if kind == BLOCK else .67)*cuts+.19*grime
        color *= (1-.78*cuts-stain)[...,None]
        rough += .21*cuts+.23*grime
    return color, relief, rough


def timber_maps(save, normals):
    """烘出树皮与锯口的 PBR 贴图。法线保留沟槽，粗糙度只取大块变化。"""
    color, relief = bark()
    save("bark",color)
    normals("bark-grooves",relief,2.15)
    color, relief, rough = (np.hstack(channel) for channel in zip(*(end_grain(i) for i in range(3))))
    save("rings",color)
    normals("saw",relief[::2,::2],3.16)
    save("saw-rough",np.repeat(rough[::3,::3,None],3,axis=2),raw=True)


def crosscut(part, center, rim, u, v, scale, rotation, tint, sign, kind):
    """铺开锯口。在树墩上按贴图雕出凹痕，中央留出放杯或立木段的位置。"""
    n = len(rim)
    a = scale*(cos(rotation)*u+sin(rotation)*v)
    b = scale*(cos(rotation)*v-sin(rotation)*u)
    pts, uv, colors, faces = [center], [((kind+.5)/3,.5)], [linear(tint*.83)], []
    depths = (.26,.34,.41,.48,.55,.62,.69,.76,.82,.87,.91,.94,.97,1) if kind else (.85,1)
    relief = end_grain(kind)[1]
    for j,t in enumerate(depths):
        for i,p in enumerate(rim):
            pt = center+(p-center)*t
            x = .5+(pt-center).dot(a)
            y = .5+(pt-center).dot(b)
            if kind and t<1:
                level = relief[round(y*(len(relief)-1)),round(x*(len(relief)-1))]
                # 杯底接触区直径约 13 厘米。劈柴区中心支撑待劈的木段。
                weight = min(1,max(0,(t-(.32 if kind==TABLE else .49))*7))
                pt.y = center.y+(p.y-center.y)*t**8+float(level)*weight*(.006 if kind==TABLE else .01)
            k = len(pts)
            pts.append(pt)
            uv.append(((kind+x)/3,y))
            colors.append(linear(tint*(.83+.17*t**7)))
            if i:
                face = (0,k-1,k) if j==0 else (k-n-1,k-1,k,k-n)
                faces.append(face[::sign])
    part.batch("EndGrain").add(pts,faces,colors,uv)


def chip_depth(angle, chopping):
    """返回锯口边缘崩落的深度。劈柴墩迎向斧刃的一侧缺口更深。"""
    if chopping:
        marks = ((.94,.25,.018),(2.2,.17,.015),(3.49,.23,.029),(4.16,.16,.019),
                 (4.43,.22,.033),(5.61,.13,.022))
    else:
        marks = ((.16,.19,.006),(.88,.13,.012),(1.75,.22,.006),(4.39,.14,.008))
    return sum(depth*max(0,1-abs(angle-mid)/span) for mid,span,depth in marks)


def rest_on_stack(points, n, a, b, support):
    """沿横截面逐毫米寻找落点，再把这根柴的上沿记为下一根柴的支撑。"""
    heights = {}
    for start in range(0,len(points),n):
        row = points[start:start+n]
        # 劈开的柴也要将两个平面计入支撑范围。
        for p,q in zip([a]+row,row+[a]):
            x1, x2 = round(p.x*1000), round(q.x*1000)
            length = abs(x2-x1)
            for i in range(length+1):
                x = x1+i if x1<x2 else x1-i
                y = p.y+(q.y-p.y)*i/max(1,length)
                lo, hi = heights.get(x,(y,y))
                heights[x] = min(lo,y),max(hi,y)
    lift = max(support.get(x,a.y)-lo for x,(lo,_) in heights.items())-.002
    for x,(_,hi) in heights.items():
        support[x] = max(support.get(x,0),hi+lift)
    for p in [a,b]+points:
        p.y += lift


def trunk(part, start, end, radius, tint=1, arc=TAU, roll=0, stump=False, support=None):
    """沿起点到终点放样一段木头。arc 指定劈开后保留的圆弧，roll 决定切边朝向。"""
    rng = Random(str((start,end)))
    a, b = Vector(start), Vector(end)
    axis = (b-a).normalized()
    u = Vector((1,0,0) if abs(axis.x)<.9 else (0,1,0))
    v = u.cross(axis).normalized()
    u = axis.cross(v)
    relief = bark()[1]
    wide = stump or part.obj.name == "ChopLog"
    chopping = part.obj.name=="Block"
    steps = 136 if stump else 72 if wide else max(7,round(28*arc/TAU))
    levels = 13 if wide else 3
    in_stove = part.obj.name.startswith("FireLog")
    if in_stove:
        # 炉门近看时，沿树皮沟槽和劈面起伏细分木段。
        steps, levels = 48, 38
    offset, phase = rng.random(), rng.uniform(0,TAU)
    height, width = relief.shape
    length = (b-a).length
    pts, uv, faces = [], [], []
    for j in range(levels+1):
        t = j/levels
        for i in range(steps+1):
            angle = roll+arc*i/steps
            s = offset+arc*i/(steps*TAU)
            h = phase+length*t/.72
            rough = float(relief[int(h*height)%height, int(s*width)%width])
            shape = .036*sin(3*angle+phase+t*.21)+.029*cos(5*angle-phase+t*.53)
            root = (.06+.07*sin(4*angle+phase))*(1-t)**3 if stump else 0
            r = radius*((.91 if stump else 1)+shape+root+.034*rough)
            if in_stove:
                # 树皮沿沟槽起伏。劈面边缘的半径由木段的截面决定。
                r += .0039 * rough * sin(pi*i/steps)
            chip = chip_depth(angle,chopping) if stump and j==levels else 0
            pt = a.lerp(b,t)+(r-chip*.38)*(cos(angle)*u+sin(angle)*v)
            if stump and j==levels:
                pt.y -= chip+.004+.003*rough
            pts.append(pt)
            uv.append((s,h))
            if j and i:
                k = len(pts)-1
                faces.append((k-steps-2,k-1,k,k-steps-1))
    if support is not None:
        rest_on_stack(pts,steps+1,a,b,support)
    skin = part.batch("Bark")
    skin.add(pts,faces,tint,uv)
    n = steps+1
    scale = (rng.uniform(.365,.438) if wide else rng.uniform(.195,.389))/radius
    for center, outer, sign in ((a,pts[:n],1),(b,pts[-n:],-1)):
        # 树皮卷到锯口上。边缘露出一圈深色韧皮，厚度随树皮起伏变化。
        inner = [center+(p-center)*(.937+.012*sin(2*TAU*i/steps+phase))
                 for i,p in enumerate(outer)]
        if stump and sign<0:
            for p in inner:
                p.y += .002
        skin.add(outer+inner,[(i,i+1,i+1+n,i+n)[::sign] for i in range(steps)],tint*.69,
                 [(offset+i/steps,phase+t) for t in (0,.032) for i in range(n)])
        kind = (BLOCK if chopping else TABLE) if stump and sign<0 else LOG
        crosscut(part,center,inner,u,v,.48/radius if kind else scale,0 if kind else phase,
                 tint,sign,kind)
    if arc < TAU:
        for i, sign in ((0,1),(steps,-1)):
            edge = pts[i::n]
            uv = [(offset+j/levels*length/.89, phase+k*radius/.56)
                  for k in (0,1) for j in range(levels+1)]
            k = len(edge)
            split_tint = (tint,tint*.63,tint*.39)
            part.batch("Pine").add([a.lerp(b,j/levels) for j in range(k)]+edge,
                                   [(j,j+1,j+1+k,j+k)[::sign] for j in range(levels)],split_tint,uv)


def firewood(part, base, split=False):
    """从底层开始码柴。上层落在相邻两根之间，锯口略微错开。"""
    rng = Random(base)
    support = {}
    if split:
        # 地上的柴沿径向劈成四分之一圆，底层让一面贴地。
        sections = [(-.149,.092,-pi/2),(-.048,.094,-pi/2),(.053,.09,-pi/2),
                    (-.025,.094,pi),(.071,.096,pi),(.017,.093,pi)]
    else:
        # 每段柴用横坐标、半径和劈面角度定位。角度为空表示整根圆木。
        bottom = (.095,.091,.104,.086,.098,.094) if base<.5 else (.097,.103,.088,.099,.093,.095)
        middle = (.09,.102,.083,.101,.086)
        top = ((.094,None),(.091,.49),(.094,-.15),(.088,None),(.097,.08),(.09,None)) if base<.5 else (
            (.094,-.48),(.094,None),(.088,-.29),(.084,None),(.094,None),(.09,.34))
        sections = [(2.072+i*.202,r,None) for i,r in enumerate(bottom)]
        sections += [(2.17+i*.202,r,None) for i,r in enumerate(middle)]
        sections += [(2.069+i*.202,r,angle) for i,(r,angle) in enumerate(top)]
    for x,r,angle in sections:
        if split:
            arc = pi/2
            front, back = rng.uniform(-.166,-.136), rng.uniform(.135,.164)
        else:
            arc = TAU if angle is None else pi
            front, back = rng.uniform(2.158,2.299), rng.uniform(2.761,2.832)
        trunk(part,(x,base,front),(x,base,back),r,rng.uniform(.67,1),
              arc,angle or 0,support=support)
