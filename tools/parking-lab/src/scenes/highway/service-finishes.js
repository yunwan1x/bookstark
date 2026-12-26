import * as T from 'three'
import {tex,sheet,label} from '../city/geom.js'

// Interior lighting is confined to the room. The strips are reflected
// analytically in the polished floor, avoiding a second render of the
// whole motorway, especially on phones.
export function indoorFinishes({materials,textures,origin}){
  const axis=new T.Vector4(Math.cos(origin.yaw),Math.sin(origin.yaw),origin.crossSlope,Math.tan(origin.gradeAngle))
  const mural=sheet(1024,544,c=>{
    c.fillStyle='#d8dbc9';c.fillRect(0,0,1024,544)
    c.fillStyle='#be5634';c.beginPath();c.arc(758,162,85,0,2*Math.PI);c.fill()
    if(textures.ridge){
      c.globalAlpha=.44
      c.drawImage(textures.ridge,-528,46,1584,469)
      c.globalAlpha=1
      c.drawImage(textures.ridge,0,173,1224,374)
    }
    label(c,'云栖山色',212,124,64,'#264539',328)
    label(c,'Y U N Q I    /    山 间 驿 站',213,191,22,'#4b655e',314)
  })
  materials.mural=new T.MeshBasicMaterial({map:tex(mural),side:T.DoubleSide})
  const setup=(shader,ground=false)=>{
    const vary='varying vec3 roomNormal,roomPoint,roomView;\n'
    shader.uniforms.roomAxis={value:axis}
    shader.vertexShader=vary+'uniform vec4 roomAxis;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec2 r=roomAxis.xy, f=vec2(r.y,-r.x);
      vec2 st=vec2(dot(r,position.xz),dot(f,position.xz));
      roomPoint=vec3(st.x,position.y-dot(st,roomAxis.zw),st.y);
      roomNormal=vec3(dot(normal.xz,r),normal.y,dot(normal.xz,f));
      vec3 eye=(cameraPosition-modelMatrix[3].xyz)*mat3(modelMatrix);
      vec2 q=vec2(dot(r,eye.xz),dot(f,eye.xz));
      roomView=vec3(q.x,eye.y-dot(q,roomAxis.zw),q.y)-roomPoint;
      ${ground?'roomPoint.xz=uv;':''}
    `)
    shader.fragmentShader=vary+shader.fragmentShader
  }
  const lit=materials.indoor=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  lit.onBeforeCompile=shader=>{
    setup(shader)
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 n=roomNormal*inversesqrt(max(.00001,dot(roomNormal,roomNormal)));
      vec3 p=roomPoint;
      float key=.79+.23*n.y-.12*n.x+.04*n.z;
      float falloff=.51+.49*smoothstep(.12,1.33,p.y);
      vec2 delta=abs(fract((p.xz-vec2(59.,-2.))/4.+.5)-.5)*4.;
      float wash=.39*exp(-dot(delta,delta)*.72);
      float light=key*falloff*(.805+wash+.334*(1.-smoothstep(56.,66.,p.x)));
      light*=1.-.17*smoothstep(3.7,4.5,p.y)*(1.-wash);
      diffuseColor.rgb*=vec3(1.06,.978,.886)*light;
    `)
  }
  const marble=materials.counter=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,map:tex(textures.marble,true)})
  marble.onBeforeCompile=shader=>{
    setup(shader)
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 n=abs(roomNormal)*inversesqrt(max(.00001,dot(roomNormal,roomNormal)));
      vec2 uv=n.y>.6?roomPoint.xz:vec2(n.x>.6?roomPoint.z:roomPoint.x,roomPoint.y);
      vec3 grain=texture2D(map,uv*vec2(.211,.156)).rgb;
      diffuseColor.rgb*=vec3(.59,.582,.568)+.694*grain+.19*n.y;
    `)
  }
  const tile=materials.tile=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,map:tex(textures.limestone,true,8)})
  tile.onBeforeCompile=shader=>{
    setup(shader,true)
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 p=roomPoint.xz;
      vec3 grain=texture2D(map,p*.286).rgb;
      float v=clamp(.832+1.638*(grain.r-.473),.35,1.11);
      vec3 N=normalize(roomView);
      vec2 beam=-N.xz/max(N.y,.049);
      vec2 hit=p+beam*4.148;
      float room=step(56.7,hit.x)*step(hit.x,72.6)*step(-4.,hit.y)*step(hit.y,24.);
      vec2 edge=max(abs(p-vec2(64.6,10.))-vec2(7.32,13.45),0.);
      float ao=1.-.48*clamp(length(edge),0.,1.);
      vec2 desk=max(vec2(0.),abs(p-vec2(68.745,10.5))-vec2(.386,2.886));
      vec2 tea=max(vec2(0.),abs(p-vec2(68.29,0.))-vec2(.419,2.705));
      vec2 gift=max(vec2(0.),abs(p-vec2(68.52,18.557))-vec2(1.21,1.505));
      float depth=p.x-56.7;
      float daylight=1.-smoothstep(1.,8.4,depth);
      float mullion=abs(fract((p.y+.327*depth)*.5+.5)-.5)*2.;
      float bars=smoothstep(.016,.148+.042*depth,mullion);
      float sunlight=daylight*(.331+.395*bars);
      float occlusion=min(dot(desk,desk),min(dot(tea,tea),dot(gift,gift)));
      ao*=1.-.405*exp(-1.284*occlusion);
      float rim=pow(1.-clamp(N.y,0.,1.),3.);
      float blur=clamp(.14+length(fwidth(hit))*.45,.09,.91);
      float win=(56.7-p.x)/min(beam.x,-.001);
      float row=p.y+win*beam.y;
      float glass=(1.-smoothstep(3.82,4.29,win))*smoothstep(.0,.25,win)
        *smoothstep(-4.,-3.3,row)*(1.-smoothstep(23.3,24.,row));
      float pane=smoothstep(.018,.164,abs(fract(row*.5+.5)-.5));
      vec2 box=abs(fract((hit-vec2(59.,-2.))/4.+.5)-.5)*4.;
      float disc=1.-smoothstep(.131,.131+blur,length(box));
      float strip=1.-smoothstep(.051,.051+blur,abs(abs(hit.y-10.)-3.316));
      float glare=(.411+rim*.5)*room*(disc+.6*strip)*(.34/(.29+blur));
      vec3 mirror=vec3(.352,.426,.471)*glass*pane*(.45+rim);
      float warm=exp(-abs(abs(p.y-10.)-3.316)*1.17);
      vec2 delta=abs(fract((p-vec2(59.,-2.))/4.+.5)-.5)*4.;
      float pool=exp(-dot(delta,delta)*.612);
      diffuseColor.rgb*=v*ao*(vec3(.623,.622,.615)+vec3(1.,.986,.938)*sunlight
        +vec3(1.,.851,.62)*(.264*pool+.157*warm));
      diffuseColor.rgb+=(.223+.697*grain.r)*ao*(mirror+vec3(1.,.794,.512)*glare);
    `)
  }
}
