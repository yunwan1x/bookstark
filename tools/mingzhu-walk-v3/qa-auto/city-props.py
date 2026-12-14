# blender -b -t 3 -P qa-auto/city-props.py -- /path/to/polyhaven/glTF/subdirectories
import bpy,sys,struct,math,numpy as np
from pathlib import Path
root=Path(sys.argv[-1]);output=Path('src/assets/city-props.bin').resolve()
data=bytearray()
for source in sorted(root.glob('*/model.gltf')):
 name=source.parent.name
 bpy.ops.wm.read_factory_settings(use_empty=True)
 bpy.ops.import_scene.gltf(filepath=str(source),import_shading='NORMALS')
 parts=[o for o in bpy.context.scene.objects if o.type=='MESH']
 images={}
 total=sum(len(o.data.polygons) for o in parts)
 tri=[]
 for o in parts:
  mod=o.modifiers.new('mobile','DECIMATE');mod.ratio=min(1,(1650 if name in ['wheelchair_01','sofa_02','modern_arm_chair_01'] else 850)/total)
  obj=o.evaluated_get(bpy.context.evaluated_depsgraph_get())
  mesh=obj.data.copy();mesh.transform(obj.matrix_world);mesh.calc_loop_triangles()
  uv=mesh.uv_layers.active
  for t in mesh.loop_triangles:
   mat=mesh.materials[t.material_index]
   if mat.name not in images:
    images[mat.name]=None
    for node in mat.node_tree.nodes:
     if node.type=='TEX_IMAGE' and node.image and 'diff' in node.image.name and node.image.size[0]:
      a=np.empty(len(node.image.pixels),np.float32);node.image.pixels.foreach_get(a)
      images[mat.name]=a.reshape(node.image.size[1],node.image.size[0],4)[:,:,:3];break
   color=images[mat.name]
   for i in t.loops:
    x,y,z=mesh.vertices[mesh.loops[i].vertex_index].co
    u,v=uv.data[i].uv if uv else (0.,0.)
    rgb=color[int(v*color.shape[0])%color.shape[0],int(u*color.shape[1])%color.shape[1]] if color is not None else [.62,.62,.62]
    tri.append([x,z,-y,*rgb])
 a=np.array(tri);b=a[:,:3];lo=b.min(0);hi=b.max(0)
 b[:]=(b-lo)/(hi-lo)
 # RGB bytes are stored in sRGB. Keep a little ambient light on dark fabrics.
 a[:,3:]=np.clip(a[:,3:],.12,1)
 unique,indices=np.unique(a.round(5),axis=0,return_inverse=True)
 print('packed',name,len(unique),len(a)//3,(hi-lo).round(2),a[:,3:].mean(0).round(2),flush=True)
 data+=struct.pack('<B',len(name))+name.encode()+struct.pack('<HH',len(unique),len(a))
 for x,y,z,r,g,b in unique:data+=struct.pack('<HHHBBB',round(x*65535),round(y*65535),round(z*65535),round(r*255),round(g*255),round(b*255))
 data+=indices.astype('<u2').tobytes()
output.write_bytes(data)
