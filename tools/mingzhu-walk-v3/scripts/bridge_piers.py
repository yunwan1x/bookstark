"""Keep existing pier sites on their owning span without obstructing traffic below.

The old pier table contains [x,z,old deck height], not road IDs. The renderer
places a 1.72 m square column from -0.55 m to deckY-0.95 m. Recover only
identifiable node heights. At crossings keep the existing foundation, not a
speculative new column through a building, footway or traffic lane. It may
support the underside of a lower span if the full pier fits under it; otherwise
the upper bridge spans the crossing without this particular column.
"""
from collections import defaultdict
from math import floor, hypot

CELL = 48
HALF = .86
PIER_TOP = .95
PIER_BASE = -.55
PAD = .06


def correct_deck_piers(transit, source_heights):
    piers = transit.get('piers', [])
    sites = {(p[0], p[1]) for p in piers}
    cells = {(floor(x / CELL), floor(z / CELL)) for x, z in sites}
    nodes, segments = defaultdict(set), defaultdict(list)
    stats = dict(before=len(piers), after=0, retargeted=0, support_lower=0,
                 omitted=0, unchanged=0)

    def index(path, width, rolling_height):
        for x, z, h in path:
            if (x,z) in sites:
                nodes[x,z].add(h)
        rad = width * .5 + 1.4
        for (x,z,h),(X,Z,H) in zip(path,path[1:]):
            dx,dz=X-x,Z-z
            length=hypot(dx,dz)
            if length < .01:
                continue
            a,b=dx/length,dz/length
            # Project the axis-aligned concrete square on both road axes.
            margin=HALF * (abs(a)+abs(b)) + PAD
            s=(x,z,h,a,b,length,(H-h)/length,width*.5,margin,rolling_height)
            for i in range(floor((min(x,X)-rad)/CELL),floor((max(x,X)+rad)/CELL)+1):
                for j in range(floor((min(z,Z)-rad)/CELL),floor((max(z,Z)+rad)/CELL)+1):
                    if (i,j) in cells:
                        segments[i,j].append(s)

    # Include visible structures even if absent from car navigation. Never put
    # a column on the tracks just because the *player's* vehicle cannot go there.
    for _,_,_,w,_,path in transit.get('decks', []):
        index(path,w,4.5)
    for _,_,_,path in transit.get('rail', []):
        index(path,3.65,6.4)
    kept = []
    for row in piers:
        x,z,old=row
        ys=nodes.get((x,z),())
        # Profiles patched by the older outer-map compiler can already differ
        # from old pier heights. A unique live node is identifiable; multiple
        # plausible levels without provenance are not.
        h=source_heights.get((x,z,old), old if old in ys or len(ys)!=1 else next(iter(ys)))
        if h != old:
            stats['retargeted']+=1
        # An analytic local probe of the whole physical pier square, without
        # sampling only its centre. Keep overlapping slices for the final check.
        limit=h
        hits=[]
        for X,Z,H,a,b,length,slope,half,margin,head in segments[floor(x/CELL),floor(z/CELL)]:
            dx,dz=x-X,z-Z
            along=dx*a+dz*b
            across=abs(dx*b-dz*a)
            if along< -margin-.09 or along>length+margin+.09 or across>half+margin:
                continue
            t=max(0,min(length,along))
            floor_y=H+t*slope
            delta=abs(slope)*margin
            if h-PIER_TOP < floor_y-delta or PIER_BASE > floor_y+delta+head:
                continue
            hits.append(floor_y-delta)
            # A full bearing area on a lower span may retain this foundation.
            # Track edge clips and shallow portals too, but do not re-host on
            # them. A neighbouring slice may still cover the joint end.
            if floor_y>=2.2 and across+margin<=half and -.09<=along<=length+.09:
                limit=min(limit,round(floor_y,2))
        bad=limit<1.4 or any(limit-PIER_TOP>=floor_y for floor_y in hits)
        if bad:
            stats['omitted']+=1
            continue
        if limit != h:
            stats['support_lower']+=1
        if limit == old:
            kept.append(row); stats['unchanged']+=1
        else:
            kept.append([x,z,limit])
    transit['piers']=kept
    stats['after']=len(kept)
    return stats
