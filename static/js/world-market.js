import * as T from '../vendor/three/0.185.1/three.module.min.js';

import {plaque} from './world-plaques.js';

// Each display has a real bezel. Only the interactive type is projected to the
// accessibility layer. The origin of a face is the middle of its glass.
export function buildMarket({model, station, landmarks, halo, lightPool, person}) {
    const bark = 0x65351c, oak = 0xc46e2c, honey = 0xf0a443, brass = 0xc37929;
    const gold = 0xffc64c, paper = 0xffefca, white = 0xfff9ee, ember = 0xfff69b;
    const teal = 0x0c746f, mint = 0x33c5a6, ink = 0x1b292b, dark = 0x3f251a;
    const faces = [];
    function face(key, b, x, y, z, w, h) {
        faces.push({key,group:b.group,center:new T.Vector3(x,y,z),w,h});
    }

    // The glowing window occupies the central upper bay on the library facade.
    const library = landmarks.get('books').group;
    const anchor = library.localToWorld(new T.Vector3(0,0,2.28));
    const study = station('study',anchor.x,anchor.z,library.rotation.y,4.45,1.6,.4);
    study(0,2.93,0,1.6,1.62,.26,bark);
    study(0,3.04,.14,1.42,1.39,.1,ember);
    for(const x of [-.23,.23]) study(x,3,.22,.06,1.45,.06,oak);
    for(const y of [2.96,3.64,4.38]) study(0,y,.22,1.6,.09,.11,oak);
    study(0,3.07,.25,1.74,.64,.17,honey);
    study(0,3.12,.34,1.67,.54,.05,0x8b4319);
    for(const x of [-.76,.76]) study(x,3.36,.38,.065,.07,.05,gold);
    halo(study,0,4,.28,2.5);


    // Newspaper stand with an illustrated travel issue, rolled supplement,
    // turquoise front rail and brass feet.
    const news = station('articles',-4.96,2.26,.13,2.62,2.34,1.65);
    news(0,.07,0,2.48,.19,1.67,bark);
    news(0,.26,0,2.51,.12,1.7,honey);
    news(0,.4,0,2.23,.24,1.43,teal);
    news(0,.5,-.59,2.13,1.44,.21,teal);
    const rack = (x,y,z,w,h,d,color) => news(x,y,z,w,h,d,color,0,-.24);
    for(let n=0;n<3;n++) {
        const y=1.68-n*.4,z=-.49+n*.37;
        rack(-.09,y-.4,z+.16,1.58,1.28,.13,0xcfb991);
        rack(-.09,y-.36,z+.22,1.53,1.26,.07,paper);
        rack(-.09,y+.61,z+.2,1.3,.135,.025,teal);
        for(let i=0;i<2;i++) rack(-.1,y+.485-i*.105,z+.24+i*.024,1.27,.044,.025,0x927c5c);
    }
    rack(-.31,.78,.89,.88,.48,.035,0x57badd);
    rack(-.2,.81,.935,.27,.27,.025,gold);
    for(let i=0;i<3;i++) rack(-.31,.72+i*.07,.96-i*.02,.88,.06,.05,0x21628c+i*0x0c180a);
    for(let i=0;i<5;i++) rack(.39,.765+i*.09,.84-i*.026,.32,.035,.04,0x6b705a);
    for (const side of [-1,1]) {
        for(let n=0;n<4;n++) news(1.04*side,.45,-.52+n*.355,.18,1.69-n*.34,.355,n%2?teal:0x0e8279);
        for(let z of [-.56,.61]) news(.99*side,.36,z,.23,.24,.24,0x105049);
        news(.99*side,.5,.69,.23,.51,.23,teal);
        news(.98*side,.65,.835,.15,.15,.08,gold);
    }
    news(0,.48,.78,2,.24,.18,teal);
    news(0,.72,.78,2,.066,.18,0x27ac9a);
    news(.88,.72,.34,.29,1.13,.28,0xd4532e,-.21);
    news(.975,1.68,.34,.32,.08,.31,white,-.21);
    news(.995,1.82,.34,.21,.055,.22,paper,-.21);
    for(const x of [-1.05,1.05]) news(x,.16,.86,.075,.08,.04,gold);

    const desk = station('notes',3.13,2.56,-.2,2.34,3.15,1.96);
    for (const x of [-1.22,1.22]) for(const z of [-.56,.56]) {
        desk(x,.05,z,.22,.96,.23,bark);
        desk(x,.07,z,.26,.16,.26,oak);
    }
    desk(0,.74,0,2.87,.2,1.49,bark);
    for(let n=-2;n<=2;n++) desk(0,.91,n*.33,3.15,.19,.323,n%2?oak:0xde8a3f);
    for(const x of [-1.38,1.38]) desk(x,.96,.84,.1,.09,.04,gold);
    // Work in book coordinates, with the cover tilted towards the reader.
    const slope = .49;
    function page(x,y,w,h,depth,color,lift=0,angle=0) {
        const t=y-.5;
        const posY=1.28+t*Math.sin(slope)+lift*Math.cos(slope);
        const posZ=.05-t*Math.cos(slope)+lift*Math.sin(slope);
        desk(x-.28,posY-h/2,posZ,w,h,depth,color,angle,slope-Math.PI/2);
    }
    page(0,.5,1.91,1.28,.105,0xb22521);
    for(const s of [-1,1]) {
        page(s*.452,.5,.87,1.17,.11,paper,.085);
        page(s*.452,.5,.85,1.14,.015,white,.15);
        for(let j=0;j<5;j++) page(.47*s,.16+j*.17,.57,.017,.01,0x9c8968,.166);
        for(const end of [0,1]) page(.86*s,end,.15,.18,.07,brass,.103);
    }
    for(let k=0;k<7;k++) page(0,.01+k*.16,.19,.066,.111,gold,.14);
    page(.51,.5,.103,.73,.099,0xffac19,.23,-.46);
    page(.691,.865,.11,.12,.11,0xe34e3b,.23,-.46);
    page(.327,.135,.063,.111,.07,bark,.23,-.46);
    page(.04,-.15,.11,.34,.07,0xbb231b,.094);
    desk(1.12,1.1,-.27,.57,.1,.52,brass);
    desk(1.12,1.2,-.27,.1,.98,.11,honey);
    desk(.96,2.08,-.27,.51,.095,.1,gold,.24);
    desk(.7,1.94,-.27,.52,.15,.45,brass,-.24);
    desk(.7,1.83,-.26,.36,.12,.38,ember,-.24);
    halo(desk,.69,1.87,-.08,1.14);
    desk(-.18,0,1.24,.56,.53,.44,bark);
    desk(-.18,.53,1.24,.76,.13,.64,honey);

    const sign = station('bookmarks',-2.3,4.14,-.1,3.36,2.2,.89);
    sign(0,.06,0,1.61,.17,1.17,bark);
    sign(0,.21,0,1.52,.13,1.1,0x709632);
    sign(0,.32,0,.41,2.91,.43,oak);
    for(let i=0;i<3;i++) {
        const dir=i%2?-1:1,y=.86+i*.78;
        sign(0,y+.13,-.03,.52,.28,.49,brass);
        sign(.07*dir,y,.28,1.77,.54,.16,i===0?honey:i===1?teal:0xe9871e);
        sign(.94*dir,y+.08,.28,.38,.38,.15,i===0?honey:i===1?teal:0xe9871e,Math.PI/4);
        sign(.07*dir,y,.27,1.79,.058,.19,bark);
        sign(-.66*dir,y+.21,.37,.12,.12,.07,gold);
    }
    for(const s of [-1,1]){
        sign(s*.68,.17,0,.89,.11,1.26,oak);
        sign(s*.68,.27,0,.86,.1,1.19,0x79912a);
        for(let j=0;j<9;j++){
            const x=s*(.37+(j%3)*.24), z=-.37+Math.floor(j/3)*.31;
            sign(x,.35,z,.23,.16,.31,0x649129);
            sign(x,.52+(j%3)*.05,z,.133,.14,.15,j%2?0xffecd4:0xffad91);
        }
    }
    sign(0,3.04,0,.54,.12,.55,gold);
    sign(0,3.15,0,.38,.21,.4,oak);
    for(let j=0;j<5;j++) {
        const x=-.6+j*.29,z=.31+Math.cos(j*2)*.13;
        sign(x,.34,z,.18,.23,.12,0x92b926,j*.1-.2);
        sign(x,.53,z,.16,.09,.15,j%2?white:gold);
    }


    // The messenger has its own perch and an independent picking volume.
    const bird = station('ai',.15,2.18,-.27,2.58,1.44,1.3);
    for(let i=0;i<14;i++){
        const a=i*Math.PI/7,x=1.79+Math.sin(a)*.85,z=.17+Math.cos(a)*.64;
        bird(x,.04,z,.36,.21,.26,0xb17f54);
        bird(x,.24,z,.32,.22+.025*(i%2),.28,i%2?0x87ac36:0x498523);
        bird(x,.49,z,.14,.16,.14,i%2?white:gold);
    }
    bird(0,.05,0,1.12,.56,1.08,bark);
    for(let i=0;i<10;i++) {
        const a=i*Math.PI/5;
        bird(Math.sin(a)*.53,.06,Math.cos(a)*.53,.31,.56,.32,i%2?oak:0x944a1d);
    }
    bird(0,.61,0,1.24,.093,1.21,honey);
    for(const x of [-.2,.2]) {
        bird(x,.71,0,.144,.26,.15,brass);
        bird(x,.71,.12,.235,.109,.4,gold);
    }
    bird(0,.925,0,.9,.78,.81,white);
    bird(0,1.66,.07,.94,.83,.86,white);
    bird(0,2.49,.07,.76,.075,.74,white);
    for(const s of [-1,1]) {
        bird(.243*s,2.07,.516,.136,.165,.09,ink);
        bird(.25*s,2.17,.565,.036,.04,.02,white);
        bird(.51*s,1.24,-.01,.32,.22,.67,paper,-.29*s);
        bird(.57*s,1.22,-.14,.26,.2,.56,white,-.29*s);
    }
    bird(0,1.925,.59,.31,.135,.28,0xff9420);
    bird(0,1.875,.572,.25,.06,.216,brass);
    bird(.065,1.07,.47,.13,.79,.08,oak,-.62);
    bird(-.22,.94,.57,.48,.36,.21,0x9b471e);
    bird(-.22,1.14,.68,.5,.15,.08,honey);
    bird(-.22,1.09,.74,.103,.12,.05,gold);
    bird(0,1.565,.035,1.08,.22,1.02,mint);
    bird(0,1.54,.035,1.035,.063,1.03,teal);
    bird(-.64,1.55,0,.37,.22,.33,teal,.12);
    bird(-.86,1.54,-.08,.23,.22,.35,mint,-.27);
    bird(.73,2.23,0,.25,.059,.05,ember);
    bird(.73,2.09,0,.055,.34,.04,ember);
    halo(bird,.73,2.27,.12,.78);

    const van = model();
    const cream=0xffe5b3, sage=0x62bc92;
    for (const x of [-1.48,1.51]) for(const z of [-.89,.89]) {
        van(x,.12,z,.77,.75,.36,ink);
        van(x,.145,z,.69,.69,.4,ink,Math.PI/4);
        van(x,.27,z,.42,.41,.45,brass);
        van(x,.33,z,.28,.28,.52,honey);
    }
    van(0,.51,0,4.42,.36,1.93,bark);
    van(0,.69,0,4.52,.95,2.06,sage);
    van(-.01,1.63,0,4.56,.13,2.08,cream);
    van(.18,1.76,0,4.11,.86,1.97,cream);
    van(.12,2.56,0,4.37,.18,2.14,cream);
    van(.12,2.74,0,4.12,.077,2,0xffedcc);
    van(-2.17,1.685,0,.22,.94,1.78,0x164958,-.34);
    for(const s of [-1,1]) {
        van(-2.17,1.63,.93*s,.14,1.09,.125,cream,-.34);
        van(-1.68,1.76,.99*s,.6,.71,.057,0x24605e);
        van(-1.72,2.22,1.026*s,.39,.045,.028,0x6aa58c);
        van(-2.27,.92,.69*s,.29,.35,.38,gold);
        van(-2.36,.97,.69*s,.15,.25,.26,ember);
        halo(van,-2.425,1.13,.69*s,1.12);
        van(-2.09,1.53,1.11*s,.21,.35,.2,cream);
    }
    van(-2.32,.53,0,.23,.18,2.11,cream);
    for(let i=0;i<4;i++) van(-2.29,.84+i*.134,0,.076,.065,.9,ink);
    van(-1.58,.88,1.037,.86,.61,.064,teal);
    for(let i=-3;i<=3;i++) van(-1.58+i*.108,.968,1.079,.032,.44,.033,ink);
    van(.58,.73,1.06,3.29,1.81,.18,brass);
    van(.58,.81,1.16,3.19,1.67,.1,0x324539);
    face('radio',van,.58,1.64,1.225,3.17,1.65);
    van(-2.124,1.168,1.084,.22,.18,.086,ember);
    halo(van,-2.11,1.25,1.18,.71);
    van(-2.192,.88,1.134,.108,.146,.046,0xe9951a);
    // Roof rack, records and folding aerial.
    van(.18,2.83,0,2.47,.12,1.45,oak);
    for(const z of [-.64,.64]) {
        van(.18,3.08,z,2.49,.084,.11,honey);
        for(const x of [-.99,1.33]) van(x,2.83,z,.11,.36,.12,brass);
    }
    for(let i=0;i<7;i++) van(-.79+i*.147,2.96,0,.115,.55+i%3*.07,1,[0xe44228,white,teal,gold,white,brass,mint][i],-.07);
    van(.79,2.94,.1,.77,.78,.13,ink);
    van(.79,2.98,.1,.7,.7,.14,ink,Math.PI/4);
    van(.79,3.2,.19,.24,.24,.07,0xf05d28);
    van(-1.64,2.81,0,.31,.11,.29,brass);
    van(-1.18,2.677,0,.054,1.49,.055,0xd4d2c2,-.67);
    van(-.724,3.944,0,.13,.139,.14,0xe7d4ae);

    // A visitor ledger on a sloped oak stand. The live counters sit on the pages.
    const fountain = model();
    for(let i=0;i<34;i++){
        const a=i*Math.PI/17;
        fountain(2.68*Math.sin(a),.07,1.72*Math.cos(a),.52,.19,.39,0xc2a58b,0,0,a);
    }
    fountain(0,.06,0,4.46,.24,2.54,bark);
    fountain(0,.31,0,4.12,.91,2.21,oak);
    for(let i=-4;i<=4;i++) fountain(i*.443,.35,1.12,.415,.85,.1,i%2?bark:brass);
    fountain(0,1.17,0,4.52,.18,2.58,honey);
    for(const s of [-1,1]){
        fountain(.89*s,1.18,.4,1.84,1.46,.21,bark,0,-.45);
        fountain(.85*s,1.29,.52,1.67,1.33,.18,paper,0,-.45);
        fountain(1.77*s,1.29,.54,.048,1.36,.22,gold,0,-.45);
        fountain(1.97*s,1.34,-.82,.21,1.25,.23,bark);
        fountain(1.97*s,2.56,-.82,.33,.09,.31,gold);
        fountain(1.97*s,2.66,-.82,.29,.42,.29,ember);
        fountain(1.97*s,2.96,-.82,.44,.08,.43,bark);
        fountain(1.97*s,3.04,-.82,.18,.12,.19,brass);
        halo(fountain,1.97*s,2.9,-.63,1.33);
    }
    // Side-mounted brass abacus and an ink pen.
    for(let i=0;i<4;i++){
        fountain(2.05,1.42+i*.16,.79,.66,.042,.06,bark);
        for(let j=0;j<3;j++) fountain(1.86+j*.15,1.38+i*.16,.84,.118,.119,.105,gold);
    }
    for(const x of [1.75,2.39]) fountain(x,1.32,.79,.084,.73,.14,honey);
    fountain(1.47,1.35,.98,.09,1.23,.12,brass,-.39,-.45);
    fountain(1.74,2.38,.74,.15,.2,.15,gold,-.39,-.45);
    fountain(0,1.25,.62,.06,1.31,.06,brass,0,-.45);
    plaque(fountain,-.21,.89,1.36,2.32,.63,'访客簿','Visitors');
    face('stats',fountain,-.02,1.96,.58,3.24,1.18);
    const bars=Array.from({length:7},(_,i)=>{
        const bar=model();
        fountain.group.add(bar.group);
        bar.group.position.set(1.47+i*.1,1.36,1);
        bar(0,0,0,.079,1,.09,gold);
        return bar.group;
    });
    function levels(values) {
        bars.forEach((bar,i)=>bar.scale.y=.05+.45*T.MathUtils.clamp(values[i]||0,0,1));
    }
    lightPool(fountain,0,1.31,6);
    lightPool(van,-2.03,.34,4);
    lightPool(news,-1.2,-.8,5);
    lightPool(desk,.55,.22,3.2);

    // Clock gantry. Both lighting modes use the same mortises and hangers.
    const rig=model();
    rig(0,-.11,0,2.04,.22,.32,oak);
    rig(0,.093,0,2.06,.041,.37,honey);
    rig(0,-.12,.16,2.01,.043,.049,bark);
    const poles=[-1,1].map(()=>{
        const b=model();
        b(0,0,0,.44,1,.42,bark);
        b(0,0,.22,.33,.995,.06,oak);
        b(-.15,0,.255,.032,.99,.05,honey);
        return b.group;
    });
    const joints=[-1,1].map(side=>{
        const b=model();
        b(0,-.157,0,.44,.34,.48,oak);
        b(0,.177,0,.48,.068,.5,honey);
        b(-.43*side,-.88,0,.13,1.04,.15,oak,-side*.79);
        b(0,-.061,.249,.1,.1,.05,brass);
        return b.group;
    });
    const clocks=[0,1,2].map(index=>{
        const clock=model();
        clock(0,-.58,0,2.04,1.18,.53,bark);
        clock(0,-.53,.28,1.98,1.07,.1,brass);
        clock(0,-.48,.34,1.89,.98,.09,dark);
        for(const side of [-1,1]){
            clock(side*.99,-.43,0,.16,.86,.68,oak);
            for(const y of [-.416,.415]){
                clock(side*.941,y-.126,.31,.24,.252,.16,brass,Math.PI/4);
                clock(side*.957,y-.049,.41,.106,.098,.08,gold,Math.PI/4);
            }
            clock(side*.097,.69,0,.052,.46,.11,gold);
        }
        clock(0,-.635,0,1.77,.115,.64,oak);
        clock(0,-.602,.339,1.72,.045,.05,honey);
        clock(0,.55,0,1.86,.12,.64,oak);
        clock(0,.66,0,1.61,.055,.63,honey);
        clock(0,.84,.21,.24,.32,.13,brass);
        clock(0,.89,.28,.106,.22,.06,gold);
        clock(0,.61,0,.35,.12,.42,brass);
        face('clock'+index,clock,0,0,.388,1.76,.92);
        return clock.group;
    });
    const signs = new Map();
    function signAt(key,x,y,z,w,h,cn,en,green){
        const b=landmarks.get(key).block;
        signs.set(key,plaque(b,x,y,z,w,h,cn,en,green));
    }
    signAt('books',0,7.19,1.1,2.08,.7,'图书馆','Library');
    const mount=landmarks.get('books').block;
    for(const s of [-1,1]){
        mount(1.2*s,5.49,1,.18,2.24,.23,bark);
        mount(1.2*s,7.7,1,.26,.14,.31,honey);
        mount(1.2*s,7.22,1.14,.11,.11,.07,brass);
        mount(.85*s,7.49,1,.078,.25,.09,gold);
    }
    mount(0,7.66,1,2.42,.09,.14,oak);
    signAt('study',0,3.39,.39,1.66,.73,'书房','Study');
    signAt('files',.24,4.68,2.58,2.47,.84,'文件仓库','File vault');
    signAt('tasks',0,3.16,.59,2.16,.74,'任务板','Tasks');
    signAt('tools',0,3.7,2.58,2.29,.81,'工具坊','Tools');
    signAt('articles',0,2.82,.04,2.16,.59,'文章架','Articles',true);
    signAt('bookmarks',-.11,1.91,.41,1.31,.59,'书签','Links');
    signAt('notes',0,.83,1.54,1.85,.55,'✎ 笔记本','Notes');
    signAt('ai',1.77,1.37,.25,1.85,.62,'✦ AI 助手','✦ AI',true);
    bird(1.77,0,.19,.139,1.42,.13,bark);
    // Short uprights keep the raised panels physically connected to their stalls.
    for(const side of [-1,1]){
        news(.84*side,1.87,.01,.095,.8,.12,bark);
        desk(.77*side,.66,1.19,.093,.12,.7,bark);
    }
    const topic=model();
    library.add(topic.group);
    signs.set('topics',plaque(topic,1.79,3.84,2.62,1.53,1.19,'专题','Topics',true));
    const obstacles = [
        {group:van.group,width:4.77,depth:2.28},
        {group:fountain.group,width:5.36,depth:3.21}
    ];
    let originalPose = true;
    function layout({distance, pitch, fov, w, h, aimY, shiftY}) {
        const aspect=w/h, span=distance*2*Math.tan(fov*Math.PI/360);
        const narrow=T.MathUtils.clamp((1.26-aspect)/.62,0,1);
        const blend=(a,b)=>T.MathUtils.lerp(a,b,narrow);
        const move=(key,x,z,s=1)=>{
            const group=landmarks.get(key).group;
            group.position.set(x,(group.userData.lift||0)*s,z);
            group.scale.setScalar(s);
        };
        move('books',blend(-9.02,-7.19),blend(-1.63,-1.95));
        move('files',blend(-5.55,-4.28),blend(-6.62,-7.93),blend(.85,.84));
        move('tools',blend(9.65,7.13),blend(-1.45,-1.88),blend(.91,.97));
        move('tasks',blend(5.53,3.86),blend(-4.26,-6.06),blend(.87,.93));
        move('articles',blend(-5.86,-4.28),blend(1.57,1.53),blend(.87,1.08));

        move('bookmarks',blend(-3.47,-3.45),blend(4.83,10.26),blend(.92,.99));
        move('notes',blend(4.29,3.92),blend(2.12,1.44),blend(.93,1.22));
        move('ai',blend(-.53,-.65),blend(-.31,.98),blend(.83,1.02));
        library.rotation.y=blend(.30,.39);
        study.group.rotation.y=library.rotation.y;
        landmarks.get('tools').group.rotation.y=blend(-.29,-.39);
        study.group.position.copy(library.localToWorld(new T.Vector3(0,0,2.28)));

        const tallPhone=T.MathUtils.clamp((h/w-1.71)/.4,0,1);
        const fore=blend(6.15,7.07+tallPhone*.92);
        van.group.position.set(blend(-7.81,-4.64),0,fore-blend(.18,2.16));
        van.group.scale.setScalar(blend(.806,.87));
        van.group.rotation.y=blend(.505,.18);
        fountain.group.position.set(blend(6.91,3.89),0,fore+.06);
        fountain.group.scale.setScalar(blend(.845,.91));
        fountain.group.rotation.y=blend(-.129,-.055);
        if(originalPose) {
            person.position.x=blend(.44,.04);
            person.position.z=blend(6.05,fore+.49);
        }
        const z=-9;
        const sin=Math.sin(pitch),cos=Math.cos(pitch);
        const above=.5 - Math.max(blend(.168,.229),101/h) - shiftY/h;
        const clockY=aimY+(z*sin+above*span*(1-z*cos/distance))/(cos+above*span*sin/distance);
        const unit=span*(1-(z*cos+(clockY-aimY)*sin)/distance);
        const maxWidth=unit*aspect;
        const scale=Math.min(maxWidth*blend(.043,.114),unit*.073);
        const spacing=blend(.132,.27)*maxWidth;
        const reach=blend(.243,.366)*maxWidth;
        const y=clockY+scale;
        rig.group.position.set(0,y,z);
        rig.group.scale.set(reach,scale,scale);
        clocks.forEach((clock,i)=>{
            clock.position.set((i-1)*spacing,clockY,z+.045*scale);
            clock.scale.setScalar(scale);
        });
        poles.forEach((pole,i)=>{
            const x=(i?1:-1)*reach;
            pole.position.set(x,0,z);
            pole.scale.set(scale*.63,y,scale*.63);
            joints[i].position.set(x,y,z);
            joints[i].scale.setScalar(scale);
        });
    }
    const frame=[rig.group,...poles,...joints];
    const handles=new Map(faces.map(({key,group})=>[group,key]));
    handles.set(topic.group,'topics');
    return {frame,clocks,faces,handles,signs,layout,levels,obstacles,walk(){originalPose=false}};
}
