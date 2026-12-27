import { command, setTarget, ranges } from './systems.js'

export function initFmc(){
  return {page:'RTE',input:'',pending:null,error:'',flightNo:'',deleting:false}
}

// Keep the three original flight-plan pages on their own paging loop.
const plan=['RTE','PERF','PROG'],reference=['NAV','POS','FUEL','TO']
const fields={RTE:['heading','altitude','flightNo'],PERF:['speed','vref']}
export const fmcField=(page,key)=>fields[page]?.[Number(key[1])-1]

export function enter(a,key){
  const f=a.fmc
  if(!a.system.bus)return '飞管计算机未通电'
  f.error=''
  const reject=(error,message)=>{f.error=error;return message}
  if(key==='CLR'){
    f.input='';f.pending=null;f.deleting=false
    return ''
  }
  if(key==='DEL'){
    f.pending=null
    // A blank pad selects DELETE. Only the flight identifier can be erased.
    f.deleting=!f.input&&!f.deleting
    f.input=f.input.slice(0,-1)
    return ''
  }
  const pages=reference.includes(f.page)?reference:plan
  if(key==='PREV'||key==='NEXT')key=pages[(pages.indexOf(f.page)+(key==='PREV'?-1:1)+pages.length)%pages.length]
  if(plan.includes(key)||reference.includes(key)){
    if(key!==f.page){f.page=key;f.pending=null;f.deleting=false}
    return ''
  }
  if(/^[A-Z0-9]$/.test(key)){
    f.pending=null;f.deleting=false
    // Keep one overflow character so field selection cannot commit a
    // silently truncated identifier or numeric target.
    if(f.input.length<9)f.input+=key
    if(f.input.length>8)return reject('ENTRY TOO LONG','航班号最多 8 位，请用 DEL 回删或 CLR 清空')
    if(f.input.length>5&&!/[A-Z]/.test(f.input))
      return reject('ENTRY TOO LONG','飞行目标最多 5 位数字，请用 DEL 回删或 CLR 清空')
    return ''
  }
  if(key==='DIR'){
    f.pending=['direct'];f.input='';f.deleting=false
    return ''
  }
  if(/^L[123]$/.test(key)){
    f.pending=null
    const field=fmcField(f.page,key)
    if(!field)return reject('READ ONLY','此行仅供查看，航班号请在 RTE 页用 L3 输入')
    if(field==='flightNo'){
      if(f.deleting){
        f.deleting=false
        if(!f.flightNo)return reject('NO FLT NO','本次飞行还没有航班号')
        f.pending=[field,'']
      }else if(!f.input){
        if(!f.flightNo)return reject('ENTER FLT NO','先输入航班号，再按 L3、EXEC 确认')
        f.input=f.flightNo
      }else{
        if(f.input.length>8||!/[A-Z]/.test(f.input)||!/[0-9]/.test(f.input))
          return reject('INVALID FLT NO','航班号须包含字母和数字，最多 8 位')
        f.pending=[field,f.input];f.input=''
      }
      return ''
    }
    if(f.deleting)return reject('NOT ALLOWED','飞行目标不可删除，请按 CLR 清空输入行')
    const value=Number(f.input)
    const [min,max,tick]=ranges[field]
    if(f.input===''){f.input=String(a.ap[field]);return ''}
    if(!/^\d{1,5}$/.test(f.input)||value<min||value>max||value%tick)
      return reject('INVALID ENTRY','可输入 '+min+' 至 '+max+'，步长 '+tick)
    f.pending=[field,value];f.input=''
    return ''
  }
  if(key==='EXEC'){
    if(f.input||!f.pending)return reject('SELECT FIELD','输入后，选择要修改的字段')
    const [field,value]=f.pending
    if(field==='direct'){
      const reason=command(a,'direct')
      if(reason)return reject('NOT AVAILABLE',reason)
    }else if(field==='flightNo')f.flightNo=value
    else setTarget(a,field,value)
    f.pending=null;f.input=''
    if(field==='flightNo')return value?'航班号已更新 · '+value:'已清除航班号'
    if(field!=='direct')return '已写入飞行目标'
    if(a.route&&a.missed&&!a.clearedField)return '复飞中 · 飞越跑道末端后再直飞羽田 34L 进近点'
    const target=a.route?'羽田 34L 进近点':'本场进近点'
    return a.ap.cmd?'正在直飞'+target:'已选择直飞'+target+' · 可接通 CMD 跟随'
  }
  return ''
}
