import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

// A build-time projection of BookStark 收音机's own catalogue. Store only the
// chosen keys here: no second copy of stream URLs, no catalogue API at runtime.
const ids=['cri:hyhq','cri:905']
export function carRadioPresets(){
  const ctx={URL}
  runInNewContext(readFileSync(new URL('../../radio/web/sources.js',import.meta.url),'utf8'),ctx,{timeout:1000})
  return ids.map(id=>{
    const row=ctx.RadioSources.CNR_EVERGREEN.find(s=>s.id===id)
    if(!row||!row.hls||row.countryCode!=='CN'||!row.streams?.length)throw Error('无效的收音机预设：'+id)
    const url=new URL(row.streams[0])
    if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||
      url.hostname!=='sk.cri.cn')throw Error('不是官方固定直播入口：'+id)
    return {id,name:row.name.replace(/^(?:CNR|CRI)\s+/,'').split(' · ')[0],genre:row.genre,url:url.href}
  })
}

export function radioLicense(){
  return [new URL('../../radio/web/lib/LICENSE',import.meta.url),new URL('../../../LICENSE',import.meta.url)]
    .map(url=>readFileSync(url,'utf8')).join('\n')
}
