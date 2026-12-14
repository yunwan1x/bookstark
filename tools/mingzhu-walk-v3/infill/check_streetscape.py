"""Trim baked shop doors using the actual browser's world and collision data."""
import json, zipfile, math
from pathlib import Path
from collections import Counter

root = Path(__file__).resolve().parents[1]
def read(name):
    return json.loads((root / name).read_text())

plan = read('infill/streetscape.json')
check = read('qa-auto/desktop-streetscape.json')
rows = read('release/assets/blocks.json')
zones = read('infill/blocks.json')['palette']
audit = read('infill/streetscape-audit.json')
assert {str(r[0]): r[14] for r in rows if len(r)>14 and r[14]} == plan['shops']
assert sum(map(len, plan['shops'].values())) == check['count'] == check['found'] == audit['bays']
assert len(plan['walks']) == check['walks'] and not (check['wet'] or check['off'] or check['green'])
district = read('release/assets/district.json')['data']['infill']['districts']
assert district['arcades'] == plan['arcades']
assert sum(len(r[4]) for r in plan['arcades']) == check['units'] == check['indexed'] == audit['arcades']
assert not (check['stock']['blocked'] or check['stock']['lobby'])
reject = {(key,x,z) for key,x,z,*_ in check['failed']}
kept, counts = {}, Counter()
for r in rows:
    key = r[0]
    if str(key) not in plan['shops']:
        continue
    doors = [d for d in plan['shops'][str(key)] if (key,d[0],d[1]) not in reject]
    if doors:
        kept[str(key)] = doors
        counts[zones[r[13]-1]] += len(doors)
        counts['homeUnits' if not r[4] else 'otherUnits'] += len(doors)
assert sum(map(len,kept.values())) + len(reject) == check['count']
with zipfile.ZipFile(root/'bookstark-mingzhu-walk-3.122.0.zip') as base:
    old = {str(r[0]):r[14] for r in json.loads(base.read('assets/blocks.json')) if len(r)>14}
assert all(kept[k][:len(v)] == v for k,v in old.items()), 'Existing storefront changed'
omit = {(key,x,z) for key,x,z,*_ in check['bad']}
strips, uses = [], Counter()
bodies = 0
for seed,road,area,depth,bays in plan['arcades']:
    units = [d for d in bays if (seed,d[0],d[1]) not in omit]
    if units:
        strips.append([seed,road,area,depth,units])
        uses[['cluster','residential','commercial'][area]] += len(units)
        bodies += 1 + sum(math.dist(a[:2],b[:2]) >= a[3]+.14 for a,b in zip(units,units[1:]))
assert sum(uses.values()) + len(omit) == check['units']
prior = sum(map(len,old.values()))
total = sum(map(len,kept.values()))
audit.update(blocks=len(kept), bays=total, zones=counts, prior=prior, added=total-prior,
             longWalls=sum(len(rows)>6 for rows in kept.values()),maxWall=max(map(len,kept.values())),
             candidates=check['count'], rejected=len(reject), rows=len(strips), bodies=bodies,
             arcadeCandidates=check['units'], arcades=sum(uses.values()), byZone=uses,
             omitted=len(omit), reasons=Counter(t for r in check['bad'] for t in r[5:]),
             total=total+sum(uses.values()),shared=check['stock']['shared'],refit=len(plan['refit']))
plan.update(shops=kept,arcades=strips)
(root/'infill/streetscape.json').write_text(json.dumps(plan,ensure_ascii=False,separators=(',',':')))
(root/'infill/streetscape-audit.json').write_text(json.dumps(audit,indent=2))
print(audit)
print(len(kept),counts,'excluded',len(reject))
