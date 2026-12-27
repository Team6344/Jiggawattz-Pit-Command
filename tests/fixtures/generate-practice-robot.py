# SPDX-License-Identifier: GPL-3.0-only
# Original simplified sample model, not Team 6344 competition CAD.
import math,json,struct
from pathlib import Path
blob=bytearray(); views=[]; access=[]; meshes=[]; nodes=[]; mats=[]
def bytes_data(data,target):
    while len(blob)%4: blob.append(0)
    off=len(blob);blob.extend(data); views.append({"buffer":0,"byteOffset":off,"byteLength":len(data),"target":target});return len(views)-1
def accessor(seq,fmt,components,kind,target):
    flat=[v for item in seq for v in (item if isinstance(item,(tuple,list)) else [item])]
    view=bytes_data(struct.pack("<"+fmt*len(flat),*flat),target)
    a={"bufferView":view,"componentType":components,"count":len(seq),"type":kind}
    if kind=="VEC3" and target==34962:
        a["min"]=[min(x[i] for x in seq) for i in range(3)]
        a["max"]=[max(x[i] for x in seq) for i in range(3)]
    access.append(a);return len(access)-1
def material(name,color):
    mats.append({"name":name,"pbrMetallicRoughness":{"baseColorFactor":[*color,1],"metallicFactor":.1,"roughnessFactor":.7},"doubleSided":True});return len(mats)-1
navy=material("Navy blue",(.08,.09,.34));orange=material("Jiggawattz orange",(1,.32,.055));gray=material("Aluminum",(.62,.68,.75));rubber=material("Rubber",(.06,.07,.08));yellow=material("Battery marker",(.9,.75,.09))
def build(name,vertices,normals,indices,pos,mat):
    p=accessor(vertices,"f",5126,"VEC3",34962);n=accessor(normals,"f",5126,"VEC3",34962)
    i=accessor(indices,"H",5123,"SCALAR",34963)
    meshes.append({"name":name,"primitives":[{"attributes":{"POSITION":p,"NORMAL":n},"indices":i,"material":mat}]})
    nodes.append({"name":name,"mesh":len(meshes)-1,"translation":pos})
def box(name,pos,dim,mat):
    x,y,z=(d/2 for d in dim);v=[];n=[];idx=[]
    faces=[((1,0,0),[(x,-y,-z),(x,y,-z),(x,y,z),(x,-y,z)]),((-1,0,0),[(-x,-y,z),(-x,y,z),(-x,y,-z),(-x,-y,-z)]),((0,1,0),[(-x,y,z),(x,y,z),(x,y,-z),(-x,y,-z)]),((0,-1,0),[(-x,-y,-z),(x,-y,-z),(x,-y,z),(-x,-y,z)]),((0,0,1),[(-x,-y,z),(x,-y,z),(x,y,z),(-x,y,z)]),((0,0,-1),[(x,-y,-z),(-x,-y,-z),(-x,y,-z),(x,y,-z)])]
    for norm,points in faces:
        a=len(v);v.extend(points);n.extend([norm]*4);idx.extend([a,a+1,a+2,a,a+2,a+3])
    build(name,v,n,idx,pos,mat)
def cylinder_x(name,pos,radius,width,mat,N=24):
    v=[];n=[];idx=[];x=width/2
    for j in range(N):
        a=2*math.pi*j/N;b=2*math.pi*(j+1)/N;c,s=math.cos(a),math.sin(a);d,t=math.cos(b),math.sin(b)
        k=len(v);v.extend([(-x,radius*c,radius*s),(x,radius*c,radius*s),(x,radius*d,radius*t),(-x,radius*d,radius*t)])
        n.extend([(0,c,s),(0,c,s),(0,d,t),(0,d,t)]);idx.extend([k,k+1,k+2,k,k+2,k+3])
        for side in [-1,1]:
            k=len(v);v.extend([(side*x,0,0),(side*x,radius*c,radius*s),(side*x,radius*d,radius*t)]);n.extend([(side,0,0)]*3);idx.extend([k,k+1,k+2] if side==1 else [k,k+2,k+1])
    build(name,v,n,idx,pos,mat)
box("Chassis",(0,.18,0),(.68,.12,.76),navy)
box("Belly pan",(0,.245,0),(.59,.025,.66),gray)
for side,x in [("Left",-.34),("Right",.34)]:
    for end,z in [("Front",-.25),("Rear",.25)]:
        cylinder_x(side+" "+end+" wheel",(x,.105,z),.105,.075,rubber)
for side,x in [("Left",-.23),("Right",.23)]:
    box(side+" elevator upright",(x,.55,.15),(.055,.63,.065),gray)
box("Elevator crossbar",(0,.86,.15),(.53,.065,.065),orange)
box("Elevator carriage",(0,.49,.105),(.42,.12,.14),navy)
box("Battery box",(0,.31,.28),(.15,.12,.13),yellow)
box("Bumper front",(0,.18,-.42),(.78,.12,.065),orange)
box("Bumper rear",(0,.18,.42),(.78,.12,.065),orange)
cylinder_x("Intake roller",(0,.30,-.34),.065,.46,orange)
gltf={"asset":{"version":"2.0","generator":"Team 6344 original practice robot"},"scene":0,"scenes":[{"nodes":list(range(len(nodes)))}],"nodes":nodes,"meshes":meshes,"materials":mats,"accessors":access,"bufferViews":views,"buffers":[{"byteLength":len(blob)}]}
j=json.dumps(gltf,separators=(",",":")).encode()
while len(j)%4:j+=b" "
while len(blob)%4:blob.append(0)
out=struct.pack("<III",0x46546c67,2,12+8+len(j)+8+len(blob))+struct.pack("<II",len(j),0x4e4f534a)+j+struct.pack("<II",len(blob),0x004e4942)+blob
Path(__file__).with_name("JiggaGrid-Test-Robot.glb").write_bytes(out)
print("Created",len(nodes),"named parts,",len(out),"bytes")
