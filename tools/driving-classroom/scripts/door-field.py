"""Model-space B17 finish. Four channels encode a door's 2D normal, outer
surface depth and the local shadow in seams and on recessed hand wells.
No image from any movie frame or fixed viewpoint is used.
"""
from pathlib import Path
import os,json
import numpy as np
import trimesh
import scipy.ndimage as nd
from PIL import Image
root=Path(__file__).resolve().parents[3]/'artifacts'/'driving-classroom'
scene=trimesh.load(root/'production/master/vehicles.glb',force='scene')
pixel=.003
h,w=384,1536
start=-3.60
base=.09
out=root/'reviews'/os.getenv('ROUND','22/field')
out.mkdir(exist_ok=True,parents=True)
def side_atlas(sign):
    depth=np.zeros((h,w),np.float32)
    mat,key=scene.graph['Body_Enamel']
    tris=scene.geometry[key].copy().apply_transform(mat).triangles[:,:,[2,1,0]].copy()
    tris[:,:,2]*=sign
    # This relief map ends at the base of the greenhouse. Discard
    # the outboard mirrors and deeply inset returns of the body.
    tris=tris[(tris[:,:,2].max(1)>.669)&(tris[:,:,2].min(1)<.903)&(tris[:,:,1].min(1)<1.19)]
    tris[:,:,:2]=(tris[:,:,:2]-[start,base])/pixel-.5
    for t in tris:
        lo=np.maximum([0,0],np.ceil(t[:,:2].min(0)).astype(int))
        hi=np.minimum([w-1,h-1],np.floor(t[:,:2].max(0)).astype(int))
        if np.any(hi<lo):continue
        a,b,c=t
        u=b-a;v=c-a
        det=u[0]*v[1]-u[1]*v[0]
        if abs(det)<1.e-5:continue
        row,col=slice(lo[1],hi[1]+1),slice(lo[0],hi[0]+1)
        y,x=np.ogrid[row,col]
        r=((x-a[0])*v[1]-(y-a[1])*v[0])/det
        s=((y-a[1])*u[0]-(x-a[0])*u[1])/det
        z=a[2]+r*u[2]+s*v[2]
        region=depth[row,col]
        np.maximum(region,z,where=(r>=0)&(s>=0)&(r+s<=1),out=region)
    valid=(depth>.655)&(depth<.908)
    nearest=nd.distance_transform_edt(~valid,return_distances=False,return_indices=True)
    z=depth[tuple(nearest)]
    # Bridge thin panel gaps before fitting the low-frequency surface.
    bridged=nd.grey_closing(z,size=(6,7))
    envelope=nd.gaussian_filter(bridged,(.014/pixel,.031/pixel))
    stamp=nd.gaussian_filter(bridged,(.004/pixel,.008/pixel))
    ridge=nd.gaussian_filter(np.abs(stamp-envelope),2)
    smooth=envelope+np.minimum(.47,ridge*38)*(stamp-envelope)
    dy,dx=np.gradient(smooth,pixel)
    norm=np.sqrt(1+dx*dx+dy*dy)
    # Estimate occlusion by the raised lip and underside of the handle.
    cover=np.minimum(.022,np.maximum(0,bridged-z))
    overhead=np.maximum(0,nd.maximum_filter1d(bridged,11,axis=0,origin=-5)-z)
    recess=np.maximum(0,envelope-z)
    shade=np.minimum(.87,cover*80+np.minimum(.46,overhead*17)+recess*29)
    shade=np.maximum(shade,(~valid)*.57)
    shade=nd.gaussian_filter(shade,.7)
    assert valid.sum()>190000
    print(sign,len(tris),int(valid.sum()),round(float(shade[valid].mean()),4))
    field=np.stack([.5-.5*dx/norm,.5-.5*dy/norm,(smooth-.62)/.32,1-shade],axis=2)
    return np.clip(np.rint(field*255),0,255).astype('uint8')
data=np.concatenate([side_atlas(-1),side_atlas(1)],axis=0)
# The source is RGBA data, not artwork. Runtime decodes without premultiplication.
dest=root/'production/mobile-close/door.png'
Image.fromarray(data[::-1]).save(dest,compress_level=7)
print('Body field',dest.stat().st_size,'bytes')
(out/'status.json').write_text(json.dumps({'width':w,'height':2*h,'texel_m':pixel,'bytes':dest.stat().st_size}))
