"""门窗五金、壁挂烛台和手冲台灯。"""

from math import cos, sin
from mesh import TAU, PLAN, Part, Vector


def bend(a, b, c, d, steps=12):
    """按三次贝塞尔曲线取样。两端切线沿相邻控制点的连线。"""
    a, b, c, d = map(Vector, (a,b,c,d))
    return [(1-t)**3*a + 3*t*(1-t)**2*b + 3*t*t*(1-t)*c + t**3*d
            for t in (i/steps for i in range(steps+1))]


def pull(part, center, span, radius):
    """在朝向室内的安装面上制作弧形拉手。span 是两个底座的中心距。"""
    x,y,z = center
    for side in (-1,1):
        part.lathe((x,y+side*span/2,z),
                   [(radius*r,radius*h) for r,h in ((1.7,0),(1.77,.12),(1.77,.34),
                    (1.65,.46),(1.32,.61),(1.24,.82),(1.24,1.19),(1.14,1.34),(.94,1.34))],
                   "Brass",.76,n=28,axis=(0,0,1))
    # 弯头两端沿底座轴线和握杆中线相切。
    reach = z + radius*5.4
    arc = radius*2.65
    top, bottom = y+span/2, y-span/2
    path = [(x,top,z+1.26*radius)]
    path += bend((x,top,reach-arc),(x,top,reach-.45*arc),
                 (x,top-.45*arc,reach),(x,top-arc,reach))
    path += bend((x,bottom+arc,reach),(x,bottom+.45*arc,reach),
                 (x,bottom,reach-.45*arc),(x,bottom,reach-arc))
    path.append((x,bottom,z+1.26*radius))
    part.tube(path,radius,"Brass",n=20)


def front_door_handle(door):
    """把锁板贴到门扇上。把手用弧形颈部连接转轴和横向握杆。"""
    x,y,z = -.459,1.079,2.868
    door.box((x,1.034,z+.006),(.091,.229,.012),"Iron",edge=.004)
    for h in (.942,1.126):
        for dx in (-.029,.029):
            door.rod((x+dx,h,z),(x+dx,h,z-.003),.0048,"Brass",.77,n=16)
    door.lathe((x,y,z),[(.034,0),(.036,.002),(.036,.005),(.034,.007),(.024,.009),
               (.021,.012),(.021,.017),(.019,.019),(.015,.019)],"Brass",.74,36,(0,0,-1))
    neck = bend((x,y,z-.035),(x,y,z-.057),(x+.016,y,z-.072),(x+.037,y,z-.072))
    grip = [(.016,.004),(.017,.006),(.017,.01),(.015,.014),(.014,.037),
            (.016,.089),(.019,.116),(.019,.124),(.017,.13),(.013,.134),(.007,.136),(0,.137)]
    path = [(x,y,z-.018),*neck] + [neck[-1]+Vector((h,0,0)) for _,h in grip]
    door.tube(path,[.016]*(1+len(neck))+[r for r,_ in grip],"Brass",n=24)
    door.lathe((x,.989,z),[(.023,0),(.024,.002),(.023,.005),(.021,.006),
               (.019,.006),(.017,.005),(0,.005)],"Brass",.71,28,(0,0,-1))
    door.rod((x,.993,z-.005),(x,.993,z-.0058),.006,"Iron",.12,n=16)
    door.box((x,.985,z-.00535),(.006,.014,.0008),"Iron",.12,.0003)


def bulb(lamp, base):
    """灯泡从螺纹灯头垂下。灯头顶部嵌进灯罩的内衬。"""
    lamp.lathe(base,[(.018,-.036),(.024,-.036),(.025,-.033),(.025,-.029),
              (.023,-.027),(.023,-.011),(.028,-.009),(.028,0)],"Iron",n=32)
    for h in (-.025,-.019,-.013):
        lamp.lathe(base,[(.023,h),(.024,h+.001),(.024,h+.003),(.023,h+.004)],"Brass",.73,28)
    lamp.lathe(base,[(0,-.136),(.015,-.134),(.027,-.128),(.036,-.118),
               (.041,-.106),(.042,-.094),(.04,-.081),(.033,-.069),
               (.025,-.059),(.019,-.045),(.018,-.032)],"Bulb",n=64)
    base = Vector(base)
    lamp.lathe(base,[(0,-.082),(.004,-.081),(.005,-.076),(.004,-.072),
               (.005,-.047),(.011,-.04),(.013,-.035)],"Bulb",n=24)
    # 钼丝从玻璃芯柱伸向灯丝折返处。线圈缠绕在一条连续的 W 形路径上。
    points = []
    for i in range(5):
        tip = base+Vector(((i-2)*.0105,-.088-.026*(i%2),.003*cos(i*TAU/4)))
        points.append(tip)
        lamp.rod(base+Vector(((i-2)*.001,-.073,0)),tip,.00055,"Pewter",.46,n=8)
    spring = []
    for a,b in zip(points,points[1:]):
        axis = (b-a).normalized()
        u = Vector((0,0,1))
        v = u.cross(axis).normalized()
        for j in range(97):
            angle = TAU*j/8
            spring.append(a.lerp(b,j/96)+.00076*(u*cos(angle)+v*sin(angle)))
    lamp.tube(spring,.00061,"Filament",n=6)


def beeswax(lamp, phase):
    """蜡烛边沿留下高低不一的蜡壳。烛芯从中间的蜡池探出。"""
    n = 96
    verts, faces = [], []
    for radius, height, wobble in [
        (.029,-.178,0),(.032,-.162,0),(.031,-.068,.25),(.0315,-.036,.8),
        (.031,-.026,1),(.029,-.023,1),(.026,-.024,1),(.022,-.032,.65),
        (.017,-.036,.12),(.012,-.037,0),(.001,-.037,0),
    ]:
        for i in range(n):
            a = TAU*i/n
            r = radius*(1+.012*sin(7*a+phase)+.017*sin(3*a))
            h = height + wobble*(.004*sin(a+phase)+.002*cos(3*a)+.0014*sin(8*a+phase))
            k = len(verts)
            if k >= n:
                j = k+1 if i+1<n else k+1-n
                faces.append((k-n,k,j,j-n))
            verts.append((r*cos(a),h,r*sin(a)))
    lamp.batch("Wax").add(verts,faces)
    for i, length in enumerate((.039,.078,.029,.022,.092,.053,.047,.021)):
        a = .27+phase+i*TAU/8+.13*cos(i*4)
        points = []
        for t in range(13):
            u = t/12
            r = .0318-.002*(1-u)**6
            theta = a+.054*sin(4*u+i)
            points.append((r*cos(theta),-.032-length*u,r*sin(theta)))
        lamp.tube(points,[.0047-.0016*sin(TAU*t/24) for t in range(13)],"Wax",n=10)
        lamp.pad(points[-1],(.0044,.0068,.0044),"Wax",n=12)
    lamp.tube(bend((0,-.039,0),(0,-.024,0),(.005,-.022,0),(.002,-.012,0)),.00145,"Wick")
    lamp.pad((.002,-.012,0),(.0016,.0022,.0016),"Filament",n=10)


def wall_lantern(name, yaw, depth, walnut):
    """固定在木墙上的卷铁烛台。以焰心为原点，让光源与烛芯对齐。"""
    lamp = Part(name.title()+"Lantern",PLAN["lights"][name]["position"],yaw)
    face = .031-depth
    lamp.box((0,-.082,face-.016),(.183,.43,.033),tint=walnut,edge=.013)
    # 锤纹黄铜反光盘，盘心内凹，外缘卷成一圈圆边。
    reflector = lamp.batch("Brass")
    lamp.lathe((0,-.019,face),[(0,0),(.098,.006),(.113,.021),(.114,.025),
               (.112,.029),(.109,.03),(.106,.027),(.104,.023),(.076,.014),
               (.04,.01),(0,.009)],"Brass",.21,n=96,axis=(0,0,1),flutes=24,wave=.009)
    # 背板方向对应 Blender 的 Z 轴，收窄反光盘使它与竖向的烛台呼应。
    reflector.points = [(x*.69,y,z) for x,y,z in reflector.points]
    for h in (.111,-.271):
        lamp.rod((0,h,face),(0,h,face+.006),.0085,"Brass",n=20)
    lamp.lathe((0,-.197,face),[(.04,0),(.041,.005),(.037,.011),(.025,.013),
               (.022,.021),(.013,.023)],"Brass",.81,n=36,axis=(0,0,1))
    arm = bend((0,-.197,face+.02),(0,-.197,face*.46),(0,-.365,0),(0,-.225,0),32)
    lamp.tube(arm,.010,"Iron",.32,n=16)
    scroll = bend(arm[13],(0,-.215,face*.31),(0,-.348,face*.48),(0,-.32,face*.61),18)
    scroll += bend(scroll[-1],(0,-.3,face*.75),(0,-.263,face*.63),(0,-.293,face*.57))[1:]
    lamp.tube(scroll,.0055,"Iron",n=12)
    lamp.pad(scroll[-1],(.008,.008,.008),"Brass")
    # 接蜡盘下方是收腰的铜托，上方的花瓣形套筒包住烛身。
    lamp.lathe((0,0,0),[(.01,-.246),(.017,-.243),(.018,-.237),(.014,-.234),
               (.014,-.226),(.022,-.22),(.026,-.212),(.052,-.208),(.079,-.198),
               (.086,-.187),(.088,-.186),(.09,-.183),(.088,-.18),(.084,-.181),
               (.083,-.186),(.076,-.193),(.051,-.202),(.032,-.203),(.036,-.178),
               (.039,-.177),(.04,-.173),(.038,-.17),(.033,-.17),(.029,-.18)],
               "Brass",n=80,flutes=16,wave=.018)
    lamp.lathe((0,0,0),[(.035,-.176),(.036,-.17),(.035,-.142),(.04,-.136),
               (.041,-.133),(.039,-.131),(.033,-.132),(.031,-.14)],
               "Brass",.83,n=64,flutes=16,wave=.045)
    beeswax(lamp,.5 if name=="entry" else 1.9)
    lamp.finish()


def desk_lamp(top):
    """用铰接灯臂支撑铜罩。灯泡中心对准手冲台的固定光源。"""
    lamp = Part("DeskLamp")
    base = Vector((-3.281,top,-1.718))
    shade = Vector(PLAN["lights"]["desk"]["position"]) + Vector((0,.08,0))
    lamp.lathe(base,[(0,0),(.108,0),(.114,.003),(.116,.008),(.116,.013),
               (.112,.017),(.102,.019),(.098,.024),(.068,.035),(.042,.04),
               (.031,.046),(.027,.053),(.027,.068),(.023,.073),(.015,.073)],
               "Brass",.86,n=56)
    pivot = Vector((base.x,1.806,base.z))
    lamp.rod(base+Vector((0,.072,0)),pivot,.017,"Brass",n=24,tip=.014)
    forward = Vector((shade.x-base.x,0,shade.z-base.z)).normalized()
    axle = Vector((forward.z,0,-forward.x))
    lamp.lathe(pivot,[(0,-.026),(.027,-.026),(.032,-.022),(.032,.022),
               (.027,.026),(0,.026)],"Brass",.74,32,axle)
    for side in (-1,1):
        lamp.rod(pivot+axle*.026*side,pivot+axle*.032*side,.016,"Iron",n=20)
        lamp.rod(pivot+axle*.032*side,pivot+axle*.036*side,.01,"Brass",n=6)
    socket = shade + Vector((0,.103,0))
    elbow = bend(socket-forward*.094+Vector((0,.062,0)),socket-forward*.029+Vector((0,.059,0)),
                 socket+Vector((0,.043,0)),socket)
    lamp.tube([pivot+forward*.021,*elbow],.013,"Brass",n=22)
    lamp.lathe(shade,[(.026,.071),(.029,.079),(.028,.084),(.021,.089),(.02,.103),
               (.018,.107),(.012,.107)],"Brass",.76,32)
    lamp.lathe(shade,[(.153,-.116),(.158,-.116),(.161,-.113),(.161,-.109),(.159,-.106),
               (.155,-.105),(.149,-.079),(.139,-.052),(.124,-.027),(.105,-.005),
               (.084,.012),(.059,.028),(.049,.041),(.046,.065),(.043,.073),
               (.037,.077),(0,.077),(0,.068),(.038,.068)],"Brass",n=64)
    lamp.lathe(shade,[(.038,.068),(.042,.043),(.049,.027),(.067,.012),
               (.101,-.008),(.12,-.03),(.135,-.054),(.145,-.081),
               (.151,-.108),(.153,-.116)],"Enamel","795339",n=64)
    bulb(lamp,shade+Vector((0,.024,0)))
    lamp.lathe(shade,[(.027,.023),(.03,.026),(.03,.069)],"Iron",n=32)
    lamp.finish()



def hook(door, x, face):
    """在背板上安装带螺钉的铜钩。钩尖向上回弯，末端为封闭的圆头。"""
    base = Vector((x,1.616,face))
    door.lathe(base,[(.033,0),(.035,.002),(.035,.005),(.033,.007),(.025,.009),
               (.017,.011),(.014,.016),(.013,.023),(.011,.025)],"Brass",.84,36,(0,0,-1))
    for sign in (-1,1):
        screw = base+Vector((sign*.025,0,-.008))
        door.pad(screw,(.004,.004,.0026),"Pewter",.83,n=16)
        door.box(screw+Vector((0,0,-.0024)),(.005,.001,.00045),"Iron",.19,edge=0,rot=(0,0,sign*.64))
    curve = bend((x,1.616,face-.018),(x,1.614,face-.054),(x,1.595,face-.074),(x,1.595,face-.1))
    curve += bend(curve[-1],(x,1.595,face-.125),(x,1.616,face-.134),(x,1.65,face-.14))[1:]
    door.tube(curve,[.008+.003*(i/12-1)**4 for i in range(25)],"Brass",n=20)
    door.lathe(curve[-1],[(.01,-.011),(.012,-.008),(.012,-.006),(.011,-.005),
               (.014,.002),(.014,.008),(.012,.013),(.008,.017),(0,.019)],
               "Brass",n=24,axis=curve[-1]-curve[-2])
