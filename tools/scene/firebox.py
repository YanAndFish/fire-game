"""生成炉衬、铸铁炉排和不规则的炭床。所有位置都相对炉脚。"""

from math import sin, cos, pi
from random import Random
import numpy as np
from mesh import Part, TAU, linear
from timber import noise, scales, trunk


def textures(save, normals):
    """用同一组裂纹制作炭壳的凹陷、灰白边缘和缝底的热光。"""
    rng = np.random.default_rng(470)
    v,u = np.mgrid[0:1:384j,0:1:512j]
    fine = noise(rng,u,v,136,109)
    grain = rng.normal(0,.063,u.shape)
    x = u+.015*noise(rng,u,v,10,14)+.0035*fine
    y = v+.024*noise(rng,u,v,19,8)+.004*noise(rng,u,v,96,62)
    seam,shade = scales(rng,x,y,12,15)
    fracture,flake = scales(rng,x,y,33,36)
    cracks = np.exp(-seam*12)+.53*np.exp(-fracture*21)
    glow = np.clip((cracks-.17+grain*.95)*(.62+.64*shade+.25*fine),0,1)
    relief = .29*shade+.19*flake+.22*fine+grain-.66*cracks
    ash = np.clip(.23+noise(rng,x,y,6,7)+.28*fine+grain,0,1)
    crust = np.clip(.058+.088*relief+.25*ash**2+.3*grain-.052*cracks,.009,.5)
    save("cinder",crust[...,None]*[1,.925,.88])
    normals("cinder-pits",relief,2.1)
    save("fissure",np.dstack((glow,glow**2*.29,glow**4*.034)))
    # 炉衬共用按高度展开的烟痕。边角的烟垢向下延伸，热流冲刷处露出耐火砖。
    cloud = sum(noise(rng,u,v,w,h)*a for w,h,a in
                ((7,4,.38),(17,11,.23),(34,28,.15),(76,65,.09),(169,145,.055)))
    streaks = noise(rng,u,v,93,9)
    smoke = np.clip(.04+.71*v+1.2*(u-.5)**2+cloud+.086*streaks+grain,0,1)
    clay = np.clip(.29+.11*fine+grain,.064,.48)*(1-smoke*.94)**1.65
    save("fireclay",clay[...,None]*[1,.86,.71]+.006)
    normals("fireclay-grain",fine*.13+grain+cloud*.14,2.1)
    # 玻璃上沿和角落挂灰最多，细灰沿竖直方向聚成短纹。
    edge = np.minimum(np.minimum(u,1-u),np.minimum(v,1-v))
    rim = np.exp(-edge*10)
    corners = ((u-.5)**2+(v-.5)**2)*2
    trails = noise(rng,u+.023*cloud,v,24,5)
    film = np.clip(1.07*rim+.69*corners+.22*v**4-.25+.57*cloud+.127*trails+.06*streaks,0,1)
    dust = np.maximum(0,fine+grain*3-.6)*(.15+.76*film)
    density = np.clip(.046+.9*film+.14*film*streaks+dust,.045,.95)
    soot = np.clip(.069+.051*cloud+.04*streaks+.37*dust+.64*grain,.009,.36)
    save("soot",np.dstack((soot,soot*.79,soot*.61,density)),alpha=True)

    # 两个独立的平铺噪声通道驱动火舌卷曲，第三个通道给火焰边缘增加细纹。
    flow = []
    for _ in range(3):
        channel = sum(noise(rng,u,v,n,n)*weight for n,weight in
                      ((5,.34),(10,.17),(20,.085),(40,.043),(80,.021),(160,.011)))
        flow.append(np.clip(channel+.5,0,1))
    save("flame",np.dstack(flow),raw=True)


def lining(stove):
    """错开耐火砖接缝。靠近挡烟板的砖面熏黑，二次进气管的孔朝向柴堆。"""
    r = Random(490)
    for row in range(4):
        y = .608+row*.168
        tone = (.62,.48,.31,.16)[row]
        for side in (-1,1):
            for i in range(3):
                stove.box((.379*side,y,-.185+i*.226),(.026,.165,.223),
                          "Fireclay",tone*r.uniform(.57,.87),.004)
        edges = (-.366,-.187,.079,.366) if row%2 else (-.366,-.09,.186,.366)
        for a,b in zip(edges,edges[1:]):
            stove.box(((a+b)*.5,y,-.29),(b-a-.003,.165,.029),
                      "Fireclay",tone*r.uniform(.82,1.11),.004)
    brick = stove.batch("Fireclay")
    corner = 0
    for face in brick.faces:
        # 网格已转为 Blender 坐标，第三个分量是高度。
        for index in face:
            x,z,y = brick.points[index]
            u = .5+x/.76 if z>.263 else .5-z/.7
            brick.uv[corner] = (u,(y-.51)/.76)
            corner += 1
    stove.box((0,1.187,-.063),(.726,.037,.5),"Iron",.36,.006,rot=(.115,0,0))
    stove.rod((-.37,1.095,-.212),(.37,1.095,-.212),.025,"Iron",.56,n=24)
    for j in range(-9,10):
        x = j*.036
        stove.rod((x,1.086,-.19),(x,1.085,-.188),.0058,"Iron",.038)
    # 炉排抬起劈柴，前面的挡柴齿略高于炭床。
    for z in (-.186,.218):
        stove.box((0,.568,z),(.695,.037,.036),"Iron",.47,.005)
        for x in (-.297,.297):
            stove.box((x,.542,z),(.035,.05,.035),"Iron",.45)
    for i in range(-6,7):
        x = i*.052
        stove.box((x,.59,.02),(.024,.021,.47),"Iron",.45,.004)
        if i%2 == 0:
            stove.beam((x,.579,.234),(x,.65,.272),.025,.024,"Iron",.68,.005)


def clinker(part, r, x, y, z, radius):
    """围绕一个断面逐圈收口。断块之间保留透出火光的空隙。"""
    n = r.randrange(6,10)
    depth = radius*r.uniform(.5,1.13)
    h = radius*r.uniform(.37,.87)
    turn = r.uniform(-pi,pi)
    base = r.random()
    profile = [(TAU*(i+r.uniform(-.24,.24))/n,r.uniform(.72,1.19)) for i in range(n)]
    pts,uv,shades,faces = [],[],[],[]
    for row,(width,level,tone) in enumerate(((.71,-.85,.28),(1,0,.6),(.78,.64,.94),(.41,.96,1.4))):
        for angle,span in profile:
            u = cos(angle)*span*radius*width
            v = sin(angle)*span*depth*width
            dy = (level+r.uniform(-.16,.16))*h
            pts.append((x+u*cos(turn)-v*sin(turn),y+dy,z+v*cos(turn)+u*sin(turn)))
            uv.append((base+u*4.2,base+(v+.48*dy)*5))
            shades.append(linear(tone*r.uniform(.55,1.12)))
        if row:
            for i in range(n):
                a,b = (row-1)*n+i,(row-1)*n+(i+1)%n
                faces.append((a,a+n,b+n,b))
    faces.extend([tuple(range(n)),tuple(reversed(range(3*n,4*n)))])
    part.batch("Ember").add(pts,faces,shades,uv)


def bed(stove):
    """在炉排下铺起伏的积灰，向中心堆高炭块，周边落有零碎灰片。"""
    r = Random(5843)
    pts,faces,colors,uv = [],[],[],[]
    for j in range(25):
        for i in range(31):
            x,z = (i-15)*.024,(j-11)*.024
            y = .536+.023*max(0,1-7*x*x-9*z*z)+r.uniform(-.006,.006)
            pts.append((x,y,z))
            uv.append((x*2,z*2))
            colors.append(linear(r.uniform(.34,1.22)))
            k = len(pts)-1
            if i and j:
                faces.append((k-32,k-1,k,k-31))
    stove.batch("Ember").add(pts,faces,colors,uv)
    for i in range(430):
        x,z = r.uniform(-.333,.333),r.uniform(-.241,.303)
        center = max(0,1-7.8*x*x-11*z*z)
        size = r.uniform(.012,.034) if i<184 else r.uniform(.003,.014)
        clinker(stove,r,x,.54+center*.032+size*.42,z,size)


def fuel(stove):
    """两根底柴平放在炉排上，第三根斜压在前后两根柴上。"""
    for i,(a,b,radius,roll) in enumerate((
            ((-.316,.611,.127),(.281,.612,.082),.091,-1.45),
            ((-.288,.601,-.112),(.326,.601,-.074),.083,-1.57),
            ((-.255,.681,-.157),(.259,.711,.164),.086,-pi))):
        log = Part(f"FireLog{i+1}",parent=stove)
        trunk(log,a,b,radius,.84,pi,roll)
        log.finish()
    tinder = Part("FireTinder",parent=stove)
    r = Random(26)
    for i in range(11):
        y = .607+.009*i
        sign = 1 if i%2 else -1
        x = r.uniform(-.083,.063)
        tinder.beam((x-.067,y,.03*sign),(x+.094,y,-.026*sign),
                    .009,r.uniform(.012,.022),"Pine","e9b474",.001)
    for i in range(4):
        x = r.uniform(-.14,.14)
        path = [(x+.051*t,.666+.021*sin(6*t+i),.012+.019*cos(6*t+i)) for t in (j*.05 for j in range(21))]
        tinder.tube(path,.006,"Birch",n=8)
    tinder.finish()
