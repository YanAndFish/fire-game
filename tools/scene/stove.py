"""铸铁炉、门铰链、炉膛和劈柴区。"""

import math
from math import cos, sin
from mesh import ANCHOR, TAU, Part, Vector, rng
from room import wood_block, OAK, WALNUT

ANGLE = -.65
CENTER = (ANCHOR["StoveTop"][0],0,ANCHOR["StoveTop"][2])


def billets(part, start, end, radius, tint=1, split=False):
    """以同一轴线生成粗皮、切面和劈开的平面。"""
    a,b = Vector(start), Vector(end)
    axis = (b-a).normalized()
    u = axis.orthogonal().normalized()
    v = u.cross(axis)
    n = 5 if split else 13
    ends = [[],[]]
    for i in range(n+1):
        angle = TAU * i/n * (.251 if split else 1) + (math.pi*.717 if split else 0)
        d = (u*cos(angle)+v*sin(angle)) * radius*rng.uniform(.92,1.05)
        ends[0].append(a+d)
        ends[1].append(b+d*rng.uniform(.92,1.028))
    if not split:
        for ring in ends:
            ring[-1] = ring[0]
    for i in range(n):
        p,q,r,s = ends[0][i],ends[1][i],ends[1][i+1],ends[0][i+1]
        part.batch("Bark").add([p,q,r,s],[(0,1,2,3)],tint,
                               [(i/n,0),(i/n,1),((i+1)/n,1),((i+1)/n,0)])
    for ring,c,sign in zip(ends,(a,b),(1,-1)):
        uv = [(.5+(p-c).dot(u)*1.35,.5+(p-c).dot(v)*1.35) for p in ring]
        part.batch("EndGrain").add(ring+[c],[(i,i+1,n+1)[::sign] for i in range(n)],
                                   tint,uv+[(.5,.5)])
    if split:
        for i,sign in ((0,1),(n,-1)):
            part.batch("Pine").add([a,b,ends[1][i],ends[0][i]],[(0,1,2,3)[::sign]],
                                   tint,[(0,0),(.45,0),(.45,.15),(0,.15)])


def slate(stove):
    """整片板岩保留原地脚高度。两级内缩的底座在石板下留出阴影缝。"""
    stove.box((0,.046,-.097),(1.422,.092,1.246),"Iron",.41,.009)
    stove.box((0,.099,-.097),(1.39,.014,1.216),"Iron",.18,.003)
    stove.shadow((0,.002,-.097),1.41,1.27)
    for x in (-.61,0,.61):
        stove.shadow((x,.002,.468),.647,.272)

    # 台面和侧面分开计算法线。圆角沿着同一组弧线收边。
    outline = []
    for corner in range(4):
        r = .082 if corner < 2 else .032
        cx = (.793-r) * (1 if corner in (0,3) else -1)
        cz = (.7025-r) * (1 if corner < 2 else -1) - .097
        for step in range(9):
            angle = (corner + step/8) * math.pi/2
            outline.append((cx,cz,r,cos(angle),sin(angle)))
    shape = [(0.106,.007),(.112,0),(.155,0),(.160,.002),(.162,.006)]
    rings = [[(x+(r-d)*u,h,z+(r-d)*v) for x,z,r,u,v in outline] for h,d in shape]
    surface = stove.batch("Slate")
    n = len(outline)
    for k,points in ((1,rings[0]),(-1,rings[-1])):
        surface.add(points,[tuple(range(n))[::k]],uv=[(x,z) for x,_,z in points])
    for i,(lower,upper) in enumerate(zip(rings,rings[1:])):
        faces = [(j,j+n,(j+1)%n+n,(j+1)%n) for j in range(n)]
        surface.add(lower+upper,faces,(.5,.71,.93,1)[i],
                    [(x+z,y) for x,y,z in lower+upper])


def flue(stove):
    """烟管铅直穿过屋面。薄护圈的上下沿顺着屋顶坡度裁切。"""
    x,z = .121,-.281
    stove.lathe((x,1.363,z),[(.163,0),(.161,.037),(.138,.064),(.118,.067),(.118,1.884)],
                "Iron",n=44)
    for y in (1.84,2.391):
        stove.lathe((x,y,z),[(.117,0),(.123,.004),(.123,.026),(.117,.03)],"Iron",n=44)
        stove.lathe((x,y,z),[(.122,.009),(.125,.011),(.125,.017),(.122,.019)],"Brass",.36,n=44)
    cx = CENTER[0]+x*cos(ANGLE)+z*sin(ANGLE)
    cz = CENTER[2]-x*sin(ANGLE)+z*cos(ANGLE)
    collar = Part("ChimneyCollar",(cx,4.535-.68*cx-.0675*math.hypot(1,.68),cz))
    verts,faces = [],[]
    n = 64
    for row,(r,dy) in enumerate(((.116,-.06),(.134,-.056),(.14,-.029),(.198,-.024),
                                 (.205,-.017),(.205,.006))):
        for j in range(n):
            dx = r*cos(TAU*j/n)
            verts.append((dx,dy-.68*dx,r*sin(TAU*j/n)))
            if row:
                a,b = (row-1)*n+j,(row-1)*n+(j+1)%n
                faces.append((a,a+n,b+n,b))
    collar.batch("Iron").add(verts,faces,.58)
    collar.finish()


def carrier(stove):
    """把四块备用柴束在低矮的铁架里。整架与可拾取的柴分开命名。"""
    rack = Part("HearthCarrier",(.648,.162,.267),parent=stove)
    rack.shadow((0,.002,0),.19,.337)
    # 两条扁铁在底部弯成 U 形，前后通透，劈柴的端面朝炉门一侧。
    for z in (-.144,.144):
        path = [(-.127,.233),(-.117,.066),(-.108,.041),(-.09,.024),(-.063,.018),
                (.063,.018),(.09,.024),(.108,.041),(.117,.066),(.127,.233)]
        for (a,b),(c,d) in zip(path,path[1:]):
            rack.beam((a,b,z),(c,d,z),.012,.027,"Iron",.86,.002)
        for side in (-1,1):
            rack.box((side*.075,.009,z),(.043,.018,.035),"Iron",edge=.003)
            rack.shadow((side*.075,.001,z),.055,.088)
    for side in (-1,1):
        x = side*.123
        rack.box((x,.225,0),(.012,.023,.352),"Iron",edge=.004)
        rack.rod((x-side*.012,.225,0),(x+side*.014,.225,0),.009,"Brass",.41)
    strap = [(-.127,.213),(-.129,.268),(-.106,.344),(-.066,.401),(-.029,.419),
             (.029,.419),(.066,.401),(.106,.344),(.129,.268),(.127,.213)]
    for (a,b),(c,d) in zip(strap,strap[1:]):
        rack.beam((a,b,0),(c,d,0),.006,.038,"Leather",edge=.0015)

    for i,(x,y,roll,front) in enumerate(((-.052,.105,.04,.221),(.051,.107,-.06,.19),
                                         (-.051,.186,-.084,.213),(.049,.185,.09,.235))):
        # 从一个扇形断面挤出四分之一原木，两块劈面和带皮弧面分开铺纹理。
        edge = [(0,0)]
        for j in range(11):
            angle = -.75*math.pi+j*math.pi/20+roll
            r = .081+.002*sin(7*j+i)
            edge.append((r*cos(angle),r*sin(angle)))
        ends = [[(x+u,y+v,z) for u,v in edge] for z in (-.209,front)]
        for j,points in enumerate(ends):
            rack.batch("EndGrain").add(points,[tuple(range(12))[::2*j-1]],1,
                                      [(.5+u*2,.5+v*2) for u,v in edge])
        for j in range(12):
            k = (j+1)%12
            mat = "Pine" if j in (0,11) else "Bark"
            rack.batch(mat).add([ends[0][j],ends[0][k],ends[1][k],ends[1][j]],[(0,1,2,3)],
                                1,[(0,j*.03),(0,(j+1)*.03),(.45,(j+1)*.03),(.45,j*.03)])
    rack.finish()


def stove():
    """方门左侧为铰链，炉顶锚点刚好落在最上层铁板。"""
    stove = Part("Stove",CENTER,ANGLE)
    # 给炉台单独分配随机数区间，使它的细节变化不移动窗外的树和冰山。
    start = rng.getstate()
    slate(stove)
    flue(stove)
    carrier(stove)
    rng.setstate(start)
    for _ in range(4353):
        rng.random()
    for side in (-1,1):
        for z in (-.293,.295):
            stove.box((side*.392,.253,z),(.081,.185,.102),"Iron",.7,.01,
                      rot=(.087*(1 if z>0 else -1),0,-side*.095))
            stove.shadow((side*.392,.165,z),.13,.14)
        stove.box((side*.432,.843,0),(.087,.932,.741),"Iron",edge=.018)
        for i in range(6):
            stove.box((side*.476,.836,(i-2.5)*.116),(.013,.73,.026),"Iron",.91)
    stove.box((0,.809,-.34),(.824,.931,.078),"Iron",.5,.011)
    stove.box((0,.417,0),(.94,.18,.759),"Iron",.96,.015)
    stove.box((0,.496,.023),(.86,.042,.689),"Iron",.51)
    for y,w,d,h in ((.343,.971,.795,.035),(1.289,.978,.798,.058),(1.341,1.018,.83,.046)):
        stove.box((0,y,0),(w,h,d),"Iron",edge=.009)
    stove.box((0,.421,.382),(.583,.107,.023),"Pewter",.12)
    for i in range(4):
        stove.box(((i-1.5)*.122,.425,.397),(.103,.031,.012),"Iron",.16)
    for i in range(178):
        x,z = rng.uniform(-.377,.377),rng.uniform(-.278,.32)
        r = rng.uniform(.008,.041)
        stove.pad((x,rng.uniform(.527,.561),z),(r*1.3,r*.66,r),"Ember" if i%3 else "Stone",.59,n=6,steps=3)
    stove.shadow((0,.164,0),1.027,.757)
    stove.finish()

    door = Part("StoveDoor",(-.447,.502,.407),parent=stove)
    for i,(w,h,z,l,mat,col) in enumerate(((.925,.773,0,.082,"Iron",.9),
                                          (.881,.745,.038,.018,"Pewter",.28),
                                          (.783,.633,.03,.02,"Iron",.61))):
        for side in (-1,1):
            door.box((.447+side*(w-l)*.5,.393,z),(l,h,.075 if i==0 else .018),mat,col,.008)
            door.box((.447,.393+side*(h-l)*.5,z),(w-l*1.215,l,.076 if i==0 else .02),mat,col,.008)
    door.box((.447,.393,.004),(.786,.652,.005),"Glass",edge=0)
    for y in (.128,.66):
        door.rod((0,y-.07,0),(0,y+.07,0),.026,"Pewter",.43)
    door.tube([(.872,.503,.043),(.89,.502,.108),(.89,.478,.12),(.89,.242,.12),
               (.89,.225,.101),(.872,.221,.043)],.018,"Brass",n=14)
    door.finish()
    for i,(a,b,r) in enumerate((
            ((-.326,.604,.163),(.283,.576,.073),.127),
            ((-.239,.69,-.19),(.297,.63,.214),.11),
            ((-.321,.676,.212),(.211,.874,.008),.108))):
        log = Part(f"FireLog{i+1}",parent=stove)
        billets(log,a,b,r,.047,split=True)
        for k in range(14):
            start = Vector(a).lerp(Vector(b),rng.random())
            end = start+Vector((rng.uniform(.013,.057),rng.uniform(-.013,.013),.007))
            log.tube([start,end],rng.uniform(.001,.005),"Ember",n=4)
        log.finish()
    tinder = Part("FireTinder",parent=stove)
    for i in range(9):
        x = rng.uniform(-.14,.148)
        tinder.rod((x,.551,.299),(-x,.536,.094),.011,"Pine",OAK,n=6)
    tinder.finish()


def flames():
    """在参考渲染中使用与浏览器相同的火焰贴图和位置。"""
    flame = Part("FlameCards",ANCHOR["FireSource"],ANGLE)
    for z in (-.055,-.184):
        flame.batch("Flames").add([(-.366,-.021,z),(.366,-.021,z),(.366,.633,z),(-.366,.633,z)],
                                  [(0,1,2,3)],uv=[(0,0),(1,0),(1,1),(0,1)])
    flame.finish()


def chopping():
    """短斧绕握柄末端转动，待劈木段与劈好后的柴分别显隐。"""
    block = Part("Block",(2.26,0,1.61))
    wood_block(block,.516,.305,.003)
    block.finish()
    log = Part("ChopLog",(2.26,.517,1.61))
    billets(log,(0,0,0),(0,.313,0),.129)
    log.finish()
    axe = Part("Axe",(1.729,1.122,1.57),-.073)
    axe.tube([(-.049,.007,0),(-.039,.012,0),(.025,.002,0),(.147,-.027,0),
              (.303,-.109,0),(.451,-.154,0),(.59,-.19,0)],
             [.028,.039,.036,.027,.024,.031,.032],"Pine",OAK,n=14)
    axe.rod((.538,-.178,0),(.582,-.188,0),.034,"Pine",OAK)
    # 斧刃比斧背更宽。两排浅色斜面形成磨亮的刃口。
    for upper, lower, mat in (((.038,.049,-.127),(.045,.037,-.196),"Iron"),
                            ((.045,.037,-.196),(.052,.023,-.237),"Iron"),
                            ((.052,.023,-.237),(.087,.015,-.275),"Iron"),
                            ((.087,.015,-.275),(.101,.001,-.302),"Pewter")):
        verts = [(.534+dx*w,h,dz*d) for w,d,h in (upper,lower)
                 for dx,dz in ((-1,-1),(-1,1),(1,1),(1,-1))]
        faces = [(0,1,2,3),(7,6,5,4)] + [(i,i+4,4+(i+1)%4,(i+1)%4) for i in range(4)]
        axe.batch(mat).add(verts,faces)
    axe.finish()
    pile = Part("SplitLogs",(1.835,0,1.369))
    for i in range(6):
        x,y = [(-.11,.077),(0,.076),(.111,.067),(-.049,.158),(.065,.153),(.004,.241)][i]
        billets(pile,(x,y,-.15),(x+rng.uniform(-.028,.028),y,.173),.107,split=True)
    pile.shadow((0,.001,0),.24,.32)
    pile.finish()


def back_wall():
    """入口右侧存放木柴和火种。另一侧是换靴长凳。"""
    rack = Part("WoodRack")
    for x in (1.918,3.237):
        for z in (2.221,2.817):
            rack.box((x,.721,z),(.079,1.434,.077),"Iron")
    for h in (.107,.726,1.394):
        rack.box((2.588,h,2.523),(1.412,.077,.686),tint=OAK)
    for row in range(6):
        for i in range(6):
            x = 2.072+i*.197+row%2*.052
            y = .235+.18*(row%3)+.624*(row//3)
            billets(rack,(x,y,rng.uniform(2.156,2.29)),(x,y,2.814),rng.uniform(.078,.102),rng.uniform(.52,1))
    rack.shadow((2.571,.001,2.503),1.14,.701)
    rack.finish()
    tools = Part("SupplyBench")
    for x in (.862,1.73):
        for z in (2.29,2.776):
            tools.box((x,.419,z),(.071,.838,.071),tint=WALNUT)
    tools.box((1.305,.818,2.54),(1.07,.065,.698),tint=OAK)
    tools.box((1.305,.31,2.54),(.932,.057,.557),tint=WALNUT)
    tools.finish()
    matches = Part("Matchbox",(.991,.851,2.331),.17)
    matches.box((0,.025,0),(.195,.049,.127),"Enamel","ddbd87")
    matches.box((.028,.029,0),(.144,.056,.134),"Enamel","972e1d")
    matches.box((.028,.03,-.068),(.118,.031,.002),"Bark")
    for i in range(7):
        z = (i-3)*.0155
        matches.rod((-.096,.05,z),(-.029,.05,z),.005,"Pine",n=6)
        matches.pad((-.088,.049,z),(.009,.008,.008),"Enamel","bc3323",n=7,steps=5)
    matches.shadow((0,.001,0),.182,.112)
    matches.finish()
    tinder = Part("BirchRoll",(1.427,.926,2.422),-.41)
    verts,uv,faces = [],[],[]
    for i in range(163):
        a = i*.175
        r = .013+.00199*a
        for end in (-1,1):
            verts.append((r*cos(a),r*sin(a),.144*end+rng.uniform(-.007,.007)))
            uv.append((i/162,end*.29))
        if i:
            k = i*2
            faces.extend([(k-2,k-1,k+1,k),(k,k+1,k-1,k-2)])
    tinder.batch("Pine").add(verts,faces,"f2ebe3",uv)
    for offset in (-.006,.006):
        tinder.tube([(.073*cos(i*TAU/35),.073*sin(i*TAU/35),offset) for i in range(36)],
                    .0045,"Wool","a07a4c",n=7)
    for side in (-1,1):
        tinder.tube([(side*.051*(1-cos(i*TAU/30)),.074+.03*sin(i*TAU/30)+.032*(1-cos(i*TAU/30)),0)
                     for i in range(31)],.0045,"Wool","bf915b",n=6)
    tinder.shadow((0,-.074,0),.142,.28)
    tinder.finish()
    door = Part("Entrance")
    for side in (-1,1):
        door.box((.63*side,1.11,2.894),(.129,2.221,.145),tint=WALNUT)
    door.box((0,2.219,2.894),(1.383,.12,.149),tint=WALNUT)
    for i in range(8):
        door.box(((i-3.5)*.141,1.072,2.911),(.141,2.132,.062),tint=OAK,edge=.007)
    for y in (.246,1.765):
        door.box((0,y,2.851),(1.087,.123,.056),tint=WALNUT)
        for i in range(5):
            door.rod(((i-2)*.232,y,2.816),((i-2)*.232,y,2.83),.015,"Iron",n=8)
    door.beam((-.486,.286,2.856),(.486,1.715,2.856),.116,.052,tint=WALNUT)
    door.box((-.459,1.034,2.834),(.106,.242,.022),"Iron")
    door.rod((-.459,1.079,2.82),(-.459,1.079,2.743),.022,"Brass")
    door.rod((-.465,1.079,2.743),(-.286,1.079,2.743),.017,"Brass")
    for x in (-3.07,-1.15):
        for z in (2.34,2.76):
            door.box((x,.213,z),(.083,.426,.091),tint=WALNUT)
    door.box((-2.137,.446,2.557),(2.396,.077,.539),tint=OAK)
    door.box((-2.066,1.621,2.837),(1.257,.174,.069),tint=WALNUT)
    for x in (-2.531,-2.233,-1.91,-1.62):
        door.tube([(x,1.582,2.84),(x,1.568,2.762),(x,1.601,2.712)],.013,"Brass")
    for i in range(3):
        door.pad((-2.783,.52+i*.08,2.553),(.317,.056,.213),"Wool",
                 ["9e5443","d6b28b","637580"][i],(0,.063*i,0),.33,20,10,.016)
    door.finish()
