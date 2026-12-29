import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {production} from './dirs.mjs'
import fs from 'node:fs'
import {buildStage} from '../src/scene/stage.js'
import {bay} from '../src/courses/bay.js'
import {viewOf} from '../src/scene/cameras.js'
const b=bay()
const load=async n=>{
 const bytes=fs.readFileSync(production+'/master/'+n+'.glb')
 return (await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')).scene
}
const stage=buildStage(await load('vehicles'),await load('garage'),b)
const ray=new T.Raycaster()
for(const o of stage.root.children)o.traverse(n=>{if(n.isMesh)n.material.side=T.DoubleSide})
function check(cam,x,y){
 const q=new T.PerspectiveCamera(cam.fov,16/9,.01,75)
 q.position.copy(cam.pos);q.lookAt(cam.at);q.updateMatrixWorld()
 ray.setFromCamera(new T.Vector2(x*2-1,1-y*2),q)
 const hits=ray.intersectObject(stage.hero,true).slice(0,5)
 const at=ray.ray.at(.844,new T.Vector3()).applyMatrix4(stage.hero.matrixWorld.clone().invert()).toArray().map(n=>n.toFixed(3)).join(',')
 console.log(cam.key,at,x,y,hits.map(h=>h.object.name+': '+h.point.clone().applyMatrix4(stage.hero.matrixWorld.clone().invert()).toArray().map(x=>x.toFixed(3))).join('  '))
}
const extra=process.argv.slice(2)
const patterns=extra.length?[[extra[0],+extra[1],extra.slice(2).map(p=>p.split(',').map(Number))]]:[['driver',78,[[.319,.582],[.327,.582],[.323,.57],[.305,.55],[.31,.62]]],['right',240,[[.35,.55],[.38,.54],[.5,.5],[.57,.425]]],['wheel',314,[[.2125,.186],[.309,.181],[.321,.165],[.295,.147],[.305,.184],[.086,.48],[.82,.497],[.762,.49],[.867,.49],[.815,.443],[.815,.551],[.817,.298],[.746,.68],[.874,.68]]]]
for(const [key,i,uvs] of patterns){
 const f=b.frames[i];stage.setFrame(f);stage.root.updateMatrixWorld()
 const v=viewOf(f,key)
 for(const uv of uvs)check(v,...uv)
}
