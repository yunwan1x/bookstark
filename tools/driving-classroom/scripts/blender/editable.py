"""Build the editable Blender timeline from renderer globals, without re-solving motion."""
previous=None
original=cam
cameras={}
for j,f in enumerate(frames,1):
    pose(f)
    for k in f['transforms']:
        obj=objects[k]
        for prop in ('location','rotation_quaternion','scale'):obj.keyframe_insert(data_path=prop,frame=j)
    for n in ('Reverse','Brake'):
        mat=material(n)
        if mat:principled(mat).inputs['Emission Strength'].keyframe_insert(data_path='default_value',frame=j)
    key=f['shot']
    if key not in cameras:
        if not cameras:
            cameras[key]=original
        else:
            data=bpy.data.cameras.new('Lens_'+key)
            data.clip_end=92
            cameras[key]=bpy.data.objects.new('Camera_'+key,data)
            scene.collection.objects.link(cameras[key])
    cam=cameras[key]
    cam.name='Camera_'+key
    camdata=cam.data
    setcamera(key)
    for prop in ('location','rotation_euler'):cam.keyframe_insert(data_path=prop,frame=j)
    camdata.keyframe_insert(data_path='lens',frame=j)
    if key!=previous:
        scene.timeline_markers.new(key+' / '+str(j-1),frame=j).camera=cam
        for obj in roof:obj.keyframe_insert(data_path='visible_camera',frame=j)
        previous=key
    scene.view_settings.keyframe_insert(data_path='exposure',frame=j)
scene.camera=original
scene['source_frame']='Blender frame minus 1. 30 fps. Rear display flipped by encoder.'
scene['course_id']=args.course
scene.frame_set(1)
for event in record.get('events',[]):
    scene.timeline_markers.new(event['name'],frame=round(event['t']*scene.render.fps)+1)
seq=scene.sequence_editor_create()
# A camera take such as bay-chassis-l uses the same coach and timing
# as its lesson. Never substitute an earlier, similarly named preview.
audio=directory.parent/'voice-v7'/(record['course']+'.mp3')
if not audio.exists():raise FileNotFoundError(audio)
seq.strips.new_sound('Coach',str(audio),1,1)
scene.render.use_sequencer=False
scene.render.resolution_percentage=100
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(directory/'classroom.blend'))
print('DONE classroom.blend',len(frames),'frames',len(cameras),'cameras',flush=True)
