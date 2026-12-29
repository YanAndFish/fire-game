"""墙上温度计的指示管、刻度和木托。"""

from math import pi
import bpy
from mesh import ANCHOR, Part


def lettering(dial, text, point, size):
    """用 Blender 字形轮廓生成表盘上的印字，和刻度共用一张网格。"""
    curve = bpy.data.curves.new("Label","FONT")
    curve.body = text
    curve.align_x = curve.align_y = "CENTER"
    curve.size = size
    curve.resolution_u = 6
    obj = bpy.data.objects.new("Label",curve)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.update()
    evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    geometry = evaluated.to_mesh()
    x,y,z = point
    vertices = [(v.co.x+x,v.co.y+y,z) for v in geometry.vertices]
    dial.batch("Ink").add(vertices,[tuple(face.vertices) for face in geometry.polygons])
    evaluated.to_mesh_clear()
    bpy.data.objects.remove(obj,do_unlink=True)
    bpy.data.curves.remove(curve)


def thermometer(walnut):
    """液柱从零下 1 度开始，满刻度 36 度。刻度位置与游戏中液柱的缩放比例相同。"""
    dial = Part("WallDial",ANCHOR["Thermometer"],-pi/2)
    dial.box((0,0,-.09),(.175,.52,.07),tint=walnut,edge=.014)
    dial.box((0,0,-.052),(.149,.479,.012),"Brass",.86,edge=.006)
    dial.box((0,0,-.044),(.14,.469,.008),"Enamel","f9ebca",edge=.003)
    for i in range(36):
        height = -.194 + (i+1)*.38/37
        major = i%5==0
        if major:
            lettering(dial,str(i),(-.041,height,-.039),.023)
        width = .032 if major else .016
        dial.box((.013-width/2,height,-.039), (width,.0018 if major else .0009,.0007),"Ink",edge=0)
    lettering(dial,"°C",(-.026,.205,-.039),.028)
    for y in (-.249,.249):
        dial.pad((0,y,-.056),(.007,.007,.004),"Brass",n=24)
        dial.box((0,y,-.052),(.01,.001,.0006),"Ink",edge=0,rot=(0,0,.49))
    x,z = .031,-.026
    dial.lathe((x,0,z),[(.008,-.187),(.008,.19),(.007,.193),(.004,.196),(0,.197)],"Bulb",n=40)
    dial.pad((x,-.194,z),(.016,.02,.016),"Bulb",n=40,steps=22)
    dial.pad((x,-.194,z),(.013,.017,.013),"Enamel","b6190e",n=32,steps=18)
    for h in (-.17,.183):
        dial.box((x,h,-.037),(.031,.006,.006),"Brass",edge=.001)
        dial.rod((x,h-.002,z),(x,h+.002,z),.009,"Brass",n=32)
    dial.finish()
    mercury = Part("Mercury",(x,-.194,z),parent=dial)
    mercury.rod((0,0,0),(0,.38,0),.0045,"Enamel","cf180d",n=32)
    mercury.finish()
