"""Independent mesh check for the straight part of the parking manoeuvre.
Solve first intersection between two triangle soups translated along Z,
without the player's support maps, hulls or sampled steering clock.
For every overlapping XY projection, z_B-z_A is affine on the intersection.
Its minimum must be a vertex in the other triangle or an edge crossing.
"""
from pathlib import Path
import os, json, numpy as np, trimesh, subprocess
from functools import lru_cache
from scipy.spatial.transform import Rotation as R

root=Path(os.environ.get('A','../../artifacts/driving-classroom'))
@lru_cache(maxsize=1)
def contact_script():
    path=os.environ.get('CONTACT_LOG')
    if path:return json.loads((root/path).read_text())
    # Always check against the running solver. Old evidence folders can
    # contain poses predating the current mirror profiles.
    return json.loads(subprocess.check_output(['node',str(Path(__file__).resolve().with_name('contact.mjs'))],stderr=subprocess.DEVNULL))
def read_meshes(lod='mobile'):
    data=trimesh.load(root/'production'/lod/'vehicles.glb',force='scene')
    def mesh(name):
        mat,key=data.graph[name]
        return data.geometry[key].copy().apply_transform(mat).triangles
    hero={n:mesh(n) for n in data.graph.nodes_geometry if n.startswith(('Casing_right_','Rim_right_','Carrier_right_','MirrorSurface_right'))}
    golf={}
    for n in data.graph.nodes_geometry:
        if not n.startswith('Golf_'):continue
        target=mesh(n)
        keep=(np.min(target[:,:,0],axis=1)<-.87)&(np.min(target[:,:,1],axis=1)<1.15)&(np.max(target[:,:,1],axis=1)>.97)
        if not keep.any():continue
        pts=target[keep]+[0,0,1.367]
        golf[n]=R.from_euler('y',.024).apply(pts.reshape(-1,3)).reshape(pts.shape)+[2.57,0,2.71]
    return hero,golf

def cross(a,b):return a[...,0]*b[...,1]-a[...,1]*b[...,0]
def div(a,b):return np.divide(a,b,out=np.full_like(a,-100.),where=np.abs(b)>1e-14)
def first(A,B,x):
    A=A+[x,0,0]
    alo,ahi=A[:,:,:2].min(1),A[:,:,:2].max(1)
    blo,bhi=B[:,:,:2].min(1),B[:,:,:2].max(1)
    ia,ib=np.where(((ahi[:,None]>=blo)&(alo[:,None]<=bhi)).all(2))
    if not len(ia):return np.inf,None
    A,B=A[ia],B[ib]
    lo,point=np.inf,None
    def check(ok,source,target):
        nonlocal lo,point
        ix=np.where(ok)[0]
        if not len(ix):return
        dz=(target[ix,2]-source[ix,2])
        j=ix[np.argmin(dz)]
        if dz.min()<lo:lo=dz.min();point=target[j].tolist()
    for a,b,reverse in [(A,B,False),(B,A,True)]:
        p=b[:,0];q=b[:,1]-p;r=b[:,2]-p;den=cross(q,r)
        for i in range(3):
            u=a[:,i]-p
            l=div(cross(u,r),den);m=div(cross(q,u),den)
            good=(l>=0)&(m>=0)&(l+m<=1)
            target=p+l[:,None]*q+m[:,None]*r
            if reverse:check(good,target,a[:,i])
            else:check(good,a[:,i],target)
    for i in range(3):
        a=A[:,i];u=A[:,(i+1)%3]-a
        for j in range(3):
            b=B[:,j];v=B[:,(j+1)%3]-b
            d=cross(u,v)
            s=div(cross(b-a,v),d);t=div(cross(b-a,u),d)
            check((s>=0)&(s<=1)&(t>=0)&(t<=1),a+u*s[:,None],b+v*t[:,None])
    return lo,point

def sweep(lo=40,hi=60,lod='mobile'):
    h,g=read_meshes(lod)
    A=np.concatenate(list(h.values()));B=np.concatenate(list(g.values()))
    script=contact_script()
    records={r['cm']:r for r in script}
    for cm in range(lo,hi+1):
        z,p=first(A,B,cm/100)
        row=records.get(cm)
        diff=(row['pose'][1]-z)*1000 if row and np.isfinite(z) else None
        if lod in ('mobile','mobile-display') and cm in records:
            if cm<=41:assert not np.isfinite(z) and row['hit']==None
            elif cm<=60:
                assert row['hit']['id']=='mirror.east'
                assert np.isfinite(z) and abs(diff)<2.0,(cm,z,diff)
        print(lod,cm,'firstZ',round(z,6),'UI minus exact (mm)',round(diff,3) if diff!=None else '-','point',np.around(p,5).tolist() if p else '-')
def wheel_sweep(lod='mobile',parts=False):
    scene=trimesh.load(root/'production'/lod/'vehicles.glb')
    room=trimesh.load(root/'production'/('mobile' if lod.startswith('mobile-') else lod)/'garage.glb')
    def select(data,names):
        meshes=[]
        for n in data.graph.nodes_geometry:
            if not any(name in n for name in names):continue
            mat,key=data.graph[n]
            meshes.append(data.geometry[key].copy().apply_transform(mat).triangles)
        return np.concatenate(meshes)
    wheel=select(scene,['Tread_'])
    objects=select(room,['_Rail','_SafetyYellow','_Steel'])
    objects=objects[(objects[:,:,1].max(1)<.120)&(np.abs(objects[:,:,2]-4.56).max(1)<.085)]
    assert len(objects)
    rows=contact_script()
    for row in rows:
        if row['cm'] not in [0,14,15,16,30,35,38,39,40]:continue
        contacts=[]
        for j,side in enumerate([-1,1]):
            t=wheel.reshape(-1,3)
            spins=R.from_euler('x',row['roll'][2+j]*side)
            axle=R.from_euler('y',np.pi if side<0 else 0)
            rotated=(axle*spins).apply(t).reshape(wheel.shape)+[.77*side,.313,0.]
            tire=rotated[rotated[:,:,1].min(1)<.11]
            block=objects[np.abs(objects[:,:,0]-.77*side).max(1)<.301]
            assert len(tire)>0 and len(block)>0
            x,z=row['pose']
            touch,_=first(tire,block,x)
            contacts.append(round(float(1000*(touch-z)),3))
            if parts:
                for n in scene.graph.nodes_geometry:
                    if not n.startswith('Tread_'):continue
                    piece=select(scene,[n])
                    faces=(axle*spins).apply(piece.reshape(-1,3)).reshape(piece.shape)+[.77*side,.313,0.]
                    wt=faces[faces[:,:,1].min(1)<.11]
                    if not len(wt):continue
                    s,at=first(wt,block,x)
                    if np.isfinite(s) and s-z<.025:print(lod,row['cm'],side,n,round((s-z)*1000,2),np.round(at,5))
        if row['cm'] in (16,30,38,39):
            assert row['hit']['kind']=='stop' and abs(min(contacts))<2,contacts
            assert (max(contacts)-min(contacts)<1)==row['hit']['bothRear'],(row['cm'],contacts,row['hit'])
            if not row['hit']['bothRear']:
                assert contacts.index(min(contacts))+2==row['hit']['wheel'],contacts
        elif row['cm'] in (0,14,15):
            assert row['hit']==None and min(contacts)>0
            assert abs(min(contacts)-row['blocks']['mm'])<2,contacts
        else:
            assert all(not np.isfinite(n) for n in contacts)
        print(lod,row['cm'],'remaining mm along travel, static tyre phase',contacts,'solver gap (mm)',row['blocks']['mm'])
if __name__=='__main__':
    sweep()
    wheel_sweep()
