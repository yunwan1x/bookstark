import { command, setTarget, ranges } from './systems.js'

export function initFmc(){
  return {page:'RTE',input:'',pending:null,error:''}
}
const fields={RTE:['heading','altitude'],PERF:['speed','vref']}
export function enter(a,key){
  const f=a.fmc
  if(!a.system.bus)return '飞管计算机未通电'
  f.error=''
  if(key==='CLR'){f.input='';f.pending=null}
  if(['RTE','PERF','PROG'].includes(key))f.page=key
  if(/^\d$/.test(key)&&f.input.length<5)f.input+=key
  if(key==='DIR'){f.pending=['direct'];f.input=''}
  if(key==='L1'||key==='L2'){
    const field=fields[f.page]?.[key==='L1'?0:1]
    if(!field){f.error='READ ONLY';return '当前页只显示航程'}
    const value=Number(f.input)
    const [min,max,tick]=ranges[field]
    if(f.input===''){f.input=String(a.ap[field]);return ''}
    if(value<min||value>max||value%tick){
      f.error='INVALID ENTRY'
      return '可输入 '+min+' 至 '+max+'，步长 '+tick
    }
    f.pending=[field,value];f.input=''
  }
  if(key==='EXEC'){
    if(!f.pending){f.error='SELECT FIELD';return '输入数字后，选择要修改的字段'}
    const [field,value]=f.pending
    if(field==='direct'){
      const reason=command(a,'direct')
      if(reason){f.error='NOT AVAILABLE';return reason}
    }
    else setTarget(a,field,value)
    f.pending=null;f.input=''
    return field==='direct'?(a.ap.cmd?'正在直飞本场进近点':'已选择直飞本场进近点 · 可接通 CMD 跟随'):'已写入飞行目标'
  }
  return ''
}
