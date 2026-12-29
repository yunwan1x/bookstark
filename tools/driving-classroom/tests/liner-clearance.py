"""Check the B17 inboard wheel shields against every sampled upright attitude.
Conservative annular bound over all possible spin angles. Use recursive
triangle subdivisions so a triangle edge cannot hide an intersection even
if all vertices of the original triangle lie outside the tyre.
"""
import json,os,sys,pathlib
import numpy as np
import trimesh
from scipy.spatial.transform import Rotation
root=pathlib.Path(os.environ['A'])
out=root/'reviews'/os.getenv('ROUND','24/chassis')
out.mkdir(parents=True,exist_ok=True)
edition=sys.argv[1] if len(sys.argv)>1 else 'l'
source=json.loads((root/'production'/('bay-chassis-'+edition)/'frames.json').read_text())['frames']
report=[]
def verify(mesh,radial,half_width):
    # A box containing a triangle also contains all its fragments. Bound
    # both the distance to its axis and the distances to the two end planes.
    # A positive lower bound separates the entire triangle from the tyre.
    limit=.002
    envelope=np.inf
    for j in range(10):
        lo,hi=mesh.min(1),mesh.max(1)
        ext=np.maximum(np.abs(lo),np.abs(hi))
        near=np.maximum(np.maximum(lo,-hi),0)
        dr=np.maximum(np.linalg.norm(near[:,1:],axis=1)-radial[1],radial[0]-np.linalg.norm(ext[:,1:],axis=1))
        gap=np.hypot(np.maximum(0,dr),np.maximum(0,near[:,0]-half_width))
        safe=gap>=limit
        if safe.any():envelope=min(envelope,float(gap[safe].min()))
        if safe.all():return envelope,None
        mesh=mesh[~safe]
        if j==9 or len(mesh)>18000:
            return float(gap.min()),mesh[0].tolist()
        a,b,c=mesh.transpose(1,0,2)
        x,y,z=(a+b)/2,(b+c)/2,(c+a)/2
        mesh=np.concatenate([np.stack(points,1) for points in [(a,x,z),(x,b,y),(z,y,c),(x,y,z)]])
    raise RuntimeError
for lod in ('mobile','master'):
    folder=root/'production'/(lod+'-chassis-'+edition)
    model=trimesh.load(folder/'vehicles.glb',force='scene')
    def tris(name):
        m,k=model.graph[name]
        return model.geometry[k].copy().apply_transform(m).triangles
    rubber=np.concatenate([tris(name).reshape(-1,3) for name in model.graph.nodes_geometry if name.startswith(('Tread_Rubber','Tread_RaisedRubber','Tread_TreadCut'))])
    radius=np.linalg.norm(rubber[:,1:],axis=1)
    # A chord between two tread vertices can be closer to the spin axis
    # than either endpoint. Project all three corners on the same radial
    # unit vector per facet. Its minimum also bounds any barycentric point.
    faces=rubber[:,1:].reshape(-1,3,2)
    direction=faces.mean(axis=1)
    direction/=np.linalg.norm(direction,axis=1,keepdims=True)
    inner=np.sum(faces*direction[:,None,:],axis=2).min()
    assert 0 < inner <= radius.min()+1.e-8
    radial=[float(inner)-1.e-6,float(radius.max())]
    w=float(np.max(np.abs(rubber[:,0])))
    radius3=np.hypot(radial[1],w)
    offset=2*radius3*np.sin(np.deg2rad(.125))
    assert offset<.002
    print(lod,'tyre envelope',radial,w,'angle guard',offset)
    for part in ['Body_Black','Body_Liner']:
        shell=tris(part)
        for j in range(4):
            poses={tuple(f['transforms']['Upright'+str(j)][1]):f['transforms']['Upright'+str(j)][0] for f in source}
            p=next(iter(poses.values()))
            assert all(f['transforms']['Upright'+str(j)][0]==p for f in source)
            assert all(q[0]==q[2]==0 and abs(2*np.arctan2(q[1],q[3]))<=np.pi/4 for q in poses)
            authored=len(poses)
            if j<2:
                # Add the opposite turn and inter-sample steering. Every
                # tyre point is within 0.335 m of the steering axis. At
                # most 0.25 degrees between a pose and its nearest sample
                # corresponds to less than 1.47 mm, inside the 2 mm guard.
                for q in Rotation.from_euler('y',np.arange(-45,45.01,.5)[:,None],degrees=True).as_quat():
                    poses[tuple(q)]=p
            near=shell[(shell.max(1)>=np.array(p)-.40).all(1)&(shell.min(1)<=np.array(p)+.40).all(1)]-p
            checks=[]
            failure=None
            for q in poses:
                local=Rotation.from_quat(q).inv().apply(near.reshape(-1,3)).reshape(near.shape)
                bound,hit=verify(local,radial,w)
                checks.append(bound)
                if hit is not None:
                    failure=dict(q=q,triangle=hit)
                    break
            info=dict(lod=lod,part=part,corner=j,authored=authored,poses=len(poses),checked=len(checks),faces=len(near),lower_bound_m=min(checks),angle_guard_m=offset if j<2 else 0,radial=radial,failure=failure)
            report.append(info)
            print(part,j,len(checks),round(1000*min(checks),3),'mm',bool(failure),flush=True)
(out/'liner.json').write_text(json.dumps(report,indent=2))
assert all(r['lower_bound_m']>=.002 and r['checked']==r['poses'] for r in report)
