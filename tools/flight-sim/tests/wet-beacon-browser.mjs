// Test the actual wet-material function in WebGL, separately from the
// ordinary chase and cockpit images in field-lights-review.mjs.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {pavementBeam} from '../src/render/runway-surface.js'

const points=[]
for(const h of [1.78,2.04,3.6])for(const [height,range] of [[30,80],[8,59],[4,26]]){
  for(let i=0;i<24;i++){
    const angle=i*Math.PI/12,c=Math.cos(angle),s=Math.sin(angle)
    const x=19.22,z=-1995.86
    const eye=[x+c*range,height,z+s*range]
    // Intersect the line joining the *virtual* lamp below the runway
    // and the actual camera with y=0, independent of the shader math.
    const d=range*h/(height+h)
    const row=[]
    for(const [forward,across,wet,power] of [
      [d,0,1,1],[d,0,0,1],[d,0,1,0],[0,d,1,1],[-d,0,1,1],[0,-d,1,1],[42,0,1,1]
    ])row.push({eye,source:[x,h,z,power],at:[x+c*forward-s*across,z+s*forward+c*across],wet})
    points.push(row)
  }
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,
  args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try{
  const page=await browser.newPage({offline:true})
  const values=await page.evaluate(({points,pavementBeam})=>{
    const gl=new OffscreenCanvas(points.length,1).getContext('webgl2',{antialias:false})
    const program=gl.createProgram()
    function attach(type,src){
      const shader=gl.createShader(type)
      gl.shaderSource(shader,'#version 300 es\nprecision highp float;\n'+src)
      gl.compileShader(shader)
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
      gl.attachShader(program,shader)
    }
    attach(gl.VERTEX_SHADER,'void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}')
    attach(gl.FRAGMENT_SHADER,'uniform vec3 cameraPosition;uniform vec2 field;uniform float wet;out vec4 value;\n'+
      pavementBeam+'void main(){value=vec4(wetBeacon(field,wet,mix(.61,.175,wet),.17),1.);}')
    gl.linkProgram(program)
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
    gl.useProgram(program)
    const u=k=>gl.getUniformLocation(program,k)
    const inputs=['cameraPosition','bellyBeacon','field','wet'].map(u)
    for(const [n,p] of points.entries()){
      gl.uniform3fv(inputs[0],p.eye)
      gl.uniform4fv(inputs[1],p.source)
      gl.uniform2fv(inputs[2],p.at)
      gl.uniform1f(inputs[3],p.wet)
      gl.viewport(n,0,1,1)
      gl.drawArrays(gl.TRIANGLES,0,3)
    }
    const pixels=new Uint8Array(4*points.length)
    gl.readPixels(0,0,points.length,1,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
    if(gl.getError()!==gl.NO_ERROR||gl.isContextLost())throw Error('WebGL readback failed')
    return points.map((_,i)=>pixels[4*i])
  },{points:points.flat(),pavementBeam})
  const peaks=[]
  for(const [i,group] of points.entries()){
    const [peak,dry,off,left,back,right,outside]=values.slice(i*group.length,(i+1)*group.length)
    assert.equal(off,0)
    assert.equal(outside,0)
    assert.ok(peak>10&&peak>5*Math.max(dry,left,back,right),JSON.stringify({i,peak,dry,left,back,right}))
    peaks.push(peak)
    // Turning the eye around the same lamp must rotate the whole response.
    assert.ok(Math.abs(peak-peaks[i-i%24])<=1)
  }
  console.log(points.length,'poses',values.length,'pixels, red channel range',Math.min(...peaks),Math.max(...peaks))
}finally{await browser.close()}
