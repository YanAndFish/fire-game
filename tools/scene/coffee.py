"""手冲台、器具、备用滤纸及接水位置。"""

import math
from math import sin, cos
from random import Random
from fittings import bend, desk_lamp
from mesh import ANCHOR, TAU, Part, Vector, linear
from room import WALNUT, OAK
from roastery import pile
from sink import basin, faucet

CREAM = "fff0d4"
GLAZE = "779ccb"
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
        part.batch("Paper").add(verts,faces,colors,[((v.x-c.x)*17,(v.z-c.z)*17) for v in verts])


def mug():
    """做一只粗陶杯。杯沿承托滤杯，内壁贴住能随注水量升降的液面。"""
    cup = Part("Cup",ANCHOR["CupRest"],1.14)
    profile = [(0,.004),(.041,.004),(.044,.002),(.045,0),(.053,0),(.057,.002),
               (.059,.007),(.065,.011),(.066,.013),(.068,.016),(.069,.022),
               (.07,.032),(.069,.05),(.065,.082),(.0615,.105),(.061,.114),
               (.062,.118),(.0615,.12),(.0605,.1215),(.059,.122),(.057,.1215),
               (.0555,.12),(.055,.118),(.055,.11),(.055,.034),(.054,.025),
               (.051,.02),(.046,.017),(.038,.015),(0,.015)]
    # 杯足露出陶土。口沿的釉层被磨薄，局部透出浅褐色。
    colors = []
    for _,h in profile:
        for i in range(80):
            a = TAU*i/80
            mark = .49+.15*cos(9*a)+.23*sin(5*a)+.13*cos(23*a)
            if h<=.011:
                tone = Vector(linear("ae7950"))*(.79+.38*mark)
            else:
                wear = max(0,(h-.116)/.006)*mark
                tone = Vector(linear(GLAZE)).lerp(Vector(linear("97582d")),wear)
            colors.append(tuple(tone))
    cup.lathe((0,0,0),profile[:8],"Clay",colors[:8*80],n=80)
    cup.lathe((0,0,0),profile[7:],"Stoneware",colors[7*80:],n=80)
    path = bend((.058,.099,0),(.094,.113,0),(.112,.099,0),(.112,.075,0))
    path += bend(path[-1],(.112,.053,0),(.093,.036,0),(.064,.033,0))[1:]
    cup.tube(path,[.008+.004*(2*i/24-1)**6 for i in range(25)],"Stoneware",GLAZE,n=20)
    cup.finish()
    liquid = Part("CoffeeInCup",(0,.103,0),parent=cup)
    # 同心网格让波峰能穿过杯心。外圈略高，贴住内壁形成弯月面。
    rings = [(.0554,.001),(.0545,.00038),(.053,.00008)]
    rings += [(i*.0032,0) for i in range(16,-1,-1)]
    liquid.lathe((0,0,0),rings,"Coffee","35160a",n=72)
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
    verts,faces,tints = [(0,.0034,0)],[],[linear("3f200e")]
    for j in range(1,25):
        for i in range(120):
            a,t = i*TAU/120, j/24
            r = (.0359+.0041*cos(20*a)*t**7)*t
            h = .0034-.0028*t*t + rng.uniform(-.00013,.00014)
            verts.append((r*cos(a),h,r*sin(a)))
            ring = 19+1.14*cos(6*a)+.77*sin(17*a)+rng.uniform(-1.31,1.31)
            color = rng.choice(("c48b52","b47444","d2a273")) if abs(j-ring)<1.27 else rng.choice(colors)
            tints.append(linear(color))
            k,s = 1+(j-1)*120+i,1+(j-1)*120+(i+1)%120
            faces.append((0,s,k) if j==1 else (k-120,s-120,s,k))
    foam.batch("Grounds").add(verts,faces,tints)
    for i in range(94):
        a,r = rng.random()*TAU,rng.uniform(.014,.029)
        size = rng.uniform(.00018,.00151)
        foam.pad((r*cos(a),.0034-.0028*(r/.036)**2,r*sin(a)),(size,.00051,size),
                 "Grounds",rng.choice(("b47642","e7bd80","271609")),n=6,steps=3)
    foam.finish()
    spares = Part("PaperStack",(-2.703,TOP,-.359))
    spares.box((0,.009,0),(.197,.018,.201),tint=WALNUT,edge=.01)
    papers(spares,(0,.019,0),4)
    spares.finish()


def kettle_handle(pot):
    """从壶肩伸出一个铆接铜座。木柄下端悬空，指节和热壶壁之间留出空隙。"""
    boss = Vector((.076,.163,0))
    axis = Vector((1,.205,0)).normalized()
    pot.lathe(boss,[(.022,-.006),(.023,.001),(.022,.005),(.016,.008),(.01,.012)],
              "Brass",.8,40,axis)
    elbow = bend(boss+axis*.009,(.111,.176,0),(.124,.187,0),(.135,.166,0),18)
    pot.tube(elbow,.009,"Brass",n=28)
    grip = elbow[-1]
    direction = Vector((.051,-.106,0)).normalized()
    pot.lathe(grip,[(.009,-.019),(.012,-.017),(.013,-.015),(.013,-.01),
              (.016,-.009),(.018,-.004),(.017,.001)],"Brass",1,36,direction)
    pot.lathe(grip,[(.012,-.005),(.017,-.002),(.019,.002),(.02,.008),(.019,.017),
              (.017,.048),(.018,.085),(.019,.103),(.018,.109),(.016,.113),(.009,.115),(0,.115)],
              "Pine","c68d61",n=44,axis=direction)


def gooseneck(pot):
    """用沿弧线逐渐收窄的内外两层管壁围出壶嘴。斜切口的长轴朝前。"""
    base = Vector((-.102,.053,0))
    axis = Vector((-1,.205,0)).normalized()
    pot.lathe(base,[(.017,-.004),(.017,.001),(.016,.004),(.012,.006),(.01,.009)],
              "Brass",.8,36,axis)
    path = bend(base+axis*.006,(-.149,.065,0),(-.139,.124,0),(-.151,.174,0),28)
    path += bend(path[-1],(-.158,.204,0),(-.171,.219,0),(-.193,.213,0),24)[1:]
    n = 32
    verts, uv, faces = [],[],[]
    for j,point in enumerate(path):
        t = j/(len(path)-1)
        tangent = (path[min(j+1,len(path)-1)]-path[max(j-1,0)]).normalized()
        across = Vector((tangent.y,-tangent.x,0))
        radius = .0076+.003*(1-t)**4+.0011*t**8
        for i in range(n):
            a = TAU*i/n
            # 上唇较短，最后几圈的顶点沿管轴滑向壶身。
            radial = across*cos(a) + Vector((0,0,sin(a)))
            verts.append(point+radius*radial-tangent*(.0095*cos(a)*t**16))
            if j:
                k,v = (j-1)*n+i,(j-1)*n+(i+1)%n
                faces.append((k,k+n,v+n,v))
                uv.extend([(i/n,(j-1)/(len(path)-1)),(i/n,t),((i+1)/n,t),((i+1)/n,(j-1)/(len(path)-1))])
    pot.batch("Brass").add(verts,faces,corner_uv=uv)
    # 壶嘴内壁背光。金属切面单独计算法线，形成沿口的一道亮线。
    inner = [p.lerp(path[i//n],.17) for i,p in enumerate(verts)]
    pot.batch("Brass").add(inner,[f[::-1] for f in faces],.089,
                           [(i%n/n,(i//n)/(len(path)-1)) for i in range(len(verts))])
    edge = [(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)]
    pot.batch("Brass").add(verts[-n:]+inner[-n:],edge,1,[(p.x*9,p.z*9) for p in verts[-n:]+inner[-n:]])
    Part("Spout",path[-1],parent=pot)


def kettle():
    """壶底对准放置点。提盖时露出壶口内壁和壶底。"""
    pot = Part("Kettle",ANCHOR["KettleRest"],1.14)
    shell = [(0,.002),(.087,.002),(.096,0),(.102,.001),(.106,.004),
              (.109,.009),(.11,.014),(.11,.025),(.078,.176),(.076,.185),
              (.074,.189),(.073,.192),(.072,.193),(.068,.193),(.067,.192),
              (.067,.189),(.07,.182),(.073,.176),(.106,.024),(.105,.015),(.099,.008),(0,.008)]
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
    lid.lathe((0,0,0),[(.013,.022),(.014,.024),(.015,.027),(.021,.031),
              (.025,.039),(.026,.049),(.024,.052),(.019,.053),(0,.0535)],
              "Pine",WALNUT,n=36)
    lid.finish()
    kettle_handle(pot)
    gooseneck(pot)
    pot.finish()
    mat = Part("Trivet",(-2.86,TOP,-.105))
    # 从中心向外盘绕三股麻绳，外圈末端收在绳股下。
    mat.lathe((0,0,0),[(0,.001),(.124,.001),(.127,.01),(.124,.014),(0,.014)],"Wool","ac8056",n=72)
    for i,color in enumerate(("f1d4a9","dbb98d","e9c8a4")):
        path = []
        for j in range(1081):
            t = j/1080
            a = TAU*6*t
            twist = TAU*(14*t+127*t*t+i/3)
            radius = .01+.12*t+.005*cos(twist)
            path.append((radius*cos(a),.011+.0048*sin(twist),radius*sin(a)))
        mat.tube(path,.0058,"Wool",color,n=7)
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
            table.shadow((x,.002,z),.134,.128)
        table.box((-2.961,.278,z),(.717,.082,.052),tint=WALNUT)
    for x in (-3.287,-2.602):
        table.box((x,.782,-.258),(.082,.151,3.212),tint=WALNUT)
    table.box((-2.956,.28,-.285),(.064,.092,3.137),tint=WALNUT)
    table.box((-2.956,.879,-.77),(.91,.102,2.38),"Worktop",tint="edc69e",edge=.009)
    table.box((-2.956,.879,1.26),(.91,.102,.28),tint="edc69e",edge=.009,grain=2)
    for x,w in ((-3.291,.24),(-2.556,.11)):
        table.box((x,.879,.77),(w,.102,.7),tint="edc69e",grain=2)
    # 壶垫和手磨固定在桌上，能拿走的器具由游戏按落点绘制接触阴影。
    for name,scale in (("KettleRest",.15),("Grinder",.112)):
        x,_,z = ANCHOR[name]
        table.shadow((x,.931,z),scale,scale)
    basin(table)
    faucet(table, TOP)
    table.finish()
    desk_lamp(TOP)
    towel = Part("Towel")
    path = [(-2.947,.937),(-2.81,.938),(-2.64,.94),(-2.515,.938)]
    path += [(-2.515+.031*sin(i*TAU/40),.907+.031*cos(i*TAU/40)) for i in range(1,11)]
    path += [(-2.484+.012*t*t,.907-.254*t) for t in (j/12 for j in range(1,13))]
    verts,faces,uv,colors = [],[],[],[]
    for j,(x,y) in enumerate(path):
        drop = max(0,(.937-y)/.284)
        for i in range(97):
            t = i/96
            phase = t*TAU*5.35+.41*drop
            z = .139+.249*t
            ripple = sin(phase)+.3*sin(phase*2+.5)
            verts.append((x+.009*drop*ripple,y+.003*ripple+.002*cos(11*t),z))
            uv.append((t*1.46,(x+2.947+.937-y)*5))
            stripe = i in (9,10,17,18,19,76,77,78,85,86)
            colors.append(linear("355071" if stripe else "c9b896" if i in (1,95) else CREAM))
            k = len(verts)-1
            if i and j:
                faces.append((k-98,k-97,k,k-1))
    towel.batch("Linen").add(verts,faces,colors,uv)
    towel.tube(verts[-97:],.0017,"Linen","f0d6b6",n=7)
    towel.finish()
