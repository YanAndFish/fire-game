"""铸铁炉、门铰链、炉膛和劈柴区。"""

import math
from math import cos, sin
from mesh import ANCHOR, TAU, Part, Vector, rng, linear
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


def stove():
    """方门左侧为铰链，炉顶锚点刚好落在最上层铁板。"""
    stove = Part("Stove",CENTER,ANGLE)
    stove.box((0,.081,-.097),(1.586,.162,1.405),"Stone",.87,.031)
    stove.shadow((0,.003,-.097),1.395,1.268)
    stove.box((0,1.258,-.719),(1.547,2.208,.122),"Stone",.214)
    for j in range(9):
        cuts = [-.784, -.48 if j%2 else -.244, .12 if j%2 else .335, .784]
        for x0,x1 in zip(cuts,cuts[1:]):
            x = (x0+x1)*.5
            y = .283+j*.246
            w = (x1-x0)*.5-.005
            shape = [(-.93,-.98),(-.42,-1),(.71,-1),(.97,-.68),(1,.71),
                     (.73,.99),(-.26,.97),(-.88,.85),(-1,.63),(-.99,-.78)]
            count = len(shape)
            verts,uv,faces,colors = [],[],[],[]
            shade = rng.uniform(.65,.99)
            for k,(r,z) in enumerate(((1,-.745),(1,-.601),(.888,-.544),(.637,-.519))):
                for i,(u,v) in enumerate(shape):
                    px = x+u*w*r+rng.uniform(-.007,.007)
                    py = y+v*.124*r+rng.uniform(-.009,.009)
                    verts.append((px,py,z+rng.uniform(-.022,.022)))
                    uv.append((px*1.63,py*1.63))
                    colors.append(linear(shade*rng.uniform(.65,.99)))
                    if k:
                        a,b = (k-1)*count+i,(k-1)*count+(i+1)%count
                        faces.append((a,b,b+count,a+count))
            faces.append(tuple(range(3*count,4*count)))
            stove.batch("Stone").add(verts,faces,colors,uv)
    collar = Part("ChimneyCollar",(2.574,2.698,-1.575))
    collar.box((0,0,0),(.532,.081,.474),"Iron",.82,.013,rot=(0,0,-.597))
    collar.lathe((0,-.153,0),[(.117,0),(.144,.018),(.151,.181)],"Iron",.82,n=32)
    collar.finish()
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
    stove.lathe((.121,1.363,-.281),[(.163,0),(.161,.037),(.138,.064),(.118,.067),(.118,1.884)],
                "Iron",n=44)
    for y in (1.438,1.883,2.441,2.945):
        stove.lathe((.121,y,-.281),[(.116,0),(.129,.004),(.129,.037),(.116,.041)],"Pewter",.34,n=36)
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
