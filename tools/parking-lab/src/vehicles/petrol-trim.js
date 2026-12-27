// Each fascia follows the same bowed section as the painted bumper.
// End points are in fractions of half-width and body height. Insets and
// raised lens surfaces are separated in metres, including at the corners.
const paint=1,metal=3,clear=4,red=5,dark=7,mesh=9,lamp=10,black=15
export function petrolFace(ctx){
  const {id,rear,s,h,skin,band,line,strip,path}=ctx
  const bmw=id==='g28',vw=id==='magotan',trail=id==='xtrail'
  if(rear){
    if(bmw)bmwRear(ctx)
    if(vw)vwRear(ctx)
    if(trail)trailRear(ctx)
    // Deck shut lines, badges on either side and separate red reflectors.
    const edge=trail?.707:bmw?.672:.607,y=trail?.447:bmw?.486:.495
    line(dark,[[edge,trail?.621:.619],[edge,.427],[edge-.042,.39],[edge-.111,.371],[0,.371]],.0028,.007)
    for(let i=0;i<4;i++){
      const x=.395+i*.04
      line(metal,[[x,y],[x+.025,y]],.009,.013)
      line(metal,[[x,y-.006],[x+.006,y-.006]],.005,.013)
    }
  }else{
    if(vw)vwNose(ctx)
    if(bmw)bmwNose(ctx)
    if(trail)trailNose(ctx)
  }
  // Bring the lens around the corner and taper it over the wing.
  const dir=rear?1:-1
  const reach=rear?(bmw?.072:trail?.079:.06):trail?.079:bmw?.062:.063
  const high=rear?(vw?.603:trail?.612:.583):trail?.478:bmw?.47:.474
  const low=rear?(vw?.501:trail?.509:.514):trail?.412:bmw?.403:.41
  const wing=(t,k,d)=>{
    const end=high+(rear?(trail?.028:.008):.044)*t
    const y=end-(high-low)*(1-t*.94)*(1-k)
    const p=skin(s,dir*(.5-t*reach),y*h,d)
    p[2]+=dir*d*(1-t)
    return p
  }
  const blade=(kind,a,b,d)=>strip(kind,...[a,b].map(k=>path.map(t=>wing(t,k,d))))
  blade(lamp,0,1,.012)
  blade(rear?red:clear,trail?.63:.58,trail?.89:.77,.017)
}
function vwNose({band,line}){
  // Three polished crossbars wrap up into the light guides.
  band(black,[[0,.354,.489],[.414,.354,.489],[.535,.413,.484]],.009)
  for(let i=0;i<7;i++){
    const x=.12+.055*i
    band(dark,[[x,.366,.482],[x+.012,.366,.482]],.012)
  }
  band(lamp,[[.456,.397,.479],[.522,.374,.481],[.922,.399,.483],[1,.41,.474]],.011)
  for(let i=0;i<3;i++){
    const y=.366+i*.054
    line(metal,[[0,y],[.407,y],[.495,y+.023-i*.01]],.008,.016)
  }
  for(const x of [.575,.777]){
    band(metal,[[x-.043,.42,.461],[x+.071,.426,.463]],.014)
    band(lamp,[[x-.028,.431,.458],[x+.057,.435,.46]],.019)
    line(clear,[[x-.065,.46],[x-.025,.409],[x+.058,.417],[x+.089,.451]],.009,.023)
  }
  line(metal,[[.423,.353],[.531,.366],[.94,.394],[1,.408]],.009,.018)
  band(black,[[0,.14,.249],[.569,.14,.25],[.726,.149,.271],[.938,.19,.303]],.009)
  for(const y of [.161,.189,.215])line(dark,[[0,y],[.559,y],[.706,y+.014]],.007,.014)
  line(metal,[[0,.146],[.48,.146],[.759,.159],[.92,.195],[.946,.305]],.009,.018)
  line(clear,[[.656,.242],[.876,.254]],.009,.017)
  line(black,[[.562,.28],[.95,.335]],.007,.01)
}
function bmwNose({band,line}){
  const kidney=[[.009,.411,.471],[.037,.387,.485],[.253,.387,.489],[.348,.4,.479],[.396,.427,.462]]
  band(metal,kidney,.012)
  band(black,[[.02,.415,.467],[.043,.395,.477],[.25,.395,.481],[.343,.407,.471],[.382,.429,.457]],.019)
  for(let row=0;row<3;row++)for(let i=0;i<4;i++){
    const x=.043+i*.074+(row%2)*.018,y=.404+row*.025
    line(metal,[[x,y],[x+.036,y],[x+.049,y+.004]],.004,.023)
  }
  band(lamp,[[.378,.429,.464],[.443,.405,.477],[.751,.418,.484],[.919,.417,.482],[1,.403,.47]],.011)
  for(const x of [.476,.684]){
    line(metal,[[x,.427],[x+.116,.432]],.019,.016)
    line(lamp,[[x+.012,.429],[x+.104,.432]],.015,.019)
    line(clear,[[x-.045,.434],[x+.019,.462],[x+.142,.464]],.009,.022)
    line(clear,[[x-.019,.429],[x+.011,.432]],.004,.022)
  }
  band(mesh,[[0,.131,.338],[.305,.131,.336],[.472,.142,.298],[.601,.169,.208]],.011)
  line(black,[[0,.328],[.302,.327],[.47,.293],[.596,.208]],.009,.016)
  for(let i=0;i<3;i++){
    const y=.157+.041*i,x=.524-.034*i
    line(dark,[[0,y],[x,y+.006]],.012,.018)
    line(metal,[[0,y+.009],[x,y+.015]],.002,.021)
  }
  for(let i=0;i<4;i++)for(let j=0;j<2;j++){
    const x=.028+i*.10,y=.171+j*.04
    line(dark,[[x,y],[x+.038,y+.022],[x+.088,y+.022]],.005,.022)
  }
  band(black,[[.649,.208,.263],[.837,.153,.336],[.956,.164,.351],[.987,.24,.33]],.01)
  line(paint,[[.578,.161],[.833,.3],[.976,.356]],.019,.018)
  line(dark,[[.722,.202],[.878,.22],[.906,.287]],.011,.021)
  line(black,[[0,.12],[.467,.12],[.803,.15],[1,.176]],.011,.012)
}
function trailNose({band,line}){
  band(mesh,[[0,.324,.49],[.249,.324,.49],[.479,.447,.49],[.49,.48,.49]],.009)
  band(lamp,[[.383,.408,.449],[.546,.401,.48],[.916,.422,.492],[1,.412,.478]],.011)
  band(metal,[[0,.321,.35],[.2,.32,.353],[.277,.342,.406],[.378,.429,.489],[.46,.472,.49]],.015)
  line(black,[[0,.314],[.207,.314],[.29,.34],[.451,.464]],.006,.017)
  line(clear,[[.413,.448],[.571,.422],[.639,.461],[.912,.47]],.01,.026)
  for(const x of [.689,.833]){
    band(metal,[[x-.042,.429,.458],[x+.05,.433,.466]],.015)
    band(lamp,[[x-.027,.435,.454],[x+.031,.439,.461]],.021)
  }
  band(black,[[0,.152,.283],[.335,.152,.282],[.606,.162,.218],[.713,.19,.202]],.009)
  for(let i=0;i<4;i++)line(dark,[[0,.171+i*.024],[.494-.057*i,.179+i*.024]],.007,.015)
  band(black,[[.56,.239,.264],[.838,.223,.342],[.959,.237,.345],[.98,.287,.329]],.013)
  line(metal,[[.641,.248],[.863,.252],[.884,.307]],.006,.02)
  band(clear,[[.726,.271,.289],[.847,.269,.298]],.023)
  line(black,[[0,.123],[.634,.123],[.893,.153],[1,.19]],.029,.014)
  line(metal,[[0,.149],[.461,.148],[.577,.169]],.013,.018)
}
function vwRear({band,line}){
  band(lamp,[[.299,.549,.593],[.392,.517,.611],[.81,.5,.611],[.936,.497,.598],[1,.501,.603]],.009)
  line(red,[[.309,.569],[.416,.586],[.866,.583],[.94,.53]],.013,.016)
  for(let i=0;i<5;i++){
    const x=.39+.098*i
    line(red,[[x,.546],[x+.078,.548]],.02,.019)
  }
  line(clear,[[.391,.526],[.819,.514],[.979,.518]],.008,.014)
  for(const x of [.037,.09,.145,.198])line(metal,[[x,.454],[x+.029,.454]],.011,.014)
  line(metal,[[0,.203],[.745,.211],[1,.233]],.008,.011)
  band(black,[[0,.114,.199],[.71,.114,.204],[1,.146,.223]],.01)
  band(metal,[[.493,.13,.179],[.844,.14,.19],[.915,.166,.192]],.015)
  band(dark,[[.525,.141,.17],[.827,.151,.18],[.875,.171,.184]],.022)
  line(red,[[.678,.242],[.964,.257]],.012,.013)
}
function bmwRear({band,line}){
  band(lamp,[[.327,.554,.582],[.428,.514,.601],[.796,.51,.597],[.912,.511,.611],[1,.514,.583]],.013)
  line(red,[[.345,.565],[.449,.538],[.831,.535],[.907,.591],[.967,.589]],.018,.02)
  line(clear,[[.427,.573],[.738,.573]],.006,.022)
  band(black,[[0,.107,.245],[.446,.107,.251],[.625,.115,.225],[.877,.131,.189]],.01)
  band(black,[[.729,.167,.201],[.853,.162,.356],[.94,.168,.377],[1,.181,.196]],.013)
  line(red,[[.859,.215],[.93,.364]],.011,.021)
  band(metal,[[.549,.137,.183],[.718,.144,.19],[.799,.171,.19]],.021)
  band(dark,[[.568,.144,.178],[.709,.15,.184],[.766,.17,.187]],.026)
}
function trailRear({band,line}){
  band(lamp,[[.287,.568,.603],[.542,.519,.617],[.716,.501,.616],[.908,.513,.619],[1,.509,.612]],.008)
  line(red,[[.314,.581],[.506,.571],[.737,.587],[.879,.589],[1,.598]],.02,.015)
  band(clear,[[.682,.533,.564],[.902,.536,.568],[1,.561,.578]],.014)
  line(red,[[.503,.527],[.714,.506],[.929,.52],[1,.538]],.013,.019)
  line(metal,[[0,.492],[.384,.495],[.652,.521]],.017,.016)
  band(black,[[0,.122,.235],[.646,.122,.238],[.916,.141,.21],[1,.157,.203]],.009)
  line(red,[[.681,.28],[.923,.294]],.014,.015)
  line(metal,[[0,.162],[.49,.165],[.64,.195]],.012,.015)
}

export function petrolBadge({strip,quad,ends,w,h,id,rear}){
  const vw=id==='magotan',bmw=id==='g28'
  const y=h*(vw?(rear?.538:.421):bmw?(rear?.565:.497):rear?.55:.409)
  const r=vw?.073:bmw?.044:.067
  const at=(x,v,d)=>ends(rear,x/(.43*w),y+v,d)
  const ring=(a,b,k,d)=>{
    const row=r=>Array.from({length:25},(_,i)=>at(Math.cos(i*Math.PI/12)*r,Math.sin(i*Math.PI/12)*r,d))
    strip(k,row(a),row(b))
  }
  const stroke=(x,v,X,V,t,k=metal,d=.039)=>{
    const f=.5*t/Math.hypot(X-x,V-v),a=(V-v)*f,b=(x-X)*f
    quad(k,at(x+a,v+b,d),at(X+a,V+b,d),at(X-a,V-b,d),at(x-a,v-b,d))
  }
  ring(.0004,r,black,.031)
  ring(r*.85,r,metal,.035)
  for(const s of [-1,1]){
    if(vw){
      stroke(s*.029,.055,0,.002,.009)
      stroke(s*.058,.02,s*.029,-.048,.009)
      stroke(s*.029,-.048,0,-.004,.009)
    }else if(bmw){
      const p=at(0,0,.039)
      for(let i=0;i<6;i++){
        const row=t=>at(s*.027*Math.cos(t),s*.027*Math.sin(t),.039)
        quad(clear,p,row(i*Math.PI/12),row((i+.5)*Math.PI/12),row((i+1)*Math.PI/12))
      }
    }
  }
  if(!vw&&!bmw){
    stroke(-.075,0,.075,0,.037,metal)
    for(let i=-2;i<=2;i++)stroke(.021*i-.006,.002,.021*i+.006,.002,.008,black,.044)
  }
}
