"""Compare actual render-load.mjs captures. Supply two result directories.
With CANVAS_CAPTURE=1, also compare the unscaled drawing buffers.
Otherwise distinguish page-only changes such as a fading scrollbar."""
from pathlib import Path
import sys, json, math
import numpy as np
from PIL import Image

a,b=map(Path,sys.argv[1:3])
def load(p):
    return {r['title']:r['summary'] for r in json.loads((p/'loads.json').read_text())}
def delta(u,v):
    diff=np.abs(u.astype('int16')-v)
    y,x=np.where(diff.max(axis=-1)>0)
    n=int(len(x))
    return dict(pixels=int(u.shape[0]*u.shape[1]),changed=n,max=int(diff.max()),
                mae=float(diff.mean()),bounds=[int(x.min()),int(y.min()),int(x.max()),int(y.max())] if n else None)
def read(p,name):
    return np.asarray(Image.open(p/(name+'.png')).convert('RGB'))
def total(q,stat):
    return sum(row[stat] for row in q['passes'].values())
first,second=load(a),load(b)
assert set(second)<=set(first) and second
rows=[]
for title,after in second.items():
    before=first[title]
    assert before['size']==after['size']
    u,v=read(a,title),read(b,title)
    item={'id':title,'size':after['size'],'page':delta(u,v)}
    rect=after.get('bounds') or before.get('bounds')
    if rect:
        left,top=math.floor(rect['x']),math.floor(rect['y'])
        right,bottom=math.ceil(rect['x']+rect['width']),math.ceil(rect['y']+rect['height'])
        item['visible']=delta(u[top:bottom,left:right],v[top:bottom,left:right])
    name=title+'-buffer'
    if all((p/(name+'.png')).is_file() for p in [a,b]):
        item['drawingBuffer']=delta(read(a,name),read(b,name))
    for metric in ['calls','triangles']:
        item[metric]=[total(r,metric) for r in (before,after)]
    for k in ['submit','gpuWait','latency']:
        item[k+'Median']=[v[k][0] for v in (before,after)]
    rows.append(item)
print(json.dumps(rows,ensure_ascii=False,indent=2))
if '--identical' in sys.argv:
    assert all((x.get('drawingBuffer') or x.get('visible') or x['page'])['changed']==0 for x in rows)
