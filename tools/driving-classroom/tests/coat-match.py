"""Compare real WebGL screenshots with independent full-resolution Cycles plates.
All coordinates are fractions of the viewport. Camera, frame, and scene locked.
MAE is an optical discrepancy, not a substitute for assessing the moving images.
"""
import json,sys,pathlib,os
import cv2,numpy as np
cv2.setNumThreads(1)
a=pathlib.Path(os.environ['A'])
views=json.loads((a/'reviews'/sys.argv[1]/'inspection.json').read_text())
def sample(r):
 d=a/'reviews'/sys.argv[1]
 frame=cv2.imread(str(d/(r['name']+'.png')))
 b=r['viewport']
 x,y,w,h=[round(b[key]) for key in ['x','y','width','height']]
 crop=frame[y:y+h,x:x+w,::-1]
 assert crop[65:-48,20:-20].std()>12,'Missing rendered scene'
 return crop
def stats(im):
 return [round(float(v),2) for v in im.mean(axis=(0,1))]
def zones(web,ref):
 result={}
 for name,z in dict(darkCar=(.494,.296,1,.89),frontDoor=(.59,.465,.716,.54),window=(.608,.35,.686,.394),
     rim=(.82,.71,.93,.89),otherCar=(.004,.283,.349,.696),floor=(.402,.659,.563,.82),
     bonnet=(.161,.411,.253,.46),overhead=(.18,.012,.789,.15),drive=(.415,.195,.578,.289)).items():
    x,y,w,h=np.round(np.array(z)*np.tile(web.shape[:2][::-1],2)).astype(int)
    live,target=web[y:h,x:w],ref[y:h,x:w]
    result[name]=dict(live=stats(live),target=stats(target),mae=round(float(cv2.absdiff(live,target).mean()),3))
 return result
d=a/'reviews'/sys.argv[1]
m={}
for r in views:
 if not r['name'].startswith('front-'):continue
 f=r['frame']
 path=a/'production'/'bay-cabin-f'/'final'/('film-%04d.png'%f)
 if not path.exists():continue
 web=sample(r)
 ref=cv2.resize(cv2.imread(str(path)),web.shape[:2][::-1],interpolation=cv2.INTER_AREA)[:,:,::-1]
 m[f]=zones(web,ref)
 if f==441:
    for k,v in m[f].items():print(k,*v.values())
(d/'material.json').write_text(json.dumps(m,ensure_ascii=False,indent=1))
assert 441 in m
