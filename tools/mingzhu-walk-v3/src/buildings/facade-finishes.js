import {estateRelief} from './roof-profile.js';
import {citySurfaceUniforms,paneRelief} from '../rendering/city-surfaces.js';
import {day} from '../gameplay/daily-life.js';
import {atmosphere} from '../environment/atmosphere.js';
import {waterState} from '../roads/road-water.js';
import {insideRing} from '../landmarks/parks/qingyuan-terrain.js';

const buildingStyles={
  residential:1,apartments:1,house:1,dormitory:1,
  industrial:2,warehouse:2,service:2,shed:2,garage:2,
  retail:3,commercial:3,office:5,hotel:5,
  school:4,university:4,college:4,kindergarten:4,hospital:4,public:4,
};
const evening={get value(){return day.stage===2?Math.min(1,.36+day.within*.026):1;}};

export function facadeStyle(use,estimated,height){
  // Taller commercial blocks have curtain walls, with deep shopfront bays on lower blocks.
  if(use==='commercial'&&height>=32)return 5;
  return Object.hasOwn(buildingStyles,use)?buildingStyles[use]:estimated;
}

export function towerRoofEquipment(ring,place){
  const corners=ring.slice(0,-1);
  const xs=corners.map(p=>p[0]),zs=corners.map(p=>p[1]);
  const x=(Math.min(...xs)+Math.max(...xs))*.5,z=(Math.min(...zs)+Math.max(...zs))*.5;
  let longest=0,ux=1,uz=0;
  for(let i=1;i<ring.length;i++){
    const dx=ring[i][0]-ring[i-1][0],dz=ring[i][1]-ring[i-1][1],length=Math.hypot(dx,dz);
    if(length>longest){longest=length;ux=dx/length;uz=dz/length;}
  }
  function outline(u,v,w,d){
    return [[-1,-1],[1,-1],[1,1],[-1,1],[-1,-1]].map(([a,b])=>{
      const side=u+a*w*.5,across=v+b*d*.5;
      return [x+side*ux-across*uz,z+side*uz+across*ux];
    });
  }
  function fits(points){
    return points.every(([X,Z])=>insideRing(ring,X,Z));
  }
  const access=[0,-4,4].find(u=>fits(outline(u,0,5.3,3.7)));
  if(access===undefined)return;
  place(outline(access,0,4.9,3.3),2.21,0,12237215);
  place(outline(access,0,5.25,3.65),2.33,2.21,10264975);
  for(const side of [-1,1]){
    const u=access+side*5.3,air=outline(u,0,2.35,1.6);
    if(!fits(air))continue;
    place(air,.72,0,10659505);
    place(outline(u,0,2.24,1.48),.79,.72,8818586);
  }
}

export function facadeFinish(material,dusk){
  material.name='沿街建筑立面';
  material.defines={...material.defines,MZ_BUILDING_FACADE:1};
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,citySurfaceUniforms,
      {buildingDusk:dusk,buildingEvening:evening,buildingWet:waterState.open,buildingLate:atmosphere.late});
    shader.vertexShader=`
      attribute float facadeFamily;
      attribute vec4 facadeMetres;
      flat varying float buildingStyle;
      flat varying vec2 buildingProfile;
      varying vec2 buildingWall;
      varying vec3 buildingNormal;
    `+shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      buildingStyle=facadeFamily;
      buildingProfile=facadeMetres.zw;
      buildingWall=facadeMetres.xy;
    `).replace('#include <defaultnormal_vertex>',`#include <defaultnormal_vertex>
      buildingNormal=inverseTransformDirection(transformedNormal,viewMatrix);
    `);
    shader.fragmentShader=estateRelief+`
      flat varying float buildingStyle;
      flat varying vec2 buildingProfile;
      varying vec2 buildingWall;
      varying vec3 buildingNormal;
      uniform float buildingDusk,buildingEvening,buildingWet,mzCityAtlasReady;
      uniform sampler2D mzCityAtlas;

      ${paneRelief}
      uniform float buildingLate;
      float buildingHash(vec2 p) {
        vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float buildingBox(vec2 p,vec2 a,vec2 b,vec2 aa) {
        vec2 low=smoothstep(a-aa,a+aa,p),high=1.-smoothstep(b-aa,b+aa,p);
        return low.x*low.y*high.x*high.y;
      }
      float buildingSeam(float value,float width,float aa) {
        return 1.-smoothstep(max(0.,width-aa),width+aa,abs(value));
      }
      float buildingMaterial(vec2 p,vec2 metres,vec2 origin){
        vec2 tile=p/metres;
        vec2 mirror=.012+.976*(1.-abs(2.*fract(tile*.5)-1.));
        vec2 bounds=vec2(.25,.5);
        return (textureGrad(mzCityAtlas,origin+mirror*bounds,dFdx(tile)*bounds,dFdy(tile)*bounds).r-.5)*mzCityAtlasReady;
      }
      vec3 buildingPlinth(vec3 color,vec2 wall,vec2 aa,float warmth){
        vec2 panels=wall/vec2(.92,.39);
        panels.x+=.5*mod(floor(panels.y),2.);
        float joint=max(buildingSeam(fract(panels.x+.5)-.5,.011,aa.x*.7),
                        buildingSeam(fract(panels.y+.5)-.5,.015,aa.y));
        float grain=buildingMaterial(wall,vec2(1.56,1.68),vec2(.5,.5));
        vec3 stone=mix(vec3(.40,.438,.432),vec3(.54,.489,.413),warmth);
        return mix(color,stone,.67)*(1.+grain*.34-joint*.19);
      }
    `+shader.fragmentShader.replace('#include <map_fragment>',`
      float buildingLight=0.,buildingGlass=0.,buildingDamp=0.;
      if(buildingStyle<0.) {
        vec2 roof=districtSurfacePosition.xz;
        float grain=buildingMaterial(roof,vec2(1.92),vec2(.75,.5));
        vec2 panels=roof/vec2(2.9,1.77);
        panels.x+=mod(floor(panels.y),2.)*.5;
        vec2 aa=max(fwidth(panels)*.50,vec2(.002));
        float seam=max(buildingSeam(fract(panels.x+.5)-.5,.009,aa.x),
                       buildingSeam(fract(panels.y+.5)-.5,.014,aa.y));
        float exposed=smoothstep(.5,.92,abs(buildingNormal.y));
        float detail=1.-smoothstep(.07,.28,max(aa.x,aa.y));
        diffuseColor.rgb*=.98+grain*.26-seam*detail*exposed*.18;
        buildingDamp=exposed*buildingWet*smoothstep(-.12,.19,grain)*.24;
      } else {
        vec2 wall=buildingWall,aa=max(fwidth(wall)*.58,vec2(.004));
        // Interpolating the seed let rounding errors flip a window's light at oblique angles.
        float span=buildingProfile.x,profile=fract(abs(buildingProfile.y)),phase=floor(profile*1024.+.5);
        float factory=1.-step(.45,abs(buildingStyle-2.));
        float shop=1.-step(.45,abs(buildingStyle-3.));
        float school=1.-step(.45,abs(buildingStyle-4.));
        float office=step(4.5,buildingStyle);
        float masonry=1.-max(max(factory,office),shop);
        float exterior=step(0.,buildingProfile.y);
        float distanceToWall=distance(cameraPosition,districtSurfacePosition);
        float close=1.-smoothstep(27.,86.,distanceToWall);

        vec2 atlasScale=vec2(1./6.,1.);
        vec2 roomUV=vMapUv*4.,room=floor(roomUV),pane=fract(roomUV);
        vec2 coords=(vec2(buildingStyle,0.)+fract(vMapUv))*atlasScale;
        vec4 paint=textureGrad(map,coords,dFdx(vMapUv)*atlasScale,dFdy(vMapUv)*atlasScale);
        float occupant=buildingHash(room+vec2(phase,phase*.49));
        float habits=buildingHash(room.yx+vec2(phase*.67,phase*.91));
        vec2 nearPane=mix(vec2(.199,.395),vec2(.106,.29),max(shop,office));
        vec2 farPane=mix(vec2(.757,.703),vec2(.887,.867),max(shop,office));
        nearPane=mix(nearPane,vec2(.087,.61),factory);
        farPane=mix(farPane,vec2(.916,.76),factory);
        nearPane=mix(nearPane,vec2(.206,.384),school);
        farPane=mix(farPane,vec2(.815,.755),school);
        vec2 paneAA=max(fwidth(roomUV)*.6,vec2(.002));
        float paneMask=buildingBox(pane,nearPane,farPane,paneAA);
        float realGlass=smoothstep(.008,.048,paint.b-paint.r);
        // Resolve to the atlas mip (including average illumination) when
        // a window no longer spans enough pixels for a discrete occupant.
        float resolved=1.-smoothstep(.085,.32,max(paneAA.x,paneAA.y));
        buildingGlass=paneMask*realGlass*resolved;
        // World-position derivatives lose precision across nearby pixels in districts far from the map origin.
        vec3 normal=normalize(buildingNormal);
        vec3 viewDir=normalize(cameraPosition-districtSurfacePosition);
        float grazing=pow(1.-abs(dot(normal,viewDir)),2.35);
        float reflectedHeight=reflect(-viewDir,normal).y;
        float reflectSky=smoothstep(-.18,.32,reflectedHeight+(pane.y-.53)*.72);

        vec3 wallColor=diffuseColor.rgb;
        vec3 color=wallColor*paint.rgb;
        float baseVariation=(profile-.49)*.12;
        float brick=step(.68,profile)*masonry;
        float wallDetail=0.;
        if(close>.012){
          vec2 tileOrigin=mix(vec2(.75,.5),vec2(.25,0.),brick);
          tileOrigin=mix(tileOrigin,vec2(.5,0.),max(factory,office*.54));
          float mineral=buildingMaterial(wall,mix(vec2(1.74,1.52),vec2(1.12,.52),brick),tileOrigin);
          float course=wall.y/.258;
          float block=wall.x/.475+.5*mod(floor(course),2.);
          float joint=max(buildingSeam(fract(course+.5)-.5,.021,aa.y*1.7),
                          buildingSeam(fract(block+.5)-.5,.012,aa.x*.94));
          float panel=buildingSeam(fract(wall.x/.98+.5)-.5,.009,aa.x*.66)*factory;
          float rib=cos(wall.x*53.)*.034*factory*(1.-smoothstep(.012,.066,aa.x));
          float cladding=buildingSeam(fract(wall.y/.73+.5)-.5,.010,aa.y*.61)*office;
          float grime=(.05+.10*buildingWet)*(.49+.51*sin(wall.x*.73+phase))
            *exp(-max(0.,wall.y)*1.1);
          float damp=(.07+.15*buildingWet)*pow(.55+.45*sin(wall.x*2.36+phase),4.)
            *(.53+.47*sin(wall.x*.27+wall.y*.71));
          float frame=masonry+shop*.63;
          float sill=buildingBox(pane,nearPane-vec2(.033,.026),vec2(farPane.x+.033,nearPane.y-.004),paneAA)*frame;
          float sillShade=buildingBox(pane,nearPane-vec2(.026,.044),vec2(farPane.x+.026,nearPane.y-.021),paneAA)*frame;
          // Water drips from each sill end. Sheltered wall faces vary with the same building seed.
          float fall=nearPane.y-pane.y;
          float runoff=smoothstep(.028,.052,fall)*(1.-smoothstep(.18+habits*.07,.32+habits*.064,fall));
          float fringe=.016+.027*max(0.,fall);
          vec2 edges=vec2(nearPane.x-.012,farPane.x+.009);
          float silt=max(buildingSeam(pane.x-edges.x,fringe,paneAA.x),
                         buildingSeam(pane.x-edges.y,fringe*.88,paneAA.x));
          damp+=runoff*silt*frame*(.052+habits*.076+buildingWet*.16)*(1.+mineral*.43);
          wallDetail=mineral*.44-joint*brick*.27+rib-panel*.12-cladding*.105-grime-damp+sill*.16-sillShade*.26;
          color*=1.+close*((1.-buildingGlass)*wallDetail+baseVariation);
          // Recessed glass, blinds and varied sky reflection use the existing glazing masks.
          vec3 cool=mix(vec3(.086,.131,.146),vec3(.35,.489,.56),reflectSky);
          vec3 glassColor=mix(vec3(.078,.108,.116),cool,.27+grazing*.56);
          vec2 paneSize=farPane-nearPane;
          glassColor=paneInterior(glassColor,(pane-nearPane)/paneSize,viewDir,normal,paneAA/paneSize,habits*(1.-.68*office));
          color=mix(color,glassColor,buildingGlass*close*(.67+office*.10));
          float corner=min(wall.x,span-wall.x);
          float radius=.08+min(aa.x,.025);
          float bevel=1.-smoothstep(.0,radius,corner);
          float bounce=(wall.x<span*.5?1.:-1.)*(normal.z*.62+normal.x*.46);
          color*=1.+close*bevel*bounce*.55*(1.-smoothstep(.035,.18,aa.x));
          buildingDamp=damp*close*(1.-buildingGlass);
        }
        float side=buildingSeam(pane.x-mix(.49,.63,brick),.012,paneAA.x);
        float transom=buildingSeam(pane.y-.552,.009,paneAA.y);
        float frames=max(side,transom*max(office,school));
        color=mix(color,vec3(.23,.255,.26),frames*buildingGlass*close*.62);
        color*=1.+(occupant-.5)*buildingGlass*.18+baseVariation*.48;
        color=estateDetail(color,roomUV,paneAA,floor(abs(buildingProfile.y)),resolved);
        float occupancy=min(.98,mix(.54,.72,office)+(1.-buildingEvening)*.37+buildingLate*mix(.37,.24,office));
        float distantLight=(1.-resolved)*realGlass*(1.-occupancy)*.36;
        float lit=smoothstep(occupancy-.034,occupancy+.034,occupant);
        buildingLight=paint.a*(buildingGlass*lit*(.57+habits*.43)+distantLight)*buildingDusk;

        float floorHeight=clamp(fwidth(wall.y)/max(.0001,fwidth(roomUV.y)),2.34,6.8);
        if(exterior>.5&&wall.y<floorHeight&&close>.012){
          float trimHeight=mix(.57,.86,school);
          float plinth=1.-smoothstep(trimHeight-aa.y,trimHeight+aa.y,wall.y);
          vec3 upper=mix(color,wallColor*mix(vec3(.62,.65,.63),vec3(.68,.59,.48),brick),plinth*.57);
          vec3 base=buildingPlinth(upper,wall,aa,profile);
          color=mix(color,base,plinth*close);
          color*=1.-buildingSeam(wall.y-trimHeight-.045,.026,aa.y)*.22*close;

          float frontage=max(shop,office);
          // Follow the existing window bay widths so an entrance replaces its window.
          float moduleWidth=mix(mix(3.8,6.5,factory),mix(4.6,4.85,office),max(school,office));
          float bays=max(1.,floor(span/moduleWidth+.5));
          float bayWidth=span/bays;
          float bay=min(bays-1.,floor(wall.x/max(.01,bayWidth)));
          vec2 entry=vec2(wall.x-(bay+.5)*bayWidth,wall.y);
          float style=buildingHash(vec2(phase,bay));
          float frontEdge=smoothstep(4.5,6.,span);
          float mainBay=1.-step(.5,abs(bay-floor(bays*.47)));
          float doorWidth=mix(.77,1.16,school);
          doorWidth=mix(doorWidth,min(bayWidth*.39,2.18),max(frontage,factory));
          float height=min(floorHeight-.18,mix(2.33,2.81,max(frontage,factory)));
          float entryMask=frontEdge*mix(mainBay,1.,max(frontage,factory))*
            mix(1.,step(.32,style),factory);
          float keepClerestory=factory*step(height+.19,floorHeight*nearPane.y);
          float panelTop=mix(floorHeight-.035,height+.16,keepClerestory);
          float panel=buildingBox(entry,vec2(-bayWidth*.5+.022,.047),vec2(bayWidth*.5-.022,panelTop),aa)*entryMask;
          float outer=buildingBox(entry,vec2(-doorWidth-.11,.05),vec2(doorWidth+.11,height+.09),aa)*entryMask;
          float opening=buildingBox(entry,vec2(-doorWidth,.113),vec2(doorWidth,height-.04),aa)*entryMask;
          float sill=buildingBox(entry,vec2(-doorWidth-.13,.035),vec2(doorWidth+.13,.142),aa)*entryMask;
          float closed=max(factory,shop*step(.61,style));
          float slats=(.91+.09*cos(wall.y*59.)*(1.-smoothstep(.015,.057,aa.y)));
          float mullions=max(buildingSeam(entry.x,.021,aa.x),buildingSeam(wall.y-1.96,.025,aa.y));
          float kick=1.-smoothstep(.25,.29,wall.y);
          vec3 glazed=mix(vec3(.049,.072,.077),vec3(.27,.40,.43),reflectSky*(.46+grazing*.50));
          glazed=mix(glazed,vec3(.14,.157,.15),max(mullions,kick));
          float handle=buildingBox(entry,vec2(.062,.91),vec2(.111,1.15),aa);
          glazed=mix(glazed,vec3(.40,.398,.34),handle*.8);
          vec3 shutter=mix(vec3(.24,.27,.27),vec3(.40,.41,.37),style)*slats;
          vec3 surround=mix(wallColor*vec3(.89,.887,.846)*(1.+wallDetail*.83),base,plinth);
          surround*=1.-buildingSeam(wall.y-height-.195,.031,aa.y)*.24;
          vec3 groundColor=mix(color,surround,panel);
          groundColor=mix(groundColor,vec3(.30,.328,.32),outer*.88);
          groundColor=mix(groundColor,mix(glazed,shutter,closed),opening);
          groundColor=mix(groundColor,vec3(.42,.43,.39),sill*.63);
          color=mix(color,groundColor,close);
          buildingGlass=mix(buildingGlass,opening*(1.-closed),panel*close);
          float insideLight=.17*step(.49,style)*(1.-kick)*(1.-mullions)
            *mix(.34,1.,smoothstep(.44,1.88,wall.y));
          buildingLight=mix(buildingLight,insideLight*buildingDusk*opening*frontage*(1.-closed),panel*close);
        }
        float occlusion=(1.-smoothstep(.04,2.6,wall.y))*exterior;
        float rise=smoothstep(.03,.56,max(.0,wall.y));
        vec3 reflectedGround=vec3(.075,.058,.036)*occlusion*rise;
        diffuseColor.rgb=color*(mix(vec3(1.),vec3(.57,.605,.65),occlusion)
          +reflectedGround)*(1.-.26*exterior*(1.-rise));
      }
    `).replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      totalEmissiveRadiance+=buildingLight*mix(vec3(.86,.48,.23),vec3(.68,.82,.89),step(4.5,buildingStyle));
    `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=clamp(mix(roughnessFactor,.24,buildingGlass*.8)-buildingDamp*.44,.14,1.);
    `);
  };
  return material;
}
