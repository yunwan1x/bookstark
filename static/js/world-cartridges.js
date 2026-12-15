// First-party, local renderers. Installed HTML tools are never identified by
// title or given access to these inputs; they launch in the normal tool runner.
import qrcode from '../vendor/qrcode-generator/2.0.4/qrcode.mjs';
import {tr} from './world-ui.js';

const green = ['#064836',tr('墨绿','Green')];
const blue = ['#164da4',tr('蓝色','Blue')];
const orange = ['#a93b12',tr('栗橙','Rust')];
const white = ['#ffffff',tr('白色','White')];
const encoder = new TextEncoder();
// Same byte encoding as QR Studio. Leave an uninterrupted 4-module quiet zone.
qrcode.stringToBytes = text => Array.from(encoder.encode(text));
function drawQR(canvas, {value,variant,color}) {
    if (encoder.encode(value).length > 1024) throw new Error(tr('内容过长，请缩短到 1024 字节以内。','Use at most 1024 bytes.'));
    const code = qrcode(0,'Q');
    code.addData(value,'Byte');
    code.make();
    const n = code.getModuleCount(), scale = Math.ceil(960/(n+8));
    canvas.width = canvas.height = (n+8)*scale;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle = color;
    for (let i=0; i<n; i++) for (let j=0; j<n; j++) {
        if (!code.isDark(i,j)) continue;
        const x = (4+j)*scale, y = (4+i)*scale;
        const finder = (i<7 && (j<7 || j>=n-7)) || (j<7 && i>=n-7);
        if (variant === 0 || finder) ctx.fillRect(x,y,scale,scale);
        else {
            ctx.beginPath();
            ctx.arc(x+scale/2,y+scale/2,scale*.5,0,2*Math.PI);
            ctx.fill();
        }
    }
}

// A pixel portrait for trying the controls before selecting a local photo.
function samplePortrait() {
    const tile = document.createElement('canvas');
    tile.width = 25;
    tile.height = 35;
    const ctx = tile.getContext('2d',{willReadFrequently:true});
    function box(color,...rect) {ctx.fillStyle = color; ctx.fillRect(...rect);}
    box('#25434a',3,23,19,12);
    box('#476574',5,22,15,13);
    box('#f8edcf',9,21,7,14);
    box('#d8e2e5',5,6,14,15);
    box('#fffcf1',7,4,10,16);
    box('#fffcf1',6,6,12,11);
    for (const x of [8,15]) {
        box('#182734',x,10,2,3);
        box('white',x,10,1,1);
    }
    box('#f8ac23',10,14,5,2);
    box('#da6b16',11,16,3,1);
    box('#087e72',5,20,15,3);
    box('#19c1ae',6,19,13,2);
    box('#087e72',15,22,3,9);
    box('#ffba33',15,28,3,1);
    return tile;
}
// For a solid backdrop only. Flood from the top edge so a white shirt enclosed
// by an outline isn't replaced just because it resembles the background.
function keyBackdrop(ctx,w,h) {
    const image = ctx.getImageData(0,0,w,h), pixels = image.data;
    const queue = new Uint32Array(w*h), seen = new Uint8Array(w*h);
    let count = 0;
    const [r,g,b] = pixels;
    if (pixels[3] < 245) return;
    function visit(i) {
        if (seen[i]) return;
        seen[i] = 1;
        const p = i*4;
        const delta = Math.hypot(pixels[p]-r,pixels[p+1]-g,pixels[p+2]-b);
        if (delta >= 60) return;
        pixels[p+3] *= Math.max(0,(delta-26)/34);
        queue[count++] = i;
    }
    for (let x=0; x<w; x++) visit(x);
    for (let n=0; n<count; n++) {
        const i = queue[n];
        if (i%w) visit(i-1);
        if (i%w !== w-1) visit(i+1);
        if (i>=w) visit(i-w);
        if (i<w*(h-1)) visit(i+w);
    }
    ctx.putImageData(image,0,0);
}
function drawPhoto(canvas, {value,variant,color}) {
    const img = value || samplePortrait();
    const w = canvas.width = variant ? 413 : 295;
    const h = canvas.height = variant ? 579 : 413;
    const ratio = Math.max(w/img.width,h/img.height);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = !!value;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img,(w-img.width*ratio)/2,(h-img.height*ratio)/2,img.width*ratio,img.height*ratio);
    if (color === 'original') return;
    if (value) keyBackdrop(ctx,w,h);
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = color;
    ctx.fillRect(0,0,w,h);
}

function drawCard(canvas,{value,variant,color}) {
    const ctx = canvas.getContext('2d');
    canvas.width = canvas.height = 1080;
    ctx.fillStyle = color;
    ctx.fillRect(0,0,1080,1080);
    ctx.fillStyle = '#fff9e9';
    ctx.fillRect(34,34,1012,1012);
    ctx.fillStyle = color;
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(variant?'02   /   STEPS':'01   /   IDEA',94,128);
    ctx.fillRect(94,166,890,5);
    ctx.fillRect(901,85,36,54);
    ctx.fillRect(944,85,36,54);
    const paragraphs = value.split(/\n+/).filter(line=>line.trim());
    let size = 81, rows, y;
    do {
        size -= 3;
        rows = [];
        ctx.font = `bold ${size}px sans-serif`;
        paragraphs.forEach((p,i)=>{
            let line = '', first = true;
            for (const char of p) {
                if (ctx.measureText(line+char).width > (variant?770:883)) {
                    rows.push({line,number:first?i+1:0});
                    line = '';
                    first = false;
                }
                line += char;
            }
            rows.push({line,number:first?i+1:0});
        });
        y = 554 - (rows.length-1)*size*.73;
    } while (y<252 && size>33);
    if (y<252) throw new Error(tr('行数太多，请精简内容。','Too many lines. Shorten your text.'));
    ctx.textBaseline = 'middle';
    for (const {line,number} of rows) {
        if (variant && number) {
            ctx.fillStyle = color;
            ctx.fillRect(92,y-size*.5,size,size);
            ctx.fillStyle = 'white';
            ctx.font = `bold ${size*.56}px sans-serif`;
            ctx.fillText(String(number).padStart(2,'0'),92+size*.16,y);
        }
        ctx.fillStyle = color;
        ctx.font = `bold ${size}px sans-serif`;
        ctx.fillText(line,variant?199:94,y);
        y += size*1.46;
    }
    ctx.fillRect(94,917,890,3);
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText('BookStark',94,971);
}

// One press contract. State (input, selected variant and ink) belongs to the
// slot id, not to the canvas. No new scene meshes needed for another renderer.
export const cartridges = [
    {id:'qr', name:tr('二维码工坊','QR studio'), icon:'qrcode', shell:'#cb3e27',
        input:'text', hint:tr('输入网址或文字','Enter a URL or text'), initial:'BookStark',
        variants:[tr('方块','Square'),tr('圆点','Dots')], colors:[green,blue,orange], draw:drawQR},
    {id:'photo', name:tr('证件照工坊','ID photo'), icon:'id-card', shell:'#007d74',
        input:'image', hint:tr('选择照片','Choose photo'), initial:null,
        variants:[tr('一寸','1 inch'),tr('二寸','2 inch')],
        colors:[['#4288db',tr('蓝底','Blue')],white,['#dc382f',tr('红底','Red')],['original',tr('原图','Original')]],draw:drawPhoto},
    {id:'card', name:tr('知识卡片','Note cards'), icon:'layer-group', shell:'#8d4dba',
        input:'textarea', hint:tr('每行一个步骤','One step per line'),
        initial:tr('洱海骑行\n预约两辆单车\n带上防晒和饮用水','Lake ride\nReserve two bikes\nPack water and sunscreen'),
        variants:[tr('概念','Idea'),tr('步骤','Steps')],colors:[['#5a3f88',tr('紫色','Purple')],green,orange],draw:drawCard}
];
