"""List compact fixtures rather than guessing the purpose of a shape from highlights."""
from pathlib import Path
import os,json
import numpy as np
import trimesh
root=Path(__file__).resolve().parents[3]/'artifacts'/'driving-classroom'
lod=os.environ.get('LOD','mobile-close')
scene=trimesh.load(root/'production'/lod/'vehicles.glb',force='scene',process=False)
fixtures=[]
for name in scene.graph.nodes_geometry:
    if not name.startswith('Golf_'):continue
    mat,key=scene.graph[name]
    m=scene.geometry[key].copy().apply_transform(mat)
    t=m.triangles
    valid=(t[:,:,2].max(1)>.39)&(t[:,:,1].min(1)<.825)&(t[:,:,0].max(1)>.23)
    if not valid.any():continue
    m.update_faces(valid)
    m.remove_unreferenced_vertices()
    m.merge_vertices(merge_tex=True,merge_norm=True,digits_vertex=5)
    for part in m.split(only_watertight=False,repair=False):
        if len(part.faces)<3:continue
        limits=(part.bounds*1000).round(2).tolist()
        fixtures.append(dict(mesh=name,faces=len(part.faces),bounds=limits))
        if part.bounds[1,1]<.52 and part.bounds[1,0]-part.bounds[0,0]>.012:
            print(name,len(part.faces),limits)
out=root/'reviews'/os.getenv('ROUND','12/closer')
out.mkdir(parents=True,exist_ok=True)
(out/('fixtures-'+lod+'.json')).write_text(json.dumps(fixtures,indent=1))
