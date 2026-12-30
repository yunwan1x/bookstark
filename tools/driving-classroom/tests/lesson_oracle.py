"""Compare emitted poses to 360 Hz numerical integration of the raw controls.
GEOS evaluates each car / wall against the full path, independently of SAT.
Reverse trace the reflected image coordinates through a spherical mirror.
"""
import json,sys,subprocess
import numpy as np
import shapely as sh
from scipy.spatial.transform import Rotation as Rot

dimensions={'b17':(1.76,4.61),'golf':(1.788,4.296)}
def rectangles(pos,heading,width,length,offset=0):
    corners=np.array([-1-1j,1-1j,1+1j,-1+1j])
    body=(width*corners.real+1j*length*corners.imag)*.5+offset*1j
    points=body*np.exp(1j*np.asarray(heading)[...,None])+np.asarray(pos)[...,None]
    return sh.polygons(np.stack([points.real,points.imag],axis=-1))

def norm(u):
    return u/np.linalg.norm(u,axis=-1,keepdims=True)

def trace(case,rows):
    see=np.isfinite(rows[:,9])
    a=rows[see]
    if not len(a):return dict(visible=0)
    side=1 if case['view']=='right' else -1
    x,z,yaw=a[:,1:4].T
    u,v,gx,gy,gz=a[:,9:14].T
    eye=np.array([-.363,1.204,-1.302])
    center=np.array([side*.956,1.057,-1.991])
    axis=Rot.from_euler('YX',[10.1*side,11.7],degrees=True).apply([0,0,1])
    normal=norm(axis+norm(eye-center))
    right=norm(np.cross([0,1,0],normal))
    if 'glass' in case:
        base=case['glass']
        normal=Rot.from_euler('y',side*base.get('mirrorYaw',0),degrees=True).apply(normal)
        right=norm(np.cross([0,1,0],normal))
        normal=Rot.from_rotvec(-right*np.deg2rad(base.get('mirrorPitch',0))).apply(normal)
    up=np.cross(normal,right)
    origin=center-1.09*normal
    tangent=((u-.5)*.193)[:,None]*right+((.5-v)*.115)[:,None]*up
    point=origin+tangent+np.sqrt(1.09**2-np.sum(tangent**2,axis=1))[:,None]*normal
    incoming=norm(point-eye)
    n=norm(point-origin)
    ray=incoming-2*(incoming*n).sum(axis=1)[:,None]*n
    expected=(gx+gz*1j-x-z*1j)*np.exp(-1j*yaw)
    local=np.stack([expected.real,gy,expected.imag],axis=-1)
    if 'crest' in case:
        pitch,alt=np.asarray(case['crest'])[see,:2].T
        local[:,1]-=alt
        local=Rot.from_euler('x',-pitch[:,None]).apply(local)
    delta=local-point
    error=np.linalg.norm(np.cross(ray,delta),axis=1)
    assert np.min((ray*delta).sum(axis=1))>0 and max(error)<.00001
    pref=case.get('preferred')
    return dict(visible=len(a),max_mm=float(max(error)*1000),
                selected_uv=rows[pref,9:11].tolist() if pref is not None and pref<len(rows) and see[pref] else None)

def crest(case):
    # Independent path: parameterise using *horizontal* axle position.
    # Invert length by dense quadrature. Intersect the offset grade with
    # a circle centred on the other axle, then recover the chassis.
    values=np.asarray(case['frames'],dtype=float)
    reported=np.asarray(case['crest'],dtype=float)
    base=case['start']['z']
    car=case['car']
    g=.135; R=29; r=car['radius']
    cos=1/np.hypot(1,g)
    stop=(R+r)*g*cos
    def y(z):
        a=z.clip(0,stop)
        return np.sqrt((R+r)**2-a**2)-R-np.maximum(0,z-stop)*g
    grid=np.linspace(-20,20,200001)
    length=np.r_[0,np.cumsum(np.hypot(np.diff(grid),np.diff(y(grid))))]
    length-=length[100000]
    at=np.asarray(case['controls'])[::12,0]
    rear=np.interp(base-at,length,grid)
    l,u=rear-3, rear-2
    for _ in range(44):
        mid=(l+u)/2
        forward=np.hypot(rear-mid,y(rear)-y(mid))>car['wb']
        l,u=np.where(forward,mid,l),np.where(forward,u,mid)
    front=(l+u)/2
    pitch=np.arctan2(y(front)-y(rear),rear-front)
    z=rear-r*np.sin(pitch)
    alt=y(rear)-r*np.cos(pitch)
    centreError=np.hypot(values[:,2]-z,reported[:,1]-alt).max()
    tiltError=abs(pitch-reported[:,0]).max()
    feetError=0; travel=0
    for j,ax in enumerate([front,rear]):
        sl=ax.clip(0,stop)/(R+r)
        feetError=max(feetError,abs(reported[:,2+2*j]-(y(ax)-r*np.sqrt(1-sl**2))).max(),
                       abs(reported[:,3+2*j]-(ax-r*sl)).max())
        s=np.interp(ax,grid,length)
        travel=max(travel,abs(values[:,5+j*2:7+j*2]*r-(s-s[0])[:,None]).max())
    assert max(centreError,tiltError,feetError,travel)<1e-6
    bumper=z-(car['wb']+car['front'])*np.cos(pitch)
    measured={}
    for obj in case['objects']:
        k=obj['id']
        if k not in case['min']:continue
        d=bumper-obj['z']-.5*obj['l']
        assert abs(d.min()-case['min'][k]['d'])<1e-6
        measured[k]=[round(float(d.min())*1000,4),int(d.argmin())]
    return dict(id=case['course'],variant=case['variant'],samples=len(at),
        position_mm=float(centreError*1000),angle_rad=float(tiltError),tyres_mm=float(feetError*1000),
        roll_mm=float(travel*1000),minima_mm_frame=measured,mirror=trace(case,values))

def check(case):
    if 'crest' in case:return crest(case)
    data=np.asarray(case['frames'],dtype=float)
    car=case['car']
    s,x,z,yaw,rack=data[:,:5].T
    at,control=np.asarray(case.pop('controls')).T
    extra={}
    if case['course']=='merge':
        from highway_oracle import reenact
        err,ang,roll,extra=reenact(case,data,control)
    else:
        # Integrate by signed distance. End just before the first contact
        # sample when it has been clipped inside a step by the application.
        ds=np.diff(at)
        k=np.tan(np.radians(control)/car['ratio'])/car['wb']
        curvature=(k[1:]+k[:-1])/2
        heading=case['start']['yaw']+np.r_[0,np.cumsum(curvature*ds)]
        xy0=case['start']['x']+case['start']['z']*1j
        xy=xy0+np.r_[0,np.cumsum(-1j*ds*np.exp(1j*(heading[1:]+heading[:-1])*.5))]
        # The last frame holds a conservative interpolated contact pose.
        use=slice(None,-1 if case['contact'] else None)
        def error(values,actual,scale=1):
            return float(scale*np.max(abs((values[::12]-actual)[use])))
        err=error(xy,x+1j*z,1000)
        ang=error(heading,yaw)
        speed=[]
        for side in [-1,1]:
            speed.append(np.hypot(1-side*curvature*car['tf']/2,car['wb']*curvature))
        for side in [-1,1]:
            speed.append(1-side*curvature*car['tr']/2)
        roll=max(error(np.r_[0,np.cumsum(-ds*v)],data[:,5+j]*car['radius'],1000) for j,v in enumerate(speed))
        assert err<.20 and ang<.000035 and roll<.2,(err,ang,roll)
    pos=x+1j*z
    width=car['width'];length=car['wb']+car['front']+car['rear']
    body=rectangles(pos,yaw,width,length,car['rear']-length/2)
    minima={};worst=0;nearest={}
    for o in case['objects']:
        key=o['id']
        if key not in case['min'] or o.get('kind') in ('mirror','pier') or o.get('profile')=='garage':continue
        if 'car' in o:w,l=dimensions[o['car']]
        else:w,l=o['w'],o['l']
        if key in case['moving']:
            ox,oz,theta=np.asarray(case['moving'][key]).T
        else:ox,oz,theta=o['x'],o['z'],o.get('yaw',0)
        obj=rectangles(ox+1j*oz,theta,w,l)
        if o.get('kind')=='stop':
            r=car.get('unloaded',car['radius'])
            chord=2*np.sqrt(r*r-max(0,car['radius']-o['h'])**2)
            wheels=[]
            for j in range(4):
                track=car['tf' if j<2 else 'tr']
                local=(j%2-.5)*track-1j*(car['wb'] if j<2 else 0)
                wheel=rectangles(pos+local*np.exp(1j*yaw),yaw+(data[:,14+j] if j<2 else 0),car['tire'],chord)
                wheels.append(sh.distance(wheel,obj))
            dist=np.min(wheels,axis=0) if 'wheel' not in o else wheels[o['wheel']]
            nearest[key]=[[round(float(d.min())*1000,6),int(d.argmin())] for d in wheels]
            g=case['min'][key]
            assert abs(wheels[g['wheel']][g['i']]-dist.min())<1e-7
        else:
            dist=sh.distance(body,obj)
        actual=case['min'][key]
        worst=max(worst,abs(dist.min()-max(0,actual['d'])),abs(dist[actual['i']]-dist.min()))
        minima[key]=[round(float(dist.min())*1000,5),int(np.argmin(dist))]
    assert worst<.000001,(case['course'],worst,minima)
    optic=trace(case,data) if case['view'] in ('right','left') else None
    return dict(id=case['course'],variant=case['variant'],samples=len(s),position_mm=err,angle_rad=ang,
       roll_mm=roll,clearance_error_mm=float(worst*1000),minima_mm_frame=minima,wheels_mm_frame=nearest,mirror=optic,contact=case['contact'],**extra)
if __name__=='__main__':
    cases=json.loads(subprocess.check_output(['node','tests/lesson-oracle.mjs',sys.argv[1]]))
    print(json.dumps([check(case) for case in cases],ensure_ascii=False,indent=2))
