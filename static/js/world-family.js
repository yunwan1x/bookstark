import * as T from '../vendor/three/0.185.1/three.module.min.js';

// The body and each swinging limb use the village's instanced voxel batches.
export function makeCharacter(model, role) {
    const dad=role==='dad', mom=role==='mom', girl=role==='girl', boy=role==='boy';
    const coat=dad?0xc24c1e:mom?0xffedce:girl?0xf16a88:0x397dd1;
    const hair=mom?0x69321a:0x42251c, skin=0xf1ac74, cream=0xffeac1;
    const body=model(), root=body.group, swings=[];
    root.name=role;
    root.userData.character=true;
    root.scale.setScalar(dad?1.06:mom?.98:girl?.79:.7);
    function limb(x,y,sign) {
        const part=model(x,y,0);
        part.group.userData.character=true;
        root.add(part.group);
        swings.push([part.group,sign]);
        return part;
    }
    body(0,.46,0,.56,.61,.42,coat);
    body(0,1.07,0,.64,.57,.56,skin);
    body(0,1.51,0,.71,.2,.64,hair);
    body(0,1.28,-.24,.68,.31,.21,hair);
    body(-.15,1.44,.3,.35,.1,.062,hair);
    body(0,1.18,.287,.12,.035,.025,0x994635);
    for(const s of [-1,1]){
        body(.31*s,1.32,0,.09,.23,.54,hair);
        body(.15*s,1.29,.285,.068,.09,.025,0x291e1a);
        body(.33*s,1.22,0,.08,.11,.14,skin);
        const leg=limb(.145*s,.47,s);
        leg(0,-.35,0,.24,.36,.28,boy?0x305899:0x293d56);
        leg(0,-.47,.04,.26,.16,.39,girl?cream:0x693a25);
        const arm=limb(.37*s,1,mom?0:-s);
        arm(0,-.38,0,.185,.39,.31,coat);
        arm(0,-.49,mom?.18:0,.17,.16,mom?.48:.24,skin);
        if(girl) body(.38*s,1.03,-.19,.18,.46,.23,hair);
        if(boy) body(.18*s,.76,.22,.09,.29,.04,0x194d91);
        if(dad) {
            body(.285*s,1.12,.253,.08,.19,.08,hair);
            arm(0,-.32,0,.19,.08,.32,0x892e19);
        }
    }
    if(dad || girl){
        const pack=dad?0x116f70:cream;
        body(0,.55,-.31,.53,.46,.25,pack);
        body(0,.78,-.33,.55,.16,.3,dad?0x278f86:0xe7b474);
        body(0,.72,-.49,.1,.14,.05,0xffb43a);
        for(const s of [-1,1]) body(s*.21,.69,0,.08,.39,.47,pack);
    }
    if(dad){
        body(0,1.07,.24,.58,.105,.13,hair);
        body(0,1.68,-.04,.54,.1,.48,hair);
        for(const s of [-1,1]){
            body(0,.77+s*.13,.213,.55,.066,.018,0x8d3018);
            body(.14*s,.47,.22,.05,.6,.025,0xe78b38);
        }
        body(0,.47,.23,.18,.6,.03,cream);
    } else if(mom){
        body(0,1.62,-.23,.42,.34,.41,hair);
        body(0,.29,0,.68,.42,.54,0x32886a);
        body(0,.17,0,.76,.2,.58,0x236750);
        [0x953420,0xffb840,0x206081].forEach((color,i)=>body(0,.57+.12*i,.365,.64,.11,.32,color));
    } else if(girl){
        body(0,.97,0,.65,.14,.54,0xbc375d);
        body(.32,.46,.19,.29,.36,.09,0x2a80c3);
    } else {
        body(0,1.52,0,.75,.24,.7,0xffac17);
        body(0,1.5,.36,.72,.07,.32,0xffc32a);
        body(0,.46,.21,.55,.35,.04,0x194d91);
        body(-.49,.32,0,.29,.3,.51,0xc73718);
        body(-.49,.46,0,.3,.04,.52,0xffac37);
    }
    let phase=0;
    function stride(distance){
        phase=distance?phase+distance*4.5/root.scale.x:0;
        for(const [joint,sign] of swings) joint.rotation.x=sign*.49*Math.sin(phase);
        return .065*Math.abs(Math.sin(phase))*root.scale.x;
    }
    return {group:root,stride};
}

// Keep the last few steps in building coordinates. The plaza halls change
// scale during a camera transition, and the home facades move on phones.
export function createResidents(residents, landmarks, square, walk, groundHeight, father, random=Math.random) {
    const rooms=[];
    for(const [key,side,door] of [['books',-.53,1.63],['files',0,.88],['tools',.91,1.96]]){
        const {group}=landmarks.get(key);
        rooms.push({group,side,door,steps:group.userData.steps});
    }
    for(const [group,key] of square.entrances){
        if(key!=='tools') rooms.push({group,side:0,door:.96,plaza:true,
            steps:{front:2.66,tread:.23,count:3,bottom:.08,rise:.16}});
    }
    const shadowGeo=new T.CircleGeometry(.46,12);
    const shade=new T.MeshBasicMaterial({color:0x442710,transparent:true,opacity:.26,depthWrite:false});
    const people=residents.map(({group,stride},i)=>{
        const shadow=new T.Mesh(shadowGeo,shade);
        shadow.rotation.x=-Math.PI/2;
        shadow.scale.setScalar(group.scale.x);
        group.parent.add(shadow);
        return {group,stride,shadow,state:'idle',wait:.65+i*.78,path:[],speed:[1.85,2.32,2.62][i]};
    });
    const walkers=[father,...people.map(a=>a.group)];
    function approach(room,z=room.steps.front+.58){
        const side=room.side*T.MathUtils.smoothstep(z,room.door,room.steps.front);
        return room.group.localToWorld(new T.Vector3(side,0,z));
    }
    function plan(actor){
        const end=approach(actor.room).setY(.07);
        const start=actor.group.position;
        // A fresh intermediate stop changes the actual streets taken, even
        // when a resident visits the same pair of buildings again.
        if(random()<.7){
            const court=start.z<-12 && end.z<-12;
            const via=new T.Vector3((random()-.5)*(court?9:5),.07,court?-17-random()*3:2.9+random()*2.5);
            const first=walk(start,via);
            actor.path=first.concat(walk(first.at(-1)||start,end));
        } else actor.path=walk(start,end);
        actor.path.push(end);
    }
    function depart(actor,plaza){
        const free=rooms.filter(r=>r!==actor.last && !people.some(p=>p.room===r));
        const nearby=free.filter(r=>!!r.plaza===plaza);
        const choices=nearby.length && random()<.8?nearby:free;
        actor.room=choices[Math.floor(random()*choices.length)];
        actor.state='walk';
        actor.pace=actor.speed*(.87+.27*random());
        plan(actor);
    }
    let aspect;
    function layout(ratio){
        const narrow=T.MathUtils.clamp((1.26-ratio)/.62,0,1);
        const starts=[[-2.13+1.57*narrow,2.78+.73*narrow,.56],
            [-5.58+4.16*narrow,3.21+3.24*narrow,.94],[3.08-1.4*narrow,4.57,-.85]];
        for(const [i,a] of people.entries()){
            if(aspect===undefined || (a.state==='idle' && !a.last)){
                const [x,z,yaw]=starts[i];
                a.group.position.set(x,.07,z);
                a.group.rotation.y=yaw;
            } else if(narrow!==aspect && a.state==='walk') plan(a);
            else if(narrow!==aspect && a.state==='idle') a.group.position.copy(approach(a.last));
        }
        aspect=narrow;
    }
    const delta=new T.Vector3();
    function tick(dt,visible,plaza){
        for(const a of people){
            const {group,shadow}=a, p=group.position;
            if(!visible){ group.visible=shadow.visible=false; continue; }
            let distance=0, floor=groundHeight(p);
            if(a.state==='idle' && (a.wait-=dt)<=0) depart(a,plaza);
            if(a.state==='inside' && (a.wait-=dt)<=0) a.state='exit';
            if(a.state==='walk'){
                // Re-plan locally when approaching another walker. Keep the
                // existing route if going around would strand us at a wall.
                a.retry=Math.max(0,(a.retry||0)-dt);
                if(!a.retry && a.path.length>2){
                    const ahead=a.path[1];
                    const other=walkers.find(b=>b!==group && b.visible &&
                        Math.hypot(b.position.x-ahead.x,b.position.z-ahead.z)<.92);
                    if(other){
                        const end=a.path.at(-1);
                        const detour=walk(p,end,other.position);
                        if(detour.length && detour.at(-1).distanceTo(end)<.5) a.path=[...detour,end];
                        a.retry=.65;
                    }
                }
                let budget=a.pace*dt;
                while(a.path.length && budget>0){
                    delta.subVectors(a.path[0],p).setY(0);
                    const length=delta.length(), step=Math.min(length,budget);
                    if(length>0){
                        const yaw=Math.atan2(delta.x,delta.z)-group.rotation.y;
                        group.rotation.y+=Math.atan2(Math.sin(yaw),Math.cos(yaw))*Math.min(1,dt*10);
                        p.addScaledVector(delta,step/length);
                    }
                    distance+=step;
                    budget-=step;
                    if(length<=step) a.path.shift();
                }
                floor=groundHeight(p);
                if(!a.path.length){
                    a.state='enter';
                    a.z=a.room.steps.front+.58;
                }
            } else if(a.state==='enter' || a.state==='exit'){
                const {steps,door,group:building}=a.room;
                const entering=a.state==='enter', outside=steps.front+.58;
                const old=a.z;
                a.z=T.MathUtils.clamp(old+(entering?-1:1)*dt*a.pace*.78,door,outside);
                distance=Math.abs(a.z-old);
                p.copy(approach(a.room,a.z));
                group.rotation.y=building.rotation.y+(entering?Math.PI:0);
                const n=T.MathUtils.clamp(Math.ceil((steps.front-a.z)/steps.tread),0,steps.count);
                floor=Math.max(.07,building.position.y+building.scale.y*(steps.bottom+n*steps.rise));
                if(entering && a.z===door){
                    a.state='inside';
                    a.wait=1.4+random()*4;
                } else if(!entering && a.z===outside){
                    a.state='idle';
                    a.last=a.room;
                    a.room=null;
                    a.wait=.4+random()*1.8;
                }
            }
            group.visible=shadow.visible=a.state!=='inside';
            p.y=floor+.004+a.stride(distance);
            shadow.position.set(p.x,floor+.003,p.z);
        }
    }
    return {layout,tick,shadows:people.map(a=>a.shadow)};
}
