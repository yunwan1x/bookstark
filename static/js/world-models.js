import * as T from '../vendor/three/0.185.1/three.module.min.js';

import {buildSquare, islandRadius} from './world-plaza.js';
import {makeCharacter} from './world-family.js';
import {buildMarket} from './world-market.js';

// Local coordinates: +Z faces the visitor. The Y argument of a block is its base.
// Keep the landmarks separate for picking; batch the scenery instead of making
// thousands of independently animated/drawable scene nodes.
export function buildVillage(scene, showHall = false) {
    let seed = 714;
    function random() {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
    }
    const pick = items => items[Math.floor(random() * items.length)];
    const geometry = new T.BoxGeometry();
    const texture = new Uint8Array(16 * 16 * 4);
    for (let i = 0; i < 256; i++) {
        const edge = i % 16 === 0 || i % 16 === 15 || i < 16 || i >= 240;
        const v = (edge ? 178 : 214 + (i >> 4)) + random() * 24;
        texture.set([v, v, v, 255], i * 4);
    }
    const grain = new T.DataTexture(texture, 16, 16);
    // Minify the bevel and grain together instead of picking a single texel
    // as narrow stone courses and tiles recede into the distance.
    grain.generateMipmaps = true;
    grain.minFilter = T.LinearMipmapLinearFilter;
    grain.magFilter = T.LinearFilter;
    grain.anisotropy = 4;
    grain.needsUpdate = true;
    const light = document.createElement('canvas');
    light.width = light.height = 96;
    const ctx = light.getContext('2d');
    const gradient = ctx.createRadialGradient(48,48,0,48,48,48);
    gradient.addColorStop(0,'#ffffcb');
    gradient.addColorStop(.2,'#ffc23b8c');
    gradient.addColorStop(.6,'#ff952d26');
    gradient.addColorStop(1,'#ff711800');
    ctx.fillStyle = gradient;
    ctx.fillRect(0,0,96,96);
    const glow = new T.SpriteMaterial({map:new T.CanvasTexture(light), depthWrite:false, opacity:.88, transparent:true, blending:T.AdditiveBlending});
    const aqua = glow.clone();
    aqua.color.setHex(0x49ffff);
    // A broad falloff lights the paving without a white hotspot at its centre.
    const spillCanvas=document.createElement('canvas');
    spillCanvas.width=spillCanvas.height=96;
    const brush=spillCanvas.getContext('2d');
    const falloff=brush.createRadialGradient(48,48,0,48,48,48);
    falloff.addColorStop(0,'#ffb45c70');
    falloff.addColorStop(.38,'#ffa94149');
    falloff.addColorStop(1,'#ff932000');
    brush.fillStyle=falloff;
    brush.fillRect(0,0,96,96);
    const pool = new T.MeshBasicMaterial({map:new T.CanvasTexture(spillCanvas),depthWrite:false,opacity:.34,transparent:true,blending:T.AdditiveBlending});
    const bluePool = pool.clone();
    bluePool.color.setHex(0x13ffff);
    const plane = new T.PlaneGeometry(1,1);
    function halo(b,x,y,z,s,cool=false) {
        const sparkle = new T.Sprite(cool?aqua:glow);
        sparkle.position.set(x,y,z);
        sparkle.scale.setScalar(s);
        b.group.add(sparkle);
    }
    function lightPool(b,x,z,s,cool=false) {
        const glow = new T.Mesh(plane,cool?bluePool:pool);
        glow.rotation.x=-Math.PI/2;
        glow.position.set(x,.091-(b.group.userData.lift||0),z);
        glow.scale.setScalar(s);
        b.group.add(glow);
    }
    const landmarks = new Map();
    const batches = [];
    function model(x = 0, y = 0, z = 0, yaw = 0) {
        const group = new T.Group();
        scene.add(group);
        group.position.set(x, y, z);
        group.rotation.y = yaw;
        const parts = [];
        batches.push({group, parts});
        function block(x, y, z, w, h, d, color, roll = 0, tilt = 0, yaw = 0) {
            parts.push({x, y, z, w, h, d, color, roll, tilt, yaw});
        }
        block.group = group;
        return block;
    }
    function station(key, x, z, yaw, height, width, depth) {
        const block = model(x, 0, z, yaw);
        block.faces = [];
        landmarks.set(key, {block, group: block.group, height, width, depth, faces:block.faces});
        return block;
    }
    const bark = 0x643a24, walnut = 0x864b26, oak = 0xb36c36, honey = 0xe29a4d;
    const gold = 0xffb539, paper = 0xffefd1, brass = 0xbc6b21, ink = 0x28333a;
    const teal = 0x14605b, mint = 0x25bb9c, white = 0xfff9e8, red = 0xc4472e;
    const stones = [0x90847a, 0xb4a290, 0xc4b5a7, 0xa69c95];
    const bricks = [0xb04c30, 0xd15c36, 0xc0512d, 0xcc6540, 0xa94928];
    const grass = [0x84bf48, 0x87bc46, 0x91c449, 0x80b441, 0x80af3c];
    const books = [0xdd4833, 0xefb041, 0x48b199, 0x4478bd, 0x7b4b66, 0xd87641];
    const land = model();
    const forest = model();
    const details = model();
    const sky = model();

    // Step the horizon down behind the walkable village and the market court.
    for (let i = 0; i < 54; i++) {
        const a = i * Math.PI / 27, radius = 42 + random() * 15;
        const height = 2 + Math.floor(random() * 3);
        const base = pick([0x578c83, 0x477981, 0x64899b]);
        for (let n = 0; n < height; n += 2) {
            const w = 2 + height - n;
            sky(Math.cos(a) * radius, n - 7 + .12*Math.sin(i), Math.sin(a) * radius, w, 2, w, base);
        }
        if (i % 3 === 0 && Math.sin(a)>-.6) {
            const x = Math.cos(a) * 37, z = Math.sin(a) * 37, y = 5.8 + random() * 2.5;
            sky(x, y, z, 6, .6, 3, 0x4e6db0);
            sky(x + .6, y + .58, z - .4, 3, .8, 2, 0x3454a3);
        }
    }
    function tree(x, y, z, scale, pine) {
        const leaf = pick([0x539436, 0x629e32, 0x85b635, 0x429044]);
        const b = (dx, dy, dz, w, h, d, c) => forest(x + dx * scale, y + dy * scale, z + dz * scale, w * scale, h * scale, d * scale, c);
        b(0, 0, 0, .56, 3.8, .56, bark);
        if (pine) {
            for (let i = 0; i < 4; i++) b(0, 1.2 + i, 0, 3 - i * .64, 1.25, 3 - i * .64, [0x185640, 0x23693f, 0x368450, 0x4c9755][i]);
        } else {
            // Separate crown tiers expose branches below a sunlit top.
            b(0,2.23,0,2.12,.32,.38,walnut);
            for (const s of [-1,1]) b(s*.86,2.38,0,.32,.79,.41,oak);
            for(let tier=0;tier<4;tier++) {
                const r=[1.16,1.43,1.01,.51][tier],count=[9,12,8,4][tier];
                const h=2.78+tier*.63;
                b(0,h,0,r*1.84,.81,r*1.84,leaf);
                for(let j=0;j<count;j++){
                    const a=(j+tier*.42)*Math.PI*2/count;
                    const c=pick(tier<2?[leaf,0x7faa25,0x58911d,0x468525]:[0xa8c729,0x87b12b,0x9cba23,0xc1cc36]);
                    b(Math.cos(a)*r,h+random()*.22,Math.sin(a)*r,.82+.03*Math.sin(a),.69+random()*.18,.81,c);
                }
            }
            b(.11,5.16,-.11,.97,.54,.94,0xcce14a);

        }
    }
    // Landmark trees have exposed forked trunks and stepped, diamond-shaped
    // crowns. Their bright upper planes stand out against the distant forest.
    const orchard=model(), innerTrees=model();
    function orchardTree(x,z,scale,trunk,side,batch=orchard) {
        const block=(u,y,v,w,h,d,c)=>batch(x+side*u*scale,y*scale,z+v*scale,w*scale,h*scale,d*scale,c);
        block(0,0,0,.65,trunk+.26,.64,0x83431c);
        block(-.16,.24,.32,.19,trunk-.28,.045,0xc37a37);
        block(0,.02,0,1,.43,.98,walnut);
        for(const dir of [-1,1]){
            for(let i=0;i<3;i++){
                block(dir*(.37+i*.23),trunk-1.1+i*.26,.01,.48,.48,.47-i*.025,i===0?walnut:0x945423);
            }
            block(.44*dir,.08,0,.53,.25,.47,bark);
            block(.55*dir,.13,-.28,.65,.35,.63,0x56962d);
        }
        const layers=[
            [1.57,0x345f19,0x66901b],
            [2.12,0x54831a,0x92b719],
            [1.55,0x75a21a,0xadc918],
            [1.03,0x97bc21,0xc8da28],
            [.47,0xcadc32,0xdde747]
        ];
        layers.forEach(([radius,shade,lit],j)=>{
            const y=trunk-.25+j*.61;
            const offset=(j%2)*.11-.08;
            for(let k=-1;k<=1;k++){
                const w=radius*(k?1.29:2);
                const v=k*radius*.67;
                const cells=Math.max(1,Math.round(w/.68));
                for(let i=0;i<cells;i++){
                    const height=.64+.064*((i+j*3+k+1)%3);
                    const c=(i+2*j+k)%3===0?shade:lit;
                    block(offset-w/2+(i+.5)*w/cells,y,v,w/cells-.006,height,radius*.67,c);
                }
                if(j<4){
                    for(const dir of [-1,1]){
                        const t=offset+dir*(w/2-.28);
                        block(t,y-.09*(k+1),v,.6,.69,radius*.69,dir===side?lit:shade);
                    }
                }
            }
        });
    }
    // Leave both the market court and the curved edge clear of distant hills.
    land(0,-4,0,82,.5,75,0x345733);
    // Stepped mountain silhouettes beyond the tree line.
    for(let j=-68;j<=68;j++){
        const x=j*.58;
        const h=1.25+Math.cos(x*.24)*.61+Math.cos(x*.91)*.34+
            4.21*Math.max(0,1-Math.abs(Math.abs(x)-16)/5.86);
        const y=Math.floor(h*3)/3-1.04;
        sky(x,-6,-36,.58,6+y,2,0x3964a3);
        sky(x,y,-36,.58,.27,2.1,y>1.7?0xb6d9ff:0x4979ba);
        sky(x,-6,-33,.58,5.1+Math.cos(x*.69)*.51,1.76,0x1e5776);
    }
    for(let x=-36;x<=36;x+=2) for(let z=-34;z<=12;z+=2){
        if (Math.abs(x)<16 && z>=-30) continue;
        const y=random()*.34-Math.max(0,-z-26)*.33;
        land(x,-4,z,2,3.64+y,2,walnut);
        land(x,y-.36,z,2,.36,2,pick(grass));
        if(z>=-30 && random()<.24 && (z<-17 || Math.abs(x)>19)) tree(x,y,z,.38+random()*.31,random()<.47);
    }
    // Staggered low banks break up the horizon between the brighter crowns.
    for(let i=-15;i<=15;i++){
        const x=i*1.66, z=-31.1+Math.cos(i*3.7)*.38;
        const h=2.84+Math.cos(i*2.6)*.65;
        for(let t=0;t<3;t++){
            const w=2.38-.65*t;
            sky(x,-1.13+t*1.13,z,w,h-t*.44,w,[0x225462,0x246674,0x318376][t]);
        }
    }
    for(const side of [-1,1]) for(let i=0;i<10;i++){
        const z=-23+i*1.62, x=side*(17.4+.56*Math.sin(i));
        const y=2.3+.87*Math.sin(i*1.96);
        sky(x,0,z,2.29,y,2.16,0x185655);
        sky(x,y,z,1.37,.83,1.52,0x307259);
    }
    const road = (x, z) => (z>=-4.3 && z<11.93 && Math.abs(x)<8.9) || Math.abs(x) < 1.56 + Math.max(0,-z-6)*.82 ||
        (Math.abs(z - 2.4) < 1.12 && Math.abs(x) < 9.2) ||
        (Math.abs(z - 5.25) < 1.2 && x > -13 && x < 6) ||
        (Math.abs(x - z * .63) < 1.35 && z > 1) ||
        (Math.abs(x + 4.5) < 1 && z > -7 && z < 3) ||
        (Math.abs(z + 4) < 1.13 && x > -5 && x < 1) ||
        (Math.abs(x + z - 3.6) < 1.65 && x > 0 && x < 5 && z > -3) ||
        (Math.abs(z - 3.4) < 1.1 && x > 3.2);
    // Carry the paving all the way from the garden steps to the radio van.
    const forecourt=(x,z)=>x<-8.8 && z>1.5 && islandRadius(x,z)<.975;
    const paving=[0xb29891,0xb79f99,0xa58c85,0xd2af9a,0xa69799];
    const pave=(u,v)=>land(u,0,v,.492,.059,.492,paving[Math.abs(6*u+14*v)%paving.length]);
    for (let x = -14.5; x < 15; x++) for (let z = -10.5; z < 13; z++) {
        if(islandRadius(x,z)>1 && !(z<0 && Math.abs(x)<6)) continue;
        // Extra paving must not reseed the trees and gardens elsewhere.
        const extended=x<0 && z>0 && islandRadius(x,z,false)>1;
        land(x,-3.6,z,1,3.46,1,extended ? walnut : pick([bark,walnut,0x6b4d44]));
        land(x,-.14,z,1,.14,1,extended ? 0x799932 : pick(grass));
        for (const dx of [-.25, .25]) for (const dz of [-.25, .25]) {
            const u=x+dx, v=z+dz;
            if(!extended && road(u,v)) land(u,0,v,.492,.045+random()*.025,.492,pick(paving));
            else if(extended ? islandRadius(u,v)<.975 : forecourt(u,v)) pave(u,v);
        }
        if (extended || road(x, z) || (z<-6 && x<-2 && x>-7) || (x>5.6 && x<11 && Math.abs(z)<2.5)) continue;
        const kind = random();
        if (kind < .38) {
            for (let i = 0; i < 3; i++) {
                const h = .12 + random() * .23;
                const pz=z+random()*.12, color=pick([0x66a134,0x90bc32,0xadce40]);
                if(!forecourt(x,pz)) details(x+.11*i,0,pz,.08,h,.08,color,(1-i)*.25);
            }
        } else if (kind < .55) {
            const color = pick([white, 0xf78243, white, 0xffcb24, 0xf97987]);
            for (let i = 0; i < 3; i++) {
                const px = x + random() * .48, pz = z + random() * .5, h = .13 + random() * .26;
                // Keep wildflowers off the paved approach to the garden stairs.
                if(forecourt(px,pz)) continue;
                details(px, 0, pz, .05, h, .05, 0x348037);
                details(px, h, pz, .19, .1, .18, color);
                details(px, h + .1, pz, .09, .045, .09, gold);
            }
        } else if (kind < .65) {
            const stone=pick(stones);
            if(!forecourt(x,z)) details(x,0,z,.24,.12,.16,stone);
        }
    }
    for(const side of [-1,1]){
        // A narrow bank supports the trees outside the circular fence.
        for(let j=0;j<10;j++){
            const z=-16+j*1.6;
            const x=side*(13.5+Math.max(0,z+9)*.21);
            land(x,-3.6,z,4.6,3.55,1.6,0x764830);
            land(x,-.05,z,4.6,.095,1.6,0x759841);
            for(let k=0;k<3;k++){
                const u=x+side*(k-1)*1.28;
                details(u,.05,z,.88,.42,.87,k%2?0x638b27:0x85a51f);
                details(u,.48,z,.16,.17,.16,k%2?0xffb5a5:paper);
            }
        }
        orchardTree(side*14.83,-9.15,1.03,side===1?4.46:4.15,side);
        orchardTree(side*11.61,-14.58,.76,5.46,side,innerTrees);
        orchardTree(side*14.81,-4.35,.61,3.69,side);
        orchardTree(side<0?-14.55:12.84,side<0?-4.92:-3,.53,3.55,side);
    }
    // Lamp positions are also used to bake warm spill into nearby stone and wood.
    const lightSources=new Map();
    function lamp(b, x, y, z, s = 1) {
        if(!lightSources.has(b.group)) lightSources.set(b.group,[]);
        lightSources.get(b.group).push({x,y:y+.3*s,z,s});
        b(x, y, z, .43*s, .09*s, .43*s, brass);
        b(x, y+.08*s, z, .34*s, .43*s, .34*s, 0xffd649);
        b(x, y+.14*s, z, .24*s, .32*s, .36*s, 0xfff69b);
        b(x, y+.5*s, z, .47*s, .11*s, .47*s, bark);
        b(x, y+.61*s, z, .23*s, .09*s, .23*s, gold);
        for(const side of [-1,1]) b(x+side*.164*s,y+.09*s,z+.18*s,.043*s,.41*s,.042*s,bark);
        halo(b,x,y+.3*s,z+.24*s,s*1.37);
        lightPool(b,x,z,s*3.5);
    }
    for (const [x,z] of [[8.7,3.95],[-8.8,3.88],[10,-4.8]]) {
        details(x, 0, z, .54, .3, .54, stones[0]);
        details(x, .3, z, .24, 1.48, .24, bark);
        details(x, 1.64, z, .48, .15, .48, honey);
        lamp(details, x, 1.79, z, 1.23);
    }
    function bush(b, x, y, z) {
        b(x, y, z, 1, .7, .88, 0x56882b);
        for (let n=0; n<7; n++) b(x + random() * .9 - .45, y + .27 + random() * .37, z + random() * .63 - .3, .46, .38, .52, pick([0x84aa20, 0x4a942e, 0x699d2a]));
    }
    for (const [x,z] of [[-14.7,-1.6],[-14.3,-2.7],[9,6.2],[9.8,6.24],[6,-4.7],[7,-4.8],[4,-7],[-7,-5],[-3,-8.5],[10,5],[-14,-3.55]]) bush(details,x,0,z);

    for (const [cx,cz] of [[-14.7,-1.8],[-6,1],[6.33,-2.91],[2.73,-3.8],[8.7,4.93],[-2.73,-3.8],[-4.21,4.92],[-3.61,4.91]]) {
        for(let i=0;i<12;i++) {
            const x = cx + random()*1.35-.7, z = cz + random()*.9-.45;
            const y = .2+random()*.22;
            details(x,0,z,.066,y,.075,0x548c30);
            details(x,y*.46,z,.16,.065,.075,0x499129,random()-.5);
            details(x,y,z,.19,.085,.16,pick([white,white,0xf76152,gold]));
            details(x,y+.06,z,.095,.075,.09,gold);
        }
    }

    // Cool, lower trees form a continuous backdrop behind the orchard.
    for(let i=-14;i<=14;i++) {
        const x=i*1.62;
        if(Math.abs(x)>12) tree(x,0,-22-random()*2,.47+random()*.18,false);
    }
    function gable(b, y, width, depth, colors) {
        const steps = Math.round(width * 1.45), pitch = width / (2 * steps);
        for (let i = 0; i < steps; i++) {
            const w = width - i * pitch * 2;
            const level = y + .225 * i;
            // Meet the next course from below. Stagger the tile ends so
            // overlapping shingles never share a front or back face.
            b(0, level, 0, w, .225, depth - .7, walnut);
            const offset = i%2 ? .009 : -.009;
            for (const side of [-1, 1]) {
                // At the ridge, stop both slopes at the centre line.
                const overhang = i===steps-1 ? 0 : .08;
                const x = side * (w/2 - pitch/2 + (.08-overhang)/2);
                const tileWidth = pitch + .08 + overhang;
                for(let j=0;j<8;j++){
                    b(x, level, depth*((j+.5)/8-.5)+offset, tileWidth, .29, depth/8-.011, pick(colors));
                }
                b(x, level, depth / 2 + offset, tileWidth-.03, .28, .24, oak);
                b(x, level + .24, depth / 2 + offset, tileWidth-.01, .07, .28, honey);
            }
        }
        b(0, y + steps*.225, 0, .54, .22, depth+.4, colors[0]);
        for(const side of [-1,1]){
            lamp(b,side*(width/2-.47),y-.9,depth/2+.17,.84);
            for(let j=0;j<4;j++){
                const dx=side*(width/2-.48-j*.32);
                b(dx,y-.22,depth/2-.16,.11,.2,.13,brass);
            }
        }
        // Light escaping below the eave warms the window-facing beams.
        for (const side of [-1,1]) {
            b(width*.345*side,y-.056,depth/2-.25,width*.172,.058,.07,0xffd649);
            halo(b,width*.345*side,y-.08,depth/2-.18,1.62);
        }
    }
    function shelf(b, x, y, z) {
        b(x, y, z, 1.38, 1.52, .2, 0x462c23);
        for (const dx of [-.7, .7]) b(x+dx,y,z+.14,.11,1.57,.2,honey);
        for (let i = 0; i < 3; i++) {
            b(x, y + .71*i, z+.15, 1.53, .12, .25, oak);
            if (i === 2) break;
            for (let j = 0; j < 7; j++) {
                const bx = x - .54 + j * .18, by = y + .71*i + .12;
                b(bx, by, z+.16, .154, .36 + random() * .22, .13, pick(books));
                b(bx, by+.09, z+.23, .15, .035, .02, paper);
            }
        }
    }
    function chest(b, x, y, z, s) {
        b(x, y, z, 1.52*s, .96*s, s, oak);
        b(x, y+.64*s, z, 1.56*s, .27*s, 1.04*s, honey);
        for (const i of [-1, 1]) b(x+i*.57*s, y, z, .14*s, s, 1.08*s, bark);
        b(x,y+.58*s,z,1.6*s,.095*s,1.1*s,bark);
        b(x,y+.41*s,z+.57*s,.21*s,.33*s,.09*s,gold);
        b(x,y+.49*s,z+.625*s,.06*s,.12*s,.03*s,ink);
    }
    // The threshold is local to the building. A raised base and each step
    // share the building transform, hit testing and the mobile layout scale.
    function stoneEntry(b, lift, floor, width, depth, flight, count) {
        b.group.userData.lift=lift;
        const rise=(floor+lift-.07)/count;
        const tread=.34, bottom=.07-lift;
        b.group.userData.steps={front:depth/2+count*tread,halfWidth:flight/2,tread,count,rise,bottom};
        // The cap alone owns the landing surface.
        const capBase=floor-.094;
        b(0,-lift,0,width,lift+capBase,depth,0x74685f);
        const rows=Math.ceil((lift+floor)/.31), course=(lift+floor)/rows;
        for(let j=0;j<rows;j++){
            const n=7+j%2;
            for(let i=0;i<n;i++) {
                const x=width*((i+.5)/n-.5);
                b(x,-lift+j*course,depth/2,width/n-.016,course-.014,.19,stones[(i+2*j)%4]);
            }
            for(const side of [-1,1]) for(let i=0;i<6;i++)
                b(side*width/2,-lift+j*course,depth*((i+.5)/6-.5),.16,course-.014,depth/6-.016,stones[(i+j)%4]);
        }
        b(0,capBase,0,width+.29,.104,depth+.28,0xd5b99a);
        for(let i=0;i<count;i++){
            const z=depth/2+(count-i-.5)*tread;
            const y=bottom+rise*(i+1), w=flight+.058*(count-i);
            b(0,bottom,z,w,y-bottom-.054,tread,0x66584f);
            for(let k=0;k<4;k++){
                b((k-1.5)*w/4,y-.054,z,w/4-.009,.054,tread+.047,stones[1+(k+i)%2]);
            }
            for(const side of [-1,1]){
                const x=side*(flight/2+.25);
                b(x,bottom,z,.37,y-bottom+.14,tread-.012,stones[i%3]);
                b(x,y+.14,z,.41,.072,tread+.015,0xe1c8ab);
                if(i===0){
                    b(x,y+.212,z,.29,.33,.3,stones[0]);
                    b(x,y+.54,z,.37,.08,.36,0xe2c3a0);
                    lamp(b,x,y+.62,z,.8);
                }
            }
        }
    }
    // Library with bookcases fitted into the facade.
    const lib = station('books', -8.7, -.85, .44, 6.91, 5.5, 4.5);
    stoneEntry(lib,.24,.45,5.6,4.55,1.96,4);
    lib(0, .45, 0, 5.15, 4.23, 4, 0x9b533a);
    for (let i=0; i<17; i++) for (let j=-4; j<5; j++) {
        const x = j * .59 + (i % 2 ? .13 : -.13);
        lib(x,.45 + i*.25,2,.575,.235,.08,pick(bricks));
        if (Math.abs(j)<4) lib(2.58,.45+i*.25,x,.08,.235,.57,pick(bricks));
    }
    for (const x of [-2.62, -.87, .87, 2.62]) {
        lib(x,.32,2.05,.25,4.48,.33,bark);
        lib(x,.55,2.23,.12,4.08,.07,oak);
        lib(x,.14,2.12,.38,.55,.44,stones[1]);
    }
    for (const x of [-1.75,0,1.75]) {
        if (x) shelf(lib,x,2.98,2.08);
        if (x) lib.faces.push([x,3.04,2.39,1.46,.46]);
        if (x) shelf(lib,x,.95,2.08);
    }
    for (const y of [1,3]) {
        for (const z of [-.94,.94]) {
            lib(2.63,y,z,.15,1.31,1.35,0x416376);
            for (const dz of [-.65,0,.65]) lib(2.74,y,z+dz,.1,1.4,.09,paper);
            for (const dy of [0,.68,1.34]) lib(2.74,y+dy,z,.13,.085,1.48,paper);
        }
    }
    for (const x of [-1.75,1.75]) lib.faces.push([x,1.03,2.39,1.46,.46]);
    lib(0,.39,2.13,1.47,2.15,.12,bark);
    for (let n=-2; n<=2; n++) lib(n*.247,.43,2.22,.23,1.99,.12,oak);
    lib(.35,1.33,2.33,.14,.14,.14,gold);
    lib(0,2.64,0,5.69,.21,4.8,walnut);
    for (const x of [-.92,.92]) lamp(lib,x,1.85,2.42,.87);

    for (const x of [-2.05,2.05]) bush(lib,x,0,2.7);
    gable(lib,4.67,6.25,5,[0xc25929,0xc7692b,0xeb8839,0xad4823]);
    lib(0,4.74,2.23,1.8,1.12,.22,teal);
    for (const s of [-1,1]) {
        lib(.36*s,4.96,2.36,.68,.64,.12,gold,s*.14);
        lib(.36*s,5.08,2.43,.62,.6,.08,white,s*.14);
    }
    lib(-1.66,4.75,-1, .68,1.96,.7,red);
    lib(-1.66,6.7,-1,.87,.25,.86,bark);

    // Garden walk around the library's west wall. The path, planters and
    // walking surface use the same cross sections in library coordinates.
    const garden=model();
    lib.group.add(garden.group);
    garden.group.position.y=-lib.group.userData.lift;
    const path=[], front=3.12, run=.37, half=.58;
    function flowers(x,y,z,i) {
        for(let k=0;k<5;k++){
            const px=x+.22*Math.sin(i*4+k*2.3), pz=z+(k-2)*.14;
            const h=.15+.075*Math.sin(i+k);
            garden(px,y,pz,.29,h+.09,.29,[0x65982a,0x899f23,0x4d802e][(i+k)%3]);
            if(k%2===0){
                garden(px,y+h+.09,pz,.064,.14,.06,0x48771d);
                garden(px,y+h+.21,pz,.23,.085,.102,0xfff9dd);
                garden(px,y+h+.21,pz,.102,.09,.23,i%3?0xfff9dd:0xffc8aa);
                garden(px,y+h+.29,pz,.074,.054,.074,gold);
            }
        }
    }
    // Paved approach from the forecourt, clear of the low boundary rail.
    for(let j=0;j<4;j++) for(let i=j===3?1:0;i<7;i++){
        garden(-4.22+i*.43,.005,front+.218+j*.435,.422,.068,.427,
            [0xaf968b,0xba9f90,0xbda69b][(j*2+i)%3]);
    }
    for(let i=0;i<18;i++){
        const z=front-(i+.5)*run;
        // End the upper flight flush against the west landing.
        const x=i>=13 ? -3.305-half : -4.18+.054*Math.max(0,6-i)+.052*Math.max(0,i-10);
        const level=Math.min(6,i)+Math.min(4,Math.max(0,i-9));
        const y=.07+level*.152;
        path.push({x,y,z});
    }
    for(const [i,{x,y,z}] of path.entries()){
        // Combine consecutive samples on a flat landing into one stone course.
        if(i===0 || y!==path[i-1].y){
            let end=i+1;
            while(path[end]?.y===y) end++;
            const length=run*(end-i);
            const center=z-(length-run)/2;
            garden(x,0,center,half*2,y-.055,length,0x786859);
            const seam=i%2 ? .13 : -.13;
            for(const s of [-1,1]){
                const width=half-s*seam;
                garden(x+s*(half-width/2),y-.055,center,width-.009,.055,length,
                    stones[1+((i+(s+1)/2)%2)]);
            }
            garden(x,y-.056,z+run/2,half*2-.016,.041,.043,0xd2b9a4);
        }
        if(i%2===0 && i<14){
            const bed=x+half+.36, top=y+.52;
            for(let j=0;j<3;j++){
                garden(bed,j*top/3,z-run/2,.74,top/3-.013,run*2-.012,stones[(i+j)%4]);
            }
            garden(bed,top,z-run/2,.79,.09,run*2,0xd6b99a);
            garden(bed,top+.09,z-run/2,.68,.055,run*2-.01,0x60422c);
            flowers(bed,top+.14,z-run/2,i/2);
        }
        if(i<5) continue;
        garden(x-.74,0,z,.31,y+.12,run,stones[i%3]);
        if(i%3===2){
            garden(x-.74,y+.12,z,.16,.64,.16,walnut);
            garden(x-.74,y+.76,z,.21,.07,.21,honey);
            if(i===11) lamp(garden,x-.74,y+.83,z,.78);
        }
    }
    for(let i=5;i<17;i+=3){
        const a=path[i],b=path[i+3],dy=b.y-a.y;
        garden((a.x+b.x)/2-.74,(a.y+b.y)/2+.51,(a.z+b.z)/2,.11,.12,
            Math.hypot(3*run,dy),oak,0,Math.atan2(dy,3*run),Math.atan2(a.x-b.x,3*run));
    }
    // The upper landing turns behind the library towards the trees.
    const top=path.at(-1).y;
    for(let i=0;i<7;i++){
        const x=-3.05+i*.51;
        garden(x,0,-3,.51,top-.08,1.26,0x988477);
        garden(x,top-.08,-3,.5,.08,1.26,stones[1+i%2]);
        garden(x,0,-3.81,.49,top+.17,.45,0x6d982e);
        if(i%2===0) flowers(x,top+.17,-3.81,i);
    }
    function gardenHeight(local){
        if(local.z>=front && local.z<front+1.75 && local.x>=-4.54 && local.x<=-1.83) return .07;
        if(local.z>=-3.61 && local.z<=-2.39 && local.x>=-3.48 && local.x<=.24) return top;
        const step=path[Math.floor((front-local.z)/run)];
        if(step && Math.abs(local.x-step.x)<half-.025) return step.y;
        return 0;
    }
    const gardenWalk={group:garden.group,height:gardenHeight};

    const shed = station('files', -3.98,-8.35,.22,5.14,4.8,3.8);
    stoneEntry(shed,.68,.32,5.1,4.33,3.35,5);
    shed(0,.32,-1.8,4.78,3,.3,walnut);
    for (const s of [-1,1]) {
        for (let i=0;i<10;i++) shed(2.27*s,.32+i*.29,0,.25,.275,3.98,pick([walnut,oak]));
        shed(s*2.26,.26,1.9,.41,3,.42,bark);
        lamp(shed,s*2.24,2.16,2.21);
    }
    shed(0,3.1,0,5.18,.22,4.3,bark);
    for(let i=0;i<3;i++) {
        chest(shed,1.09,.33+i*.885,.95,.88);
        if (i<2) chest(shed,-.5,.33+i*.94,.12,.92);
    }
    chest(shed,-1.53,.33,1.45,1.03);
    shed.faces.push([-1.53,.58,2.05,1.15,.36],[1.09,.55,1.48,1.06,.33],[1.09,1.435,1.48,1.06,.33],[1.09,2.32,1.48,1.06,.33]);

    for(const side of [-1,1]) lamp(shed,side*1.92,.33,2.36,.81);
    gable(shed,3.26,5.65,4.75,[0xe0a45d,0xbf7834,0xdaa053]);
    lamp(shed,0,3.47,2.17);

    const board = station('tasks',3.42,-3.35,-.22,3.2,3.94,.9);
    for (const s of [-1,1]) {
        board(s*1.54,0,0,.23,3,.27,walnut);
        board(s*1.54,0,0,.38,.38,.46,stones[0]);
        board(s*1.54,2.87,0,.32,.33,.34,honey);
    }
    board(0,.88,0,3.51,2.02,.23,bark);
    for (let i=0;i<5;i++) board(0,1+i*.348,.13,3.26,.33,.12,i%2?oak:0xc58142);
    board(0,2.86,0,3.97,.16,.69,honey);
    board(0,3.02,0,3.47,.16,.45,oak);
    board(0,.87,.22,3.59,.16,.31,walnut);
    for(let i=-1;i<=1;i++) {
        const y = 1.3 + random() * .24;
        board(i,y,.24,.78,1.12,.04,i===0?0xffd372:paper,i*.09);
        board(i,y+.99,.31,.13,.12,.1,i===-1?mint:red);
        board.faces.push([i,y+.52,.303,.755,1.02,i*.09]);
        if(i===0) {
            board(i-.1,y+.26,.3,.12,.31,.057,teal,.71);
            board(i+.095,y+.25,.305,.126,.53,.065,teal,-.6);
        } else {
            for(const s of [-1,1]) {
                board(i+.2*s,y+.33,.307,.048,.41,.044,walnut);
                board(i,y+.51+.19*s,.309,.43,.042,.045,walnut);
            }
        }
    }
    for(let j=0;j<7;j++) board((j-3)*.57,.055,0,.558,.19,.89,stones[j%3]);
    board(0,.245,0,4.07,.063,.94,0xd2ba9a);
    lamp(board,-1.81,1.72,.22);
    bush(board,1.75,0,.1);

    const shop = station('tools',8.25,.31,-.44,5.54,5.4,3.96);
    stoneEntry(shop,.26,.55,5.51,4.32,3.15,4);
    shop(0,.55,-1.72,4.88,2.92,.31,bark);
    for (const s of [-1,1]) {
        for(let j=0;j<10;j++) shop(2.32*s,.55+j*.29,-.7,.27,.276,2.6,pick(bricks));
        shop(2.26*s,.5,1.64,.32,3,.33,walnut);
        shop(2.26*s,2.97,1.64,.44,.25,.46,brass);
        shop(2.26*s,.5,1.64,.52,.64,.55,stones[0]);
        lamp(shop,2.27*s,1.82,1.94,1.18);
        chest(shop,1.69*s,.55,.67,.58);
    }

    gable(shop,3.37,5.76,4.72,[0x165957,0x21726c,0x22847c]);
    shop(0,3.51,2.06,1.39,.93,.24,walnut);
    shop(0,3.67,2.21,.96,.5,.15,gold);
    shop(0,4.17,2.22,.51,.18,.1,gold);
    shop(0,3.9,2.31,.24,.16,.07,bark);
    shop(1.55,3.58,-.9,.62,1.77,.69,ink);
    shop(1.55,5.19,-.9,.81,.23,.87,brass);
    for(const s of [-1,1]){
        for(let i=0;i<4;i++){

            lib(s*2.59,.16+i*.21,2.38,.25,.19,.33,i%2?brass:walnut);
        }
    }
    // The same radio, vault and TV as the tabletop inside.
    shop(0,.55,.77,2.49,.62,1.05,bark);
    shop(0,1.15,.91,3.96,.21,1.35,honey);
    for (const x of [-1.28,0,1.28]) shop(x,1.16,1.6,.7,.15,.04,paper);
    shop(-1.28,1.36,.92,1.13,.79,.69,walnut);
    shop(-1.28,1.5,1.28,.92,.48,.07,ink);
    shop(-1.28,1.76,1.33,.71,.095,.04,mint);
    shop(-1.13,2.08,.9,.047,.69,.047,brass,-.62);
    shop(0,1.36,.9,1.07,1.07,.9,teal);
    shop(0,1.69,1.36,.43,.43,.14,gold);
    shop(0,1.81,1.45,.19,.19,.1,brass);
    shop(1.28,1.36,.92,1.13,.95,.72,walnut);
    shop(1.18,1.5,1.29,.72,.65,.06,0x72c9ea);
    for (const s of [-1,1]) {
        shop(-1.28+s*.3,1.54,1.33,.16,.16,.08,gold);
        shop(s*.43,2.25,1.34,.2,.2,.09,gold);
        shop(1.71,1.75+s*.15,1.33,.12,.12,.07,gold);
        shop(1.28+s*.15,2.24,.9,.045,.55,.045,gold,-s*.6);
    }

    for(const side of [-1,1]){
        for(const [b,x,z,y] of [[lib,2.59,2.35,4.6],[shop,2.23,1.89,3.46],[shed,2.19,2.1,3.1]]){
            for(let i=0;i<7;i++)b(x*side,.58+i*(y-.7)/7,z,.082,.085,.087,0xffd649);
            lamp(b,x*side,.26,z+.34,.73);
        }
    }
    for (const s of [-1,1]){
        lib(1.7*s,3,2.28,1.41,1.43,.125,0xe4a147);
        for(let i=0;i<6;i++) {
            const x=s*1.7+(i-2.5)*.2;
            lib(x,3.14,2.39,.178,.74+.11*(i%3),.17,books[(i+3)%books.length]);
            lib(x,3.22,2.49,.169,.037,.025,gold);
        }
        lib(s*1.7,3.06,2.32,1.45,.1,.38,oak);
        for(let j=0;j<3;j++) {
            const x=s*(.93+j*.49);
            shop(x,.68,1.27,.45,.45,.26,oak);
            shop(x,.92,1.43,.17,.083,.082,brass);
        }
    }
    const [father,...residents]=['dad','mom','girl','boy'].map(role=>makeCharacter(model,role));
    const person=father.group;
    person.rotation.y=-.62;

    // Concealed path lighting at the foot of the stairs and the gate.
    for(const [x,z,size] of [[-4.3,-2.5,5.3],[0,-2.1,7.8],[0,-8.1,6.1],[8.12,2.8,5.2],[-7.29,2.82,4.8],[1.1,4.3,6.3],[-3.4,6.45,5.6]]){
        lightPool(land,x,z,size);
    }
    const square = buildSquare({model,lamp,bush,random,tree,gable,showHall});
    const market = buildMarket({model,station,landmarks,halo,lightPool,person});
    // Small luminous insects are drawn as a single point cloud.
    const flecks = [];
    for (let n=0;n<226;n++) {
        const a=random()*Math.PI*2,r=10+random()*13;
        flecks.push(Math.cos(a)*r,.39+random()*6,Math.sin(a)*r);
    }
    const points = new T.BufferGeometry();
    points.setAttribute('position',new T.Float32BufferAttribute(flecks,3));
    scene.add(new T.Points(points,new T.PointsMaterial({map:glow.map,size:.46,color:0xffffad,
        blending:T.AdditiveBlending,transparent:true,depthWrite:false})));
    const temp = new T.Object3D(), tint = new T.Color();
    const lampColors=[], spillColors=[], distantColor=new T.Color(0x164877);
    for (const {group, parts} of batches) {
        if (!parts.length) continue;
        const material = new T.MeshLambertMaterial({map: grain});
        const mesh = new T.InstancedMesh(geometry, material, parts.length);
        mesh.castShadow = group !== sky.group && !group.userData.character;
        mesh.receiveShadow = group !== sky.group;
        const lamps=[], spill=[];
        const sources=lightSources.get(group) || [];
        parts.forEach(({x,y,z,w,h,d,color,roll,tilt,yaw}, index) => {
            temp.position.set(x,y+h/2,z);
            temp.scale.set(w,h,d);
            temp.rotation.set(tilt,yaw,roll);
            temp.updateMatrix();
            mesh.setMatrixAt(index, temp.matrix);
            tint.setHex(color);
            if(color===0xfff69b || color===0xffd649) {
                lamps.push({index,color});
            } else if (group===forest.group && z<-16) {
                tint.lerp(distantColor,Math.min(.73,(-z-16)*.059));
            } else if(group===orchard.group || group===innerTrees.group){
                tint.multiplyScalar(y>3?1.22:1.05);
            } else if (group!==land.group && group!==details.group) {
                tint.r*=1.22;
                tint.g*=1.12;
            }
            if(color!==0xffd649 && color!==0xfff69b && y+h>0){
                let warmth=0;
                for(const source of sources){
                    const dx=x-source.x,dy=y+h*.5-source.y,dz=z-source.z;
                    const distance2=(dx*dx+dy*dy+dz*dz)/(source.s*source.s);
                    warmth=Math.max(warmth,1-distance2/5.76);
                }
                if(warmth>0) spill.push({index,base:tint.clone(),strength:warmth*warmth});
            }
            mesh.setColorAt(index,tint);
        });
        if(lamps.length) lampColors.push({mesh,lamps});
        if(spill.length) spillColors.push({mesh,spill});
        group.add(mesh);
        mesh.name = 'blocks';
    }
    function lighting(day) {
        // Refresh only the luminous blocks when the local day/night mode changes.
        for(const {mesh,lamps} of lampColors) {
            for(const {index,color} of lamps) mesh.setColorAt(index,tint.setHex(color).multiplyScalar(day?1.18:5.2));
            mesh.instanceColor.needsUpdate=true;
        }
        for(const {mesh,spill} of spillColors){
            for(const {index,base,strength} of spill){
                const w=strength*(day ? .1 : .88);
                tint.copy(base);
                tint.r+=(base.r*1.35+.14)*w;
                tint.g+=(base.g*.7+.048)*w;
                tint.b+=.009*w;
                mesh.setColorAt(index,tint);
            }
            mesh.instanceColor.needsUpdate=true;
        }
        for(const b of [orchard,innerTrees]) b.group.getObjectByName('blocks').material.color.setHex(day?0xfffce9:0xf4ffe9);
        forest.group.getObjectByName('blocks').material.color.setHex(day?0xfffce9:0x9aaace);
        land.group.getObjectByName('blocks').material.color.setHex(day?0xfff9fd:0xf9efff);
        // Keep the stepped turf darker than the walkable, sunlit paving.
        square.edge.getObjectByName('blocks').material.color.setHex(day?0xe7e5e6:0xc9c5cf);
        glow.opacity=day?.1:.94;
        pool.opacity=day?.05:.74;
    }
    function layout(aspect) {
        square.layout(aspect);
        // The narrow composition frames the path with the second row of crowns.
        innerTrees.group.scale.x=T.MathUtils.lerp(.85,1,T.MathUtils.clamp((aspect-.65)/.61,0,1));
    }
    return {landmarks, person, father, residents, market, square, gardenWalk, lighting, layout,
        scenery:[land.group,details.group,forest.group,orchard.group,innerTrees.group]};
}
