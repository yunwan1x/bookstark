"""Measure colour error and camera stability in paired, real browser grabs."""
from pathlib import Path
import sys
import json
import cv2
import numpy as np
cv2.setNumThreads(1)
r=Path(__file__).resolve().parents[3]/"artifacts"/"driving-classroom"/"reviews"
a,b=[r/k for k in sys.argv[1:3]]
db=[json.loads((d/"data.json").read_text()) for d in [a,b]]
report={}
def blur(x):
    return cv2.GaussianBlur(x,(11,11),1.5)
def compare(x,y):
    assert x.shape==y.shape
    delta=cv2.absdiff(x,y)
    x,y=[cv2.cvtColor(im,cv2.COLOR_BGR2GRAY).astype(np.float64) for im in [x,y]]
    u,v=blur(x),blur(y)
    var=blur(x*x)-u*u+blur(y*y)-v*v
    ratio=(2*u*v+6.5025)*(2*(blur(x*y)-u*v)+58.5225)/((u*u+v*v+6.5025)*(var+58.5225))
    return dict(ssim=round(float(np.mean(ratio)),5),mae=round(float(np.mean(delta)),2),p99=float(np.percentile(delta,99)),
                large_pct=round(100*np.count_nonzero(delta.max(axis=-1)>30)/x.size,2))
def read(d,name):
    im=cv2.imread(str(d/(name+".png")))
    assert im is not None,name
    return im
for key,row in db[0].items():
    if key not in db[1]:continue
    e=row['data']
    f=db[1][key]['data']
    for label in ['frame','pixels','cam','mark','labels']:
        if label in e and label in f and key!='orbit':
            assert e[label]==f[label],(key,label,e[label],f[label])
    entry=compare(read(a,key),read(b,key))
    print(key,entry)
    report[key]=entry
for x,y in [('turn','same'),('early','early-back'),('corner','returned')]:
    if x not in db[1] or y not in db[1]:continue
    entry=compare(read(b,x),read(b,y))
    print('repeat',x,y,entry)
    report['repeat.'+x]=entry
(b/'metrics.json').write_text(json.dumps(report,indent=2)+'\n')
