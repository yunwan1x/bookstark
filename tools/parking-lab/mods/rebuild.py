"""Convert 3 attributed glTF assets into indexed geometry in vehicle space.
Inputs are the original Sketchfab downloads named on the source cards.
Usage: python3 mods/rebuild.py su7.glb golf.glb sentra.glb
Needs numpy and fast-simplification. This leaves the source data untouched.
"""
import sys,struct,numpy as np, fast_simplification as fs
from glb import meshes
from pathlib import Path
def convert(car,path):
    positions=[];kinds=[];indices=[];N=0
    for i,name,mat,v,idx in meshes(path):
        if car=='su7':
            if i<17 or 33<=i<=37 or i in [26,41]:continue
            v=(v*100+[0,.05974,.00649])*[-1,1,-1]
            tag={4:1,5:15,6:5 if i==40 else 3,7:2,8:3,9:7,11:6}[mat]
            # Body mesh, excluding tips of the mirrors.
            v/=np.array([1.962,1.453,.04984936*100])
            ratio=.68
        elif car=='golf':
            if i in [5,6,7,8,24,25,28,30,31,32,39,40,41]:continue
            v=(v+[2.591655,.002064,2.03711])/[6.36,5.184734,15.29232]
            tag={2:10,14:5,6:1,18:4,10:3,9:3,5:3,8:2,15:5,11:11,17:15}[mat]
            ratio=.19
        else:
            if (92<=i<=103) or 105<=i<=117 or mat==5 or i in [144,145]:continue
            v=v[:,[2,1,0]]/[-1.78,1.4685,4.591]
            tag=[11,3,1,7,6,11,5,2][mat]
            ratio=.20
        # Collapse duplicates within a material island before quadric decimation.
        v,ind=np.unique(v.round(6),axis=0,return_inverse=True);idx=ind.reshape(-1)[idx]
        if len(idx)>100:
            v,idx=fs.simplify(v,np.ascontiguousarray(idx,dtype='int32'),target_count=max(65,int(ratio*len(idx))),agg=5)
        if not len(v) or not len(idx):continue
        positions.append(v); kinds.append(np.full(len(v),tag));indices.append(idx+N);N+=len(v)
    v=np.vstack(positions); k=np.concatenate(kinds);f=np.vstack(indices)
    print(car,N,len(f),v.min(0),v.max(0),flush=True)
    assert N<65535 and f.max()<N
    v[:,2]=np.clip(v[:,2],-.5,.5)
    v[:,1]=np.clip(v[:,1],0,1)
    encoded=np.column_stack((np.round(v*30000),k)).astype('<i2')
    data=struct.pack('<II',N,len(f))+encoded.tobytes()+f.astype('<u2').tobytes()
    Path(__file__).with_name(car+'.bin').write_bytes(data)
for car,path in zip(['su7','golf','b17'],sys.argv[1:]):
    convert(car,path)
