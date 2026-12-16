"""Convert 3 attributed glTF assets into indexed geometry in vehicle space.
Inputs are the original Sketchfab downloads named on the source cards.
Usage: python3 mods/rebuild.py su7.glb golf.glb sentra.glb
Needs numpy and Node with meshoptimizer 0.25.0. The simplification error is
specified in metres, after scaling to the physical dimensions of each car.
"""
from glb import meshes
import sys,struct,numpy as np,subprocess
from pathlib import Path

def convert(car,path,ratio,err):
    positions=[];kinds=[];indices=[];N=0
    for i,name,mat,v,idx in meshes(path):
        if car=='su7':
            if i<17 or 33<=i<=37 or i in [26,41]:continue
            v=(v*100+[0,.05974,.00649])*[-1,1,-1]
            tag={4:1,5:15,6:5 if i==40 else 3,7:2,8:3,9:7,11:6}[mat]
            # Body mesh, excluding tips of the mirrors.
            v/=np.array([1.962,1.453,.04984936*100])
        elif car=='golf':
            if i in [5,6,7,8,24,25,28,30,31,32,39,40,41]:continue
            v=(v+[2.591655,.002064,2.03711])/[6.36,5.184734,15.29232]
            tag={2:10,14:5,6:1,18:4,10:3,9:3,5:3,8:2,15:5,11:11,17:15}[mat]
        else:
            if (92<=i<=103) or 105<=i<=117 or mat==5 or i in [144,145]:continue
            v=v[:,[2,1,0]]/[-1.78,1.4685,4.591]
            tag=[11,3,1,7,6,11,5,2][mat]
        positions.append(v); kinds.append(np.full(len(v),tag));indices.append(idx+N);N+=len(v)
    v=np.vstack(positions);k=np.concatenate(kinds)
    v[:,2]=np.clip(v[:,2],-.5,.5)
    v[:,1]=np.clip(v[:,1],0,1)
    # Merge coincident vertices across body panels before reducing triangles.
    # Matching material islands share one coordinate. Lock open silhouettes
    # such as window rubbers and wheel arches, including at the finest LOD.
    whole=np.column_stack((np.round(v*30000),k)).astype('<i2')
    encoded,ind=np.unique(whole,axis=0,return_inverse=True)
    faces=ind.ravel()[np.vstack(indices)]
    dim={'golf':(1.788,1.471,4.296),'b17':(1.760,1.495,4.610),'su7':(1.963,1.440,4.997)}[car]
    xyz=encoded[:,:3]*dim/3e4
    send=struct.pack('<II',len(encoded),len(faces))+xyz.astype('<f4').tobytes()+faces.astype('<u4').tobytes()
    dst=subprocess.check_output(['node',Path(__file__).with_name('compact.cjs'),str(ratio),str(err)],input=send)
    ids,f=np.unique(np.frombuffer(dst,dtype='<u4'),return_inverse=True)
    f=f.reshape(-1,3)
    compact=encoded[ids]
    assert len(ids)<65535 and f.max()<len(ids)
    assert np.all(np.ptp(compact[:,3][f],axis=1)==0)
    data=struct.pack('<II',len(ids),len(f))+compact.tobytes()+f.astype('<u2').tobytes()
    Path(__file__).with_name(car+'.bin').write_bytes(data)

if __name__=='__main__':
    for spec,path in zip([('su7',.67,.004),('golf',.23,.005),('b17',.24,.005)],sys.argv[1:]):
        car,ratio,error=spec
        convert(car,path,ratio,error)
