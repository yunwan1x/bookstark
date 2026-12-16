import * as T from '../vendor/three/0.185.1/three.module.min.js';

import {buildMarket} from './world-market.js';

// Local coordinates: +Z faces the visitor. The Y argument of a block is its base.
// Keep the landmarks separate for picking; batch the scenery instead of making
// thousands of independently animated/drawable scene nodes.
export function buildVillage(scene) {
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
        const v = (edge ? 183 : 205 + (i >> 4)) + random() * 35;
        texture.set([v, v, v, 255], i * 4);
    }
    const grain = new T.DataTexture(texture, 16, 16);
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
    const pool = new T.MeshBasicMaterial({map:glow.map,depthWrite:false,opacity:.34,transparent:true,blending:T.AdditiveBlending});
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
        glow.position.set(x,.086,z);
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
        function block(x, y, z, w, h, d, color, roll = 0, tilt = 0) {
            parts.push({x, y, z, w, h, d, color, roll, tilt});
        }
        block.group = group;
        return block;
    }
    function station(key, x, z, yaw, height, width, depth) {
        const block = model(x, 0, z, yaw);
        block.faces = [];
        landmarks.set(key, {group: block.group, height, width, depth, faces:block.faces});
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
    const details = model();
    const sky = model();

    // Far hills, a river with a footbridge, then the flat, walkable village square.
    for (let i = 0; i < 54; i++) {
        const a = i * Math.PI / 27, radius = 42 + random() * 15;
        const height = 3 + Math.floor(random() * 5);
        const base = pick([0x578c83, 0x477981, 0x64899b]);
        for (let n = 0; n < height; n += 2) {
            const w = 2 + height - n;
            sky(Math.cos(a) * radius, n - 3, Math.sin(a) * radius, w, 2, w, base);
        }
        if (i % 3 === 0) {
            const x = Math.cos(a) * 37, z = Math.sin(a) * 37, y = 5.8 + random() * 2.5;
            sky(x, y, z, 6, .6, 3, 0x4e6db0);
            sky(x + .6, y + .58, z - .4, 3, .8, 2, 0x3454a3);
        }
    }
    function tree(x, y, z, scale, pine) {
        const leaf = pick([0x539436, 0x629e32, 0x85b635, 0x429044]);
        const b = (dx, dy, dz, w, h, d, c) => land(x + dx * scale, y + dy * scale, z + dz * scale, w * scale, h * scale, d * scale, c);
        b(0, 0, 0, .56, 3.8, .56, bark);
        if (pine) {
            for (let i = 0; i < 4; i++) b(0, 1.2 + i, 0, 3 - i * .64, 1.25, 3 - i * .64, [0x185640, 0x23693f, 0x368450, 0x4c9755][i]);
        } else {
            b(0, 2.1, 0, 2.4, .35, .36, walnut);
            b(0, 2.7, 0, 3.5, 1.6, 3, leaf);
            b(.3, 4.3, 0, 2.4, .8, 2.1, leaf);
            for (let j = 0; j < 10; j++) {
                const a = j * Math.PI / 5;
                b(Math.cos(a) * 1.45, 2.15 + random() * 1.55, Math.sin(a) * 1.35, 1.1, 1.2, 1.1, pick([leaf, leaf, 0x8bb832, 0x448a35]));
            }
        }
    }
    land(0, -4, 0, 110, .5, 110, 0x82a845);
    land(0, -1.25, 1, 26, 1.21, 24, 0x74ac3a);
    land(0, -1.2, -14, 66, .72, 6, 0x42bfc7);
    for (let i = 0; i < 120; i++) land(random() * 48 - 24, -.48, -16.8 + random() * 5.6, .25 + random() * 1.6, .012, .1, pick([0x64dae0, 0xa4eff3, 0x32aabd]));
    for (let x = -32; x <= 32; x += 2) for (let z = -32; z <= 32; z += 2) {
        if ((Math.abs(x) <= 12 && Math.abs(z) <= 10) || (Math.abs(z)>10 && Math.abs(z)<18)) continue;
        const radius = Math.max(Math.abs(x) - 13, Math.abs(z) - 17);
        const y = Math.floor(Math.max(0, (radius - 2 + Math.sin(x * .4) * 2 + Math.sin(z * .45) * 2) * .41)) * .53;
        land(x, -2, z, 2, y + 1.67, 2, pick([0x866445, 0xa27b53, 0x79694d]));
        land(x, y - .33, z, 2, .33, 2, pick(grass));
        if (random() < .23 && (Math.abs(z)>17 || Math.hypot(x,z)>25) && (z>0 || Math.abs(x)>3)) {
            tree(x, y, z, .47 + random() * .54, random() < .7);
        }
    }
    for (let n = 0; n < 16; n++) land(.3, -.14, -11.2 - n * .38, 2.6, .26, .36, pick([oak, honey, oak]));
    for (const x of [-.89, 1.49]) {
        for (let i = 0; i < 5; i++) land(x, -.75, -11.1 - i * 1.45, .23, 1.61, .23, walnut);
        land(x, .65, -14, .17, .14, 6.4, oak);
    }

    // The south bank is in view on tall displays.
    land(0,-1.2,15,66,.74,6,0x3fb1bf);
    for (let i=0;i<95;i++) land(random()*33-16,-.46,13+random()*4,.24+random()*1.48,.014,.105,0x90e5e7);
    for (let n=0; n<16; n++) land(.3,-.27,13.12+n*.26,3,.44,.36,pick([oak,honey]));
    for (const x of [-1.11,1.71]) {
        for (let i=0; i<5; i++) land(x,-.7,13.14+i*.85,.28,1.66,.28,walnut);
        land(x,.76,15,.17,.15,4.4,honey);
    }
    const road = (x, z) => (z>=-4.3 && z<11.93 && Math.abs(x)<8.9) || Math.abs(x - .25) < 1.36 ||
        (Math.abs(z - 2.4) < 1.12 && Math.abs(x) < 9.2) ||
        (Math.abs(z - 5.25) < 1.2 && x > -13 && x < 6) ||
        (Math.abs(x - z * .63) < 1.35 && z > 1) ||
        (Math.abs(x + 4.5) < 1 && z > -7 && z < 3) ||
        (Math.abs(z + 4) < 1.13 && x > -5 && x < 1) ||
        (Math.abs(x + z - 3.6) < 1.65 && x > 0 && x < 5 && z > -3) ||
        (Math.abs(z - 3.4) < 1.1 && x > 3.2);
    for (let x = -12.5; x < 13; x++) for (let z = -10.5; z < 13; z++) {
        land(x, -.055, z, 1, .055, 1, pick(grass));
        for (const dx of [-.25, .25]) for (const dz of [-.25, .25]) {
            if (road(x + dx, z + dz)) land(x + dx, 0, z + dz, .492, .045 + random() * .025, .492, pick([0xaf9686, 0xb79c8a, 0x907d78, 0xcdab91, 0x988788]));
        }
        if (road(x, z) || (z<-6 && x<-2 && x>-7) || (x>5.6 && x<11 && Math.abs(z)<2.5)) continue;
        const kind = random();
        if (kind < .38) {
            for (let i = 0; i < 3; i++) {
                const h = .12 + random() * .23;
                details(x + .11 * i, 0, z + random() * .12, .08, h, .08, pick([0x66a134, 0x90bc32, 0xadce40]), (1 - i) * .25);
            }
        } else if (kind < .55) {
            const color = pick([white, 0xf78243, white, 0xffcb24, 0xf97987]);
            for (let i = 0; i < 3; i++) {
                const px = x + random() * .48, pz = z + random() * .5, h = .13 + random() * .26;
                details(px, 0, pz, .05, h, .05, 0x348037);
                details(px, h, pz, .19, .1, .18, color);
                details(px, h + .1, pz, .09, .045, .09, gold);
            }
        } else if (kind < .65) details(x, 0, z, .24, .12, .16, pick(stones));
    }
    for (const [x,z,s] of [[-12,-7,1.45], [-9,-9,1.05], [-2.4,-10,.75], [7.4,-9.2,1.06], [11.5,-6.8,1.42], [13,5.9,1.1], [-12.2,7.6,1.32], [-8.5,10,.8], [10.9,10,1.25], [13.5,-3,1.13]]) tree(x, 0, z, s, false);
    function fence(x, z, n) {
        for (let i = 0; i <= n; i++) {
            details(x + 1.4 * i, 0, z, .19, .89, .19, walnut);
            details(x + 1.4 * i, .88, z, .24, .07, .24, honey);
        }
        for (const y of [.23, .63]) details(x + .7 * n, y, z, 1.4 * n, .14, .13, oak);
    }
    fence(-11.8, 12.54, 7); fence(2,12.54,7); fence(2.3, -8, 7); fence(-10, -5, 3);
    function lamp(b, x, y, z, s = 1) {
        b(x, y, z, .43*s, .09*s, .43*s, brass);
        b(x, y+.08*s, z, .34*s, .43*s, .34*s, 0xffd649);
        b(x, y+.14*s, z, .24*s, .32*s, .36*s, 0xfff69b);
        b(x, y+.5*s, z, .47*s, .11*s, .47*s, bark);
        b(x, y+.61*s, z, .23*s, .09*s, .23*s, gold);
        halo(b,x,y+.3*s,z+.24*s,s*1.82);
        lightPool(b,x,z,s*3.5);
    }
    for (const [x,z] of [[2,-8.1], [-1.55,-4], [8.7,3.95], [-8.8,3.88], [8.55,9.86], [-8.55,9.86], [10,-4.8], [-1.1,12.81], [1.7,12.81]]) {
        details(x, 0, z, .54, .3, .54, stones[0]);
        details(x, .3, z, .24, 1.48, .24, bark);
        details(x, 1.64, z, .48, .15, .48, honey);
        lamp(details, x, 1.79, z, 1.23);
    }
    function bush(b, x, y, z) {
        b(x, y, z, 1, .7, .88, 0x56882b);
        for (let n=0; n<7; n++) b(x + random() * .9 - .45, y + .27 + random() * .37, z + random() * .63 - .3, .46, .38, .52, pick([0x84aa20, 0x4a942e, 0x699d2a]));
    }
    for (const [x,z] of [[-9,6.9],[-10,6.7],[9,6.2],[9.8,6.2],[6,-4.7],[7,-4.8],[4,-7],[-7,-5],[-2,-8.5],[10,5],[-11,3.2],[-3.5,12]]) bush(details,x,0,z);

    for (const [cx,cz] of [[-9,7.2],[-2.3,12.4],[2.5,12.44],[-6,1],[5.1,-2],[1.85,-3],[8.7,4.93],[1.83,1.17],[-4.8,3.8],[-2.07,2.69],[-1.34,3.91],[4.8,9.1]]) {
        for(let i=0;i<12;i++) {
            const x = cx + random()*1.35-.7, z = cz + random()*.9-.45;
            const y = .2+random()*.22;
            details(x,0,z,.066,y,.075,0x548c30);
            details(x,y*.46,z,.16,.065,.075,0x499129,random()-.5);
            details(x,y,z,.19,.085,.16,pick([white,white,0xf76152,gold]));
            details(x,y+.06,z,.095,.075,.09,gold);
        }
    }

    for (const [x,z,s] of [[-8,-16,1.07],[-2,-22,1.25],[.81,-17,.92],[-12,-19,1.46],[-13,-13,1.24],[12,-19,1.32],[-6,-19,.96],[3.8,-18,.87],[1.85,-20,.69],[-2.5,-18,.7],[-3.9,-22,1],[1.6,-26,1.13],[8,-24,1.36],[5,-27,1.14],[10.25,10.5,.72],[-10.82,11.45,.62]]) {
        tree(x,0,z,s,true);
    }
    function gable(b, y, width, depth, colors) {
        const steps = Math.round(width * 1.45), pitch = width / (2 * steps);
        for (let i = 0; i < steps; i++) {
            const w = width - i * pitch * 2;
            const level = y + .225 * i;
            b(0, level, 0, w, .23, depth - .7, walnut);
            for (const side of [-1, 1]) {
                const x = side * (w / 2 - pitch / 2);
                b(x, level, 0, pitch + .16, .29, depth, pick(colors));
                b(x, level, depth / 2, pitch + .16, .28, .24, oak);
                b(x, level + .24, depth / 2, pitch + .17, .07, .28, honey);
            }
        }
        b(0, y + steps*.225, 0, .54, .22, depth+.4, colors[0]);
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
    // Library with bookcases fitted into the facade.
    const lib = station('books', -8.7, -.85, .44, 6.91, 5.5, 4.5);
    lib(0, 0, 0, 5.55, .45, 4.35, stones[0]);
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
    for (let i=0;i<3;i++) lib(0,i*.15,2.98-i*.33,1.95,.158,.44,stones[2-i]);
    for (const x of [-2.05,2.05]) bush(lib,x,0,2.7);
    gable(lib,4.67,6.25,5,[0xc25929,0xc7692b,0xeb8839,0xad4823]);
    lib(0,4.74,2.23,1.8,1.12,.22,teal);
    for (const s of [-1,1]) {
        lib(.36*s,4.96,2.36,.68,.64,.12,gold,s*.14);
        lib(.36*s,5.08,2.43,.62,.6,.08,white,s*.14);
    }
    lib(-1.66,4.75,-1, .68,1.96,.7,red);
    lib(-1.66,6.7,-1,.87,.25,.86,bark);

    const shed = station('files', -3.98,-8.35,.22,5.14,4.8,3.8);
    shed(0,0,0,5.04,.32,4.24,stones[0]);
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
    shed(0,.055,2.29,4.25,.12,.42,stones[2]);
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
    lamp(board,-1.81,1.72,.22);
    bush(board,1.75,0,.1);

    const shop = station('tools',8.25,.31,-.44,5.54,5.4,3.96);
    shop(0,.03,0,5.54,.4,4.28,stones[0]);
    shop(0,.43,0,5.38,.12,4.15,stones[2]);
    shop(0,.55,-1.72,4.88,2.92,.31,bark);
    for (const s of [-1,1]) {
        for(let j=0;j<10;j++) shop(2.32*s,.55+j*.29,-.7,.27,.276,2.6,pick(bricks));
        shop(2.26*s,.5,1.64,.32,3,.33,walnut);
        shop(2.26*s,2.97,1.64,.44,.25,.46,brass);
        shop(2.26*s,.5,1.64,.52,.64,.55,stones[0]);
        lamp(shop,2.27*s,1.82,1.94,1.18);
        chest(shop,1.69*s,.55,.67,.58);
    }
    shop(0,.07,2.37,2.75,.21,.44,stones[1]);
    shop(0,.27,2.14,2.72,.14,.31,stones[2]);
    gable(shop,3.37,5.76,4.72,[0x165957,0x21726c,0x22847c]);
    shop(0,3.51,2.06,1.39,.93,.24,walnut);
    shop(0,3.67,2.21,.96,.5,.15,gold);
    shop(0,4.17,2.22,.51,.18,.1,gold);
    shop(0,3.9,2.31,.24,.16,.07,bark);
    shop(1.55,3.58,-.9,.62,1.77,.69,ink);
    shop(1.55,5.19,-.9,.81,.23,.87,brass);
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
        shop(s*.43,2.23,1.34,.2,.2,.09,gold);
        shop(1.71,1.75+s*.15,1.33,.12,.12,.07,gold);
        shop(1.28+s*.15,2.24,.9,.045,.55,.045,gold,-s*.6);
    }

    const person = model(1.32,.06,5.61,-2.54);
    const hair = 0x54311f, skin = 0xf6b274;
    for(const s of [-1,1]) {
        person(.145*s,0,0,.24,.46,.28,0x2c4765);
        person(.145*s,0,.04,.26,.16,.39,bark);
        person(.36*s,.61,0,.19,.38,.32,gold);
        person(.36*s,.49,0,.18,.17,.25,skin);
    }
    person(0,.46,0,.56,.61,.42,0xf9a624);
    person(0,1.07,0,.63,.58,.56,skin);
    person(0,1.5,0,.7,.23,.64,hair);
    person(0,1.27,-.22,.69,.27,.23,hair);
    for(const s of [-1,1]) {
        person(.29*s,1.34,0,.13,.22,.58,hair);
        person(.16*s,1.29,.287,.077,.092,.04,ink);
        person(.22*s,.63,-.241,.06,.46,.06,bark);
    }
    person(0,1.02,0,.63,.11,.51,teal);
    person(0,.52,-.27,.49,.46,.26,teal);
    person(0,.78,-.29,.55,.19,.29,0x268779);
    person(0,.71,-.44,.1,.14,.05,gold);

    const market = buildMarket({model,station,landmarks,halo,lightPool,person:person.group});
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
    for (const {group, parts} of batches) {
        const material = new T.MeshLambertMaterial({map: grain});
        const mesh = new T.InstancedMesh(geometry, material, parts.length);
        mesh.castShadow = group !== sky.group && group !== person.group;
        mesh.receiveShadow = group !== sky.group;
        parts.forEach(({x,y,z,w,h,d,color,roll,tilt}, index) => {
            temp.position.set(x,y+h/2,z);
            temp.scale.set(w,h,d);
            temp.rotation.set(tilt,0,roll);
            temp.updateMatrix();
            mesh.setMatrixAt(index, temp.matrix);
            tint.setHex(color);
            // Local pools of light are baked into the instanced geometry once.
            // Avoid dozens of costly point lights on the mobile renderer.
            if ([0xfff69b,0xffd649,0x17bfce,0x69ece7,0xe0fffa,0xaffffa,0xa4fffa].includes(color)) {
                tint.multiplyScalar(color===0x17bfce?1.8:4.7);
            } else if(group===land.group || group===details.group) {
                if(Math.abs(x)<12 && Math.abs(z)<11 && y<.26) {
                    const warm = Math.max(0,1-Math.min(Math.hypot(x+6,z-4), Math.hypot(x-3,z-3),
                        Math.hypot(x-8,z-3), Math.hypot(x+3,z+5),Math.hypot(x+4,z-8))/3.9);
                    tint.r*=.65+warm*2.1;
                    tint.g*=.73+warm*.82;
                    tint.b*=1.31;
                    if(x>2 && x<8 && z>4) {
                        const aqua = Math.max(0,1-Math.abs(x-5.4)/3) * Math.max(0,1-Math.abs(z-7)/3.4);
                        tint.g+=aqua*.26;
                        tint.b+=aqua*.46;
                    }
                }
            } else {
                tint.r*=1.26;
                tint.g*=1.15;
            }
            mesh.setColorAt(index,tint);
        });
        group.add(mesh);
        mesh.name = 'blocks';
    }
    return {landmarks, person:person.group, market};
}
