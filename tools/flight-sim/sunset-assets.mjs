// Optional asset preparation. Only the encoded upper hemisphere is part of
// the offline simulator. The original Radiance image is CC0 by Poly Haven.
// node sunset-assets.mjs /path/to/industrial_sunset_puresky_4k.hdr
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFile,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'

const input=process.argv[2]
const url='https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/4k/industrial_sunset_puresky_4k.hdr'
if(!input)throw Error('Pass the local Radiance file from '+url)
const file=await readFile(input)
const sha='c9fdbde395195c112bffeef8e89842677ed3f9f798477ec01baf170608051cd6'
if(createHash('sha256').update(file).digest('hex')!==sha)throw Error('Unexpected sky image or resolution')
const w=4096,h=1024,n=w*h,frame=['-v','error','-threads','1','-filter_threads','1']
const source=execFileSync('ffmpeg',[...frame,'-i',input,'-vf','crop=4096:1024:0:0',
  '-pix_fmt','gbrpf32le','-f','rawvideo','pipe:1'],{maxBuffer:13*n})
if(source.length!==12*n)throw Error('Incomplete RGBE decode')
const hdr=new Float32Array(source.buffer,source.byteOffset,n*3)
// The disk is rendered separately along the scene's directional light.
// Measure its radiance centroid and mask only the hot core. Preserve the
// photographed glare, wisps and colour field around it.
let cx=0,cy=0,sum=0
for(let i=0;i<n;i++){
  const a=hdr[i]
  if(a<124)continue
  cx+=(i%w+.5)*a
  cy+=(Math.floor(i/w)+.5)*a
  sum+=a
}
if(!sum)throw Error('No sun in Radiance source')
cx/=sum
cy/=sum
const pixels=Buffer.allocUnsafe(n*3)
const shift=Math.round(cx-w*(.5+Math.atan2(-124,-29)/(2*Math.PI)))
const film=value=>{
  const x=.36*Math.max(0,value)
  const y=x/(1+x)
  return Math.round(255*(y>.0031308?1.055*y**(1/2.4)-.055:12.92*y))
}
const colors=[2*n,0,n]
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const u=(x+shift+w)%w,i=y*w+u
  const distance=Math.sqrt((u+.5-cx)**2+(y+.5-cy)**2)
  const weight=Math.max(0,Math.min(1,(18-distance)/8))
  const t=weight*weight*(3-2*weight)
  for(let c=0;c<3;c++){
    const j=colors[c]+i
    let light=hdr[j]
    if(t>0)light+=(.5*(hdr[j-29]+hdr[j+29])-light)*t
    pixels[3*(y*w+x)+c]=film(light)
  }
}
const out=execFileSync('ffmpeg',[...frame,'-f','rawvideo','-pix_fmt','rgb24','-s',w+'x'+h,'-i','pipe:0',
  '-frames:v','1','-c:v','libwebp','-quality','92','-compression_level','5','-f','webp','pipe:1'],
  {input:pixels,maxBuffer:3*n})
await writeFile(fileURLToPath(new URL('assets/dusk-horizon.webp',import.meta.url)),out)
console.log('Hemisphere',w,h,'bytes',out.length,'solar elevation',90*(1-cy/h))
