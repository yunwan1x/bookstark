import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'

// Change the render order only in this comparison bundle. Keep both paths
// in one renderer, sharing compiled shaders, PCF map, resolution and pose.
// The normal review and the standalone game have no such switch.
export const shadowReviewPlugin={
  name:'compare-pcf-reuse',
  setup(api){
    api.onLoad({filter:/[/]render[/]view\.js$/},async({path})=>{
      const contents=await readFile(path,'utf8')
      const key='if(showMirror&&!serviceMirror&&!hangar)'
      assert.equal(contents.split(key).length,2)
      return {contents:contents.replace(key,'if(!window.doublePCF&&showMirror&&!serviceMirror&&!hangar)')}
    })
  }
}
export async function shadowPairs(page,id,records,snap){
  async function frame(double,delta=0){
    const row=await page.evaluate(([twice,dt])=>{
      window.doublePCF=twice
      return window.surfaceTiming(dt)
    },[double,delta])
    assert.equal(row.error,0)
    return row
  }
  const table=records[id+'-alternating']=[]
  try{
    await frame(true)
    await frame(false)
    for(let n=0;n<6;n++){
      const twice=n%2===0
      const first=await frame(twice,.05)
      if(n===5)await snap(id+'-pcf-shared')
      const second=await frame(!twice)
      if(n===5)await snap(id+'-pcf-double')
      const [early,shared]=twice?[first,second]:[second,first]
      assert.equal(shared.t,early.t)
      assert.equal(shared.log.main,early.log.main)
      const tag='1024x1024'
      assert.ok(shared.log[tag]>0&&shared.log[tag]<early.log[tag])
      assert.equal(early.log[tag]-shared.log[tag],early.calls-shared.calls)
      table.push({early,shared})
      console.log(id,'pair',n,early.ms,shared.ms,early.calls,shared.calls)
    }
  }finally{
    await page.evaluate(()=>{delete window.doublePCF})
  }
}
