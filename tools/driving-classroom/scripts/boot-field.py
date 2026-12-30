"""Recover the B17 trunk and bumper curvature from the full vehicle mesh.

X and Y are in the body plane. +Z points out of the tail. Fit across the
panel, never from the corners of one decimated render triangle. The trunk
lid and bumper are different stampings, separated by a steep return.
"""
import os
from pathlib import Path
import json
import numpy as np
import scipy.ndimage as nd
import trimesh
from PIL import Image
from panel_field import surface, plane

home = Path(__file__).resolve().parents[3]/'artifacts'/'driving-classroom'
out = home/'reviews'/os.getenv('ROUND','53/boot')
out.mkdir(exist_ok=True,parents=True)
pixel = .0025
width, height = 720, 408
origin = [-.9, .18]
scene = trimesh.load(home/'production/master/vehicles.glb', force='scene',process=False)
depth = surface(scene,'Body_Enamel',pixel,width,height,origin,(0,1,2),.34,.025)
y,x = np.ogrid[:height,:width]
x = np.abs((x+.5)*pixel + origin[0])
y = (y+.5)*pixel + origin[1]
valid = depth > .43
assert valid.sum()>210000

# Keep mirror symmetry at the centre line and recover the shared shape
# where only one side has a small opening or fitting.
count = valid*1. + valid[:,::-1]
depth = (depth*valid + (depth*valid)[:,::-1])/np.maximum(1.,count)
valid = count>0
nearest = nd.distance_transform_edt(~valid,return_distances=False,return_indices=True)
d = depth[tuple(nearest)]
smooth = nd.gaussian_filter(d,.91)
dy,dx = np.gradient(smooth,pixel)
slope = np.hypot(dx,dy)
facing = (slope < 2.25) & valid

def smoothstep(a,b,v):
    t = np.clip((v-a)/(b-a),0,1)
    return t*t*(3-2*t)

def apply(dx,dy,mask,radius):
    # Avoid taking a tangent from the upper lip when fitting the lower
    # wall. Discard triangles more than a few mm off the local stamping.
    weight = (mask & facing)*1.
    local,_,_ = plane(depth,weight,radius,pixel)
    fine = weight/(1+np.square((local-depth)/.006))
    _,ty,tx = plane(depth,fine,radius,pixel)
    keep = mask*(1.-smoothstep(.55,2.01,slope))
    return dx+keep*(tx-dx), dy+keep*(ty-dy)

# The shoulder just above the bumper is almost horizontal. Its actual
# normals should survive. Retain a small radius at the lamp recesses.
roll = smoothstep(.397,.504,x)
divide = .639+.177*smoothstep(.410,.585,x)
lower = (y<divide)&valid
upper = ~lower&valid
lid = upper&(x<.366+.52*(y-.91))&(y<.915)&(y>.64)
# The painted apron ends at y=.818 m. Behind the lamp the next sheet
# is 20 cm deeper. Exclude that return from the flank tangent fit.
flank = smoothstep(.455,.585,x)
base = (y<.621+.194*flank)&(y>.348)&valid
skin = upper&~lid&~base
outside = lower&~base
for mask,radius in [(base,.035),(lid,.033),(skin,.024),(outside,.017)]:
    dx,dy = apply(dx,dy,mask,radius)
# Do not round the centre into a vertical ridge. The derivative of a
# symmetric local height field vanishes at the centre of the boot lid.
fine_y,fine_x = np.gradient(nd.gaussian_filter(d,1.83),pixel)
lip = smoothstep(.58,.615,y)*(1.-smoothstep(.643,.657,y))*(1.-roll)
dy += lip*(fine_y-dy)
dx += lip*(fine_x-dx)
# Preserve a rounded shoulder across the junction with the quarter
# panel. Vary the weight across its height, not at a row boundary.
edge = np.exp(-np.square((y-.617)/.024))*(1.-flank)
fine_y,fine_x = np.gradient(nd.gaussian_filter(d,[1.05,4.5]),pixel)
dy += edge*(fine_y-dy)
dx += edge*(fine_x-dx)
dx *= smoothstep(0.,.024,x)
normal = np.sqrt(1+dx*dx+dy*dy)
field = np.stack([.5-.5*dx/normal,.5-.5*dy/normal,(d-.40)/.64],axis=2)
field = field[tuple(nearest)]
assert np.isfinite(field).all()
assert abs(field[height//2,width//2,0]-.5)<.002
scaled = 255*np.clip(field[:,width//2:],0,1)
coarse = np.rint(scaled)
fine = np.rint(128+224*(scaled-coarse))
stored = (coarse+(fine-128)/224)/255
assert np.abs(stored*255-scaled).max() < .00224
rgb = np.concatenate([coarse,fine],axis=0).astype('uint8')
file = out/'boot.png'
Image.fromarray(rgb[::-1]).save(file,compress_level=8)
report={'valid':int(valid.sum()),'pixel_m':pixel,'bytes':file.stat().st_size,'surfaces':{}}
for name,region in [('wall',base),('recess',lid),('quarter',skin),('skirt',outside)]:
    at=region&facing
    report['surfaces'][name]={'pixels':int(at.sum()),'medianZ':round(float(np.median(d[at])),5)}
(out/'profile.json').write_text(json.dumps(report,indent=2))
print(report)
