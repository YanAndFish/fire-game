"""从原创松木、织物与极夜全景生成场景用的表面贴图。"""

import bpy
import numpy as np
from mesh import ROOT, linear
import firebox
from brass import brass_maps
from finishes import finishes
from wear import worn_wood
from timber import timber_maps
from roastery import coffee_maps
from firestarters import paper_maps, bark_maps
from upholstery import wool_maps


def sin_wave(t,i):
    """随火焰高度增加横向扰动。"""
    return (.071*np.sin(t*6.8+i*.75)+.024*np.sin(t*13.2+i*3))*t


def maps(cache):
    """从木板亮度提取凹凸，并生成木头截面、粗布、岩石和水波纹理。"""
    rng = np.random.default_rng(8718)

    def save(name, rgb, alpha=False, raw=False):
        """保存线性像素。数据纹理禁用 sRGB 变换。"""
        height, width = rgb.shape[:2]
        image = bpy.data.images.new(name, width=width, height=height, alpha=alpha)
        if raw:
            image.colorspace_settings.name = "Non-Color"
        if not raw and not alpha:
            rgb = np.clip(rgb,0,1)**(1/2.2)
        image.pixels.foreach_set(np.clip(rgb if alpha else np.dstack((rgb,np.ones((height,width)))),
                                         0,1).astype(np.float32).ravel())
        image.file_format = "PNG" if alpha or raw else "JPEG"
        image.filepath_raw = str(cache / (name + (".png" if alpha or raw else ".jpg")))
        image.save()
        bpy.data.images.remove(image)

    def normals(name, h, amp):
        """用相邻像素的高度差求切线空间法线。"""
        dv, du = np.gradient(h)
        normal = np.dstack((-du*amp, -dv*amp, np.ones_like(h)))
        normal /= np.linalg.norm(normal,axis=-1,keepdims=True)
        save(name, normal*0.5 + 0.5, raw=True)

    paper_maps(save, normals)
    bark_maps(save, normals)
    wool_maps(save)

    image = bpy.data.images.load(str(ROOT/"art/pine.jpg"))
    # 颜色保留细纤维。法线图只取较宽的沟槽，远看时木板上的反光更连贯。
    wood = np.array(image.pixels[:]).reshape(image.size[1],image.size[0],4)[:,:,:3]**2.2
    timber = wood * (wood[:,:,:1]*1.32)**1.8
    save("timber", timber)
    # 只抬高墙板深色木节的反射率，保留浅木纤维的明暗变化。
    lift = np.clip((.54-timber[...,0])/.54,0,1)**2
    save("wall-pine", timber+lift[...,None]*[.32,.129,.048])
    image.scale(896,448)
    grain = np.array(image.pixels[:]).reshape(448,896,4)[:,:,1]
    bpy.data.images.remove(image)
    normals("grain", grain, 1.43)
    # 墙板保留干燥的木纤维，地板和上油的家具沿纹路反光。
    for name, base in (("Cladding", .71), ("Floorboards", .53), ("Pine", .42)):
        rough = base + (.57 - grain[::2,::2]) * .35
        save(name, np.repeat(rough[...,None], 3, axis=2), raw=True)
    worn_wood(save, timber, grain, counter=True)
    worn_wood(save, timber, grain, counter=False)
    brass_maps(save, normals)
    finishes(save, normals)
    firebox.textures(save,normals)

    y, x = np.mgrid[-1:1:512j,-1:1:512j]
    timber_maps(save, normals)
    grain = rng.normal(0,0.055,x.shape)
    coffee_maps(save, normals)
    textiles = grain*2 + 0.06*np.cos(x*341+y*130) * np.cos(y*195-x*54)
    loops = sum(np.sin(236*(x*sin_a+y*cos_a)+np.sin(60*x+44*y))
                for sin_a,cos_a in [(1,.13),(.35,1),(-.65,.76)])
    textiles += .041*loops
    save("fleece", (0.69+textiles)[...,None]*[1,0.92,0.83])
    stone = grain*1.9
    for size in (8,16,32,64,128):
        noise = rng.normal(0,.049,(size,size))
        p,q = np.mgrid[0:512,0:512] * size / 512
        u,v = p.astype(int),q.astype(int)
        a,b = p-u,q-v
        stone += (noise[u,v]*(1-a)+noise[(u+1)%size,v]*a)*(1-b) + (
            noise[u,(v+1)%size]*(1-a)+noise[(u+1)%size,(v+1)%size]*a)*b
    save("granite", (0.24+stone)[...,None]*[.78,.92,1.08])
    normals("rock", stone, 3.1)
    save("slate",(.12+stone*.32)[...,None]*[.75,.81,.92])
    # x 和 y 的跨度都是 2。整倍数的半周期使相邻贴图的波峰接在一起。
    wave = sum(np.cos(np.pi * (x*round(rng.uniform(-23,23)) + y*round(rng.uniform(8,68))) + rng.random()*6)
               for _ in range(18)) / 18
    # 顺风方向的波长较短。随机相位让波峰时断时续，叠在较长的涌浪上。
    wind = np.random.default_rng(291).standard_normal(wave.shape)
    freq = np.fft.fftfreq(len(wave))*len(wave)
    radius = np.hypot(freq[:,None], freq[None,:]*2.36)
    spectrum = np.exp(-((radius-35)/26)**2)
    ripples = np.fft.ifft2(np.fft.fft2(wind)*spectrum).real
    normals("waves", .32*wave + 1.9*ripples, 1.24)
    # 每束火焰有独立的弯折和焰心，叠在两片有间距的炉内平面上。
    v = (y+1)*.5
    flame = np.zeros_like(x)
    core = np.zeros_like(x)
    curl = sum(np.sin(x*rng.uniform(7,35)+v*rng.uniform(7,36)+rng.uniform(-3,3))*.0043
               for _ in range(13))
    for i in range(22):
        base = rng.uniform(-.89,.89)
        height = rng.uniform(.39,1.04) * (1-.374*abs(base))
        size = rng.uniform(.082,.196)
        t = np.clip(v/height,0,1)
        center = base*(1-t*.196) + sin_wave(t,i) + curl*.84
        width = size * np.maximum(.008, (1-t)**.84)
        noise = 1 + np.sin(v*23+x*12+i)*.21 + .13*np.sin(v*49-x*26)
        distance = abs(x-center) / np.maximum(.001,width*noise)
        mask = np.clip((1-t)*21,0,1)
        flame = np.maximum(flame,np.exp(-distance**2*.94)*mask)
        core = np.maximum(core,np.exp(-distance**2*2.7)*mask*(1-t)**.66)
    color = np.dstack((np.ones_like(x),.091+.81*core**.92,.003+.356*core**1.74))
    save("flame-still",np.dstack((color,flame**.72*np.clip((1-abs(x))*16,0,1))),True)
    save("shade", np.dstack((np.zeros((*x.shape,3)), np.maximum(0,1-x*x-y*y)**2*0.79))[::4,::4], True)


def materials(cache):
    """创建 glTF 与 Cycles 共用的金属、木材和室外表面。"""
    maps(cache)

    def material(name, color="ffffff", rough=.78, metal=0, texture=None, normal=None, glow=None, alpha=None):
        """贴图与直接配色二选一。glow 给灯罩及天空提供亮度。"""
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        mat.use_backface_culling = name not in ("Paper","Sky","Flames","Glass","StoveGlass","WindowGlass","Sea","Wool","Linen","Flax","Ice","Fir","Steel")
        tree = mat.node_tree
        p = tree.nodes.get("Principled BSDF")
        p.inputs["Base Color"].default_value = (*linear(color),1)
        p.inputs["Metallic"].default_value = metal
        p.inputs["Roughness"].default_value = rough

        def picture(path, raw=False):
            """使用相同路径时复用同一图像，避免 GLB 重复打包。"""
            im = bpy.data.images.load(str(path), check_existing=True)
            if raw:
                im.colorspace_settings.name = "Non-Color"
            node = tree.nodes.new("ShaderNodeTexImage")
            node.image = im
            return node

        if texture:
            tex = picture((ROOT/"art" if texture in ("rug.jpg","polar-sky.jpg") else cache)/texture)
            if name != "Sky":
                tree.links.new(tex.outputs["Color"],p.inputs["Base Color"])
            if alpha == "map":
                tree.links.new(tex.outputs["Alpha"],p.inputs["Alpha"])
        if name in ("Pine", "Cladding", "Floorboards", "Footpath", "Worktop"):
            tree.links.new(picture(cache/(name+".png"),True).outputs["Color"],p.inputs["Roughness"])
        if name in ("Brass","Iron","Pewter","Steel","Enamel","Stoneware","Clay","Leather",
                    "Wool","Rug","Slate","Linen","Flax","Twill","Selvedge"):
            prefix = {"Brass":"brass","Selvedge":"Twill"}.get(name,name)
            normal = normal or prefix+"-normal"
            finish = picture(cache/(prefix+"-finish.png"), True)
            channels = tree.nodes.new("ShaderNodeSeparateColor")
            tree.links.new(finish.outputs["Color"],channels.inputs["Color"])
            tree.links.new(channels.outputs["Green"],p.inputs["Roughness"])
            tree.links.new(channels.outputs["Blue"],p.inputs["Metallic"])
        if name == "EndGrain":
            tree.links.new(picture(cache/"saw-rough.png",True).outputs["Color"],p.inputs["Roughness"])
        if normal:
            n = tree.nodes.new("ShaderNodeNormalMap")
            n.inputs["Strength"].default_value = 0.92 if name in ("Pine","Cladding","Footpath","Floorboards","Worktop") else 0.75
            tree.links.new(picture(cache/(normal+".png"),True).outputs["Color"], n.inputs["Color"])
            tree.links.new(n.outputs["Normal"], p.inputs["Normal"])
        if glow:
            if name == "Ember":
                tree.links.new(picture(cache/"fissure.jpg").outputs["Color"],p.inputs["Emission Color"])
            elif texture:
                tree.links.new(tex.outputs["Color"],p.inputs["Emission Color"])
            else:
                p.inputs["Emission Color"].default_value = (*linear(color),1)
            p.inputs["Emission Strength"].default_value = glow
        if isinstance(alpha,float):
            p.inputs["Alpha"].default_value = alpha

    material("Cladding", texture="wall-pine.jpg", normal="grain")
    for name in ("Pine", "Floorboards"):
        material(name, texture="timber.jpg", normal="grain")
    for name in ("Footpath", "Worktop"):
        material(name, texture=name+".jpg", normal="grain")
    material("Rug", texture="rug.jpg")
    material("Wool", texture="fleece.jpg")
    material("Linen")
    material("Flax", texture="flax.jpg")
    material("Coffee", rough=.085)
    material("Bark", rough=.9, texture="bark.jpg", normal="bark-grooves")
    material("Slate",texture="slate.jpg")
    material("Leather","6f4027",rough=.56)
    material("Stone", texture="granite.jpg", normal="rock")
    material("EndGrain", rough=.66, texture="rings.jpg", normal="saw")
    material("Sky","000000",texture="polar-sky.jpg",glow=.76)
    material("Sea","0a2146",.21,.57,normal="waves")
    material("Fir")
    material("Ice",rough=.33)
    material("Iron",texture="casting.jpg")
    material("Steel","c2c6ce")
    material("Pewter","a4a1a0")
    material("Brass", texture="brass.jpg", normal="brass-relief")
    material("Enamel")
    material("Clay")
    material("Ink","29251e",.58)
    material("Card", rough=.96, texture="card.jpg", normal="paper-fibers")
    material("MatchPrint", rough=.94, texture="match-print.jpg", normal="paper-fibers")
    material("Birch", rough=.91, texture="birch.jpg", normal="birch-peel")
    material("Twill", rough=.96, texture="oatmeal.jpg")
    material("Selvedge", rough=.96, texture="selvedge.jpg")
    material("Grounds",rough=.88)
    material("Stoneware",rough=.38,texture="glaze.jpg",normal="glaze-grain")
    material("Roast",rough=.53,texture="roasted.jpg",normal="roast-pores")
    material("Paper",rough=.97,normal="paper-fibers",alpha=.98)
    material("JarGlass","deeee9",.078,alpha=.084)
    material("Wax","f1d296",.52)
    material("Wick","281812",.93)
    material("Bulb","ffedcf",.052,alpha=.055)
    material("Filament","ffb749",glow=18)
    material("Fireback",rough=.91,metal=.19,texture="sooty-iron.jpg",normal="sooty-iron-grain")
    material("Ember",rough=.94,texture="cinder.jpg",normal="cinder-pits",glow=5.5)
    material("StoveGlass",rough=.149,texture="soot.png",alpha="map")
    material("Glass","a6b7ca",.165,alpha=.12)
    material("WindowGlass","d5e6ff",.055,alpha=.036)
    material("Contact","000000",texture="shade.png",alpha="map")
    material("Flames",texture="flame-still.png",glow=3.27,alpha="map")


def cycles_tint():
    """GLB 用 COLOR_0 乘以基础色。为 Cycles 在导出后接入同一层颜色。"""
    for mat in bpy.data.materials:
        if not mat.node_tree or mat.name in ("Sky","Flames","Contact"):
            continue
        tree = mat.node_tree
        p = tree.nodes.get("Principled BSDF")
        if not p:
            continue
        base = p.inputs["Base Color"]
        mix = tree.nodes.new("ShaderNodeMixRGB")
        mix.blend_type = "MULTIPLY"
        mix.inputs[0].default_value = 1
        if base.is_linked:
            tree.links.new(base.links[0].from_socket,mix.inputs[1])
        else:
            mix.inputs[1].default_value = base.default_value
        tint = tree.nodes.new("ShaderNodeVertexColor")
        tint.layer_name = "Tint"
        tree.links.new(tint.outputs["Color"],mix.inputs[2])
        tree.links.new(mix.outputs["Color"],base)
        if mat.name == "Ice":
            # 蓝冰的顶点色包含透过薄边的月光，背光面也能看到内部的冷色。
            tree.links.new(tint.outputs["Color"],p.inputs["Emission Color"])
            p.inputs["Emission Strength"].default_value = .56
