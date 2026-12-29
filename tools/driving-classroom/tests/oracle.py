"""Independent double precision reconstruction, errors in mm and radians.
Start, travelled distance, obstacle layout and comparison values from the player.
Use numerical quadrature, GEOS polygon distances and vector ray tracing.
"""
import json, subprocess, math
import numpy as np
from scipy.integrate import cumulative_trapezoid
import shapely as sh
from scipy.spatial.transform import Rotation as R

cases=json.loads(subprocess.check_output(['node','tests/oracle.mjs']))
cars={'b17':(1.76,4.61),'golf':(1.788,4.296)}

def rectangles(x,z,yaw,width,length,offset=0):
    r=np.array([[-width/2,-length/2],[width/2,-length/2],[width/2,length/2],[-width/2,length/2]])
    r[:,1]+=offset
    pts=(r[:,0]+1j*r[:,1])*np.exp(1j*np.asarray(yaw)[...,None])+np.asarray(x+1j*z)[...,None]
    return sh.polygons(np.stack([pts.real,pts.imag],axis=-1))

def norm(v):return v/np.linalg.norm(v,axis=-1,keepdims=True)
def optical(values):
    # Reconstruct the physical spherical point and trace an eye ray to the
    # floor. No Three.js matrices or iterative solver are used.
    rows=values[np.isfinite(values[:,9])]
    _,x,z,yaw,_,_,_,_,_,u,v=rows.T
    eye=np.array([-.363,1.204,-1.302])
    center=np.array([.956,1.057,-1.991])
    optical_axis=R.from_euler('YX',[10.1,11.7],degrees=True).apply([0,0,1])
    normal=norm(optical_axis+norm(eye-center))
    right=norm(np.cross([0,1,0],normal));up=np.cross(normal,right)
    origin=center-1.09*normal
    tangent=((u-.5)*.193)[:,None]*right+((.5-v)*.115)[:,None]*up
    points=origin+tangent+np.sqrt(1.09**2-np.sum(tangent**2,axis=1))[:,None]*normal
    incoming=norm(points-eye)
    surface=norm(points-origin)
    reflected=incoming-2*(incoming*surface).sum(axis=1)[:,None]*surface
    floor=points+reflected*((.003-points[:,1])/reflected[:,1])[:,None]
    target=x+z*1j+(floor[:,0]+floor[:,2]*1j)*np.exp(1j*yaw)
    errors=abs(target-(1.27+.1j))
    assert np.max(errors)<.00001
    return dict(visible=len(rows),max_mm=float(np.max(errors)*1000))

def certify(case):
    f=np.asarray(case['frames'],dtype=float)
    s,x,z,yaw,rack=f[:,:5].T
    start=case['start']
    sign=-1
    radius=4.02
    wb=2.7
    peak=math.atan(wb/radius)
    arm=np.linspace(0,1,45001)
    curve=np.tan(peak*arm**2*(3-2*arm))/wb
    length=2*1.12+(math.pi/2-2*1.12*np.trapezoid(curve,arm))*radius
    meters=np.linspace(0,s.max(),120001)
    d=meters-(1.92+case['configuration'].get('shift',0))
    phase=np.clip(np.minimum(d,length-d)/1.12,0,1)
    k=np.tan(peak*phase**2*(3-2*phase))/wb
    integrate=lambda values:cumulative_trapezoid(values,meters,initial=0)
    sample=lambda values:np.interp(s,meters,values)
    heading=start['yaw']+sign*integrate(k)
    centre=(start['x']+1j*start['z'])+sign*integrate(-1j*np.exp(1j*heading))
    xy_mm=1000*np.max(abs(sample(centre)-(x+z*1j)))
    ang=np.max(abs(sample(heading)-yaw))
    error_roll=[]
    for side,col in [(-1,5),(1,6)]:
        r=1-side*.77*k
        for j,q in [(col,np.hypot(r,wb*k)),(col+2,r)]:
            error_roll.append(float(1000*np.max(abs(sample(integrate(q))-.313*f[:,j]))))
    assert xy_mm<.10 and ang<.00002 and max(error_roll)<.1,(xy_mm,ang,error_roll)
    hull=rectangles(x,z,yaw,1.76,4.61,-1.29)
    err=0;minima={}
    for o in case['objects']:
        # Rounded stop/tread and external mirrors have their own raw-mesh oracle.
        if o.get('kind') in ('stop','mirror'):continue
        w,l=cars[o['car']] if 'car' in o else (o['w'],o['l'])
        obj=rectangles(o['x'],o['z'],o.get('yaw',0),w,l)
        dist=sh.distance(hull,obj)
        g=case['min'][o['id']]
        err=max(err,abs(g['d']-dist.min()),abs(dist[g['i']]-dist.min()))
        minima[o['id']]=[round(1000*float(dist.min()),5),int(np.argmin(dist))]
    assert err<1e-7,err
    return dict(config=case['configuration'],contact=case['contact'],position_mm=xy_mm,angle_rad=ang,
        wheel_mm=error_roll,clearance_error_mm=float(err*1000),nearest_mm_frame=minima,mirror=optical(f))
print(json.dumps([certify(case) for case in cases],ensure_ascii=False,indent=2))
