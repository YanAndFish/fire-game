"""制作炉内三根带树皮的劈柴。每根柴都以左端锯口的中心为原点。"""

from math import cos, sin
from random import Random

from mesh import Part, TAU, Vector, linear
from timber import LOG, bark, crosscut


def billet(stove, index, start, yaw, length, radius):
    """沿扭曲的木纹划分树皮。沟底和翘起的边缘共用顶点，燃烧时从低处透光。"""
    part = Part(f"FireLog{index}",start,yaw,stove)
    if index == 1:
        # 参考图中长柴右端搭在短柴上。游戏按剩余柴量调整倾角。
        part.obj.rotation_euler.y = -.274
    rng = Random(381+index)
    phase = rng.random()
    relief = bark()[1]
    height,width = relief.shape
    strips,blocks = 13,round(length/.049)
    # 每条纵沟的两侧都加密采样，让窄裂口有陡峭的侧壁。
    steps = (0,.055,.19,.47,.78,.942)
    n = len(steps)
    rows,cols = strips*n+1,blocks*n+1
    cuts = [[(i+(rng.uniform(-.41,.41) if 0<i<blocks else 0))/blocks
             for i in range(blocks+1)] for _ in range(strips+1)]
    depth = [[rng.uniform(.09,1) if rng.random()<.56 else 1
              for i in range(blocks+1)] for _ in range(strips)]
    points,uv,colors,faces = [],[],[],[]
    for j in range(cols):
        col = min(j//n,blocks-1)
        x = steps[j%n] if j<cols-1 else 1
        for i in range(rows):
            row = min(i//n,strips-1)
            y = steps[i%n] if i<rows-1 else 1
            lower,upper = cuts[row:row+2]
            a = lower[col]*(1-y)+upper[col]*y
            b = lower[col+1]*(1-y)+upper[col+1]*y
            t = a+(b-a)*x + .0033*sin(3.6*i+col)*sin((a+(b-a)*x)*TAU*.5)
            along = (row+y)/strips
            angle = (along-.5)*5.02
            angle += (.092*sin(13*t+2*angle)+.041*sin(59*t+3*angle)+.021*sin(176*t-5*angle))*sin(along*TAU*.5)
            s,h = phase+angle/TAU,phase*4+t*length/.72
            grain = float(relief[int(h*height)%height,int(s*width)%width])
            split = depth[row][col+int(x>.5)]*max(0,1-min(x,1-x)*9)
            groove = max(split, max(0,1-min(y,1-y)*7.8)*min(1,.87+.37*sin(41*t+row)))
            scale = .983+.037*sin(angle*3+phase+2*t)+.046*cos(5*angle-t*3+phase)
            scale += .031*sin(27*t+angle*2)+.048*grain
            r = radius*scale-.0095*groove+rng.uniform(-.0015,.0015)
            # 锯口沿木纹崩掉的碎屑让树皮边缘有长短差。
            chip = (.004+.002*sin(9*angle)+.007*groove**2)*(1-2*t)**9
            p = Vector((t*length+chip, r*cos(angle), -r*sin(angle)+.007*sin(t*3.14)))
            points.append(p)
            uv.append((s,h))
            colors.append(linear((.86+.08*sin(23*t+row)+.05*grain)*(1-.91*groove)))
            k = len(points)-1
            if j and i:
                faces.append((k-rows-1,k-1,k,k-rows))
    part.batch("Bark").add(points,faces,colors,uv)

    # 劈面取两侧树皮间的弦。木纤维沿长轴撕开，起伏延伸到两端的锯口。
    plane,fibers,faces = [],[],[]
    ribs = 24
    ridge = [rng.uniform(-.003,.003) for _ in range(ribs+1)]
    for j in range(cols):
        for i in range(ribs+1):
            fraction = i/ribs
            pt = points[(j+1)*rows-1].lerp(points[j*rows],fraction)
            if 0<i<ribs:
                pt.y = -.80*radius+ridge[i]+.001*sin(pt.x*26+i)
            plane.append(pt)
            fibers.append((phase+pt.x/.87,pt.z/.34))
            k = len(plane)-1
            if i and j:
                faces.append((k-ribs-2,k-1,k,k-ribs-1))
    part.batch("Pine").add(plane,faces,(.83,.55,.32),fibers)
    for j,sign in ((0,1),(cols-1,-1)):
        center = Vector((length*j/(cols-1),0,0))
        rim = points[j*rows:(j+1)*rows]+plane[j*(ribs+1)+1:(j+1)*(ribs+1)]
        crosscut(part,center,rim,Vector((0,1,0)),Vector((0,0,-1)),.424/radius,0,.85,sign,LOG)
    part.finish()


def billets(stove):
    """长柴的左端朝向炉门。右侧短柴横托住长柴，最短的一根贴着后壁。"""
    billet(stove,1,(-.279,.665,.197),.508,.532,.078)
    billet(stove,2,(.056,.656,-.159),-.935,.375,.067)
    billet(stove,3,(-.298,.653,-.164),.045,.273,.063)
