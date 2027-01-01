import {paintFor,byId,liveries,categories,customLivery,designs} from '../sim/brands.js'
import {marks} from '../render/brand-marks.js'
import sky from '../../assets/coastal-sky.webp'
import apron from '../../assets/apron.webp'
import airbus from '../../assets/home-a380.webp'

const $=id=>document.getElementById(id)
const normalize=s=>s.toLowerCase().replace(/[\s_.-]/g,'')
const shortcuts={南航:'chinasouthernairlines',国航:'airchina',东航:'chinaeasternairlines',川航:'sichuan',深航:'shenzhen',
  海航:'hainan',厦航:'xiamen',老乡鸡:'lxj',茅台:'moutai',微信:'wechat',小米汽车:'xiaomi',京东物流:'jd'}
function shade(element,d){
  element.style.setProperty('--paint',d.paint)
  element.style.setProperty('--trim',d.trim)
  element.dataset.design=d.design
}
function swatch(d){
  const chip=document.createElement('i')
  chip.className='swatch'
  shade(chip,d)
  if(marks[d.id]){
    // Paths come exclusively from the bundled, trusted icon set.
    chip.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+marks[d.id]+'"/></svg>'
  }
  return chip
}
async function image(src){
  const img=new Image()
  img.src=src
  await img.decode()
  return img
}
async function encode(file){
  if(file.size>5*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error()
  const url=URL.createObjectURL(file)
  try{
    const img=await image(url)
    const scale=Math.min(1,480/Math.max(img.width,img.height))
    const c=document.createElement('canvas')
    c.width=Math.max(1,Math.round(img.width*scale))
    c.height=Math.max(1,Math.round(img.height*scale))
    c.getContext('2d').drawImage(img,0,0,c.width,c.height)
    const src=c.toDataURL('image/webp',.9)
    if(src.length>220000)throw Error()
    return src
  }finally{URL.revokeObjectURL(url)}
}
export function fleetPanel(fleet,{persist,model,paint,resize,notice,active}){
  const panel=$('paintPanel'),list=$('paintList'),search=$('searchPaint'),group=$('paintGroup')
  const editor=$('customPaint')
  let badge='',draft=0,revision=0
  const entries=()=>fleet.custom?[fleet.custom,...liveries]:liveries
  let previewSource=''
  const previewKey=()=>JSON.stringify([fleet.model,paintFor(fleet).id])
  const standard=()=>fleet.model==='b748'&&fleet.b748==='cola'
  const factoryAirbus=()=>fleet.model==='a380'&&fleet.a380==='chinasouthernairlines'
  const previews={}
  for(const model of ['a380','b748']){
    try{
      const cached=JSON.parse(localStorage.getItem('flightSim.preview.'+model))
      if(/^data:image\/(webp|png);base64,[a-z0-9+/]+=*$/i.test(cached?.url))previews[model]=cached
    }catch{}
  }
  function snapshot(canvas,view='external'){
    if(standard()||factoryAirbus()||!canvas.width||!canvas.height)return
    const current=previews[fleet.model],key=previewKey()
    // Keep a full-aircraft view over a detail, and a wider photo over
    // the narrow portrait or open-drawer preview. Never stretch a frame.
    const score=(view==='engine'?0:4000)+Math.min(1800,canvas.width)+(panel.hidden?1500:0)
    if(current?.key===key&&current.score>=score)return
    const c=document.createElement('canvas')
    c.width=Math.min(1320,canvas.width)
    c.height=Math.round(c.width*canvas.height/canvas.width)
    c.getContext('2d').drawImage(canvas,0,0,c.width,c.height)
    try{
      const next={key,score,aspect:c.width/c.height,url:c.toDataURL('image/webp',.89)}
      previews[fleet.model]=next
      localStorage.setItem('flightSim.preview.'+fleet.model,JSON.stringify(next))
    }catch{}
  }
  function summary(){
    const preview=previews[fleet.model]
    const d=paintFor(fleet)
    for(const b of document.querySelectorAll('button[data-model]')){
      b.classList.toggle('current',b.dataset.model===fleet.model)
      b.setAttribute('aria-pressed',String(b.dataset.model===fleet.model))
    }
    $('maker').textContent=fleet.model==='a380'?'AIRBUS':'BOEING'
    $('typeName').textContent=fleet.model==='a380'?'A380-800':'747-8'
    const name=document.createElement('span'),change=document.createElement('span')
    name.textContent=d.name
    change.textContent='换机换装 ›'
    $('homePaint').replaceChildren(swatch(d),name,change)
    $('paintName').textContent=d.name
    $('openPaint').querySelector('i').replaceWith(swatch(d))
    $('app').dataset.aircraft=fleet.model
    // The two factory presets are available on the first visit, even
    // without WebGL. Never create a hangar or read back a frame on Home.
    const landing=$('landing'),cached=preview?.key===previewKey()
    const stock=factoryAirbus()
    const url=standard()?apron:stock?airbus:cached?preview.url:sky
    const aspect=!stock&&cached&&Number.isFinite(preview.aspect)?preview.aspect:16/9
    landing.classList.toggle('customFleet',!standard())
    landing.classList.toggle('factoryA380',stock)
    landing.style.setProperty('--photo-aspect',String(standard()?16/9:Math.min(4,Math.max(.25,aspect))))
    if(previewSource!==url){
      landing.style.setProperty('--apron','url("'+url+'")')
      previewSource=url
    }
  }
  async function prepareHome(){
    const src=previewSource
    try{
      const photo=await image(src)
      // Portrait snapshots made before aspect was persisted.
      if(src===previewSource)$('landing').style.setProperty('--photo-aspect',String(photo.width/photo.height))
    }catch{
      if(src!==previewSource)return
      // Drop a damaged local thumbnail. A later summary must not pick it
      // up again, and the next visit to the hangar should replace it.
      if(previews[fleet.model]?.url===src){
        delete previews[fleet.model]
        try{localStorage.removeItem('flightSim.preview.'+fleet.model)}catch{}
      }
      $('landing').style.setProperty('--apron','url("'+sky+'")')
      $('landing').style.setProperty('--photo-aspect','1.7778')
      previewSource=sky
    }
  }
  function filtered(){
    const query=normalize(search.value)
    const exact=Object.hasOwn(shortcuts,query)?shortcuts[query]:null
    return entries().filter(d=>(!group.value||d.category===group.value)&&
      (exact?d.id===exact:!query||normalize([d.name,d.sub,d.id].join(' ')).includes(query)))
  }
  function results(){
    const data=filtered()
    $('paintCount').textContent=data.length+' 款'
    list.replaceChildren()
    for(const item of data){
      const b=document.createElement('button')
      b.dataset.livery=item.id
      const text=document.createElement('span'),small=document.createElement('small')
      text.textContent=item.name
      small.textContent=item.sub||'自定义'
      text.append(small)
      b.title=item.name+' · '+item.sub
      b.append(swatch(item),text)
      b.setAttribute('aria-pressed',String(item.id===fleet[fleet.model]))
      list.append(b)
    }
    if(!data.length){
      const empty=document.createElement('div')
      empty.textContent='没有匹配的涂装。可切换行业或自定义。'
      list.append(empty)
    }
    list.scrollTop=0
  }
  function mark(){
    for(const btn of list.querySelectorAll('[data-livery]'))btn.setAttribute('aria-pressed',String(btn.dataset.livery===fleet[fleet.model]))
  }
  function showBadge(src){
    badge=src||''
    $('badgePreview').hidden=!badge
    if(badge)$('badgeImage').src=badge
    else $('badgeImage').removeAttribute('src')
  }
  function edit(on){
    editor.hidden=$('applyBrand').hidden=!on
    $('conceptTag').hidden=on
    $('closePaint').textContent=on?'取消':'完成 ✓'
    $('closePaint').setAttribute('aria-label',on?'取消编辑':'关闭涂装库')
    $('previousPaint').disabled=$('nextPaint').disabled=on
    list.hidden=panel.querySelector('.paintFilters').hidden=on
    $('editBrand').textContent=on?'‹ 返回品牌库':'＋ 自定义涂装'
    if(on){
      const d=fleet.custom||paintFor(fleet)
      $('paintCount').textContent='自定义'
      $('brandName').value=fleet.custom?.name||Array.from(search.value).slice(0,12).join('')
      $('brandSub').value=fleet.custom?.sub||''
      $('brandDesign').value=d.design===4?0:d.design
      $('brandColor').value=d.paint
      $('brandTrim').value=d.trim
      $('brandFile').value=''
      showBadge(fleet.custom?.logo)
      $('applyBrand').disabled=false
      editor.scrollTop=0
    }else{
      draft++
      results()
    }
  }
  function toggle(open){
    panel.hidden=!open
    $('app').classList.toggle('painting',open)
    $('openPaint').setAttribute('aria-expanded',String(open))
    if(open){
      group.value=search.value=''
      edit(false)
      list.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'})
    }else{
      draft++
      $('previousPaint').disabled=$('nextPaint').disabled=false
    }
    resize()
  }
  async function ready(d){
    if(d?.logo&&!d.image){
      try{Object.defineProperty(d,'image',{value:await image(d.logo),configurable:true})}
      catch{d.logo='';notice('标志无法读取，已保留文字和颜色')}
    }
    return d
  }
  async function choose(d){
    if(!d||!active())return
    const ticket=++revision
    await ready(d)
    if(ticket!==revision||!active())return
    if(d.id==='custom'&&d!==fleet.custom){
      fleet.custom=d
      for(const [model,preview] of Object.entries(previews)){
        if(preview.key===JSON.stringify([model,'custom'])){
          delete previews[model]
          try{localStorage.removeItem('flightSim.preview.'+model)}catch{}
        }
      }
      group.value=search.value=''
      edit(false)
    }
    fleet[fleet.model]=d.id
    persist()
    summary()
    mark()
    paint(d)
  }
  function cycle(dir){
    if(!panel.hidden&&!editor.hidden)return
    const all=panel.hidden?entries():filtered()
    if(!all.length)return
    const i=all.indexOf(paintFor(fleet))
    const index=i<0?(dir<0?all.length-1:0):(i+dir+all.length)%all.length
    choose(all[index])
    if(!panel.hidden)list.children[index]?.scrollIntoView({block:'nearest'})
  }
  for(const name of ['经典',...categories,'自定义'])group.add(new Option(name,name))
  designs.forEach((name,i)=>$('brandDesign').add(new Option(name,i)))
  $('editBrand').onclick=()=>edit(editor.hidden)
  $('openPaint').onclick=()=>toggle(panel.hidden)
  $('closePaint').onclick=()=>{
    if(!editor.hidden){edit(false);$('editBrand').focus();return}
    toggle(false)
    $('openPaint').focus()
  }
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!panel.hidden){event.preventDefault();$('closePaint').click()}
  })
  search.oninput=group.onchange=results
  list.onclick=event=>{
    const id=event.target.closest('[data-livery]')?.dataset.livery
    if(id)choose(id==='custom'?fleet.custom:byId.get(id))
  }
  $('previousPaint').onclick=()=>cycle(-1)
  $('nextPaint').onclick=()=>cycle(1)
  $('clearBadge').onclick=()=>{draft++;$('brandFile').value='';showBadge();$('applyBrand').disabled=false}
  $('brandFile').onchange=async e=>{
    const file=e.target.files[0]
    if(!file)return
    const token=++draft
    $('applyBrand').disabled=true
    try{
      const src=await encode(file)
      if(token===draft){
        showBadge(src)
        $('badgePreview').scrollIntoView({block:'nearest'})
      }
    }catch{
      if(token===draft){e.target.value='';notice('标志无法读取，请使用 5 MB 以内的 PNG、WebP 或 JPEG 图片')}
    }finally{if(token===draft)$('applyBrand').disabled=false}
  }
  editor.onsubmit=e=>{
    e.preventDefault()
    if($('applyBrand').disabled)return
    const d=customLivery({name:$('brandName').value,sub:$('brandSub').value,
      paint:$('brandColor').value,trim:$('brandTrim').value,design:Number($('brandDesign').value),logo:badge})
    if(!d)return notice('请填写涂装名称')
    choose(d)
  }
  for(const b of document.querySelectorAll('button[data-model]'))b.onclick=()=>{
    if(!active()||fleet.model===b.dataset.model)return
    model(b.dataset.model)
  }
  return {summary,snapshot,ready,toggle,prepareHome,show(on){
    ++revision
    $('fleetDock').hidden=!on
    if(!on&&!panel.hidden)toggle(false)
    if(on)mark()
  }}
}
