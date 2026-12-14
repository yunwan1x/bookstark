"""Fit short community approaches on dry, unobstructed ground.
Never change an existing one-way direction or attempt to connect to a raised deck.
"""
import math, heapq
from collections import defaultdict
import shapely as sh
from shapely.geometry import Point, LineString
from shapely.ops import nearest_points

def land_path(start,end,space,barrier):
 def visible(a,b):
  line=LineString([a,b])
  return space.contains(line) and not len(barrier.query(line,'dwithin',distance=3.25))
 if visible(start,end):return [start,end]
 if not visible(start,start) or not visible(end,end):return None
 # Avoid detours through reserves. Restrict inferred pavement to a narrow
 # corridor between the detached road and a mapped approach.
 n=0;score={start:0};parent={};queue=[(math.dist(start,end),start)]
 bound=math.dist(start,end)*1.35+24
 while queue and n<800:
  _,p=heapq.heappop(queue);n+=1
  if score[p]+math.dist(p,end)>bound:continue
  if visible(p,end):
   path=[end,p]
   while p!=start:
    p=parent[p]
    if visible(p,path[-2]):path.pop()
    path.append(p)
   return [list(q) for q in reversed(path)]
  for u,v in ((1,0),(-1,0),(0,1),(0,-1),(1,1),(-1,1),(1,-1),(-1,-1)):
   q=(round(p[0]+12*u,1),round(p[1]+12*v,1));cost=score[p]+math.hypot(u,v)*12
   if cost>=score.get(q,math.inf):continue
   priority=cost+math.dist(q,end)
   if priority>bound or not visible(p,q):continue
   parent[q]=p;score[q]=cost;heapq.heappush(queue,(priority,q))
 return None

def approaches(state,world,barrier,join,service):
 verts,tips,ok,group,idx,route,outs,ins=state
 anchor=group[next(i for i,q in enumerate(ok) if q)]
 keep=world.buffer(-4)
 sh.prepare(keep)
 active=[];isolated=defaultdict(list)
 for r,v in route:
  k=r[1]
  if r[4] or k.startswith(('yard-','court-','link-','turn-')) or r[3].startswith(('trunk','motorway')) or r[3].endswith('_link'):continue
  geom=LineString(r[5])
  if group[v[0]]!=anchor:isolated[group[v[0]]].append((r,geom))
  elif all(ok[i] for i in v):active.append((r,geom))
 network=sh.STRtree([g for r,g in active])
 count=0
 for parts in isolated.values():
  candidates=[]
  for r,line in parts:
   for j in network.query_nearest(line,all_matches=False):
    R,goal=active[j];gap=line.distance(goal)
    if gap>710:continue
    p,q=nearest_points(line,goal)
    candidates.append((gap,r,R,p,q))
    for v in (line.coords[0],line.coords[-1]):
     p=Point(v);q=goal.interpolate(goal.project(p))
     if p.distance(q)<710:candidates.append((p.distance(q),r,R,p,q))
  for d,r,R,p,q in sorted(candidates,key=lambda it:it[0])[:8]:
   a=tuple(round(v,1) for v in p.coords[0]);b=tuple(round(v,1) for v in q.coords[0])
   if not keep.contains(Point(a)) or not keep.contains(Point(b)):continue
   if d<.15:
    if len(barrier.query(p,'dwithin',distance=3)):continue
    join(r,a,None);join(R,a,None);count+=1;break
   path=land_path(a,b,keep,barrier)
   if not path:continue
   path[0]=join(r,a,None);path[-1]=join(R,b,None)
   service(path,'街区接入路','approach')
   count+=1;break
 print('disconnected approaches',count,'of',len(isolated))
