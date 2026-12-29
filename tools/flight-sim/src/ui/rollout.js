import {stages} from '../sim/rollout-log.js'

export function rolloutPanel(rows){
  const panel=document.createElement('details'),title=document.createElement('summary')
  panel.className='rollout'
  const front=rows.find(([id])=>id===4)
  title.textContent='着陆过程'+(front?'　前轮承重 +'+(front[1]/100).toFixed(2)+' 秒':'')
  panel.append(title)
  const table=document.createElement('table')
  const header=table.createTHead().insertRow()
  for(const text of ['事件','时间 (秒)','距离 (米)','地速 (节)']){
    const cell=document.createElement('th')
    cell.textContent=text
    header.append(cell)
  }
  const body=table.createTBody(),peak=Math.max(1,...rows.map(row=>row[3]))
  for(const [id,t,s,v] of rows){
    const row=body.insertRow()
    for(const value of [stages[id],(t/100).toFixed(2),s,v])row.insertCell().textContent=value
    row.lastChild.style.setProperty('--speed',100*v/peak+'%')
  }
  const note=document.createElement('small')
  note.textContent='时间与沿跑道距离从首次接地算起。色条表示地速。'
  panel.append(table,note)
  panel.addEventListener('toggle',()=>{
    if(panel.open)panel.scrollIntoView({block:'nearest'})
  })
  return panel
}
