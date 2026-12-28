// Optional offline texture import. The game and ordinary builds use the
// checked-in WebP assets. Requires curl and libvips, never a runtime API key.
import {execFileSync} from 'node:child_process'
import {mkdirSync,existsSync,readFileSync,statSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const cache=resolve(process.env.ORBIT_CACHE||'../../artifacts/flight-sim/orbit-cache')
mkdirSync(cache,{recursive:true})
const base='https://assets.science.nasa.gov/content/dam/science/'
function input(name,path,sha){
  const file=resolve(cache,name)
  if(!existsSync(file))execFileSync('curl',['-fsSL','--retry','2',base+path,'-o',file])
  if(createHash('sha256').update(readFileSync(file)).digest('hex')!==sha)throw Error('Source changed: '+name)
  return file
}
const day=input('day.jpg','esd/eo/images/bmng/bmng-topography/july/world.topo.200407.3x5400x2700.jpg',
  '85a24885616097b5e06532b7d8e30fa5d749a782e70ea55971dd8539a0899206')
const night=input('night-hi.jpg','esd/eo/images/imagerecords/144000/144898/BlackMarble_2016_01deg.jpg',
  'd87de751a264e4f8ff69c68de5dab9606daee87a6f15ae743c93200743bd7ec1')
const svs='cds/svs/a000000/a003600/a003615/'
const sky=input('sky.tif',svs+'flat_earth03.tif','62c109355aef5272a184ef7b25bb3b70817136b330376f7bcf257ee6d4586f43')
const clear=input('clear.tif',svs+'earth_noClouds-0330.tif','4e9f161453c089decea156fbb63dcf3d5b27417e31a2199a6f340a8116026af2')
function vips(...args){execFileSync('vips',args.map(String),{cwd:cache})}
function save(name,file,q){
  const path=resolve('assets/orbit-'+name+'.webp')
  vips('webpsave',file,path,'--Q',q,'--strip','--effort',6)
  console.log(name,statSync(path).size)
}
vips('thumbnail',day,'surface.v',4096)
save('day','surface.v',82)
vips('extract_band',night,'light.v',0)
save('light','light.v',84)
// Difference the matched cloudy and clear red channels to isolate
// cloud optical density without baking a second coastline into the layer.
vips('subtract',sky,clear,'difference.v')
vips('extract_band','difference.v','density.v',0)
vips('linear','density.v','opaque.v',1.15,0,'--uchar')
save('cloud','opaque.v',80)
