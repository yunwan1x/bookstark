const tau = 2 * Math.PI;

// The body profiles run from the tail to the snout. Elliptical sections give each
// species a continuous outline when viewed through the glass from either side.
function body(v, sections, shade, sides = 12, decorate) {
  const positions = [], indices = [], colors = [];
  for (const [ring, [z, width, height, lift = 0]] of sections.entries()) {
    for (let i = 0; i < sides; i++) {
      const angle = i * tau / sides, y = Math.cos(angle);
      positions.push(width * Math.sin(angle), lift + height * y, z);
      shade(y, z).toArray(colors, colors.length);
      if (ring) {
        const a = (ring - 1) * sides + i, b = (ring - 1) * sides + (i + 1) % sides;
        indices.push(a, a + sides, b, b, a + sides, b + sides);
      }
    }
  }
  function surface(vertices, triangles, tint) {
    const offset=positions.length/3;
    for(const point of vertices){positions.push(...point);tint.toArray(colors,colors.length);}
    for(const vertex of triangles)indices.push(offset+vertex);
  }
  decorate?.(surface);
  const geometry = v.geometry(positions, indices);
  geometry.setAttribute('color', new v.T.Float32BufferAttribute(colors, 3));
  return geometry;
}

function fin(v, points, material, parent, name) {
  const outline = points.flat(), triangles = [];
  for (let i = 2; i < points.length; i++) triangles.push(0, i - 1, i);
  return v.mesh(parent, v.geometry(outline, triangles), material, name);
}

function jellyMotion(tank, jelly, line, i, t) {
  const {radius, x, z, bottom} = tank;
  const beat = t * 1.65 + i * 1.32;
  const angle = t * (.25 + .032 * i) + i * 2.4;
  const orbit = radius * (.33 + .13 * (i % 3));
  jelly.position.set(x + Math.sin(angle) * orbit, bottom + .58 + i * .27 + .22 * Math.sin(beat * .42),
    z + Math.cos(angle) * orbit);
  jelly.rotation.set(.14 * Math.sin(angle), angle, .10 * Math.cos(angle));
  jelly.scale.set(1 + .12 * Math.sin(beat), 1 - .16 * Math.sin(beat), 1 + .12 * Math.sin(beat));
  const positions = line.geometry.attributes.position;
  let vertex = 0;
  for (let strand = 0; strand < 8; strand++) {
    const a = strand * tau / 8, r = .126 + .014 * (strand % 3);
    const x=Math.sin(a)*r,z=Math.cos(a)*r;
    let px,py,pz;
    for(let row=0;row<=6;row++){
      const s = row / 6, wave = beat - s * 4.1 + strand * .78;
      const X=x+Math.sin(wave)*.057*s,Y=-.044-s*(.32+.075*(strand%3)),Z=z+Math.cos(wave)*.045*s;
      if(row){positions.setXYZ(vertex++,px,py,pz);positions.setXYZ(vertex++,X,Y,Z);}
      px=X;py=Y;pz=Z;
    }
  }
  positions.needsUpdate = true;
}

function schoolDetails(v,add) {
  const fin=new v.T.Color('#a4bac2'), eye=new v.T.Color('#253645');
  const triangle=[0,1,2], quad=[0,1,2,0,2,3];
  add([[0,.083,.26],[0,.25,.101],[0,.178,-.19],[0,.079,-.285]],quad,fin);
  add([[0,-.089,-.02],[0,-.213,-.152],[0,-.062,-.284]],triangle,fin);
  for(const side of [-1,1]){
    add([[side*.086,-.038,.104],[side*.146,-.098,-.126],[side*.091,-.133,-.021]],triangle,fin);
    const points=[[side*.083,.019,.287],[side*.074,.041,.288],[side*.071,.021,.309],
      [side*.076,-.001,.286],[side*.078,.020,.266]];
    add(points,side>0?[0,2,1,0,3,2,0,4,3,0,1,4]:[0,1,2,0,2,3,0,3,4,0,4,1],eye);
    const gill=new v.T.Color('#748589');
    add([[side*.098,.064,.154],[side*.099,.051,.145],
      [side*.103,-.033,.165],[side*.102,-.031,.177]],quad,gill);
  }
}

export {body as fishBody,schoolDetails as fishDetails};

export function aquariumFauna(v, reef, tanks) {
  const {T, root, materials} = v, own = [], updates = [];
  const group = name => {const g = new T.Group();g.name = name;root.add(g);return g;};
  const tone = (top, bottom) => {
    const a = new T.Color(top), b = new T.Color(bottom), mixed = new T.Color();
    return y => mixed.copy(b).lerp(a, .5 + .5 * y);
  };
  const scales = v.material({vertexColors:true,roughness:.48,metalness:.11});
  const schooling=v.material({vertexColors:true,roughness:.40,metalness:.065,side:T.DoubleSide,
    emissive:'#376475',emissiveIntensity:.15});
  const black = v.material({color:'#152b35',roughness:.26});
  function eyes(parent, x, y, z, diameter) {
    for (const side of [-1,1]) {
      const eye = v.mesh(parent,materials.ball,black);
      eye.position.set(side*x,y,z);eye.scale.set(diameter*.62,diameter,diameter);
    }
  }
  function school(name, count, route, color, striped=false) {
    const silver = tone('#a0a6ad','#f5efdb'), pattern = new T.Color('#45474c');
    const geometry = body(v,[[-.40,.019,.037],[-.34,.041,.077],[-.26,.071,.144],[-.16,.092,.188],
      [-.07,.101,.20],[.057,.096,.178],[.173,.086,.136],[.275,.077,.088],
      [.333,.062,.067],[.386,.032,.047],[.409,.006,.012]], (y,z) => {
        const flank = silver(y);
        const bars=striped?Math.max(0,Math.cos((z-.028)*23+y*1.5))**6:0;
        return flank.lerp(pattern,.53*bars);
      },16,add=>schoolDetails(v,add));
    const tailGeo = v.geometry([0,0,.017, 0,.154,-.22, .024,0,-.154, 0,-.138,-.22], [0,1,2,0,2,3]);
    const tailsMat = v.material({color:'#b3c6c5',side:T.DoubleSide,roughness:.49});
    const fish = new T.InstancedMesh(geometry,schooling,count);
    const tails = new T.InstancedMesh(tailGeo,tailsMat,count);
    fish.name = name;fish.frustumCulled=tails.frustumCulled=false;root.add(fish,tails);
    const pose = new T.Object3D(), tint = new T.Color();
    for(let i=0;i<count;i++) {
      tint.set(color[i%color.length]);fish.setColorAt(i,tint);tails.setColorAt(i,tint);
    }
    updates.push(t => {
      for(let i=0;i<count;i++) {
        const [x,y,z,heading] = route(t,i);
        const size = .38 + (i%5)*.071;
        const kick = Math.sin(t*8.5+i*.61+(striped?1.5:0));
        pose.position.set(x,y,z);pose.rotation.set(0,heading+kick*.065,.11*kick);
        pose.scale.setScalar(size);pose.updateMatrix();fish.setMatrixAt(i,pose.matrix);
        pose.translateZ(-.393*size);pose.rotation.y+=.54*kick;
        pose.updateMatrix();tails.setMatrixAt(i,pose.matrix);
      }
      fish.instanceMatrix.needsUpdate=tails.instanceMatrix.needsUpdate=true;
    });
  }
  for(const striped of [false,true])school('珊瑚礁鱼群',16,(t,i)=>{
    const a=t*(striped?.49:.43)+i*.23+(striped?1.26:0), wave=Math.sin(t*.71+i*.63);
    return [reef.x-.21+.99*Math.cos(a)+.20*(i%3-1),1.43+(i%6)*.36+.17*wave,
      reef.z+3.0*Math.sin(a)+.17*(i%4),Math.atan2(-.99*Math.sin(a),3.0*Math.cos(a))];
  },striped?['#efbf4e','#f6cd5e','#ef9b49']:['#72bee3','#a0e0d8','#7cc5bf','#ced6bc'],striped);
  for(const side of [-1,1])school('隧道银色鱼群',23,(t,i)=>{
    const a=t*.23+i*.135+side*2.1;
    return [side*(4.66+.92*Math.cos(a)+.15*(i%5)),1.24+(i%6)*.39+.32*Math.sin(a*2),
      -4.25+6.13*Math.sin(a),Math.atan2(-side*.92*Math.sin(a),6.13*Math.cos(a))];
  },['#c6ded9','#9dc3c9','#94bed8','#dcdfbf']);

  const foam=new T.InstancedMesh(materials.ball,
    v.material({color:'#b4dfe6',transparent:true,opacity:.41,depthWrite:false},true),36);
  foam.name='过滤气泡';foam.frustumCulled=false;root.add(foam);
  const bubblePose=new T.Object3D(), vents=[[-5.85,.91],[5.63,-7],[reef.x+.58,reef.z-2.15]];
  updates.push(t=>{
    for(let i=0;i<foam.count;i++){
      const group=i%3,rise=(t*(.31+(i%5)*.018)+i*.858)%3.86;
      const [x,z]=vents[group];
      const bubble=.023+.009*(i%5);
      bubblePose.scale.set(bubble,bubble*(.85+.11*(i%3)),bubble);
      bubblePose.position.set(x+.24*Math.sin(i*2.4+rise),.64+rise,z+.28*Math.cos(i*2.4+rise));
      bubblePose.updateMatrix();foam.setMatrixAt(i,bubblePose.matrix);
    }
    foam.instanceMatrix.needsUpdate=true;
  });

  const shark = group('黑鳍礁鲨');
  v.mesh(shark,body(v,[[-1.35,.094,.099,.03],[-1.05,.148,.16,.022],[-.57,.257,.286,0],
    [.08,.347,.328],[.58,.313,.258,-.036],[1.10,.228,.17,-.06],[1.42,.089,.082,-.062],
    [1.50,.005,.008,-.059]],tone('#435f72','#d6e3dc'),16),scales);
  eyes(shark,.221,.022,1.06,.076);
  const sharkFin = v.material({color:'#456877',side:T.DoubleSide,roughness:.60});
  const finEdge = v.material({color:'#263e50',side:T.DoubleSide,roughness:.58});
  const dorsal = [[0,.23,.49],[0,.83,-.20],[0,.42,-.40],[0,.20,-.52]];
  fin(v,dorsal,sharkFin,shark);
  fin(v,[dorsal[1],[0,.62,-.245],[0,.57,-.012]],finEdge,shark);
  for(const side of [-1,1]) {
    fin(v,[[side*.242,-.074,.51],[side*.965,-.235,-.30],[side*.59,-.18,-.29],
      [side*.237,-.08,-.34]],sharkFin,shark);
    for(let i=0;i<5;i++) {
      const gill=v.mesh(shark,materials.ball,finEdge);
      gill.position.set(side*(.299+.007*i),-.025,.67-i*.065);
      gill.rotation.x=.25;gill.scale.set(.015,.115,.014);
    }
  }
  const sharkTail = new T.Group();shark.add(sharkTail);sharkTail.position.z=-1.27;
  fin(v,[[0,.037,.081],[0,.70,-.64],[0,.14,-.47],[0,-.06,-.39],[0,-.44,-.55],
    [0,-.24,-.12],[0,-.118,.07]],sharkFin,sharkTail);
  updates.push(t=>{
    const a=t*.205-.53, s=Math.sin(a), c=Math.cos(a);
    shark.position.set(5.65*s,3.24+1.18*c*c,-4.38+6.24*c);
    shark.rotation.set(-.075*Math.sin(2*a),Math.atan2(5.65*c,-6.24*s),.12*s);
    sharkTail.rotation.y=.37*Math.sin(t*4.8);
  });

  const turtle=group('绿海龟'),green=v.material({color:'#698571',roughness:.68,side:T.DoubleSide});
  const shellColor=tone('#627456','#ccb986'), patch=new T.Color('#c6a875');
  const shell=body(v,[[-.68,.008,.028],[-.58,.226,.118],[-.28,.415,.231],
    [.10,.451,.265],[.43,.340,.194],[.63,.136,.086],[.68,.012,.013]],(y,z)=>{
      const color=shellColor(y);return color.lerp(patch,y>.26 && Math.cos(z*31+y*15)>.77 ? .26:0);
    },18);
  v.mesh(turtle,shell,scales);
  const neck = v.mesh(turtle,materials.ball,green);neck.scale.set(.30,.228,.53);neck.position.set(0,-.029,.65);
  eyes(turtle,.134,.013,.78,.060);
  const paddles=[];
  for(const side of [-1,1]) {
    for(const front of [true,false]) {
      const paddle=new T.Group();paddle.position.set(side*.33,-.05,front?.24:-.46);turtle.add(paddle);
      fin(v,[[0,0,.13],[side*.28,.02,.16],[side*(front?.66:.40),-.079,-.15],
        [side*.31,-.047,-.30],[0,0,-.13]],green,paddle);
      paddles.push([paddle, side, front]);
    }
  }
  updates.push(t=>{
    const a=t*.224+1.4;
    turtle.position.set(4.62+1.15*Math.sin(a),2.43+.51*Math.sin(a*.82),-4.05+6.4*Math.cos(a));
    turtle.rotation.set(.07*Math.sin(a),Math.atan2(1.15*Math.cos(a),-6.4*Math.sin(a)),.08*Math.cos(a));
    for(const [paddle,side,front] of paddles) {
      paddle.rotation.z=side*(front?.56:.22)*Math.sin(t*2.8+(front?0:1.57));
      paddle.rotation.y=side*.16*Math.cos(t*2.8);
    }
  });

  const ray=group('蓝点魟'),rayFin=v.material({color:'#557789',side:T.DoubleSide,roughness:.66});
  v.mesh(ray,body(v,[[-.72,.040,.026],[-.50,.22,.10],[.06,.283,.138],[.56,.205,.093],[.69,.065,.020]],
    tone('#607c85','#cedfce')),scales);
  const wings=[];
  for(const side of [-1,1]) {
    const wing=new T.Group();ray.add(wing);wings.push([wing,side]);
    fin(v,[[0,.038,.12],[.08*side,.03,.67],[.53*side,.05,.47],
      [1.02*side,-.04,.081],[1.21*side,-.076,-.18],[.77*side,-.061,-.41],[0,0,-.69]],rayFin,wing);
    const dots=v.kit(wing);
    for(let i=0;i<7;i++)dots.ball(side*(.24+.088*i),.041-.012*i,.19-(i%3)*.17,.065,.021,.056,'#719cae');
  }
  const tail=v.mesh(ray,materials.round,rayFin);
  tail.position.set(0,-.028,-1.105);tail.rotation.x=Math.PI/2;tail.scale.set(.032,1,.032);
  updates.push(t=>{
    const a=t*.268+3.1;
    ray.position.set(-4.05+1.17*Math.sin(a),2.90+.45*Math.sin(a*.66),-4.08+6.40*Math.cos(a));
    ray.rotation.y=Math.atan2(1.17*Math.cos(a),-6.40*Math.sin(a));
    for(const [wing,side] of wings)wing.rotation.z=side*(.10+.38*Math.sin(t*2.46));
    tail.rotation.z=.12*Math.sin(t*2.46);
  });

  const dome=new T.SphereGeometry(.245,26,15,0,tau,0,Math.PI*.58);
  const gonad=new T.TorusGeometry(.042,.009,5,14);own.push(dome,gonad);
  const strandMaterial=new T.LineBasicMaterial({color:'#bddbee',transparent:true,opacity:.63,depthWrite:false});
  const jellyColors=['#bfc7f9','#ddadc6','#add8f2'];
  for(const [index,tank] of tanks.entries()) {
    const bellMaterial=v.material({color:jellyColors[index],emissive:jellyColors[index],
      emissiveIntensity:.23,transparent:true,opacity:.64,roughness:.32,side:T.DoubleSide,depthWrite:false,forceSinglePass:true});
    const inner=v.material({color:'#e4e0ed',emissive:'#798caf',emissiveIntensity:.36,
      transparent:true,opacity:.48,depthWrite:false});
    for(let i=0;i<8;i++) {
      const jelly=group('海月水母');jelly.scale.setScalar(.9);
      const bell=v.mesh(jelly,dome,bellMaterial);bell.renderOrder=2;
      const oralArms=v.mesh(jelly,materials.ball,inner);
      oralArms.position.y=-.057;oralArms.scale.set(.24,.21,.24);oralArms.renderOrder=2;
      const rings=v.kit(jelly);
      for(const x of [-.056,.056])for(const z of [-.056,.056])
        rings.part(gonad,inner,x,.056,z,1,1,1,'#ead1e3',0,Math.PI*.5);
      const positions = new Float32Array(8*6*2*3);
      const strands=new T.BufferGeometry();
      strands.setAttribute('position',new T.Float32BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage));own.push(strands);
      const line=new T.LineSegments(strands,strandMaterial);
      line.frustumCulled=false;line.renderOrder=2;jelly.add(line);
      updates.push(t=>jellyMotion(tank,jelly,line,i,t+index*3.41));
    }
  }

  return {
    update(t){for(const cue of updates)cue(t);},
    dispose(){for(const geometry of own)geometry.dispose();strandMaterial.dispose();},
  };
}
