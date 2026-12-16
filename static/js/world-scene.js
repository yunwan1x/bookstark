import * as T from '../vendor/three/0.185.1/three.module.min.js';
import {buildVillage} from './world-models.js';

const clamp = T.MathUtils.clamp;
const ground = new T.Plane(new T.Vector3(0, 1, 0), -.07);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

// Find a route on the square rather than walking through the bookcases. If the
// visitor taps beyond the square, go as close as the walkable area permits.
function walkTo(start, point, landmarks) {
    const from = new T.Vector3(Math.round(start.x*2)/2, .07, Math.round(start.z*2)/2);
    const queue = [from], parent = new Map(), seen = new Set();
    const local = new T.Vector3();
    let closest = from;
    for (const cell of queue) {
        if (cell.distanceToSquared(point) < closest.distanceToSquared(point)) closest = cell;
        if (closest.distanceTo(point) < .36) break;
        for (const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]) {
            const x = cell.x + dx/2, z = cell.z + dz/2, id = x * 100 + z;
            if (Math.abs(x)>10.5 || z < -8 || z > 11.4 || seen.has(id)) continue;
            seen.add(id);
            if (z<=-5 && x<-6) continue;
            const next = new T.Vector3(x,.07,z);
            const blocked = landmarks.some(({group,width,depth}) => {
                group.worldToLocal(local.copy(next));
                return Math.abs(local.x) < width/2 + .34 && Math.abs(local.z) < depth/2 + .45;
            });
            if (!blocked) {
                parent.set(next, cell);
                queue.push(next);
            }
        }
    }
    const route = [];
    for (let cell = closest; cell !== from; cell = parent.get(cell)) route.unshift(cell);
    return route;
}

// Flat glyphs on physical surfaces stay legible at an angle. Only the few
// visible labels have a texture or action; the accessible list remains complete.
function labelMesh([x,y,z,w,h,angle=0],item) {
    const surface = document.createElement('canvas');
    const width = surface.width = 512, height = surface.height = Math.round(width*h/w);
    const ctx = surface.getContext('2d');
    const task = item.done !== undefined;
    ctx.fillStyle = item.done || item.active ? '#17634d' : task ? '#ffedb9' : '#533018';
    ctx.fillRect(0,0,width,height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = task && !item.done ? '#543010' : '#fff4ce';
    if (task) {
        ctx.font = 'bold 128px sans-serif';
        ctx.fillText(item.done?'✓':'□',width/2,166);
    }
    // Shrink short labels to fit before truncating genuinely long titles.
    ctx.font = 'bold 90px sans-serif';
    const size = task ? 112 : clamp(Math.floor(90*(width-40)/ctx.measureText(item.text.slice(0,80)).width),60,Math.min(90,Math.round(height*.6)));
    ctx.font = `bold ${size}px sans-serif`;
    const chars = Array.from(item.text.slice(0,80));
    const lines = task?3:1;
    for (let n=0;n<lines && chars.length;n++) {
        let line = '';
        while (chars.length && ctx.measureText(line+chars[0]).width < width-40) line += chars.shift();
        if (chars.length && n === lines-1) line = Array.from(line).slice(0,-1).join('')+'…';
        ctx.fillText(line,width/2,task?305+n*135:height/2);
    }
    const map = new T.CanvasTexture(surface);
    map.colorSpace = T.SRGBColorSpace;
    const label = new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}));
    label.position.set(x,y,z);
    label.rotation.z = angle;
    label.userData.run = item.run;
    return label;
}

export function initScene({canvas, pins, panel, enter, instruments, onLoss, onRestore}) {
    const gl = canvas.getContext('webgl2', {antialias: true, alpha: false});
    if (!gl) throw new Error('WebGL 2');
    const renderer = new T.WebGLRenderer({canvas, context: gl, antialias: true});
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(40, 1, .25, 180);
    const sky = document.createElement('canvas');
    const ctx = sky.getContext('2d');
    function paintSky(aspect) {
        sky.width=1024;
        sky.height=Math.round(1024/clamp(aspect,.44,2.8));
        const grad=ctx.createLinearGradient(0,0,0,sky.height*.45);
        grad.addColorStop(0,'#091a5c');
        grad.addColorStop(.41,'#1d48ad');
        grad.addColorStop(1,'#708ce7');
        ctx.fillStyle=grad;
        ctx.fillRect(0,0,sky.width,sky.height);
        ctx.fillStyle='#ffeeb8';
        for(let i=1;i<=191;i++){
            ctx.fillRect((i*497.1)%1024,(i*i*137.12)%(sky.height*.32),i%4*.49,1.56);
        }
        const x=sky.width*(aspect<1?.69:.733),y=sky.height*(aspect<1?.104:.069);
        const r=Math.min(sky.width*.038,sky.height*.024);
        ctx.save();
        ctx.beginPath();
        ctx.arc(x,y,r,-Math.PI/3,Math.PI*.93);
        ctx.arc(x-.42*r,y-.4*r,r,Math.PI*.805,-.155*Math.PI,true);
        ctx.closePath();
        ctx.shadowColor='#ffdc8d';
        ctx.shadowBlur=r;
        ctx.fill();
        ctx.restore();
        if(scene.background) scene.background.dispose();
        scene.background=new T.CanvasTexture(sky);
        scene.background.colorSpace=T.SRGBColorSpace;
    }
    scene.fog = new T.Fog(0x204b84, 30, 77);
    scene.add(new T.HemisphereLight(0xc5d5ff, 0xffb587, 1.52));
    const sun = new T.DirectionalLight(0xffdfae, 2.56);
    sun.position.set(15,13,17);
    sun.castShadow = true;
    const shadowSize = Math.min(renderer.capabilities.maxTextureSize, innerWidth < 700 ? 1024 : 2048);
    sun.shadow.mapSize.set(shadowSize,shadowSize);
    Object.assign(sun.shadow.camera, {left:-18, right:18, bottom:-18, top:18, near:1, far:65});
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -.00026;
    sun.shadow.normalBias = .025;
    scene.add(sun);
    // Static scenery: compute the shadow atlas once, not once per pointer move.
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    const {landmarks,person,market} = buildVillage(scene);
    const places = [...landmarks.values(), ...market.obstacles];
    const pickups = [...market.handles,...Array.from(landmarks,([key,{group}])=>[group,key])]
        .map(([group,key])=>({key,mesh:group.children.find(child=>child.name==='blocks')}));
    const labels = [];
    const study=landmarks.get('study');
    // The window remains a route to the study when browsing the library.
    const upstairs=labelMesh([0,3.38,.416,1.41,.48],{
        text:document.documentElement.lang.startsWith('en')?'Study':'书房',
        run:()=>enter('study')
    });
    study.group.add(upstairs);
    upstairs.visible=false;
    function setItems(items) {
        for (const old of labels) {
            old.removeFromParent();
            old.geometry.dispose();
            old.material.map.dispose();
            old.material.dispose();
        }
        labels.length = 0;
        const location = landmarks.get(place);
        if (!location) return;
        for (const [i,face] of location.faces.entries()) {
            if (!items[i]) break;
            const label = labelMesh(face,items[i]);
            location.group.add(label);
            labels.push(label);
        }
        invalidate();
    }
    const shadow = new T.Mesh(new T.CircleGeometry(.49, 12), new T.MeshBasicMaterial({color:0x442710, transparent:true, opacity:.28}));
    shadow.rotation.x = -Math.PI/2;
    scene.add(shadow);
    const destination = new T.Mesh(new T.RingGeometry(.29,.46,4), new T.MeshBasicMaterial({color:0x64ffd4}));
    destination.rotation.x = -Math.PI/2;
    scene.add(destination);
    const ray = new T.Raycaster(), cursor = new T.Vector2();
    const aim = new T.Vector3();
    const target = new T.Vector3();
    const view = {}, state = {};
    let place = '', hover = '', frame = 0, animation, lost = false, route = [], lastTime;
    const pointers = new Map();
    if(instruments) {
        market.levels(instruments.heights());
        instruments.onHeightsChange=()=>{market.levels(instruments.heights());invalidate();};
    }
    let saved;
    function overview(w,h) {
        const aspect=w/h;
        const k=clamp((1.26-aspect)/.62,0,1);
        const distance=T.MathUtils.lerp(22.3,30.5,k);
        const pitch=T.MathUtils.lerp(.254,.493,k);
        const fov=Math.atan(Math.max(h<650?17:15.1, T.MathUtils.lerp(24.8,20.6,k)/aspect)/2/distance)*360/Math.PI;
        // Reserve the phone's secondary toolbar before placing the front row.
        const shiftY=k*clamp(184-h*.254,0,43);
        return {yaw:0,pitch,distance,fov,reach:16,shiftX:0,shiftY};
    }
    function resize() {
        const w = canvas.clientWidth, h = canvas.clientHeight;
        if (!w || !h) return;
        renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8, Math.sqrt(2300000/(w*h))));
        renderer.setSize(w,h,false);
        camera.aspect = w/h;
        paintSky(w/h);
        market.layout({...overview(w,h),aimY:3,w,h});
        renderer.shadowMap.needsUpdate=true;
        saved=null;
        fit(false);
    }
    function fit(animate) {
        const w = canvas.clientWidth, h = canvas.clientHeight;
        if (!w || !h) return;
        const focus = landmarks.get(place);
        if(place==='study'){
            target.copy(focus.group.position).setY(3.75);
            Object.assign(view,{yaw:focus.group.rotation.y,pitch:.11,distance:2.8,fov:40,reach:2.38,shiftX:0,shiftY:0});
        } else if(place==='ai'){
            target.copy(focus.group.position).setY(1.56);
            Object.assign(view,{yaw:focus.group.rotation.y,pitch:.16,distance:4,fov:45,reach:3.5,shiftX:0,shiftY:0});
        } else if (focus && panel.clientWidth && panel.clientHeight) {
            const rect = panel.getBoundingClientRect();
            const bottomSheet = rect.width > w * .85;
            const availableWidth = bottomSheet ? w : rect.left;
            const availableHeight = bottomSheet ? rect.top : h;
            const height = Math.max(focus.height*1.37 + focus.depth*.39, (focus.width*1.55 + .9)*availableHeight/availableWidth);
            target.copy(focus.group.position);
            target.y = focus.height * .5;
            Object.assign(view, {yaw:place === 'notes' ? 0 : focus.group.rotation.y+.12, pitch:.23, distance:height*1.39,
                reach:2.38+focus.depth*.43, fov:2*Math.atan(h/availableHeight*.364)*180/Math.PI,
                shiftX:(w-availableWidth)/2, shiftY:(h-availableHeight-55)/2});
        } else {
            target.set(0,3,0);
            Object.assign(view,saved || overview(w,h));
        }
        if (animate && !reducedMotion.matches && state.distance) {
            animation = {start:performance.now(), pose:{...state}, origin:aim.clone()};
        } else {
            animation = null;
            aim.copy(target);
            Object.assign(state,view);
        }
        invalidate();
    }
    function invalidate() {
        if (!frame && !lost && place !== 'tools') frame = requestAnimationFrame(render);
    }
    const projected = new T.Vector3();
    const pinOrder=['study','bookmarks','ai','books','files','tools','tasks','articles','notes'];
    const occupied=[];
    function updateDisplays(w,h) {
        occupied.length=0;
        if(!instruments) return;
        const point=new T.Vector3(),origin=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3();
        function project(target,group,center,dx,dy) {
            point.copy(center);
            point.x+=dx; point.y+=dy;
            point.applyMatrix4(group.matrixWorld).project(camera);
            target.set((point.x+1)*w/2,(1-point.y)*h/2,point.z);
        }
        for (const display of market.faces) {
            const {group,center,key}=display;
            project(origin,group,center,0,0);
            project(right,group,center,display.w/2,0);
            project(up,group,center,0,display.h/2);
            const dx=right.x-origin.x,dy=right.y-origin.y;
            const angle=Math.atan2(dy,dx);
            const width=2*Math.hypot(dx,dy), height=2*Math.abs(up.y-origin.y);
            const visible=!place && Math.abs(angle)<.65 && width>height*.94 &&
                Math.abs(origin.z)<1 && origin.x>0 && origin.x<w && origin.y>58 && origin.y<h-55;
            if(visible) occupied.push({x:origin.x,y:origin.y,hw:width/2,hh:height/2});
            instruments.project(key,origin.x,origin.y,width,height,visible,angle);
        }
    }
    function updatePins(w,h) {
        // Batch all DOM reads ahead of writes. Keep the point of interaction
        // on the window/arrow, and move ordinary labels to the nearest free row.
        const visible=[];
        for(const key of pinOrder) {
            const pin=pins.get(key);
            if(!pin) continue;
            const {group,height,anchor}=landmarks.get(key);
            if(anchor) projected.copy(anchor);
            else projected.set(0,height+.14,0);
            projected.applyMatrix4(group.matrixWorld).project(camera);
            const x=Math.round((projected.x+1)*w/2), y=Math.round((1-projected.y)*h/2);
            pin.hidden=Math.abs(projected.z)>1 || x<0 || x>w || y<69 || y>h-58;
            if(!pin.hidden) visible.push({key,pin,x,y,anchor});
        }
        for(const entry of visible){
            entry.hh=entry.pin.offsetHeight/2;
            entry.hw=entry.pin.offsetWidth/2;
        }
        for(const {key,pin,x,y,anchor,hh,hw} of visible){
            const left=clamp(x,hw+3,w-hw-3);
            const center=y-(anchor?0:hh);
            const blocked=cy=>cy-hh<57 || cy+hh>h-62 ||
                occupied.some(o=>Math.abs(o.x-left)<hw+o.hw+3 && Math.abs(o.y-cy)<hh+o.hh+3);
            const direction=key==='articles'||key==='files'?1:-1;
            let cy=center;
            for(let step=3;step<2*hh+8 && blocked(cy);step+=3) {
                cy=center+step*direction;
                if(blocked(cy))cy=center-step*direction;
            }
            if(blocked(cy)){pin.hidden=true;continue}
            occupied.push({x:left,y:cy,hw,hh});
            pin.style.left=left+'px';
            pin.style.top=cy+hh+'px';
        }
    }
    function render(time) {
        frame = 0;
        if (lost || place === 'tools') return;
        if (animation) {
            const t = clamp((time-animation.start)/520,0,1), amount = t*t*(3-2*t);
            for (const k in view) state[k] = T.MathUtils.lerp(animation.pose[k],view[k],amount);
            aim.lerpVectors(animation.origin,target,amount);
            if (t >= 1) animation = null;
        }
        const {yaw,pitch,distance,shiftX,shiftY} = state;
        const w = canvas.clientWidth, h = canvas.clientHeight;
        if (!w || !h) return;
        camera.fov = state.fov;
        // Cut away the near bank or a foreground lamp rather than looking
        // through it as the camera orbits and approaches a station.
        const reach = state.reach + Math.max(0,pitch-.42)*distance*2;
        camera.near = clamp(distance-reach,.22,distance*.7);
        ray.near = camera.near;
        camera.far = distance + 110;
        camera.setViewOffset(w,h,shiftX,shiftY,w,h);
        camera.position.setFromSphericalCoords(distance,Math.PI/2-pitch,yaw).add(aim);
        camera.lookAt(aim);
        camera.updateMatrixWorld();
        scene.fog.near = distance + 1;
        scene.fog.far = distance + 38;
        const dt = Math.min((time-lastTime)/1000 || 0,.09);
        lastTime = time;
        let remaining = dt * 5.5;
        while (route.length && remaining > 0) {
            const next = route[0], p = person.position;
            person.rotation.y = Math.atan2(next.x-p.x,next.z-p.z);
            const length = Math.hypot(next.x-p.x,next.z-p.z);
            p.lerp(next,Math.min(1,remaining / length));
            if (length <= remaining) route.shift();
            remaining -= length;
        }
        shadow.visible = person.visible = !place;
        destination.visible = route.length > 0;
        if (destination.visible) destination.position.copy(route.at(-1)).setY(.09);
        person.position.y = .074 + (route.length ? .115*Math.abs(Math.sin(time/82)) : 0);
        shadow.position.set(person.position.x-.11,.073,person.position.z-.1);
        upstairs.visible=place==='books';
        landmarks.get('articles').group.visible=place!=='books';
        renderer.render(scene,camera);
        updateDisplays(w,h);
        if(!place)updatePins(w,h);
        canvas.dataset.ready = 'true';
        if (animation || route.length) invalidate();
    }
    function highlight(key) {
        if (key === hover) return;
        hover = key;
        for (const [id, {group}] of landmarks) {
            group.getObjectByName('blocks').material.emissive.setHex(key === id ? 0x2b3419 : 0);
            pins.get(id)?.classList.toggle('lit', key === id);
        }
        canvas.style.cursor = hover ? 'pointer' : '';
        invalidate();
    }
    function pick(event) {
        cursor.set(2*event.clientX/canvas.clientWidth-1,1-2*event.clientY/canvas.clientHeight);
        ray.setFromCamera(cursor,camera);
        if (place) {
            const hit = ray.intersectObjects(place==='books' ? [upstairs,...labels] : labels,false)[0];
            return hit?.object.userData.run;
        }
        let key = '', distance = Infinity;
        for (const {key:id,mesh} of pickups) {
            const hit = ray.intersectObject(mesh,false)[0];
            if (hit && hit.distance < distance) {
                key = id;
                distance = hit.distance;
            }
        }
        return key;
    }
    function adjust(turn, tilt, factor) {
        if (animation) return;
        state.yaw += turn;
        state.pitch = clamp(state.pitch+tilt,.15,1.34);
        state.distance = clamp(state.distance*factor, Math.max(3,view.distance*.38),view.distance*1.45);
        invalidate();
    }
    function pinchDistance() {
        const [a,b] = pointers.values();
        return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
    }
    canvas.addEventListener('wheel',event => {
        if (event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        adjust(0,0,Math.exp(clamp(event.deltaY*.001,-.3,.3)));
    },{passive:false});
    canvas.addEventListener('pointerdown',event => {
        if (event.button !== 0) return;
        canvas.setPointerCapture(event.pointerId);
        pointers.set(event.pointerId,{x:event.clientX,y:event.clientY,drag:false});
        if (pointers.size > 1) for (const p of pointers.values()) p.drag = true;
    });
    canvas.addEventListener('pointermove',event => {
        const p = pointers.get(event.pointerId);
        if (!p) {
            if (event.pointerType === 'mouse') {
                if (place) canvas.style.cursor = pick(event) ? 'pointer' : '';
                else highlight(pick(event));
            }
            return;
        }
        const dx = event.clientX-p.x, dy = event.clientY-p.y;
        if (!p.drag && Math.hypot(dx,dy) < 6) return;
        const pinch = pointers.size === 2 ? pinchDistance() : 0;
        Object.assign(p,{x:event.clientX,y:event.clientY,drag:true});
        highlight('');
        if (pinch) adjust(0,0,pinch/pinchDistance());
        else adjust(-dx*.006,dy*.004,1);
    });
    canvas.addEventListener('pointerleave',()=>highlight(''));
    canvas.addEventListener('lostpointercapture',event=>pointers.delete(event.pointerId));
    canvas.addEventListener('pointerup',event => {
        const p = pointers.get(event.pointerId);
        pointers.delete(event.pointerId);
        if (!p || p.drag || animation) return;
        const key = pick(event);
        if (place) return key?.();
        if (key) return enter(key);
        const point = ray.ray.intersectPlane(ground,new T.Vector3());
        if (!point) return;
        market.walk();
        route = walkTo(person.position,point,places);
        if (reducedMotion.matches && route.length) {
            person.position.copy(route.at(-1));
            route = [];
        }
        invalidate();
    });
    canvas.addEventListener('webglcontextlost',() => {lost = true; onLoss();});
    canvas.addEventListener('webglcontextrestored',() => {
        lost = false;
        renderer.shadowMap.needsUpdate = true;
        onRestore(village);
        resize();
    });
    window.addEventListener('resize', resize);
    resize();
    const village = {
        highlight, setItems,
        zoom: factor=>adjust(0,0,factor),
        reset: ()=>{saved=null;fit(true)},
        visit(key) {
            highlight('');
            route = [];
            canvas.style.cursor = '';
            const previous = place;
            if(!place && key) saved={...state};
            place = key;
            if (previous === 'tools') resize();
            else if (place !== 'tools') fit(true);
        }
    };
    return village;
}
