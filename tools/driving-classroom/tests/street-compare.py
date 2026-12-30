"""Quantify the changes in top camera buffers. Does the road itself move?"""
from pathlib import Path
import json,sys
import numpy as np
from PIL import Image
old, new = map(Path,sys.argv[1:3])
def shots(p):
    return {(r['key'],r['i']):r for r in json.loads((p/'edges.json').read_text())}
a,b=shots(old),shots(new)
def load(root,key,i):
    return np.asarray(Image.open(root/(key+'-top-'+str(i)+'.png')).convert('RGB'),dtype=np.int16)
rows=[]
for key,i in sorted(a.keys() & b.keys()):
    x,y=load(old,key,i),load(new,key,i)
    assert x.shape==y.shape
    diff=np.abs(x-y).max(axis=2)
    h,w=diff.shape
    # At the widest 16:9 view in this set the central 8% is within the
    # road. This is a screen region for the regression, not a distance.
    band=diff[:,round(.46*w):round(.54*w)]
    rows.append(dict(key=key,i=i,skyBefore=a[key,i]['suspect'],skyAfter=b[key,i]['suspect'],
        totalChanged=int((diff!=0).sum()),roadSample=int(band.size),
        centerChanged=int((band!=0).sum()),centerMax=int(band.max())))
assert rows
print(json.dumps(rows,indent=2))
assert not any(r['skyAfter'] for r in rows)
# Permit a sub-percent channel deviation on isolated antialiased edges.
# The ramp camera was raised by four metres and is reported separately.
for row in rows:
    if row['key']=='encounter':
        assert row['centerMax']<=2 and row['centerChanged']/row['roadSample']<.0001,row
