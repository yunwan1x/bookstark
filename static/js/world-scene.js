import * as T from '../vendor/three/0.185.1/three.module.min.js';
import {islandRadius} from './world-plaza.js';
import {createBackdrop} from './world-backdrop.js';
import {createResidents} from './world-family.js';
import {buildVillage} from './world-models.js';

const clamp = T.MathUtils.clamp;
const ground = new T.Plane(new T.Vector3(0, 1, 0), -.07);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

// Find a route on the square rather than walking through the bookcases. If the
// visitor taps beyond the square, go as close as the walkable area permits.
export function walkTo(start, point, landmarks, garden, avoid) {
    const from = new T.Vector3(Math.round(start.x*2)/2, .07, Math.round(start.z*2)/2);
    const queue = [from], parent = new Map(), seen = new Set([from.x*100+from.z]);
    const local = new T.Vector3();
    // Snapshot transforms once per search, including the current phone layout.
    function inverse(group){
        group.updateWorldMatrix(true,false);
        return group.matrixWorld.clone().invert();
    }
    const gardenInverse=inverse(garden.group);
    const obstacles=landmarks.map(({group,width,depth})=>({
        matrix:inverse(group),steps:group.userData.steps,width,depth
    }));
    let closest = from;
    for (const cell of queue) {
        if (cell.distanceToSquared(point) < closest.distanceToSquared(point)) closest = cell;
        if (closest.distanceTo(point) < .36) break;
        const currentLevel=garden.height(local.copy(cell).applyMatrix4(gardenInverse));
        for (const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]) {
            const x = cell.x + dx/2, z = cell.z + dz/2, id = x * 100 + z;
            if (z < -23 || z > 8.5 || seen.has(id)) continue;
            const next = new T.Vector3(x,.07,z);
            const sidePath=x<0 ? garden.height(local.copy(next).applyMatrix4(gardenInverse)) : 0;
            if(Math.abs(sidePath-currentLevel)>.32) continue;
            if (!sidePath && (Math.abs(x)>10.5 || (z>0 && islandRadius(x,z)>.89))) continue;
            seen.add(id);
            if (!sidePath && z < -4 && Math.abs(x) > (z < -16 ? 7.8 : z < -10 ? 2.4 : 1.7)) continue;
            if(avoid && (x-avoid.x)**2+(z-avoid.z)**2<.9) continue;
            const blocked = obstacles.some(({matrix,steps,width,depth}) => {
                local.copy(next).applyMatrix4(matrix);
                if(steps && local.z>depth/2 && local.z<steps.front+.23 &&
                    Math.abs(Math.abs(local.x)-steps.halfWidth-.25)<.39) return true;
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

// User-created titles change at runtime. Only the few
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
    let daylight;
    function paintSky(aspect) {
        const day=daylight;
        sky.width=1024;
        sky.height=Math.round(1024/clamp(aspect,.44,2.8));
        const grad=ctx.createLinearGradient(0,0,0,sky.height*.45);
        grad.addColorStop(0,day?'#1987ea':'#031449');
        grad.addColorStop(.41,day?'#87dfff':'#1350bb');
        grad.addColorStop(1,day?'#fff8ce':'#8199e9');
        ctx.fillStyle=grad;
        ctx.fillRect(0,0,sky.width,sky.height);
        if(day){
            for(let i=0;i<14;i++){
                const x=i*187%1024,y=sky.height*(.04+(i*17%12)/68);
                ctx.fillStyle='#ffffffbb';
                for(let j=-2;j<=2;j++)ctx.fillRect(x+j*13,y-4*(2-Math.abs(j)),13,7+4*(2-Math.abs(j)));
            }
        }else{
            for(let i=1;i<=680;i++){
                const x=i*497.1%1024,y=i*i*137.12%(sky.height*.35);
                ctx.fillStyle=i%7?'#bfd6ff99':'#fff4cb';
                ctx.fillRect(x,y,i%4*.46,.7+i%3*.42);
                if(i%27===0){
                    ctx.fillRect(x-2,y,5,1);
                    ctx.fillRect(x,y-2,1,5);
                }
            }
        }
        const x=sky.width*(aspect<1?.784:.819),y=sky.height*(aspect<1?.11:.047);
        const r=Math.min(sky.width*.041,sky.height*.025);
        ctx.save();
        ctx.fillStyle=day?'#fff27d':'#fff1b0';
        ctx.shadowColor='#ffdb6d';
        ctx.shadowBlur=r*1.3;
        const pixel=r/5;
        for(let j=-5;j<=5;j++)for(let i=-5;i<=5;i++){
            if(Math.hypot(i,j)<=5.3 && (day || Math.hypot(i+2.2,j+2.2)>4.9)){
                ctx.fillRect(x+i*pixel,y+j*pixel,pixel+.4,pixel+.4);
            }
        }
        ctx.restore();
        if(scene.background) scene.background.dispose();
        scene.background=new T.CanvasTexture(sky);
        scene.background.colorSpace=T.SRGBColorSpace;
    }
    scene.fog = new T.Fog(0x204b84, 30, 77);
    const hemisphere=new T.HemisphereLight();
    scene.add(hemisphere);
    const sun = new T.DirectionalLight(0xffdfae, 2.56);
    sun.position.set(9,23,16);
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
    const {landmarks,person,father,residents,market,square,gardenWalk,lighting,layout,scenery} = buildVillage(scene);
    function setTime(now){
        const day=now.getHours()>=6 && now.getHours()<18;
        if(daylight===day)return;
        daylight=day;
        canvas.dataset.light=day?'day':'night';
        hemisphere.color.setHex(day?0xfffaf1:0xb0bcff);
        hemisphere.groundColor.setHex(day?0xffe4cb:0xffbc83);
        hemisphere.intensity=day?2.49:1.94;
        sun.color.setHex(day?0xfff1d6:0xffc48a);
        sun.intensity=day?2.39:2.76;
        scene.fog.color.setHex(day?0x86c9e9:0x102573);
        lighting(day);
        paintSky(camera.aspect);
        invalidate();
    }
    instruments.onTimeChange=setTime;
    const places = [...landmarks.values(), ...market.obstacles,...square.obstacles];
    const stepsAt=[...landmarks.values()].filter(({group})=>group.userData.steps);
    const foot=new T.Vector3();
    function groundHeight(position){
        let y=Math.max(square.groundHeight(position),gardenWalk.height(gardenWalk.group.worldToLocal(foot.copy(position))));
        for(const {group} of stepsAt){
            const {front,halfWidth,tread,count,rise,bottom}=group.userData.steps;
            group.worldToLocal(foot.copy(position));
            const step=Math.floor((front-foot.z)/tread);
            if(Math.abs(foot.x)<=halfWidth && step>=0 && step<count){
                y=Math.max(y,group.position.y+group.scale.y*(bottom+(step+1)*rise));
            }
        }
        return y;
    }
    const family=createResidents(residents,landmarks,square,
        (start,end,avoid)=>walkTo(start,end,places,gardenWalk,avoid),groundHeight,person);
    const pickups = [...market.handles,...square.entrances,[square.arch,'plaza'],
        ...[...market.frame,person].map(group=>[group,'']),...Array.from(landmarks,([key,{group}])=>[group,key])]
        .map(([group,key])=>({key,mesh:group.children.find(child=>child.name==='blocks')}));
    // Large decorative batches only need a full hit test for pointer picking.
    const gardenMesh=gardenWalk.group.getObjectByName('blocks');
    const terrain=[gardenMesh,...scenery,square.props,square.edge,square.avenue].map(group=>group.getObjectByName('blocks'));
    const labels = [];
    // Reuse the visible board for the upstairs shortcut in the library.
    const upstairs=market.signs.get('study');
    upstairs.userData.run=()=>enter('study');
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
    ray.layers.enable(1);
    const backdrop=createBackdrop(renderer,scene,camera,
        [person,...residents.map(a=>a.group),shadow,destination,...family.shadows]);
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
        const distance=T.MathUtils.lerp(40,35,k);
        const pitch=T.MathUtils.lerp(.339,.471,k);
        const fov=Math.atan(Math.max(h<650?17:16.4, T.MathUtils.lerp(29.35,16.52,k)/aspect)/2/distance)*360/Math.PI;
        // Reserve the phone's secondary toolbar before placing the front row.
        const shiftY=k*clamp(184-h*.254,0,43);
        return {yaw:0,pitch,distance,fov,reach:20,shiftX:0,shiftY};
    }
    function resize() {
        const w = canvas.clientWidth, h = canvas.clientHeight;
        if (!w || !h) return;
        renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8, Math.sqrt(2300000/(w*h))));
        renderer.setSize(w,h,false);
        camera.aspect = w/h;
        paintSky(w/h);
        layout(w/h);
        market.layout({...overview(w,h),aimY:3.12,w,h});
        family.layout(w/h);
        renderer.shadowMap.needsUpdate=true;
        saved=null;
        fit(false);
    }
    function fit(animate) {
        const w = canvas.clientWidth, h = canvas.clientHeight;
        if (!w || !h) return;
        const focus = landmarks.get(place);
        if(place==='plaza'){
            // On tall screens look down the avenue and keep the near rim of
            // the court in front of the clipping plane.
            const narrow=clamp((1.45-w/h)/.85,0,1);
            const distance=18+3*narrow;
            const span=Math.max(12.7,(21-2.2*narrow)*h/w);
            target.set(0,2.47,-21.4);
            Object.assign(view,{yaw:0,pitch:.306+.26*narrow,distance,
                fov:2*Math.atan(span/(2*distance))*180/Math.PI,reach:9+narrow*9,shiftX:0,shiftY:0});
        } else if(place==='study'){
            target.copy(focus.group.position).setY(3.75+focus.group.position.y);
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
            target.y += focus.height * .5;
            Object.assign(view, {yaw:place === 'notes' ? 0 : focus.group.rotation.y+.12, pitch:.23, distance:height*1.39,
                reach:2.38+focus.depth*.43, fov:2*Math.atan(h/availableHeight*.364)*180/Math.PI,
                shiftX:(w-availableWidth)/2, shiftY:(h-availableHeight-55)/2});
        } else {
            target.set(0,3.12,0);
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
    let ambientTimer, fence, ambientOnly=false;
    // Avoid queuing full scenery frames faster than a slow GPU can draw them.
    // User input bypasses the wait and still renders on the next animation frame.
    function ambientFrame(){
        if(fence && gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED){
            ambientTimer=setTimeout(ambientFrame,32);
            return;
        }
        schedule();
        ambientOnly=true;
    }
    reducedMotion.addEventListener('change',invalidate);
    document.addEventListener('visibilitychange',invalidate);
    function invalidate() {
        backdrop.invalidate();
        schedule();
    }
    function schedule() {
        ambientOnly=false;
        clearTimeout(ambientTimer);
        if(fence){
            gl.deleteSync(fence);
            fence=null;
        }
        if (!frame && !lost && place !== 'tools') frame = requestAnimationFrame(render);
    }
    const projected = new T.Vector3();
    const boardPins=new Map(market.signs);
    boardPins.set('plaza',square.gate);

    function visibleAt(x,y,key,w,h) {
        cursor.set(2*x/w-1,1-2*y/h);
        ray.setFromCamera(cursor,camera);
        return frontKey(false)===key;
    }
    function updateDisplays(w,h) {

        if(!instruments || place) return;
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

            instruments.project(key,origin.x,origin.y,width,height,visible && visibleAt(origin.x,origin.y,key,w,h),angle);
        }
    }
    function updatePins(w,h) {
        // Keyboard targets follow the depth-tested lettering, never a free-floating label.
        for(const [key,board] of boardPins) {
            const pin=pins.get(key);
            board.getWorldPosition(projected).project(camera);
            const x=(projected.x+1)*w/2,y=(1-projected.y)*h/2;
            const inView=Math.abs(projected.z)<1 && x>0 && x<w && y>50 && y<h-51;
            pin.hidden=!inView || !visibleAt(x,y,key,w,h);
            if(pin.hidden) continue;
            const {width,height}=board.geometry.parameters;
            const edge=projected.set(width/2,height/2,0).applyMatrix4(board.matrixWorld).project(camera);
            pin.style.width=Math.max(18,Math.abs((edge.x+1)*w-2*x))+'px';
            pin.style.height=Math.max(13,Math.abs((1-edge.y)*h-2*y))+'px';
            pin.style.left=x+'px';
            pin.style.top=y+'px';
        }
    }
    function render(time) {
        frame = 0;
        if (lost || place === 'tools') return;
        if (animation) {
            backdrop.invalidate();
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
        // At steep pitches the cutaway disappears. Keep enough depth
        // precision for thin steps even in an overview from 40 units away.
        const minNear = Math.max(.22, distance*.04);
        camera.near = clamp(distance-reach,minNear,distance*.7);
        ray.near = camera.near;
        camera.far = distance + 110;
        camera.setViewOffset(w,h,shiftX,shiftY,w,h);
        camera.position.setFromSphericalCoords(distance,Math.PI/2-pitch,yaw).add(aim);
        camera.lookAt(aim);
        camera.updateMatrixWorld();
        scene.fog.near = distance + 1;
        scene.fog.far = distance + (daylight?72:58);
        const dt = Math.min((time-lastTime)/1000 || 0,.09);
        lastTime = time;
        let remaining = dt * (place==='plaza' ? 10 : 6);
        const budget=remaining;
        while (route.length && remaining > 0) {
            const next = route[0], p = person.position;
            person.rotation.y = Math.atan2(next.x-p.x,next.z-p.z);
            const length = Math.hypot(next.x-p.x,next.z-p.z);
            p.lerp(next,Math.min(1,remaining / length));
            if (length <= remaining) route.shift();
            remaining -= Math.min(length,remaining);
        }
        shadow.visible = person.visible = !place || place==='plaza';
        destination.visible = route.length > 0;
        if (destination.visible) destination.position.copy(route.at(-1)).setY(groundHeight(route.at(-1))+.02);
        const floor=groundHeight(person.position);
        person.position.y = floor+.004 + father.stride(route.length ? budget-remaining : 0);
        shadow.position.set(person.position.x-.11,floor+.003,person.position.z-.1);
        landmarks.get('articles').group.visible=place!=='books';
        landmarks.get('files').group.visible=place!=='plaza';
        for(const group of market.frame) group.visible=place!=='plaza';
        for(const clock of market.clocks) clock.visible=place!=='plaza';
        square.frameHalls(T.MathUtils.smoothstep(-aim.z,5,18));
        square.arch.visible=place!=='plaza';
        const roaming=person.visible && !reducedMotion.matches && !document.hidden;
        family.tick(roaming?dt:0,person.visible,place==='plaza');
        if(person.visible) backdrop.draw();
        else renderer.render(scene,camera);
        if(!ambientOnly){
            updateDisplays(w,h);
            if(!place)updatePins(w,h);
        }
        canvas.dataset.ready = 'true';
        if (animation || route.length) schedule();
        else if(roaming){
            fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
            ambientTimer=setTimeout(ambientFrame,32);
        }
    }
    function highlight(key) {
        if (key === hover) return;
        hover = key;
        for(const [group,id] of square.entrances){
            group.getObjectByName('blocks').material.emissive.setHex(key===id?0x38220a:0);
        }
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
        if (place && place!=='plaza') {
            const hit = ray.intersectObjects(place==='books' ? [upstairs,...labels] : labels,false)[0];
            return hit?.object.userData.run;
        }
        return frontKey(true);
    }
    function frontKey(checkTerrain) {
        let key = '', distance = Infinity;
        for (const {key:id,mesh} of pickups) {
            if(!mesh.parent.visible) continue;
            const hit = ray.intersectObject(mesh,false)[0];
            if (hit && hit.distance < distance) {
                key = id;
                distance = hit.distance;
            }
        }
        if(checkTerrain && key) {
            for(const mesh of terrain) {
                if(mesh.parent.visible && ray.intersectObject(mesh,false)[0]?.distance<distance) return '';
            }
        }
        return key;
    }
    // Check foreground trees and fences at the actual pointer position. Keyboard
    // activation has no screen coordinates and uses the projected target directly.
    canvas.parentElement.addEventListener('click',event=>{
        if (lost || place || !event.detail) return;
        const pin=event.target.closest('.pin');
        if (pin && pick(event)!==(pin.dataset.pin || pin.dataset.waypoint)) {
            event.preventDefault();
            event.stopPropagation();
        }
    },true);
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
                if (place && place!=='plaza') canvas.style.cursor = pick(event) ? 'pointer' : '';
                else highlight(pick(event));
            }
            return;
        }
        let dx = event.clientX-p.x, dy = event.clientY-p.y;
        if (!p.drag) {
            // The click threshold must not turn into a sudden camera jump.
            const length = Math.hypot(dx,dy);
            if (length < 6) return;
            dx *= (length-6)/length;
            dy *= (length-6)/length;
        }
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
        if (place && place!=='plaza') return key?.();
        if (key) return enter(key);
        const point = ray.intersectObject(gardenMesh,false)[0]?.point || ray.ray.intersectPlane(ground,new T.Vector3());
        if (!point) return;
        market.walk();
        route = walkTo(person.position,point,places,gardenWalk);
        if (reducedMotion.matches && route.length) {
            person.position.copy(route.at(-1));
            route = [];
        }
        schedule();
    });
    canvas.addEventListener('webglcontextlost',() => {lost = true; onLoss();});
    canvas.addEventListener('webglcontextrestored',() => {
        lost = false;
        renderer.shadowMap.needsUpdate = true;
        onRestore(village);
        resize();
    });
    setTime(new Date());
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
            if(key==='plaza' || previous==='plaza'){
                market.walk();
                const end=new T.Vector3(0,.07,key==='plaza'?-17.3:4.8);
                route=walkTo(person.position,end,places,gardenWalk);
                if(reducedMotion.matches && route.length) {
                    person.position.copy(route.at(-1));
                    route=[];
                }
            }
            place = key;
            if (previous === 'tools') resize();
            else if (place !== 'tools') fit(true);
        }
    };
    return village;
}
