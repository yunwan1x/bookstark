// Same optics, mouse drags, source times and pixels for each finish.
// Save the rendered colour buffer without the interactive overlay.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const {ROUND,PAGE_PATH,UNITS='merge:344,overhang:269,encounter:148,bay:346',BRIEF,STEPS}=process.env
const [width,height]=(process.env.SCREEN||'1920x1080').split('x').map(Number)
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  p.setDefaultTimeout(56000)
  const {ready,click,tab,view,seek,wait,frame}=operate(p)
  const log=[]
  await ready()
  let active='bay'
  for(const spec of UNITS.split(',')){
    const [id,ref]=spec.split(':'),i=Number(ref)
    if(id!==active){
      await click('#courseSwitch');await click('[data-course="'+id+'"]')
      await ready()
      active=id
    }
    assert.ok(!await p.isVisible('#plan'))
    await tab('views');await view('orbit');await seek(i);await wait(6)
    const bounds=await p.locator('#catch').boundingBox()
    const x=Math.round(bounds.x+bounds.width/2),y=Math.round(bounds.y+bounds.height/2)
    async function image(name,expected=i){
      await wait(4)
      const r=await p.evaluate(()=>{
        const c=document.querySelector('#world'),gl=c.getContext('webgl2')
        return {i:+document.querySelector('#scrub').value,lens:document.querySelector('#angle').innerText,
          res:[c.width,c.height,gl.getParameter(gl.SAMPLES)],err:gl.getError(),png:c.toDataURL().split(',')[1]}
      })
      const data=Buffer.from(r.png,'base64');delete r.png
      r.digest=createHash('sha256').update(data).digest('hex')
      r.label=id+'-'+i+'-'+name
      log.push(r)
      writeFileSync(dir+'/'+r.label+'.png',data)
      writeFileSync(dir+'/shots.json',JSON.stringify(log,null,2))
      console.log(r.label,r.i,r.lens,r.res.join('/'),r.digest.slice(0,7))
      assert.equal(r.i,expected);assert.equal(r.err,0)
      return r.digest
    }
    async function drag(dx,dy){
      await p.mouse.move(x,y);await p.mouse.down()
      await p.mouse.move(x+dx,y+dy,{steps:3});await p.mouse.up()
      await wait(3)
    }
    const base=await image('orbit')
    if(id==='merge')await shot('full')
    await p.mouse.move(x,y);await p.mouse.wheel(0,-273);await p.waitForTimeout(350)
    await drag(-33,-6)
    const quarter=await image('three-quarter')
    assert.notEqual(quarter,base)
    if(!BRIEF||id==='merge'){
      await drag(-38,-16)
      await image('bonnet')
      await drag(-23,42)
      await image('grille')
      await drag(-27,-32)
      await image('driver-side')
      if(STEPS&&id==='merge'){
        for(let j=1;j<=+STEPS;j++){
          await drag(-3,j%2?-1:0);await click('#next')
          await image('arc'+j,i+j)
        }
        await seek(i)
      }
      await drag(212,7)
      await image('doors')
      await drag(119,-27)
      await image('boot')
    }
    assert.equal(await frame(),i)
    await click('[data-do="orbit-reset"]')
    assert.equal(await image('returned'),base)
    await view('driver')
    await image('cockpit')
    if(id==='merge'){
      await view('film')
      for(const n of [0,28,206,260,658,926,955]){
        await seek(n)
        await image('film'+n,n)
      }
    }
  }
},{width,height})
