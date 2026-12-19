import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,readdirSync,realpathSync,rmSync,statSync,symlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {openPreview} from '../scripts/preview-assets.mjs'

function workspace(t){
  const temp=mkdtempSync(join(realpathSync(tmpdir()),'parking-preview-'))
  t.after(()=>rmSync(temp,{recursive:true,force:true}))
  return join(temp,'.parking-preview-v3')
}
test('分包贴图和样式在隔离来源下使用匿名跨域请求，已有设置与内联图不变',t=>{
  const dir=workspace(t),preview=openPreview([],dir)
  const image=preview.asset('webp',Buffer.from('image'))
  const css=preview.asset('css',Buffer.from('style'))
  preview.publish(`<link rel="stylesheet" href="${css.url}" integrity="${css.integrity}">
    <img id="rim" src="${image.url}"><img hidden data-practice="resin" src="${image.url}">
    <img crossorigin="anonymous" src="${image.url}"><img src="data:image/png;base64,AA==">`)
  const html=readFileSync(join(dir,'current.html'),'utf8')
  assert.equal(html.match(/crossorigin="anonymous"/g).length,4)
  assert.ok(html.includes(`<link crossorigin="anonymous" rel="stylesheet" href="${css.url}" integrity="${css.integrity}">`))
  assert.ok(html.includes('<img crossorigin="anonymous" id="rim"'))
  assert.ok(html.includes('<img crossorigin="anonymous" hidden data-practice='))
  assert.ok(html.includes('<img src="data:image/png;base64,AA==">'))
})
test('两个入口引用同一份资源，内容变更不会改旧资源',t=>{
  const dir=workspace(t),a=openPreview(['previous'],dir),b=openPreview([],dir)
  const data=Buffer.from('A'),first=a.asset('bin',data)
  const path=join(dir,first.url),before=statSync(path,{bigint:true})
  a.publish(first.url)
  assert.deepEqual(b.asset('bin',data),first)
  assert.equal(statSync(path,{bigint:true}).ctimeNs,before.ctimeNs)
  const other=b.asset('bin',Buffer.from('B'))
  assert.notEqual(other.url,first.url)
  b.publish(first.url)
  b.publish(other.url)
  assert.ok(readFileSync(join(dir,'previous.html'),'utf8').startsWith(first.url))
  assert.ok(readFileSync(join(dir,'current.html'),'utf8').startsWith(other.url))
  assert.equal(readdirSync(join(dir,'assets')).length,2)
  assert.deepEqual(readFileSync(path),data)
  writeFileSync(path,'broken')
  assert.throws(()=>b.asset('bin',data),/损坏/)
})
test('拒绝路径穿越、符号链接和覆盖外来文件',t=>{
  const dir=workspace(t)
  assert.throws(()=>openPreview(['../previous'],dir))
  assert.throws(()=>openPreview(['current','extra'],dir))
  assert.throws(()=>openPreview([],join(dir,'assets')))
  const p=openPreview([],dir),path=join(dir,'current.html')
  assert.throws(()=>p.asset('../x',Buffer.from('A')))
  writeFileSync(path,'private')
  assert.throws(()=>p.publish('wrong'),/覆盖/)
  symlinkSync(path,join(dir,'previous.html'))
  assert.throws(()=>openPreview(['previous'],dir).publish('wrong'),/覆盖/)
  assert.equal(readFileSync(path,'utf8'),'private')
  const bad=workspace(t)
  symlinkSync(dir,bad,'dir')
  assert.throws(()=>openPreview([],bad),/链接/)
})
