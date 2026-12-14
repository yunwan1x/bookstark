import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const dir=resolve('../mingzhu-fleet-31300');
const roster=JSON.parse(readFileSync(dir+'/qa/desktop-roster.json'));
const fleet=roster.seen.filter((r,i,all)=>i===all.findIndex(v=>v[0]===r[0]));
const cards=model=>fleet.filter(r=>r[2]===model).map(([key,title,model,id,ad])=>[key,title,ad]);
const trucks=cards('truck'),semi=trucks.filter(([key])=>key.endsWith('Semi'));
assert.equal(semi.length,3);assert.equal(trucks.length,13);assert.equal(roster.owned.length,13);
const sections=[
  ['haul','三款长途半挂','三轴高顶牵引车搭配三轴挂车。第一张图使用半径 12 米的弯道测试姿态。',[
    ['turn','牵引销转向测试','挂车沿后轮轨迹跟随'],['tractor','驾驶室近景','高顶卧铺 · 双后桥'],
    ...semi,['haul','搭乘视角','街道实测 · 车外','street']]],
  ['truck','十款城市货车','按用途组合驾驶室、轴组和上装。封闭式货厢采用整车彩绘，工程车保留作业装备。',trucks.filter(([key])=>!key.endsWith('Semi'))],
  ['cars','十三款自用座驾','从座驾菜单选择车型。车顶、玻璃、尾部和附件与车身一起切换。',roster.owned.map(r=>[r.form,r.title,r.plate])],
  ['bus','三款主路客车','侧窗与乘客门保留独立结构，广告位于窗下并随车门移动。',cards('bus')],
  ['ads','48 款车身广告','保留 8 个原主题，新增 16 个合肥及安徽相关主题、24 个其他品牌主题。品牌插画为游戏自绘。',[['brands','6 列 × 8 行','桌面版 · 2016 × 1344','atlas']]],
];
const media=(f,alt,folder='after')=>{
  const file=folder==='atlas'?'brands.webp':(folder==='street'?'':'after/')+'desktop-'+f+'.jpg';
  return '<img alt="'+alt+'" src="data:image/'+(folder==='atlas'?'webp':'jpeg')+';base64,'+readFileSync(dir+'/'+file).toString('base64')+'">';
};
const contents=sections.map(([id,title,caption,photos])=>'<section id="'+id+'"><h2>'+title+'</h2><p>'+caption+'</p><div class="grid">'+photos.map(([f,name,hint,folder])=>'<button aria-label="查看'+name+'大图">'+media(f,name+' · '+hint,folder)+'<span><b>'+name+'</b><small>'+hint+'</small></span></button>').join('')+'</div></section>').join('');
writeFileSync(dir+'/fleet.html',`<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>明珠漫步 · 车型与车身彩绘</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f7f6f0;color:#112a32;font:16px/1.6 system-ui,sans-serif}
main{max-width:1432px;margin:auto;padding:30px clamp(16px,4vw,56px) 64px}header,span,nav{display:flex;align-items:center;justify-content:space-between;gap:12px}header{border-bottom:2px solid #233b41;padding-bottom:16px}em{font:700 14px/1.4 system-ui;color:#16695e}h1{font-size:clamp(22px,2.2vw,34px);margin:0;letter-spacing:.03em}
nav{justify-content:flex-start;flex-wrap:wrap;gap:5px 24px;padding-top:14px}a{color:#21594d;text-decoration:underline;text-underline-offset:4px;font-weight:600;font-size:15px}
h2{margin:28px 0 4px;font-size:23px}p,footer{color:#485e62;margin:0 0 16px;font-size:15px}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px}
button{font:inherit;color:inherit;border:0;padding:0;background:transparent;cursor:zoom-in;text-align:left}img{display:block;width:100%;height:auto;border-radius:8px}button:hover img,button:focus-visible img{outline:3px solid #248173;outline-offset:3px}span{padding:9px 0;border-bottom:1px solid #ccd4d1}small{color:#486065;font-size:14px}
dialog{background:#152a31;border:0;padding:12px;max-width:96vw;max-height:95vh;color:white;border-radius:12px}dialog::backdrop{background:#071215de}dialog img{object-fit:contain;max-height:80vh;width:auto;max-width:100%}dialog button{display:block;padding:6px 8px;cursor:pointer;margin-left:auto}footer{padding-top:32px}
#ads .grid{grid-template-columns:1fr}#haul img{aspect-ratio:2;object-fit:contain;background:#bbc7cd}
@media(min-width:950px){#cars .grid,#bus .grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:720px){.grid{grid-template-columns:1fr;gap:18px}small{font-size:13px}nav{gap:8px 16px}header{flex-wrap:wrap}main{padding-top:14px}}
</style>
<main><header><h1>明珠漫步 · 车型与车身彩绘</h1><em>3.130.0　 本地预览</em></header>
<nav>${sections.map(([id,title])=>'<a href="#'+id+'">'+title+'</a>').join('')}</nav>
${contents}<footer>除街道实测画面外，车型图采用游戏模型在统一背景下渲染。点击图片放大，再点一次或按 Esc 返回。测试图集独立于游戏包。</footer></main>
<dialog aria-label="涂装大图"><button>关闭 ×</button><img alt=""></dialog>
<script>const box=document.querySelector('dialog'),photo=box.querySelector('img');document.querySelectorAll('main button').forEach(button=>button.onclick=()=>{const image=button.querySelector('img');photo.src=image.src;photo.alt=image.alt;box.showModal()});box.onclick=()=>box.close();</script></html>`);
const browser=await chromium.launch({args:['--no-sandbox']});
try{
 for(const isTouch of [false,true]){
   const p=await browser.newPage({viewport:isTouch?{width:390,height:844}:{width:1440,height:4900},hasTouch:isTouch});
   await p.goto(pathToFileURL(dir+'/fleet.html').href);
   const data=await p.evaluate(()=>[document.documentElement.scrollWidth<=innerWidth,[...document.querySelectorAll('main img')].every(i=>i.naturalWidth>700)]);
   assert.deepEqual(data,[true,true]);
   if(!isTouch)for(const [name,out] of [['haul','semis'],['truck','trucks'],['cars','cars'],['bus','buses']]){
     const b=await p.locator('#'+name).boundingBox();
     await p.screenshot({path:dir+'/'+out+'.jpg',type:'jpeg',quality:94,clip:{x:0,y:b.y-22,width:1440,height:Math.ceil(b.height+43)},fullPage:true});
   }
   const button=p.locator('#truck button').nth(1);
   if(isTouch)await button.tap();else await button.click();
   assert.ok(await p.locator('dialog').isVisible());
   if(isTouch)await p.locator('dialog button').tap();else await p.keyboard.press('Escape');
   assert.ok(!(await p.locator('dialog').isVisible()));
   console.log('gallery',isTouch?'touch':'desktop',await p.locator('main img').count(),'OK');
   await p.close();
 }
}finally{await browser.close()}
