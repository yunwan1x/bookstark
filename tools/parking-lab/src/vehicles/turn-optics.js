// Built-in cars have different outer optical surfaces, including imported
// SU7 material 11. Select only an existing lens, not paint,
// a bumper reflector, the central stop lamp or the white reversing element.
// Rows are [surface ids, minimum abs(x/width), centre y/height there,
// lateral slope, half-band height]. Shapes are a documented training fit.
const contours={
  1:[[[11],.325,.431,.42,.031],[[5],.348,.562,.09,.060]], // SU7
  2:[[[10],.315,.448,.16,.044],[[5],.345,.575,.055,.014]], // Golf
  8:[[[10],.318,.477,.50,.031],[[10],.350,.632,.09,.028]], // Seal DM-i
  13:[[[10],.308,.423,.17,.033],[[5],.291,.555,.02,.023]],
  14:[[[10],.303,.437,.22,.029],[[5],.291,.541,.09,.020]],
  15:[[[10],.287,.438,.32,.032],[[5],.297,.570,.15,.027]],
}
const gl=n=>Number(n).toFixed(4)
function testRow([k,x,y,m,w]){
  const surface=k.map(v=>'abs(surface-'+gl(v)+')<.25').join('||')
  return 'if('+surface+')return smoothstep('+gl(x-.009)+','+gl(x+.009)+',a)*'+
    '(1.-smoothstep('+gl(w-.005)+','+gl(w+.005)+',abs(p.y-('+gl(y)+'+'+gl(m)+'*(a-'+gl(x)+')))));'
}
// No per-frame mesh allocation, new texture, render target or draw call.
export const turnOpticsGLSL=`
float turnLens(vec3 p,float surface,float family){
  if(abs(p.z)<.324||p.y<.32||p.y>.78)return 0.;
  float a=abs(p.x);
  ${Object.entries(contours).map(([i,[front,rear]])=>
    'if(family=='+gl(i)+'){if(p.z<0.){'+testRow(front)+'}else{'+testRow(rear)+'}}').join('\n  ')}
  return 0.;
}`
