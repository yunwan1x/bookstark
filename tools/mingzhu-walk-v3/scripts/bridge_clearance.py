"""Separate independently mapped crossing road decks in the simulated vertical profile.

The OSM layer here is ordinal, not a surveyed height. The original importer
tapers each approach from ground but never considered neighbouring spans.
Resolve clearance only around independent crossings (including the width
of both structures). Heights stay shared at actual joins and zero at ramps'
ground anchors. Mesh, railings, collision, camera, navigation, traffic and
signs all consume the same packed vertices. No runtime collision bypass.
"""
from collections import defaultdict
import heapq
import math

SLAB = 1.03  # deepest rendered infill road girder, metres below the running surface
HEADROOM = 4.50  # game design clearance, not a posted/OEM measurement
MARGIN = .30  # width, terrain interpolation and output rounding tolerance
DIST = SLAB + HEADROOM + MARGIN
CELL = 64


def _align_portal_approaches(data, roads):
    """Two mapped grade crossings are beside tunnel mouths. Keep their signed
    tunnel profiles untouched. At Rongcheng both ends are too short: split
    an actual collinear 206 m same-direction approach, not a floating road."""
    decks={r[0]:r for r in data['decks']}
    road=next((r for r in roads if r[0]=='road' and r[1]=='rim-1184083593-4921'),None)
    before={}
    def grade(deck, run, slope, crest):
        pts=deck[-1]
        for j,p in enumerate(pts):
            if j:run+=math.dist(p[:2],pts[j-1][:2])
            if p[2]>=crest-.02:break
            old=tuple(p);new=round(max(p[2],min(crest,run*slope)),2)
            if new!=p[2]:p[2]=new;before[old]=p
    r=decks.get('deck-x1184083592-212');t=decks.get('deck-x1184057648-203')
    if road is not None and r and t and len(road[5])==2 and road[3:5]==['primary_link',0] and r[-1][0]==[-4218.1,-89.6,0] and road[5][-1]==r[-1][0][:2]:
        a,old=road[5];n=math.dist(a,old)
        # Verify topology: no other way enters the portion of road being split.
        occupied=any((other[1]!=road[1] and other[0]=='road' and other[4]==0 and
                      any(p[:2]==old for p in other[5])) for other in roads)
        if n>155 and not occupied:
            def sample(d):return [round(old[k]+(a[k]-old[k])*d/n,3) for k in (0,1)]
            run=60.;ramp=[[ *sample(back),round((run-back)*.075,2)] for back in [60,48,36,24,12]]
            # The first genuine surface arrival remains exactly connected to the
            # same two way IDs. The old join becomes a point on the graded deck.
            grade(r,run,.075,7.5)
            road[5][-1]=ramp[0][:2];r[-1][:0]=ramp
    r=decks.get('deck-1281213455-1085')
    if r and 'deck-x1582402515-323' in decks and r[-1][0]==[-8048.9,-18205.0,0]:
        # Tan'gang already has a 57 m bridge approach. No new road, shifted
        # zero, moved connection or tunnel wall needed.
        grade(r,0.,.100,7.5)
    return before

def separate_road_decks(data,surface_roads=None):
    before=_align_portal_approaches(data,surface_roads or ())
    changes=_separate(data,surface_roads)
    for old,p in before.items():
        if old[2]!=p[2]:changes[old]=p[2]
    return changes

def _separate(data, surface_roads=None, refined=None):
    graph = defaultdict(dict)
    points, ids, roads, spans, grid, marks = [], {}, [], [], defaultdict(list), []
    def vertex(p):
        k = tuple(p)
        if k not in ids:
            ids[k] = len(points)
            points.append(k)
        return ids[k]
    for key, name, kind, width, layer, xyz in data['decks']:
        ref = [vertex(p) for p in xyz]
        lens = [0.]
        road = len(roads)
        for j,(u,v) in enumerate(zip(ref, ref[1:])):
            x,z,y = points[u]
            X,Z,Y = points[v]
            dx,dz = X-x,Z-z
            le = math.hypot(dx,dz)
            lens.append(lens[-1]+le)
            if le < .08: continue
            # Only a short, constrained ground approach may use extra grade reserve.
            # Current undisturbed imports may already exceed this bound.
            rise = max(le*(.119 if refined and key in refined else .0898), abs(Y-y)) + 1.e-6
            graph[u][v]=rise
            graph[v][u]=rise
            if max(y,Y)<.35 or data.get('access',{}).get(key,{}).get('tunnel')=='yes': continue
            seg = (road,j,x,z,dx,dz,le)
            si = len(spans)
            cells = [(i,k) for i in range(math.floor(min(x,X)/CELL),math.floor(max(x,X)/CELL)+1)
                     for k in range(math.floor(min(z,Z)/CELL),math.floor(max(z,Z)/CELL)+1)]
            seen = set()
            for loc in cells:
                for sj in grid[loc]:
                    if sj in seen: continue
                    seen.add(sj)
                    r,j2,xx,zz,ddx,ddz,l2 = spans[sj]
                    if r==road: continue
                    det = dx*ddz-dz*ddx
                    sine = abs(det/(le*l2))
                    # Culled shallow shared diverges are not underpasses.
                    if sine<.15: continue
                    f=((xx-x)*ddz-(zz-z)*ddx)/det
                    g=((xx-x)*dz-(zz-z)*dx)/det
                    if not -.0001<=f<=1.0001 or not -.0001<=g<=1.0001: continue
                    old=roads[r]
                    a,b=old[1][j2:j2+2]
                    if u in (a,b) or v in (a,b): continue  # an actual common node, not a crossing
                    h=y+(Y-y)*f
                    h2=points[a][2]+(points[b][2]-points[a][2])*g
                    if min(h,h2)<.35: continue
                    # Same-layer impingements with no topological connection at substantial
                    # angle are treated as grade-separated game geometry, NOT survey evidence.
                    same = layer==old[0][4]
                    if same and abs(h-h2)>DIST+.8: continue
                    if same and min(f*le,(1-f)*le,g*l2,(1-g)*l2)<.05: continue
                    marks.append((road,j,f,r,j2,g,sine,abs((dx*ddx+dz*ddz)/(le*l2)),h,h2))
                grid[loc].append(si)
            spans.append(seg)
        roads.append(([key,name,kind,width,layer],ref,lens,xyz))
    # A crossing close to two real ground connections needs higher sampling
    # resolution than the normal 18 m road slabs. Refine only those approaches;
    # all resulting XY positions remain on the original surveyed centerline.
    if refined is None:
        watch=defaultdict(set)
        for r,j,f,b,k,g,sin,cos,h,H in marks:
            A,B=roads[r][0],roads[b][0]
            if A[4]==B[4] or min(h,H)>3 or abs(h-H)>DIST or sin<.3:continue
            for rr,sj in ((r,j),(b,k)):
                watch[roads[rr][0][0]].update(range(max(0,sj-2),min(len(roads[rr][1])-1,sj+3)))
        if watch:
            for meta,ref,lens,xyz in roads:
                chosen=watch.get(meta[0])
                if not chosen:continue
                new=[]
                for j,(a,b) in enumerate(zip(xyz,xyz[1:])):
                    new.append(a)
                    if j not in chosen:continue
                    count=math.ceil(math.dist(a[:2],b[:2])/3.)
                    for n in range(1,count):
                        new.append([round(a[k]+(b[k]-a[k])*n/count,3) for k in range(3)])
                xyz[:]=new+[xyz[-1]]
            return _separate(data,surface_roads,watch)
    # Hard attainable bounds: zero ramps remain zero even when a whole interchange
    # has been clipped in the middle. Physical joins share an id AND a height.
    surface=defaultdict(list)
    if surface_roads is not None:
        for row in surface_roads:
            if (row[0]!='road' or row[4]!=0 or row[3] not in
                ('motorway','trunk','primary','secondary','tertiary','unclassified','residential','service','living_street',
                 'motorway_link','trunk_link','primary_link','secondary_link','tertiary_link')):continue
            for a,b in zip(row[5],row[5][1:]):
                x,z=a[:2];X,Z=b[:2];dx,dz=X-x,Z-z;d2=dx*dx+dz*dz
                if d2<.01:continue
                for j in range(math.floor((min(x,X)-22)/CELL),math.floor((max(x,X)+22)/CELL)+1):
                    for k in range(math.floor((min(z,Z)-22)/CELL),math.floor((max(z,Z)+22)/CELL)+1):
                        surface[j,k].append((x,z,dx,dz,d2))
    def near_surface(p):
        x,z,h=p;best=math.inf
        for a,b,dx,dz,d2 in surface.get((math.floor(x/CELL),math.floor(z/CELL)),()):
            t=min(1,max(0,((x-a)*dx+(z-b)*dz)/d2))
            best=min(best,(a+t*dx-x)**2+(b+t*dz-z)**2)
        return best
    sd=[near_surface(p) for p in points]
    # Some clipped area imports classified an intermediate *ramp merge* as a
    # zero-height ground access. It is not a surface port if no surface road
    # reaches it. Keep real ground endpoints AND genuinely at-grade links pinned.
    def fixed(i,p):
        if abs(p[2])>=.04:return False
        if surface_roads is None or len(graph[i])<2 or sd[i]<=2.5**2:return True
        return any(abs(points[j][2])<.04 for j in graph[i])
    ground = [i for i,p in enumerate(points) if fixed(i,p)]
    cap=[math.inf]*len(points)
    heap=[]
    for i in ground: cap[i]=0.;heap.append((0.,i))
    heapq.heapify(heap)
    while heap:
        h,i=heapq.heappop(heap)
        if h!=cap[i]:continue
        for j,step in graph[i].items():
            new=h+step
            if new<cap[j]:cap[j]=new;heapq.heappush(heap,(new,j))
    vals=[p[2] for p in points]
    def hood(index,j,f,extent):
        _,ref,chain,_=roads[index]
        at=chain[j]+f*(chain[j+1]-chain[j])
        a,b=j,j+1
        while a>0 and chain[a]>at-extent:a-=1
        while b+1<len(ref) and chain[b]<at+extent:b+=1
        return ref[a:b+1]
    constraints=[]
    def rank(r):
        meta,ref,chain,_=roads[r]
        return (meta[2] in ('motorway','trunk'),not meta[2].endswith('_link'),meta[1]!='',chain[-1],meta[0])
    def margin_for(up,dn):
        return min(cap[i] for i in up)-max(vals[i] for i in dn)
    for r,j,f,s,k,g,sine,cos,h,h2 in marks:
        A,B=roads[r][0],roads[s][0]
        aa=hood(r,j,f,(B[3]+A[3]*cos+1.4)/(2*sine))
        bb=hood(s,k,g,(A[3]+B[3]*cos+1.4)/(2*sine))
        if not set(aa).isdisjoint(bb):continue
        if A[4]!=B[4]:above=A[4]>B[4]
        elif abs(h-h2)>.52:above=h>h2
        else:above=rank(r)>rank(s)
        up,lo=(aa,bb) if above else (bb,aa)
        # An ordinal way can start on the underside of another layer before
        # climbing to its nominal floor. Never turn that ground approach into a wall.
        # For an ambiguous grade ordering prefer the feasible, existing vertical
        # order iff the requested order is unreachable from fixed ground anchors.
        if margin_for(up,lo)<DIST and margin_for(lo,up)>margin_for(up,lo)+1:
            up,lo=lo,up
        constraints.append((up,lo))
    original=vals.copy()
    lower=[min(h,min(DIST,max(.24,(h-4.1)*5)) if sd[i]<22**2 else .24) for i,h in enumerate(original)]
    q=[(-h,i) for i,h in enumerate(lower) if h>.25]
    heapq.heapify(q)
    while q:
        h,i=heapq.heappop(q);h=-h
        if h<lower[i]-.0001:continue
        for j,step in graph[i].items():
            new=h-step
            if new>lower[j]+.0001:lower[j]=new;heapq.heappush(q,(-new,j))
    # A clipped approach cannot always be raised high enough by itself. Work
    # backwards through the same inequalities and the grade bound, allowing the
    # underpass to dip locally if necessary. Never move a ground connection.
    for _ in range(20):
        queue=[]
        for up,lo in constraints:
            top=min(cap[i] for i in up)-DIST
            for i in lo:
                floor=lower[i]
                new=max(floor,top)
                if new<cap[i]-.00005:cap[i]=new;heapq.heappush(queue,(new,i))
        if not queue:break
        while queue:
            h,i=heapq.heappop(queue)
            if h>cap[i]+.0001:continue
            for j,step in graph[i].items():
                new=max(lower[j],h+step)
                if new<cap[j]-.00005:cap[j]=new;heapq.heappush(queue,(new,j))
    vals=[min(v,cap[i]) for i,v in enumerate(vals)]
    for _ in range(16):
        queue=[]
        for up,lo in constraints:
            need=max(vals[i] for i in lo)+DIST
            for i in up:
                new=min(need,cap[i])
                if new>vals[i]+.00005:
                    vals[i]=new;heapq.heappush(queue,(-new,i))
        if not queue:break
        # Minimal local slope-limited raise. Propagate into a connected feeder as
        # necessary for its seam, not across another bridge merely sharing x/z.
        while queue:
            h,i=heapq.heappop(queue);h=-h
            if h<vals[i]-.0001:continue
            for j,step in graph[i].items():
                new=min(cap[j],h-step)
                if new>vals[j]+.00005:
                    vals[j]=new;heapq.heappush(queue,(-new,j))
    changed={}
    for i,h in enumerate(vals):
        if abs(h-original[i])>.0005:changed[points[i]]=round(h,3)
    for meta,ref,lens,xyz in roads:
        for i,p in enumerate(xyz):
            if tuple(p) in changed:p[2]=changed[tuple(p)]
    return changed
