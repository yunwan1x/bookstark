"""Align two independent game carriageways around one fitted paired landing.

The base import assumed full 10.5 m sidewalks-to-sidewalks for overlapping
centerlines at the Nan'erhuan / Susong approach. No municipal millimetre
survey is implied. Model the existing three lanes on each direction at 3.2 m
only near the constraint, and keep the two original ramp/frontage routes.
"""
import math

SETUPS = (
    # main, neighboring ramp, original toe, continuation, true ground join,
    # width seams ordered by x, signed inward lateral movement in game metres.
    ('deck-131892063-42','deck-926477775-737',(4226.6,-3935.8),'fill-512262929-1557',(4262.9,-3934.1),
     (4004.,4020.), -1.,
     ((3990.,0.),(4018.,3.15),(4045.,3.8),(4066.,4.4),(4083.,4.1),(4104.,3.72),(4125.,3.28),
      (4150.,3.23),(4184.,3.21),(4226.6,3.46),(4262.9,0.))),
    ('deck-512262931-454','deck-926477781-740',(4205.1,-3953.2),'fill-303067087-553',(4260.5,-3951.4),
     (4110.,4131.), +1.,
     ((4110.,0.),(4137.,1.95),(4154.5,3.56),(4162.,3.55),(4178.,3.33),(4205.1,3.44),(4260.5,0.))),
)

def fit_parallel_landing(transit,surface_roads):
    if surface_roads is None:return None
    roads=transit['decks'];access=transit['access']
    current={r[0]:r for r in roads}
    surface={r[1]:r for r in surface_roads if r[0]=='road' and r[4]==0}
    jobs=[]
    for key,ramp,toe,ground,join,seams,side,knots in SETUPS:
        a,b=current.get(key),surface.get(ground)
        if not a or not b or ramp not in current or key not in access:return None
        # This fit is tied to two surveyed/modelled paths and their exact
        # approaches. A new import that changes them must not half-apply it.
        if b[2:4]!=['南二环路','trunk'] or a[1:4]!=['南二环路高架','trunk',10.5]:return None
        rising=side>0
        at=0 if rising else -1
        sa,sg=tuple(a[-1][at]),tuple(b[5][-1-at])
        if sa[:2]!=toe or sa[2]!=0 or sg!=toe or tuple(b[5][-2] if at==0 else b[5][1])!=join:return
        # Only the surveyed mainline/ground seam may move. Keep all of the
        # real feeder/ramp junctions and independent frontage geometry fixed.
        band=(knots[0][0],toe[0])
        refs={tuple(p[:2]) for p in a[-1] if band[0]+.1<p[0]<=band[1]}
        if any(tuple(p[:2]) in refs for q in roads if q is not a for p in q[-1]):return
        if any(tuple(p[:2]) in refs and tuple(p[:2])!=toe for q in surface.values() for p in q[5]):return
        jobs.append((a,b,at,seams,side,knots,refs))
    if len(jobs)!=2:return
    pier_sites={(x,z) for x,z,_ in transit.get('piers',())}
    move_piers={};models=[]
    for main,ground,i,seams,side,knots,refs in jobs:
        def offset(x):
            for (a,u),(b,v) in zip(knots,knots[1:]):
                if a<=x<=b:
                    f=(x-a)/(b-a)
                    return side*(u+(v-u)*f*f*(3-2*f))
            return 0.
        def warp(p):
            x,z,*h=p;v=offset(x)
            return [x,round(z+v,3) if abs(v)>1.e-6 else z,*h]
        def fit(points):
            fit=[];lo,hi=knots[0][0],knots[-1][0]
            cuts=sorted({*seams,*(x for x,_ in knots),*(lo+6*i for i in range(1,math.ceil((hi-lo)/6)))})
            for a,b in zip(points,points[1:]):
                fit.append(warp(a));X=b[0]-a[0]
                if abs(X)<.001:continue
                tt=[((x-a[0])/X,x) for x in cuts if 1.e-4<(x-a[0])/X<1-1.e-4]
                for t,x in sorted(tt):
                    # Retain exact x for width seams and true shared endpoints.
                    fit.append(warp([x,*(round(u+(v-u)*t,3) for u,v in zip(a[1:],b[1:]))]))
            return fit+[warp(points[-1])]
        old=main[-1]
        adjusted=fit(old)
        # Give the taper and constrained portion distinct sub-way IDs so the
        # same width flows through mesh, collision support, navigation and NPCs.
        edges=[next(k for k,p in enumerate(adjusted) if p[0]==x) for x in sorted(seams,reverse=i==0)]
        chunks=[adjusted[:edges[0]+1],adjusted[edges[0]:edges[1]+1],adjusted[edges[1]:]]
        if i==0:chunks.reverse()
        main[-1]=chunks[0]
        spans=[]
        for path,w in zip(chunks,(10.5,10.05,9.6)):
            for p,q in zip(path,path[1:]):
                if max(p[0],q[0])>=knots[0][0]:spans.append((p,q,w))
        for p in old:
            tag=tuple(p[:2])
            if tag not in refs or tag not in pier_sites or not offset(p[0]):continue
            def seat(z):
                def slab(xy):
                    a,b,w=xy;dx,dz=b[0]-a[0],b[1]-a[1];d2=dx*dx+dz*dz
                    t=max(0,min(1,((p[0]-a[0])*dx+(z-a[1])*dz)/d2))
                    side=math.hypot(p[0]-a[0]-t*dx,z-a[1]-t*dz)
                    return side,a[2]+t*(b[2]-a[2]),w/2-.86*(abs(dx)+abs(dz))/math.sqrt(d2)-.14
                return min(map(slab,spans))
            def within(f):
                d,h,cap=seat(p[1]+offset(p[0])*f)
                return d<=cap
            before,after=0.,1.
            if within(0.):after=0.
            else:
                for _ in range(14):
                    mid=(before+after)/2
                    if within(mid):after=mid
                    else:before=mid
            z=round(p[1]+offset(p[0])*min(1,after+.002),3) if after else p[1]
            move_piers[tag]=[p[0],z,round(seat(z)[1],3)]
        for n,(path,width) in enumerate(zip(chunks[1:],(10.05,9.6)),1):
            key=main[0]+'00'+str(n)
            models.append(key)
            roads.append([key,main[1],main[2],width,main[4],path])
            access[key]={**access[main[0]],'width':width,'lanes':'3'}
        # The relocated toe is an internal seam, not a new junction. Only the
        # at-grade lead to the next real junction eases back to the old axis.
        p=ground[5]
        if i==0:p[-2:]=fit(p[-2:])
        else:p[:2]=fit(p[:2])
    shifted=0
    for row in transit.get('piers',()):
        new=move_piers.get(tuple(row[:2]))
        if new is not None:
            shifted+=int(row[:2]!=new[:2]);row[:]=new
    return {'sections':models,'seatAdjustments':len(move_piers),'shiftedFoundations':shifted}
