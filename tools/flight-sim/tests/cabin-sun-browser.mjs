// Compare the material's actual GLSL aperture with the CPU light seen by
// passengers. Draw one small strip per deck, with one ray per pixel.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {cabinSunShader,windowLight,daylightRows} from '../src/render/cabin-sun.js'

function samples(wide,upper){
  const probes=[]
  function aim(x,y,z,dx,dy,dz){
    const p={x:x-.4*dx,y:y-.4*dy,z:z-.4*dz},d={x:dx,y:dy,z:dz}
    probes.push({p,d,expected:Math.round(255*windowLight(p,d,wide,upper))})
  }
  // Check both faces of the tapered nose, a centre and a solid mullion
  // on each side. Include beams nearly tangent to the straight fuselage.
  const middle=.234/.482
  for(const side of [-1,1]){
    if(!upper){
      const nose=wide?-32.7:-35.42
      const x=z=>2.976-(wide?.87:1.017)*((z+29.3)/(wide?3.4:6.12))**2
      for(let z=nose;z < -30.64;z+=.68){
        for(const dx of [-.017,0,.017])for(const u of [.5,.91]){
          const width=x(z)*(1-u)+x(z+.68)*u-.134*middle
          aim(side*width,.72+.862*middle,z+.68*u,dx,.073,-1)
        }
      }
    }
    const w=upper?(wide?2.766:2.38)-(wide?.276:.256)*middle:2.975
    const h=upper?.635+.835*middle:.72+.862*middle
    for(const [a,b] of daylightRows(wide,upper)){
      if(b<=-29.3)continue
      const edge=.666*.098*(.59+.396/.99)/.482
      for(const z of [a+.333,b-.333])for(const offset of [0,edge-.002,edge,edge+.002,.29]){
        aim(side*w,h,z+offset,side,.08,.42)
      }
    }
  }
  return probes
}

function measure({shader,probes}){
  const canvas=new OffscreenCanvas(probes.length,1)
  const gl=canvas.getContext('webgl2',{antialias:false})
  const program=gl.createProgram()
  function compile(type,code){
    const source=gl.createShader(type)
    gl.shaderSource(source,'#version 300 es\nprecision highp float;\n'+code)
    gl.compileShader(source)
    if(!gl.getShaderParameter(source,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(source))
    gl.attachShader(program,source)
  }
  compile(gl.VERTEX_SHADER,`
    void main(){
      vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
      gl_Position=vec4(p,0.,1.);
    }`)
  compile(gl.FRAGMENT_SHADER,shader+`
    uniform vec3 pointIn, sourceIn;
    out vec4 colour;
    void main(){ colour=vec4(windowLight(pointIn,sourceIn),0.,0.,1.); }`)
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  gl.disable(gl.DITHER)
  const point=gl.getUniformLocation(program,'pointIn'),source=gl.getUniformLocation(program,'sourceIn')
  for(const [i,{p,d}] of probes.entries()){
    gl.viewport(i,0,1,1)
    gl.uniform3f(point,p.x,p.y,p.z)
    gl.uniform3f(source,d.x,d.y,d.z)
    gl.drawArrays(gl.TRIANGLES,0,3)
  }
  const bytes=new Uint8Array(probes.length*4)
  gl.readPixels(0,0,probes.length,1,gl.RGBA,gl.UNSIGNED_BYTE,bytes)
  if(gl.getError()!==gl.NO_ERROR||gl.isContextLost())throw Error('WebGL readback')
  return probes.map((_,i)=>bytes[4*i])
}

const browser=await chromium.launch({executablePath:process.env.CHROMIUM,
  args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try{
  const page=await browser.newPage({offline:true})
  for(const wide of [false,true])for(const upper of [false,true]){
    const probes=samples(wide,upper)
    const pixels=await page.evaluate(measure,{shader:cabinSunShader(wide,upper),probes})
    const errors=pixels.map((n,i)=>Math.abs(n-probes[i].expected))
    const max=Math.max(...errors),worst=errors.indexOf(max)
    console.log(wide?'A380':'747-8',upper?'upper':'main',probes.length,'rays, max error',max,'/ 255')
    assert.ok(pixels.includes(255)&&pixels.includes(0)&&pixels.some(n=>n>110&&n<145))
    assert.ok(max<=2,JSON.stringify({...probes[worst],pixel:pixels[worst]}))
  }
}finally{await browser.close()}
