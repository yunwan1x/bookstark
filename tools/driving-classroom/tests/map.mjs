import {inspect} from './session.mjs'
await inspect('01','tests/geometry.html',async(p,shot)=>{
 await p.waitForSelector('output:not(:empty)')
 for(const b of ['柱脚遮挡','线角露出','车头外摆','停稳']){
   await p.getByText(b,{exact:true}).click()
   console.log(b,await p.locator('#vis').textContent())
   await shot('几何-'+b)
 }
},{width:1320,height:765})
