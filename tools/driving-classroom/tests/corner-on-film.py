"""Compare the actual white edges on the film with the recorded 3-D
projection. Solve the image of two neighbouring paint edges independently
by minimizing the optical path, then measure the edge gradients in pixels.
Only use this test where the two arms are free from the pillar silhouette.
"""
import sys, subprocess, json
from pathlib import Path
import numpy as np
import cv2
from scipy.optimize import root
from scipy.ndimage import map_coordinates
cv2.setNumThreads(1)
base=Path(__file__).resolve().parents[3]/'artifacts/driving-classroom'
production=base/'production'
folder=base/'reviews'/sys.argv[1]
folder.mkdir(exist_ok=True,parents=True)
record=json.loads((production/'bay-cabin-f/frames.json').read_text())
def unit(v): return v/np.linalg.norm(v)
mirror=record['glass']['right']
eye=np.array(mirror['eye'])
center=np.array(mirror['center'])
normal=np.array(mirror['normal'])
radius=mirror['r']
forward=unit(center-eye)
right=unit(np.cross(forward,[0,1,0]))
up=unit(np.cross(right,forward))
basis=np.column_stack((mirror['tangent'],mirror['up']))
size=np.array([1920,1080])
def point(f,x,z,y=.002):
    c,s=np.cos(f['yaw']),np.sin(f['yaw'])
    target=np.array([c*(x-f['x'])+s*(z-f['z']),y,-s*(x-f['x'])+c*(z-f['z'])])
    def surface(a):
        return center+normal*(np.sqrt(radius**2-np.dot(a,a))-radius)+basis@a
    def gradient(a):
        q=surface(a)
        gradient=basis-np.outer(normal,a)/np.sqrt(radius**2-np.dot(a,a))
        return gradient.T@(unit(q-eye)+unit(q-target))
    result=root(gradient,np.zeros(2))
    assert np.linalg.norm(gradient(result.x))<1e-7
    ray=surface(result.x)-eye
    focal=size[1]*.5/np.tan(np.deg2rad(f['cameras']['right']['fov'])*.5)
    return size*.5+np.array([ray@right,-ray@up])*focal/(ray@forward)

def edge(im,points,side):
    # At an ideal T the correct local contour must have paint on the
    # vehicle side of the bay and concrete on the other. Work in the
    # image of the two strokes, without assuming parallel perspective.
    p=np.array(points)
    tangent=unit(p[-1]-p[0])
    perpendicular=np.array([-tangent[1],tangent[0]])
    if perpendicular@(side-p[0])<0:perpendicular*=-1
    offsets=np.arange(-10,10.01,.2)
    sample=p[:,None,:]+offsets[None,:,None]*perpendicular-.5
    values=map_coordinates(im,sample[:,:,::-1].transpose(2,0,1),order=1,mode='nearest')
    contrast=np.median(values[:,-12:],axis=1)-np.median(values[:,:12],axis=1)
    # Estimate the line at half contrast. Favour subpixel interpolation
    # over a single brightest pixel, which can be a pinhole in worn paint.
    gradients=np.maximum(0,values[:,3:]-values[:,:-3])
    midpoint=.5*(offsets[3:]+offsets[:-3])
    hit=(gradients@midpoint)/np.maximum(gradients.sum(axis=1),1e-6)
    good=contrast>27
    if good.sum()<6: raise ValueError('Not enough visible edge samples '+str(np.round(contrast,1)))
    shifts=hit[good]
    return perpendicular,float(np.median(shifts)),float(np.median(contrast[good])),len(shifts)
def measure(im,i):
    f=record['frames'][i]
    reference=np.asarray(f['vis']['right']['crop'])*size
    origin=point(f,1.27,.1)
    official=point(f,1.27,.1,.003)
    distances=np.linspace(.055,.19,14)
    long=[point(f,1.27,.1+d) for d in distances]
    short=[point(f,1.27-d,.1) for d in distances]
    a,da,ca,na=edge(im,long,point(f,1.30,.19))
    b,db,cb,nb=edge(im,short,point(f,1.18,.06))
    detected=origin+np.linalg.solve(np.stack([a,b]),[da,db])
    return dict(i=i,recorded=reference.tolist(),measured=detected.tolist(),both=[na,nb],contrast=[ca,cb],
        solver_px=float(np.linalg.norm(official-reference)),error_px=float(np.linalg.norm(detected-reference)),
        edge_shift_px=[da,db])
def inspect():
    if len(sys.argv)<3:
        for i in [386,400,410,419]:
            image=production/'bay-cabin-f/final'/('film-%04d.png'%i)
            yield i,cv2.imread(str(image),cv2.IMREAD_GRAYSCALE)
        return
    name=sys.argv[2]
    desc=json.loads((production/(name+'.media.json')).read_text())
    for i in range(386,435):
        assert desc['first']<=i<=desc['last']
    low=386-desc['first']
    cmd=['ffmpeg','-nostdin','-v','error','-threads','1','-i',str(production/desc['file']),
         '-filter_threads','1','-vf',"select='between(n,%d,%d)'"%(low,low+48),'-fps_mode','passthrough',
         '-pix_fmt','gray','-threads','1','-f','rawvideo','-']
    with subprocess.Popen(cmd,stdout=subprocess.PIPE) as p:
        for i in range(386,435):
            buf=p.stdout.read(1080*1920)
            yield i,np.frombuffer(buf,dtype=np.uint8).reshape(1080,1920)
        assert not p.stdout.read(1)
        assert p.wait()==0
out=[]
for i,img in inspect():
    row=measure(img.astype(np.float32),i)
    out.append(row)
    if i in [386,400,410,419,434]:print(i,'shift',np.round(row['edge_shift_px'],3),'error',round(row['error_px'],3),'contrast',np.round(row['contrast']))
(folder/'edges.json').write_text(json.dumps(out,indent=2))
xy=np.array([r['measured'] for r in out])
err=np.array([r['error_px'] for r in out])
print(len(out),'frames max',max(err),'median',np.median(err),'motion',xy[-1]-xy[0])
assert max(r['solver_px'] for r in out)<.01
# A close-up shows a 2-3 pixel AA fringe. The event uses a marker radius
# of 31.5 pixels at source size. Errors over 5 pixels require a resurvey.
assert max(err)<5
assert np.all(np.diff(xy[:,0])<0) and np.all(np.diff(xy[:,1])>0)
