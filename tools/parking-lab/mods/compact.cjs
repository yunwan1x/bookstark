// Compact one joined car mesh. A tag change splits vertices at one position,
// so the simplifier can follow material boundaries without tearing the body.
const {MeshoptSimplifier}=require('meshoptimizer')
const {readFileSync}=require('node:fs')

async function compact(){
  await MeshoptSimplifier.ready
  const input=readFileSync(0)
  const n=input.readUInt32LE(),tri=input.readUInt32LE(4)
  const xyz=new Float32Array(input.buffer,input.byteOffset+8,n*3)
  const faces=new Uint32Array(input.buffer,input.byteOffset+8+12*n,tri*3)
  const [ratio,limit]=process.argv.slice(2).map(Number)
  const target=3*Math.floor(tri*ratio)
  const [out,error]=MeshoptSimplifier.simplify(faces,xyz,3,target,limit,['LockBorder','ErrorAbsolute'])
  console.error(n,'vertices,',tri,'triangles ->',new Set(out).size,'vertices,',out.length/3,'triangles, estimated error',error,'m')
  process.stdout.write(Buffer.from(out.buffer,out.byteOffset,out.byteLength))
}

compact().catch(e=>{console.error(e);process.exitCode=1})
