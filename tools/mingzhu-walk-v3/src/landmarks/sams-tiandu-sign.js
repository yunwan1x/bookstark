// Sam's Club Hefei ETDZ, east/east-southeast view. Parent is the unchanged
// front badge plane. Keep the common face artwork, mounts and aim as-is.
const side=132*Math.SQRT2*11/384;
const outline=r=>[[0,r],[-r,0],[0,-r],[r,0]];
const faceBlue='#104985'; // exact base RGB from the existing shared Canvas
const name='山姆 · 天都路菱形店招';
// Small sign-letter outlines, not a font, bitmap or photographic texture.
const letters=[
  [[[4.5,1],[4.5,7.9]],[[1,2.8],[1,7.9],[8,7.9],[8,2.8]]], // 山
  [[[2.2,1],[.9,5],[4.1,7.3]],[[3.8,3.2],[3.3,5.5],[2,7.3],[.6,8.1]],[[.5,3.4],[4.15,3.4]],
   [[5.25,1.5],[8.47,1.5],[8.03,7.4],[7.46,8.15],[6.61,8.15]],[[5.25,1.5],[4.87,7],[8.53,7]],
   [[4.4,4.51],[8.9,4.51]],[[6.52,2.51],[7.07,3.19]],[[6.25,5.31],[6.93,6.13]]], // 姆
  [[[4.5,.86],[3.24,2.3],[.55,3.95]],[[4.5,.86],[5.81,2.3],[8.45,3.95]],
   [[2.6,3.62],[6.4,3.62]],[[1.67,5.36],[7.41,5.36]],[[4.1,5.39],[2.81,7.91],[6.87,7.61]],[[5.85,6.5],[7.45,8.27]]], // 会
  [[[2.55,1.12],[6.42,1.12],[6.42,3.12],[2.55,3.12],[2.55,1.12]],[[1.67,6.66],[1.67,4.28],[7.34,4.28],[7.34,6.62]],
   [[4.51,5.04],[4,6.72],[2.81,7.72],[.99,8.26]],[[5.24,6.89],[7.96,8.48]]], // 员
  [[[4.17,.76],[4.68,1.33]],[[.87,2.1],[8.14,2.1]],[[2.61,2.8],[3.25,3.7]],[[6.3,2.8],[5.66,3.7]],
   [[1.58,8.38],[1.58,4.04],[7.37,4.04],[7.37,7.93],[6.82,8.24],[6.16,8.24]],[[3.91,4.69],[2.83,5.65]],
   [[5.1,4.69],[6.13,5.65]],[[3.23,6.18],[5.76,6.18],[5.76,7.56],[3.23,7.56],[3.23,6.18]]], // 商
  [[[4.15,.81],[4.65,1.61]],[[8.39,2],[1.62,2],[1.62,5.56],[1.21,7.18],[.52,8.15]],
   [[4.75,2.77],[4.75,5.53]],[[4.75,3.85],[7.89,3.85]],[[2.95,5.53],[7.66,5.53],[7.66,8.1],[2.95,8.1],[2.95,5.53]]] // 店
];

export function finishSamTianduSign(T,face){
  // Colour and returns from the existing outline; no extra shader, lights,
  // procedural texture or physical registration. Skin stays behind the
  // original plane. A separate basic-ink layer replaces the old motif only.
  function batch(mat,label,make){
    const pts=[],cols=[],paint=new T.Color();
    const tri=(a,b,c,color)=>{
      paint.set(color);
      for(const v of [a,b,c]){pts.push(...v);cols.push(paint.r,paint.g,paint.b);}
    };
    const quad=(a,b,c,d,color)=>{tri(a,b,c,color);tri(a,c,d,color);};
    make(quad);const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(cols,3));
    geo.computeVertexNormals();
    const m=new T.Mesh(geo,mat);m.name=name+' · '+label;
    face.add(m);return m;
  }
  const cased=batch(new T.MeshStandardMaterial({roughness:.61,metalness:.16,vertexColors:true}), '蓝色金属回边', quad=>{
    const front=outline(side-.006),bevel=outline(side-.045),back=outline(side-.060);
    const at=(ring,i,z)=>[...ring[i%4],z];
    for(let i=0;i<4;i++){
      quad(at(front,i+1,-.012),at(front,i,-.012),at(bevel,i,-.067),at(bevel,i+1,-.067),'#1b4c77');
      quad(at(bevel,i+1,-.067),at(bevel,i,-.067),at(back,i,-.72),at(back,i+1,-.72),'#133d64');
    }
    quad(at(back,0,-.72),at(back,3,-.72),at(back,2,-.72),at(back,1,-.72),'#173758');
  });
  const ink=batch(new T.MeshBasicMaterial({vertexColors:true}),'折线标志与中文副标',quad=>{
    const fill=(poly,z,color)=>quad(...poly.map(p=>[...p,z]),color);
    const draw=(paths,width,color,z)=>{
      for(const path of paths)for(let j=1;j<path.length;j++){
        const [x,y]=path[j-1],[X,Y]=path[j],l=Math.hypot(X-x,Y-y);
        const p=(X-x)*width*.5/l,q=(Y-y)*width*.5/l;
        const dx=-q,dy=p;
        fill([[x-p-dx,y-q-dy],[X+p-dx,Y+q-dy],[X+p+dx,Y+q+dy],[x-p+dx,y-q+dy]],z,color);
      }
    };
    // Hide only the small original solid diamond. Keep original word mark.
    fill([[-.84,.79],[.84,.79],[.84,2.68],[-.84,2.68]],.010,faceBlue);
    draw([[[-.40,2.32],[-.77,1.85],[-.17,1.38],[.20,1.85]]],.282,'#3186b8',.016);
    draw([[[.14,2.49],[.68,2.08],[.27,1.46]]],.298,'#69a94e',.018);
    for(const [i,glyph] of letters.entries())
      draw(glyph.map(line=>line.map(([x,y])=>[(i-2.5)*.658+(x-4.5)*.061,-1.86-y*.068])),.053,'#f7f8f4',.014);
  });
  return {cased,ink};
}
