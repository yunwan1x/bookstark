import assert from 'node:assert/strict'

// Integrate a uniform cloud next to a completely empty window. Sample
// across the seam using the real GPU filter and the product's GLSL codec.
export async function coverageReview(page,records,strata=0){
  const values=await page.evaluate(strata=>{
    const codec=(strata?'#define CUMULUS_STRATA '+strata+'\n':'')+window.reviewEncoding
    const canvas=document.createElement('canvas')
    canvas.width=9
    canvas.height=1
    const gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:false,antialias:false})
    function shader(type,body){
      const unit=gl.createShader(type)
      gl.shaderSource(unit,'#version 300 es\nprecision highp float;\n'+body)
      gl.compileShader(unit)
      if(!gl.getShaderParameter(unit,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(unit))
      return unit
    }
    const vertex=shader(gl.VERTEX_SHADER,`
      void main(){
        gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);
      }`)
    function draw(body,size){
      const program=gl.createProgram()
      gl.attachShader(program,vertex)
      const fragment=shader(gl.FRAGMENT_SHADER,codec+`
        uniform sampler2D inputColor;
        out vec4 result;
        void main(){${body}}`)
      gl.attachShader(program,fragment)
      gl.linkProgram(program)
      if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
      gl.viewport(0,0,size,1)
      gl.useProgram(program)
      gl.drawArrays(gl.TRIANGLES,0,3)
      gl.deleteShader(fragment)
      gl.deleteProgram(program)
    }
    const strip=gl.createTexture(),buffer=gl.createFramebuffer()
    gl.bindTexture(gl.TEXTURE_2D,strip)
    gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,2,1)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
    // Match the render targets. REPEAT would blend the other end of
    // this two-texel strip back into the cloud edge.
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
    gl.bindFramebuffer(gl.FRAMEBUFFER,buffer)
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,strip,0)
    gl.bindTexture(gl.TEXTURE_2D,null)
    draw(`
      float opacity=step(1.,gl_FragCoord.x)*200./255.;
      result=encodeCloud(vec3(.16,.36,.64)*opacity,1.-opacity,1.);`,2)
    gl.bindFramebuffer(gl.FRAMEBUFFER,null)
    gl.bindTexture(gl.TEXTURE_2D,strip)
    draw(`
      vec4 v=texture(inputColor,vec2(.25+(gl_FragCoord.x-.5)/16.,.5));
      result=vec4(decodeCloud(v),v.a);`,9)
    const pixels=new Uint8Array(36)
    gl.readPixels(0,0,9,1,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
    const filtered=[]
    if(codec.includes('cloudSample')){
      draw(`
        vec4 v=cloudSample(inputColor,vec2(.25+(gl_FragCoord.x-.5)/16.,.5));
        result=vec4(decodeCloud(v),v.a);`,9)
      const scan=new Uint8Array(36)
      gl.readPixels(0,0,9,1,gl.RGBA,gl.UNSIGNED_BYTE,scan)
      for(let i=0;i<9;i++)filtered.push(Array.from(scan.slice(4*i,4*i+4)))
    }
    const ranges=[]
    if(window.reviewEncoding.includes('encodeRange')){
      // A cloud eight kilometres away in front of the sea must not be
      // clipped at the edge of a gap. Include low-coverage texels.
      for(const alpha of [.781,.12,.026]){
        gl.bindFramebuffer(gl.FRAMEBUFFER,buffer)
        gl.bindTexture(gl.TEXTURE_2D,null)
        draw(`
          float opacity=step(1.,gl_FragCoord.x)*${alpha};
          result=vec4(encodeRange(8000.,opacity),0.,opacity);`,2)
        gl.bindFramebuffer(gl.FRAMEBUFFER,null)
        gl.bindTexture(gl.TEXTURE_2D,strip)
        draw(`
          vec4 v=cloudSample(inputColor,vec2(.25+(gl_FragCoord.x-.5)/16.,.5));
          float d=decodeRange(v.rg,v.a);
          result=vec4(d/16000.,v.a,step(12000.,d),1.);`,9)
        const scan=new Uint8Array(36)
        gl.readPixels(0,0,9,1,gl.RGBA,gl.UNSIGNED_BYTE,scan)
        ranges.push(Array.from({length:9},(_,i)=>Math.round(scan[i*4]*16000/255)))
      }
    }
    // Illuminate one phase at a time around a texel centre. At that
    // location all integration intervals should have the same weight.
    const weights=[]
    if(strata){
      const phases=Array.from({length:25},(_,i)=>{
        const x=i%5-2,y=Math.floor(i/5)-2
        return strata===5?(y-2*x+10)%5:(y&1)+2*((x+y)&1)
      })
      const grid=gl.createTexture()
      gl.bindTexture(gl.TEXTURE_2D,grid)
      gl.texStorage2D(gl.TEXTURE_2D,1,gl.R8,5,5)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
      gl.pixelStorei(gl.UNPACK_ALIGNMENT,1)
      for(let i=0;i<strata;i++){
        const samples=Uint8Array.from(phases,n=>n===i?255:0)
        gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,5,5,gl.RED,gl.UNSIGNED_BYTE,samples)
        // Test the centre, the four edges and the four corners. Mixing
        // neighbouring kernels must not bias any integration interval.
        draw(`
          float j=floor(gl_FragCoord.x);
          vec2 uv=vec2(.4)+.1*vec2(mod(j,3.),floor(j/3.));
          result=vec4(cloudSample(inputColor,uv).rrr,1.);`,9)
        const px=new Uint8Array(36)
        gl.readPixels(0,0,9,1,gl.RGBA,gl.UNSIGNED_BYTE,px)
        weights.push(Array.from({length:9},(_,j)=>px[4*j]))
      }
      gl.deleteTexture(grid)
    }
    gl.useProgram(null)
    gl.deleteShader(vertex)
    gl.deleteFramebuffer(buffer)
    gl.deleteTexture(strip)
    if(gl.getError())throw Error('Cloud colour readback failed')
    return {samples:Array.from({length:9},(_,i)=>Array.from(pixels.slice(i*4,i*4+4))),filtered,ranges,weights}
  },strata)
  const key=strata===5?'coverageLow':strata===4?'coverageCumulus':'coverage'
  records[key]=values
  console.log(key,JSON.stringify(values))
  if(process.env.CHECK_CLOUD_DEPTH)assert.equal(values.ranges.length,3)
  if(strata)for(let j=0;j<9;j++){
    const samples=values.weights.map(w=>w[j])
    assert.ok(Math.abs(samples.reduce((a,b)=>a+b,0)-255)<=2,key+' energy')
    for(const v of samples)assert.ok(Math.abs(v-255/strata)<=1,key+' unbalanced coverage')
  }
  for(const row of values.ranges)for(const d of row)assert.ok(Math.abs(d-8000)<220,JSON.stringify(row))
  assert.deepEqual(values.samples[0],[0,0,0,0])
  for(const [i,[r,g,b,a]] of values.filtered.entries()){
    assert.ok(Math.abs(r-41)<5&&Math.abs(g-92)<5&&Math.abs(b-163)<6)
    if(i)assert.ok(a>values.filtered[i-1][3])
    assert.ok(Math.abs(a+values.filtered[8-i][3]-200)<=1)
  }
  for(let i=1;i<9;i++){
    const [r,g,b,a]=values.samples[i]
    assert.ok(Math.abs(a-i*25)<=1)
    assert.ok(Math.abs(r-41)<5&&Math.abs(g-92)<5&&Math.abs(b-163)<6)
  }
}
