import * as T from 'three'
import {axlesFor,trucks} from '../sim/runway.js'
import {a380} from '../sim/models.js'
import {landingThreshold} from '../sim/regions.js'
import {mesh,randomSequence} from './primitives.js'
import {surfaceBatch} from './structures.js'
import {canvas} from './terrain.js'
import {coverage,runwayBed} from './runway-surface.js'

// Main-gear centres and dual spacing in metres, from the manufacturers'
// airport planning manuals §7.2. Collapse successive axles on the same
// path into one pressure envelope. Model only main-gear spin-up marks.
// Landing masses, fleet mix and service history are illustrative, not logs.
const fleet={
  a320:{trucks:[[-3.795,0],[3.795,0]],half:.465,width:.338,tonnes:65,wheels:4,axles:1},
  b777:{trucks:[[-5.485,0],[5.485,0]],half:.70,width:.414,tonnes:221,wheels:12,axles:3},
  b748:{trucks,half:.595,width:.414,tonnes:272,wheels:16},
  a380:{trucks:a380.trucks,half:a380.mainHalfTrack,width:.414,tonnes:a380.masses.final/1000,wheels:20}
}
const traffic={
  hk:{a320:84,b777:76,b748:24,a380:8},
  tokyo:{a320:108,b777:76,b748:8}
}
const runIn=127

// A representative traffic sample for one landing direction since cleaning.
// Neither the current aircraft nor the weather participates in the seed.
// x is pilot-right and d the distance inward from the landing threshold.
export function rubberHistory(r,reverse,visit){
  const hk=r.id==='hk'
  const rand=randomSequence((hk?372:1489)+(reverse?797:0))
  const spread=()=>rand()+rand()+rand()+rand()-2
  for(const [model,count] of Object.entries(traffic[hk?'hk':'tokyo']))for(let i=0;i<count;i++){
    const gear=fleet[model]
    // A bell-shaped touchdown cluster, with some longer floats. Do not
    // concentrate deposits at the threshold or smear them over the stop end.
    const touch=T.MathUtils.clamp((reverse?404:445)+191*spread()+151*rand()**4,170,832)
    const lateral=2.18*spread(),yaw=.029*spread()
    const slope=.16*yaw-.0015*lateral+.002*spread()
    const sin=Math.sin(yaw),cos=Math.cos(yaw)
    const bank=(rand()+rand()-1)*.92
    const impact=(.73+rand()*.54)*gear.tonnes/gear.wheels/17.5
    const age=.43+.57*rand()
    for(const [x,z] of gear.trucks){
      if(!x)continue
      // Positive bank loads the right gear first. Keep both tyres on each
      // truck coherent, including the small longitudinal stagger from yaw.
      const side=bank*Math.sign(x)
      const delay=13*Math.max(0,-side)+Math.max(0,3-z)*rand()
      const d=touch-z*cos-x*sin+delay
      const across=lateral+x*cos-z*sin+slope*delay
      const axles=gear.axles??axlesFor({model},x).length
      const load=impact*(1+.34*side)
      const width=gear.width*(.79+.17*load)
      const length=29+22*load+14*axles+83*rand()**2
      const peak=Math.min(.84,(.16+.14*axles)*age*load)
      visit({model,x:across,d,yaw,slope,half:gear.half,width,length,peak,load})
    }
  }
}

// Pack two independent 24 × 1024 m end zones into the previous single
// 768 × 2048 texture. A metre across gets 32 texels. Keep the weaker,
// longer polishing tail distinct from the short initial rubber deposit.
function coverageMap(r){
  const paper=canvas(768,2048),ctx=paper.getContext('2d')
  ctx.scale(32,1)
  for(const reverse of [false,true]){
    rubberHistory(r,reverse,track=>{
      const {yaw,slope,half,width,length,peak}=track
      const x=12+track.x,s=track.d-runIn+(reverse?1024:0)
      const sin=Math.sin(yaw),cos=Math.cos(yaw)
      ctx.save()
      ctx.transform(cos,-sin,slope,1,x*(1-cos)-s*slope,x*sin)
      const fade=ctx.createLinearGradient(0,s,0,s+length)
      const stop=(t,a)=>fade.addColorStop(t,'rgba(17,19,21,'+peak*a+')')
      stop(0,0)
      stop(1.5/length,1)
      stop(7/length,.83)
      stop(.27,.41)
      stop(.62,.138)
      stop(1,0)
      ctx.fillStyle=fade
      for(const side of [-1,1])ctx.fillRect(x+side*half-width/2,s,width,length)
      ctx.restore()
    })
  }
  const map=new T.CanvasTexture(paper)
  map.anisotropy=8
  return map
}

export function runwayWear(root,r,strip,wet){
  const centre=runIn+512
  const ends=new T.Vector4(.27,landingThreshold(r)+centre,-.34,landingThreshold(r,true)-centre)
  const {material}=strip
  const map=coverageMap(r)
  material.roughnessMap=map
  strip.userData.rubberEnds=ends
  if(wet)return
  const rubberEnds={value:ends}
  material.onBeforeCompile=shader=>{
    shader.uniforms.rubberEnds=rubberEnds
    shader.fragmentShader='uniform vec4 rubberEnds;\n'+shader.fragmentShader
      .replace('#include <roughnessmap_fragment>',`
        ${runwayBed}
        diffuseColor.rgb*=1.-.41*joint-.24*groove;
        float roughnessFactor=clamp(.62+.53*grit-.118*rubber+.072*joint+.045*groove,.48,.84);
      `)
  }
  // Dry paint is a separate surface. Overlay both ends in one draw so
  // deposits cross the white markings too, without darkening them twice.
  const batch=surfaceBatch()
  for(const [x,s] of [[ends.x,ends.y],[ends.z,ends.w]]){
    const a=x-12,b=x+12,c=s+512,d=s-512
    batch.quad([a,.017,-c],[a,.017,-d],[b,.017,-d],[b,.017,-c],0xffffff,
      [a/18,c/18,a/18,d/18,b/18,d/18,b/18,c/18])
  }
  const mat=new T.MeshBasicMaterial({map,color:0x111315,opacity:.74,transparent:true,
    depthWrite:false,polygonOffset:true,polygonOffsetUnits:-9,polygonOffsetFactor:-.42})
  mat.userData.textures=[material.map]
  mat.onBeforeCompile=shader=>{
    shader.uniforms.rubberEnds=rubberEnds
    shader.uniforms.runwayGrain={value:material.map}
    shader.fragmentShader='uniform vec4 rubberEnds; uniform sampler2D runwayGrain;\n'+
      shader.fragmentShader.replace('#include <map_fragment>',`
        vec2 field=vMapUv*vec2(18.,-18.);
        float station=-field.y;
        float grit=texture2D(runwayGrain,vMapUv).r;
        float rubber=0.;
        ${coverage('map')}
        diffuseColor.a*=rubber;
      `)
  }
  mesh(root,batch.geometry(),mat).name='Runway rubber'
}
