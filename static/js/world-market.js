import * as T from '../vendor/three/0.185.1/three.module.min.js';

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
    landmarks.get('study').anchor = new T.Vector3(0,3.39,.4);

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
        for(let n=0;n<4;n++) news(1.04*side,.45,-.52+n*.355,.18,1.69-n*.34,.37,n%2?teal:0x0e8279);
        for(let z of [-.56,.61]) news(.99*side,.36,z,.23,.24,.24,0x105049);
        news(.99*side,.5,.69,.23,.51,.23,teal);
        news(.98*side,.65,.835,.15,.15,.08,gold);
    }
    news(0,.48,.78,2,.24,.18,teal);
    news(0,.71,.78,2,.066,.18,0x27ac9a);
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
        sign(.07*dir,y,.27,1.77,.058,.19,bark);
        sign(-.66*dir,y+.21,.37,.12,.12,.07,gold);
    }
    sign(0,3.04,0,.54,.12,.55,gold);
    sign(0,3.15,0,.38,.21,.4,oak);
    for(let j=0;j<5;j++) {
        const x=-.6+j*.29,z=.31+Math.cos(j*2)*.13;
        sign(x,.34,z,.18,.23,.12,0x92b926,j*.1-.2);
        sign(x,.53,z,.16,.09,.15,j%2?white:gold);
    }
    landmarks.get('bookmarks').anchor = new T.Vector3(-.11,1.91,.4);

    // The messenger has its own perch and an independent picking volume.
    const bird = station('ai',.15,2.18,-.27,2.58,1.44,1.3);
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
    bird(-.22,1.14,.68,.48,.15,.08,honey);
    bird(-.22,1.09,.74,.103,.12,.05,gold);
    bird(0,1.565,.035,1.08,.22,1.02,mint);
    bird(0,1.54,.035,1.035,.063,1.03,teal);
    bird(-.64,1.55,0,.37,.22,.33,teal,.12);
    bird(-.86,1.54,-.08,.23,.22,.35,mint,-.27);
    bird(.73,2.23,0,.25,.059,.05,ember);
    bird(.73,2.09,0,.055,.34,.05,ember);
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
    van(-.01,1.63,0,4.54,.13,2.08,cream);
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

    // Stepped octagonal fountain, brass visitor odometer and seven translucent
    // water jets. The columns are driven by the same seven days as the plaque.
    const fountain = model(), water = 0x17bfce;
    for (const side of [-1,1]) {
        for (const z of [-.88,.88]) {
            fountain(side*2,.09,z,.78,.83,.83,0xb59770);
            fountain(side*2,.85,z,.87,.14,.89,0xffd89a);
            fountain(side*2,.94,z,.33,.16,.33,brass);
            fountain(side*2,1.09,z,.18,.15,.18,gold);
        }
        fountain(side*2.29,.08,0,.72,.73,1.53,0x967e62);
        fountain(side*2.31,.76,0,.78,.16,1.61,0xeec993);
        fountain(side*1.86,.3,1.42,.17,.32,.12,gold);
    }
    fountain(0,.06,0,4.18,.22,2.97,0x95785a);
    fountain(0,.23,0,4.02,.64,2.82,0xb39773);
    fountain(0,.84,0,4.19,.18,2.95,cream);
    fountain(0,.94,0,3.89,.15,2.42,0x069a9e);
    fountain(0,.97,0,4.37,.12,1.7,0x08929b);
    for(const side of [-1,1]) {
        fountain(2.28*side,.92,0,.49,.22,1.89,cream);
        fountain(2.05*side,1.08,.88,.25,.19,.24,honey);
        fountain(2.05*side,1.26,.88,.15,.075,.144,gold);
    }
    for(let i=0;i<33;i++) {
        const x=Math.cos(i*1.42)*1.83, z=Math.sin(i*12.31);
        fountain(x,1.102,z,.049+i%5*.044,.024,.047,i%3?0x46d7d7:0xa4fffa);
    }
    fountain(0,.14,1.45,3.84,1.37,.21,brass);
    fountain(0,.21,1.56,3.68,1.23,.03,dark);
    for(const s of [-1,1]) {
        fountain(1.87*s,.19,1.59,.085,1.28,.06,honey);
        fountain(1.97*s,.67,1.52,.28,.31,.2,brass,Math.PI/4);
        fountain(1.97*s,.75,1.63,.16,.16,.14,gold,Math.PI/4);
    }
    face('stats',fountain,0,.825,1.59,3.61,1.26);
    const jets = Array.from({length:7},(_,index)=>{
        const jet=model();
        fountain.group.add(jet.group);
        jet.group.position.set((index-3)*.52,1.09,-.26+Math.abs(index-3)*.11);
        jet(0,0,0,.24,1,.24,water);
        jet(0,0,0,.125,1,.252,0x43cfd1);
        jet(-.06,0,.13,.027,.985,.018,0xe0fffa);
        jet(0,.97,0,.24,.046,.24,0xaffffa);
        halo(jet,0,.9,.18,.72,true);
        fountain((index-3)*.52,1.09,-.26+Math.abs(index-3)*.11,.41,.065,.41,0xa4fffa);
        return jet.group;
    });
    function levels(values) {
        for(const [i,jet] of jets.entries()) jet.scale.y=.13+Math.max(0,Math.min(1,Number(values?.[i])||0))*1.69;
    }
    lightPool(fountain,0,1.31,7,true);
    lightPool(van,-2.03,.34,4);
    lightPool(news,-1.2,-.8,5);
    lightPool(desk,.55,.22,3.2);

    // All lanterns hang from one cable. Two separate poles keep the line's
    // endpoints grounded while the spacing adapts to the center camera.
    const rig = model();
    const poles = [-1,1].map(side=>{
        const post=model();
        post(0,0,0,.48,1,.5,bark);
        post(0,0,.26,.28,1,.072,oak);
        post(0,.886,0,.55,.024,.59,brass);
        post(0,.959,0,.59,.012,.59,honey);
        post(0,.97,0,.61,.03,.61,0x924b1c);
        post(-.33*side,.876,.02,.28,.072,.39,brass);
        return post.group;
    });
    const sag = t => .47*t*t;
    const cable = (x,y,z,w,h,d,c,angle=0)=>rig(x,y-h/2,z,w,h,d,c,angle);
    for(let i=0;i<64;i++) {
        const x=(i-31.5)/32;
        cable(x,sag(x),0,.032,.043,.062,ink,Math.atan(x*.94));
    }
    for(let i=-7;i<=7;i++) {
        if([0,3,4,5].includes(Math.abs(i))) continue;
        const t=i/8;
        cable(t,sag(t)-.06,0,.007,.16,.058,brass);
        cable(t,sag(t)-.17,0,.016,.117,.12,ember);
    }
    const bulbs = [-7,-6,-2,-1,1,2,6,7].map(i=>{
        const holder=new T.Group();
        rig.group.add(holder);
        const t=i/8;
        holder.position.set(t,sag(t)-.17,.094);
        halo({group:holder},0,0,0,.63);
        return holder;
    });
    const globes = [-1,1].map(()=>{
        const gear=model();
        for (let i=0;i<3;i++) gear(0,-.36,.05,.72,.72,.35,brass,i*Math.PI/6);
        for (let i=0;i<3;i++) gear(0,-.26,.25,.52,.52,.09,dark,i*Math.PI/6);
        for (let i=0;i<3;i++) gear(0,-.055,.33,.58,.11,.08,honey,i*Math.PI/3);
        gear(0,-.1,.39,.21,.2,.09,gold);
        return gear.group;
    });
    const clocks = [0,1,2].map(index=>{
        const clock = model();
        clock(0,-.56,0,1.78,1.19,.83,0x753a1b);
        clock(0,-.46,.47,1.65,1,.16,gold);
        clock(0,-.415,.57,1.56,.91,.08,dark);
        for(const side of [-1,1]) {
            clock(.88*side,-.45,0,.16,.98,1.03,ember);
            clock(.942*side,-.55,.49,.064,1.13,.064,brass);
            halo(clock,.9*side,-.05,.515,.82);
            clock(side*.15,.85,0,.077,.35,.079,gold);
        }
        clock(0,1.135,0,.33,.067,.083,brass);
        clock(0,-.63,0,1.98,.16,1.19,brass);
        clock(0,-.714,0,1.63,.092,1.02,gold);
        clock(0,-.79,0,1.48,.09,.97,ember);
        clock(0,.51,0,2.02,.144,1.26,honey);
        for(let i=0;i<3;i++) clock(0,.65+i*.116,0,1.71-i*.38,.118,1.16-i*.19,i===2?honey:0xb66c33);
        clock(0,.97,0,.5,.11,.56,brass);
        face('clock'+index,clock,0,.035,.63,1.56,.9);
        return clock.group;
    });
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
            group.position.set(x,0,z);
            group.scale.setScalar(s);
        };
        move('books',blend(-8.7,-7.71),blend(-.85,-3.27));
        move('files',blend(-3.98,-2.93),-8.35);
        move('tools',blend(8.25,7.61),blend(.31,-2.79));
        move('tasks',blend(3.54,3.26),blend(-3.8,-5.84));
        move('articles',blend(-4.57,-5.92),blend(1.97,2.49),blend(.984,1.24));
        landmarks.get('articles').anchor=narrow>.45 ? new T.Vector3(.09,2.53,.76) : null;
        move('bookmarks',blend(-2.27,-2.89),blend(4.14,3.73),blend(1,.99));
        move('notes',blend(3.13,5.69),blend(2.56,2.88),blend(1,1.22));
        move('ai',blend(.06,.21),blend(1.67,1.94),blend(1.06,1.28));
        study.group.position.copy(library.localToWorld(new T.Vector3(0,0,2.28)));

        const tallPhone=T.MathUtils.clamp((h/w-1.71)/.4,0,1);
        const fore=blend(5.38,8.87+tallPhone*1.48);
        van.group.position.set(blend(-6.66,-4.36),0,fore);
        van.group.scale.setScalar(blend(.84,1.21));
        van.group.rotation.y=blend(.47,.14);
        fountain.group.position.set(blend(6.29,4.16),0,fore-.28);
        fountain.group.scale.setScalar(blend(.822,1.14));
        fountain.group.rotation.y=blend(-.217,-.055);
        if(originalPose) {
            person.position.x=blend(.96,.07);
            person.position.z=blend(4.99,fore+.4);
        }
        const z=-5.8;
        const sin=Math.sin(pitch),cos=Math.cos(pitch);
        const above=.5 - Math.max(blend(.19,.211),91/h) - shiftY/h;
        const clockY=aimY+(z*sin+above*span*(1-z*cos/distance))/(cos+above*span*sin/distance);
        const unit=span*(1-(z*cos+(clockY-aimY)*sin)/distance);
        const maxWidth=Math.min(unit*aspect,26);
        const scale=Math.min(maxWidth*blend(.042,.099),unit*.102);
        const spacing=blend(.15,.281)*maxWidth;
        const reach=Math.max(spacing*1.23,blend(.343,.374)*maxWidth);
        const y=clockY+1.18*scale;
        rig.group.position.set(0,y,z);
        rig.group.scale.set(reach,1.08*scale,scale);
        for(const bulb of bulbs) bulb.scale.set(scale/reach,1,1);
        for(let i=0;i<3;i++) {
            const x=(i-1)*spacing;
            clocks[i].position.set(x,clockY+sag(x/reach)*rig.group.scale.y,z);
            clocks[i].scale.setScalar(scale);
        }
        for(let i=0;i<2;i++) {
            const x=(i?1:-1)*reach,py=y+sag(1)*rig.group.scale.y;
            poles[i].position.set(x,0,z);
            poles[i].scale.y=py*1.083;
            globes[i].position.set(x,py,z+.43);
            globes[i].scale.setScalar(scale);
        }
    }
    const handles=new Map(faces.map(({key,group})=>[group,key]));
    for(const jet of jets) handles.set(jet,'stats');
    return {faces,handles,layout,levels,obstacles,walk(){originalPose=false}};
}
