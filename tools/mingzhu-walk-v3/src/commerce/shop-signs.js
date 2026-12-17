import { SHOP_THEMES } from './shop-layout.js';
import { signage } from './city-commerce.js';

const PALETTE = ['#b45238', '#dba449', '#7f9c59', '#58918b', '#ae7867', '#ded0a7'];
const CHINESE = '"Noto Sans CJK SC", "Microsoft YaHei", "PingFang SC", sans-serif';
const SERIF = '"Noto Serif CJK SC", "Songti SC", SimSun, serif';
const W = 256, H = 128, COLS = 8;
const ROWS = Math.ceil((SHOP_THEMES.length + 14 + signage.length) / COLS);

function letters(ctx, title, x, y, maxWidth, font) {
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, x, y, maxWidth);
}

function fascia(ctx, theme, i) {
  const { name, caption, board, ink, accent, style } = theme;
  ctx.fillStyle = board;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#14191a46';
  ctx.fillRect(0, 0, W, 9);
  ctx.fillRect(0, 117, W, 11);
  ctx.fillStyle = style === 'paper' ? '#ffffff26' : '#fff5dc12';
  for (let x = 13; x < W; x += style === 'ribbon' ? 19 : 47) ctx.fillRect(x, 9, 1, 107);
  ctx.strokeStyle = accent;
  if (style === 'serif' || style === 'paper') {
    ctx.lineWidth = style === 'serif' ? 2.1 : 1.4;
    ctx.strokeRect(10, 14, 236, 98);
    ctx.strokeRect(15, 19, 226, 88);
  } else {
    ctx.fillStyle = accent;
    if (style === 'ribbon') {
      ctx.fillRect(12, 23, 9, 79);
      ctx.fillRect(235, 23, 9, 79);
    } else {
      ctx.fillRect(22, 24, 212, 2);
      ctx.fillRect(26, 102, 204, 2);
    }
  }
  const logoX=32,logoY=63;
  ctx.save();ctx.translate(logoX,logoY);ctx.strokeStyle=accent;ctx.fillStyle=ink;ctx.lineJoin=ctx.lineCap='round';
  if(i===0){
    ctx.fillStyle='#fff2d9';ctx.fillRect(-16,-40,32,80);ctx.fillStyle=board;
    for(const x of [-12,2])ctx.fillRect(x,16,7,24);
    letters(ctx,'KFC',0,-8,30,'900 23px sans-serif');
  }else if(i===2){
    ctx.strokeStyle='#f6bd32';ctx.lineWidth=4.8;ctx.beginPath();ctx.moveTo(-15,20);
    ctx.bezierCurveTo(-15,-34,-1,-40,0,12);ctx.bezierCurveTo(4,-40,16,-34,16,20);ctx.stroke();
  }else{
    ctx.lineWidth=2.5;ctx.beginPath();ctx.roundRect(-15,-28,30,56,style==='paper'?1:8);ctx.stroke();
    ctx.font='900 27px '+(style==='serif'?SERIF:CHINESE);ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(({pharmacy:'✚',cafe:'茶',flowers:'花',books:'書',grocery:'市',salon:'剪',food:'味',dining:'食'})[theme.category]||name[0],0,0,27);
  }
  ctx.restore();
  ctx.fillStyle=ink;ctx.shadowColor='#20191594';ctx.shadowOffsetY=3;ctx.shadowBlur=1.5;
  letters(ctx,name,144,57,176,`900 ${name.length<5?57:50}px ${style==='serif'?SERIF:CHINESE}`);
  ctx.shadowBlur=ctx.shadowOffsetY=0;
  letters(ctx,caption,144,96,157,`650 15px ${CHINESE}`);
  ctx.fillStyle=accent;ctx.fillRect(54,32,1.5,63);

}

function paperPoster(ctx, key) {
  const dark = key % 2 === 1;
  ctx.fillStyle = dark ? '#422d26' : '#e8dbc2';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = dark ? '#f5dfbb' : '#412c2b';
  const titles = ['今日推荐', '新鲜到店', '欢迎光临', '热卖套餐', '当季新品', '收银取餐',
    '咖啡与面包', '花束预订', '邻里好物', '入店挑选', '新品上线', '理发造型'];
  letters(ctx, titles[key % titles.length], 128, 24, 226, `750 24px ${CHINESE}`);
  for (let i = 0; i < 3; i++) {
    const x = 19 + i * 78;
    ctx.fillStyle = PALETTE[(key + i * 2) % PALETTE.length];
    ctx.fillRect(x, 43, 62, 49);
    ctx.fillStyle = dark ? '#e5b66e' : '#fff2d8';
    ctx.beginPath();
    ctx.ellipse(x + 31, 70, 21, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = dark ? '#ecd8c1' : '#594c42';
    ctx.fillRect(x + 5, 100, 51, 1.6);
    ctx.fillRect(x + 11, 105, 39, 1.15);
  }
  ctx.strokeStyle = dark ? '#c9a579' : '#806650';
  ctx.strokeRect(6, 6, 244, 116);
}

function distantWindow(ctx, tint) {
  ctx.fillStyle = '#1e2d31';
  ctx.fillRect(0, 0, W, H);
  const glass = ctx.createLinearGradient(0, 3, 0, 119);
  if (tint === 1) {
    glass.addColorStop(0, '#216076');
    glass.addColorStop(.63, '#947354');
    glass.addColorStop(1, '#463325');
  } else {
    glass.addColorStop(0, '#6291a0');
    glass.addColorStop(.58, '#374c50');
    glass.addColorStop(1, '#38332b');
  }
  ctx.fillStyle = glass;
  ctx.fillRect(7, 7, 242, 113);
  ctx.fillStyle = '#c1d6d52d';
  ctx.beginPath();
  ctx.moveTo(7, 9); ctx.lineTo(91, 9); ctx.lineTo(153, 119); ctx.lineTo(80, 119); ctx.fill();
  ctx.fillStyle = '#221e1bd8';
  ctx.fillRect(10, 84, 235, 24);
  ctx.fillStyle = '#e6b478bc';
  for (let x = 15; x < W - 15; x += 27) {
    ctx.fillRect(x, 76, 11 + (x % 4), 7);
    ctx.fillRect(x, 60, 16, 2);
  }
  ctx.fillStyle = '#242728';
  for (const x of [5, 76, 129, 181, 246]) ctx.fillRect(x, 8, 4, 110);
  ctx.fillStyle = '#d6bfa2';
  ctx.fillRect(136, 67, 2, 14);
  ctx.fillRect(122, 67, 2, 14);
}

export function createSignAtlas(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = COLS * W;
  canvas.height = ROWS * H;
  const ctx = canvas.getContext('2d', { alpha: false });
  const art = [
    ...SHOP_THEMES.map((theme, i) => () => fascia(ctx, theme, i)),
    ...Array.from({ length: 12 }, (_, i) => () => paperPoster(ctx, i)),
    () => distantWindow(ctx, 0), () => distantWindow(ctx, 1),
    ...signage.map((text,i)=>()=>{
      const warm=i===1||i===2;
      ctx.fillStyle=warm?'#594236':'#355b50';ctx.fillRect(0,0,W,H);
      ctx.lineWidth=3;ctx.strokeStyle=warm?'#d9ae79':'#adc7a6';ctx.strokeRect(9,8,238,112);
      ctx.fillStyle='#f4e6c8';letters(ctx,text,128,65,214,`850 54px ${CHINESE}`);
    }),
  ];
  for (const [i, draw] of art.entries()) {
    ctx.save();
    ctx.translate((i % COLS) * W, Math.floor(i / COLS) * H);
    draw();
    ctx.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return { texture, posterStart: SHOP_THEMES.length, windowDay: SHOP_THEMES.length + 12, windowNight: SHOP_THEMES.length + 13,
    hoursStart: SHOP_THEMES.length + 14 };
}

export function atlasUV(index) {
  const ix = index % COLS, iy = Math.floor(index / COLS);
  return [(ix + .011) / COLS, 1 - (iy + .977) / ROWS, (ix + .989) / COLS, 1 - (iy + .023) / ROWS];
}
