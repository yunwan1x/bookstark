// Diagnostic false colour renders only. Never include these in the player.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
await inspect(process.env.ROUND||'22/light-study',process.env.PAGE_PATH||'dist/',async(p,shot,dir)=>{
  p.setDefaultTimeout(33000)
  const {wait,seek,ready,view,tab}=operate(p)
  await ready();await tab('views');await view('front');await seek(485)
  await shot('standard')
  for(const isolate of ['strip','orientation','identity','glass']){
    await p.evaluate(isolate=>{
      const stage=window.lesson.scene.stage
      const body=stage.hero.getObjectByName('Body')
      const m=body.getObjectByName('Body_Enamel').material
      if(!window.enamelWIP)window.enamelWIP=m.fragmentShader
      const edit={
        strip:'gl_FragColor=vec4(vec3(reflectedStrip(r,1.04,band)),1.);',
        orientation:'gl_FragColor=vec4(band,n.y,max(0.,r.y),1.);',
        identity:'gl_FragColor=vec4(1.,0.,0.,1.);',
        glass:'gl_FragColor=vec4(cavity,recess,0.,1.);'
      }[isolate]
      console.log(m.defines)
      m.fragmentShader=window.enamelWIP.replace('gl_FragColor=vec4(min(vec3(1.),col),alpha);',edit)
      m.needsUpdate=true
    },isolate)
    await p.locator('#next').click();await wait();await p.locator('#prev').click();await wait()
    await shot(isolate)
  }
},{width:1440,height:900})
