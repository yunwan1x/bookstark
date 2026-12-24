// Studio A+ / photographers Chen Su and Fang Chun, completed 2019:
// https://www.archiscene.net/wp-content/uploads/2021/07/The-Central-Ring-Gallery-by-Studio-A-1.jpg
// The south photograph shows a continuous, white, folded skin down the central
// pier. The cuts and thin silver name are original game-space approximations;
// they are cosmetic recesses on the existing solid core, not new openings or
// a surveyed structural envelope. Nothing is sampled from or packaged as a photo.
export const gallerySouthCore={
  start:46.5,width:27.5,height:6.2,
  holes:[
    [[3.48,5.88],[4.79,6.06],[5.35,6.04],[5.18,5.46],[3.64,5.54]],
    [[5.95,5.94],[6.49,6.01],[6.59,5.51],[5.77,5.48]],
    [[3.66,4.89],[4.05,4.98],[5.49,4.81],[5.91,4.40],[4.49,3.46],[4.03,3.40],[3.71,3.80]],
    [[12.10,6.15],[12.30,6.15],[12.44,4.96],[12.19,4.79]],
    [[15.57,5.24],[16.02,5.70],[16.57,5.52],[17.56,4.89],[17.37,2.06],[17.13,1.80],[16.04,2.33]],
    [[20.57,5.97],[20.86,6.15],[21.26,5.88],[21.05,5.53],[20.54,5.70]],
    [[22.09,6.02],[22.55,6.13],[22.78,5.62],[22.60,5.37],[21.97,5.50]],
    [[21.39,5.12],[21.73,5.27],[22.03,4.96],[21.32,4.45],[21.15,4.55]],
    [[21.34,4.34],[21.95,4.64],[21.86,4.16],[21.74,4.03]],
    [[25.60,4.29],[26.19,4.81],[26.09,4.39],[25.81,4.05]],
  ],
  seams:[
    [[.08,4.29],[13.83,.74]],[[.08,1.49],[9.76,1.95]],[[1.52,.09],[1.52,6.12]],
    [[6.88,.09],[6.88,6.12]],[[12.45,.09],[12.45,4.88]],[[18.83,.09],[18.83,6.12]],
    [[25.39,.09],[25.39,6.12]],[[6.88,3.36],[18.83,5.85]],[[12.45,4.88],[18.83,6.09]],
    [[16.83,.09],[26.99,5.63]],[[.08,5.93],[4.92,5.20]]
  ],
  // W7's fixed 768×128 image requires a 6:1 physical plane to retain
  // natural CJK glyph proportions. The photo's widely spaced lettering is
  // reproduced by spaces, not by stretching a tightly packed wordmark.
  name:{text:'中　環　藝　術　館',u:13.75,y:1.00,width:11.4,height:1.9,font:'600 83px "Noto Sans CJK TC", sans-serif',color:'#949da4'}
};
const shades={seam:0xb1b4b4,bevel:0x9aa3a7,lip:0xd3d5d2,glass:0x41535e};
const asCSS=n=>'#'+n.toString(16).padStart(6,'0');
// Face depths measured from the original south wall plane. They remain a thin
// external finish; the old solid and all its collision registrations stay live.
const depth={seam:.027,lip:.061,bevel:.043,glass:.043};
function smaller(poly,factor){
  const mid=poly.reduce(([u,y],[x,h])=>[u+x/poly.length,y+h/poly.length],[0,0]);
  return poly.map(([u,y])=>[mid[0]+(u-mid[0])*factor,mid[1]+(y-mid[1])*factor]);
}
function strip(a,b,width){
  const dx=b[0]-a[0],dy=b[1]-a[1],n=width*.5/Math.hypot(dx,dy),x=-dy*n,y=dx*n;
  return [[a[0]+x,a[1]+y],[a[0]-x,a[1]-y],[b[0]-x,b[1]-y],[b[0]+x,b[1]+y]];
}
// One shared deterministic description drives both the 3D mesh and the old
// reflection texture. Outer strips/inner polygons have the same topology in
// each, so a lower aperture cannot appear facing one direction and vanish in its mirror.
function faces(emit){
  for(const seam of gallerySouthCore.seams)emit(strip(...seam,.034),shades.seam,depth.seam);
  for(const p of gallerySouthCore.holes){
    const rim=smaller(p,.97),inner=smaller(p,.93);
    for(let j=0;j<p.length;j++){
      const k=(j+1)%p.length;
      emit([p[j],p[k],rim[k],rim[j]],shades.lip,[depth.lip,depth.lip,depth.lip,depth.lip]);
      emit([rim[j],rim[k],inner[k],inner[j]],shades.bevel,[depth.lip,depth.lip,depth.bevel,depth.bevel]);
    }
    emit(inner,shades.glass,depth.glass);
    // The innermost edge and backing meet at the same depth. The dark face
    // is cosmetic glazing: the main solid continues behind it.
  }
}
export function gallerySouthCoreGeometry(T){
  const pos=[],colors=[],indices=[];
  faces((p,color,d)=>{
    const i=pos.length/3,tint=new T.Color(color);
    let signed=0;for(let j=0;j<p.length;j++){const [x,y]=p[j],[X,Y]=p[(j+1)%p.length];signed+=x*Y-X*y;}
    for(let j=0;j<p.length;j++){const [u,y]=p[j];pos.push(u,y,Array.isArray(d)?d[j]:d);tint.toArray(colors,colors.length);}
    for(let j=1;j+1<p.length;j++)signed>0?indices.push(i,i+j,i+j+1):indices.push(i,i+j+1,i+j);
  });
  const g=new T.BufferGeometry();g.setIndex(indices);g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();g.computeBoundingSphere();
  g.name='中环艺术馆 · 南面下部幕皮';return g;
}
export function paintGallerySouthCore(ctx,w,h,fullWidth,fullHeight){
  // This is the existing Lbe canvas, whose upper skin and shader are unchanged.
  const {start,name}=gallerySouthCore;
  const x=u=>(start+u)*w/fullWidth,y=v=>h*(1-v/fullHeight);
  faces((p,c)=>{ctx.fillStyle=asCSS(c);ctx.beginPath();p.forEach(([u,v],j)=>j?ctx.lineTo(x(u),y(v)):ctx.moveTo(x(u),y(v)));ctx.closePath();ctx.fill();});
  ctx.save();ctx.translate(x(name.u),y(name.y));
  // Same original W7 canvas size, font, fill alignment, physical size and baseline.
  ctx.scale(name.width*w/(fullWidth*768),name.height*h/(fullHeight*128));
  ctx.font=name.font;ctx.fillStyle=name.color;ctx.textAlign='center';ctx.fillText(name.text,0,89-64);ctx.restore();
}
