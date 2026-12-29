"""Check the clearance of mirror housings from both door skins.
Apply a rigid transformation to the actual transparent and opaque triangles,
then find a witness with the triangle sweep from contact_mesh. Distances
at the stopping pose are in metres and are signed along world Z, not norms.
"""
from pathlib import Path
import os,json
import numpy as np
from scipy.spatial.transform import Rotation
import trimesh
from contact_mesh import first,root

def parts(data,pattern,pick):
    out=[]
    for n in data.graph.nodes_geometry:
        if not n.startswith(pattern):continue
        mat,key=data.graph[n]
        triangles=data.geometry[key].copy().apply_transform(mat).triangles
        keep=pick(triangles)
        if np.any(keep):out.append(triangles[keep])
    return np.concatenate(out)
def pose(tri,angle,x,z):
    a=Rotation.from_euler('y',-angle)
    return a.apply(tri.reshape(-1,3)).reshape(tri.shape)+[x,0,z]
def check(lod='mobile'):
    data=trimesh.load(root/'production'/lod/'vehicles.glb')
    records=json.load(open(root/os.environ.get('OFFSET_LOG','reviews/07/offsets.json')))
    for side in [1,-1]:
        hand='right' if side==1 else 'left'
        name,dx,dz,offset,yaw=('Golf_',2.57,2.71,1.367,-.024) if side==1 else ('Sedan_',-2.68,2.76,1.29,.012)
        def height(tri):return (tri[:,:,1].min(1)<1.20)&(tri[:,:,1].max(1)>.898)
        def moving(tri):return height(tri)&(np.max(side*tri[:,:,0],axis=1)>.545)
        def parked(tri):return height(tri)&(np.max(-side*tri[:,:,0],axis=1)>.545)
        car=parts(data,'Body_',moving)
        shell=parts(data,('Casing_'+hand+'_','Rim_'+hand+'_','Carrier_'+hand+'_','MirrorSurface_'+hand),height)
        adjacent=parts(data,name,parked)+[0,0,offset]
        mirror=(np.max(-side*adjacent[:,:,0],axis=1)>.882)&(np.max(adjacent[:,:,2],axis=1)<-.18)&(np.min(adjacent[:,:,2],axis=1)>-1.32)
        door=pose(adjacent[~mirror],yaw,dx,dz)
        other=pose(adjacent[mirror],yaw,dx,dz)
        assert len(door)>0 and len(other)>0
        print(hand,'triangles',*[len(x) for x in (car,shell,door,other)])
        # Projection overlap along X is a prerequisite for contact on
        # straight entry. With yaw this test is local to the recorded pose.
        for row in records:
            if side*row['early']<0:continue
            x,z,a=(row[k] for k in ['x','z','yaw'])
            res=[]
            for label,back,front in [('our mirror to fixed door',shell,door),('our door to fixed mirror',car,other),('two mirrors',shell,other)]:
                A=pose(back,a,0,0)
                subset=front[(front[:,:,0]*side).min(1)<side*x+(A[:,:,0]*side).max()+1e-6]
                if not len(subset):continue
                limit=(subset[:,:,0]*side).min()-side*x
                A=A[(A[:,:,0]*side).max(1)>limit-1e-6]
                if not len(A):continue
                dz0,p=first(A,subset,x)
                if p is not None:res.append((round(dz0-z,5),label,np.round(p,4).tolist()))
            print(row['origin'],row['lateral'],row['early'],row.get('hit','free'),round(x,4),round(z,4),round(a,4),sorted(res)[:2])
if __name__=='__main__':check()
