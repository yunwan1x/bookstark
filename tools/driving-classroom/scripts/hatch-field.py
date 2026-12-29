"""Derive a rear panel normal field from the actual hatchback body in metres.
Use the high detail mesh for the fit. No camera or view-dependent input.
"""
from pathlib import Path
import os, json
import numpy as np
import trimesh
import scipy.ndimage as nd
from PIL import Image
root=Path(__file__).resolve().parents[3]/'artifacts'/'driving-classroom'
scene=trimesh.load(root/'production/mobile-close/vehicles.glb',force='scene')
n=512
width=.944
base=.182
pixel=width/n
depth=np.full((n,n),-1.)
material=np.zeros((n,n),np.uint8)
for number,name in enumerate(['Golf_Enamel','Golf_Tail','Golf_Grille','Golf_Chrome'],1):
    mat,key=scene.graph[name]
    tris=scene.geometry[key].copy().apply_transform(mat).triangles.copy()
    tris=tris[(tris[:,:,2].max(1)>.30)&(tris[:,:,0].max(1)>0)]
    tris[:,:,:2]=(tris[:,:,:2]-[0,base])/pixel-.5
    for t in tris:
        lo=np.maximum(0,np.ceil(t[:,:2].min(0)).astype(int))
        hi=np.minimum(n-1,np.floor(t[:,:2].max(0)).astype(int))
        if np.any(hi<lo):continue
        a,b,c=t
        u=b-a;v=c-a
        det=u[0]*v[1]-u[1]*v[0]
        if abs(det)<1.e-5:continue
        y,x=np.ogrid[lo[1]:hi[1]+1,lo[0]:hi[0]+1]
        r=((x-a[0])*v[1]-(y-a[1])*v[0])/det
        s=((y-a[1])*u[0]-(x-a[0])*u[1])/det
        z=a[2]+r*u[2]+s*v[2]
        keep=(r>=0)&(s>=0)&(r+s<=1)&(z>depth[y,x])
        k=(y+0*x)[keep],(x+0*y)[keep]
        depth[k]=z[keep]
        material[k]=number
# Reconstruct the envelope across a panel seam before differentiation.
# Otherwise submillimetre trim gaps turn into rows of dents in the coat.
valid=depth>.30
nearest=nd.distance_transform_edt(~valid,return_distances=False,return_indices=True)
z=depth[tuple(nearest)]
mask=(material==1)|(material==2)
envelope=nd.grey_closing(z,size=(6,8))
z=np.where(mask,np.maximum(z,envelope-.0015),envelope)
sigma=(.013/pixel,.026/pixel)
smoothed=nd.gaussian_filter(z,sigma=sigma)
dy,dx=np.gradient(smoothed,pixel)
# Pack tangent-plane normal x,y and depth. The runtime retains authored
# normals on return lips, bolt holes, and the ends of the rear bumper.
norm=np.sqrt(1+dx*dx+dy*dy)
field=np.stack([.5-.5*dx/norm,.5-.5*dy/norm,(smoothed-.28)/.58],axis=2)
png=np.clip(np.rint(field*255),0,255).astype('uint8')
dest=root/'production/mobile-close/hatch.png'
Image.fromarray(png[::-1]).save(dest,compress_level=9)
print('Field',dest.stat().st_size,int(valid.sum()),'valid samples')
out=root/'reviews'/os.getenv('ROUND','12/closer')
out.mkdir(exist_ok=True,parents=True)
values=[]
for h in np.arange(.38,.995,.01):
    row=int((h-base)/pixel)
    values.append({'height':round(h,3),'section':[[round(j*pixel,3),int(material[row,j]),round(float(depth[row,j]),4),round(float(dx[row,j]),3),round(float(dy[row,j]),3)] for j in range(0,n,10)]})
(out/'cross-sections.json').write_text(json.dumps(values))
