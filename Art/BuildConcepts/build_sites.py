"""Blender batch export. Local +Y points from the settlement into the hex."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
import build_models as m
from build_models import box,post,beam,loft,face,finish,oak,dark,paint,iron,stone,cream,rand,random,pi,cos,sin,bpy

pine=0xba8150
bark=0x583422
gold=0xe8b04e
clay=[0xb75935,0x9e472c,0xc7693e,0xd37d52]
slate=[0x5e5d60,0x807875,0x948776,0x514c49]
def rock(x,y,z,r,c):
    # Broken contours and a sloping crown keep scree from reading as prisms.
    n=9 if r>.86 else 6
    skew=rand(-.19,.19)
    def contour(h,k,angle):
        return [(x+r*k*rand(.81,1.19)*cos(a+angle),y+r*k*rand(.78,1.2)*sin(a+angle),
                 z+r*(h+skew*cos(a)+rand(-.083,.083))) for a in [i*2*pi/n for i in range(n)]]
    bottom=contour(-.22,.97,0)
    crown=contour(rand(.72,1.21),.48,.31)
    if r>.47:
        mid=contour(.37,.92,.14)
        loft(bottom,mid,c)
        loft(mid,crown,c)
    else:loft(bottom,crown,c)
def log(x,y,z,r,length):
    def end(d,k):
        return [(x+d,y+r*k*cos(i*pi/6),z+r*k*sin(i*pi/6)) for i in range(12)]
    loft(end(-length/2,1),end(length/2,1),random.choice([bark,oak,0x603622]))
    for j in range(7):
        a=j*.72+z
        beam((x-length*.46,y+r*cos(a),z+r*sin(a)),(x+length*.45,y+r*cos(a+.09),z+r*sin(a+.09)),
             .056,.056,0x814629 if j%3 else 0x36221a)
    for s in [-1,1]:
        for j,(k,c) in enumerate([(.91,0xe4bb83),(.69,0xc48d59),(.6,0xf1ca92),(.28,0xb87846)]):
            face(end(s*(length/2+.012*(j+1)),k)[::s],c)
def shelter(x,y,w,d,h):
    for s in [-1,1]:
        for v in [-1,1]:
            box(x+s*w/2,y+v*d/2,h/2,.27,.27,h,oak)
            beam((x+s*w/2,y+v*d/2,h-1.1),(x+s*(w/2-1),y+v*d/2,h),.19,.19,pine)
        box(x,y+s*d/2,h,w+.6,.34,.31,dark)
        for j in range(8):
            u=x+(j-3.5)*(w+.9)/8
            beam((u,y,h+1.46),(u,y+s*(d/2+.56),h+.08),(w+.9)/8-.018,.21,random.choice([oak,pine,0x85502e]))
    box(x,y,h+1.5,w+1.2,.3,.32,paint)
def fence(x,y,n,dx,dy):
    for j in range(n+1):
        a,b=x+j*dx,y+j*dy
        post(a,b,-.3,.16,2.27,oak,7)
        if j:
            for h in [.68,1.38]:beam((a-dx,b-dy,h),(a,b,h),.14,.24,pine)
def pennant():
    y=1 if m.section=='01 Adit' else 2
    post(-5,y,0,.093,5.7,dark)
    for i in range(6):
        def point(j,t):return (-5+j*.41,y+.24*sin(j),5.53-.13*sin(j*.7)-t*(1.22-j*.18))
        face([point(i,0),point(i+1,0),point(i+1,1),point(i,1)],paint)
def base():
    for i in range(38):
        a=rand(0,2*pi)
        m.verge(5.7*cos(a),5.6*sin(a))
    pennant()
    # Break up the graded edge with tufts of bent blades and flowering weeds.
    flora=random.Random(m.section)
    dry=m.section in ('01 Clay terraces','01 Adit')
    for j in range(6 if dry else 14):
        a=flora.uniform(-1.17,4.25)
        x,y=6.55*cos(a),6.37*sin(a)
        for k in range(12):
            b=flora.random()*pi*2
            h=flora.uniform(.32,1.11)
            u,v=cos(b),sin(b)
            x1,y1=x+u*.37,y+v*.37
            mid=(x1+u*.19,y1+v*.19,h*.63)
            c=flora.choice([0xb99553,0x989147,0x87753c] if dry else [0x6b8931,0x90a740,0x586e31,0xaeac48])
            face([(x1-.11*v,y1+.11*u,-.16),(x1+.11*v,y1-.11*u,-.16),
                  (mid[0]+.083*v,mid[1]-.083*u,mid[2]),(mid[0]-.083*v,mid[1]+.083*u,mid[2])],c)
            face([(mid[0]-.083*v,mid[1]+.083*u,mid[2]),(mid[0]+.083*v,mid[1]-.083*u,mid[2]),
                  (x1+u*.48,y1+v*.48,h)],c)
            if not dry and j%3==0 and k<3:
                post(x1,y1,-.12,.026,h+.13,0x60772f,4)
                post(x1,y1,h,.124,.13,0xffda72 if j%2 else 0xffefcd,5,.16)
def bricks(x,y):
    for k in range(4):
        for j in range(3):
            for i in range(2):
                box(x+(i-.5)*1.1+(k%2)*.16,y+(j-1)*.55,.2+k*.41,1.07,.515,.39,random.choice(clay))
m.section='01 Clay terraces'
base()
for level in range(3):
    for j in range(8-level):
        a=(j-3.5+level*.5)*1.52
        box(a,3.5+level*.86+.05*a*a,.58+level*1.13,1.55,3.6-level*.7,rand(1.08,1.38),random.choice(clay))
        rock(a,2.1+level,.85+level*1.12,rand(.49,.89),random.choice(clay))
for i in range(58):
    rock(rand(-5.94,5.39),rand(.49,2.1),.068,rand(.081,.35),random.choice(clay))
bricks(-3,-3)
bricks(-4,-.88)
for i in range(3):
    box(3.75,-1+i*.76,.76,3.8,.54,.19,pine)
    for side in [-1,1]:box(3.75+side*1.47,-1+i*.76,.36,.18,.22,.8,dark)
    for j in range(3):box(2.53+j*1.18,-1+i*.76,1.04,1.07,.48,.38,random.choice(clay))
post(4,-3,0,.28,5.6,oak)
beam((4,-3,5),(1,-2,5.9),.24,.34,pine)
beam((4,-3,3.3),(2,-2.33,5.6),.22,.22,oak)
# Planked ramp for the hoist.
for j in range(9):
    box(4.36,1.95+j*.43,.17+j*.33,1.53,.43,.26,random.choice([pine,oak]))
for s in [-1,1]:
    beam((4.36+.59*s,1.84,0),(4.36+.59*s,5.58,2.73),.2,.23,bark)
finish('clayyard',(0,0,0))
m.section='01 Loaded skip'
# Prefix the moving attachment with phase 254 in the shared mesh file.
post(1,-2,1.82,.042,4.08,dark)
m.timing[m.section]=[254/255]*len(m.timing[m.section])
m.section='01 Bucket'
for d in [-1,1]:beam((1+d*.54,-2,1.54),(1,-2,1.88),.045,.045,iron)
post(1,-2,.75,.51,.92,oak,10,.62)
post(1,-2,1.55,.63,.11,iron)
for j in range(6):rock(1+rand(-.31,.31),-2+rand(-.31,.31),1.66,.23,random.choice(clay))
finish('skip',(0,0,0))
m.section='01 Timber camp'
base()
shelter(1.4,3.3,6.2,3.7,3.6)
for i in range(9):box(1.45,3.1,.16+i*.28,5.6,2,.235,random.choice([pine,0xc68b58,0xdda269]))
for k in range(3):
    for j in range(4-k):log(-2.6,-2.6+j*1.04+k*.52,.55+k*.91,.54,rand(4.6,5.6))
for x,y in [(2,-2),(4,-4),(-4,3),(5,-1)]:
    post(x,y,-.19,.8,1.23,bark,11,.61)
    post(x,y,1.04,.54,.045,0xecc189)
    for j in range(9):
        a=j*2*pi/9
        beam((x+.93*cos(a),y+.93*sin(a),-.11),(x+.58*cos(a),y+.58*sin(a),1.01),
             .11,.13,oak if j%2 else dark)
    for j,c in enumerate([0xbd7d40,0xefc48b,0xd8964d]):
        post(x+.04,y,1.09+j*.009,.43-.118*j,.009,c,13)
    for j in range(12):rock(x+rand(-1,1),y+rand(-1,1),.02,.13,pine)
# Splitting block with an upright round and already split firewood.
post(2,-2,1.09,.31,.65,oak,9)
post(2,-2,1.74,.28,.025,0xe4bb83,9)
for j in range(3):log(3+j*.14,-2.6+j*.39,.19,.18,.81)
finish('logcamp',(18,0,0))
m.section='01 Adit'
base()
for j in range(18):
    a=(j+rand(.15,.86))*pi/18
    x=4.5*cos(a)
    z=5.58 if abs(x)<3.95 else max(0,5.2*sin(a)-.94)
    rock(x,4.62+rand(-.39,.34),z,rand(1.42,2.17) if z>5 else rand(1.33,1.65),random.choice(slate))
for s in [-1,1]:
    for j in range(16):
        a=rand(3.74,5.87)
        rock(a*s,rand(1.91,4.67),.16,rand(.39,min(1.48,a-2.76)),random.choice(slate))
    for j in range(3):
        rock(4.36*s,3.02,1.72+j*1.22,1.31,slate[j])
    for j in range(3):
        box(1.78*s,3.12+j*.76,2.21,.31,.32,4.42,0x452b22)
        if s==1:box(0,3.12+j*.76,4.51,4,.22,.26,0x36231b)
        beam((1.78*s,3.13+j*.76,3.42),(s*.9,3.13+j*.76,4.36),.22,.18,0x3b261c)
    box(s*.87,3.9,.28,.145,2.1,.17,iron)
for j in range(3):box(0,3.4+j*.59,.1,2.71,.28,.21,dark)
box(0,4.03,.021,3.61,1.99,.08,0x28211e)
box(0,5.13,2.43,5.6,.46,4.97,0x100e0c)
box(0,3.2,4.92,5.6,3.6,.33,dark)
for s in [-1,1]:
    box(s*2.34,3.9,2.4,.78,2.6,4.8,dark)
    for j in range(6):
        box(s*2.16,3.51,j*.77+.42,.31,2.83,.68,bark)
for s in [-1,1]:
    for j in range(3):box(2.29*s,1.85+.55*j,2.44,.55,.52,5,oak)
    beam((2.29*s,1.47,3),(1.04*s,1.47,4.74),.38,.37,pine)
    box(2.29*s,1.48,3.4,.64,.16,.91,iron)
    box(2.29*s,1.31,3.39,.44,.28,.57,0xffbd3e)
    for h in [3.05,3.72]:box(2.29*s,1.3,h,.58,.42,.12,iron)
    for v in [-1,1]:box(2.29*s+v*.19,1.15,3.38,.04,.08,.62,iron)
    box(.87*s,-2,.28,.145,10,.17,0x999592)
for j in range(68):
    x=random.choice([-1,1])*rand(1.14,1.62)
    rock(x,rand(-6.3,1.7),.07,rand(.052,.165),random.choice(slate))
for j in range(12):box(0,-6.6+j*.84,.105,2.72,.31,.21,bark)
box(0,1.9,5.04,5.94,.78,.54,pine)
for i in range(23):
    rock(4+rand(-1.12,1.12),-1+rand(-1.66,1.66),rand(0,.32),rand(.39,.94),random.choice(slate))
for j in range(3):
    box(-3.68,.54-j*.71,.46,2.41,.62,.88,oak)
    box(-3.68,.54-j*.71,.94,2.41,.65,.13,pine)
    for x in [-4.45,-2.9]:box(x,.54-j*.71,.5,.11,.68,1.05,iron)
for j in range(19):
    rock(-3.7+rand(-1,1),rand(-1,1),1,.23,random.choice(slate))
finish('adit',(36,0,0))
m.section='01 Cargo'
for j in range(18):rock(rand(-.84,.84),rand(-1,1),1.99,rand(.27,.52),random.choice(slate))
m.timing[m.section]=[254/255]*len(m.timing[m.section])
m.section='01 Ore wagon'
box(0,0,.83,2.14,2.39,.18,dark)
for j in range(4):
    for side in [-1,1]:
        box(side*(1+j*.06),0,.93+j*.316,.15,2.37+j*.14,.30,oak)
        box(0,side*(1.12+j*.07),.93+j*.316,2.13+j*.12,.14,.30,oak)
for s in [-1,1]:
    for v in [-1,1]:
        beam((1.06*s,1.12*v,.81),(1.25*s,1.31*v,2.04),.17,.18,iron)
        def wheel(a,r):
            return [(s*a,v*.83+r*cos(i*pi/8),.67+r*sin(i*pi/8)) for i in range(16)]
        loft(wheel(.72,.38),wheel(1.1,.38),iron)
        loft(wheel(1.1,.25),wheel(1.19,.25),stone)
        loft(wheel(1.19,.12),wheel(1.24,.12),iron)
finish('orewagon',(36,-8,0))
m.section='01 Threshing yard'
base()
shelter(.7,3.3,6,3.6,3.4)
for i in range(5):
    for j in range(2):
        x,y=-3+i*1.5,2.5+j*1.4
        post(x,y,0,.62,1.4,0xd2a96b,9,.49)
        post(x,y,1.4,.49,.41,cream,9,.17)
        post(x,y,1.72,.2,.17,oak)
for x,y in [(-4,-2),(-2,-3),(3,-1),(4,-3)]:
    for j in range(24):
        a=j*pi/12
        beam((x+.76*cos(a),y+.76*sin(a),0),(x+.31*cos(a),y+.31*sin(a),2),.16,.18,gold)
        beam((x+.31*cos(a),y+.31*sin(a),2),(x+.55*cos(a),y+.55*sin(a),rand(2.41,2.93)),.19,.2,0xf9ce67)
    post(x,y,1.68,.49,.23,bark)
for j in range(58):
    a=rand(0,2*pi)
    r=rand(.08,1.16)
    x,y=2.52+r*cos(a),-1.44+r*sin(a)
    beam((x,y,.085),(x+rand(-.56,.56),y+rand(-.19,.19),.112),.085,.067,gold)
finish('granary',(54,0,0))
m.section='01 Wool fold'
base()
fence(-5,4,5,2,0)
for x in [-5,5]:fence(x,4,4,0,-2)
shelter(2,2.3,4.4,2.49,3.21)
for i in range(3):
    x,y=2+i%2*1.78,1.88+i//2*1.53
    box(x,y,.82,1.67,1.46,1.64,cream)
    for v in [-.44,.44]:box(x+v,y,.82,.12,1.51,1.68,oak)
for i in range(8):box(-2.5+i*.45,-2,2.1,.4,.27,4.23,oak)
for z in [1,3.5]:box(-.91,-2,z,4,.36,.21,pine)
for i in range(20):box(-2.51+i*.16,-2.23,2.23,.14,.13,2.11,paint if i%5==0 else cream)
finish('woolfold',(72,0,0))
m.section='02 Half timber'
for x in [-5.24,-1.91,1.91,5.24]:
    box(x,-3.68,3.48,.21,.24,4.88,dark)
box(0,-3.68,4.74,10.76,.23,.21,oak)
for i in range(6):
    a=-5.24+i*1.75
    beam((a,-3.69,4.77),(a+1.72,-3.69,5.81),.17,.16,oak)
for side in [-1,1]:
    for j in range(4):
        log(side*4.4,3.77+j*.42,.24,.21,2.56)
finish('woodtrim',(18,16,0))
m.section='02 Mason porch'
for side in [-1,1]:
    for j in range(8):
        box(1.52*side,-4.41,.25+j*.48,.5,.57,.46,random.choice([stone,0xbaa387,0xd0b99c]))
    beam((0,-4.13,5.15),(side*2.11,-4.13,3.97),1.82,.19,slate[0])
    for j in range(8):
        y=-4.94+j*.23
        beam((0,y,5.27),(side*2.13,y,4.09),.21,.15,paint)
finish('stoneporch',(36,16,0))
# A separate textile awning uses the second mesh slot in the frontage file.
m.section='02 Weaver stall'
for s in [-1,1]:
    post(1.91*s,-5.06,0,.117,4.06,oak)
    beam((1.91*s,-5.05,3.08),(1.91*s,-4.27,4.25),.11,.11,pine)
    beam((1.91*s,-5.05,4),(1.91*s,-3.56,4.68),.15,.15,oak)
for j in range(20):
    x=(j-9.5)*.22
    c=cream if j%7 in (0,1) else paint
    beam((x,-3.58,4.74),(x,-5.24,4.08),.22,.086,c)
    box(x,-5.24,3.89,.21,.08,.41,c)
    face([(x-.105,-5.27,3.71),(x,-5.27,3.53),(x+.105,-5.27,3.71)],cream)
for j in range(5):
    x=1.9+j*.52
    post(x,4.15,0,.26,1.84,pine)
    post(x,4.15,.31,.33,1.45,paint if j%2 else cream,12)
m.timing[m.section]=[254/255]*len(m.timing[m.section])
m.section='02 Orchard pergola'
for side in [-1,1]:
    post(1.76*side,-5.21,0,.14,4.38,oak)
    box(1.76*side,-4.4,4.32,.23,2.24,.19,oak)
for j in range(6):
    y=-3.58-j*.38
    box(0,y,4.52,4.56,.17,.18,pine)
    for k in range(18):
        x=rand(-2.22,2.22)
        rock(x,y,4.55,rand(.16,.39),random.choice([0x718832,0x59682b,0x9f9934]))
        if k%5==0:post(x,y,4.23,.12,.23,0x65344a,7,.22)
finish('arbor',(54,16,0))
m.section='02 Potters facade'
for j in range(5):
    for s in [-1,1]:
        box(s*5.26,-3.67,1.41+j*.88,.55,.28,.31,clay[j%4])
for j in range(14):
    box(-5.04+j*.78,-3.66,4.99,.74,.32,.41,random.choice(clay))
for j in range(8):
    post(rand(-4,-1),4.6,0,.41,1.25,random.choice(clay),12,.67)
finish('kilntrim',(0,16,0))
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(Path(__file__).with_name('Worksites.blend')))
