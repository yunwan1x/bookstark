import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import assert from 'node:assert/strict'
await inspect(process.env.ROUND||'06/guides',process.env.PAGE_PATH||'dist/',async(p,shot)=>{
  const {ready,wait,tab,view,seek,action,frame,click}=operate(p)
  await ready()
  const checkTabs=async(name,expression,i)=>{
    for(const section of ['analysis','lesson','analysis']){
      await tab(section)
      await wait(2)
      if(section==='analysis'){
        const data=await p.textContent('.reading')
        console.log(name,await frame(),data)
        assert.match(data,expression)
        assert.equal(await frame(),i)
      }
    }
    await shot(name)
  }
  await action('find')
  await p.mouse.click(691,325)
  await wait()
  await action('top')
  await checkTabs('marker',/398 cm.*右镜中可见/,264)
  await action('return')
  await action('return')
  await action('quiz')
  await action('answer-left')
  await action('reveal')
  await checkTabs('answer',/81 cm.*81 cm/,494)
  await action('return')
  await tab('views')
  await seek(264)
  for(const key of ['left','center','right']){
    await view(key)
    const text=await p.textContent('#subtitles')
    console.log(key,text)
    if(key==='right')assert.doesNotMatch(text,/原讲解/)
    else assert.match(text,/原讲解 · 右后视镜/)
    await shot('caption-'+key)
  }
  await tab('lesson')
  await action('find')
  await action('hint')
  for(const i of [494,648,264]){
    await seek(i)
    await wait()
    const text=await p.textContent('.note')
    if(i===648)assert.match(text,/看不到/)
    if(i===494){
      assert.match(text,/右邻车/)
      assert.doesNotMatch(text,/柱脚|护角/)
      await p.mouse.click(688,352)
      await wait()
      assert.doesNotMatch(await p.textContent('#notification'),/柱脚|护角/)
    }
    if(i===264)assert.match(text,/黑黄护角/)
    console.log(i,text)
    await shot('hint-'+i)
  }
  await tab('views')
  await view('driver')
  await seek(78)
  await click('summary')
  for(const key of ['Home','End']){
    await p.locator('input[data-value=eyeY]').press(key)
    await wait(4)
    await shot('pillar-'+key)
  }
  await action('defaults')
  await shot('pillar-base')
  await tab('compare')
  await p.locator('input[data-value=shift]').fill('39')
  await wait(2)
  await action('focus-blocks')
  await action('single-2')
  await action('near-1')
  await action('inspect')
  await shot('brush')
  assert.match(await p.textContent('#result'),/右后轮触及右挡轮器/)
  console.log(await frame(),await p.textContent('#result'))
})
