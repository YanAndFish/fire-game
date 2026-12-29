"""门窗五金、带护栏的壁灯和手冲台灯。"""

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


def wall_lantern(name, yaw, depth, walnut):
    """按光源到墙面的距离调整背板和挑臂。灯罩上方的接头承托整盏灯。"""
    lamp = Part(name.title()+"Lantern",PLAN["lights"][name]["position"],yaw)
    face = .034-depth
    lamp.box((0,0,face-.017),(.151,.409,.034),tint=walnut,edge=.008)
    for h in (-.175,.175):
        lamp.rod((0,h,face),(0,h,face+.004),.008,"Brass",n=16)
    lamp.lathe((0,.102,face),[(.046,0),(.048,.003),(.048,.008),(.044,.011),
               (.028,.014),(.024,.023),(.024,.031),(.022,.034),(.015,.034)],
               "Brass",n=32,axis=(0,0,1))
    arm = bend((0,.102,face+.032),(0,.102,-.268),(0,.278,-.31),(0,.278,-.15),18)
    arm += bend(arm[-1],(0,.278,-.059),(0,.278,0),(0,.202,0))[1:]
    lamp.tube(arm,.015,"Iron",n=18)
    lamp.lathe((0,0,0),[(.03,.164),(.031,.176),(.026,.182),(.022,.188),(.022,.204),
               (.019,.208),(.014,.208)],"Brass",.85,n=32)
    # 外罩翻边后沿内侧回到灯座。玻璃筒的上下口扣进两圈金属箍。
    lamp.lathe((0,0,0),[(.112,.088),(.117,.09),(.118,.094),(.117,.098),
               (.111,.101),(.104,.105),(.098,.121),(.089,.135),(.073,.149),
               (.054,.16),(.033,.169),(.028,.172),(0,.172),(0,.155),
               (.032,.155),(.068,.141),(.088,.122),(.1,.098),(.106,.091),(.112,.088)],
               "Brass",.85,n=48)
    bulb(lamp,(0,.105,0))
    lamp.lathe((0,0,0),[(.028,.099),(.032,.101),(.032,.153),(.028,.158)],
               "Iron",n=28)
    lamp.lathe((0,0,0),[(.072,-.113),(.077,-.084),(.078,-.067),(.078,.091),
               (.075,.091),(.075,-.067),(.074,-.084),(.069,-.113)],"JarGlass",n=36)
    lamp.lathe((0,0,0),[(.076,.08),(.089,.08),(.094,.083),(.094,.092),
               (.09,.1),(.076,.1),(.076,.08)],"Brass",.74,n=36)
    lamp.lathe((0,0,0),[(0,-.159),(.018,-.159),(.022,-.155),(.023,-.148),
               (.047,-.144),(.066,-.134),(.078,-.121),(.087,-.116),(.089,-.113),
               (.089,-.107),(.087,-.104),(.071,-.104),(.069,-.115),(.06,-.127),
               (.042,-.137),(0,-.139)],"Brass",.81,n=40)
    for i in range(6):
        a = (i+.5)*TAU/6
        lamp.tube([(r*cos(a),h,r*sin(a)) for r,h in
                   ((.086,.083),(.086,-.069),(.085,-.085),(.082,-.106))],
                  .0037,"Iron",n=10)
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
