function wyt(){let e=new Dn;e.background=new P(13158352),e.fog=new xee(13945016,57,113);let t=new Za(63,1,.055,125),n=Array.from({length:6},()=>[]),r=new xi,i=new Map,a=[],o=z(new L({color:xyt,roughness:.83}),`render`),s=new L({color:9402214,roughness:.56}),c=new L({color:8942954,metalness:.54,roughness:.34}),l=new L({color:3684153,roughness:.68}),u=new Ea({color:11982029,metalness:.05,roughness:.27,transparent:!0,opacity:.32,depthWrite:!1,side:2}),d=u.clone();d.opacity=.22;let f=new Dr({color:16771521}),p=new Dr({color:16775657}),m=applyFinish(__mzTHREE,Cyt(),'mallAtriumStone'),h=applyFinish(__mzTHREE,new L({color:16119285,emissive:16445677,emissiveIntensity:.07,side:1}),'mallAtriumPaint'),atriumFascia=applyFinish(__mzTHREE,new L({color:16316153,emissive:16445677,emissiveIntensity:.11}),'mallAtriumPaint'),g=new L({color:10397350,metalness:.52,roughness:.37}),_=new L({color:11901803,metalness:.35,roughness:.42}),v=[7702930,10383978,11967360,5729640,14405817,6845829].map(e=>new L({color:e,roughness:.91})),y=new L({color:5798219,roughness:.92}),b=new eo(16773088,1.46);b.position.set(-10,32,-38);
    const finishSoffit=h.onBeforeCompile,soffitProgram=h.customProgramCacheKey();
    h.customProgramCacheKey=()=>soffitProgram+'/cp-gallery-soffit';
    h.onBeforeCompile=(s,renderer)=>{
      finishSoffit.call(h,s,renderer);
      const varying='varying vec3 cpSoffit;\n';
      s.vertexShader=varying+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\ncpSoffit=vec3(position.xy,modelMatrix[3].y);');
      s.fragmentShader=varying+s.fragmentShader.replace('#include <opaque_fragment>',`
        vec2 cp=vec2(abs(cpSoffit.x),cpSoffit.y);
        float lip=(length((cp-vec2(0.,40.))/vec2(15.2,21.8))-1.)*18.;
        float bleed=1.-smoothstep(.14,1.22,lip);
        vec2 pair=vec2(cp.x-17.18,abs(mod(cp.y-2.,4.8)-2.4)-.25);
        float lamp=length(pair), aa=clamp(fwidth(lamp)*.55,.003,.15);
        float lens=1.-smoothstep(.079-aa,.079+aa,lamp);
        float trim=1.-smoothstep(.114-aa,.114+aa,lamp);
        outgoingLight+=vec3(.31,.206,.091)*bleed*bleed
           +vec3(.14,.13,.11)*(1.-smoothstep(.03,.64,lamp));
        outgoingLight=mix(outgoingLight,vec3(.12,.1,.08),trim);
        outgoingLight+=vec3(1.,.925,.811)*lens;
        // Small dark reveals beside the cove in historical Hefei atrium
        // views. Fit only the entrance arc of the existing 1F soffit.
        vec2 cpFoot=fwidth(cpSoffit.xy);
        float cpSpan=max(cpFoot.x,cpFoot.y);
        if(abs(cpSoffit.z-5.41)<.02 && cp.x<8. && abs(cp.y-19.)<2. && cpSpan<.08){
          float x=(floor(cp.x/2.2)+.5)*2.2;
          vec2 p=cp-vec2(x,40.-21.8*sqrt(1.036*1.036-x*x/(15.2*15.2)));
          float r=length(p), a=max(.002,.48*cpSpan);
          float rim=1.-smoothstep(.08-a,.08+a,r);
          float trimEdge=1.-smoothstep(.065-a,.065+a,r);
          float recess=1.-smoothstep(.046-a,.046+a,length(p-vec2(0.,.012)));
          outgoingLight*=1.-(.34*(rim-trimEdge)+.81*recess)*(1.-smoothstep(.025,.08,cpSpan));
        }
        #include <opaque_fragment>`);
    };let x=new Wa(15397631,13875358,1.65);e.add(b,x);function S(e,t,n,a,o,s,c,l=0,u=0){let d=i.get(c)??[];d.push(r.clone().scale(a,o,s).rotateX(u).rotateY(l).translate(e,t,n)),i.set(c,d)}function C(e,t,n,r,i,a){let o=t[0]-e[0],s=t[1]-e[1];S((e[0]+t[0])/2,n,(e[1]+t[1])/2,r,i,Math.hypot(o,s)+.019,a,Math.atan2(o,s))}function w(e,t,r,i,a){n[e].push([t,r,i/2,a/2])}function T(t,n,r,i,a,o,s=0,c=`#655747`){let l=new I(new ma(o,o*.25),Syt(t,n,c));if(t==='卡丁车探险乐园'&&n==='4F')kartFascia(__mzTHREE,l,t,n);l.position.set(r,i,a),l.rotation.y=s,e.add(l)}function E(t,n,r,i,a,o){let s=new Qa(i,a,o,2);return s.position.set(t,n,r),e.add(s),s}function D(t,n,r){let i=new Gi;if(i.moveTo(-34,0),i.lineTo(P5,0),i.lineTo(P5,76),i.lineTo(-34,76),i.closePath(),n){let e=new Wi;q5.forEach(([t,n],r)=>r?e.lineTo(t,-n):e.moveTo(t,-n)),e.closePath(),i.holes.push(e)}if(r){let e=new Wi,{x:t,front:n,back:a}=G5(r);e.moveTo(t-1.24,-n),e.lineTo(t+1.24,-n),e.lineTo(t+1.24,-a),e.lineTo(t-1.24,-a),e.closePath(),i.holes.push(e)}let a=new I(new ga(i),m);if(a.rotation.x=-Math.PI/2,a.position.y=t,e.add(a),n){let n=new I(a.geometry,h);n.rotation.x=a.rotation.x,n.position.y=t-.39,e.add(n)}}function O(t,n,r,i=!1){let a=i?1.38:1,c=new I(new Ci(.43*a,.33*a,.51*a,14),o);c.position.set(t,n+.255*a,r),e.add(c),S(t,n+.61*a,r,.07,.52*a,.07,s);let l=new fa(.39*a,1);for(let i=0;i<5;i++){let o=i*2.4,s=new I(l,y);s.scale.set(.72,.78,1.05),s.rotation.y=o,s.position.set(t+Math.cos(o)*.19*a,n+(.9+i*.075)*a,r+Math.sin(o)*.19*a),e.add(s)}}function k(e,t,n){let r=e*I5;S(t,r+.44,n,2.5,.13,.66,s);for(let e of[-1,1])S(t+e*.89,r+.22,n,.13,.43,.51,c);w(e,t,n,2.5,.67)}S(0,17.5,F5,68,35,.45,o);for(let e of[-1,1]){S(e*P5,19.7,-38,.42,30.6,76,o);for(let[t,n]of[[0,-1.5],[-6.4,F5]])S(e*P5,2.2,(t+n)/2,.42,4.4,t-n,o);let t=e*33.75,n=e<0?2:3;S(t,3.97,R5,.29,.22,5.16,c);for(let e of[-2.45,gyt])S(t,1.99,R5+e,.29,3.98,.2,c);S(e*32.2,3.8,R5,3.1,.32,5.32,o),S(e*31.9,3.61,R5,2.35,.045,.13,p),S(e*32.2,.018,R5,3.44,.035,4.64,_),T(n+` 号门`,`芙蓉路 · 出口`,e*31.95,3.48,R5,3.4,-e*Math.PI/2,`#5a5a50`),S(e*20,17.5,0,28,35,.35,o)}S(0,19.5,0,12,31.8,.32,o);for(let e of[-5.2,-2.7,2.7,5.2])S(e,1.97,-.12,.095,3.94,.12,c);for(let e of[-1,1])S(e*3.9,1.95,-.1,2.37,3.85,.03,d);S(0,4.1,-.13,10.5,.25,.37,c),T(`1 号门`,`金寨路 · 出口`,0,4.05,-.42,5.15,Math.PI,`#765248`),T(`正大广场`,`SUPER BRAND MALL`,0,4.67,-9.3,4.50,0,`#70534d`),T(`二号门 ◀    ▶ 三号门`,`芙蓉路 · FURONG ROAD`,0,3.53,-9.30,4.30,0,`#50544e`);let A=new yn;e.add(A);let ee=hyt(S,w,A);function te(e,t,n,r,i){let u=e*I5,p=t*24,m=t*29,h=-t*Math.PI/2,g=i?.accent??(t>0?`#5e625b`:`#786052`);S(m,u+.035,n,10,.07,12.1,s);for(let t of[-6,6])S(m,u+2.23,n+t,10,4.4,.19,o),w(e,m,n+t,10,.19);S(p,u+4.57,n,.37,.62,12.05,o),T(r,i?W5[e]:e===0?`购物 · 1F`:`餐饮 · 2F`,p-t*.21,u+4.24,n,4.2,h,g);for(let t of[-1,1]){let r=n+t*4.01;S(p,u+1.65,r,.034,3.3,3.55,d),S(p,u+1.65,n+t*2.2,.08,3.3,.08,c),w(e,p,r,.13,3.54)}if(S(m,u+4.1,n,8.9,.13,11.7,o),S(m,u+4.01,n,5.7,.046,.11,f),i)ee.detail(e,t,n,i.kind);else if((Math.abs(n+25.2)<.01||Math.abs(n+49.6)<.01)&&a.push(E(m,u+3.62,n,16766630,45,15)),e===0){for(let r of[-3.6,2.7]){S(t*30,u+.63,n+r,2.1,1.26,.77,l),w(e,t*30,n+r,2.1,.8);let i=v[(Math.round(-n)+t+7)%v.length];for(let e=0;e<5;e++)S(t*(29.22+e*.38),u+1.31,n+r,.26,.14,.48,v[(e+Math.round(-n))%v.length]);S(t*31.6,u+1.45,n+r,.22,2,.32,i)}S(t*32.2,u+.55,n+.45,1.5,1.1,1.85,o),w(e,t*32.2,n+.45,1.5,1.85)}else{for(let r of[-3.6,2.8]){S(t*29.5,u+.73,n+r,1.18,.12,1.35,s),S(t*29.5,u+.35,n+r,.12,.7,.12,c);for(let e of[-1,1])S(t*29.5+e*.87,u+.43,n+r,.52,.1,.52,v[(Math.round(-n)+2)%v.length]);w(e,t*29.5,n+r,2.35,1.4)}S(t*32,u+.52,n,1.36,1.04,3.4,l),w(e,t*32,n,1.36,3.4)}}function ne(e,t){let n=z5.z+z5.halfWidth,r=z5.z-z5.halfWidth,i=Math.min(e[1],t[1]),a=Math.max(e[1],t[1]);if(i>=n||a<=r)return[[e,t]];let o=e[1]<t[1]?e:t,s=o===e?t:e,c=e=>[It.lerp(o[0],s[0],(e-i)/(a-i)),e],l=[];return i<r&&l.push([o,c(r)]),a>n&&l.push([c(n),s]),l}let re=[[`咖啡`,`轻食`],[`运动用品`,`徽味餐厅`],[`服饰`,`甜品`],[`生活选物`,`茶饮`],[`书与文创`,`家常菜`]];for(let e=0;e<6;e++){let t=e*I5;if(D(t,e>0,U5.find(t=>t.upper===e)),e>0){for(let n=0;n<q5.length;n++){let r=q5[n],i=q5[(n+1)%q5.length];C(r,i,t-.19,.35,.4,atriumFascia),C(r,i,t-.406,.158,.032,f);let a=e===1?ne(r,i):[[r,i]];for(let[e,n]of a)C(e,n,t+.57,.034,1.03,t===I5?d:u),C(e,n,t+1.11,.058,.054,c),t===I5&&C(e,n,t+.05,.058,.092,c);n%4==0&&(e!==1||Math.abs(r[1]-z5.z)>=z5.halfWidth)&&S(r[0],t+.55,r[1],.069,1.12,.071,c)}for(let e of[-1,1])S(e*28,t-.19,-38,12,.42,76,o)}for(let n of[-19.8,19.8])for(let r of[-14,-50,-69])S(n,t+2.9,r,.65,5.76,.73,o),S(n,t+.16,r,.76,.3,.85,c),w(e,n,r,.76,.85);for(let n of[-1,1]){if(e<2)for(let t=0;t<re.length;t++)te(e,n,-13-t*12.2,e===0&&t===0?plazaTenant(e,n).name:re[(t+ +(n===1))%re.length][e]);else{let t=pyt[e];for(let r=0;r<3;r++){let i=t[r+(n===1?0:3)];te(e,n,-21-r*17.6,i.name,i)}}S(n*21,t+5.38,-37,1.2,.24,70,o),S(n*21,t+5.24,-37,.09,.046,69,p)}for(let[n,r]of[[-11,-13],[10,-66],[-19,-58]])O(n,t,r),w(e,n,r,.91,.91);k(e,12,-15),k(e,-10,-67),e>0&&(T(W5[e],`电梯 · 1F–7F`,2.6,t+2.42,-11.6,2.76,-Math.PI/2,`#645148`),S(2.72,t+1.25,-11.6,.13,2.5,.89,c),w(e,2.72,-11.6,.24,.93))}let ie=new Ea({color:11324104,transparent:!0,opacity:.43,roughness:.32,metalness:.1,depthWrite:!1,side:2});for(let e of[-1,1]){let t=z5.z+e*z5.halfWidth;S(0,5.71,t,z5.halfLength*2,.17,.12,g),S(0,6.33,t,z5.halfLength*2,1.06,.047,u),S(0,6.87,t,z5.halfLength*2,.064,.076,c),S(0,5.64,t,z5.halfLength*2,.037,.032,p)}for(let e=-9;e<=9;e++){let t=e*1.5;if(S(t,5.734,z5.z,.073,.13,z5.halfWidth*2,g),e<9&&S(t+.75,5.781,z5.z,1.43,.036,z5.halfWidth*2-.1,ie),e%2==0)for(let e of[-1,1])S(t,6.33,z5.z+e*z5.halfWidth,.064,1.06,.07,c)}for(let e of[-1,1])T(`玻璃栈道`,`2F · 中庭`,e*14.3,8.66,z5.z,3.3,e*Math.PI/2,`#505b5a`);ee.finish();const mallDetails=mallInterior(__mzTHREE,e,w,__mzMedia,__mzNeighborhoods.materials,__mzPerson);let ae=[-19,-54].map(e=>E(23,16.24,e,16767936,53,15)),oe=new L({color:12572640,emissive:11782623,emissiveIntensity:.38,metalness:.14,roughness:.3});S(0,34.84,-40,44,.22,52,oe);for(let e=-22;e<=22;e+=4)S(e,34.68,-40,.19,.37,52,c);for(let e=-66;e<=-14;e+=4)S(0,34.65,e,44,.4,.15,o);S(0,34.9,-7,68,.4,14,o),S(0,34.9,-72,68,.4,12,o);for(let e of[-1,1])S(e*28,34.9,-40,12,.4,52,o);
const cpEscalators=new Map(),cpEscMaterials=new WeakMap(),cpEscCount=42,cpEscBeltMPS=.52;
 // Opt in a tested, already-existing connection. "native-pad" keeps the
 // specialist upper hall plate; "full" uses the new inlay only on plain plates.
 const cpEscFacadeProfile=new Map([[H5,'full'],[vyt,'native-pad'],...yyt.map(link=>[link,'full'])]);
function cpEscalatorPart(lane,kind,flow,x,y,z,w,h,d,tilt=0){
  const part=r.clone().scale(w,h,d).rotateX(tilt).translate(x,y,z),pos=part.getAttribute('position');
  const strip=new Float32Array(pos.count*2);
  for(let j=0;j<pos.count;j++){
    strip[j*2]=kind;
    strip[j*2+1]=flow(pos.getY(j),pos.getZ(j));
  }
  part.setAttribute('cpEscPart',new F(strip,2));
  if(!i.has(lane.mat))i.set(lane.mat,[]);
  i.get(lane.mat).push(part);
}
function cpEscalator(link,mat){
  const [x,z]=link.bottom,dz=link.top[1]-z,rise=(link.upper-link.lower)*I5;
  const phase={value:0},run={value:new Zt(x,z,dz,rise)};
  const lane={link,mat,phase,span:Math.hypot(dz,rise),dir:1,landing:null};
  cpEscalators.set(link,lane);cpEscMaterials.set(mat,lane);
  const standard=mat.onBeforeCompile,key=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+'|mall-escalator-1';
  mat.onBeforeCompile=(shader,renderer)=>{
    standard.call(mat,shader,renderer);
    shader.uniforms.cpEscPhase=phase;shader.uniforms.cpEscRun=run;
    const decl=`attribute vec2 cpEscPart;
uniform float cpEscPhase;
uniform vec4 cpEscRun;
varying vec4 cpEsc;
varying float cpEscFace;`;
    shader.vertexShader=decl+'\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      if(cpEscPart.x<.5){
        // Identical pitch cells wrap without a missing tread at either landing.
        float slip=(fract(cpEscPhase+.5)-.5)/42.;
        transformed.z+=slip*cpEscRun.z;
        transformed.y+=slip*cpEscRun.w;
      }
      cpEsc=vec4(position.x-cpEscRun.x,(transformed.z-cpEscRun.y)/cpEscRun.z,cpEscPart);
      cpEscFace=normal.y;`);
    shader.fragmentShader=`uniform float cpEscPhase;
uniform vec4 cpEscRun;
varying vec4 cpEsc;
varying float cpEscFace;
`+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      {
        float above=smoothstep(.58,.94,cpEscFace);
        if(cpEsc.z<.5){
          float cap=.205/abs(cpEscRun.z);
          if(cpEsc.y<cap||cpEsc.y>1.-cap)discard;
          float ribs=cpEsc.x*20.;
          float furrow=1.-smoothstep(.08,.21+fwidth(ribs),abs(fract(ribs)-.5));
          float fine=1.-smoothstep(.07,.25,fwidth(ribs));
          diffuseColor.rgb*=1.+above*(.12-.31*furrow)*fine-(1.-above)*.08;
          float edge=smoothstep(.827,.838,abs(cpEsc.x))*(1.-smoothstep(.867,.885,abs(cpEsc.x)));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.43,.295,.066),edge*above*.83);
        }else if(cpEsc.z<1.5){
          float beltPoint=abs(fract(cpEsc.w-cpEscPhase)-.5);
          float beltMark=(1.-smoothstep(.055,.18+fwidth(cpEsc.w),beltPoint))*
                         (1.-smoothstep(.16,.40,fwidth(cpEsc.w)));
          // Rubber has moving pressure/wear highlights, not a luminous arrow.
          diffuseColor.rgb*=.92+.26*beltMark;
        }else{
          float rib=cpEsc.x*24.;
          float grip=1.-smoothstep(.11,.32+fwidth(rib),abs(fract(rib)-.5));
          float crossGrain=cpEsc.w*37.+cpEsc.x*sign(sin(cpEsc.x*43.))*11.;
          float stipple=1.-smoothstep(.08,.27+fwidth(crossGrain),abs(fract(crossGrain)-.5));
          float silver=.285-.092*grip*(1.-smoothstep(.09,.37,fwidth(rib)))+.023*stipple;
          float seam=smoothstep(.286,.293,cpEsc.w)*(1.-smoothstep(.316,.327,cpEsc.w));
          vec3 satin=vec3(silver*.92,silver,silver*1.06);
          diffuseColor.rgb=mix(satin,vec3(.49,.327,.061),seam*above*.93);
        }
      }`);
    // Three declares roughnessFactor after color_fragment. Keep the belt gloss
    // adjustment after the stock roughness chunk; it must not precede it.
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        if(cpEsc.z>.5&&cpEsc.z<1.5){
          float track=1.-smoothstep(.055,.18+fwidth(cpEsc.w),abs(fract(cpEsc.w-cpEscPhase)-.5));
          roughnessFactor=mix(roughnessFactor,.45,track*.32);
        }`);
  };
  return lane;
}
function cpEscalatorEnd(lane,x,y,z,outward,high,facade){
  // Steering curve is just a skin on each original handrail end; the run and
  // original H5 trigger are untouched. Low-cost cubic sampled as short strips.
  const tangent=(high?1:-1)*5.8/Math.abs(lane.link.top[1]-lane.link.bottom[1]);
  const base=high?42:0,follow=high?1:-1;
  for(const side of [-1,1]){
    const rail=x+side*.96;
    let a=[z,y+.96],dist=0;
    for(let j=1;j<=10;j++){
      const t=j/10,k=1-t;
      const b=[z+outward*(3*k*k*t*.196+3*k*t*t*.313+t*t*t*.078),
        y+.96+3*k*k*t*.196*tangent-3*k*t*t*.520-t*t*t*.667];
      const dz=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dz,dy);
      const centreZ=(a[0]+b[0])*.5,centreY=(a[1]+b[1])*.5,path=dist+length*.5;
      const flow=(yy,zz)=>base+follow*(path+((zz-centreZ)*dz+(yy-centreY)*dy)/length)*42/lane.span;
      cpEscalatorPart(lane,1,flow,rail,centreY,centreZ,.094,.071,length+.013,-Math.atan2(dy,dz));
      dist+=length;a=b;
    }
    S(rail,y+.28,z+outward*.088,.152,.34,.36,(facade==='native-pad'||(lane.link===H5&&!high))?g:c);
  }
  // The 1F–2F specialist landing already has satin texture and a yellow band.
  // Its original single plane gets in-shader inner teeth; never a second surface.
  if(facade==='native-pad')return;
  // A separate satin tread-to-floor insert over the plain stationary plate.
  // Its innermost edge remains inside the existing .82 m landing plate.
  const comb=(_y,zz)=>(zz-z)*-outward;
  cpEscalatorPart(lane,2,comb,x,y+.0445,z,1.81,.005,.735);
  for(let j=0;j<28;j++)
    cpEscalatorPart(lane,2,comb,x+(j-13.5)*.0615,y+.0446,z-outward*.376,.027,.0052,.051);
}
function cpEscalatorTick(dt,floor,x,z,ride){
  const step=Number.isFinite(dt)?Math.max(0,Math.min(.05,dt)):0;
  for(const lane of cpEscalators.values()){
    const e=lane.link;
    const distance=p=>Math.hypot(x-p[0],z-p[1]);
    if(ride?.connection===e){
      lane.dir=ride.from===e.lower?1:-1;
      lane.landing=lane.dir===1?e.upper:e.lower;
    }else if(lane.landing!==null){
      const pad=lane.landing===e.lower?e.bottom:e.top;
      if(floor!==lane.landing||distance(pad)>3.9)lane.landing=null;
    }
    if(lane.landing===null&&ride?.connection!==e){
      if(floor===e.lower&&distance(e.bottom)<3.9)lane.dir=1;
      else if(floor===e.upper&&distance(e.top)<3.9)lane.dir=-1;
    }
    lane.phase.value=(lane.phase.value+lane.dir*cpEscBeltMPS*step*cpEscCount/lane.span)%1;
  }
}
function se(e){let{bottom:[t,n],top:[,r],lower:i,upper:a}=e,o=i*I5,s=a*I5,d=(o+s)/2,f=(n+r)/2,p=Math.atan(I5/(n-r)),m=Math.hypot(I5,r-n);const cpTreads=e===vyt,cpStep=l.clone();
    if(cpTreads){
      // Only the +Z risers get soft bounce. Keep the brighter lower
      // run restrained and fade the nosing relief at a few pixels.
      cpStep.customProgramCacheKey=()=>'cp-1f-riser';
      cpStep.onBeforeCompile=shader=>{
        const decl=`varying float cpRiser;
varying float cpHeight;
`;
        shader.vertexShader=decl+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
          cpRiser=normal.z>.99?uv.y:-1.;
          cpHeight=position.y;
          if(cpEscPart.x>.5)cpRiser=-1.;`);
        shader.fragmentShader=decl+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
          float cpFace=step(0.,cpRiser);
          float cpFade=1.-smoothstep(.125,.29,fwidth(cpRiser));
          float cpNose=smoothstep(.46,.98,cpRiser)-.36;
          float cpBounce=smoothstep(1.62,2.12,cpHeight);
          diffuseColor.rgb*=1.+(.18+.32*cpBounce)*cpFace;
          totalEmissiveRadiance+=vec3(cpFace*((.013+.010*cpBounce)+(.012+.013*cpBounce)*cpNose*cpFade));`);
      };
      S(t,d-.06*Math.cos(p),f-.06*Math.sin(p),1.78,.20,m,g,0,p);
      for(const side of [-1,1])S(t+side*.975,d,f,.17,.32,m,g,0,p);
    }else if(yyt.includes(e)){
      // Upper runs: recess only the existing steel core. The rim shoulders
      // and the old underside stay put; the moving horizontal steps sit above it.
      S(t,d-.105*Math.cos(p),f-.105*Math.sin(p),1.78,.11,m,g,0,p);
      for(const side of [-1,1])S(t+side*.975,d,f,.17,.32,m,g,0,p);
    }else S(t,d,f,2.12,.32,m,g,0,p);const lane=cpEscalator(e,cpStep),showcase=cpEscFacadeProfile.get(e);
    for(const side of [-1,1]){
      const x=t+side*.96;
      if(showcase){
        const panels=8;
        for(let j=0;j<panels;j++){
          const v=(j+.5)/panels;
          S(x,It.lerp(o,s,v)+.54,It.lerp(n,r,v),.039,.72,m/panels-.010,u,0,p);
        }
        S(t+side*.981,d+.171,f,.105,.295,m,g,0,p);
        S(t+side*.956,d+.305,f,.025,.028,m,c,0,p);
      }else S(x,d+.48,f,.039,.91,m,u,0,p);
      cpEscalatorPart(lane,1,(_y,z)=>(z-n)/(r-n)*cpEscCount,x,d+.96,f,.094,.074,m,p);
      for(const [z,y] of [[n,o],[r,s]])S(x,y+.41,z,.09,.82,.11,c);
    }
    for(let j=0;j<cpEscCount;j++){
      const v=(j+.5)/cpEscCount;
      cpEscalatorPart(lane,0,()=>0,t,It.lerp(o,s,v)+(cpTreads?.052:.08),It.lerp(n,r,v),
          1.78,cpTreads?.16:.104,Math.abs(r-n)/cpEscCount);
    }
    if(showcase){
      const direction=Math.sign(r-n);
      cpEscalatorEnd(lane,t,o,n,-direction,false,showcase);
      cpEscalatorEnd(lane,t,s,r,direction,true,showcase);
    }
    let cpPad=_;
    if(cpTreads){
      const satin=interiorFinish(__mzTHREE,'mallSatinTrim');
      cpPad=new L({map:satin.map,roughnessMap:satin.roughnessMap,color:0xd6e8ff,roughness:.57,metalness:.29});
      cpPad.defines.MZ_INTERIOR_FINISH=1;
      cpPad.customProgramCacheKey=()=>showcase==='native-pad'?'cp-landing-v1|inner-teeth':'cp-landing-v1';
      cpPad.onBeforeCompile=s=>{
        const decl=`varying vec3 cpPadLocal;
`;
        s.vertexShader=decl+s.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
          vMapUv=vRoughnessMapUv=uv*vec2(3.,4.);
          cpPadLocal=vec3((uv-.5)*vec2(2.1,position.y>3. ? .82 : -.82),normal.y);`);
        s.fragmentShader=decl+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
          {
          vec2 q=cpPadLocal.xy, d=max(fwidth(q),vec2(.0004));
          float a=.55*d.y, b=max(d.x,d.y), x=abs(q.x);
          float band=(1.-smoothstep(-a,a,abs(q.y-.09)-.03))
            *(1.-smoothstep(.86-d.x,.86+d.x,x))*(1.-smoothstep(.03,.13,d.y));
          float grain=.105*cos(285.6*q.x)*(1.-smoothstep(.004,.009,d.x))*(1.-smoothstep(.82,.86,x));
          float stud=length(vec2(x-.91,q.y-.325));
          float screw=(1.-smoothstep(.016-.5*b,.016+.5*b,stud))*(1.-smoothstep(.01,.019,b));
          if(cpPadLocal.z>.99)diffuseColor.rgb=mix(diffuseColor.rgb*(1.+grain-.51*screw),vec3(.88,.5,.027),band);
          ${showcase==='native-pad'?`
          // Inner throat q.y is negative at BOTH native caps; the outer
          // yellow band is positive. Keep all existing satin/cross-plate work.
          float infeed=smoothstep(.267,.287,-q.y)*(1.-smoothstep(.382,.408,-q.y));
          float toothCoord=q.x/.0615;
          float cut=1.-smoothstep(.083,.205+fwidth(toothCoord),abs(fract(toothCoord)-.5));
          float toothAA=1.-smoothstep(.085,.33,fwidth(toothCoord));
          if(cpPadLocal.z>.99)diffuseColor.rgb*=1.+infeed*toothAA*(1.-band)*(.065-.29*cut);
          `:''}
          }`);
      };
    }
    for(let[e,i]of[[n,o],[r,s]])S(t,i+.022,e,2.1,.044,.82,cpPad);let{front:h,back:v}=G5(e);for(let e of[-1,1])S(t+e*1.24,s+.54,(h+v)/2,.035,1.07,h-v,u),S(t+e*1.24,s+1.09,(h+v)/2,.059,.055,h-v,c);let y=n>r?h:v;S(t,s+.54,y,2.46,1.07,.035,u),S(t,s+1.09,y,2.46,.055,.059,c)}for(let e of U5)se(e);for(let{bottom:e,top:t,lower:n,upper:r}of yyt)T(`扶梯`,`上 `+W5[r],e[0],n*I5+3.7,e[1]-1.8,2.5),T(`扶梯`,`下 `+W5[n],t[0],r*I5+3.7,t[1]+1.8,2.5,Math.PI);T(`扶梯`,`2F`,19.9,3.7,-32,2.5,0),T(`扶梯`,`1F`,19.9,9.52,-40,2.5,Math.PI),T(`永辉超市`,`B1  ↓`,-19,3.25,-20.1,4.8,0,`#955644`),T(`观光电梯`,`7F 影城 · 屋顶露台`,2.6,2.42,-11.6,2.76,-Math.PI/2,`#645148`),S(2.72,1.25,-11.6,.13,2.5,.89,c),w(0,2.72,-11.6,.24,.93);let ce=new Pi(Array.from({length:100},(e,t)=>{let n=t/99,r=n*Math.PI*8.4;return new N(3+4.1*Math.cos(r),28.4*(1-n)+.54,-44+4.1*Math.sin(r))}));{
      const tube=new ya(ce,114,.47,10,!1),uv=tube.attributes.uv,
        sheet=interiorFinish(__mzTHREE,'mallSatinTrim'),length=ce.getLength()/1.12;
      for(let k=0;k<uv.count;k++)uv.setXY(k,uv.getX(k)*length,uv.getY(k)*6);
      const shell=new L({map:sheet.map,roughnessMap:sheet.roughnessMap,
        color:0xd6e8ff,roughness:.54,metalness:.34});
      shell.defines.MZ_INTERIOR_FINISH=1;
      shell.customProgramCacheKey=()=>'cp-slide-satin';
      shell.onBeforeCompile=s=>{
        s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
          float cpElevation=dot(reflect(-normalize(vViewPosition),normal),viewMatrix[1].xyz);
          float cpLobe=1.-smoothstep(.018,.31,abs(cpElevation-.24));
          outgoingLight+=vec3(.026,.03,.034)*(.5+.5*cpElevation)
            +vec3(.077,.07,.058)*cpLobe*(1.-smoothstep(.06,.29,fwidth(cpElevation)));
          #include <opaque_fragment>`);
      };
      e.add(new I(tube,shell))
    };for(let e of[-2.1,-.55,1,2.55])S(3+2.65*Math.cos(e),13.55,-44+2.65*Math.sin(e),.15,27.1,.15,c);for(let e of[-1,1])S(3+e*5.25,.42,-44,.1,.84,10.5,c),S(3,.42,-44+e*5.25,10.5,.84,.1,c);w(0,3,-44,10.65,10.65);for(let e of[-25,-55])E(0,11,e,16770751,135,31);E(0,5.05,-5.7,16773587,48,13);for(let[t,n]of i){let r=Ss(n);
    if(r){
      const mesh=new I(r,t),lane=cpEscMaterials.get(t);
      if(lane){
        r.computeBoundingSphere();
        r.boundingSphere.radius+=lane.span/cpEscCount*.5;
        mesh.name='正大广场 · 扶梯运行带 '+W5[lane.link.lower]+'↔'+W5[lane.link.upper];
      }
      e.add(mesh);
    }
    for(let e of n)e.dispose()}r.dispose();let le=Array.from({length:34},(t,n)=>{let r=ip(18+n);return e.add(r),{person:r,floor:n<14?+(n%3==0):2+Math.floor((n-14)/5),side:n%2==0?-1:1,phase:n*.618}}),ue=uyt();ue.root.position.y=-5.8,ue.root.visible=!1,e.add(ue.root);let de=!1,fe=0,pe=0,me=-2.4,he=Math.PI,ge=0,_e=0,ve=0,ye=0,be,xe,Se,Ce,cpDepart;function we(e,n=!1){cpDepart=void 0,fe=e,e===6?(Se??=dyt(),[pe,me]=n?[10,-4.6]:[0,-6.4]):e===-1?(pe=-18,me=-38):e===0?(pe=0,me=-2.4):[pe,me]=B5,he=Math.PI,ge=_e=ve=0,t.position.y=e===6?1.68:e*I5+1.68}function Te(e=0,t=!1,n=1){ue.service.reset();de=!0,ye=0,be=xe=void 0,we(e,t),e===0&&n!==1&&(pe=n===2?-31.8:31.8,me=R5,he=n===2?Math.PI/2:-Math.PI/2),Se?.restart()}function Ee(){de=!1,be=xe=cpDepart=void 0}function De(){let e=fe===6?_yt:fe>=0?B5:void 0;return e&&Math.hypot(pe-e[0],me-e[1])<2.6}function Oe(){return fe===6&&Math.hypot(pe-V5[0],me-V5[1])<2.75}function ke(){return fe===6&&Math.abs(pe)<2.35&&me<-36&&me>-59}function Ae(){if(fe===0){if(me>-5.1&&Math.abs(pe)<3.7)return 1;if(Math.abs(me-R5)<gyt&&Math.abs(pe)>29.4)return pe<0?2:3}}function je(){return U5.find(({lower:e,upper:t,bottom:n,top:r})=>{let i=fe===e?n:fe===t?r:void 0;return i&&Math.hypot(pe-i[0],me-i[1])<2.6})}function Me(e){if(fe===-1||e.lower===0&&fe===1)return`回一层 F`;if(e.lower===-1)return`下 B1 F`;if(e.upper===1)return`上二层 F`;let t=fe===e.lower;return(t?`上 `:`下 `)+W5[t?e.upper:e.lower]+` F`}function Ne(e){return!De()||be||xe||!Number.isInteger(e)||e<0||e>6||e===fe?!1:(Ce??=fyt(),xe={from:fe,destination:e,elapsed:0,duration:2.2+Math.abs(e-fe)*.4},ge=_e=ve=0,!0)}const atDesk=()=>fe===0&&Math.abs(pe+4.7)<2.8&&me>-19.6&&me<-17.4;
const exhibitAtPlayer=()=>fe===0?mallDetails.inspectExhibit(pe,me):null;
const kioskHere=()=>mallDetails.kiosk(fe,pe,me);
const servicePrompt=()=>kioskHere()?'选购 · '+kioskHere().name:fe===0&&mallDetails.shop(pe,me)?'逛绿光派对':fe===6?Se.lobby.prompt(pe,me):fe===-1?ue.service.prompt(pe,me):undefined;
function Pe(){if(be||xe)return;
  if(kioskHere()){storeCounter(kioskHere(),__mzDispatch);return;}
  if(fe===0&&mallDetails.shop(pe,me)){__mzParty.open('shop');return;}
  const ding=()=>__mzAudio.playGateScan();
  if(fe===-1&&ue.service.use(pe,me,ye,__mzGame.showToast,ding))return;
  if(fe===6){
    const action=Se.lobby.use(pe,me,ye,__mzGame.showToast,ding);
    if(action==='sit'){
      he=Math.PI;ge=_e=ve=0;
      if(!Se.playing)Se.toggle();
    }
    if(action)return;
  }
  const display=exhibitAtPlayer();
  if(display){__mzGame.showToast(display.name,display.detail);return;}
  if(atDesk()){__mzGame.showToast('中庭服务台','观光电梯在一号门内侧。B1 生鲜，3F 亲子，5–6F 餐饮，7F 影城。');return;}let e=Ae();if(e)return e;if(Oe())return`terrace`;if(De()){Ne(fe===0?6:0);return}if(ke()){Se?.toggle();return}let t=je();if(t){let{bottom:e,top:n,lower:r}=t;[pe,me]=fe===r?e:n,he=(fe===r?n[1]-e[1]:e[1]-n[1])>0?0:Math.PI,ge=_e=ve=0,be={connection:t,from:fe,progress:0}}}function Fe(e,t,center){ge-=e*.006,_e=center?0:It.clamp(_e-t*.003,-1.48353,1.48353)}function Ie(e,t,floor=fe){if(floor===6)return Se.clear(e,t,K5);if(Math.abs(e)>33.68||t<-75.68||t>(floor===-1?-13.32:-.25))return!1;let r=floor===1&&Math.abs(e)<=z5.halfLength&&Math.abs(t-z5.z)<=z5.halfWidth-K5;if(floor>0&&!r&&Math.hypot(e/(L5.rx+K5),(t-L5.z)/(L5.rz+K5))<1||floor===0&&t>-1&&Math.abs(e)>2.7)return!1;for(let n of U5){let{bottom:r,top:i,lower:a,upper:o}=n;if(floor===o){let{x:r,front:i,back:a}=G5(n);if(Math.abs(e-r)<1.56&&t>a-K5&&t<i+K5)return!1}if(floor===a&&Math.abs(e-r[0])<1.31&&t>Math.min(r[1],i[1])+.65&&t<Math.max(r[1],i[1])-.65)return!1}return(floor===-1?ue.barriers:n[floor]).every(([n,r,i,a])=>Math.abs(e-n)>i+K5||Math.abs(t-r)>a+K5)}function cpNeedsEscalatorTurn(heading,direction){
  return Math.cos(heading)*direction<.89;
}
function cpTryEscalator(x0,z0,forward){
  if(cpDepart&&(cpDepart.floor!==fe||Math.abs(pe-cpDepart.x)>1.05||(me-cpDepart.z)*cpDepart.out>1.13))cpDepart=void 0;
  if(!forward||ve<=0||be||xe)return false;
  for(const link of U5){
    if(cpDepart?.link===link)continue;
    const lower=fe===link.lower;
    if(!lower&&fe!==link.upper)continue;
    const from=lower?link.bottom:link.top,to=lower?link.top:link.bottom;
    const run=to[1]-from[1],sign=Math.sign(run);
    // Only the west H5 landing on 1F accepts a same-step side entry onto the tread.
    if(cpNeedsEscalatorTurn(he,sign)||((link!==H5||lower)&&Math.abs(x0-from[0])>.51)||Math.abs(pe-from[0])>.51)continue;
    const p=(z0-from[1])*sign,q=(me-from[1])*sign;
    if(p>=.08||q<.08||q>.33||q-p<.002||!Ie(x0,z0)||!Ie(pe,me))continue;
    const next=lower?link.upper:link.lower;
    // Keep the original barriers and ensure the same off-center feet can actually dismount.
    if(![0,.27,.54,.81,1.14].every(m=>Ie(pe,to[1]+sign*m,next)))continue;
    const progress=q/Math.abs(run);
    be={connection:link,from:fe,progress,beltTravelSeconds:Math.hypot(run,(link.upper-link.lower)*I5)/cpEscBeltMPS};
    ve=0;
    return (lower?link.lower+progress:link.upper-progress)*I5;
  }
  return false;
}
function Le(n,r,i,o,s){if(ye+=o,r!==t.aspect&&(t.aspect=r,t.updateProjectionMatrix()),xe){xe.elapsed+=o;let{from:e,destination:r,elapsed:i,duration:a}=xe;if(i>=a)we(r),r===0&&([pe,me]=B5,he=0),xe=void 0;else{let o=It.clamp(i/a,0,1),s=Math.round(It.lerp(e,r,o));return Ce.show(W5[s]),t.position.set(0,1.68,-.18),t.lookAt(0,1.92,-3.16),n.render(Ce.scene,t),{exit:void 0,mode:`正大广场 · 电梯`,button:`电梯运行中`}}}let c=fe===6?Se.levelAt(me):fe*I5;if(be){let{connection:{bottom:e,top:t,lower:n,upper:r},from:i}=be;be.progress=Math.min(1,be.progress+o/(be.beltTravelSeconds??6));let a=i===n?be.progress:1-be.progress;me=It.lerp(e[1],t[1],a),c=(n+a)*I5,be.progress>=1&&(fe=i===n?r:n,cpDepart={link:be.connection,from:i,floor:fe,x:pe,z:me,out:Math.sign((i===n?1:-1)*(t[1]-e[1]))},be=void 0)}else{let e=(e,t)=>Number(i.has(e)||i.has(t));he+=o*1.92*(e(`KeyA`,`ArrowLeft`)-e(`KeyD`,`ArrowRight`));let n=e(`KeyW`,`ArrowUp`)-e(`KeyS`,`ArrowDown`);ve=fe===6&&Se.lobby.seated?0:It.damp(ve,n*(i.has(`ShiftLeft`)?4.8:3),12,o);let r=pe+Math.sin(he)*ve*o,a=me+Math.cos(he)*ve*o;if(fe===0){if(a>-.45&&a>me&&Math.abs(r)<2.5)return{exit:1,mode:``,button:``};if(Math.abs(r)>33.55&&Math.abs(r)>Math.abs(pe)&&Math.abs(a-R5)<2.1300000000000003)return{exit:r<0?2:3,mode:``,button:``}}if(a>-.45&&a>me&&fe===6&&Math.abs(r-V5[0])<2.3)return{exit:`terrace`,mode:``,button:``};const cpX=pe,cpZ=me;Ie(r,me)&&(pe=r),Ie(pe,a)&&(me=a);const cpHeight=cpTryEscalator(cpX,cpZ,n>0);if(cpHeight!==false)c=cpHeight;fe===6&&(c=It.damp(t.position.y-1.68,Se.levelAt(me),22,o))}let l=he+ge;if(t.position.set(pe,c+1.68,me),t.lookAt(pe+Math.sin(l)*8,c+1.68+Math.tan(_e)*8,me+Math.cos(l)*8),fe===6){if(Se.lobby.seated){
        const [x,y,z]=Se.lobby.view;
        t.position.set(x,y,z);t.lookAt(x+Math.sin(l)*8,y+Math.tan(_e)*8,z+Math.cos(l)*8);
      }
      Se.update(t,ye);let e=n.toneMapping;n.toneMapping=7;try{n.render(Se.scene,t)}finally{n.toneMapping=e}const service=servicePrompt();
      const roof=Oe(),lift=De();
      let r=roof?`去屋顶露台 F`:lift?`回一层 F`:service?service+' F':ke()?Se.playing?`暂停放映 F`:`开始放映 F`:`影城内步行`;
      const mallLiftFloor=!roof&&lift&&!be&&!xe&&!service?0:void 0;
      return{exit:void 0,mode:`正大广场 · `+byt[6],button:r,mallLiftFloor}}ue.root.visible=fe===-1||be?.connection===H5||fe===0&&Math.abs(pe-H5.top[0])<6&&Math.abs(me-H5.top[1])<22,ue.root.visible&&ue.update(t,ye);cpEscalatorTick(o,fe,pe,me,be);mallDetails.update(fe,t,ye);let groundGuest=0;for(let{person:e,floor:n,side:r,phase:i}of le){if(e.visible=fe>=0&&Math.abs(n-fe)<=2,!e.visible)continue;if(!n){mallDetails.guest(groundGuest++,e,t,ye,i);continue;}let a=(ye*.022+i)%2,o=-12-Math.min(a,2-a)*54;e.position.set(r*(16.5+i%1*1.9),n*I5+.02,o),e.userData.face(t,a<1?Math.PI:0,ye+i,!0)}let u=fe>=2;for(let e of a)e.visible=!u;for(let e of ae)e.visible=u,e.position.x=pe<0?-23:23,e.position.y=c+4.64;b.intensity=s?.42:1.46,x.intensity=s?1.35:1.65,oe.emissiveIntensity=s?.11:.38;let d=n.toneMapping;n.toneMapping=7;try{n.render(e,t)}finally{n.toneMapping=d}let f=je(),p=Ae(),service=servicePrompt(),lift=De();
    const sameDeparture=!!f&&cpDepart?.link===f&&cpDepart.floor===fe;
    let escalatorHud;
    if(f&&!be&&!p&&!lift&&!service&&!atDesk()&&!exhibitAtPlayer()){
      if(sameDeparture)escalatorHud={hint:'已到 '+W5[fe]+'，请走下扶梯',shortcut:''};
      else{
        const up=fe===f.lower,route=(up?'上 ':'下 ')+W5[up?f.upper:f.lower];
        const direction=Math.sign((up?1:-1)*(f.top[1]-f.bottom[1]));
        const hint=cpNeedsEscalatorTurn(he,direction)?'先转向扶梯，踏上后自动':'踏上扶梯，自动';
        escalatorHud={hint:hint+route,shortcut:'快捷'+route};
      }
    }
    // The current door is the one Ae()/Pe() can actually use here, not the arrival door.
    const mallExitDoor=fe===0&&p&&!be&&!xe&&!service&&!atDesk()&&!exhibitAtPlayer()?p:0;
    // Pe() uses the public lift only after doors and local services.
    const mallLiftFloor=fe===0&&lift&&!p&&!be&&!xe&&!service&&!atDesk()&&!exhibitAtPlayer()?6:void 0;
    return{exit:void 0,mode:be?`正大广场 · 扶梯`:`正大广场 · `+byt[fe],escalatorHud,mallExitDoor,mallLiftFloor,
      button:be?`扶梯运行中`:p?p===1?`出正大广场 F`:`从 `+p+` 号门出商场 F`:lift?fe===0?`乘电梯去七楼 F`:`回一层 F`:
        escalatorHud?(escalatorHud.shortcut?escalatorHud.shortcut+'（F）':'互动'):
        f&&!sameDeparture?Me(f):service?service+` F`:atDesk()?`咨询服务台 F`:exhibitAtPlayer()?`查看岩石标本 F`:`商场内步行`}}function Re(e){let{width:t,height:r}=e.canvas,i=Math.min((t-22)/68,(r-32)/76),a=t/2,o=r-12;e.fillStyle=`#343536`,e.fillRect(0,0,t,r),e.fillStyle=`#a58f7b`,e.fillRect(a-P5*i,o+F5*i,68*i,76*i),fe===6?(e.fillStyle=`#343536`,e.fillRect(0,0,t,r),e.fillStyle=`#a58f7b`,e.fillRect(a-24*i,o-30*i,48*i,30*i),e.fillStyle=`#70515c`,e.fillRect(a-13.6*i,o-72*i,27.2*i,42*i)):fe>=0?(e.beginPath(),e.ellipse(a,o+L5.z*i,L5.rx*i,L5.rz*i,0,0,Math.PI*2),e.fillStyle=fe>0?`#424a48`:`#c3b5a0`,e.fill()):(e.fillStyle=`#a58f7b`,e.fillRect(a-P5*i,o+F5*i,68*i,63*i),e.strokeStyle=`#695843`,e.strokeRect(a-33*i,o-75*i,66*i,33*i)),fe===1&&(e.fillStyle=`#a6c7c3`,e.fillRect(a-z5.halfLength*i,o+(z5.z-z5.halfWidth)*i,z5.halfLength*2*i,z5.halfWidth*2*i)),fe===0&&(e.fillStyle=`#f7dc84`,e.font=`12px sans-serif`,e.fillText(`1`,a-3,o+10),e.fillText(`2`,a-P5*i,o+R5*i),e.fillText(`3`,a+P5*i-7,o+R5*i)),e.fillStyle=`#806a58`;for(let[t,r,s,c]of fe===6?[]:fe===-1?ue.barriers:n[fe])e.fillRect(a+(t-s)*i,o+(r-c)*i,s*2*i,c*2*i);e.save(),e.translate(a+pe*i,o+me*i),e.rotate(-he),e.beginPath(),e.moveTo(0,6),e.lineTo(-4,-3),e.lineTo(4,-3),e.closePath(),e.fillStyle=`#f7dc84`,e.fill(),e.restore(),e.fillStyle=`#fff3e5`,e.font=`12px sans-serif`,e.fillText(`正大广场 · `+W5[fe],8,15)}return{walkToShop(){const path=walkRoute(pe,me,11.6,-17.13,Ie,.33);if(!path)return null;ve=ge=_e=0;return dt=>{if(!path.length)return true;[pe,me,he]=followLeg(path,pe,me,dt*2.8);if(!path.length)he=Math.PI;return !path.length;};},toyEntry(){pe=11.6;me=-17.13;he=Math.PI;ge=_e=.025;ve=0;},arriveParking(){pe=3.5;me=-4.37;he=-1.93;},get garageLift(){return fe===0&&Math.hypot(pe-3.5,me+5.9)<2.35},get locationLabel(){
  if(xe)return '电梯 · '+W5[xe.from]+' → '+W5[xe.destination];
  if(be){
    const {lower,upper}=be.connection;
    return '扶梯 · '+W5[be.from]+' → '+W5[be.from===lower?upper:lower];
  }
  return '室内 · '+W5[fe];
},get active(){return de},get elevatorFloor(){return!be&&!xe&&De()?fe:void 0},requestElevator:Ne,enter:Te,leave:Ee,interact:Pe,orbit:Fe,frame:Le,drawMap:Re}}