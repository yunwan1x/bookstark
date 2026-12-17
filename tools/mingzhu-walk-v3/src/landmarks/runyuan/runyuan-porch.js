// Exterior massing from the estate photograph beside the play lawn.
// https://pic3.ajkimg.com/ajk/6f7151c708ba930b34a89d6efd48d5d6/1125x843.jpg
// The numbers are wayfinding for the game. The hardware and dimensions are an interpretation.
const treads=[
 {back:.07,front:1.46,width:4.16,height:.315},
 {back:1.46,front:1.77,width:4.30,height:.210},
 {back:1.77,front:2.08,width:4.44,height:.105}
];

export function registerPorchSteps(blocks,register){
 for(const {entrance:[x,z,yaw]} of blocks){
  const sn=Math.sin(yaw),cs=Math.cos(yaw);
  for(const {back,front,width,height} of treads){
   const polygon=[[-width/2,back],[width/2,back],[width/2,front],[-width/2,front]].map(([u,v])=>[x+u*cs+v*sn,z-u*sn+v*cs]);
   register(polygon,height);
  }
 }
}

function floorNumber(number){
 return (g,w,h)=>{
  g.fillStyle='#433c34';g.fillRect(0,0,w,h);
  g.lineWidth=h*.037;g.strokeStyle='#a28e70';g.strokeRect(h*.10,h*.10,w-h*.20,h*.80);
  g.fillStyle='#f2e4c7';g.font='600 '+Math.round(h*.69)+'px sans-serif';g.textAlign='center';g.textBaseline='middle';
  g.fillText(number+' 栋',w*.50,h*.51,w*.84);
 };
}

let glazedMaterial;
function glass({T,materials,root,floor}){
 if(!glazedMaterial){
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=256;
  const g=canvas.getContext('2d'),sky=g.createLinearGradient(0,0,35,256);
  sky.addColorStop(0,'#84918e');sky.addColorStop(.40,'#617171');sky.addColorStop(.72,'#414d47');sky.addColorStop(1,'#635d50');
  g.fillStyle=sky;g.fillRect(0,0,256,256);
  // Soft reflected foliage and distant mullions remain visible when the recessed doors are shaded.
  let seed=19;const rand=()=>{seed=seed*16807%2147483647;return seed/2147483647;};
  for(let n=0;n<170;n++){
   const x=rand()*280-12,y=85+Math.sin(x*.032)*14+rand()*94;
   g.fillStyle=n%3?'rgba(45,65,48,.13)':'rgba(128,139,100,.12)';
   g.beginPath();g.ellipse(x,y,3+rand()*13,3+rand()*8,0,0,Math.PI*2);g.fill();
  }
  g.fillStyle='rgba(216,217,201,.10)';for(const x of [23,72,164,208])g.fillRect(x,10,2,220);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  glazedMaterial=new T.MeshStandardMaterial({map,roughness:.27,metalness:.34,envMapIntensity:.68});
 }
 const pane=new T.Mesh(materials.panel,glazedMaterial);
 pane.scale.set(3.72,3.08,1);pane.position.set(0,floor(0,.238)+1.94,.238);root.add(pane);
}

export function runyuanPorch(k,context,number){
 const b=k.box;
 const stone='#796556',face='#887464',reveal='#51463f',cornice='#978373',metal='#4f4e48';
 // The steps rise to a single broad landing below the full-height sheltered bay.
 for(const {back,front,width,height} of treads){
  const z=(back+front)/2;
  b(0,height/2,z,width,height,front-back,'#a7a298');
  b(0,height-.017,front-.024,width+.018,.035,.056,'#c3beb2');
  for(const x of [-1.42,-.71,0,.71,1.42])b(x,height+.002,z,.009,.004,front-back-.04,'#8e8c83');
 }
 // Dark glazed doors and sidelights sit behind the stone returns and the upper window.
 b(0,2.35,.115,4.04,4.15,.17,reveal);
 glass(context);
 for(const x of [-1.85,-.94,0,.94,1.85])b(x,1.54,.273,.054,2.32,.058,metal);
 for(const y of [.46,.72,2.66,3.47])b(0,y,.279,3.76,.062,.07,metal);
 for(const x of [-1.40,1.40])for(let j=0;j<6;j++)b(x,.86+j*.066,.281,.84,.028,.025,'#8f9385');
 for(const x of [-.095,.095]){
  b(x,1.39,.347,.027,.36,.035,'#b5a489');
  for(const y of [1.24,1.54])b(x,y,.311,.025,.025,.075,'#ad9c82');
 }
 for(let j=-2;j<=2;j++)b(j*.63,3.07,.276,.042,.75,.056,metal);
 b(0,2.83,.44,4.04,.25,.54,stone);b(0,2.72,.50,4.12,.065,.65,cornice);
 b(0,3.89,.26,3.83,.72,.22,'#51463e');b(0,4.17,.28,3.81,.06,.27,reveal);
 // Square piers, pilaster strips and a recessed rectangular frieze carry the front cornice.
 for(const side of [-1,1]){
  const x=side*2.08;
  b(x,2.26,.72,.65,4.48,1.30,stone);b(x,.28,.75,.76,.54,1.37,reveal);
  b(x,2.35,1.39,.53,3.65,.068,face);b(x+side*.205,2.35,1.435,.035,3.63,.030,cornice);
  for(const y of [1.03,1.76,2.49,3.22,3.95])b(x,y,1.429,.53,.014,.014,'#65584e');
  b(x,4.10,.74,.75,.13,1.43,face);b(x,4.23,.74,.84,.14,1.52,cornice);
  b(side*2.52,2.20,.135,.35,4.39,.22,stone);
  k.solid(x,.72,.33,.65,4.44);
 }
 b(0,4.44,.74,5.30,.43,1.56,stone);b(0,4.25,.75,5.29,.075,1.61,reveal);
 b(0,4.85,.75,5.30,.43,1.56,face);b(0,4.85,1.533,4.98,.32,.030,reveal);
 for(let i=-7;i<=7;i++)b(i*.328,4.85,1.564,.248,.224,.038,face);
 b(0,5.10,.76,5.50,.13,1.70,cornice);b(0,5.20,.76,5.62,.076,1.78,stone);
 // A flush lintel plaque stays legible from the centre of the walk and on narrow screens.
 b(0,2.83,.733,1.06,.34,.064,metal);k.face(0,2.83,.771,1.03,.31,floorNumber(number),0,true,256);
 k.solid(0,.14,1.85,.12,2.68);
 const x=-2.63,z=1.81;
 k.cyl(x,.23,z,.36,.38,.36,'#a18a68');k.cyl(x,.42,z,.45,.12,.45,'#b6a07c');
 k.cyl(x,.50,z,.48,.055,.48,'#bda887');k.cyl(x,.53,z,.42,.032,.42,'#514b3f');
 k.tree(x,z,.54,number%3===1?'maple':'osmanthus',number*83,.59,1.14,'pit');
 k.solid(x,z,.21,.21,.89);
}
