"""Run in Blender background mode. Units are board units (50 per edge)."""
import bpy, random, struct
from math import pi, cos, sin
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
root=Path(__file__).resolve().parents[2]
if not bpy.app.background:
    raise RuntimeError("Use blender -b -P to export without replacing the open project")
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(23)
rand=random.uniform
oak=0x744127
pinewood=0x9c7147
dark=0x39251d
stone=0xb29473
cream=0xffe7c1
paint=0xff00ff
glass=0x243640
iron=0x38322e
materials={}
parts={}
timing={}
delay=0
def face(points,c):
    timing.setdefault(section,[]).append(delay)
    v,f,m=parts.setdefault(section,([],[],[]))
    f.append(list(range(len(v),len(v)+len(points))))
    v.extend(points)
    m.append(c)
def loft(a,b,c,caps=True):
    global delay
    points=a+b
    x,y,z=[sum(p[i] for p in points)/len(points) for i in range(3)]
    stage=int(section[:2])
    if section in ('00 Roadbed','03 Paving'):
        delay=(.08 if stage else 0)+.70*(x+25)/50
    elif stage==3:
        delay=.45+.23*max(0,min(1,(z-6)/10))+.08*(x+10)/20
    elif stage==4:delay=.72
    elif stage==2:delay=.31+.10*z/12
    elif stage==1:delay=.13+.21*z/12
    else:delay=0
    if section=='04 Shoulder':delay=.97
    if section=='00 Frame':delay=.04+.05*(x+10)/20
    if caps:
        face(a[::-1],c)
        face(b,c)
    for i in range(0 if caps else 1,len(a)):
        face([a[i-1],a[i],b[i],b[i-1]],c)
def beam(a,b,w,d,c):
    a,b=Vector(a),Vector(b)
    z=(b-a).normalized()
    u=Vector((0,0,1)).cross(z)
    if u.length<.01:u=Vector((1,0,0))
    u.normalize()
    v=z.cross(u)
    loft(*[[p+u*i*w*.5+v*j*d*.5 for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]] for p in (a,b)],c)
def box(x,y,z,w,d,h,c):
    beam((x,y,z-h/2),(x,y,z+h/2),w,d,c)
def ring(x,y,z,r,n=16):
    return [(x+r*cos(i*2*pi/n),y+r*sin(i*2*pi/n),z) for i in range(n)]
def post(x,y,z,r,h,c,n=12,top=None):
    loft(ring(x,y,z,r,n),ring(x,y,z+h,r if top is None else top,n),c)
def barrel(x,y):
    for i in range(14):
        def stave(z,r):
            return [(x+d*cos(a),y+d*sin(a),z) for d,a in [(r-.09,i*pi/7),(r,i*pi/7),(r,(i+.96)*pi/7),(r-.09,(i+.96)*pi/7)]]
        c=random.choice([oak,0x945a31,0x794626])
        loft(stave(0,.56),stave(.8,.69),c)
        loft(stave(.8,.69),stave(1.62,.56),c)
    post(x,y,1.49,.53,.08,oak)
    for z in [.18,1.23]:post(x,y,z,.67,.13,iron)
def window(x,y,z):
    box(x,y,z,1.55,.24,2.15,dark)
    box(x,y-.15,z,1.3,.1,1.91,glass)
    box(x,y-.23,z,.1,.1,2,stone)
    box(x,y-.23,z,1.4,.1,.12,stone)
    box(x,y-.12,z-1.11,1.9,.55,.2,cream)
    for s in [-1,1]:
        for j in [-1,0,1]:box(x+s*1.16+j*.24,y,z,.223,.23,2.1,paint)
        for h in [-.69,.69]:box(x+s*1.16,y-.13,z+h,.7,.1,.13,iron)
    if z<5:
        box(x,y-.44,z-1.23,1.86,.52,.39,oak)
        for j in range(22):
            a=x+rand(-.88,.88)
            b=y-rand(.33,.78)
            h=z-rand(.68,1.24)
            post(a,b,h-.24,.17,.37,random.choice([0x567334,0x314920,0x79923b]),5,.06)
            if j%2:post(a,b,h,.117,.135,random.choice([paint,0xf5b43f,0xffedca]),6,.076)
def door(x,y):
    box(x,y,1.7,2.3,.4,3.5,dark)
    for i in range(6):box(x+.32*(i-2.5),y-.24,1.65,.30,.18,3.1,oak)
    for z in [.6,2.6]:box(x,y-.36,z,1.94,.09,.14,iron)
    box(x,y-.53,.18,2.7,1.45,.36,stone)
    box(x+.6,y-.41,1.48,.23,.13,.23,0xe8ba50)
    box(x-1.48,y-.19,2.67,.45,.48,.73,0xffbf49)
    for z in [2.27,3.07]:box(x-1.48,y-.19,z,.55,.57,.12,iron)
    for sign in [-1,1]:
        for j in range(5):box(x+sign*1.24,y-.12,.32+j*.63,.41,.46,.59,stone)
    for k in range(11):
        def arch(t):
            return [(x+r*cos(t),y+d,3.08+.56*r*sin(t)) for r,d in [(1,-.41),(1.45,-.41),(1.45,.12),(1,.12)]]
        loft(arch(k*pi/11),arch((k+.965)*pi/11),random.choice([stone,0xceb596,0xe6caa5]))
    for i in range(2):
        box(x,y-1.31-i*.52,.09-i*.045,2.95+i*.22,.52,.18-i*.09,stone)
def house(x,w,h,main):
    global section
    section='00 Frame'
    for s in [-1,1]:
        for side in [-1,1]:
            box(x+s*(w/2-.1),side*3.38,h/2,.34,.34,h,oak)
            beam((x+s*w/2,side*3.5,h),(x+s*w/2,0,h+3),.27,.27,oak)
        box(x,s*3.47,h-.22,w,.28,.3,oak)
    section='01 Masonry'
    box(x,0,h/2,w,7,h,cream)
    for i in range(3):
        n=round(w/1.37)+i%2
        for j in range(n):
            box(x+w*((j+.5)/n-.5),0,.23+i*.48,w/n-.038,rand(7.13,7.31),.455,random.choice([stone,0xd4b996,0xceb797]))
    for side in [-1,1]:
        for j in range(19):
            a=rand(-w*.46,w*.46)
            z=rand(1.5,5.33)
            box(x+a,3.5*side,z,rand(.3,.91),.036,.22,random.choice([0xe6caa5,0xf1d9bb]))
    for s in [-1,1]:
        for j in range(8):
            for b in [-1,1]:box(x+s*(w/2-.28),b*3.22,1.55+j*.54,.64+.23*(j%2),.79,.50,0xe6caa5)
        box(x+s*w/2,0,3.5,.15,1.8,2.3,oak)
        box(x+s*(w/2+.1),0,3.5,.12,1.52,2,glass)
        box(x+s*(w/2+.2),0,3.5,.13,.13,2,stone)
        box(x+s*(w/2+.2),0,3.5,.13,1.5,.13,stone)
    loft(*[[(a,-3.5,h),(a,3.5,h),(a,0,h+3)] for a in (x-w/2,x+w/2)],cream)
    section='02 Joinery'
    if main:
        door(x,-3.58)
        for s in [-1,1]:window(x+s*3.42,-3.58,3.15)
    else:window(x,-3.58,3.1)
    # Reverse elevation: shuttered casements, trellis and split-log rack.
    for center in ([x-2.82,x+2.82] if main else [x]):
        box(center,3.55,3.28,1.66,.24,2.06,dark)
        box(center,3.71,3.28,1.39,.12,1.84,glass)
        box(center,3.82,3.28,.088,.1,1.84,pinewood)
        for dz in [-.29,.31]:box(center,3.82,3.28+dz,1.4,.1,.085,pinewood)
        box(center,3.63,2.17,1.99,.52,.21,stone)
        for side in [-1,1]:
            for k in [-1,0,1]:box(center+side*1.23+.224*k,3.61,3.28,.21,.21,2,paint)
            for dz in [-.61,.61]:box(center+side*1.23,3.76,3.28+dz,.67,.09,.12,iron)
    if main:
        for side in [-1,1]:box(side*1.26,4.07,.92,.14,1.14,1.8,oak)
        for row in range(4):
            for k in range(6-row%2):
                a=-.99+.397*k+.19*(row%2)
                z=.22+.36*row
                length=rand(4.47,4.72)
                def cut(y,r):
                    return [(a+r*cos(i*pi/4),y,z+r*sin(i*pi/4)) for i in range(8)]
                loft(cut(3.61,.21),cut(length,.21),dark)
                face(cut(length+.012,.17)[::-1],random.choice([0xc89058,0xe0b075,0xad7645]))
        for k in range(9):
            a=(k-4)*.338
            beam((a,3.6,2.2),(a,4.97,1.82),.325,.13,oak)
    for side in [-1,1]:
        u=x+side*(w*.5+.063)
        box(u,0,5.95,.19,7.18,.21,oak)
        beam((u,0,8.7),(u,0,6),.21,.19,oak)
        for k in [-1,1]:
            beam((u,0,6.1),(u,k*1.88,7.32),.15,.14,pinewood)
            box(u+side*.09,k*1.31,3.49,.14,.71,2.2,paint)
            for dz in [-.7,.7]:box(u+side*.18,k*1.31,3.49+dz,.088,.69,.14,iron)
    section='03 Pantiles'
    for s in [-1,1]:
        beam((x,0,h+3),(x,s*4,h-.15),w+1,.38,dark)
        n=round((w+1)/.64)
        for i in range(n):
            a=x+(w+1)*((i+.5)/n-.5)
            for j in range(5):
                def tile(t,r):
                    return [(a+r*cos(k*pi/5),s*(t*.8+.21*sin(k*pi/5)),h+3.22-t*.63+.26*sin(k*pi/5)) for k in range(6)]
                lower=tile(j+1.08,.37)
                upper=tile(j,.34)
                # Each course projects over the one beneath, with a shaded lip.
                lower=[(a,b,c+.061) for a,b,c in lower]
                loft(upper if s<0 else upper[::-1],lower if s<0 else lower[::-1],paint,False)
                loft(lower,[(u,v,w-.086) for u,v,w in lower],0x844426,False)
    for j in range(n):
        a=x-w/2-.53+j*(w+1)/n
        def ridge(u,r):
            return [(u,r*cos(i*pi/8),h+3.36+r*sin(i*pi/8)) for i in range(9)]
        loft(ridge(a,.46),ridge(a+(w+1)/n+.025,.41),paint,False)
    box(x+w*.28,1.6,h+2.6,1.22,1.4,4.1,stone)
    for i in range(5):
        for j in [-1,1]:box(x+w*.28+j*.32,1.6,h+2.96+i*.328,.606,1.47,.30,random.choice([stone,0xd2b99b]))
    box(x+w*.28,1.6,h+4.6,1.59,1.67,.48,cream)
    box(x+w*.28,1.6,h+4.88,.87,.89,.12,dark)
# Bake short-range occlusion into the exported corners, keeping pigment independent.
rays=[Vector((cos(i*2.39996)*(1-t*t)**.5,sin(i*2.39996)*(1-t*t)**.5,t))
      for i in range(24) for t in [(i+.5)/12-1]]
def finish(name,offset):
    vertices,faces=[],[]
    for v,f,_ in parts.values():
        faces.extend([[i+len(vertices) for i in face] for face in f])
        vertices.extend(v)
    tree=BVHTree.FromPolygons(vertices,faces)
    def occlusion(p,n):
        origin=p+n*.035
        blocked=0
        for d in rays:
            if d.dot(n)<.08:continue
            hit=tree.ray_cast(origin,d,2.7)[3]
            if hit is not None:blocked+=1-hit/2.7
        return round(max(82,255-blocked*14))
    collection=bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    with (root/'Web'/'nature'/(name+'.bin')).open('wb') as out:
        for label,(v,f,colors) in parts.items():
            mesh=bpy.data.meshes.new(label)
            mesh.from_pydata(v,[],f)
            mesh.update()
            ids={}
            for c in set(colors):
                if c not in materials:
                    mat=bpy.data.materials.new('Player glaze' if c==paint else hex(c))
                    mat.diffuse_color=tuple((((0x2279d6 if c==paint else c)>>s&255)/255)**2.2 for s in [16,8,0])+(1,)
                    materials[c]=mat
                ids[c]=len(mesh.materials)
                mesh.materials.append(materials[c])
            for p,c in zip(mesh.polygons,colors):p.material_index=ids[c]
            obj=bpy.data.objects.new(label,mesh)
            collection.objects.link(obj)
            obj.location=offset
            mesh.calc_loop_triangles()
            ao={}
            for t in mesh.loop_triangles:
                c=colors[t.polygon_index]
                for i in t.vertices:
                    key=(i,t.polygon_index)
                    if key not in ao:
                        poly=mesh.polygons[t.polygon_index]
                        ao[key]=occlusion(mesh.vertices[i].co.lerp(poly.center,.11),poly.normal)
                out.write(struct.pack('<4B9h3B',c>>16,c>>8&255,c&255,round(255*timing[label][t.polygon_index]),*[round(a*512) for i in t.vertices for a in mesh.vertices[i].co],*[ao[i,t.polygon_index] for i in t.vertices]))
    parts.clear()
    timing.clear()
def verge(x,y):
    global delay
    r=rand(.046,.21)
    bottom=ring(x,y,-.1,r,5)
    top=ring(x+r*.1,y,r*.61,r*.77,5)
    loft(bottom,top,random.choice([0x87715c,0xc5ae8a,0x80634d,0xe3c69d]))
    if random.random()<.24:
        for j in range(7):
            a=rand(0,pi*2)
            x1,y1=x+.16*cos(a),y+.16*sin(a)
            h=rand(.16,.74)
            face([(x1-.044,y1,-.06),(x1+.044,y1+.05,-.06),(x1+h*.48*cos(a),y1+h*.48*sin(a),h)],
                 random.choice([0x989349,0x657433,0x788941,0xb3a068]))

if __name__=='__main__':
    for city in [False,True]:
        section='00 Footings'
        radius=10.4 if city else 8.3
        post(0,0,-7,radius-.16,6.94,0x826d55,32)
        for row in range(6):
            for k in range(32):
                a=pi*(k+.5*(row%2))/16
                def block(z):
                    return [(r*cos(t),r*sin(t),z) for r,t in [(radius-.67,a),(radius,a),(radius,a+.19),(radius-.67,a+.19)]]
                loft(block(-row*.94-.92),block(-row*.94),random.choice([stone,0xa08869,0xc1a689]))
        post(0,0,-.22,radius-.58,.22,0xb79b77,32)
        # Reserve phase 255 for the deep coastal retaining wall.
        timing[section]=[1.0]*len(timing[section])
        section='04 Store'
        for i in range(3):
            a=[3.85,4.78,5.47][i]
            b=[-4.28,-5.05,-4.13][i]
            post(a,b,0,.28,.55,0xae5d39,10,.45)
            post(a,b,.55,.48,.12,0xd48652,10)
            post(a,b,.67,.39,.03,dark,10)
            for j in range(8):
                beam((a,b,.67),(a+rand(-.47,.47),b+rand(-.47,.47),rand(.79,1.45)),.116,.07,random.choice([0x42551d,0x798f40]))
        barrel(-5.23,-4.12)
        for j in range(100):
            a=rand(0,2*pi)
            r=rand(.79,.98)
            x,y=(9.65 if city else 7.7)*cos(a)*r,6.64*sin(a)*r
            if y<0 and abs(x)<1.75:continue
            verge(x,y)
        for k in range(3):
            for j in range(3):
                box((j-1)*.94+rand(-.06,.06),(-6.2 if city else -5.58)-k*.49,.02,rand(.77,.89),.44,.095,random.choice([stone,0xa0876e,0xc7ae93]))
        if city:
            for s in [-1,1]:house(6*s,5.6,6,False)
            section='01 Masonry'
            post(0,0,0,4.2,12,cream,32)
            for row in range(4):
                for k in range(20):
                    a=pi*(k+.5*(row%2))/10
                    def course(z):
                        return [(r*cos(t),r*sin(t),z) for r,t in [(4.14,a),(4.32,a),(4.32,a+.306),(4.14,a+.306)]]
                    loft(course(row*.46),course(row*.46+.426),random.choice([stone,0xbda27d,0xceb797]))
            for z in [.1,6.3,11.3]:post(0,0,z,4.38,.52,stone,24)
            section='02 Joinery'
            door(0,-4.18)
            window(0,-4.18,9)
            for k in range(7):
                a=pi/2+(k-3)*.12
                beam((4.22*cos(a),4.22*sin(a),8),(4.22*cos(a),4.22*sin(a),9.9),.46,.44,paint if k in [0,1,5,6] else glass)
            for k in range(12):
                a=pi/2+(k-5.5)*.083
                box(4.25*cos(a),4.25*sin(a),7.75,.44,.44,.29,stone)
            section='03 Pantiles'
            # Lapped radial tiles taper towards a small cap above the lantern.
            post(0,0,11.95,4.94,4.85,dark,40,.22)
            for row in range(8):
                for k in range(40):
                    def fan(t):
                        r=5.12-t*.6+.115*(row+1-t)
                        return [((r+.084*sin(j*pi/4))*cos(a),(r+.084*sin(j*pi/4))*sin(a),12+t*.59+.073*sin(j*pi/4))
                                for j in range(5) for a in [(k+j/4)*pi/20]]
                    foot=fan(row)
                    loft(foot,fan(row+1.12),paint,False)
                    loft(foot,[(u,v,w-.089) for u,v,w in foot],0x703828,False)
            for k in range(24):
                a=k*pi/12
                if k%6==0 and k!=18:
                    for j in range(6):
                        t=a+(j-2.5)*.043
                        beam((4.23*cos(t),4.23*sin(t),8),(4.23*cos(t),4.23*sin(t),9.7),.2,.2,glass if j in range(1,5) else oak)

                box(4.25*cos(a),4.25*sin(a),11.15,.47,.47,.74,cream)
            post(0,0,16.6,.44,1,paint,8,.06)
            section='04 Guild pennant'
            post(0,0,17.1,.087,3.98,oak,9)
            post(0,0,20.96,.19,.36,0xc9913b,9,.06)
            for k in range(14):
                def banner(j,z):
                    u=j/14
                    return (.08+4*u,.18*sin(u*7),20.71-.27*sin(u*pi)-z*(1.6-.84*u))
                for v,w,c in [(0,.11,cream),(.11,.88,paint),(.88,1,cream)]:
                    face([banner(k,v),banner(k+1,v),banner(k+1,w),banner(k,w)],c)
        else:house(0,11,6,True)
        assert ('04 Guild pennant' in parts)==city
        assert max(p[2] for v,_,_ in parts.values() for p in v)<(22 if city else 12)
        finish('borough' if city else 'cottage',(25*city,0,0))
    section='00 Roadbed'
    for j in range(25):box(2*j-24,0,-3.42,2,5.6,7,0x92694a)
    for s in [-1,1]:
        for j in range(4):
            for i in range(25):
                box(i*2-24,s*2.77,-.33-j*.74,1.961,.27,.704,random.choice([stone,0x897460,0x927764]))
    section='03 Paving'
    def paver(poly,z):
        cx=sum(x for x,y in poly)/len(poly)
        cy=sum(y for x,y in poly)/len(poly)
        def inset(k,h):return [(cx+k*(x-cx),cy+k*(y-cy),h) for x,y in poly]
        loft(inset(.975,.07),inset(.975,z-.045),paint)
        loft(inset(.975,z-.045),inset(.89,z),paint)
    for i in range(25):
        for side in [-1,1]:
            box(i*2-24,side*2.41,.16,1.965,.53,rand(.30,.39),stone)
    for u in range(-36,37):
        for v in range(-36,37):
            # In each diagonal band cover offsets 0,1 horizontally and 2,3 vertically.
            band=(u-v)%4
            if band not in (0,3):continue
            w,h=(2,1) if band==0 else (1,2)
            poly=[((a-b)*.39,(a+b)*.39) for a,b in [(u,v),(u+w,v),(u+w,v+h),(u,v+h)]]
            for axis,limit in [(0,25),(1,2.145)]:
                for side in [-1,1]:
                    new=[]
                    for j,q in enumerate(poly):
                        p=poly[j-1]
                        if (side*p[axis]<limit)!=(side*q[axis]<limit):
                            t=(side*limit-p[axis])/(q[axis]-p[axis])
                            new.append(tuple(a+(b-a)*t for a,b in zip(p,q)))
                        if side*q[axis]<limit:new.append(q)
                    poly=new
            if len(poly)>=3:paver(poly,rand(.247,.29))
    section='04 Shoulder'
    for i in range(128):
        verge(rand(-24.8,24.8),random.choice([-1,1])*rand(2.78,3.74))
    finish('causeway',(0,-18,0))
    section='04 Wharf'
    for x in [-3,3]:post(x,-6.4,0,.16,4.55,oak)
    for i in range(12):
        x=(i-5.5)*.55
        c=paint if i%2 else cream
        beam((x,-3.54,5.3),(x,-6.8,4.3),.55,.16,c)
        box(x,-6.8,4,.55,.15,.62,c)
    barrel(3.9,-5)
    for z in [.75,2.25]:box(-2,-5,z,1.6,1.6,1.5,oak)
    post(6,0,0,.32,9,oak)
    beam((6,0,8.5),(6,-5,8.5),.48,.48,oak)
    beam((6,0,5),(6,-3.5,8.5),.34,.34,oak)
    post(6,-4.5,4,.08,4.5,dark)
    box(6,-4.5,3.1,1.8,1.8,1.8,oak)
    finish('wharf',(0,18,0))
    section='00 Hull'
    def hull(r,z):
        return [(12*cos(i*pi/16),r*sin(i*pi/16),z+1.6*cos(i*pi/16)**4) for i in range(32)]
    for j in range(7):loft(hull(2+j*.34,j-.0-3),hull(2.39+j*.34,j-2.03),oak if j%2 else dark)
    loft(hull(4.4,4),hull(4.45,4.38),paint)
    loft(hull(4,4.4),hull(4,4.47),stone)
    post(0,0,4,.29,17,oak)
    for s in [-1,1]:
        beam((0,0,19),(11*s,0,5.7),.1,.1,dark)
        box(-6,s*1.4,5.8,2.6,2.3,2.5,oak)
    beam((0,-7,18),(0,7,18),.3,.3,oak)
    section='03 Canvas'
    for i in range(12):
        for j in range(12):
            def sail(a,b):return (.4+2.6*sin(a*pi/12)*sin(b*pi/12),a-6,7+b*.91)
            face([sail(i,j),sail(i+1,j),sail(i+1,j+1),sail(i,j+1)],paint if j in [2,3,9] else cream)
    face([(0,0,21),(-5,0,20),(0,0,19)],paint)
    finish('coaster',(30,20,0))
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(__file__).with_name('Harbor.blend')))
