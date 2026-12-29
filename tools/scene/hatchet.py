"""短斧的木柄和锻钢斧头。坐标相对握柄末端。"""

from math import cos, sin
from random import Random

from mesh import TAU, linear


def haft(axe):
    """沿握柄放样椭圆截面，柄尾略宽，细端穿过斧眼。"""
    # 每行给出沿柄位置、中心高度和椭圆的两条半轴。
    profile = [(-.046,.005,.026,.016),(-.042,.006,.031,.021),
               (-.028,.008,.032,.021),(-.003,.002,.028,.019),
               (.038,-.009,.023,.017),(.116,-.032,.021,.016),
               (.228,-.069,.020,.015),(.357,-.114,.021,.016),
               (.438,-.142,.024,.017),(.478,-.154,.029,.019),
               (.503,-.16,.027,.018),(.583,-.178,.025,.017),
               (.592,-.18,.024,.016),(.594,-.18,.022,.014)]
    pts, uv, faces, colors = [], [], [], []
    rng = Random(8362)
    n = 24
    for j,(x,y,height,depth) in enumerate(profile):
        for i in range(n+1):
            angle = TAU*i/n
            pts.append((x,y+height*cos(angle),depth*sin(angle)))
            uv.append((.12+x*.74,.21+i/n*.27))
            # 手握处积下油色，柄尾和斧眼附近露出浅色木纤维。
            shade = rng.uniform(.47,.79) if j<7 else rng.uniform(.73,1)
            colors.append((shade,.67*shade,.4*shade))
            if i and j:
                k = len(pts)-1
                faces.append((k-n-2,k-n-1,k,k-1))
    axe.batch("Pine").add(pts,faces,colors,uv)
    for ring,sign in ((pts[:n],-1),(pts[-n-1:-1],1)):
        uv = [((.5+.194*cos(TAU*i/n))/3,.5+.121*sin(TAU*i/n)) for i in range(n)]
        axe.batch("EndGrain").add(ring,[tuple(range(n))[::sign]],.85,uv)
    # 楔子从露出斧眼的木柄末端打入。
    axe.box((.594,-.18,0),(.002,.034,.004),"Iron",edge=.0008)


def head(axe):
    """从斧背放样到弧形刃口。斧眼下方收窄，靠近握柄的一端向后伸出。"""
    # 每行依次给出左右端点的横坐标和高度，随后是弧线下沉量与半厚度。
    profile = [(.506,.565,-.099,-.104,0,.022),
               (.502,.569,-.102,-.107,0,.026),
               (.495,.573,-.126,-.132,0,.028),
               (.486,.58,-.145,-.155,.003,.032),
               (.48,.585,-.162,-.177,.003,.033),
               (.48,.587,-.181,-.196,.002,.031),
               (.486,.59,-.199,-.21,.003,.027),
               (.485,.595,-.211,-.22,.005,.023),
               (.476,.602,-.222,-.23,.006,.021),
               (.455,.611,-.232,-.241,.009,.018),
               (.432,.62,-.241,-.251,.012,.014),
               (.427,.625,-.25,-.26,.013,.012),
               (.426,.632,-.266,-.272,.015,.008),
               (.425,.637,-.278,-.283,.016,.001)]
    rng = Random(1267)
    n = 44
    rings = []
    for left,right,y0,y1,bow,depth in profile:
        ring = []
        for i in range(n+1):
            t = i/n
            y = y0+(y1-y0)*t-bow*4*t*(1-t)
            # 斧眼两侧最厚，越靠近边缘，锻钢越薄。
            z = depth*(1-.14*(2*t-1)**2-.19*(2*t-1)**16)
            if depth<.002:
                y += rng.uniform(0,.0013)
                if i in (6,17,35):
                    y += .0019
            ring.append((left+(right-left)*t,y,z+rng.uniform(-.00021,.00021)))
        rings.append(ring)
    for bevel, rows in ((False,rings[:-1]),(True,rings[-2:])):
        pts, faces, colors = [], [], []
        for sign in (-1,1):
            for j,row in enumerate(rows):
                for i,(x,y,z) in enumerate(row):
                    pts.append((x,y,z*sign))
                    # 开刃处露出亮钢，斧背边角的氧化层被磨薄。
                    wear = .94 if j==0 or i in (0,n) else .72
                    shade = rng.uniform(.74,1) if bevel else wear*rng.uniform(.68,1.28)
                    colors.append(linear(shade))
                    if i and j:
                        k = len(pts)-1
                        faces.append((k-n-2,k-n-1,k,k-1)[::-sign])
        count = len(pts)//2
        # 把两侧的轮廓连起来。磨亮的刃面与黑色氧化层共用边缘位置。
        for i,sign in ((0,1),(n,-1)):
            for j in range(len(rows)-1):
                a = i+j*(n+1)
                b = a+n+1
                faces.append((a,b,b+count,a+count)[::sign])
        start = count-n-1 if bevel else 0
        for i in range(start,start+n):
            faces.append((i,i+count,i+count+1,i+1)[::1 if start==0 else -1])
        axe.batch("Pewter" if bevel else "Iron").add(pts,faces,colors)
