"""Independent XY triangle sweep for the first contact of each wing mirror.
For the rectilinear reference finish, a second sweep along X measures
the actual lateral clearance. No sampled support profiles are used here.
"""
import json,subprocess
from pathlib import Path
import numpy as np
import trimesh
from contact_mesh import first,root
from side_mesh import parts,pose

def take():
    return json.loads(subprocess.check_output(['node','--input-type=module','-e',"""
import {posts} from './src/courses/posts.js'
const runs=[0,1,2].map(variant=>{
  const c=posts({variant})
  const m=['gateR','gateL'].map(id=>{
    const g=c.min[id],p=c.frames[g.i],o=c.objects.find(o=>o.id===id)
    return {o,x:p.x,z:p.z,yaw:p.yaw,g}
  })
  return {m,hit:c.contact}
})
console.log(JSON.stringify(runs))
"""],cwd=Path(__file__).resolve().parents[1]))
def check():
    data=trimesh.load(root/'production/mobile-chassis-l/vehicles.glb',force='scene')
    garage=trimesh.load(root/'production/mobile-props/garage.glb',force='scene')
    pillar=parts(garage,'SparePier_',lambda tri:(np.min(tri[:,:,1],axis=1)<1.14)&(np.max(tri[:,:,1],axis=1)>.97))
    print('Fixed triangles',len(pillar))
    for index,run in enumerate(take()):
        if index==0:assert run['hit'] is None
        for j,hand in enumerate(('right','left')):
            r=run['m'][j]
            fixed=pillar+[r['o']['x'],0,r['o']['z']]
            mesh=parts(data,('Casing_'+hand+'_','Rim_'+hand+'_','Carrier_'+hand+'_','MirrorSurface_'+hand),lambda a:np.full(len(a),True))
            A=pose(mesh,r['yaw'],r['x'],r['z'])
            assert abs(r['yaw'])<1e-4
            if not index:
                # Local X clearance at the predicted frame. The closest
                # pair of points must coincide in Y and Z.
                U=np.array([[0,0,1-2*j],[0,1,0],[1,0,0]])
                d,witness=first(A@U,fixed@U,0)
                error=1000*(d-r['g']['d'])
                print(hand,'frame',r['g']['i'],'lateral gap (mm)',round(d*1000,4),'error',round(error,5),witness)
                assert abs(error)<2
            elif index==j+1:
                assert run['hit']['part']==['右外镜','左外镜'][j]
                d,witness=first(A,fixed,0)
                print(hand,'frame',r['g']['i'],'travel left (mm)',round(d*1000,4),witness)
                assert abs(d)<.002
                assert r['g']['body']>.1
if __name__=='__main__':check()
