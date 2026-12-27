import test from 'node:test'
import assert from 'node:assert/strict'
import {
  categories,catalogue,classic,liveries,designs,byId,airliners,
  customLivery,restoreFleet,paintFor,titleFrame
} from '../src/sim/brands.js'
import {marks} from '../src/render/brand-marks.js'

test('offline catalogue offers 12 distinct brands per category plus the classic livery',()=>{
  assert.equal(categories.length,12)
  assert.equal(catalogue.length,144)
  assert.equal(new Set(catalogue.map(b=>b.name)).size,144)
  for(const category of categories)
    assert.equal(catalogue.filter(b=>b.category===category).length,12,category)
  assert.deepEqual(liveries,[classic,...catalogue])
  assert.equal(byId.size,liveries.length)
  assert.equal(byId.has('custom'),false)
  for(const item of liveries){
    assert.match(item.id,/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    assert.equal(byId.get(item.id),item)
  }
})

// Source paths compared with the corresponding Simple Icons 16.41.0 SVGs.
// A slug here is an icon key, not necessarily the English fuselage title.
test('each bundled vector path belongs to the intended Chinese menu entry',()=>{
  const expected={
    chinasouthernairlines:'中国南方航空',airchina:'中国国际航空',chinaeasternairlines:'中国东方航空',
    chinarailway:'中国铁路',shenzhenmetro:'深圳地铁',huawei:'华为',xiaomi:'小米',dji:'大疆创新',
    lenovo:'联想',oppo:'OPPO',vivo:'vivo',honor:'荣耀',oneplus:'一加',meizu:'魅族',tplink:'普联',
    harmonyos:'鸿蒙',mg:'名爵',alibabadotcom:'阿里巴巴',baidu:'百度',bytedance:'字节跳动',
    deepseek:'深度求索',wechat:'微信',alipay:'支付宝',alibabacloud:'阿里云',sinaweibo:'微博',
    zhihu:'知乎',douban:'豆瓣',tiktok:'抖音',bilibili:'哔哩哔哩',kuaishou:'快手',
    xiaohongshu:'小红书',neteasecloudmusic:'网易云音乐',anta:'安踏',lining:'李宁',
    taobao:'淘宝',meituan:'美团',ecovacs:'科沃斯'
  }
  assert.deepEqual(Object.keys(marks).sort(),Object.keys(expected).sort())
  assert.equal(new Set(Object.values(marks)).size,Object.keys(marks).length)
  for(const [id,name] of Object.entries(expected)){
    assert.equal(byId.get(id)?.name,name)
    assert.match(marks[id],/^M[MLHVCSQTAZmlhvcsqtaz0-9., +e-]+$/u,id)
  }
})

test('catalogue entries have printable titles, two distinct colours and a known stencil',()=>{
  assert.deepEqual(designs,['弧光','双线','折翼','全彩'])
  const latin=[]
  for(const {id,name,sub,paint,trim,design} of catalogue){
    if(!/\p{Script=Han}/u.test(name))latin.push(name)
    assert.ok(name.length>0&&name.length<=12,id)
    assert.match(sub,/^[A-Z0-9][A-Z0-9 '.°-]*$/u,id)
    assert.ok(sub.length<=30,id)
    for(const colour of [paint,trim])assert.match(colour,/^#[a-f0-9]{6}$/i,id)
    assert.notEqual(paint,trim,id)
    assert.ok(Number.isInteger(design)&&designs[design],id)
  }
  assert.deepEqual(latin.sort(),['MANNER','OPPO','TCL','vivo'])
  assert.equal(byId.get('361').sub,'361°')
  assert.equal(byId.get('cestbon').sub,"C'ESTBON")
  assert.equal(byId.get('zhen').name,'真功夫')
})

test('switching the active aircraft recalls its own paint after saving',()=>{
  assert.deepEqual(Object.keys(airliners).sort(),['a380','b748'])
  for(const boeing of liveries)for(const airbus of liveries){
    const fleet=restoreFleet({model:'a380',a380:airbus.id,b748:boeing.id})
    assert.equal(paintFor(fleet),airbus)
    assert.equal(paintFor(fleet,'b748'),boeing)
    fleet.model='b748'
    const saved=restoreFleet(JSON.parse(JSON.stringify(fleet)))
    assert.equal(paintFor(saved),boeing)
    assert.equal(paintFor(saved,'a380'),airbus)
  }
})

const custom={name:'江南航空',sub:'JIANGNAN AIR',paint:'#1eB3a1',trim:'#FDE822',design:0}

test('legacy saves default to the 747 and corrupted entries fall back per model',()=>{
  for(const old of [undefined,null,true,5,'747',[],{livery:'huawei'},{model:'bogus'}]){
    const fleet=restoreFleet(old)
    assert.equal(fleet.model,'b748')
    assert.equal(paintFor(fleet),classic)
    assert.equal(paintFor(fleet,'a380'),byId.get('chinasouthernairlines'))
  }
  for(const id of ['toString','__proto__','constructor','custom','',null,{},['huawei'],361]){
    const fleet=restoreFleet({model:'a380',a380:id,b748:'huawei',custom:{...custom,design:10}})
    assert.equal(paintFor(fleet),byId.get('chinasouthernairlines'))
    assert.equal(paintFor(fleet,'b748'),byId.get('huawei'))
    assert.equal(fleet.custom,undefined)
    const badBoeing=restoreFleet({a380:'361',b748:id})
    assert.equal(paintFor(badBoeing),classic)
    assert.equal(paintFor(badBoeing,'a380'),byId.get('361'))
  }
})

test('custom titles count Unicode code points and accept only configured enamel designs',()=>{
  assert.equal(byId.get('guimanlong')?.name,'桂满陇')
  const name='蓝'.repeat(11)+'𠮷',sub='A'.repeat(29)+'🛫'
  for(const design of designs.keys()){
    const clean=customLivery({...custom,design,id:'huawei',name:' '+name+'超长',sub:' '+sub+'x'})
    assert.equal(clean.name,name)
    assert.equal(clean.sub,sub)
    assert.equal(clean.id,'custom')
    assert.equal(clean.design,design)
    assert.equal(clean.paint,custom.paint)
    assert.equal(clean.trim,custom.trim)
  }
  for(const bad of [{name:'  '},{name:42},{design:-1},{design:.5},{design:'1'},{design:4},
    {paint:'blue'},{paint:'#FFF'},{trim:'#1e1e1g'},{trim:'#11223344'},{paint:['#abcdef']}]){
    assert.equal(customLivery({...custom,...bad}),undefined)
  }
  assert.equal(customLivery({...custom,sub:null}).sub,'')
})

test('a custom livery keeps its optional local image through swaps and removal',()=>{
  const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
  const webp='data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA=='
  const state={model:'a380',a380:'custom',b748:'huawei',custom:{...custom}}
  for(const logo of [png,webp,'']){
    state.custom.logo=logo
    const saved=restoreFleet(JSON.parse(JSON.stringify(state)))
    assert.equal(paintFor(saved).logo,logo)
    assert.equal(paintFor(saved).name,custom.name)
    assert.equal(paintFor(saved,'b748'),byId.get('huawei'))
  }
  for(const logo of [null,{},'https://example.com/mark.png','data:image/svg+xml;base64,AAAA',
    'data:image/png;base64,a','data:image/webp;base64,A===','data:image/png;base64,'+'A'.repeat(220000)]){
    const clean=customLivery({...custom,logo})
    assert.equal(clean.logo,'')
    assert.equal(clean.name,custom.name)
  }
})

// livery.js isolates the flower from the source icon's sloped tail.
// Catch an incompatible icon update before it can mask the flower in paint.
test('China Southern kapok remains separable from its tail silhouette',()=>{
  const [kapok,tail,...other]=marks.chinasouthernairlines.split('M24 ')
  assert.equal(tail,'3.434h-6.8636L0 20.566h17.1364Z')
  assert.deepEqual(other,[])
  assert.ok(kapok.lastIndexOf('M')>0)
  assert.match(kapok.slice(kapok.lastIndexOf('M')),/^M.+z$/i)
  const southern=paintFor(restoreFleet({model:'a380'}))
  assert.equal(southern.name,'中国南方航空')
  assert.equal(southern.sub,'CHINA SOUTHERN')
  assert.equal(southern.paint,'#007fa6')
  assert.notEqual(southern.paint,byId.get('huawei').paint)
})

test('all body titles clear forward exit frames and both window rows, including the script',()=>{
  const custom=customLivery({name:'远航',paint:'#033647',trim:'#dbbe7b',design:2})
  for(const design of [...liveries,custom]){
    const [z,y,w,h]=titleFrame(design)
    const left=z-w/2,right=z+w/2,bottom=y-h/2,top=y+h/2
    const m=9.5/512,along=76.3/4096
    assert.ok(left> -27.7+31*along&&right< -13.94-31*along)
    for(const windowTop of [3.36,3.7]){
      assert.ok(bottom>.84+m+.07&&top<windowTop-22*m-.07)
      assert.ok(top<4.08-88.3*m-.07||left> -22.93+24*along+.07)
    }
  }
})
