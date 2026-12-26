"""具有独立视差的雪岸、针叶林、冰山和夜空。"""

import math
from random import Random
import bpy
from math import sin, cos, exp
from mesh import Part, TAU, Vector, linear, rng
from spruce import spruce

WATER = -3.54
ICE_CENTER = (7.8, WATER, -53)


def sky_and_sea():
    """把远景铺在弧面上。真实水面与图中水平线在远端相接。"""
    sky = Part("Horizon")
    # 靠窗仰望时能看到接近头顶的天空。只在高处收拢天幕，避免拉伸地平线附近的山脊。
    vertices, uv, faces = [(0,156,0)], [(.5,.99)], []
    rings = [(134,-19.37,0), (134,68.77,.78), (134,93.63,.88), (65,142,.96)]
    for i in range(97):
        angle = (i/96-.5)*TAU
        for radius, height, v in rings:
            vertices.append((radius*sin(angle), height, -radius*cos(angle)))
            uv.append((angle/3.07+.5,v))
        if i:
            top = len(vertices)-1
            count = len(rings)
            for k in range(top-count+1,top):
                faces.append((k-count,k,k+1,k-count+1))
            faces.append((top-count,top,0))
    sky.batch("Sky").add(vertices,faces,uv=uv)
    for i in range(1233):
        a, h = rng.uniform(-1.5,1.5), rng.uniform(6,91)
        x,z = 129*sin(a),-129*cos(a)
        size = .036 + .115*rng.random()**5
        sky.batch("Fir").add([(x-size,h,z),(x,h-size,z),(x+size,h,z),(x,h+size,z)],[(0,1,2,3)],
                             rng.uniform(.26,1))
    sky.finish()
    sea = Part("Water",(0,WATER,0))
    sea.batch("Sea").add([(-146,0,5),(146,0,5),(146,0,-149),(-146,0,-149)],[(0,1,2,3)],
                         uv=[(0,0),(8,0),(8,8),(0,8)])
    for i in range(453):
        z = rng.uniform(-65,-11)
        x = rng.uniform(.825*z,-.825*z)
        width = rng.uniform(.06,1.83)
        color = rng.choice(("2468a7","428dce","3ba2d3","1e486e","b6dff8"))
        sea.batch("Ice").add([(x-width,.017,z),(x,.026,z+.094),(x+width,.022,z),(x,.021,z-.079)],
                             [(0,1,2,3)],color)
    for i in range(68):
        x,z = rng.uniform(-31,36), rng.uniform(-61,-14)
        r = rng.uniform(.16,1.12)
        sea.pad((x,.026,z),(r,r*.097,r*.51),"Ice","aed9ee",(.03,0,.024),.69,10,4,.12)
    sea.finish()


def iceberg():
    """用不等高环带构成一整座冰山，长裂纹沿冰体的竖向沟壑延伸。"""
    ice = Part("Glacier",ICE_CENTER)
    verts, faces, colors = [], [], []
    cols, rings = 213, 46
    # 正面从左侧断崖起伏至偏右最高点，末段沿缓坡入海。
    profile = [(-1,.168),(-.92,.467),(-.72,.393),(-.57,.579),(-.521,.825),
               (-.42,.867),(-.28,.785),(-.08,.94),(.034,1),(.236,.883),
               (.43,.762),(.55,.778),(.74,.552),(.92,.517),(1,.174)]
    def ridge(x):
        for (a,ya),(b,yb) in zip(profile,profile[1:]):
            if x <= b:
                return ya+(yb-ya)*(x-a)/(b-a)
        return .174

    def relief(a, u):
        """保留连续的冰缝走向，同时让各个高度的断面有细微偏移。"""
        return .45*sin(26*a+sin(u*7)) + .25*sin(61*a+u*3) + .3*sin(106*a-u*2.6)

    for j in range(rings+1):
        t = j/rings
        for i in range(cols):
            a = TAU*i/cols
            u = min(t/.765,1)
            x = cos(a)
            fold = relief(a,u)
            edge = .48*sin(a*8+1.5) + .203*sin(17*a) + .19*sin(a*42+u)
            groove = max(0, -fold*.98)**2
            flank = 1-.161*u**.39 - .047*u**5 + .137*edge + .073*fold - .112*groove
            crest = max(0,(t-.765)/.235)
            y = (ridge(x)+.045*edge+.022*fold)*u
            y += (.938-y)*crest + .021*sin(8*a+crest*2)*crest
            radial = flank*(1-crest)
            px = x*21.68*radial - (1-u)*2 + .502*sin(a*19+u*3.8) + .174*sin(a*71+u*8)*(1-crest)
            pz = (12.1*sin(a)+2*cos(5*a)+1.59*sin(11*a))*radial
            py = y*11.45-.365 + rng.uniform(-.166,.166)
            verts.append((px,py,pz))
            shade = max(.1,min(1, .55 + .29*fold+.38*edge-.26*groove + rng.uniform(-.08,.08)))
            snow = max(0,min(1, (t-.751+.034*fold+.056*edge)*16 ))
            blue = Vector(linear("093c78")).lerp(Vector(linear("85d4ff")),shade**2)
            blue = blue.lerp(Vector(linear("def4ff")),snow)
            blue = blue.lerp(Vector(linear("4fe9ff")),(1-u)**20)
            colors.append(tuple(blue*(1-.69*groove)))
            if j:
                k,l = (j-1)*cols+i,(j-1)*cols+(i+1)%cols
                faces.extend([(k,k+cols,l),(l,k+cols,l+cols)])
    ice.batch("Ice").add(verts,faces,colors)
    for i in range(1,cols//2):
        start = rng.randint(1,30)
        size = rng.randint(3,16)
        v, f = [], []
        for j in range(start,min(41,start+size)):
            center = Vector(verts[j*cols+i])+Vector((0,.009,.016))
            width = .007+.027*sin((j-start)*math.pi/size)
            v.extend((center-Vector((width,0,0)),center+Vector((width,0,0))))
            k = len(v)-2
            if k:
                f.append((k-2,k-1,k+1,k))
        ice.batch("Ice").add(v,f,rng.choice(("0e3365","175287","6cc5ed")))
    for i in range(351):
        a = rng.uniform(.1,3.041)
        x,z = 20.49*cos(a)-2,13*sin(a)+2*cos(a*5)+1.59*sin(11*a)
        width = rng.uniform(.074,.748)
        ice.pad((x,.06,z+rng.uniform(.1,1.55)),(width,.113,width*.4),"Ice",
                rng.choice(("a6edff","52cbff","ace1fe")),n=5,steps=3,tuft=.21)
    ice.finish()


def woods():
    """近处保留完整枝条，远处松林复用较轻的树冠网格。"""
    rng = Random(493)
    near = spruce("NearSpruce",True,791)
    far = spruce("FarSpruce",False,557)
    bank = Part("SnowBank")
    def elevation(x,z):
        return -.64 + (z+3)*.34 + .23*sin(x*1.92+z*.85) + .19*cos(z*1.72+x*.52)
    verts, colors, faces = [], [], []
    for j in range(33):
        z = -2.69-j*.317
        for i in range(82):
            x = (i-41)*.422
            verts.append((x,elevation(x,z)+rng.uniform(-.09,.07),z))
            colors.append(linear("a7cfee"))
            k = len(verts)-1
            if i and j:
                faces.append((k-83,k-82,k,k-1))
    bank.batch("Fir").add(verts,faces,colors)
    bank.finish()
    trees = [(-2.16,-6.43,5.72),(3.49,-6.71,4.53),(-4.57,-7.24,5.07),(5.62,-7,6.52)]
    for i in range(36):
        x, z = rng.uniform(-15,15),rng.uniform(-12.4,-7.65)
        height = rng.uniform(2.3,6.01) if abs(x)>3.86 else rng.uniform(1.74,2.72)
        trees.append((x,z,height))
    for i,(x,z,h) in enumerate(trees):
        source = near if i<4 else far
        obj = source if i in (0,4) else source.copy()
        if i not in (0,4):
            source.users_collection[0].objects.link(obj)
        obj.parent = bpy.data.objects["NearSpruce" if i<4 else "FarSpruce"]
        obj.location = (x,-z,elevation(x,z)-.13)
        obj.rotation_euler.z = rng.uniform(0,TAU)
        obj.scale = (h*rng.uniform(.9,1.21),h,h)
