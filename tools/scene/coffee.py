"""手冲台、器具、备用滤纸及接水位置。"""

import math
from math import sin, cos
from random import Random
from fittings import bend, desk_lamp
from mesh import ANCHOR, TAU, Part, Vector, linear
from room import WALNUT, OAK
from roastery import pile

CREAM = "fff0d4"
GLAZE = "e6d3b5"
TOP = .93


def papers(part, origin, count):
    """纸底为平面。二十道连续深褶从圆底外缘延伸至波浪形纸口。"""
    n = 160
    for layer in range(count):
        c = Vector(origin) + Vector((0,layer*.0024,0))
        verts, colors = [c], [linear("f2e5d0")]
        faces = [(0,i+1,(i+1)%n+1) for i in range(n)]
        for j,(r,h,depth) in enumerate(((.025,0,0),(.029,.001,.0019),
                                         (.031,.008,.0034),(.054,.07,.0059))):
            for i in range(n):
                a = TAU*i/n
                fold = math.cos(a*20)
                radius = r + depth*fold
                verts.append(c + Vector((radius*cos(a),h,radius*sin(a))))
                ao = .86 - .14*fold
                colors.append(tuple(v*ao for v in linear("fff4df")))
                if j:
                    k,t = 1+(j-1)*n+i,1+(j-1)*n+(i+1)%n
                    faces.append((k,k+n,t+n,t))
        part.batch("Paper").add(verts,faces,colors)


def mug():
    """做一只粗陶杯。杯沿承托滤杯，内壁贴住能随注水量升降的液面。"""
    cup = Part("Cup",ANCHOR["CupRest"],1.14)
    profile = [(0,.004),(.041,.004),(.044,.002),(.045,0),(.05,0),(.052,.002),
               (.052,.006),(.054,.009),(.057,.012),(.059,.016),(.061,.022),
               (.062,.032),(.062,.05),(.061,.082),(.061,.105),(.0615,.114),
               (.062,.118),(.0615,.12),(.0605,.1215),(.059,.122),(.057,.1215),
               (.0555,.12),(.055,.118),(.055,.11),(.055,.034),(.054,.025),
               (.051,.02),(.046,.017),(.038,.015),(0,.015)]
    # 杯足露出陶土。口沿的釉层被磨薄，局部透出浅褐色。
    colors = []
    for _,h in profile:
        for i in range(80):
            a = TAU*i/80
            mark = .49+.15*cos(9*a)+.23*sin(5*a)+.13*cos(23*a)
            if h<=.012:
                tone = Vector(linear("ae7950"))*(.79+.38*mark)
            else:
                wear = max(0,(h-.116)/.006)*mark
                tone = Vector(linear(GLAZE)).lerp(Vector(linear("97582d")),wear)
            colors.append(tuple(tone))
    cup.lathe((0,0,0),profile,"Stoneware",colors,n=80)
    path = bend((.058,.099,0),(.089,.107,0),(.105,.094,0),(.105,.074,0))
    path += bend(path[-1],(.105,.052,0),(.083,.033,0),(.058,.033,0))[1:]
    cup.tube(path,[.008+.004*(2*i/24-1)**6 for i in range(25)],"Stoneware",GLAZE,n=20)
    cup.finish()
    liquid = Part("CoffeeInCup",(0,.103,0),parent=cup)
    liquid.lathe((0,0,0),[(.0554,.001),(.054,.0003),(.052,0),(0,0)],"Enamel","2d140b",n=64)
    # 咖啡贴着杯壁处有一圈不连续的细泡。
    rng = Random(94)
    for i in range(96):
        a = TAU*i/96
        r = rng.uniform(.051,.054)
        size = rng.uniform(.00025,.0015)*(.78+.22*sin(5*a))
        liquid.lathe((r*cos(a),.0003,r*sin(a)),[(size,0),(size*.74,size*.39),(0,size*.57)],
                     "Enamel",rng.choice(("af6935","743716","c48751")),n=6)
    liquid.finish()


def brewing():
    """让陶滤杯底座跨在杯口，纸和粉床跟随滤杯移动。"""
    mug()
    dripper = Part("Brewer",(-2.74,1.052,-.64))
    dripper.lathe((0,0,0),[(.011,0),(.065,0),(.071,.002),(.072,.005),(.069,.008),
                            (.034,.008),(.032,.011),(.011,.011),(.011,0)],"Enamel",CREAM,n=64)
    dripper.lathe((0,0,0),[(.036,.005),(.039,.009),(.067,.078),(.068,.081),
                            (.066,.083),(.064,.082),(.061,.078),(.034,.012),
                            (.032,.01),(.011,.01)],"Enamel",CREAM,n=160,flutes=16,wave=.031)
    dripper.finish()
    paper = Part("FilterPaper",(0,.012,0),parent=dripper)
    papers(paper,(0,0,0),1)
    paper.finish()
    grounds = Part("CoffeeGrounds",(0,.028,0),parent=dripper)
    grounds.lathe((0,0,0),[(.028,-.006),(.029,.001),(.026,.004),(.012,.003),(0,.001)],
                  "Bark","e1a079",n=50)
    grounds.finish()
    rng = Random(2832)
    foam = Part("WetGrounds",(0,.032,0),parent=dripper)
    colors = ("4b2816","66341a","422311","462311","653c20","452310")
    verts,faces,tints = [],[],[]
    for j in range(18):
        for i in range(120):
            a,t = i*TAU/120, j/17
            r = (.035+.0039*cos(20*a)*t**7)*t
            h = .0025-.0022*t*t + rng.uniform(-.00033,.00038)
            verts.append((r*cos(a),h,r*sin(a)))
            ring = 14+1.14*cos(6*a)+.77*sin(17*a)+rng.uniform(-1.31,1.31)
            color = rng.choice(("c48b52","b47444","d2a273")) if abs(j-ring)<1.27 else rng.choice(colors)
            tints.append(linear(color))
            if j:
                k,s = (j-1)*120+i,(j-1)*120+(i+1)%120
                faces.append((k,s,s+120,k+120))
    foam.batch("Grounds").add(verts,faces,tints)
    for i in range(94):
        a,r = rng.random()*TAU,rng.uniform(.014,.029)
        size = rng.uniform(.00018,.00151)
        foam.pad((r*cos(a),.0024-.0017*(r/.03)**2,r*sin(a)),(size,.00051,size),
                 "Grounds",rng.choice(("b47642","e7bd80","271609")),n=6,steps=3)
    foam.finish()
    spares = Part("PaperStack",(-2.703,TOP,-.359))
    spares.box((0,.009,0),(.197,.018,.201),tint=WALNUT,edge=.01)
    papers(spares,(0,.019,0),4)
    spares.finish()


def kettle_handle(pot):
    """两道弯臂从壶壁向外伸出，在木柄两端收进铜箍。"""
    axis = Vector((.02,-.1,0)).normalized()
    top, bottom = Vector((.163,.147,0)), Vector((.183,.047,0))
    for x,y,grip,control,sign in ((.0875,.146,top,(.136,.154,0),1),
                                  (.104,.041,bottom,(.147,.048,0),-1)):
        boss = Vector((x,y,0))
        normal = Vector((1,.163,0)).normalized()
        pot.lathe(boss,[(.016,0),(.017,.004),(.017,.006),(.015,.008),(.01,.012),
                  (.009,.016),(.009,.019),(.006,.019)],"Brass",.8,32,normal)
        arm = bend(boss+normal*.018,control,grip-axis*(sign*.042),grip,18)
        pot.tube(arm,.007,"Brass",n=18)
        pot.lathe(grip,[(.007,-.003),(.011,-.002),(.015,0),(.016,.003),
                  (.016,.007),(.015,.008),(.014,.008)],"Brass",.86,32,axis*sign)
    pot.lathe(top,[(.014,.007),(.016,.008),(.017,.011),(.017,.016),(.0155,.036),
              (.015,.053),(.016,.073),(.017,.084),(.017,.091),(.016,.094),(.014,.095)],
              "Pine","bb8258",n=36,axis=axis)


def gooseneck(pot):
    """从低位接头放样中空壶嘴。水流从卷边中央的锚点流出。"""
    base = Vector((-.102,.057,0))
    normal = Vector((-1,.163,0)).normalized()
    pot.lathe(base,[(.021,0),(.022,.004),(.022,.006),(.02,.008),(.017,.01),
              (.015,.014),(.014,.016),(.012,.016)],"Brass",.85,36,normal)
    path = bend(base+normal*.015,(-.147,.064,0),(-.146,.1,0),(-.151,.136,0),20)
    path += bend(path[-1],(-.156,.172,0),(-.162,.213,0),(-.193,.213,0),20)[1:]
    sizes = [.008+.005*(1-t)**6+.001*t**7 for t in (i/40 for i in range(41))]
    pot.tube(path,sizes,"Brass",n=24)
    # 内壁的面朝向管腔，从壶嘴向里看能看到弯管的背面。
    verts, faces = [], []
    for j,point in enumerate(path):
        tangent = (path[min(j+1,len(path)-1)]-path[max(j-1,0)]).normalized()
        across = Vector((-tangent.y,tangent.x,0))
        for i in range(16):
            angle = TAU*i/16
            verts.append(point+(sizes[j]-.0018)*(across*sin(angle)+Vector((0,0,cos(angle)))))
            if j:
                k,t = (j-1)*16+i,(j-1)*16+(i+1)%16
                faces.append((k,t,t+16,k+16))
    pot.batch("Iron").add(verts,faces,.28)
    pot.lathe(path[-1],[(.0085,-.002),(.0094,-.0015),(.0096,-.0005),(.0093,.0001),
              (.0085,.0004),(.0076,.0004),(.007,.0001),(.007,-.001),(.0074,-.002)],
              "Brass",n=24,axis=path[-1]-path[-2])
    Part("Spout",path[-1],parent=pot)


def kettle():
    """壶底对准放置点。提盖时露出壶口内壁和壶底。"""
    pot = Part("Kettle",ANCHOR["KettleRest"],1.14)
    shell = [(0,.002),(.087,.002),(.096,0),(.102,.001),(.106,.004),
              (.109,.009),(.11,.014),(.11,.025),(.088,.16),(.085,.17),(.081,.179),
              (.075,.185),(.073,.188),(.073,.191),(.072,.193),(.068,.193),
              (.067,.191),(.067,.187),(.069,.183),(.075,.178),(.081,.169),
              (.084,.159),(.106,.024),(.105,.015),(.099,.008),(0,.008)]
    # 炉火使底部发暗，热斑沿壶底向上逐渐淡去。
    colors = []
    for _,h in shell:
        for i in range(72):
            a = TAU*i/72
            wear = max(0,1-h/.034)*(.82+.09*sin(9*a)+.09*cos(13*a))
            colors.append((1-.68*wear,1-.83*wear,1-.91*wear))
    pot.lathe((0,0,0),shell,"Brass",colors,n=72)
    pot.lathe((0,0,0),[(.109,.012),(.111,.013),(.112,.015),(.112,.018),
              (.111,.02),(.109,.021)],"Brass",.82,n=72)
    lid = Part("KettleLid",(0,.193,0),parent=pot)
    lid.lathe((0,0,0),[(0,.003),(.052,.002),(.063,-.002),(.066,-.002),(.066,0),
              (.072,0),(.074,.001),(.074,.004),(.073,.006),(.069,.008),(.053,.013),
              (.032,.017),(.022,.018),(.02,.019),(.02,.021),(.018,.022),(0,.022)],
              "Brass",n=64)
    lid.lathe((0,0,0),[(.014,.022),(.015,.024),(.016,.03),(.022,.037),
              (.024,.042),(.024,.047),(.022,.05),(.016,.052),(0,.0525)],
              "Pine",WALNUT,n=36)
    lid.finish()
    kettle_handle(pot)
    gooseneck(pot)
    pot.finish()
    mat = Part("Trivet",(-2.86,TOP,-.105))
    mat.lathe((0,0,0),[(0,.001),(.133,.002),(.139,.011),(.131,.021),(0,.021)],"Wool","d3b08b",n=48)
    for i in range(3):
        mat.tube([((.134+.006*cos(j*TAU/8+i*TAU/3))*cos(j*TAU/280),
                   .011+.006*sin(j*TAU/8+i*TAU/3),
                   (.134+.006*cos(j*TAU/8+i*TAU/3))*sin(j*TAU/280)) for j in range(281)],
                 .006,"Wool","d6ba93",n=5)
    mat.finish()


def grinder():
    """豆罐用玻璃外壁包住咖啡豆。手磨曲柄以磨芯为转轴。"""
    jar = Part("BeanJar",(-2.85,TOP,-1.5))
    jar.lathe((0,0,0),[(0,0),(.058,0),(.064,.002),(.068,.006),(.069,.012),
              (.069,.172),(.068,.179),(.066,.184),(.063,.188),(.062,.193),
              (.062,.201),(.058,.201),(.058,.192),(.06,.186),(.064,.18),
              (.065,.173),(.065,.015),(.062,.011),(.057,.009),(0,.009)],"JarGlass",n=56)
    jar.lathe((0,0,0),[(0,.197),(.057,.197),(.057,.201),(.067,.201),(.07,.203),
              (.071,.206),(.071,.22),(.07,.224),(.068,.226),(.064,.227),
              (.059,.227),(0,.227)],"Pine","a57450",n=56)
    jar.lathe((0,0,0),[(.07,.205),(.0715,.206),(.0715,.208),(.07,.209)],"Brass",.71,n=56)
    pile(jar)
    jar.finish()

    mill = Part("HandMill",(-2.75,TOP,-1.12))
    base = [(0,.002),(.046,.002),(.054,0),(.058,0),(.061,.003),
               (.062,.009),(.062,.016),(.06,.032),(.055,.073),(.053,.094),
               (.053,.099),(.052,.101),(.05,.102)]
    body = [(.05,.103),(.052,.104),(.053,.107),(.052,.125),
               (.052,.142),(.053,.154),(.056,.174),(.06,.193),(.061,.203),
               (.061,.214),(.06,.218),(.058,.22),(.05,.22)]
    # 接粉杯的边缘和手指常握的窄处磨掉了一些深色木蜡。
    for profile,tone in ((base,"c88d5c"),(body,"daa269")):
        colors = []
        for _,h in profile:
            edge = max(0,1-abs(h-.101)/.009)
            grip = max(0,1-abs(h-.136)/.056)
            for i in range(52):
                a = TAU*i/52
                wear = edge*(.43+.18*cos(16*a)) + grip*(.18+.11*sin(3*a)+.05*cos(7*a))
                colors.append(tuple(Vector(linear(tone)).lerp(Vector(linear("ffdca5")),wear)))
        mill.lathe((0,0,0),profile,"Pine",colors,n=52)
    for h,r in ((.008,.062),(.105,.053),(.21,.061)):
        mill.lathe((0,h,0),[(r-.002,-.003),(r+.0007,-.002),(r+.001,.001),
                   (r+.0006,.0025),(r-.001,.0035)],"Brass",.76,n=52)
    mill.lathe((0,0,0),[(.052,.1),(.053,.101),(.053,.103),(.052,.104)],"Iron",n=52)
    mill.lathe((0,0,0),[(.055,.109),(.056,.11),(.056,.118),(.054,.119),
               (.051,.119),(.051,.109),(.055,.109)],"Leather",.81,n=52)
    mill.lathe((0,0,0),[(.049,.219),(.056,.22),(.058,.222),(.058,.225),
               (.057,.228),(.052,.232),(.038,.239),(.024,.243),(.018,.244),
               (.018,.248),(.016,.25),(.011,.25),(.011,.258),(0,.258)],"Pewter",.68,n=56)
    mill.lathe((0,0,0),[(.017,.243),(.02,.244),(.02,.248),(.018,.25),(.015,.25),
               (.013,.252),(.013,.257),(.011,.257)],"Brass",.83,n=32)
    mill.finish()
    arm = Part("GrinderHandle",(0,.264,0),1.14,parent=mill)
    arm.lathe((0,0,0),[(0,-.006),(.014,-.006),(.016,-.004),(.016,.006),(.014,.009),
              (.01,.009),(.009,.012),(.009,.016),(.007,.018),(0,.018)],"Brass",n=32)
    path = bend((.038,0,0),(.06,0,0),(.069,.029,0),(.091,.029,0),18)
    arm.tube([(.014,0,0),*path,(.134,.029,0)],.0055,"Pewter",n=16)
    arm.lathe((.144,0,0),[(0,.019),(.008,.019),(.012,.022),(.012,.036),(.01,.039),
              (.008,.04),(.008,.045),(.011,.047),(.011,.05),(0,.05)],"Brass",n=24)
    arm.lathe((.144,0,0),[(.01,.049),(.014,.05),(.019,.055),(.022,.061),
              (.023,.068),(.022,.076),(.018,.082),(.013,.085),(.007,.086),(0,.086)],
              "Pine","a66d47",n=32)
    arm.finish()


def counter():
    """水槽四周分块铺板，给金属槽和龙头留出真实凹口。"""
    table = Part("CoffeeCounter")
    for z in (-1.839,1.276):
        for x in (-3.292,-2.617):
            table.beam((x,.012,z),(x,.875,z*.97),.1,.104,tint=OAK,edge=.009)
            table.shadow((x,.002,z),.209,.179)
        table.box((-2.961,.278,z),(.717,.082,.052),tint=WALNUT)
    for x in (-3.287,-2.602):
        table.box((x,.782,-.258),(.082,.151,3.212),tint=WALNUT)
    table.box((-2.956,.28,-.285),(.064,.092,3.137),tint=WALNUT)
    table.box((-2.956,.879,-.77),(.91,.102,2.38),"Worktop",tint="edc69e",edge=.009)
    table.box((-2.956,.879,1.26),(.91,.102,.28),tint="edc69e",edge=.009,grain=2)
    for x,w in ((-3.291,.24),(-2.556,.11)):
        table.box((x,.879,.77),(w,.102,.7),tint="edc69e",grain=2)
    for name,scale in (("CupRest",.113),("Beans",.131),("KettleRest",.206),("Grinder",.112)):
        x,_,z = ANCHOR[name]
        table.shadow((x,.931,z),scale,scale)
    for side in (-1,1):
        x,z = -2.888+side*.276,.77+side*.34
        table.box((x,.822,.77),(.023,.223,.7),"Pewter")
        table.box((-2.888,.822,z),(.557,.221,.024),"Pewter")
        table.box((x,.934,.77),(.046,.013,.735),"Pewter")
        table.box((-2.888,.934,z),(.578,.013,.048),"Pewter")
    table.box((-2.888,.721,.77),(.562,.016,.682),"Pewter",.51)
    table.rod((-2.891,.728,.77),(-2.891,.733,.77),.039,"Iron")
    table.rod((-3.227,TOP,.77),(-3.227,1.191,.77),.025,"Brass",n=18)
    table.tube([(-3.227,1.18,.77),(-3.227,1.277,.77),(-3.186,1.315,.77),
                (-2.959,1.315,.77),(-2.906,1.287,.77),(-2.906,1.213,.77)],.018,"Brass",n=18)
    table.rod((-2.906,1.201,.77),(-2.906,1.237,.77),.021,"Pewter")
    table.rod((-3.218,1.024,.77),(-3.215,1.025,.918),.013,"Brass")
    table.pad((-3.215,1.025,.918),(.029,.027,.033),"Pine",WALNUT)
    for z in (-1.39,-.47,.55,1.031):
        table.shadow((-2.988,.002,z),.932,1.247)
    table.finish()
    Part("Faucet",(-2.906,1.2,.77))
    desk_lamp(TOP)
    towel = Part("Towel")
    for i in range(21):
        t = i/21
        strip = "344b6a" if i in (2,4,17) else CREAM
        a,b = .139+.249*t,.139+.249*(i+1)/21
        verts = []
        for x,y in ((-2.947,.935),(-2.64,.939),(-2.501,.935),(-2.489,.916),(-2.475,.804),(-2.47,.653)):
            for z in (a,b):
                verts.append((x+.006*sin(z*147),y+.004*cos(z*156),z))
        towel.batch("Wool").add(verts,[(k,k+1,k+3,k+2) for k in range(0,10,2)],strip,
                                [(k/2,z) for k in range(6) for z in (t,t+1/21)])
    towel.finish()
