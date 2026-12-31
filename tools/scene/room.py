"""木屋外壳、窗扇、座椅和固定照明。"""

import math
from fittings import pull, wall_lantern
from mesh import Part, PLAN, rng, TAU, linear
from timber import trunk
from thermometer import thermometer
from random import Random
from upholstery import armrest, cushion

WALNUT = "9b674d"
OAK = "d2af96"


def room():
    """将屋脊放在房间中线上，前墙留出通高的三角形窗。"""
    shell = Part("Cabin")
    for i in range(32):
        x = (i-15.5)*.22
        z = -3.1
        while z < 3:
            end = min(3.11, z+rng.uniform(1.47,3.59))
            if end > 2.78:
                end = 3.11
            # 从门口绕过地毯到炉前及手冲台的木板磨得更光滑。
            path = (-2.47 < x < -1.35 or .74 < x < 1.8 or (abs(x) < .74 and end > 1.78))
            finish = "Footpath" if path else "Floorboards"
            shell.box((x,-.055,(end+z)*.5),(.218,.11,end-z-.002),finish,tint=rng.choice(
                ("bc937e","bb8f78","b69181","ccaa94","aa806c")),edge=.005,grain=2)
            z = end
    shell.box((0,-.17,0),(7.15,.11,6.2),"Iron",edge=0)

    for i in range(11):
        y = i*.192+.096
        for side in (-1,1):
            shell.box((side*3.52,y,0),(.21,.192,6.24),"Cladding",tint=rng.choice((WALNUT,"b98667","cd9674")),
                      edge=.014)
            shell.box((side*3.175,y,-3.07),(.71,.192,.18),"Cladding",tint=OAK,edge=.01)
        shell.box((0,y,3.055),(7.19,.192,.195),"Cladding",tint="bd8c72",edge=.013)
    for i in range(13):
        shell.box((0,2.19+.185*i,3.055),(7.12-.536*i,.185,.19),"Cladding",tint=OAK,edge=.012)

    for side in (-1,1):
        slope = -.68*side
        for i in range(22):
            x = side*(i+.5)*.164
            shell.box((x,4.535+slope*x,0),(.198,.135,6.3),"Cladding",tint=rng.choice((WALNUT,"b68669","c69776")),
                      edge=.008,rot=(0,0,math.atan(slope)))
        for z in (-2.91,-.85,1.33,2.9):
            shell.box((side*3.369,1.044,z),(.2,2.1,.207),tint=WALNUT,edge=.017)
            shell.beam((side*3.5,1.94,z),(0,4.32,z),.234,.225,tint="bc8462",edge=.019)
            shell.beam((side*3.375,1.54,z),(side*2.59,2.522,z),.15,.138,tint=WALNUT,edge=.013)
            for y in (1.65,1.91):
                shell.rod((side*3.23,y,z),(side*3.3,y,z),.019,"Iron",n=8)
        shell.box((side*3.39,.09,0),(.097,.18,6.11),tint=WALNUT)
    shell.box((0,4.22,0),(.245,.266,6.15),tint=WALNUT,edge=.019)
    shell.box((0,.114,-3.028),(6.84,.229,.241),tint=WALNUT,edge=.013)
    shell.box((0,.215,-2.984),(5.901,.071,.324),tint=OAK,edge=.01)
    for side in (-1,1):
        for d in (1.49,2.835):
            top = 4.252-.68*d
            shell.box((side*d,(top+.214)/2,-2.995),(.106,top-.167,.199),tint="b98d6b",edge=.009)
            for s in (-1,1):
                shell.box((side*d+s*.059,(top+.229)/2,-3.016),(.028,top-.205,.093),tint=WALNUT)
        shell.beam((0,4.166,-2.977),(side*2.91,2.188,-2.977),.061,.168,tint=WALNUT)
    shell.box((-2.16,2.043,-2.97),(1.33,.098,.18),tint=WALNUT)
    shell.box((-2.16,.672,-2.97),(1.33,.089,.18),tint=WALNUT)
    # 沿窗扇转轴安装两枚铜铰链。固定销伸进左侧立柱，开窗时转轴留在窗框上。
    hinge_x, hinge_z = -2.75, -2.947
    for y in (.965,1.739):
        shell.rod((hinge_x,y-.068,hinge_z),(hinge_x,y+.068,hinge_z),.022,"Brass")
        for offset in (-.039,.039):
            shell.rod((-2.821,y+offset,hinge_z),(hinge_x,y+offset,hinge_z),.009,"Brass")
    for side in (-1,1):
        for i in range(7):
            shell.shadow((side*3.426,.001,i-3),.406,1.166)
            shell.shadow((i-3,.001,side*3.021),1.162,.431)
    # 固定窗在同一平面内。左窗中间一格由可动窗扇填充。
    panes = shell.batch("WindowGlass")
    for left,right,low,high in ((-2.8,-1.49,.21,.67),(-2.8,-1.49,2.04,4.18),
                                (-1.49,0,.21,4.18),(0,1.49,.21,4.18),(1.49,2.8,.21,4.18)):
        panes.add([(left,low,-3),(right,low,-3),(right,min(high,4.166-.68*abs(right)),-3),
                   (left,min(high,4.166-.68*abs(left)),-3)],[(0,1,2,3)])
    shell.finish()

    sash = Part("WindowSash",(hinge_x,.721,hinge_z))
    for x in (.038,.604,1.166):
        sash.box((x,.63,0),(.044 if x==.604 else .077,1.26,.092),tint=OAK,edge=.009)
    for y in (.037,.627,1.223):
        sash.box((.604,y,0),(1.109,.038 if y==.627 else .074,.083),tint=OAK)
    sash.batch("WindowGlass").add([(.06,.06,0),(1.14,.06,0),(1.14,1.2,0),(.06,1.2,0)],[(0,1,2,3)])
    sash.box((1.166,.693,.05),(.05,.234,.008),"Brass",.68,edge=.003)
    for y in (.593,.793):
        sash.rod((1.166,y,.054),(1.166,y,.057),.0045,"Brass",n=16)
    pull(sash,(1.166,.693,.054),.147,.0105)
    sash.finish()
    window_curtain()


def window_curtain():
    """在铜杆下悬挂褶帘。帘身向绑带收拢，下摆随褶深略有高低。"""
    curtain = Part("Curtain",(-2.877,2.135,-2.745))
    curtain.rod((-.20,.033,.022),(.395,.033,.022),.011,"Brass",.76,n=20)
    for x in (-.192,.387):
        curtain.rod((x,.033,-.211),(x,.033,.022),.008,"Iron",n=12)
        curtain.rod((x,.033,-.211),(x,.033,-.192),.027,"Brass",.74,n=24)
    for i in range(7):
        x = -.152+i*.079
        ring = [(x,.029+.035*math.cos(t*TAU/24),.022+.035*math.sin(t*TAU/24))
                for t in range(25)]
        curtain.tube(ring,.0038,"Brass",.85,n=8)

    verts, uv, faces, colors = [], [], [], []
    cols = 120
    # 在卷边和织带处增加横向分段，让近处能看清窄色线与缝边。
    rows = sorted({j/64 for j in range(65)} | {.004,.021,.024,.933,.936,.942,.958,.965,.968,.992,.997})
    for j,b in enumerate(rows):
        gather = math.exp(-((b-.61)*5.5)**2)
        width = .474-.312*gather+.045*b**3
        for i in range(cols+1):
            a = i/cols
            phase = a*TAU*6
            # 每道褶的宽窄和扭转各有差别。吊环下方的布自然下垂。
            relax = min(1,b*6)
            fold = phase+relax*(.69*math.sin(16*a+4*b)+.45*math.cos(9*a-6*b))
            fold += .28*math.sin(phase+8*b)+relax*.24*math.cos(a*24+b*15)
            depth = (.037-.014*gather+.011*math.sin(11*a+b*5))*min(1,.52+10*b)
            edge = min(a,1-a,b*2,(1-b)*2)
            hem = .0028*math.exp(-(edge/.009)**2)
            x = .085-.103*gather+width*(a-.5)+b*.009*math.sin(5*b+13*a)
            y = -1.746*b-.009*(1-math.cos(phase))*(1-b)**6
            y += (.015*math.sin(fold+.6)+.018*math.cos(10*a+1.6))*b**3
            z = depth*math.cos(fold)+.014*math.sin(14*b+4*a)+.028*math.sin(6*b)**2+hem
            z += .005*math.sin(phase*2+4*b)+.018*b*math.sin(a*9+4*b)
            z += .008*math.cos(6*a+39*b+4*math.sin(4*a+2*b))*math.exp(-((b-.47)*7)**2)
            verts.append((x,y,z))
            uv.append((a*6.2,b*14.5))
            tint = "eed5ad"
            if .942<=b<=.958 or .021<=b<=.024:
                tint = "6c7776"
            elif .933<=b<=.936 or .965<=b<=.968 or edge<.004:
                tint = "ad7044"
            shade = (.83+.16*math.cos(fold))*(1-.22*gather)
            colors.append(tuple(v*shade for v in linear(tint)))
            k = len(verts)-1
            if i and j:
                faces.append((k-cols-2,k-1,k,k-cols-1))
    curtain.batch("Flax").add(verts,faces,colors,uv)
    # 椭圆织带绕过收拢的褶子，沿边压两道细绳。
    for i in range(9):
        path = [(-.015+.111*math.cos(a*TAU/48),-1.093+.007*i+.008*math.cos(a*TAU/48),
                 .015+.071*math.sin(a*TAU/48)) for a in range(49)]
        curtain.tube(path,.0047,"Linen","c39a68" if i in (0,8) else "776557",n=8)
    # 绑带左侧垂下两根打结的抽绳，末端露出一小束棉线。
    for side in (-1,1):
        end = (-.067+side*.019,-1.202+side*.018,.113)
        curtain.tube([(-.065,-1.057,.073),(-.062,-1.073,.101),
                      (-.059+side*.009,-1.124,.113),end],.004,"Linen","bc8a51",n=10)
        x,y,z = end
        curtain.lathe(end,[(.011,-.012),(.013,-.007),(.013,.002),(.009,.008),(.004,.01)],
                      "Brass",.74,n=16)
        for j in range(17):
            a = j*TAU/17
            path = [(x+r*math.cos(a)+h*.09*side,y-h,z+r*math.sin(a))
                    for h,r in ((.009,.007),(.019,.009),(.051+.006*math.cos(j*7),.017))]
            curtain.tube(path,.0032,"Linen","bd9367" if j%3 else "dbb88a",n=5)
    curtain.finish()


def seat():
    """将羊毛坐垫包在橡木椅架上。椅背朝向入口。"""
    carpet = Part("Carpet")
    carpet.box((-.215,.012,.019),(1.89,.024,3.58),"Rug",edge=.005)
    fringe = Random(582)
    for side in (-1,1):
        edge = .019+side*1.786
        carpet.tube([(-1.155,.017,edge),(.725,.017,edge)],.008,"Wool","923c29",n=12)
        carpet.tube([(-.215+.94*side,.017,-1.768),(-.215+.94*side,.017,1.801)],
                    .008,"Wool","682d20",n=12)
        for i in range(117):
            x = -1.143+.016*i
            spread = fringe.uniform(-.013,.013)+.008*math.sin(i*.21)
            length = fringe.uniform(.044,.076)
            color = fringe.choice(("d5be96","efdab5","cab086","d9c499"))
            carpet.pad((x,.009,edge+.012*side),(.0078,.006,.009),"Wool",color,n=8,steps=4)
            for strand in (-1,0,1):
                end = length+fringe.uniform(-.008,.008)
                path = [(x+.003*strand,.013,edge),
                        (x+.002*strand,.011,edge+.012*side),
                        (x+spread*.42+.004*strand,.004,edge+.026*side),
                        (x+spread+.004*strand,.0026,edge+end*.79*side),
                        (x+spread+.005*strand+fringe.uniform(-.004,.004),.002,edge+end*side)]
                carpet.tube(path,[.003,.0029,.0025,.0018,.00053],"Wool",color,n=5)
    carpet.finish()
    chair = Part("Chair",(-.38,0,.13),-.134)
    chair.shadow((0,.027,0),.914,.806)
    for side in (-1,1):
        x = side*.407
        chair.beam((x,.023,-.451),(x,.637,-.305),.067,.076,tint="cf9e76",edge=.013)
        chair.beam((x,.022,.523),(x,.668,.142),.073,.075,tint="cf9e76",edge=.011)
        chair.beam((x,.285,.47),(x,.346,-.416),.091,.075,tint=WALNUT)
        chair.beam((x,.213,.305),(x,1.038,.555),.064,.07,tint=OAK)
        armrest(chair, side)
        for z in (-.335,.306):
            chair.rod((x,.359,z),(x+.042*side,.359,z),.014,"Brass",n=10)
        for z in (-.443,.506):
            chair.shadow((x,.027,z),.113,.147)
    for z in (-.36,.325):
        chair.box((0,.301,z),(.82,.077,.083),tint=OAK)
    for i in range(7):
        x = (i-3)*.104
        chair.beam((x,.33,.323),(x,1.036,.547),.081,.043,tint=WALNUT)
    chair.box((0,1.02,.536),(.861,.104,.066),tint=OAK,edge=.014)
    cushion(chair, (0,.412,-.052), (.372,.395,.099), (1.646,0,0),
            "Twill", "f6e3be", "bd9f74")
    cushion(chair, (0,.774,.345), (.368,.351,.109), (.307,0,0),
            "Twill", "f6e3c6", "bd9f74", buttons=True)
    cushion(chair, (-.057,.621,.109), (.239,.158,.112), (.241,-.085,.104),
            "Selvedge", 1, "b9ac8f")
    chair.finish()
    stump = Part("SideStump",(.458,0,-.235))
    wood_block(stump, .55,.25,.024)
    stump.finish()


def wood_block(part, top, radius, base):
    """在锯口中心留出放杯或立木段的平面。"""
    trunk(part,(0,base,0),(0,top,0),radius,stump=True)
    part.shadow((0,base+.002,0),radius*1.73,radius*1.73)


def lanterns():
    """两盏带护栏的壁灯照亮入口与劈柴区。"""
    wall_lantern("wall",-math.pi/2,3.415-PLAN["lights"]["wall"]["position"][0],WALNUT)
    wall_lantern("entry",math.pi,2.9575-PLAN["lights"]["entry"]["position"][2],WALNUT)
    thermometer(WALNUT)
