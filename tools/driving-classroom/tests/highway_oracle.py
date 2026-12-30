"""Solve the ramp exercise independently of the browser integrator.
Integrate in the rear axle frame, with SciPy's adaptive 8th order method.
The browser advances the CG in fixed steps. Check the complete histories.
"""
import numpy as np
from scipy.integrate import solve_ivp

def reenact(case,data,sampled_control):
    p=case['car']
    wb,radius=p['wb'],p['radius']
    a=1.10
    b=wb-a
    mass,inertia=1340,2270
    start=case['start']
    t0=case['events']['turn']/30
    width=5.8
    stop=len(data)-int(case['contact'] is not None)
    controls_at=np.arange(len(sampled_control))/360
    u0,cruise=60/3.6,75/3.6
    def phase(t):
        q=np.clip((t-t0)/width,0.,1.)
        return np.where(q<.5,1.,-1.)*np.sin(q*2*np.pi)**2
    # Obtain amplitude only. Timing and speed law are specified separately.
    basis=phase(controls_at)
    peak=sampled_control@basis/(basis@basis)
    assert np.max(abs(peak*basis-sampled_control))<1e-9
    def u(t):
        return u0+(cruise-u0)*np.sin(np.minimum(t/4,1)*np.pi/2)**2
    def flow(t,y):
        x,z,psi,beta,omega=y[:5]
        speed=u(t)
        dv=(cruise-u0)*np.pi/8*np.sin(t*np.pi/4) if t<4 else 0.
        turn=np.deg2rad(peak*phase(t)/p['ratio'])
        front=turn-beta-a*omega/speed
        rear=-beta+b*omega/speed
        lift,follow=80000*front,88000*rear
        beta_dot=(lift+follow)/(mass*speed)-omega-dv/speed*beta
        yaw_acc=(a*lift-b*follow)/inertia
        lateral=speed*beta-b*omega
        # Complex velocity at the rear axle in world coordinates
        vel=complex(lateral,-speed)*np.exp(1j*psi)
        k=np.tan(turn)/wb
        distances=[]
        for i in range(4):
            xx=(i%2-.5)*(p['tf'] if i<2 else p['tr'])
            steer=np.arctan(k*wb/(1-k*xx)) if i<2 else 0.
            velocity=complex(speed-xx*omega,speed*beta+(a if i<2 else -b)*omega)
            distances.append(-np.real(velocity*np.exp(-1j*steer)))
        return [vel.real,vel.imag,omega,beta_dot,yaw_acc,abs(vel),*distances]
    times=np.arange(stop)/30.
    state=solve_ivp(flow,[0,times[-1]],[start['x'],start['z'],start['yaw']]+[0]*7,method='DOP853',
                    t_eval=times,rtol=4e-11,atol=2e-12,max_step=.085)
    assert state.success
    x,z,psi,beta,omega,distance=state.y[:6]
    actual=data[:stop]
    err=1000*float(np.max(np.hypot(actual[:,1]-x,actual[:,2]-z)))
    heading=float(np.max(abs(psi-actual[:,3])))
    roll=1000*float(np.max(abs(state.y[6:].T-actual[:,5:9]*radius)))
    ds=1000*float(np.max(abs(distance-actual[:,0])))
    speed=u(times)
    slip_f=peak*phase(times)*np.pi/(180*p['ratio'])-beta-a*omega/speed
    slip_r=-beta+b*omega/speed
    slip=float(np.rad2deg(np.max(abs(np.r_[slip_f,slip_r]))))
    accel=float(np.max(abs(80000*slip_f+88000*slip_r))/mass)
    assert ds<.02 and err<.02 and heading<2e-6 and roll<.02,(ds,err,heading,roll)
    assert slip<1 and accel<1.6,(slip,accel)
    # Independent expression for the actors' positions relative to the road.
    for key,sz,v in [('lead',62.96,98),('trailing',122.4,80)]:
        seen=np.asarray(case['moving'][key])[:stop]
        assert np.allclose(seen[:,2],0) and np.allclose(seen[:,0],0)
        assert np.max(abs(seen[:,1]-(start['z']+sz-times*v/3.6)))<1e-8
    return err,heading,roll,dict(method='DOP853',travel_mm=ds,sideslip_deg=slip,lateral_acceleration_m_s2=accel,
                                  peak_steering_deg=float(peak))
