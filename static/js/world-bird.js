import * as T from '../vendor/three/0.185.1/three.module.min.js';

// The same canvas can belong to many visits to the desk. Keep a single
// renderer for it until dispose(), including when the desk leaves the viewport.
const couriers = new WeakMap();

// A bevel consists of a corner at +/- (half size - radius) offset along its
// normal. Compute the corner signs and unit vectors only once for every block.
function bevelTemplate() {
    const box = new T.BoxGeometry(1, 1, 1, 3, 3, 3);
    const positions = box.getAttribute('position');
    const result = [];
    for (let i = 0; i < box.index.count; i++) {
        const point = new T.Vector3().fromBufferAttribute(positions, box.index.getX(i));
        const signs = point.toArray().map(Math.sign);
        const normal = point.toArray().map(v => Math.abs(v) > .49 ? Math.sign(v) : 0);
        result.push({signs, normal: new T.Vector3(...normal).normalize()});
    }
    return result;
}
const bevel = bevelTemplate();

function buildCourier(scene) {
    scene.add(new T.HemisphereLight(0xfff5ff,0xffc4b4,1.37));
    function sun(color,strength,x,y,z) {
        const l=new T.DirectionalLight(color,strength);l.position.set(x,y,z);
        l.target.position.set(0,1.52,0);scene.add(l,l.target);return l;
    }
    const key=sun(0xffe8bf,2.08,4,9,4);
    key.castShadow=true;
    Object.assign(key.shadow.camera,{left:-2.3,right:2.3,top:2.3,bottom:-2.3,near:.1,far:14});
    key.shadow.mapSize.set(512,512);key.shadow.normalBias=.012;key.shadow.bias=-.0003;key.shadow.radius=3.5;
    sun(0x9ad6ff,1.10,-4,2,1);
    sun(0xffd281,3.45,0,5,-4);
    sun(0xfffefa,.28,-.5,.7,4);

    const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.72,metalness:.035});
    const parts=[];
    function joint(parent,x=0,y=0,z=0){
        const obj=new T.Group();obj.position.set(x,y,z);parent.add(obj);obj.userData.batch=[];parts.push(obj);return obj;
    }
    function cube(parent,x,y,z,w,h,d,color,r=.023,rz=0,ry=0,rx=0){
        const m=new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz,'YXZ'));
        const vertex = new T.Vector3(), c = new T.Color(color);
        const radius = Math.min(r, Math.min(w,h,d)*.45);
        const a = w/2-radius, b = h/2-radius, l = d/2-radius;
        const array = parent.userData.batch;
        for (const {signs,normal} of bevel) {
            vertex.set(signs[0]*a, signs[1]*b, signs[2]*l);
            vertex.addScaledVector(normal,radius).applyMatrix4(m);
            const f=1-.15*Math.max(0,-vertex.y/(h/2+.01));
            array.push(vertex.x+x,vertex.y+y,vertex.z+z,c.r*f,c.g*f,c.b*f);
        }
    }
    // Merge the bevelled blocks into one mesh per joint, without external loaders.
    function bake(obj) {
        const data=obj.userData.batch;
        if(!data.length)return;
        const geo=new T.BufferGeometry(),count=data.length/6,ps=new Float32Array(count*3),cs=new Float32Array(count*3);
        for(let i=0;i<count;i++)for(let a=0;a<3;a++) {
            ps[i*3+a]=data[i*6+a];cs[i*3+a]=data[i*6+3+a];
        }
        delete obj.userData.batch;
        geo.setAttribute('position',new T.BufferAttribute(ps,3));
        geo.setAttribute('color',new T.BufferAttribute(cs,3));
        geo.computeVertexNormals();
        const mesh=new T.Mesh(geo,mat);mesh.castShadow=true;mesh.receiveShadow=true;obj.add(mesh);
    }
    const snow=0xfff9ed,cream=0xffedcf,white=0xffffff,ink=0x171e2c,teal=0x027561,mint=0x23bc96,gold=0xffb325;
    const post=joint(scene);
    const n=18;
    for(let i=0;i<n;i++) {
        const theta=Math.PI*2*(i+.35)/n,dx=Math.sin(theta),dz=Math.cos(theta);
        const log=(y,r,w,h,d,col,rad=.01)=>cube(post,r*dx,y,r*dz,w,h,d,col,rad,0,theta);
        log(.256,.817,.337,.455,.259,[0xb96826,0xa35218,0xbf732e,0x954416][i%4],.027);
        log(.485,.78,.351,.088,.41,0xe99638);
        log(.14,.94,.352,.068,.062,0x682d15);
        log(.161,.956,.353,.039,.058,0xd99334);
        if(i%2)log(.165,.998,.066,.059,.026,0xffcf6d);
        log(.312,.951,.022,.112+(i%3)*.03,.01,0x8d3b12);
        log(.391,.951,.021,.092,.01,0xdf8026);
    }
    const wood=new T.Mesh(new T.CylinderGeometry(.921,.921,.081,32),new T.MeshStandardMaterial({color:0xe59236}));
    wood.position.y=.515;wood.receiveShadow=true;post.add(wood);
    const ring = new T.MeshStandardMaterial({color:0xc97436});
    for(const r of [.205,.37,.53,.718,.845]) {
        const grain=new T.Mesh(new T.RingGeometry(r-.013,r,32),ring);
        grain.rotation.x=-Math.PI/2;grain.position.set(.05,.556,0);grain.receiveShadow=true;post.add(grain);
    }
    const bird=joint(scene,0,.558,0);bird.rotation.y=.25;
    const legs=joint(bird),chest=joint(bird,0,.27);
    for(const s of [-1,1]){
        cube(legs,s*.29,.18,.055,.166,.34,.184,0xc25c10);
        cube(legs,s*.29,.081,.187,.34,.143,.514,0xf88a11,.036);
        for(const x of [-.11,0,.11])cube(legs,s*.29+x,.068,.439,.1,.115,.145,0xffac20,.024);
    }
    cube(chest,0,.483,0,1.216,.912,1.082,snow,.117);
    cube(chest,0,.44,.486,1.078,.62,.176,cream,.08);
    cube(chest,0,.437,.574,.859,.513,.09,snow,.04);
    cube(chest,0,.14,.456,.937,.114,.153,0xffedcf,.03);
    cube(chest,0,.072,.01,.938,.149,.837,cream,.064);
    cube(chest,0,.313,-.658,.619,.158,.661,cream,.026,0,0,.343);
    // Shoulder strap, gusseted satchel and brass clasp.
    cube(chest,.001,.523,.606,.157,1.103,.088,0x763012,.017,-.83);
    cube(chest,.001,.523,.651,.096,1.103,.016,0xc26824,.005,-.83);
    const bag=joint(chest,-.363,.237,.729);
    bag.rotation.z=-.112;bag.rotation.y=-.26;
    cube(bag,0,0,0,.657,.491,.201,0x85320f,.045);
    cube(bag,0,-.03,.092,.608,.387,.087,0xb75a1e,.02);
    cube(bag,0,.122,.131,.666,.213,.096,0xd67b2a,.031);
    cube(bag,0,.015,.179,.15,.179,.064,0x763518);
    cube(bag,0,.026,.215,.148,.123,.043,gold,.012);
    cube(bag,0,.032,.242,.051,.04,.014,0xa65609,.006);
    for(const s of [-1,1]){
        cube(bag,s*.271,.128,.185,.036,.036,.027,gold);
        for(let i=0;i<3;i++)cube(bag,s*(.124+.061*i),.058,.182,.035,.014,.012,0xffb655);
    }
    const wings=[];
    for(const s of [-1,1]){
        const wing=joint(chest,s*.564,.713,.056);
        cube(wing,s*.272,-.154,.017,.473,.361,.701,snow,.068);
        for(let i=0;i<3;i++){
            cube(wing,s*(.476+i*.056),-.205,.242-i*.237,.371,.199,.225,i===0?snow:cream,.044);
        }
        for(let i=0;i<3;i++)cube(wing,s*(.278+i*.059),-.002,.246-i*.211,.365,.162,.184,snow,.036);
        wings.push({s,wing});
    }
    cube(chest,0,.822,.025,1.449,.211,1.277,0x00675a,.052);
    cube(chest,0,.954,.028,1.514,.227,1.337,mint,.069);
    for(let i=-3;i<=3;i++) {
        cube(chest,i*.194,.964,.701,.194,.196,.022,i%2?0x0cb190:0x1cb996,.009);
        cube(chest,i*.171,.807,.668,.172,.124,.021,i%2?0x03846e:0x03927a,.005);
    }
    cube(chest,.293,.945,.718,.04,.201,.019,0x70dabb,.007);
    cube(chest,-.691,.898,.329,.309,.288,.38,0x13a17b,.05);
    const scarf=joint(chest,-.753,.841,.301);
    cube(scarf,-.186,-.096,-.02,.51,.215,.304,0x089175,.044,.31);
    cube(scarf,-.469,-.097,-.02,.302,.192,.304,mint,.026,-.237);
    cube(scarf,-.51,-.088,-.02,.054,.203,.312,0x9adfab,.009,-.237);
    cube(scarf,-.143,-.198,-.13,.204,.429,.326,teal,.035,-.685);
    cube(scarf,-.353,-.339,-.11,.328,.165,.324,0x0d987e,.017,.258);
    cube(scarf,-.436,-.369,-.11,.048,.16,.335,0x9adfab,.009,.258);
    for(let i=0;i<3;i++) {
        cube(scarf,-.567,-.397,-.208+.09*i,.178,.064,.058,0x098267,.012,.264+i*.116);
        cube(scarf,-.646,-.058,-.115+.09*i,.165,.068,.063,0x1ca681,.012,-.437+i*.156);
    }
    const head=joint(chest,0,1.06,.067);
    cube(head,0,.536,0,1.49,1.05,1.308,snow,.104);
    cube(head,0,.536,-.03,1.556,.842,1.101,snow,.061);
    cube(head,0,.559,.591,1.361,.887,.145,snow,.049);
    for(const s of [-1,1]) {
        cube(head,s*.756,.558,.009,.102,.656,.853,snow,.034);
        for(let k=0;k<4;k++)cube(head,s*.784,.277+k*.152,.288-k*.07,.092,.153,.383,snow,.012);
        cube(head,s*.695,.348,.445,.153,.347,.383,cream,.037);
    }
    cube(head,0,1.015,-.013,1.328,.136,1.107,snow,.044);
    cube(head,0,1.09,-.032,1.217,.104,1.052,snow,.042);
    cube(head,-.201,1.166,-.136,.25,.155,.252,snow,.018,-.428);
    cube(head,.047,1.198,-.078,.169,.19,.234,white,.019,-.369);
    cube(head,-.126,1.149,.091,.163,.123,.154,snow,.017,-.18);
    const eyes=[];
    for(const s of [-1,1]){
        const eye=joint(head,s*.39,.568,.672);
        cube(eye,0,0,.015,.188,.239,.077,ink,.03);
        cube(eye,-.029,.047,.061,.063,.076,.02,white,.009);
        cube(eye,.044,-.061,.06,.029,.029,.014,0x76a0ba,.006);
        eyes.push(eye);
        cube(head,s*.48,.352,.67,.161,.114,.019,0xffbaa1,.009);
    }
    cube(head,0,.343,.766,.338,.095,.287,0xdb5b08,.023);
    cube(head,0,.38,.79,.368,.043,.298,0x99320e,.017);
    cube(head,0,.457,.796,.381,.156,.349,0xff8711,.033);
    cube(head,0,.457,.957,.309,.118,.072,0xffa916,.023);
    const mail=joint(head,.03,.378,.972);
    mail.rotation.z=.096;
    cube(mail,0,-.257,.021,.874,.508,.055,0xffecb7,.022);
    for(const s of [-1,1]){
        cube(mail,s*.205,-.156,.052,.501,.028,.019,0xe6ab6e,.004,s*.563);
        cube(mail,s*.283,-.39,.054,.356,.017,.016,0xe6ab6e,.004,-s*.552);
    }
    cube(mail,0,-.267,.085,.186,.186,.073,0x941516,.037,.22);
    cube(mail,0,-.267,.093,.169,.169,.072,0xc52619,.034,-.5);
    cube(mail,0,-.265,.127,.086,.086,.023,0xffc667,.009,.785);
    // Spark is also the cue for a newly delivered letter.
    const spark=joint(scene,1.217,2.782,.13);
    cube(spark,0,0,0,.064,.405,.058,0xffd350);
    cube(spark,0,0,0,.314,.065,.06,0xffda5a);
    cube(spark,0,0,.01,.153,.153,.084,0xffed8c,.01,.785);
    cube(spark,-.244,.216,0,.064,.064,.064,0xffedb9,.007,.785);
    for(const obj of parts)bake(obj);
    const glow=document.createElement('canvas');
    glow.width=glow.height=128;
    const ctx=glow.getContext('2d'),grad=ctx.createRadialGradient(64,64,0,64,64,64);
    grad.addColorStop(0,'#fff9ca'); grad.addColorStop(.24,'#ffce4788');grad.addColorStop(1,'#ffbb3000');
    ctx.fillStyle=grad;ctx.fillRect(0,0,128,128);
    const texture=new T.CanvasTexture(glow);
    const shade=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:texture,color:0x482000,transparent:true,depthWrite:false}));
    shade.rotation.x=-Math.PI/2;shade.scale.set(1.68,1.33,1);shade.position.set(.025,.559,.047);post.add(shade);
    const halo=new T.Sprite(new T.SpriteMaterial({map:texture,transparent:true,depthWrite:false}));
    halo.scale.setScalar(.72);halo.position.z=.106;spark.add(halo);


    return {key, bird, chest, head, wings, eyes, scarf, mail, spark, shade, texture};
}

export function makeBird(canvas) {
    if (couriers.has(canvas)) return couriers.get(canvas);
    const light = navigator.deviceMemory <= 4 || navigator.hardwareConcurrency <= 4;
    const gl = canvas.getContext('webgl2', {alpha:true, antialias:true, powerPreference:'low-power'});
    if (!gl || gl.isContextLost()) throw new Error('WebGL 2 unavailable');

    const renderer = new T.WebGLRenderer({canvas,context:gl,alpha:true});
    renderer.setClearColor(0,0);
    renderer.shadowMap.enabled = !light;
    renderer.shadowMap.type = T.PCFShadowMap;
    const scene = new T.Scene();
    const camera = new T.OrthographicCamera(-1.6,1.6,1.8,-1.8,.1,20);
    camera.position.set(0,3.39,9);
    camera.lookAt(0,1.612,0);

    const {key,bird,chest,head,wings,eyes,scarf,mail,spark,shade,texture} = buildCourier(scene);
    let mode = 'idle', time = 0, start = -10, wave = -10, lift = 0;
    let frame = 0, timer = 0, last = 0;
    let disposed = false, lost = false, visible = true, sized = false;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const sin=Math.sin;
    function pose() {
        const still=reduced.matches,t=still?0:time,phase=still?5:time-start,w=still?5:time-wave;
        const greeting=w<1?sin(w*Math.PI):0;
        const happy=mode==='done';
        const flap=still?0:lift*sin(17*t);
        const hop=happy&&phase<.85?Math.abs(sin(phase*7.39))*(1-phase/.85)*.251:0;
        bird.position.y=.558+lift*(.174+.028*sin(t*8))+.83*hop;
        shade.material.opacity=.49-lift*.24-hop;
        bird.rotation.y=.354+.037*sin(t*1.52)+lift*.175-greeting*.328;
        chest.position.y=.27+.014*sin(t*2.58)-.006*flap;
        head.rotation.set(.016+.023*sin(2.58*t+.45)+.08*lift,.042+.049*sin(t*1.24+.63),-.05+.024*sin(t*1.44)-.1*greeting-.02*lift);
        if(happy)head.rotation.z+=.125;
        scarf.rotation.z=.048*sin(3.7*t)+flap*.225;
        for(const {s,wing} of wings)wing.rotation.z=s*(-.693+.052*sin(t*2.58)+lift*(.802+.92*sin(17*t))+greeting*(s<0?1.1+.29*sin(w*17):.26)+hop*4.34);
        const blink=t%4.65;
        for(const eye of eyes)eye.scale.y=blink>3.63&&blink<3.81?Math.max(.055,Math.abs((blink-3.72)/.09)):1;
        mail.visible=mode==='reply'||mode==='draft';
        mail.scale.setScalar(Math.min(1,phase*4+.01));
        spark.position.y=2.699+.094*sin(t*2.76);
        spark.rotation.z=sin(t*1.82)*.143;
        spark.scale.setScalar((happy?1.28:1)+.092*sin(t*4.51));
        renderer.render(scene,camera);
    }

    function pause() {
        clearTimeout(timer);
        cancelAnimationFrame(frame);
        timer = frame = last = 0;
    }
    function canRender() {
        return !disposed && !lost && sized && visible && !document.hidden;
    }
    function refresh() {
        pause();
        if (canRender()) frame = requestAnimationFrame(tick);
    }
    function tick(ms) {
        frame = 0;
        if (!canRender()) return;
        const dt = last ? Math.min((ms-last)/1000, .1) : 0;
        time += dt;
        last = ms;
        lift += ((mode === 'search' ? 1 : 0)-lift) * (reduced.matches ? 1 : 1-Math.exp(-9*dt));
        pose();
        if (reduced.matches) return;
        // Animate only visible movement at the higher rate. Between poses
        // neither the tab nor the village renderer needs a bird animation frame.
        const moving = mode === 'search' || time-wave < 1 || time-start < 1;
        const fps = moving ? (light ? 20 : 30) : (light ? 8 : 15);
        timer = setTimeout(() => {
            timer = 0;
            if (canRender()) frame = requestAnimationFrame(tick);
        }, Math.max(0, 1000/fps - (performance.now()-ms) - 8));
    }
    function size() {
        if (disposed || lost) return;
        const w = canvas.clientWidth, h = canvas.clientHeight;
        sized = w > 0 && h > 0;
        if (!sized) return pause();
        const ratio = w/h, extent = Math.max(1.838,1.508/ratio);
        camera.left = -extent*ratio;
        camera.right = extent*ratio;
        camera.top = extent;
        camera.bottom = -extent;
        camera.updateProjectionMatrix();
        const dpr = Math.min(light ? 1.5 : 2, Math.max(light ? 1 : 1.32, devicePixelRatio));
        renderer.setDrawingBufferSize(w, h, Math.min(dpr, Math.sqrt(512000/(w*h))));
        refresh();
    }
    function lose(event) {
        event.preventDefault();
        lost = true;
        canvas.dataset.lost = '';
        pause();
    }
    function restore() {
        // Three reinitializes the WebGL state before this listener runs.
        lost = false;
        delete canvas.dataset.lost;
        renderer.shadowMap.needsUpdate = true;
        size();
    }
    const ro = new ResizeObserver(size);
    const io = new IntersectionObserver(entries => {
        visible = entries[entries.length - 1].isIntersecting;
        refresh();
    });
    ro.observe(canvas);
    io.observe(canvas);
    delete canvas.dataset.lost;
    canvas.addEventListener('webglcontextlost', lose);
    canvas.addEventListener('webglcontextrestored', restore);
    document.addEventListener('visibilitychange', refresh);
    reduced.addEventListener('change', refresh);
    size();

    const api = {
        state(next) {
            if (mode === next) return;
            mode = next;
            start = time;
            refresh();
        },
        wave() {
            wave = time;
            refresh();
        },
        dispose() {
            if (disposed) return;
            disposed = true;
            pause();
            couriers.delete(canvas);
            ro.disconnect();
            io.disconnect();
            canvas.removeEventListener('webglcontextlost', lose);
            canvas.removeEventListener('webglcontextrestored', restore);
            document.removeEventListener('visibilitychange', refresh);
            reduced.removeEventListener('change', refresh);
            delete canvas.dataset.lost;
            const resources = new Set([key.shadow, texture]);
            scene.traverse(obj => {
                if (obj.geometry) resources.add(obj.geometry);
                if (obj.material) resources.add(obj.material);
            });
            for (const item of resources) item.dispose();
            renderer.dispose();
        }
    };
    couriers.set(canvas, api);
    return api;
}
