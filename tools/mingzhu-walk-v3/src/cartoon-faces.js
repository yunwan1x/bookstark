const mix=(a,b,t)=>a+(b-a)*t;
const clamp=(value,low,high)=>Math.max(low,Math.min(high,value));

// Width, jaw, chin, cheeks, depth, temples, length and chin projection.
const outlines=[
  [1.052,1.093,1.103,1.079,1.016,1.017,.938,.006], // Round
  [.925,.915,.953,.945,1.053,1.016,1.099,-.005], // Long oval
  [1.015,.864,.867,1.061,.987,1.074,1.011,.002], // Heart-shaped
  [1.067,1.198,1.173,.994,1.038,.978,.986,.015], // Square jaw
  [.970,.949,.949,1.020,.983,.974,1.031,.008], // Oval
  [1.061,.940,.999,1.134,.979,.916,1.025,-.008], // Wide cheekbones
  [.992,1.115,1.067,1.038,1.023,.919,.974,.011], // Broad lower face
  [.958,1.052,1.029,.983,1.021,.988,1.074,.005], // Long jaw
];

// Eye level, half the eye spacing, eyes to nose, nose to mouth, and brow height offset.
const layouts=[
  [1.590,.056,.044,.044,.000],
  [1.615,.046,.057,.035,-.006],
  [1.574,.069,.036,.043,.003],
  [1.602,.065,.036,.053,.003],
  [1.568,.050,.038,.040,.006],
  [1.603,.070,.057,.049,.001],
  [1.610,.052,.047,.042,-.005],
  [1.591,.049,.055,.034,-.003],
];
// Opposite combinations within each set make repeated outfits easy to tell apart.
const outlinePairs=[1,0,6,4,3,7,2,5];
const layoutPairs=[5,2,1,7,6,0,4,3];
const otherOutline=[4,3,7,0,1,2,5,6];
const otherLayout=[2,0,5,6,7,1,3,4];

// Half-width, lid heights, taper, tilt, iris radius, crease, lid peaks and corner roundness.
const eyeShapes=[
  [.031,.027,.018,.96,.035,.021,.57,.04,-.07,.92], // Round
  [.041,.017,.011,.71,.152,.018,.27,.28,-.16,1.26], // Almond
  [.036,.021,.011,.75,.245,.019,.80,.37,.12,1.10], // Upturned
  [.035,.020,.016,.79,-.205,.019,.42,-.29,-.08,1.15], // Downturned
  [.038,.012,.009,.65,.040,.016,0,.19,-.20,1.40], // Narrow, smooth lid
  [.029,.024,.012,.90,-.065,.020,.72,-.17,.29,.83], // Full upper lid
  [.039,.013,.013,.80,-.120,.017,.17,-.14,.30,1.19], // Low lid, round underneath
  [.034,.024,.014,.76,.127,.019,.50,.30,-.21,1.02], // Wide upper lid
];

// Length, thickness, separation from the eyelids and four brow heights.
const browShapes=[
  [.030,.0051,.017,[-.005,.003,.006,-.006]],
  [.033,.0033,.020,[-.007,.010,.012,-.009]],
  [.036,.0062,.012,[-.002,.001,.002,-.003]],
  [.031,.0045,.016,[-.010,.002,.014,-.007]],
  [.034,.0039,.018,[.005,.006,-.003,-.012]],
  [.027,.0041,.022,[-.009,.009,.007,-.010]],
  [.036,.0050,.014,[-.008,-.001,.008,.004]],
];

// Tip width and projection, bridge projection and length, alar width, tip height, tip lift and bridge width.
const noseShapes=[
  [.018,.026,.012,.020,.018,.015,.000,.013], // Rounded
  [.011,.036,.027,.028,.014,.018,-.004,.011], // High bridge
  [.021,.020,.008,.016,.019,.012,.002,.016], // Low button nose
  [.015,.030,.009,.017,.021,.011,.005,.011], // Upturned tip
  [.013,.029,.021,.031,.016,.020,-.001,.012], // Straight, longer bridge
  [.020,.033,.013,.021,.025,.015,-.002,.017], // Broad tip
  [.014,.037,.019,.021,.017,.016,-.006,.011], // Downturned tip
  [.018,.023,.016,.018,.022,.013,.001,.015], // Short bridge
];

// Half-width, corner lift, opening, upper and lower lip fullness, bow, taper and teeth.
const mouthShapes=[
  [.035,.003,.0010,.0027,.0036,.27,.72,false],
  [.041,.011,.0028,.0028,.0042,.20,.64,false],
  [.027,.004,.0013,.0050,.0053,.61,.49,false],
  [.045,.013,.0105,.0024,.0036,.22,.83,true],
  [.033,-.005,.0015,.0025,.0032,.17,.70,false],
  [.040,.004,.0019,.0043,.0058,.46,.62,false],
  [.037,.016,.0134,.0025,.0036,.28,.77,true],
  [.030,.008,.0035,.0033,.0049,.39,.56,false],
];

function seededRandom(seed){
  let state=Math.imul(seed+1,0x9e3779b9);
  return ()=>{
    state^=state<<13;
    state^=state>>>17;
    state^=state<<5;
    return (state>>>0)/4294967296;
  };
}

export function cartoonFeatures(look){
  const sample=seededRandom(look.faceIdentity);
  const between=(low,high)=>mix(low,high,sample());
  const base=look.baseFace??look.faceIdentity,variant=look.faceVariant??0;
  const pick=seededRandom(base);
  const choose=(options,referenceIndex,pairs,contrasts)=>{
    const index=base===6?referenceIndex:Math.floor(pick()*options.length);
    const opposite=i=>pairs?pairs[i]:(i+Math.ceil(options.length/2))%options.length;
    const sister=variant>=2?(contrasts?contrasts[index]:(index+2)%options.length):index;
    return options[variant%2?opposite(sister):sister];
  };
  const [width,jaw,chin,cheeks,depth,temples,faceLength,chinProjection]=choose(outlines,0,outlinePairs,otherOutline);
  const [baseEyeY,spacing,noseGap,mouthGap,browOffset]=choose(layouts,0,layoutPairs,otherLayout);
  const [eyeWidth,upper,lower,taper,tilt,iris,crease,upperPeak,lowerPeak,corner]=choose(eyeShapes,0);
  const [length,weight,browGap,arch]=choose(browShapes,1);
  const [tipWidth,projection,bridge,bridgeLength,wing,height,lift,bridgeWidth]=choose(noseShapes,2);
  const [mouthWidth,corners,opening,topLip,bottomLip,lipArch,lipTaper,teeth]=choose(mouthShapes,6);

  const faceWidth=width*(look.child?1.057:1)*between(.983,1.017);
  const eyeY=baseEyeY+between(-.0035,.0035)-(look.child?.005:0);
  const spread=(spacing+between(-.0018,.0018))*faceWidth;
  const eyeAsymmetry=between(-.0027,.0027);
  const heightFactor=between(.94,1.06)*(look.child?1.05:1);
  const vertical=look.age==='senior'?.88:heightFactor;
  const browShift=browOffset+between(-.003,.003),browBias=between(-.0045,.0045);
  const noseY=clamp(eyeY-noseGap+between(-.0025,.0025),1.519,1.570);
  const mouthY=clamp(noseY-mouthGap+between(-.002,.002),1.468,Math.min(1.522,noseY-.031));
  const detail=look.age==='infant'||look.faceIdentity===6?1:sample();
  const irisTone=Math.floor(sample()*4);
  const noseShift=between(-.0029,.0029),philtrum=between(.0021,.0054);
  return {
    width:faceWidth,jaw,chin,cheeks,depth,temples,faceLength,chinProjection,
    eyes:[-1,1].map(side=>{
      const x=side*(spread+between(-.0013,.0013)),y=eyeY+side*eyeAsymmetry;
      const halfWidth=Math.min(eyeWidth*between(.94,1.06)*(look.child?1.037:1),Math.abs(x)-.010,.108*faceWidth-Math.abs(x));
      const top=upper*vertical*between(.977,1.024);
      return {x,y,halfWidth,upper:top,lower:lower*vertical,taper,tilt:tilt*side,upperPeak,lowerPeak,corner,
        iris:iris*heightFactor,irisTone,crease,
        browY:Math.min(1.657,y+top+browGap+browShift+side*eyeAsymmetry*.35)};
    }),
    brow:{length,weight,arch,bias:browBias},
    nose:{x:noseShift,y:noseY,width:tipWidth,height,wing,lift,bridgeWidth,philtrum,
      projection:projection*(look.child?.87:1),bridge:bridge*(look.child?.71:1),bridgeLength},
    mouth:{x:between(-.004,.004),y:mouthY,width:mouthWidth*between(.94,1.055),corners,lipArch,
      opening:look.age==='infant'?Math.min(.005,opening):opening,topLip,bottomLip,taper:lipTaper,
      tilt:between(-.0045,.0045),teeth:teeth&&look.age!=='infant'},
    ears:{y:clamp(eyeY-between(.036,.060),1.516,1.558),width:between(.015,.023),height:between(.027,.037)},
    mark:detail<.18?'freckles':detail<.35?'mole':'',
    markSide:sample()<.5?-1:1,
  };
}
