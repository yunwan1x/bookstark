import {textureImage} from '../rendering/texture-image.js';
// One shared sheet for price labels, floor directories, lightboxes and retail packs.
const TILE = 256;
const GRID = 8, ROWS = 16;
const floors = ['B1  鲜食超市', '1F  中庭服务', '2F  玻璃栈道', '3F  亲子零售', '4F  游乐美食', '5F  风味餐厅', '6F  特色餐饮', '7F  影城·摩天轮露台'];
let shared, photoSheet;
// One shared image request for existing in-store photographs and the
// Zhengda albedo tiles below them. No request before an indoor reel uses it.
export function indoorPhotos() {
  if (!photoSheet) {
    photoSheet = textureImage();
    photoSheet.src = new URL('./assets/interior-photos.webp', import.meta.url).href;
  }
  return photoSheet;
}

export function indoorPrints(T) {
  if (shared) return shared;
  const canvas = document.createElement('canvas');
  canvas.width = TILE * GRID; canvas.height = TILE * ROWS;
  const ctx = canvas.getContext('2d');
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  const sheet = indoorPhotos();
  const records = new Map();
  // All retail scenes share the same map. Keep prices, posters, packs and
  // directories at 256²; shorter labels still exceed their logical heights.
  const tops = Array(GRID).fill(0);
  const text = (str, x, y, size, color, bold = false, max = 226) => {
    ctx.fillStyle = color;
    ctx.font = (bold ? '700 ' : '500 ') + size + 'px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillText(str, x, y, max);
  };
  function paint({ x, y, height, style, title, sub, detail, tint, photo }) {
    const h = style === 'directory' ? 470 : style === 'poster' ? 365 : style === 'pack' ? 245 :
      style === 'marquee' ? 39 : style === 'wideLabel' ? 48 : 142;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, height / h);
    ctx.beginPath(); ctx.rect(0, 0, TILE, h); ctx.clip();
    ctx.fillStyle = tint; ctx.fillRect(0, 0, TILE, h);
    if (style === 'directory') {
      text('正大广场', 18, 40, 24, '#dfc397', true);
      text('楼层导览', 18, 82, 33, '#fffaec', true);
      text('FLOOR DIRECTORY', 20, 105, 14, '#d5ba92');
      floors.forEach((label, i) => {
        const y = 145 + i * 40;
        ctx.fillStyle = label.startsWith(title) ? '#ae8059' : '#425556';
        ctx.fillRect(15, y - 24, 226, 31);
        text(label, 27, y, 21, '#fff1d9', true);
      });
    } else if (style === 'marquee') {
      text(title,14,27,25,'#fff5d9',true,126);
      text(sub,152,25,12,'#efdbad',true,94);
    } else if(style==='wideLabel') {
      ctx.fillStyle='#f2dfa28a';ctx.fillRect(8,9,1.8,30);
      text(title,15,28,22,'#fff6e5',true,144);
      text(sub,165,26,9,'#e6ceb0',true,81);
      text(detail,15,41,9,'#f1e8cf',false,228);
    } else if (style === 'poster' || style === 'pack') {
      const imageH = h * (style === 'poster' ? .69 : .53);
      if (photo >= 0 && sheet.complete && sheet.naturalWidth) {
        const w = sheet.naturalWidth / 2, sh = Math.min(sheet.naturalHeight, sheet.naturalWidth) / 2;
        const crop = Math.min(w / TILE, sh / imageH);
        const cw = TILE * crop, ch = imageH * crop;
        ctx.drawImage(sheet, (photo % 2) * w + (w - cw) / 2, Math.floor(photo / 2) * sh + (sh - ch) / 2,
          cw, ch, 0, 0, TILE, imageH);
      } else if (photo === -2 || photo === -3) {
        const train = photo === -2, fade = ctx.createLinearGradient(0,0,0,imageH);
        fade.addColorStop(0,train?'#b55336':'#182d4f');
        fade.addColorStop(1,train?'#edbf8b':'#8e687d');
        ctx.fillStyle=fade;ctx.fillRect(0,0,TILE,imageH);
        ctx.fillStyle=train?'#ffdea0':'#efd9a7';ctx.beginPath();ctx.arc(175,58,train?38:18,0,Math.PI*2);ctx.fill();
        if(train){
          for(const [i,x] of [5,47,89,131,173].entries()){
            const y=127-i*3;ctx.fillStyle='#413f41';ctx.fillRect(x,y,41,33);
            ctx.fillStyle='#e8ae70';for(let k=0;k<4;k++)ctx.fillRect(x+4+k*9,y+6,6,9);
            ctx.fillStyle='#332f33';for(const dx of [8,32]){ctx.beginPath();ctx.arc(x+dx,y+34,4,0,7);ctx.fill();}
          }
          ctx.strokeStyle='#674d43';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(-7,168);ctx.lineTo(264,151);ctx.stroke();
        }else{
          for(let i=0;i<17;i++){
            const h=25+((i*53)%86),x=i*16;ctx.fillStyle=i%2?'#2f3d53':'#38465d';ctx.fillRect(x,180-h,17,h);
            ctx.fillStyle='#d9ac7f';for(let k=0;k<h-12;k+=11)ctx.fillRect(x+4+(i%2)*5,180-h+6+k,4,3);
          }
          ctx.fillStyle='#26394a';ctx.fillRect(0,180,256,imageH-180);
          for(let i=0;i<22;i++){ctx.fillStyle=i%3?'#92796c':'#aba07f';ctx.fillRect((i*41)%256,184+i*2,3+(i%7)*2,1);}
        }
      } else if (style === 'pack' && photo < 0) {
        ctx.fillStyle='#ffffff13';ctx.fillRect(9,9,238,imageH-16);
        if(title.includes('纸巾')){
          for(let i=0;i<3;i++){
            const x=68+i*48,y=39+i%2*12;ctx.fillStyle='#dfdfca';ctx.fillRect(x,y,42,54);
            ctx.fillStyle='#f5f1df';ctx.beginPath();ctx.ellipse(x+21,y,21,7,0,0,Math.PI*2);ctx.fill();
            ctx.fillStyle='#9e987c';ctx.beginPath();ctx.ellipse(x+21,y,6,2.4,0,0,Math.PI*2);ctx.fill();
          }
        }else{
          ctx.fillStyle='#b47c49';ctx.beginPath();ctx.ellipse(126,79,65,30,0,0,Math.PI);ctx.fill();
          ctx.fillStyle='#ede0b2';ctx.beginPath();ctx.ellipse(126,78,62,11,0,0,Math.PI*2);ctx.fill();
          for(let i=0;i<28;i++){
            const a=i*2.4,r=Math.sqrt(i/28);
            ctx.fillStyle=i%3?'#c79c62':'#e9c995';ctx.beginPath();
            ctx.ellipse(126+Math.cos(a)*r*51,75+Math.sin(a)*r*12,8,4,a,0,Math.PI*2);ctx.fill();
          }
        }
      } else {
        ctx.fillStyle = '#ffffff15'; ctx.fillRect(12, 12, 232, imageH - 15);
        text(sub, 18, imageH * .58, 24, '#eee0bf', true);
      }
      ctx.fillStyle = '#d5b67c'; ctx.fillRect(0, imageH, TILE, 3);
      text(sub, 16, imageH + 22, 14, '#f4d69e', true);
      text(title, 14, imageH + 60, 32, '#fff6e4', true);
      text(detail, 16, h - 14, 15, '#efe5c7');
    } else if (style === 'price') {
      ctx.fillStyle = '#faf6e9'; ctx.fillRect(0, 0, TILE, h);
      ctx.fillStyle = tint; ctx.fillRect(0, 0, TILE, 24);
      text('会员商品    /    仓储卖场', 9, 17, 14, '#fff', true);
      text(title, 9, 56, 24, '#242d31', true);
      text('¥', 10, 107, 24, tint, true); text(detail, 35, 110, 48, tint, true, 165);
      text(sub, 10, 134, 14, '#4d5352');
      for (let i = 0; i < 15; i++) {
        ctx.fillStyle = '#34434a'; ctx.fillRect(201 + 3 * i, 79, i % 3 === 0 ? 2 : 1, 32);
      }
    } else if(style==='screen') {
      ctx.fillStyle='#e1f4f7';ctx.fillRect(6,6,244,130);
      ctx.fillStyle=tint;ctx.fillRect(6,6,244,39);
      text(title,17,34,22,'#f3f8f8',true);
      text(sub,17,68,14,tint,true);
      ctx.fillStyle='#b8dbdf';ctx.fillRect(17,81,221,41);
      text(detail,25,109,20,'#214653',true);
    } else {
      ctx.fillStyle = '#ffffff35'; ctx.fillRect(12, 13, 5, h - 26);
      text(sub, 27, 36, 15, '#e6c997', true, 212);
      text(title, 25, 82, 32, '#fff6e5', true, 212);
      text(detail, 27, 117, 16, '#f1e8cf', false, 211);
    }
    ctx.restore();
  }
  sheet.onload = () => {
    let changed = false;
    for (const row of records.values()) {
      if (((row.style === 'poster' || row.style === 'pack') && row.photo >= 0 &&
          sheet.complete && sheet.naturalWidth) || !/^#[0-9a-f]{6}$/i.test(row.tint)) {
        paint(row);
        changed = true;
      }
    }
    if (changed) texture.needsUpdate = true;
  };
  shared = {
    material: new T.MeshBasicMaterial({ map: texture, toneMapped: false }),
    uv(style, title, sub, detail, tint, photo = -1) {
      const key = [style, title, sub, detail, tint, photo].join('/');
      if (!records.has(key)) {
        const height = style === 'label' ? 192 : style === 'wideLabel' || style === 'marquee' ? 64 : TILE;
        const y = Math.min(...tops), column = tops.indexOf(y);
        if (y + height > canvas.height) throw Error('室内图集已满');
        tops[column] += height;
        const row = { x: column * TILE, y, height, style, title, sub, detail, tint, photo };
        records.set(key, row); paint(row); texture.needsUpdate = true;
      }
      const { x, y, height } = records.get(key), pad = TILE * .007;
      return [(x + pad) / canvas.width, 1 - (y + height - pad) / canvas.height,
        (x + TILE - pad) / canvas.width, 1 - (y + pad) / canvas.height];
    },
  };
  return shared;
}
