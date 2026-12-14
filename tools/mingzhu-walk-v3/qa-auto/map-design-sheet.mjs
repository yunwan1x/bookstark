import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
const browser=await chromium.launch({args:['--no-sandbox']});
try{
 const p=await browser.newPage({viewport:{width:1666,height:886}});
 const src=name=>'data:image/png;base64,'+readFileSync(new URL('design-'+name+'-route.png',import.meta.url),'base64');
 await p.setContent(`<!DOCTYPE html><html lang="zh-CN"><meta charset="utf-8">
 <style>*{box-sizing:border-box}body{margin:0;padding:34px 40px;color:#f3f6ec;background:#0a191b;font:500 20px "Noto Sans CJK SC",sans-serif}
 header{display:flex;align-items:center;gap:24px;height:48px;margin-bottom:32px}
 b{font-size:31px;letter-spacing:1px}span{padding-left:24px;border-left:1px solid #54706a;color:#b8c9c6}
 strong{margin-left:auto;color:#a6e7cb;font-size:20px}
 main{display:flex;gap:28px}img{display:block;height:730px;border-radius:17px;box-shadow:0 0 0 1px #ffffff29}
 </style><header><b>明珠散步</b><span>地图选点与自驾路线</span><strong>正大广场　→　合肥南站 · 北广场</strong></header>
 <main><img src="${src('desk')}"><img src="${src('touch')}"></main></html>`);
 await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
 await p.screenshot({path:'qa-auto/map-design-sheet.png'});
}finally{await browser.close()}
