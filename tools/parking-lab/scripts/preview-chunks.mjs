import {radioLicense} from './radio-presets.mjs'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {basename,dirname,join,relative,resolve,sep} from 'node:path'

// These are real source façades/dependency roots, not additional scripts
// loaded in the page. Only outputs reachable from preview-main are exported.
const anchors=[
  'preview=src/preview-main.mjs',
  'driver-ui=src/controls/driving-input.js','driver-profile=src/controls/drivers.js',
  'physics=src/physics/physics.js','motor=src/physics/motor.js',
  'garage=src/scenes/garage/garage.js','outdoor=src/scenes/outdoor/outdoor-world.js','highway=src/scenes/highway/highway-world.js',
  'city=src/scenes/city/city-world.js',
  'lighting=src/rendering/parking-light.js','optics=src/vehicles/vehicle-optics.js',
  'vehicle=src/vehicles/cars.js','render=src/rendering/render.js'
]
const groups={
  'driver-control':/^(?:driving-input|wheel-input|quick-steer|free-look|head)/,
  'driver-profile':/^(?:drivers|human-profile|adjust-seat|seat-limits)/,
  'vehicle-physics':/^(?:physics|motor|sweep|tire-load|vehicle-outline|footprint)/,
  'vehicle-models':/^(?:cars|fleet|mod-mesh|mesh-packet|cn-shell|cabin3d|alloys)/,
  'garage-scene':/^(?:garage|layout|court)/,
  'outdoor-scene':/^(?:outdoor|street|courtyard)/,
  'city-scene':/^(?:city-|coach|scenery|panels|furniture|people|pavement|geom|route|flow)/,
  'highway-scene':/^highway(?!-(?:light|radiance|glass))/,
  'vehicle-lighting-optics':/^(?:world-light|garage-light|parking-light|highway-light|highway-radiance|highway-glass|vehicle-optics|optics)/,
  'render-views':/^(?:render|windscreen|mirror|sensor|convex|rear-feed|display|dashboard)/,
  'application':/^(?:main|preview-main)/
}
const slash=p=>p.split(sep).join('/')
const modulePath=(from,to)=>{
  const p=slash(relative(dirname(from),to))
  return p.startsWith('.')?p:'./'+p
}

export function exportPreviewChunks(preview,engine){
  const temp=mkdtempSync(join(tmpdir(),'parking-chunks-'))
  try{
    const output=join(temp,'out'),meta=join(temp,'meta.json')
    const engineSpecifier='@parking/three-engine'
    const engineRelative='./'+basename(engine.url)
    execFileSync(process.env.ESBUILD||'esbuild',[
      ...anchors,'--bundle','--minify','--charset=utf8','--format=esm','--splitting',
      '--out-extension:.js=.mjs','--outdir='+output,'--metafile='+meta,'--entry-names=[name]',
      '--chunk-names=chunks/[name]-[hash]','--define:import.meta.url=undefined',
      '--alias:three='+engineSpecifier,'--external:'+engineSpecifier
    ],{stdio:['ignore','ignore','pipe'],maxBuffer:5000000})
    const outputs=new Map(Object.entries(JSON.parse(readFileSync(meta,'utf8')).outputs).map(([path,value])=>[resolve(path),value]))
    const entry=join(output,'preview.mjs'),active=new Set(),finished=new Map()
    function emit(path){
      const previous=finished.get(path)
      if(previous)return previous
      if(active.has(path))throw Error('预览分块输出存在循环：'+basename(path))
      const item=outputs.get(path)
      if(!item)throw Error('预览分块输出不完整：'+basename(path))
      active.add(path)
      let js=readFileSync(path,'utf8')
      const imports=new Set(),rewrites=new Map()
      for(const i of item.imports){
        if(i.external){
          if(i.path!==engineSpecifier)throw Error('禁止外部依赖：'+i.path)
          imports.add(engine.url)
          rewrites.set(engineSpecifier,engineRelative)
        }else{
          const target=resolve(i.path),child=emit(target),oldSpec=modulePath(path,target),newSpec='./'+basename(child.url)
          imports.add(child.url)
          rewrites.set(oldSpec,newSpec)
        }
      }
      for(const [from,to] of rewrites){
        const variants=[['"'+from+'"','"'+to+'"'],["'"+from+"'","'"+to+"'"]]
        if(!variants.some(([old])=>js.includes(old)))throw Error('预览分块引用无法定位：'+from)
        for(const [old,next] of variants)js=js.replaceAll(old,next)
      }
      const sources=Object.entries(item.inputs).filter(([,value])=>value.bytesInOutput>0).map(([name])=>name)
      if(sources.includes('../radio/web/lib/hls.min.js'))js+='\n/* HLS.js license and notices\n'+radioLicense()+'*/\n'
      const responsibilities=Object.entries(groups).filter(([,re])=>sources.some(s=>re.test(basename(s)))).map(([group])=>group)
      const asset=preview.asset('mjs',Buffer.from(js),{role:path===entry?'application':'chunk',imports:[...imports].sort(),groups:responsibilities,sources})
      finished.set(path,asset)
      active.delete(path)
      return asset
    }
    return emit(entry)
  }finally{
    // This isolated esbuild folder is created for each run and not shared.
    rmSync(temp,{recursive:true,force:true})
  }
}
