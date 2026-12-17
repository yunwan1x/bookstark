import * as T from '../vendor/three/0.185.1/three.module.min.js';

const walnut=0x71351a, oak=0xb55d24, rim=0xec9a41, gold=0xffc045;
const english=document.documentElement.lang.startsWith('en');

// The court runs from the village gate to a shallow arc of public halls.
const gateZ=-4.88, courtZ=-20.45, hallZ=-25.64;
const radiusX=14.92,radiusZ=12.29,centerZ=-1.95;
// Widen only the curved apron by the radio van. Terrain, rail and walking
// limits share the same radial scale so the central aisle stays in place.
function apronScale(sin,cos) {
    const t=Math.max(0,(cos-sin)*Math.SQRT1_2-.83)/.17;
    return 1+.105*t*t;
}
export function islandRadius(x,z,includeApron=true) {
    const u=x/radiusX,v=(z-centerZ)/radiusZ,r=Math.hypot(u,v);
    return includeApron && r ? r/apronScale(u/r,v/r) : r;
}

function border(b,lamp,random){
    const count=72, step=2*Math.PI/count;
    function point(angle,inset=0) {
        const sin=Math.sin(angle),cos=Math.cos(angle),scale=apronScale(sin,cos);
        return [(radiusX*scale-inset)*sin,centerZ+(radiusZ*scale-inset)*cos];
    }
    for(let i=0;i<count;i++){
        const angle=i*step;
        if(Math.cos(angle)<0 && Math.abs(Math.sin(angle))<.5) continue;
        const [x,z]=point(angle,.52), [nx,nz]=point(angle+step,.52);
        const yaw=Math.atan2(z-nz,nx-x);
        const len=Math.hypot(nx-x,nz-z);
        b(x,.01,z,.21,.63,.21,walnut);
        b(x,.63,z,.25,.085,.25,rim);
        b((x+nx)/2,.23,(z+nz)/2,len,.15,.14,oak,0,0,yaw);
        for(let j=0;j<3;j++){
            const [u,v]=point(angle+step*j/3,-.01);
            for(let k=0;k<6;k++) {
                b(u,-3.7+k*.59,v,.56,.62,.57+random()*.28,
                    [0x674432,0x643f35,0x935541,0x585052,0x824835][Math.floor(random()*5)],0,0,yaw);
            }
            // A staggered second ledge breaks the vertical cut below the turf.
            const a=angle+step*j/3;
            const [sx,sz]=point(a,-.39-.16*Math.cos(i*2.4));
            const lip=.14*Math.sin(3*i+j);
            b(sx,-3.62,sz,.61,3.04+lip,.84,j===1?0x635655:0x935f40,0,0,yaw);
            if(j!==1){
                const [rx,rz]=point(a,-.8);
                b(rx,-1.39,rz,.64,.68+lip,.48,j?0x796963:0x9e8b7f,0,0,yaw);
                b(rx,-.71+lip,rz,.66,.16,.52,0x668623,0,0,yaw);
            }
            b(sx,-.58+lip,sz,.64,.27,.93,j===2?0x548221:0x81a22c,0,0,yaw);
            b(sx,-.31+lip,sz,.625,.095,.91,j?0x91b529:0xb7c83e,0,0,yaw);
            b(u,-.37,v,.58,.31,.78,j?0x668822:0x426126,0,0,yaw);
            b(u,-.15,v,.48,.22+random()*.09,.53,j?0x799932:0x577c2b,0,0,yaw);
        }
        if(i===4 || i===68 || i===63 || (i>7 && i<64 && i%8===0)){
            b(x,0,z,.54,.31,.54,0xaa9185);
            b(x,.3,z,.21,.9,.21,walnut);
            lamp(b,x,1.2,z,.93);
        }else if(i%3===1){
            const [u,v]=point(angle,-.16);
            const high=.24+random()*.27;
            b(u,-.67,v,.65,high+.57,.73,0x918590,.18,0,yaw);
            b(u-.09,high-.166,v,.51,.16,.53,0xc4ad9f,.14,0,yaw);
            b(u+.32,-.38,v+.17,.39,.54,.5,0x817980,-.19,0,yaw);
        }
        if(i%3!==1){
            // Moss, small flowering plants and grey stones outside the rail.
            for(let j=0;j<6;j++){
                const [u,v]=point(angle+step*(j+.2)/6,-.19-.18*Math.sin(j*4));
                const height=.16+.13*Math.cos(i+j);
                b(u,-.16,v,.33,height+.19,.39,[0x73a322,0x4d8425,0x90b52a][j%3]);
                if((i+j)%3===0){
                    b(u,height+.03,v,.145,.127,.146,i%2?0xffebcd:0xff9d98);
                    b(u,height+.15,v,.065,.05,.075,0xffc744);
                }
            }
        }
        if(i%4===2 || i%4===3 || i===4 || i===68){
            for(let j=0;j<14;j++){
                const [u,v]=point(angle+step*random(),.73+random()*.57);
                const h=.22+random()*.3;
                if(u<-8.6 && v>2) continue; // Clear the inside of the forecourt rail.
                b(u,.04,v,.29,h,.25,j%2?0x75a126:0x427428);
                b(u,h+.06,v,.189,.141,.18,[0xffad9e,0xfff9d5,0xffcd3b][j%3]);
                b(u,h+.18,v,.074,.04,.074,gold);
            }
        }
    }
}

// The lettering lives on the board itself, so depth testing also clips the text.
export function plaque(b,x,y,z,w,h,cn,en,green=false,finish=null) {
    const texture=document.createElement('canvas');
    texture.width=512;
    texture.height=Math.round(512*h/w);
    const ctx=texture.getContext('2d'), H=texture.height;
    const gradient=ctx.createLinearGradient(0,0,0,H);
    const colors=finish || (green?['#1a7964','#063e37']:['#99521d','#48200e']);
    gradient.addColorStop(0,colors[0]);
    gradient.addColorStop(1,colors[1]);
    ctx.fillStyle=gradient;
    ctx.fillRect(0,0,512,H);
    for(let i=0;i<45;i++) {
        ctx.fillStyle=i%2?'#ffdc7d15':'#1609001a';
        ctx.fillRect(i*237%512,i*31%H,60+i*5%140,2);
    }
    // Gilt stepped corners, recessed face and brass tacks.
    const bevel=Math.min(27,H*.16);
    ctx.strokeStyle='#381606';
    ctx.lineWidth=17;
    ctx.strokeRect(5,5,502,H-10);
    ctx.strokeStyle='#ffca70';
    ctx.lineWidth=4;
    ctx.strokeRect(11,11,490,H-22);
    for (const u of [-1,1]) for (const v of [-1,1]) {
        ctx.save();
        ctx.translate(u<0?0:512,v<0?0:H);
        ctx.scale(u,v);
        ctx.fillStyle='#57260d';
        ctx.fillRect(0,0,bevel*1.6,bevel*1.6);
        ctx.strokeRect(4,4,bevel*1.6,bevel*1.6);
        ctx.fillStyle='#ffc34d';
        ctx.beginPath();
        ctx.arc(bevel,bevel,bevel*.34,0,Math.PI*2);
        ctx.fill();
        ctx.restore();
    }
    if(finish){
        // Inlaid key pattern and leaf-shaped brass studs.
        ctx.strokeStyle='#edb052';
        ctx.lineWidth=2;
        ctx.strokeRect(21,21,470,H-42);
        for(const s of [-1,1]){
            ctx.save();
            ctx.translate(s<0?0:512,H/2);
            ctx.scale(-s,1);
            ctx.fillStyle='#b36a27';
            ctx.fillRect(32,-1,80,3);
            ctx.fillStyle='#ffe097';
            for(const [x,r] of [[57,7],[81,15],[105,7]]){
                ctx.beginPath();
                ctx.moveTo(x-r,0);
                ctx.lineTo(x,-r*.73);
                ctx.lineTo(x+r,0);
                ctx.lineTo(x,r*.73);
                ctx.fill();
            }
            ctx.restore();
        }
    }
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.font='bold '+Math.floor(H*.68)+'px sans-serif';
    ctx.fillStyle='#fff1bc';
    ctx.shadowColor='#401203';
    ctx.shadowBlur=6;
    ctx.shadowOffsetY=5;
    if(finish) {
        const label=english?en:cn;
        ctx.font='900 '+Math.floor(H*.65)+'px "Noto Serif CJK SC",serif';
        const metal=ctx.createLinearGradient(0,H*.22,0,H*.8);
        metal.addColorStop(0,'#fffbd1');
        metal.addColorStop(.44,'#ffd576');
        metal.addColorStop(.58,'#f8b74e');
        metal.addColorStop(1,'#ffedaa');
        ctx.fillStyle='#612503';
        ctx.fillText(label,256,H*.55,257);
        ctx.shadowBlur=0;
        ctx.shadowOffsetY=0;
        // Give the gilding a separate raised face, leaving the carved shadow
        // on the lacquered backing when viewed at an angle.
        const lettering=document.createElement('canvas');
        lettering.width=512;
        lettering.height=H;
        const face=lettering.getContext('2d');
        face.font=ctx.font;
        face.textBaseline='middle';
        face.textAlign='center';
        face.fillStyle=metal;
        face.fillText(label,256,H*.515,257);
        const glyphs=new T.CanvasTexture(lettering);
        glyphs.colorSpace=T.SRGBColorSpace;
        glyphs.anisotropy=4;
        const relief=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:glyphs,transparent:true,depthWrite:false}));
        relief.position.set(x,y,z+.154);
        b.group.add(relief);
        b(x,y-h/2-.16,z-.12,w+.41,h+.32,.32,0x40190f);
        for(const s of [-1,1]){
            b(x,y+s*(h/2+.084)-.04,z+.024,w+.36,.088,.21,0xb6752b);
            for(const t of [-1,1]){
                const u=x+s*(w/2+.027),v=y+t*(h/2+.008);
                b(u,v-.138,z+.138,.28,.28,.086,0x915022,Math.PI/4);
                b(u,v-.101,z+.19,.204,.204,.044,0xd49744,Math.PI/4);
                b(u,v-.041,z+.223,.087,.087,.055,0xffe9a2);
            }
        }
    } else ctx.fillText(english?en:cn,256,H*.535,405);
    const map=new T.CanvasTexture(texture);
    map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=4;
    const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}));
    mesh.position.set(x,y,z+.114);
    b.group.add(mesh);
    b(x,y-h/2-.07,z,w+.16,h+.14,.22,walnut);
    for(const s of [-1,1]){
        b(x,y+s*(h/2+.04)-.03,z+.104,w+.12,.052,.074,s===1?rim:oak);
        b(x+s*(w/2+.03),y-h/2,z+.095,.075,h,.08,oak);
        for(const t of [-1,1]){
            b(x+s*(w/2-.025),y+t*(h/2-.032)-.053,z+.125,.106,.106,.076,gold,Math.PI/4);
        }
    }
    return mesh;
}

// Concentric courses of cut stone stay flush with the open walking surface.
function paving(group) {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=1024;
    const ctx=canvas.getContext('2d');
    ctx.translate(512,512);
    const light=['#f0c599','#edb889','#ffdaa7','#f6c998'];
    const dark=['#bd8d77','#a07c71','#ac7867','#ca9076'];
    ctx.lineWidth=2;
    ctx.strokeStyle='#966c61';
    for(let j=0;j<16;j++) {
        const count=(j+1)*6;
        for(let i=0;i<count;i++){
            const a=(i+.5*(j%2))*Math.PI*2/count,b=a+Math.PI*2/count;
            ctx.beginPath();
            ctx.arc(0,0,(j+1)*32,a,b);
            ctx.arc(0,0,j*32,b,a,true);
            ctx.closePath();
            ctx.fillStyle=([0,3,8,14,15].includes(j)?dark:light)[(i*13+j*7)%4];
            ctx.fill();
            ctx.stroke();
        }
    }
    const map=new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=8;
    const court=new T.Mesh(new T.CircleGeometry(7.38,96),new T.MeshLambertMaterial({map,emissiveMap:map,emissive:0x695340}));
    court.rotation.x=-Math.PI/2;
    court.position.set(0,.071,courtZ);
    court.receiveShadow=true;
    group.add(court);
}

// Each hall owns its trim, sign and window displays so a hit on any part
// resolves to the same destination. The front steps face the open court.
function hall(b,key,cn,en,tiles,lamp) {
    const library=key==='books', press=key==='articles';
    const r=library?3.18:2.63, eave=library?3.98:3.53;
    const dark=0x482013, brass=0xd08b32, paper=0xffedbb;
    const stone=[0x998372,0xd5b699,0xf0d3a6];
    for(let j=0;j<3;j++){
        b(0,.07+j*.16,0,2*r+.39-j*.14,.17,3.77-j*.09,stone[j]);
        b(0,.07+j*.16,2.4-j*.23,2.68-j*.18,.17,.52,stone[j]);
    }
    b(0,.55,-.19,r*2,eave-.55,2.84,walnut);
    b(0,.57,1.28,r*2,.25,.67,oak);
    b(0,.79,1.31,r*2,.09,.72,rim);
    // Recessed double doors, transom and patterned window grilles.
    b(0,.56,1.28,1.98,2.49,.23,dark);
    for(const s of [-1,1]){
        b(s*.45,.57,1.42,.85,2.29,.14,oak);
        b(s*.45,.73,1.51,.64,.68,.07,walnut);
        b(s*.45,1.65,1.51,.65,1.05,.07,0xffd649);
        for(let i=-1;i<=1;i++) b(s*.45+i*.19,1.62,1.57,.045,1.14,.06,dark);
        for(const y of [1.86,2.5]) b(s*.45,y,1.58,.71,.05,.07,walnut);
        b(s*.15,1.42,1.6,.12,.17,.09,gold,Math.PI/4);
        for(const x of [1.04,r-.21]){
            b(s*x,.55,1.68,.27,eave-.55,.31,dark);
            b(s*x,.84,1.84,.17,eave-1.22,.04,oak);
            b(s*x,.55,1.68,.43,.27,.46,stone[0]);
            for(const y of [.85,eave-.58,eave-.32]) b(s*x,y,1.68,.37,.095,.41,brass);
            b(s*x,eave-.22,1.7,.49,.18,.52,rim);
        }
        const x=s*(r+ .83)/2, w=r-1.56;
        b(x,.92,1.29,w,1.91,.16,dark);
        b(x,2.19,1.4,w,.87,.08,0xfff69b);
        for(let j=-2;j<=2;j++) b(x+j*w/5,2.15,1.48,.054,.95,.06,oak);
        for(const y of [.92,1.53,2.16,2.76,3.06]) b(x,y,1.5,w+.08,.079,.35,oak);
        for(let j=0;j<2;j++){
            const y=1.02+j*.61;
            if(library){
                for(let k=0;k<8;k++){
                    const u=x+(k-3.5)*w/8;
                    b(u,y,1.48,w/8-.02,.39+(k+j)%3*.06,.25,[0xac3122,0x138577,0xee9a27,0x225188][(k+j)%4]);
                    b(u,y+.1,1.62,w/8-.03,.036,.026,gold);
                }
            }else if(press){
                b(x,y,1.49,w*.87,.46,.09,paper);
                b(x-w*.22,y+.07,1.56,w*.29,.31,.06,j?tiles[1]:brass);
                for(let k=0;k<4;k++) b(x+w*.18,y+.07+k*.085,1.55,w*.34,.03,.06,walnut);
            }else{
                for(let k=0;k<3;k++){
                    b(x,y+k*.15,1.49,w*.78,.13,.29,k===1?0x246980:0xab4320);
                    b(x,y+k*.15+.03,1.65,w*.63,.065,.022,paper);
                }
            }
        }
        lamp(b,s*(r-.29),2.32,2.02,1.06);
    }
    b(0,eave-.24,1.74,r*2+.37,.19,.42,walnut);
    b(0,eave-.09,1.86,r*2+.71,.12,.55,rim);
    // Hipped tile courses with raised corners and a gilt ridge.
    function roof(y,width,depth,steps) {
        for(let j=0;j<steps;j++){
            const half=width-j*.29, dz=depth-j*.29;
            const h=y+j*.227;
            b(0,h,0,half*2,.23,dz*2,tiles[0]);
            const count=Math.ceil(half/.21), pitch=half*2/count;
            for(let i=0;i<count;i++){
                const x=(i+.5)*pitch-half;
                const lift=j===0 && (i===0 || i===count-1)?.13:0;
                b(x,h+lift,dz-.19,pitch-.012,.26,.62,tiles[1+(i+j)%2]);
                b(x,h+lift,dz+.14,pitch*.73,.072,.06,tiles[2]);
            }
        }
        const top=y+steps*.227;
        b(0,top,0,(width-steps*.29)*2+.69,.18,.45,tiles[2]);
        for(const s of [-1,1]) b(s*(width-steps*.29+.21),top+.09,0,.23,.25,.31,gold,Math.PI/4);
    }
    roof(eave,r+.45,2.18,library?4:6);
    if(library){
        b(0,4.88,0,4.47,1.1,2.02,dark);
        b(0,4.99,1.04,4.22,.79,.1,0xffd649);
        for(let i=-8;i<=8;i++) b(i*.248,4.96,1.14,.075,.87,.09,walnut);
        roof(5.85,2.65,1.54,4);
        for(const s of [-1,1]){
            b(.38*s,5,1.31,.79,.72,.11,brass,s*.15);
            b(.37*s,5.09,1.41,.69,.65,.09,paper,s*.15);
            for(let j=0;j<3;j++) b(.37*s,5.26+j*.118,1.47,.44,.022,.025,0xb89b73,s*.15);
        }
    }
    const y=eave-.56, w=library?3.3:2.83;
    const finish=library?['#13574a','#04241e']:press?['#792e1c','#350d09']:['#1e4267','#091834'];
    for(const s of [-1,1]){
        b(s*(w/2-.29),y-.09,2.15,.11,.73,.12,brass);
        b(s*(w/2-.29),y+.52,2.21,.19,.21,.16,gold,Math.PI/4);
    }
    plaque(b,0,y,2.39,w,library?1.13:1.02,cn,en,false,finish);
}

export function buildSquare({model,lamp,bush,random,tree,gable}) {
    const arch=model(0,0,gateZ);
    arch.group.scale.set(1.30,.97,1);
    const props=model(), entrances=new Map();
    const obstacles=[];
    function planter(b,x,z,n) {
        b(x,.07,z,n+.18,.35,.91,walnut);
        b(x,.38,z,n+.3,.09,1,rim);
        for(let i=0;i<n;i++) bush(b,x+i-(n-1)/2,.32,z);
        for(let i=0;i<n*11;i++) {
            const px=x+(random()-.5)*n,pz=z+random()*.76-.38;
            const y=.98+random()*.25;
            b(px,y,pz,.18,.17,.18,[0xfffcdd,0xff8d24,0xffcc35,0xff6451][i%4]);
            b(px,y+.17,pz,.085,.04,.085,gold);
        }
    }
    for(const side of [-1,1]){
        const x=side*1.85;
        arch(x,.05,0,.62,.56,.7,0xb59370);
        arch(x,.5,0,.38,2.87,.42,oak);
        arch(x,.5,.21,.18,2.86,.05,rim);
        arch(x,.52,0,.55,.15,.6,walnut);
        arch(x,3.25,0,.6,.16,.58,rim);
        arch(x,3.41,0,.51,.15,.49,walnut);
        arch(side*1.36,2.77,0,.19,1.2,.24,oak,-side*.8);
        lamp(arch,x,1.82,.41,1.05);
        lamp(arch,x,3.55,0,.85);
        planter(arch,side*2.04,.13,1);
        for(let i=0;i<13;i++){
            const u=side*(.2+i*.15);
            arch(u,3.41+random()*.16,0,.34,.33,.48,i%2?0x638324:0x83a83b);
            arch(u,3.54+random()*.18,.24,.14,.14,.14,i%2?0xffca3c:0xfff7d3);
        }
        const post=model(x*arch.group.scale.x,0,gateZ);
        obstacles.push({group:post.group,width:1.1,depth:1});
        for(const z of [-13,-17]){
            if(side>0 && z===-17) continue;
            planter(props,side*9.65,z,2);
            props(side*9.65,.2,z,.18,2.05,.19,walnut);
            lamp(props,side*9.65,2.25,z,.99);
        }
    }
    arch(0,3.17,0,3.87,.24,.37,walnut);
    for (const side of [-1,1]) {
        for(let i=0;i<4;i++){
            arch(side*(1.09+i*.17),3.15-i*.14,.13,.32,.18,.36,rim);
        }
        arch(side*1.85,2.61,.33,.59,.14,.83,walnut);
        arch(side*1.85,2.5,.47,.11,.16,.11,gold);
        arch(side*1.85,.12,0,.88,.25,1,0xd4af88);
    }
    for(const side of [-1,1]){
        for(let i=0;i<8;i++){
            const x=side*(1.88+random()*.31);
            arch(x,.48+i*.34,.23,.35,.38,.37,i%2?0x599122:0x7cb32b);
            arch(x,.6+i*.34,.47,.16,.17,.14,i%3?0xffefa1:0xff8051);
        }
    }
    for(const side of [-1,1]){
        for(let i=0;i<12;i++){
            const x=side*(.94+i*.093),y=3.49-.22*(i/12)+random()*.17;
            arch(x,y,.36,.27,.19,.25,i%2?0x67951b:0x467725);
            if(i%2) arch(x,y+.09,.54,.14,.14,.15,i%3?0xffbfa5:0xfff1aa);
        }
        for(let j=0;j<4;j++){
            planter(props,side*(4.42+j*1.54),-11.74-j*.54,1);

        }
    }
    // Low flower beds and lanterns frame the walk through the arch.
    for (const s of [-1,1]){
        for(let i=0;i<8;i++){
            const x=s*(2.59+i*.17),z=gateZ+.4+i*.36;
            props(x,.04,z,.52,.26,.42,i%2?0xbc9e81:0x9c8070);
            props(x,.28,z,.44,.2,.39,i%2?0x799c2b:0x587926);
            for(let j=0;j<3;j++) props(x+random()*.42-.21,.46+random()*.15,z,.115,.105,.12,[0xffb9ac,0xffdf72,0xfffbdc][j]);
        }
    }
    // Both approaches meet at a level landing under the arch.
    const terraces=[];
    for(let i=0;i<9;i++){
        const level=Math.min(i+1,9-i,3);
        const z=gateZ+.46*(4-i), top=.07+level*.105;
        const width=4.16+.085*(3-level);
        terraces.push({z,top,width});
        props(0,.045,z,width,top-.093,.46,0x786458);
        for(let j=-2;j<=2;j++){
            props(j*width/5,top-.05,z,width/5-.009,.05,.455,
                [0xd9b69a,0xb99f92,0xd1b69c][(i+j+3)%3]);
        }
        for(const side of [-1,1]){
            props(side*2.21,.04,z,.28,top+.09,.45,0x9d857a);
            props(side*2.21,top+.13,z,.32,.066,.46,0xe2c3a6);
        }
    }
    function groundHeight({x,z}){
        const step=terraces[4-Math.round((z-gateZ)/.46)];
        return step && Math.abs(x)<step.width/2 ? step.top : .07;
    }
    const gate=plaque(arch,0,3.52,.48,1.84,.96,'广场','Plaza');
    // The far bank becomes an open, paved court beyond the arch.
    paving(props.group);
    for(let i=-13;i<=13;i++) for(let j=0;j<19;j++){
        const z=-11.5-j;
        if(Math.hypot(i/13.5,(z-courtZ)/11.8)>1.05) continue;
        props(i,-3.6,z,1,3.46,1,walnut);

        props(i,-.14,z,.99,.2,.99,
            [0xbb9682,0xd1ae90,0xb39c8f,0xc09e89][Math.floor(random()*4)]);
    }
    for(const [key,x,cn,en,tiles] of [
        ['articles',-6.86,'文章','Articles',[0x78321d,0xb34522,0xe46d26]],
        ['books',0,'书籍','Books',[0x064647,0x087773,0x149b89]],
        ['notes',6.86,'笔记','Notes',[0x1d3460,0x335886,0x4c88af]]
    ]){
        const building=model(x,0,hallZ+Math.abs(x)*.18,-x*.032);
        hall(building,key,cn,en,tiles,lamp);
        entrances.set(building.group,key);
        obstacles.push({group:building.group,width:key==='books'?6.7:5.6,depth:4.4});
    }
    // The repair stand faces the court from the right bank.
    const repair=model(9.61,0,-19.51,-.55);
    repair(0,.04,0,3.28,.21,2.54,0xb6a18a);
    repair(0,.25,-.85,2.76,2.21,.18,oak);
    for(const s of [-1,1]){
        repair(s*1.28,.25,.76,.19,2.14,.18,oak);
        repair(s*1.28,.31,.76,.27,.33,.26,rim);
    }
    repair(0,.31,.45,2.33,.68,.85,walnut);
    repair(0,.99,.43,2.59,.12,1.05,rim);
    for(let i=-2;i<=2;i++){
        repair(i*.39,1.43,.02,.074,.62,.09,rim,i*.08);
        repair(i*.39,2,.02,.28,.13,.13,0xd3cbad);
    }
    for(let i=0;i<2;i++){
        repair(.86+i*.12,1.11+i*.34,.51,.67,.34,.55,i?0x078772:0xdc8c29);
        repair(.86+i*.12,1.24+i*.34,.81,.115,.11,.05,gold);
    }
    repair(-.21,1.08,.83,.1,.95,.11,gold,-.8);
    repair(-.56,1.08,.83,.1,.81,.11,gold);
    repair(-.1,1.08,.83,1,.11,.11,rim);
    gable(repair,2.39,3.38,2.48,[0xb45622,0xda6626,0xfe9a32]);
    plaque(repair,0,2.79,1.33,1.91,.69,'⚙ 工具','Tools');
    entrances.set(repair.group,'tools');
    obstacles.push({group:repair.group,width:3.28,depth:2.54});
    for(let i=-7;i<=7;i++){
        const x=i*1.5;
        tree(x,0,hallZ-3.42-random(),.35+random()*.35,false);
    }
    for(const s of [-1,1]){
        for(let i=0;i<4;i++) tree(s*(11.56+random()*.82),0,-17-2.58*i,.39+random()*.19,false);
        for(const x of [s*6.73,s*11.29]){
            props(x,0,-13,.14,2.4,.14,walnut);
            lamp(props,x,2.4,-13,.79);
        }
        for(let i=0;i<7;i++){
            const x=s*(6.73+i*.76);
            const h=2.3-.85*Math.sin(Math.PI*i/6);
            props(x,h,-13,.81,.043,.045,walnut,-.53*s*Math.cos(Math.PI*i/6));
            props(x,h-.18,-13,.11,.18,.1,0xfff69b);
        }
    }
    // Low curved garden walls around the mosaic leave the centre aisle open.
    for(const side of [-1,1]){
        for(let i=0;i<13;i++){
            const angle=.33+i*.066, x=side*9.75*Math.sin(angle),z=courtZ+9.67*Math.cos(angle);
            props(x,.07,z,.55,.26,.43,i%2?0xb18a75:0xd1ab89,0,0,side*angle);
            props(x,.33,z,.55,.05,.48,0xe6bd8e,0,0,side*angle);
            if(i%3===0){
                props(x,.36,z,.16,.51,.16,walnut);
                props(x,.87,z,.22,.07,.22,rim);
            }
            if(i<12) props(x,.62,z,.69,.083,.085,oak,0,0,side*angle);
        }
    }
    // Keep the sightline through the arch clear. The brighter borders and
    // shorter lamps step down towards the back of the square.
    for(const side of [-1,1]){
        for(let i=0;i<2;i++){
            const x=side*(3.44+i*6.61), z=hallZ+2.43+i*.28;
            planter(props,x,z,1);
            props(x,.6,z,.14,1.35,.15,walnut);
            lamp(props,x,1.88,z,.78);
        }
        for(let j=0;j<10;j++){
            const x=side*(11.51+.55*Math.sin(j*.62)),z=-23.74+j*1.45;
            props(x,.06,z,.86,.28,1.5,j%2?0xc7ad92:0xb2997c);
            bush(props,x,.3,z);
            for(let k=0;k<4;k++){
                const u=x+.29*Math.sin(k+j), v=z+.17*(k-2);
                props(u,1.13+.09*(k%2),v,.15,.17,.16,[0xfdd148,0xffecbf,0xff9371,0xfff7e1][k]);
            }
        }
    }
    const edge=model(), avenue=model();
    border(edge,lamp,random);
    // Tall screens continue down the garden path instead of showing open water.
    for(let i=-15;i<=15;i++)for(let j=0;j<16;j++){
        const z=8.25+j*.5;
        avenue(i*.5,.073,z,.495,.026,.49,Math.abs(i)<11?
            [0xc09987,0xba9182,0xa7857e,0xdcb292][Math.floor(random()*4)]:0x719836);
    }
    for(const s of [-1,1]){
        for(let i=0;i<13;i++){
            const z=9.75+i*.5;
            avenue(5.32*s,.08,z,.47,.3,.49,i%2?0xceaf97:0x9e8479);
            if(i%3===0) planter(avenue,s*6,z,1);
        }
        avenue(s*5.1,.12,10.62,.54,1.27,.52,oak);
        lamp(avenue,s*5.1,1.39,10.62,1.33);
    }
    // Blend from the distant village composition to full scale as the
    // camera crosses the arch. Keep the name plates below the clock beam.
    function frameHalls(progress){
        for(const [group,key] of entrances){
            if(key==='tools') continue;
            group.scale.set(.86+.14*progress,.64+.36*progress,.94+.06*progress);
        }
    }
    function layout(aspect){
        avenue.group.visible=aspect<1;
        edge.group.visible=!avenue.group.visible;
    }
    return {layout,frameHalls,groundHeight,edge:edge.group,avenue:avenue.group,arch:arch.group,gate,entrances,obstacles,props:props.group};
}
