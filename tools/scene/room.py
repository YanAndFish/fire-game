"""木屋外壳、窗扇、座椅和固定照明。"""

import math
from mesh import Part, ANCHOR, PLAN, rng, TAU, Vector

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
            shell.box((x,-.055,(end+z)*.5),(.218,.11,end-z-.002),tint=rng.choice(
                ("bc937e","bb8f78","b69181","ccaa94","aa806c")),edge=.005,grain=2)
            z = end
    shell.box((0,-.17,0),(7.15,.11,6.2),"Iron",edge=0)

    for i in range(11):
        y = i*.192+.096
        for side in (-1,1):
            shell.box((side*3.52,y,0),(.21,.192,6.24),tint=rng.choice((WALNUT,"b98667","cd9674")),
                      edge=.014)
            shell.box((side*3.175,y,-3.07),(.71,.192,.18),tint=OAK,edge=.01)
        shell.box((0,y,3.055),(7.19,.192,.195),tint="bd8c72",edge=.013)
    for i in range(13):
        shell.box((0,2.19+.185*i,3.055),(7.12-.536*i,.185,.19),tint=OAK,edge=.012)

    for side in (-1,1):
        slope = -.68*side
        for i in range(22):
            x = side*(i+.5)*.164
            shell.box((x,4.535+slope*x,0),(.198,.135,6.3),tint=rng.choice((WALNUT,"b68669","c69776")),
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
    shell.finish()

    sash = Part("WindowSash",(hinge_x,.721,hinge_z))
    for x in (.038,.604,1.166):
        sash.box((x,.63,0),(.044 if x==.604 else .077,1.26,.092),tint=OAK,edge=.009)
    for y in (.037,.627,1.223):
        sash.box((.604,y,0),(1.109,.038 if y==.627 else .074,.083),tint=OAK)
    sash.box((.601,.632,0),(1.13,1.17,.004),"Glass",edge=0)
    sash.box((1.158,.693,.053),(.057,.237,.018),"Brass")
    sash.tube([(1.158,.778,.062),(1.111,.768,.12),(1.1,.735,.138),(1.1,.614,.138),
               (1.125,.595,.122),(1.158,.6,.058)],.016,"Brass")
    sash.finish()
    curtain = Part("Curtain",(-2.877,2.135,-2.745))
    verts, uv, faces = [], [], []
    for j in range(16):
        for i in range(39):
            a, b = i/38, j/15
            t = a*TAU*5
            width = .365-.215*math.exp(-((b-.63)*5)**2)
            verts.append((width*a-.13,-1.75*b+.024*b*math.cos(t),.047*math.cos(t+b*.8)))
            uv.append((a*1.7,b*3))
            k = len(verts)-1
            if i and j:
                faces.append((k-40,k-1,k,k-39))
    curtain.batch("Wool").add(verts,faces,"bf9074",uv)
    curtain.finish()


def seat():
    """将羊毛坐垫包在橡木椅架上。椅背朝向入口。"""
    carpet = Part("Carpet")
    carpet.box((-.215,.012,.019),(1.89,.024,3.58),"Rug",edge=.005)
    for side in (-1,1):
        for i in range(85):
            x = -1.135+.022*i
            carpet.tube([(x,.013,side*1.764+.019),(x,.009,side*1.806+.019),
                         (x+rng.uniform(-.011,.011),.006,side*rng.uniform(1.836,1.865)+.019)],
                        .0055,"Wool","d6b090",n=4)
    carpet.finish()
    chair = Part("Chair",(-.38,0,.13),-.134)
    chair.shadow((0,.027,0),.914,.806)
    for side in (-1,1):
        x = side*.407
        chair.beam((x,.023,-.451),(x,.646,-.303),.067,.076,tint="cf9e76",edge=.013)
        chair.beam((x,.022,.523),(x,.735,.103),.073,.075,tint="cf9e76",edge=.011)
        chair.beam((x,.285,.47),(x,.346,-.416),.091,.075,tint=WALNUT)
        chair.beam((x,.213,.305),(x,1.038,.555),.064,.07,tint=OAK)
        chair.pad((x,.667,-.012),(.066,.041,.464),"Pine",OAK,rot=(-.087,0,0),exponent=.37,n=28)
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
    chair.pad((0,.407,-.045),(.38,.109,.414),"Wool","e9d3b4",(.095,0,0),.46,52,26,.021)
    chair.pad((0,.765,.321),(.388,.397,.133),"Wool","ebd8bf",(.327,0,0),.52,54,32,.025)
    chair.pad((-.08,.608,.076),(.258,.178,.129),"Wool","637782",(.158,-.098,.089),.62,26,15,.03)
    for side in (-1,1):
        chair.tube([(side*.335,.444,-.367),(side*.336,.42,.214),(side*.34,.551,.283),
                    (side*.347,1.014,.432)],.013,"Wool","bfaa96")
    chair.finish()
    stump = Part("SideStump",(.458,0,-.235))
    wood_block(stump, .55,.25,.024)
    stump.finish()


def wood_block(part, top, radius, base):
    """在树墩表面放射状排布树皮和切面裂纹。"""
    part.lathe((0,0,0),[(radius,base),(.96*radius,.184),(.92*radius,top)],"Bark",n=36)
    part.lathe((0,0,0),[(radius*.929,top-.017),(radius*.93,top),(0,top)],"EndGrain",n=48)
    for i in range(29):
        a = i*TAU/29
        dx,dz = math.cos(a),math.sin(a)
        part.tube([(dx*radius,base,dz*radius),(dx*.95*radius,.221,dz*.95*radius),
                   (dx*.92*radius,top-.009,dz*.92*radius)],[.028,.021,rng.uniform(.011,.025)],
                  "Bark",rng.uniform(.51,1),n=5)
        if i%5==0:
            part.batch("Bark").add([(r*radius*math.cos(a+t),top+.0006,r*radius*math.sin(a+t))
                                    for r,t in ((.94,-.011),(rng.uniform(.32,.7),.016),(.94,.019))],
                                   [(0,1,2)],.4)
    part.shadow((0,base+.002,0),radius*1.73,radius*1.73)


def lanterns():
    """两盏带护栏的壁灯照亮入口与劈柴区。"""
    for name, yaw in (("wall",-math.pi/2),("entry",math.pi)):
        lantern = Part(name.title()+"Lantern",PLAN["lights"][name]["position"],yaw)
        lantern.box((0,0,-.373),(.16,.512,.055),tint=WALNUT)
        lantern.tube([(0,.169,-.36),(0,.265,-.249),(0,.274,-.074),(0,.181,0)],.014)
        lantern.pad((0,-.027,0),(.044,.074,.044),"Cloud",n=18,steps=9)
        lantern.lathe((0,0,0),[(.024,-.154),(.076,-.122),(.083,-.068),(.083,.104),(.055,.131)],"JarGlass",n=24)
        lantern.lathe((0,0,0),[(.086,-.069),(.095,-.067),(.095,-.057),(.086,-.054)],"Brass")
        lantern.lathe((0,0,0),[(.119,.102),(.12,.119),(.108,.125),(.099,.161),(.078,.186),(.036,.204),(.031,.227),(0,.227)],"Brass")
        for i in range(7):
            x,z = .088*math.cos(i*TAU/7), .088*math.sin(i*TAU/7)
            lantern.tube([(x,.118,z),(x,-.086,z),(.86*x,-.126,.86*z),(.58*x,-.151,.58*z),(0,-.157,0)],.005,"Iron",n=6)
        lantern.finish()
    dial = Part("WallDial",ANCHOR["Thermometer"],-math.pi/2)
    dial.box((0,0,-.09),(.175,.52,.07),tint=WALNUT,edge=.019)
    dial.box((0,0,-.044),(.117,.461,.016),"Enamel","e8ca92")
    for i in range(31):
        dial.box((-.025,(i-15)*.013,-.031),(.046 if i%5==0 else .023,.003,.004),"Iron",edge=0)
    dial.rod((.014,-.195,-.023),(.014,.194,-.023),.009,"Pewter")
    dial.pad((.014,-.194,-.014),(.021,.023,.021),"Enamel","ab3121")
    for y in (-.233,.233):
        dial.rod((0,y,-.067),(0,y,-.044),.013,"Brass")
    dial.finish()
    mercury = Part("Mercury",(.014,-.194,-.011),parent=dial)
    mercury.rod((0,0,0),(0,.38,0),.006,"Enamel","d53b1f")
    mercury.finish()
