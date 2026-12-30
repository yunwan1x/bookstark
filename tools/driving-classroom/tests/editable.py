"""Run from Blender against the saved .blend, never an in-memory staging file."""
import math,json,bpy,sys
from pathlib import Path
from mathutils import Quaternion,Vector
scene=bpy.context.scene
directory=Path(bpy.data.filepath).parent
source=json.loads((directory/'frames.json').read_text())
rows=source['frames']
maximum=dict(position_m=0,rotation_rad=0,scale=0,angle_rad=0,aim_rad=0,exposure=0,light=0)
fail=[]
def test(name,error,tolerance,where):
    maximum[name]=max(maximum[name],error)
    if error>tolerance:fail.append((where,name,error))
def cv(a):return Vector((a[0],-a[2],a[1]))
def cq(q):return Quaternion((q[3],q[0],-q[2],q[1]))
def diff(x,y):return math.sqrt(sum((a-b)**2 for a,b in zip(x,y)))
def direction(a,b):
    x=a.normalized();y=b.normalized()
    return math.atan2(x.cross(y).length,x.dot(y))
def check_transform(i,name,state):
    obj=bpy.data.objects[name]
    point,q,s=state
    test('position_m',diff(obj.location,cv(point)),2e-6,[i,name])
    rot=cq(q)
    test('rotation_rad',2*min(diff(obj.rotation_quaternion,rot),diff(obj.rotation_quaternion,-rot)),2e-6,[i,name])
    test('scale',diff(obj.scale,(s[0],s[2],s[1])),2e-6,[i,name])
indices={0,len(rows)-1}
for e in source['events']:
    i=round(e['t']*source['fps']);indices.update((i-1,i,i+1))
for j,f in enumerate(rows):
    if j and f['shot']!=rows[j-1]['shot']:indices.update((j-1,j,j+1))
for g in rows[0]['gaps']:
    i=min(range(len(rows)),key=lambda k:next(x['d'] for x in rows[k]['gaps'] if x['id']==g['id']))
    indices.update((i-1,i,i+1))
indices.update(range(6,len(rows),37))
indices=sorted(i for i in indices if 0<=i<len(rows))
for i in indices:
    scene.frame_set(i+1)
    f=rows[i]
    for name,state in f['transforms'].items():check_transform(i,name,state)
    camera=scene.camera;k=f['shot']
    if camera.name!='Camera_'+k:fail.append((i,camera.name,k))
    v=f['cameras'][k]
    test('position_m',diff(camera.location,cv(v['pos'])),2e-6,[i,k])
    aim=camera.rotation_euler.to_quaternion() @ Vector((0,0,-1))
    test('aim_rad',direction(aim,cv(v['at'])-cv(v['pos'])),2e-6,[i,k])
    expected=2*math.atan(math.tan(math.radians(v['fov'])*.5)*16/9)
    test('angle_rad',abs(camera.data.angle-expected),2e-6,[i,k])
    test('exposure',abs(scene.view_settings.exposure-(.67 if v.get('inside') else 0)),1e-5,[i,k])
    if int(v.get('flipped',False))!=camera.get('rear_display_flip'):fail.append((i,k,'rear display'))
    for mat,value in [('Reverse',2 if f['gear']=='R' else 0),('Brake',.09+4*f['brake'])]:
        material=bpy.data.materials[mat]
        shader=next(n for n in material.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
        test('light',abs(shader.inputs['Emission Strength'].default_value-value),2e-6,[i,mat])
    if any(obj.visible_camera==bool(v.get('cut')) for obj in bpy.data.objects['Ceiling'].children_recursive):
        fail.append((i,k,'ceiling'))
unpacked=[d.name for d in [*bpy.data.images,*bpy.data.sounds] if d.filepath and not d.packed_file]
if unpacked:fail.append(('unpacked',unpacked))
coach=scene.sequence_editor.strips.get('Coach') if scene.sequence_editor else None
expected=directory.parent/'voice-v7'/(source['course']+'.mp3')
if not coach or coach.frame_start!=1 or not coach.sound.packed_file or coach.sound.packed_file.data!=expected.read_bytes():
    fail.append(('narration',str(expected)))
print('AUDIT',json.dumps(dict(indices=indices,tracks=len(rows[0]['transforms']),maximum=maximum,errors=len(fail),first=fail[:6]),ensure_ascii=False),flush=True)
if fail:raise ValueError('Saved source does not match frame data')
