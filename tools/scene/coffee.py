"""手冲台、器具、备用滤纸及接水位置。"""

import math
from math import sin, cos
from mesh import ANCHOR, TAU, Part, Vector, rng, linear
from room import WALNUT, OAK

CREAM = "fff0d4"
GLAZE = "597590"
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


def brewing():
    """让陶滤杯底座跨在杯口，纸和粉床跟随滤杯移动。"""
    cup = Part("Cup",ANCHOR["CupRest"],1.14)
    cup.lathe((0,0,0),[(0,.001),(.054,.001),(.061,.005),(.064,.014),(.063,.017)],"Enamel","ac6e41",48)
    cup.lathe((0,0,0),[(.059,.012),(.065,.014),(.066,.024),(.063,.079),
              (.06,.113),(.059,.119),(.056,.122),(.054,.119),(.054,.114),
              (.058,.033),(.053,.019),(0,.018)],"Enamel",GLAZE,56)
    cup.lathe((0,0,0),[(.059,.118),(.0585,.121),(.055,.122),(.054,.12)],"Enamel","c99e77",56)
    cup.tube([(.054+.045*sin(i*math.pi/22),.07+.035*cos(i*math.pi/22),0)
              for i in range(23)],.007,"Enamel",GLAZE,n=12)
    cup.finish()
    liquid = Part("CoffeeInCup",(0,.103,0),parent=cup)
    liquid.lathe((0,0,0),[(.055,-.004),(.055,0),(0,0)],"Enamel","321811",44)
    liquid.lathe((0,0,0),[(.054,.0005),(.049,.0006)],"Enamel","ae6230",46)
    liquid.finish()

    dripper = Part("Brewer",(-2.74,1.052,-.64))
    dripper.lathe((0,0,0),[(.011,0),(.065,0),(.071,.002),(.072,.005),(.069,.008),
                            (.034,.008),(.032,.011),(.011,.011)],"Enamel",CREAM,n=64)
    dripper.lathe((0,0,0),[(.036,.005),(.039,.009),(.067,.078),(.068,.081),
                            (.066,.083),(.064,.082),(.061,.078),(.034,.012),
                            (.032,.01),(.011,.01)],"Enamel",CREAM,n=96,flutes=16,wave=.031)
    dripper.finish()
    paper = Part("FilterPaper",(0,.012,0),parent=dripper)
    papers(paper,(0,0,0),1)
    paper.finish()
    grounds = Part("CoffeeGrounds",(0,.028,0),parent=dripper)
    grounds.lathe((0,0,0),[(.028,-.006),(.029,.001),(.026,.004),(.012,.003),(0,.001)],
                  "Bark","e1a079",n=50)
    grounds.finish()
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


def kettle():
    """壶以底部为原点，出水锚点位于中空壶嘴的上沿。"""
    pot = Part("Kettle",ANCHOR["KettleRest"],1.14)
    pot.lathe((0,0,0),[(0,0),(.098,0),(.105,.005),(.109,.015),(.108,.024),
                      (.073,.189),(.069,.195),(.065,.193),(.065,.184)],"Brass",n=58)
    pot.lathe((0,0,0),[(.108,.012),(.111,.014),(.111,.019),(.107,.02)],"Brass",n=58)
    lid = Part("KettleLid",(0,.193,0),parent=pot)
    lid.lathe((0,-.193,0),[(0,.193),(.07,.193),(.071,.198),(.066,.202),(.033,.209),
                      (.025,.209),(.022,.216),(0,.216)],"Brass",n=48)
    lid.lathe((0,-.193,0),[(.019,.213),(.021,.217),(.027,.232),(.028,.241),(.023,.245),
                      (0,.245)],"Pine",WALNUT,n=32)
    lid.finish()
    pot.tube([(.067,.156,0),(.079,.179,0),(.117,.198,0),(.133,.19,0),(.18,.082,0)],
             .011,"Brass",n=12)
    pot.rod((.113,.204,0),(.179,.061,0),.021,"Pine",WALNUT,n=24,tip=.019)
    # 三次曲线连接低位出水口和竖起的细颈，末端向外微弯。
    profile = [(-.097,.055),(-.172,.072),(-.117,.216),(-.193,.213)]
    path = []
    for i in range(30):
        u = i/29
        weights = ((1-u)**3,3*u*(1-u)**2,3*u*u*(1-u),u**3)
        x,y = [sum(p[k]*w for p,w in zip(profile,weights)) for k in range(2)]
        path.append((x,y,0))
    pot.tube(path,[.009+.007*(1-i/29)**6+.002*(i/29)**8 for i in range(30)],"Brass",n=16)
    pot.rod((-.193,.213,0),(-.19,.213,0),.008,"Iron",.18)
    pot.finish()
    Part("Spout",path[-1],parent=pot)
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
    jar.lathe((0,0,0),[(0,.002),(.062,.002),(.069,.01),(.069,.177),(.064,.186),
              (.062,.192),(.062,.21),(.058,.21),(.058,.196),(.065,.18),(.065,.011),
              (0,.01)],"JarGlass",n=44)
    jar.lathe((0,0,0),[(0,.202),(.068,.202),(.071,.205),(.071,.225),(.067,.23),(0,.23)],
              "Pine",WALNUT,n=38)
    for row in range(10):
        phase = rng.random()*TAU
        count = rng.randint(15,17)
        for i in range(count):
            a = TAU*i/count + phase + rng.uniform(-.064,.064)
            center = (.054*cos(a),.019+row*.0143+rng.uniform(-.006,.006),.054*sin(a))
            jar.pad(center,(.0088,rng.uniform(.007,.011),.012),"Enamel",rng.choice(("502715","663619","432013")),
                    (rng.uniform(-1.4,1.1),-a,rng.uniform(-.54,.54)),n=7,steps=5)
    jar.rod((0,.013,0),(0,.145,0),.05,"Bark","9c6f57",n=26)
    for i in range(22):
        a, r = rng.uniform(0,TAU),rng.uniform(.009,.045)
        jar.pad((r*cos(a),.145,r*sin(a)),(.01,.009,.013),"Enamel","542715",(a,.27,0),n=7,steps=5)
    for h in (.007,.182):
        jar.lathe((0,h,0),[(.068,0),(.071,.001),(.071,.004),(.067,.005)],"JarGlass",n=44)
    jar.finish()
    mill = Part("HandMill",(-2.75,TOP,-1.12))
    mill.lathe((0,0,0),[(0,.001),(.056,.001),(.061,.007),(.061,.019),(.054,.071),
                        (.05,.126),(.055,.183),(.061,.231),(.059,.24),(.033,.24)],
               "Pine","ddb181",n=44)
    mill.lathe((0,0,0),[(.049,.113),(.052,.114),(.052,.134),(.049,.135)],"Brass",n=40)
    mill.lathe((0,0,0),[(.042,.239),(.044,.243),(.042,.249),(.017,.25),(.016,.263),(0,.263)],"Pewter",n=28)
    mill.finish()
    arm = Part("GrinderHandle",(0,.264,0),1.14,parent=mill)
    arm.rod((0,-.007,0),(0,.017,0),.014,"Brass")
    arm.tube([(0,0,0),(.044,0,0),(.055,.003,0),(.075,.026,0),(.084,.029,0),
              (.144,.029,0)],.0055,"Pewter",n=8)
    arm.rod((.144,.023,0),(.144,.058,0),.009,"Brass")
    arm.pad((.144,.059,0),(.025,.023,.025),"Pine",WALNUT,n=18,steps=12)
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
    table.box((-2.956,.879,-.77),(.91,.102,2.38),tint="edc69e",edge=.009)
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
    lamp = Part("DeskLamp")
    lamp.rod((-3.281,TOP,-1.718),(-3.281,TOP+.038,-1.718),.117,"Brass",n=28)
    elbow = (-3.267,1.744,-1.713)
    shade = (-2.96,1.616,-1.24)
    lamp.rod((-3.281,.965,-1.718),elbow,.019,"Brass")
    lamp.rod(elbow,shade,.017,"Brass")
    for p in (elbow,shade):
        lamp.pad(p,(.038,.041,.041),"Brass")
    lamp.lathe(shade,[(.159,-.115),(.161,-.102),(.139,-.049),(.089,-.008),
                     (.054,.018),(.047,.064),(0,.064)],"Brass",n=36)
    lamp.pad((-2.96,1.541,-1.24),(.119,.019,.119),"Cloud",n=25)
    lamp.finish()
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
