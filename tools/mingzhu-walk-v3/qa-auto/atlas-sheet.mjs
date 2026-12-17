import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
mkdirSync("../mingzhu-fleet-31300",{recursive:true});
const b=await chromium.launch({args:['--no-sandbox']});
try{
 const p=await b.newPage({viewport:{width:1200,height:800}});
 await p.setContent('<style>body{margin:0}canvas{width:1200px;display:block}</style><canvas width="2016" height="1344"></canvas>');
 const report=await p.evaluate(async ([src,img])=>{
  const {paintAtlas,campaigns,atlasCols,atlasRows}=await import('data:text/javascript;base64,'+src);
  const c=document.querySelector('canvas'),t=document.createElement('canvas');
  t.width=1920;t.height=256;
  const i=new Image();i.src='data:image/webp;base64,'+img;await i.decode();
  const sizes=[];
  for(const width of [256,336]){
    const h=width/2;
    c.width=atlasCols*width;c.height=atlasRows*h;
    const g=c.getContext('2d',{willReadFrequently:true});
    const tiles=()=>campaigns.map((_,k)=>{
      const a=g.getImageData(k%atlasCols*width,Math.floor(k/atlasCols)*h,width,h).data;
      let colour=0,pixels=0;
      for(let j=0;j<a.length;j+=4){
        if(a[j+3])pixels++;
        colour=Math.imul(colour^(a[j]+(a[j+1]<<8)+(a[j+2]<<16)),16777619);
      }
      return pixels>width*h*.95?colour:null;
    });
    t.width=t.width;
    paintAtlas(c,t);const fallback=tiles();
    paintAtlas(c,t,i);const full=tiles();
    sizes.push({width:c.width,height:c.height,full:new Set(full.filter(n=>n!=null)).size,
      fallback:new Set(fallback.filter(n=>n!=null)).size,changed:full.filter((n,k)=>n!==fallback[k]).length});
  }
  return [campaigns.length,sizes,c.toDataURL('image/webp',.93).split(',')[1]];
 },['src/vehicles/fleet-studio.js','src/assets/fleet-brands.webp'].map(x=>readFileSync(x).toString('base64')));
 for(const probe of report[1]){
   assert.equal(probe.full,48);assert.equal(probe.fallback,40);assert.equal(probe.changed,8);
 }
 mkdirSync('../mingzhu-fleet-31300/qa',{recursive:true});
 writeFileSync('../mingzhu-fleet-31300/qa/atlas.json',JSON.stringify(report[1],null,2));
 console.log(report.slice(0,2));writeFileSync('../mingzhu-fleet-31300/brands.webp',Buffer.from(report[2],'base64'));
 await p.screenshot({path:'../mingzhu-fleet-31300/brands.jpg',quality:95})
}finally{await b.close()}
