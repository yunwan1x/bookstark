import json,struct,sys,os,numpy as np
def meshes(path):
 d=open(path,'rb').read();n=struct.unpack('<I',d[12:16])[0];m=json.loads(d[20:20+n]);b=d[n+28:]
 def get(ind):
  a=m['accessors'][ind];v=m['bufferViews'][a['bufferView']]
  return np.frombuffer(b,dtype={5121:'u1',5123:'<u2',5125:'<u4',5126:'<f4'}[a['componentType']],count=a['count']*{'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']],offset=v.get('byteOffset',0)+a.get('byteOffset',0)).reshape((a['count'],-1))
 def node(i,P):
  j=m['nodes'][i]
  if 'matrix' in j: A=np.array(j['matrix']).reshape(4,4).T
  else:
   x,y,z,w=j.get('rotation',[0,0,0,1]); A=np.eye(4)
   A[:3,:3]=np.array([[1-2*y*y-2*z*z,2*x*y-2*z*w,2*x*z+2*y*w],[2*x*y+2*z*w,1-2*x*x-2*z*z,2*y*z-2*x*w],[2*x*z-2*y*w,2*y*z+2*x*w,1-2*y*y-2*x*x]])@np.diag(j.get('scale',[1,1,1]))
   A[:3,3]=j.get('translation',[0,0,0])
  A=P@A
  if 'mesh' in j:
   for p in m['meshes'][j['mesh']]['primitives']:
    verts=get(p['attributes']['POSITION'])@A[:3,:3].T+A[:3,3];idx=get(p['indices']).reshape(-1,3)
    if np.linalg.det(A[:3,:3])<0:idx=idx[:,::-1]
    yield (j['mesh'],j['name'],p.get('material',0),verts,idx)
  for k in j.get('children',[]):yield from node(k,A)
 for k in m['scenes'][0]['nodes']:yield from node(k,np.eye(4))
if __name__=='__main__':
 for p in sys.argv[1:]:
  print(p);M=list(meshes(p));v=np.vstack([q[3] for q in M]);print(v.min(0),v.max(0))
  for i,name,mat,v,idx in M:
   print(i,mat,len(idx),name[:18],' '.join('%.3g'%x for x in [*v.min(0),*v.max(0)]))
