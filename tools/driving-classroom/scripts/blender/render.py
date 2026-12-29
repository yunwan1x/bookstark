"""Background Cycles production. Invoked using scripts/render.sh."""
import bpy, json, math, os, sys, argparse, pathlib, time
from mathutils import Vector, Quaternion
P=pathlib.Path
tool=P(__file__).resolve().parents[2]
base=tool.parents[1]/'artifacts'/'driving-classroom'
a=argparse.ArgumentParser()
a.add_argument('--course',default='bay')
a.add_argument('--width',type=int,default=960)
a.add_argument('--samples',type=int,default=3)
a.add_argument('--folder',default='reviews/01/cycles')
a.add_argument('--shots',default='intro:0,front:475,right:240')
a.add_argument('--maps',action='store_true')
a.add_argument('--save',action='store_true')
a.add_argument('--clobber',action='store_true')
a.add_argument('--balanced',action='store_true')
a.add_argument('--direct',action='store_true',help='Direct lighting and one diffuse bounce')
a.add_argument('--matte',action='store_true',help='Static bay, no hero')
a.add_argument('--exposure',type=float,default=0)
a.add_argument('--no-denoise',action='store_true')
args=a.parse_args(sys.argv[sys.argv.index('--')+1:])
directory=base/'production'/args.course
dest=base/args.folder
dest.mkdir(exist_ok=True,parents=True)
record=json.loads((directory/'frames.json').read_text())
frames=record['frames']
def cv(v):return Vector((v[0],-v[2],v[1]))
def cq(q):return Quaternion((q[3],q[0],-q[2],q[1]))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.device='CPU'
scene.cycles.samples=args.samples
scene.cycles.use_denoising=not args.no_denoise
scene.cycles.denoiser='OPENIMAGEDENOISE'
if args.balanced:
    scene.cycles.denoising_quality='BALANCED'
    scene.cycles.denoising_prefilter='FAST'
scene.cycles.use_adaptive_sampling=False
scene.cycles.max_bounces=5
scene.cycles.diffuse_bounces=2
scene.cycles.glossy_bounces=3
scene.cycles.transmission_bounces=4
scene.cycles.transparent_max_bounces=9
scene.cycles.sample_clamp_indirect=5
scene.cycles.blur_glossy=.55
scene.cycles.seed=17
if args.direct:
    scene.cycles.max_bounces=3
    scene.cycles.diffuse_bounces=1
    scene.cycles.glossy_bounces=2
    scene.cycles.transmission_bounces=2
    scene.cycles.transparent_max_bounces=7
    scene.cycles.sample_clamp_indirect=3
    scene.cycles.blur_glossy=.7
scene.render.threads_mode='FIXED'
scene.render.threads=int(os.environ.get('CLASSROOM_CYCLES_THREADS','1'))
scene.render.resolution_x=args.width
scene.render.resolution_y=round(args.width*9/16)
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGB'
scene.render.image_settings.compression=12
scene.render.use_persistent_data=True
scene.render.fps=record['fps']
scene.frame_start=1
scene.frame_end=len(frames)
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.view_settings.exposure=args.exposure
scene.world=bpy.data.worlds.new('B2')
scene.world.use_nodes=True
scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.14,.19,.24,1)
bpy.ops.import_scene.gltf(filepath=str(directory/'shot.glb'),merge_vertices=False,import_shading='NORMALS')
objects=bpy.data.objects
def material(name):return bpy.data.materials.get(name)
def principled(m):return next((n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
def put(node,name,value):
    if name in node.inputs:node.inputs[name].default_value=value
def map_surface(m,p,name,weight,rough):
    t=m.node_tree;ns=t.nodes;link=t.links.new
    tex=ns.new('ShaderNodeTexImage')
    tex.image=bpy.data.images.load(str(tool.parent/'parking-lab'/'assets'/'textures'/(name+'.png')),check_existing=True)
    tex.location=(-1010,80)
    scale=ns.new('ShaderNodeVectorMath');scale.operation='SCALE'
    scale.inputs['Scale'].default_value=weight;scale.location=(-700,100)
    link(tex.outputs[0],scale.inputs[0]);link(scale.outputs[0],p.inputs['Base Color'])
    bump=ns.new('ShaderNodeBump');bump.inputs['Distance'].default_value=.016;bump.inputs['Strength'].default_value=.19
    bump.location=(-470,-480)
    link(tex.outputs[0],bump.inputs['Height']);link(bump.outputs[0],p.inputs['Normal'])
    roughness=ns.new('ShaderNodeMapRange')
    roughness.location=(-460,-150)
    roughness.inputs['From Min'].default_value=.068
    roughness.inputs['From Max'].default_value=.426
    roughness.inputs['To Min'].default_value=rough[0]
    roughness.inputs['To Max'].default_value=rough[1]
    link(tex.outputs[0],roughness.inputs[0]);link(roughness.outputs[0],p.inputs['Roughness'])
def tune(m):
    if not m.node_tree:return
    n=m.name.split('.')[0];p=principled(m)
    if not p:return
    if n.startswith('Enamel'):
        put(p,'Coat Weight',.92);put(p,'Coat Roughness',.099);put(p,'Metallic',.51)
    if n in ['Glazing','Lens']:
        put(p,'Alpha',1.0);put(p,'Transmission Weight',1.0)
        put(p,'Base Color',(.79,.874,.90,1) if n=='Glazing' else (.966,.974,.978,1))
        put(p,'Roughness',.018);put(p,'Metallic',0);put(p,'IOR',1.47)
        # Thin automotive glass. Split the Fresnel reflection from the
        # non-refracting transmitted ray to avoid a single-surface prism.
        tree=m.node_tree;ns=tree.nodes;link=tree.links.new
        mix=ns.new('ShaderNodeMixShader');t=ns.new('ShaderNodeBsdfTransparent')
        t.inputs[0].default_value=p.inputs['Base Color'].default_value
        put(p,'Transmission Weight',0);put(p,'Metallic',1)
        out=next(k for k in ns if k.type=='OUTPUT_MATERIAL')
        # The back face of a thin pane is still viewed from air.
        # Fresnel from a glass/air boundary would totally reflect at this angle.
        geo=ns.new('ShaderNodeNewGeometry')
        dot=ns.new('ShaderNodeVectorMath');dot.operation='DOT_PRODUCT'
        link(geo.outputs['Normal'],dot.inputs[0]);link(geo.outputs['Incoming'],dot.inputs[1])
        falloff=ns.new('ShaderNodeMath');falloff.operation='SUBTRACT'
        falloff.inputs[0].default_value=1;link(dot.outputs[1],falloff.inputs[1])
        power=ns.new('ShaderNodeMath');power.operation='POWER';power.inputs[1].default_value=5
        link(falloff.outputs[0],power.inputs[0])
        f0=ns.new('ShaderNodeMath');f0.operation='MULTIPLY_ADD'
        f0.inputs[1].default_value=.956;f0.inputs[2].default_value=.044
        link(power.outputs[0],f0.inputs[0]);link(f0.outputs[0],mix.inputs[0]);link(t.outputs[0],mix.inputs[1])
        link(p.outputs[0],mix.inputs[2]);link(mix.outputs[0],out.inputs[0])
    if n in ['Leather','AirbagCover']:
        put(p,'Coat Weight',.14)
        put(p,'Coat Roughness',.38)
    if n in ['Leather','AirbagCover','Headliner','Flocking','DashPad','Rubber','Liner']:
        ns=m.node_tree.nodes;link=m.node_tree.links.new
        texture=ns.new('ShaderNodeTexNoise')
        texture.inputs['Scale'].default_value=89 if n=='AirbagCover' else 212
        bump=ns.new('ShaderNodeBump');bump.inputs['Distance'].default_value=.00015
        bump.inputs['Strength'].default_value=.49 if n in ['AirbagCover','Leather'] else .32
        link(texture.outputs['Fac'],bump.inputs['Height']);link(bump.outputs[0],p.inputs['Normal'])
    if n in ['Alloy','Chrome']:
        put(p,'Coat Weight',.28)
        put(p,'Coat Roughness',.185)
    if n=='Floor':map_surface(m,p,'floor',1.48,(.36,.225))
    if n=='Concrete':map_surface(m,p,'concrete',1.7,(.84,.6))
    if n=='Wall':map_surface(m,p,'wall',.88,(.86,.59))
    # Small instruments and signs need to glow on screen and in reflections.
    # Treating hundreds of tiny strokes as light sources adds unstable caustic
    # samples to the floor and the glass. Overhead panels drive the illumination.
    if n in ['Exit','DashGreen','Etch','Pointer'] and hasattr(m.cycles,'emission_sampling'):
        m.cycles.emission_sampling='NONE'
    if n=='PierCap':
        put(p,'Emission Color',(.248,.283,.289,1.0))
        ray=m.node_tree.nodes.new('ShaderNodeLightPath')
        m.node_tree.links.new(ray.outputs['Is Camera Ray'],p.inputs['Emission Strength'])
        if hasattr(m.cycles,'emission_sampling'):m.cycles.emission_sampling='NONE'
    if n=='Fluorescent':
        put(p,'Emission Color',(.865,.935,1,1));put(p,'Emission Strength',26)
        if hasattr(m.cycles,'emission_sampling'):m.cycles.emission_sampling='NONE'
    if n.startswith('Mirror_'):
        put(p,'Base Color',(.87,.9,.946,1));put(p,'Metallic',1);put(p,'Roughness',.001)
for m in bpy.data.materials:tune(m)
def light(name,pos,size,power,tint):
    d=bpy.data.lights.new(name,type='AREA')
    d.energy=power;d.shape='RECTANGLE';d.size=size[0];d.size_y=size[1];d.color=tint
    l=bpy.data.objects.new(name,d);scene.collection.objects.link(l)
    l.location=cv(pos)
    return l
for j in range(-4,6):
    for i,z in enumerate((-8.586,-2.889,2.18)):
        light('LED',(j*5.28-1.5,2.882,z),(1.25,.146),84 if i==1 else 71,(.85,.929,1) if j%3 else (1,.936,.879))
fill=light('Dashboard bounce',(-.25,1.329,-1.75),(.709,.383),2.74,(.94,.963,1))
fill.parent=objects['Hero']
fill.data.specular_factor=.41
fill.visible_glossy=False
camdata=bpy.data.cameras.new('Gate')
camdata.clip_start=.014;camdata.clip_end=92
cam=bpy.data.objects.new('Camera',camdata)
scene.collection.objects.link(cam)
scene.camera=cam
ceil=objects['Ceiling']
roof=list(ceil.children_recursive)
def setcamera(k):
    d=f['cameras'][k]
    cam.location=cv(d['pos'])
    direction=cv(d['at'])-cam.location
    cam.rotation_euler=direction.to_track_quat('-Z','Y').to_euler()
    if d.get('up'):cam.rotation_euler=(0,0,0)
    cam['rear_display_flip']=int(d.get('flipped',False))
    camdata.clip_start=.154 if k=='wheel' else (.095 if d.get('inside') else .014)
    camdata.type='ORTHO' if 'orthographic' in d else 'PERSP'
    camdata.sensor_fit='HORIZONTAL'
    camdata.angle=2*math.atan(math.tan(math.radians(d['fov'])/2)*16/9)
    if 'orthographic' in d:camdata.ortho_scale=d['orthographic']*16/9
    for o in roof:o.visible_camera=not d.get('cut',False)
    scene.view_settings.exposure=args.exposure+(.67 if d.get('inside') else 0)
    return d
def pose(f):
    for key,values in f['transforms'].items():
        o=objects[key]
        xyz,rot,scale=values
        o.location=cv(xyz);o.rotation_mode='QUATERNION';o.rotation_quaternion=cq(rot)
        o.scale=(scale[0],scale[2],scale[1])
    for n,a in [('Reverse',2 if f['gear']=='R' else 0),('Brake',.09+4*f['brake'])]:
        m=material(n)
        if m:put(principled(m),'Emission Strength',a)
if args.maps:
    for obj in objects['Hero'].children_recursive:obj.hide_render=True
    camdata.type='PANO'
    camdata.panorama_type='EQUIRECTANGULAR'
    cam.location=cv((1.25,1.21,-2.549))
    cam.rotation_euler=(math.pi/2,0,0)
    scene.render.resolution_y=args.width//2
    scene.render.filepath=str(dest/'probe.png')
    if args.clobber or not (dest/'probe.png').exists():
        bpy.ops.render.render(write_still=True)
        print('DONE probe.png',flush=True)
    # A second primary-ray pass captures the static diffuse floor and
    # contact shadows. Moving cars get their own dynamic contact in WebGL.
    for obj in scene.objects:
        if obj.type=='MESH':obj.visible_camera=obj.name.startswith('Foundation_Floor')
    p=principled(material('Floor'))
    for name in ['Roughness','Normal']:
        for lk in list(p.inputs[name].links):p.id_data.links.remove(lk)
    put(p,'Roughness',.94)
    put(p,'Metallic',0)
    camdata.type='ORTHO';camdata.ortho_scale=54
    cam.location=cv((0,9,-2.7));cam.rotation_euler=(0,0,0)
    scene.render.resolution_y=args.width//3
    scene.render.filepath=str(dest/'ground.png')
    if args.clobber or not (dest/'ground.png').exists():
        bpy.ops.render.render(write_still=True)
        print('DONE ground.png',flush=True)
    for obj in scene.objects:obj.visible_camera=True
    for obj in objects['Hero'].children_recursive:obj.hide_render=False
if args.matte:
    for obj in objects['Hero'].children_recursive:obj.hide_render=True
if args.save:
    if args.shots:raise ValueError('Save with --save --shots "" in a separate process')
    exec((tool/'scripts/blender/editable.py').read_text())
def picture_state(f):
    # An exact hold is common while checking the stationary car. Share
    # renders only if optics, camera, pose and both lamps are identical.
    return (f['shot'], f['cameras'][f['shot']], f['transforms'], f['gear'], f['brake'])
for item in args.shots.split(','):
    if not item:continue
    key,part=item.split(':')
    interval=list(map(int,part.split('-')))
    for i in (interval if len(interval)==1 else range(interval[0],interval[1]+1,interval[2] if len(interval)>2 else 1)):
        filename=dest/(key+'-%04d.png'%i)
        if not args.clobber and filename.exists():continue
        f=frames[i]
        if key=='film' and i>interval[0] and not args.clobber:
            before=dest/('film-%04d.png'%(i-1))
            if before.exists() and picture_state(f)==picture_state(frames[i-1]):
                os.link(before,filename)
                print('HOLD',filename.name,'same render state',i-1,flush=True)
                continue
        pose(f);setcamera(f['shot'] if key=='film' else key)
        now=time.monotonic()
        scene.render.filepath=str(filename.with_suffix('.writing.png'))
        bpy.ops.render.render(write_still=True)
        P(scene.render.filepath).replace(filename)
        print('DONE',filename.name,round(time.monotonic()-now,3),flush=True)
