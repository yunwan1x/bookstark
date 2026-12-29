import {atmosphere} from './atmosphere.js';
import {landmarkMatrixStaging} from '../landmarks/landmark-kit.js';

// Owner-local retained rows. Same Float32 conversion as the original renderer
// setter, but the ordinary x/z bounds and culling remain full JS Numbers.
const rushMatrixPageRows=256,rushMatrixRowLimit=(1<<24)/16;
function retainRushMatrix(store,matrix){
  if(!store||store.blocked||store.count>=rushMatrixRowLimit)return -1;
  const values=matrix.elements;
  if(!Array.isArray(values)||Object.getPrototypeOf(values)!==Array.prototype||values.length!==16)return -1;
  for(let i=0;i<16;i++){
    if(!Object.hasOwn(values,i)||typeof values[i]!=='number'||!Number.isFinite(values[i])||!Number.isFinite(Math.fround(values[i])))return -1;
  }
  const index=store.count,pageIndex=Math.floor(index/rushMatrixPageRows),offset=(index%rushMatrixPageRows)*16;
  let page=store.pages[pageIndex];
  if(!page){
    try{page=new Float32Array(rushMatrixPageRows*16);}
    catch(error){
      if(!(error instanceof RangeError))throw error;
      store.blocked=true;return -1;
    }
    store.pages.push(page);
  }
  page.set(values,offset);store.count++;return index;
}

// Place small reeds on the water side of irregular shorelines. Paved fountains and
// rectangular pools keep their existing edges. Banks share a two-sided rush mesh.
export function shoreline(T,scene,features,ground,inViewBounds,{reuseRetainedRushMatrices=false}={}){
  let lake;
  const wave={value:0},daylight={value:1};
  const bins=new Map(),cellSize=72,verts=[],colors=[],tint=new T.Color(),pose=new T.Object3D();
  const cell=(x,z)=>Math.floor(x/cellSize)+','+Math.floor(z/cellSize);
  let total=0;
  const retained=reuseRetainedRushMatrices===true&&landmarkMatrixStaging(T,pose)&&
    pose.matrix.constructor===T.Matrix4&&typeof pose.matrix.fromArray==='function'&&
    pose.matrix.fromArray===T.Matrix4?.prototype?.fromArray&&typeof pose.matrix.toArray==='function'&&
    pose.matrix.toArray===T.Matrix4?.prototype?.toArray?{pages:[],count:0,blocked:false}:null;
  function piece(points,color){
    verts.push(...points);tint.set(color);
    for(let i=0;i<points.length;i+=3)colors.push(tint.r,tint.g,tint.b);
  }
  function rush(x,z,scale,angle){
    if(!inViewBounds(x,z))return;
    pose.position.set(x,ground(x,z)+.005,z);pose.rotation.y=angle;pose.scale.setScalar(scale);
    pose.updateMatrix();
    const key=cell(x,z),bin=bins.get(key)??[];
    const staged=retainRushMatrix(retained,pose.matrix);
    if(staged<0)bin.push({x,z,matrix:pose.matrix.clone()});
    else bin.push({x,z,staged});
    bins.set(key,bin);total++;
  }
  for(let n=0;n<23;n++){
    const a=n*2.39996,reach=.12+.046*(n%7),x=Math.cos(a)*reach,z=Math.sin(a)*reach;
    const h=.34+.073*(n%8),w=.018+.006*(n%3),dx=Math.cos(a)*.16,dz=Math.sin(a)*.16;
    const strip=[x-w,0,z,x+w,0,z,x+w+dx,h*.69,z+dz,x-w,0,z,x+w+dx,h*.69,z+dz,x-w+dx,h*.69,z+dz,
      x-w+dx,h*.69,z+dz,x+w+dx,h*.69,z+dz,x+dx*2,h,z+2*dz];
    piece(strip.slice(0,18),n%2?'#657752':'#778557');
    piece(strip.slice(18),n%3?'#95a568':'#b3a269');
    if(n%5===0){
      const top=h+.21,tx=x+dx*.73,tz=z+dz*.73,sw=.009;
      piece([x-sw,0,z,x+sw,0,z,tx+sw,top,tz,x-sw,0,z,tx+sw,top,tz,tx-sw,top,tz],'#7d8053');
      for(const [u,v] of [[.025,0],[0,.025]]){
        piece([tx-u,top-.106,tz-v,tx+u,top-.106,tz+v,tx+u,top+.063,tz+v,
          tx-u,top-.106,tz-v,tx+u,top+.063,tz+v,tx-u,top+.063,tz-v],'#8e7550');
      }
    }
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
  for(const [kind,id,name,,,ring] of features){
    if(String(id)==='304107293'&&kind==='water'){
      const points=ring.slice();if(points[0][0]===points.at(-1)[0]&&points[0][1]===points.at(-1)[1])points.pop();
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points.flatMap(([x,z])=>[x,ground(x,z)+.137,z]),3));
      g.setIndex(T.triangulate(points.flat()));const m=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{wave,daylight},
       vertexShader:'varying vec3 lakeWorld;void main(){lakeWorld=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
       fragmentShader:`varying vec3 lakeWorld;uniform float wave,daylight;
        void main(){vec2 p=lakeWorld.xz;vec3 v=normalize(cameraPosition-lakeWorld);
          float ripple=sin(p.x*4.1+p.y*3.7+wave*1.8+.65*sin(p.y*1.1))+sin(p.x*2.7-p.y*6.2+wave*2.2);
          float fresnel=pow(1.-clamp(v.y+.029*ripple,0.,1.),3.);
          vec3 water=mix(vec3(.042,.137,.115),vec3(.30,.48,.52),fresnel);
          float highlight=smoothstep(1.3,1.92,ripple)*(.45+.55*sin(p.x*.81+p.y*.27));
          gl_FragColor=vec4((water+vec3(.08,.10,.10)*highlight)*daylight,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`});
      lake=new T.Mesh(g,m);lake.name='奥体人工湖水面';scene.add(lake);
    }
    if(kind!=='water'||ring.length<15||/喷泉|泳池|水厂/.test(name))continue;
    let area=0,perimeter=0;
    for(let j=0;j<ring.length;j++){const a=ring[j],b=ring[(j+1)%ring.length];area+=a[0]*b[1]-b[0]*a[1];perimeter+=Math.hypot(a[0]-b[0],a[1]-b[1]);}
    if(Math.abs(area)<450||perimeter<100)continue;
    const side=Math.sign(area);let distance=0,at=6;
    for(let i=0;i<ring.length;i++){
      const [x,z]=ring[i],[X,Z]=ring[(i+1)%ring.length],dx=X-x,dz=Z-z,len=Math.hypot(dx,dz);
      while(at<distance+len){const f=(at-distance)/len,seed=Math.floor(at)*.752+i*2.323,offset=.65+.24*Math.sin(seed);
        const a=x+dx*f-side*dz/len*offset,b=z+dz*f+side*dx/len*offset;
        rush(a,b,.65+.43*(.5+.5*Math.sin(seed*3)),seed);
        if(Math.sin(seed*1.87)>.29){
          const beside=1.22+Math.sin(seed*.79)*.44;
          const X=a+dx/len*beside,Z=b+dz/len*beside;
          if(Math.abs(ground(X,Z)-ground(a,b))<.38)rush(X,Z,.52+.21*Math.abs(Math.cos(seed)),seed+.94);
        }
        at+=8+5*(1+Math.sin(seed));}
      distance+=len;
    }
  }
  const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.96});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.rushTime=atmosphere.time;
    shader.uniforms.rushRain=atmosphere.wet;
    shader.vertexShader='uniform float rushTime,rushRain;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
      vec2 clump=instanceMatrix[3].xz;
      float gust=sin(rushTime*1.96+dot(clump,vec2(.09,.06)))+.34*sin(rushTime*3.82+position.y*2.);
      float flex=position.y*position.y*gust*(.045+.106*rushRain);
      transformed.x+=flex;
      transformed.z+=flex*.53;`);
  };
  const mesh=new T.InstancedMesh(geo,mat,Math.max(1,total));mesh.name='水岸 · 芦苇浅滩';mesh.count=0;
  mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.visible=false;scene.add(mesh);
  let cx=Infinity,cz=Infinity,oldRadius=-1,scratch=null;
  return (x,z,overview,smooth,t,stage)=>{
    if(lake){lake.visible=Math.hypot(x-690,z+1967)<235;wave.value=t;daylight.value=[.78,1,.68,.22][stage]??1;}
    const radius=overview?0:smooth?95:145;if(oldRadius===radius&&Math.hypot(cx-x,cz-z)<8)return;
    oldRadius=radius;cx=x;cz=z;let count=0;
    if(radius){
      const left=Math.floor((x-radius)/cellSize),right=Math.floor((x+radius)/cellSize);
      const top=Math.floor((z-radius)/cellSize),bottom=Math.floor((z+radius)/cellSize),limit=radius*radius;
      for(let ix=left;ix<=right;ix++)for(let iz=top;iz<=bottom;iz++){
        for(const p of bins.get(ix+','+iz)??[]){
          if((p.x-x)**2+(p.z-z)**2<limit){
            if(p.staged===undefined)mesh.setMatrixAt(count++,p.matrix);
            else{
              const page=retained.pages[Math.floor(p.staged/rushMatrixPageRows)];
              (scratch??=new T.Matrix4()).fromArray(page,(p.staged%rushMatrixPageRows)*16);
              mesh.setMatrixAt(count++,scratch);
            }
          }
        }
      }
    }
    mesh.count=count;mesh.visible=!!count;
    if(count){
      const a=mesh.instanceMatrix;
      a.clearUpdateRanges();
      a.addUpdateRange(0,count*a.itemSize);
      a.needsUpdate=true;
    }
  };
}
