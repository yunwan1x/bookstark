#!/usr/bin/env python3
"""Assemble the local BookStark game package from the bundled base and current 3.x sources."""
import argparse
import base64
import io
import json
from pathlib import Path
import re
import shutil
import tempfile
import os
import subprocess
import zipfile

from PIL import Image
from scripts.sources import read_source, stage_modules
from scripts.build_pool_map import fit_junctions
from scripts.build_zoo_map import fit_zoo_roads
from scripts.build_dashu_map import join_changjiang_carriageways
from scripts.pack_maps import pack_map, pack_placements

ROOT = Path(__file__).resolve().parent
BASE = ROOT / "base"
SOURCE = ROOT / "src"
RELEASE = ROOT / "release"
VERSION = "3.138.176"


def replace_once(content, before, after):
    if content.count(before) != 1:
        raise ValueError("Could not identify base anchor: " + before[:120])
    return content.replace(before, after, 1)


def replace_span(content, start, end, replacement):
    a = content.index(start)
    b = content.index(end, a + len(start))
    return content[:a] + replacement + content[b:]


def externalize_textures(game):
    def rewrite(match):
        image = base64.b64decode(match[2])
        if match[1] == "$et":
            sky = Image.open(io.BytesIO(image))
            sky = sky.resize((960, 240), Image.Resampling.LANCZOS)
            asset = "cloud-field.webp"
            sky.save(RELEASE / "assets" / asset, format="WEBP", quality=76, method=6)
        else:
            asset = "ground-cover.webp"
            (RELEASE / "assets" / asset).write_bytes(image)
        return match[1] + '=`./assets/' + asset + '`'
    game, count = re.subn(r'(\$et|v\$e)=`data:image/webp;base64,([a-zA-Z0-9+/=]+)`', rewrite, game)
    if count != 2:
        raise ValueError("Expected two embedded WebP textures")
    return game


def engine_assets():
    engine = (BASE / "engine.js").read_text()
    match = re.search(r'Jt.toByteArray\(`([a-zA-Z0-9+/=]{100000,})`\).buffer', engine)
    if not match:
        raise ValueError("Could not identify the physics engine WASM")
    wasm = base64.b64decode(match[1])
    (RELEASE / "assets" / "physics.wasm").write_bytes(wasm)
    loader = """(yield fetch(new URL('./assets/physics.wasm',import.meta.url)).then(response=>{
  if(!response.ok)throw Error('街区碰撞数据加载失败');
  return response.arrayBuffer();
}))"""
    (RELEASE / "engine.js").write_text(engine[:match.start()] + loader + engine[match.end():])


def install_view_controls(game):
    # The base bundle still owns the mall, supermarket, metro and preview
    # scene cameras. Use the same signed drag convention as the room modules.
    for before, after in [
        ("function Fe(e,t){ge-=e*.006,_e=It.clamp(_e+t*.003,-.58,.64)}",
         "function Fe(e,t,center){ge-=e*.006,_e=center?0:It.clamp(_e-t*.003,-1.48353,1.48353)}"),
        ("function le(e,t){ee-=e*.006,te=It.clamp(te+t*.003,-.47,.7)}",
         "function le(e,t,center){ee-=e*.006,te=center?0:It.clamp(te-t*.003,-1.48353,1.48353)}"),
        ("orbit(e,t){ve-=e*.006,_e=It.clamp(_e+t*.003,-.6,.66)}",
         "orbit(e,t,center){ve-=e*.006,_e=center?0:It.clamp(_e-t*.003,-1.48353,1.48353)}"),
        ("orbit(e,t){O-=e*.005,k=It.clamp(k-t*.003,-.84,.84)}",
         "orbit(e,t,center){O+=e*.005,k=center?0:It.clamp(k-t*.003,-1.48353,1.48353)}"),
    ]:
        game = replace_once(game, before, after)
    game = replace_span(game, "W9.onpointerdown=", "var vxt=0", read_source("view-controls.js"))
    game = replace_once(game, "__mzPtr=null,", "")
    game = replace_once(game, "__mzCamPitch=pitch,l9=0", "__mzCamPitch=Q=pitch,l9=0")
    game = replace_span(game, "  if(!e.repeat&&e.code===`KeyR`", "}),addEventListener(`keyup`", "")
    game = replace_once(game, "if(__mzDriveMap?.open||", "if(__mzLook.marketFrame(Math.min(.05,Math.max(0,(e-vxt)/1e3)))){vxt=e;requestAnimationFrame(q9);return;}\n  if(H('metro-board').open||H('view-guide').open||__mzLook.planOpen||__mzDriveMap?.open||")
    game = replace_once(game, "__mzU.time.value=n;__mzSyncCamBtn();",
                        "__mzU.time.value=n;__mzSyncCamBtn();__mzLook.frame(t);")
    game = replace_span(game, "    let yawKey=Number(m9", "    let strafe=m9.axis", "")
    game = replace_once(game, "if(!Number.isNaN(__mzPrevC9)&&", "if(!__mzTaxi.aboard&&!__mzBus.aboard&&!__mzHitch&&!Number.isNaN(__mzPrevC9)&&")
    game = replace_once(game, "else if(absV>.5){\n      l9=It.damp", "else if(__mzLook.follow&&absV>.5){\n      l9=It.damp")
    game = replace_once(game, "let viewC=__mzWalkYaw;", """let viewC=__mzWalkYaw;
    if(!inLen&&!__mzLook.free&&!__mzBus.aboard&&!__mzBench){
      const delta=__mzWrap(viewC-c9);
      if(Math.abs(delta)>Math.PI/2)__mzTurning=true;
      if(__mzTurning){
        c9=__mzDampAngle(c9,viewC,8,t);l9=__mzWrap(viewC-c9);
        if(Math.abs(l9)<.02)__mzTurning=false;
      }
    }else __mzTurning=false;""")
    game = replace_once(game, "__mzCamYaw=f9||!d9&&!__mzBike.riding?desiredYaw:",
                       "desiredYaw=__mzWrap(desiredYaw+__mzLook.pan);__mzCamYaw=f9||!d9&&!__mzBike.riding?desiredYaw:")
    game = replace_once(game, "__mzCamPitch=It.damp(__mzCamPitch,Q,16,t);",
                       "__mzCamPitch=It.damp(__mzCamPitch,__mzLook.pitch,16,t);")
    game = replace_once(game, "if(!busDriving)C=c9+It.clamp(__mzWrap(C-c9),-.95,1.02);",
                       "if(!busDriving)C=c9+It.clamp(__mzWrap(C-c9),-1.92,1.92);")
    game = replace_once(game, "Math.tan(busDriving?__mzCamPitch:It.clamp(__mzCamPitch,-.31,.36))*14-.32",
                       "Math.tan(busDriving?__mzCamPitch:It.clamp(__mzCamPitch,-1.12,.98))*18-.32")
    game = replace_once(game, "__mzUpdateOutside(t,n,E,b,i===", "__mzAimWalker(b,__mzCamPitch,C);__mzUpdateOutside(t,n,E,b,i===")
    return game



def fanhua_visible_rim_tone(game):
    # Aircraft, streets, and the other users of the legacy xV material are
    # untouched. An orthophoto suggests pale paving, not a measured stone colour.
    game = replace_once(game, "var G7=new yKe,K7,q7=new Map",
        """const __mzFanhuaVisibleRimParts=new WeakSet();
function __mzFanhuaVisibleRimTone(material){
  const compile=material.onBeforeCompile;
  const baseKey=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>baseKey+'|fanhua-visible-rim-1';
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer);
    const joint='diffuseColor.rgb*=1.+fade*(.068*tint-.19*joint);';
    shader.fragmentShader=shader.fragmentShader.replace(joint,joint+`
      vec2 rimPoint=stoneXZ-vec2(-184.546,-1.0715);
      vec2 rimAxis=normalize(vec2(-5.988,6.719));
      float rimWeight=smoothstep(0.,1.45,4.5-abs(dot(rimPoint,rimAxis)))*
          smoothstep(0.,.26,.60-abs(dot(rimPoint,vec2(rimAxis.y,-rimAxis.x))));
      diffuseColor.rgb*=mix(vec3(1.),vec3(.986,1.009,1.095),rimWeight);
    `);
  };
}
var G7=new yKe,K7,q7=new Map""")
    game = replace_once(game, "q7.get(batch)[1].push(C)",
        """if(batch==='fanhua-stone:12893091/-1/-1'&&t===.165&&n===.165&&
         e.length===22&&bx===-147.5&&bz===-46.5&&C.attributes.position.count===180)
        __mzFanhuaVisibleRimParts.add(C);
      q7.get(batch)[1].push(C)""")
    return replace_once(game, "))&&xV(a.material),t.startsWith(`qingcui-pool-green:`)",
        """))&&xV(a.material),
        t==='fanhua-stone:12893091'&&r.some(piece=>__mzFanhuaVisibleRimParts.has(piece))&&__mzFanhuaVisibleRimTone(a.material),
        t.startsWith(`qingcui-pool-green:`)""")

def animate_mall_escalators(game):
    # The only six escalators in the mall. B1 receives the detailed end bodies.
    # Rendering only: original H5 and other connection/foot checks stay private.
    for before, after in [
        ('function se(e){let{bottom:[t,n],top:[,r],lower:i,upper:a}',
         "\nconst cpEscalators=new Map(),cpEscMaterials=new WeakMap(),cpEscCount=42;\nfunction cpEscalatorPart(lane,kind,flow,x,y,z,w,h,d,tilt=0){\n  const part=r.clone().scale(w,h,d).rotateX(tilt).translate(x,y,z),pos=part.getAttribute('position');\n  const strip=new Float32Array(pos.count*2);\n  for(let j=0;j<pos.count;j++){\n    strip[j*2]=kind;\n    strip[j*2+1]=flow(pos.getY(j),pos.getZ(j));\n  }\n  part.setAttribute('cpEscPart',new F(strip,2));\n  if(!i.has(lane.mat))i.set(lane.mat,[]);\n  i.get(lane.mat).push(part);\n}\nfunction cpEscalator(link,mat){\n  const [x,z]=link.bottom,dz=link.top[1]-z,rise=(link.upper-link.lower)*I5;\n  const phase={value:0},run={value:new Zt(x,z,dz,rise)};\n  const lane={link,mat,phase,span:Math.hypot(dz,rise),dir:1,landing:null};\n  cpEscalators.set(link,lane);cpEscMaterials.set(mat,lane);\n  const standard=mat.onBeforeCompile,key=mat.customProgramCacheKey();\n  mat.customProgramCacheKey=()=>key+'|mall-escalator-1';\n  mat.onBeforeCompile=(shader,renderer)=>{\n    standard.call(mat,shader,renderer);\n    shader.uniforms.cpEscPhase=phase;shader.uniforms.cpEscRun=run;\n    const decl=`attribute vec2 cpEscPart;\nuniform float cpEscPhase;\nuniform vec4 cpEscRun;\nvarying vec4 cpEsc;\nvarying float cpEscFace;`;\n    shader.vertexShader=decl+'\\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>\n      if(cpEscPart.x<.5){\n        // Identical pitch cells wrap without a missing tread at either landing.\n        float slip=(fract(cpEscPhase+.5)-.5)/42.;\n        transformed.z+=slip*cpEscRun.z;\n        transformed.y+=slip*cpEscRun.w;\n      }\n      cpEsc=vec4(position.x-cpEscRun.x,(transformed.z-cpEscRun.y)/cpEscRun.z,cpEscPart);\n      cpEscFace=normal.y;`);\n    shader.fragmentShader=`uniform float cpEscPhase;\nuniform vec4 cpEscRun;\nvarying vec4 cpEsc;\nvarying float cpEscFace;\n`+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>\n      {\n        float above=smoothstep(.58,.94,cpEscFace);\n        if(cpEsc.z<.5){\n          float cap=.205/abs(cpEscRun.z);\n          if(cpEsc.y<cap||cpEsc.y>1.-cap)discard;\n          float ribs=cpEsc.x*20.;\n          float furrow=1.-smoothstep(.08,.21+fwidth(ribs),abs(fract(ribs)-.5));\n          float fine=1.-smoothstep(.07,.25,fwidth(ribs));\n          diffuseColor.rgb*=1.+above*(.12-.31*furrow)*fine-(1.-above)*.08;\n          float edge=smoothstep(.827,.838,abs(cpEsc.x))*(1.-smoothstep(.867,.885,abs(cpEsc.x)));\n          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.43,.295,.066),edge*above*.83);\n        }else if(cpEsc.z<1.5){\n          float beltPoint=abs(fract(cpEsc.w-cpEscPhase)-.5);\n          float beltMark=(1.-smoothstep(.055,.18+fwidth(cpEsc.w),beltPoint))*\n                         (1.-smoothstep(.16,.40,fwidth(cpEsc.w)));\n          // Rubber has moving pressure/wear highlights, not a luminous arrow.\n          diffuseColor.rgb*=.92+.26*beltMark;\n        }else{\n          float rib=cpEsc.x*24.;\n          float grip=1.-smoothstep(.11,.32+fwidth(rib),abs(fract(rib)-.5));\n          float crossGrain=cpEsc.w*37.+cpEsc.x*sign(sin(cpEsc.x*43.))*11.;\n          float stipple=1.-smoothstep(.08,.27+fwidth(crossGrain),abs(fract(crossGrain)-.5));\n          float silver=.285-.092*grip*(1.-smoothstep(.09,.37,fwidth(rib)))+.023*stipple;\n          float seam=smoothstep(.286,.293,cpEsc.w)*(1.-smoothstep(.316,.327,cpEsc.w));\n          vec3 satin=vec3(silver*.92,silver,silver*1.06);\n          diffuseColor.rgb=mix(satin,vec3(.49,.327,.061),seam*above*.93);\n        }\n      }`);\n    // Three declares roughnessFactor after color_fragment. Keep the belt gloss\n    // adjustment after the stock roughness chunk; it must not precede it.\n    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>\n        if(cpEsc.z>.5&&cpEsc.z<1.5){\n          float track=1.-smoothstep(.055,.18+fwidth(cpEsc.w),abs(fract(cpEsc.w-cpEscPhase)-.5));\n          roughnessFactor=mix(roughnessFactor,.45,track*.32);\n        }`);\n  };\n  return lane;\n}\nfunction cpEscalatorEnd(lane,x,y,z,outward,high){\n  // Steering curve is just a skin on each original handrail end; the run and\n  // original H5 trigger are untouched. Low-cost cubic sampled as short strips.\n  const tangent=(high?1:-1)*5.8/Math.abs(lane.link.top[1]-lane.link.bottom[1]);\n  const base=high?42:0,follow=high?1:-1;\n  for(const side of [-1,1]){\n    const rail=x+side*.96;\n    let a=[z,y+.96],dist=0;\n    for(let j=1;j<=10;j++){\n      const t=j/10,k=1-t;\n      const b=[z+outward*(3*k*k*t*.196+3*k*t*t*.313+t*t*t*.078),\n        y+.96+3*k*k*t*.196*tangent-3*k*t*t*.520-t*t*t*.667];\n      const dz=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dz,dy);\n      const centreZ=(a[0]+b[0])*.5,centreY=(a[1]+b[1])*.5,path=dist+length*.5;\n      const flow=(yy,zz)=>base+follow*(path+((zz-centreZ)*dz+(yy-centreY)*dy)/length)*42/lane.span;\n      cpEscalatorPart(lane,1,flow,rail,centreY,centreZ,.094,.071,length+.013,-Math.atan2(dy,dz));\n      dist+=length;a=b;\n    }\n    S(rail,y+.28,z+outward*.088,.152,.34,.36,c);\n  }\n  // A separate satin tread-to-floor insert over the stock stationary plate.\n  // Its innermost edge remains inside the existing .82 m landing plate.\n  const comb=(_y,zz)=>(zz-z)*-outward;\n  cpEscalatorPart(lane,2,comb,x,y+.0445,z,1.81,.005,.735);\n  for(let j=0;j<28;j++)\n    cpEscalatorPart(lane,2,comb,x+(j-13.5)*.0615,y+.0446,z-outward*.376,.027,.0052,.051);\n}\nfunction cpEscalatorTick(dt,floor,x,z,ride){\n  const step=Number.isFinite(dt)?Math.max(0,Math.min(.05,dt)):0;\n  for(const lane of cpEscalators.values()){\n    const e=lane.link;\n    const distance=p=>Math.hypot(x-p[0],z-p[1]);\n    if(ride?.connection===e){\n      lane.dir=ride.from===e.lower?1:-1;\n      lane.landing=lane.dir===1?e.upper:e.lower;\n    }else if(lane.landing!==null){\n      const pad=lane.landing===e.lower?e.bottom:e.top;\n      if(floor!==lane.landing||distance(pad)>3.9)lane.landing=null;\n    }\n    if(lane.landing===null&&ride?.connection!==e){\n      if(floor===e.lower&&distance(e.bottom)<3.9)lane.dir=1;\n      else if(floor===e.upper&&distance(e.top)<3.9)lane.dir=-1;\n    }\n    lane.phase.value=(lane.phase.value+lane.dir*.52*step*cpEscCount/lane.span)%1;\n  }\n}\nfunction se(e){let{bottom:[t,n],top:[,r],lower:i,upper:a}"),
        ('const cpTreads=e===vyt,cpStep=cpTreads?l.clone():l;',
         'const cpTreads=e===vyt,cpStep=l.clone();'),
        ('cpHeight=position.y;',
         'cpHeight=position.y;\n          if(cpEscPart.x>.5)cpRiser=-1.;'),
        ('for(let e of[-1,1]){S(t+e*.96,d+.48,f,.039,.91,m,u,0,p),S(t+e*.96,d+.96,f,.094,.074,m,l,0,p);for(let[i,a]of[[n,o],[r,s]])S(t+e*.96,a+.41,i,.09,.82,.11,c)}for(let e=0;e<42;e++){let i=(e+.5)/42;S(t,It.lerp(o,s,i)+(cpTreads ? .052 : .08),It.lerp(n,r,i),1.78,cpTreads ? .16 : .104,Math.abs(r-n)/42,cpStep)}',
         'const lane=cpEscalator(e,cpStep),showcase=e===H5;\n    for(const side of [-1,1]){\n      const x=t+side*.96;\n      if(showcase){\n        const panels=8;\n        for(let j=0;j<panels;j++){\n          const v=(j+.5)/panels;\n          S(x,It.lerp(o,s,v)+.54,It.lerp(n,r,v),.039,.72,m/panels-.010,u,0,p);\n        }\n        S(t+side*.981,d+.171,f,.105,.295,m,g,0,p);\n        S(t+side*.956,d+.305,f,.025,.028,m,c,0,p);\n      }else S(x,d+.48,f,.039,.91,m,u,0,p);\n      cpEscalatorPart(lane,1,(_y,z)=>(z-n)/(r-n)*cpEscCount,x,d+.96,f,.094,.074,m,p);\n      for(const [z,y] of [[n,o],[r,s]])S(x,y+.41,z,.09,.82,.11,c);\n    }\n    for(let j=0;j<cpEscCount;j++){\n      const v=(j+.5)/cpEscCount;\n      cpEscalatorPart(lane,0,()=>0,t,It.lerp(o,s,v)+(cpTreads?.052:.08),It.lerp(n,r,v),\n          1.78,cpTreads?.16:.104,Math.abs(r-n)/cpEscCount);\n    }\n    if(showcase){\n      const direction=Math.sign(r-n);\n      cpEscalatorEnd(lane,t,o,n,-direction,false);\n      cpEscalatorEnd(lane,t,s,r,direction,true);\n    }\n    '),
        ('for(let[t,n]of i){let r=Ss(n);r&&e.add(new I(r,t));for(let e of n)e.dispose()}r.dispose();let le=Array.from({length:34}',
         "for(let[t,n]of i){let r=Ss(n);\n    if(r){\n      const mesh=new I(r,t),lane=cpEscMaterials.get(t);\n      if(lane){\n        r.computeBoundingSphere();\n        r.boundingSphere.radius+=lane.span/cpEscCount*.5;\n        mesh.name='正大广场 · 扶梯运行带 '+W5[lane.link.lower]+'↔'+W5[lane.link.upper];\n      }\n      e.add(mesh);\n    }\n    for(let e of n)e.dispose()}r.dispose();let le=Array.from({length:34}"),
        ('mallDetails.update(fe,t,ye);let groundGuest=0;',
         'cpEscalatorTick(o,fe,pe,me,be);mallDetails.update(fe,t,ye);let groundGuest=0;'),
    ]:
        game = replace_once(game, before, after)
    return game


def automate_mall_escalator_boarding(game):
    # Reuse the original mall F transport state. Checks apply only to the
    # original public stair head, never to the independently modelled lift.
    start = game.index("function wyt(){")
    end = game.index("function Tyt(", start)
    mall = game[start:end]
    for before, after in [
        ('ye=0,be,xe,Se,Ce;function we(e,n=!1){fe=e',
         'ye=0,be,xe,Se,Ce,cpDepart;function we(e,n=!1){cpDepart=void 0,fe=e'),
        ('function Ee(){de=!1,be=xe=void 0}',
         'function Ee(){de=!1,be=xe=cpDepart=void 0}'),
        ('function Ie(e,t){if(fe===6)return Se.clear(e,t,K5);if(Math.abs(e)>33.68||t<-75.68||t>(fe===-1?-13.32:-.25))return!1;let r=fe===1&&Math.abs(e)<=z5.halfLength&&Math.abs(t-z5.z)<=z5.halfWidth-K5;if(fe>0&&!r&&Math.hypot(e/(L5.rx+K5),(t-L5.z)/(L5.rz+K5))<1||fe===0&&t>-1&&Math.abs(e)>2.7)return!1;for(let n of U5){let{bottom:r,top:i,lower:a,upper:o}=n;if(fe===o){let{x:r,front:i,back:a}=G5(n);if(Math.abs(e-r)<1.56&&t>a-K5&&t<i+K5)return!1}if(fe===a&&Math.abs(e-r[0])<1.31&&t>Math.min(r[1],i[1])+.65&&t<Math.max(r[1],i[1])-.65)return!1}return(fe===-1?ue.barriers:n[fe]).every(([n,r,i,a])=>Math.abs(e-n)>i+K5||Math.abs(t-r)>a+K5)}',
         r'''function Ie(e,t,floor=fe){if(floor===6)return Se.clear(e,t,K5);if(Math.abs(e)>33.68||t<-75.68||t>(floor===-1?-13.32:-.25))return!1;let r=floor===1&&Math.abs(e)<=z5.halfLength&&Math.abs(t-z5.z)<=z5.halfWidth-K5;if(floor>0&&!r&&Math.hypot(e/(L5.rx+K5),(t-L5.z)/(L5.rz+K5))<1||floor===0&&t>-1&&Math.abs(e)>2.7)return!1;for(let n of U5){let{bottom:r,top:i,lower:a,upper:o}=n;if(floor===o){let{x:r,front:i,back:a}=G5(n);if(Math.abs(e-r)<1.56&&t>a-K5&&t<i+K5)return!1}if(floor===a&&Math.abs(e-r[0])<1.31&&t>Math.min(r[1],i[1])+.65&&t<Math.max(r[1],i[1])-.65)return!1}return(floor===-1?ue.barriers:n[floor]).every(([n,r,i,a])=>Math.abs(e-n)>i+K5||Math.abs(t-r)>a+K5)}function cpNeedsEscalatorTurn(heading,direction){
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
    be={connection:link,from:fe,progress};
    ve=0;
    return (lower?link.lower+progress:link.upper-progress)*I5;
  }
  return false;
}
'''),
        ('be.progress>=1&&(fe=i===n?r:n,be=void 0)',
         'be.progress>=1&&(fe=i===n?r:n,cpDepart={link:be.connection,from:i,floor:fe,x:pe,z:me,out:Math.sign((i===n?1:-1)*(t[1]-e[1]))},be=void 0)'),
        ('Ie(r,me)&&(pe=r),Ie(pe,a)&&(me=a),fe===6&&(c=It.damp(t.position.y-1.68,Se.levelAt(me),22,o))',
         'const cpX=pe,cpZ=me;Ie(r,me)&&(pe=r),Ie(pe,a)&&(me=a);const cpHeight=cpTryEscalator(cpX,cpZ,n>0);if(cpHeight!==false)c=cpHeight;fe===6&&(c=It.damp(t.position.y-1.68,Se.levelAt(me),22,o))'),
    ]:
        mall = replace_once(mall, before, after)
    return game[:start] + mall + game[end:]


def synchronize_mall_escalator_speed(game):
    # Share the escalator belt speed with walk-on passenger movement.
    # Keep the original F quick ride and the separately modeled elevator.
    start = game.index("function wyt(){")
    end = game.index("function Tyt(", start)
    mall = game[start:end]
    for before, after in [
        ('be={connection:link,from:fe,progress};',
         'be={connection:link,from:fe,progress,beltTravelSeconds:Math.hypot(run,(link.upper-link.lower)*I5)/cpEscBeltMPS};'),
        ('be.progress=Math.min(1,be.progress+o/6);',
         'be.progress=Math.min(1,be.progress+o/(be.beltTravelSeconds??6));'),
        ('cpEscMaterials=new WeakMap(),cpEscCount=42;',
         'cpEscMaterials=new WeakMap(),cpEscCount=42,cpEscBeltMPS=.52;'),
        ('lane.dir*.52*step*cpEscCount/lane.span',
         'lane.dir*cpEscBeltMPS*step*cpEscCount/lane.span'),
    ]:
        mall = replace_once(mall, before, after)
    return game[:start] + mall + game[end:]


def refine_mall_upper_escalator_facade(game):
    # Run after the shared visual/carry patches (version and notes are separate).
    for before, after in [
        ('const cpEscalators=new Map(),cpEscMaterials=new WeakMap(),cpEscCount=42,cpEscBeltMPS=.52;',
         r'''const cpEscalators=new Map(),cpEscMaterials=new WeakMap(),cpEscCount=42,cpEscBeltMPS=.52;
 // Opt in a tested, already-existing connection. "native-pad" keeps the
 // specialist upper hall plate; "full" uses the new inlay only on plain plates.
 const cpEscFacadeProfile=new Map([[H5,'full'],[vyt,'native-pad'],...yyt.map(link=>[link,'full'])]);'''),
        ('function cpEscalatorEnd(lane,x,y,z,outward,high){',
         'function cpEscalatorEnd(lane,x,y,z,outward,high,facade){'),
        ('S(rail,y+.28,z+outward*.088,.152,.34,.36,c);',
         "S(rail,y+.28,z+outward*.088,.152,.34,.36,(facade==='native-pad'||(lane.link===H5&&!high))?g:c);"),
        (r'''  // A separate satin tread-to-floor insert over the stock stationary plate.
  // Its innermost edge remains inside the existing .82 m landing plate.''',
         r'''  // The 1F–2F specialist landing already has satin texture and a yellow band.
  // Its original single plane gets in-shader inner teeth; never a second surface.
  if(facade==='native-pad')return;
  // A separate satin tread-to-floor insert over the plain stationary plate.
  // Its innermost edge remains inside the existing .82 m landing plate.'''),
        ('const lane=cpEscalator(e,cpStep),showcase=e===H5;',
         'const lane=cpEscalator(e,cpStep),showcase=cpEscFacadeProfile.get(e);'),
        (r'''cpEscalatorEnd(lane,t,o,n,-direction,false);
      cpEscalatorEnd(lane,t,s,r,direction,true);''',
         r'''cpEscalatorEnd(lane,t,o,n,-direction,false,showcase);
      cpEscalatorEnd(lane,t,s,r,direction,true,showcase);'''),
        ("cpPad.customProgramCacheKey=()=>'cp-landing-v1';",
         "cpPad.customProgramCacheKey=()=>showcase==='native-pad'?'cp-landing-v1|inner-teeth':'cp-landing-v1';"),
        ('if(cpPadLocal.z>.99)diffuseColor.rgb=mix(diffuseColor.rgb*(1.+grain-.51*screw),vec3(.88,.5,.027),band);',
         r'''if(cpPadLocal.z>.99)diffuseColor.rgb=mix(diffuseColor.rgb*(1.+grain-.51*screw),vec3(.88,.5,.027),band);
          ${showcase==='native-pad'?`
          // Inner throat q.y is negative at BOTH native caps; the outer
          // yellow band is positive. Keep all existing satin/cross-plate work.
          float infeed=smoothstep(.267,.287,-q.y)*(1.-smoothstep(.382,.408,-q.y));
          float toothCoord=q.x/.0615;
          float cut=1.-smoothstep(.083,.205+fwidth(toothCoord),abs(fract(toothCoord)-.5));
          float toothAA=1.-smoothstep(.085,.33,fwidth(toothCoord));
          if(cpPadLocal.z>.99)diffuseColor.rgb*=1.+infeed*toothAA*(1.-band)*(.065-.29*cut);
          `:''}'''),
    ]:
        game = replace_once(game, before, after)
    return game


def expose_zhengda_upper_escalator_treads(game):
    # Keep the original yyt shoulders and lower only the top of the center support.
    return replace_once(game, '}else S(t,d,f,2.12,.32,m,g,0,p);const lane=cpEscalator(e,cpStep),showcase=cpEscFacadeProfile.get(e);',
                        '}else if(yyt.includes(e)){\n      // Upper runs: recess only the existing steel core. The rim shoulders\n      // and the old underside stay put; the moving horizontal steps sit above it.\n      S(t,d-.105*Math.cos(p),f-.105*Math.sin(p),1.78,.11,m,g,0,p);\n      for(const side of [-1,1])S(t+side*.975,d,f,.17,.32,m,g,0,p);\n    }else S(t,d,f,2.12,.32,m,g,0,p);const lane=cpEscalator(e,cpStep),showcase=cpEscFacadeProfile.get(e);')


def refine_zhengda_escalator_hud(game):
    # Presentation only; retain the original F route and six-second fallback.
    game = replace_once(game,
        "let r=Oe()?`去屋顶露台 F`:De()?`回一层 F`:service?service+' F':ke()?Se.playing?`暂停放映 F`:`开始放映 F`:`影城内步行`;return{exit:void 0,mode:`正大广场 · `+byt[6],button:r}",
        """const roof=Oe(),lift=De();
      let r=roof?`去屋顶露台 F`:lift?`回一层 F`:service?service+' F':ke()?Se.playing?`暂停放映 F`:`开始放映 F`:`影城内步行`;
      const mallLiftFloor=!roof&&lift&&!be&&!xe&&!service?0:void 0;
      return{exit:void 0,mode:`正大广场 · `+byt[6],button:r,mallLiftFloor}""")
    game = replace_once(game,
        """let f=je(),p=Ae(),service=servicePrompt();return{exit:void 0,mode:be?`正大广场 · 扶梯`:`正大广场 · `+byt[fe],button:be?`扶梯运行中`:p?p===1?`出正大广场 F`:`从 `+p+` 号门出商场 F`:De()?fe===0?`乘电梯去七楼 F`:`回一层 F`:f?Me(f):service?service+` F`:atDesk()?`咨询服务台 F`:exhibitAtPlayer()?`查看岩石标本 F`:`商场内步行`}}function Re(e){""",
        """let f=je(),p=Ae(),service=servicePrompt(),lift=De();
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
        f&&!sameDeparture?Me(f):service?service+` F`:atDesk()?`咨询服务台 F`:exhibitAtPlayer()?`查看岩石标本 F`:`商场内步行`}}function Re(e){""")
    game = replace_once(game, "get active(){return de},get elevatorFloor()", """get locationLabel(){
  if(xe)return '电梯 · '+W5[xe.from]+' → '+W5[xe.destination];
  if(be){
    const {lower,upper}=be.connection;
    return '扶梯 · '+W5[be.from]+' → '+W5[be.from===lower?upper:lower];
  }
  return '室内 · '+W5[fe];
},get active(){return de},get elevatorFloor()""")
    game = replace_once(game, "function __mzTouchAndJournalInside(time) {", """let __mzMallEscalatorNote,__mzMallCompass=false;
function __mzMallWayfinding(label) {
  if(label){
    __mzGame.updateCompass(undefined,label);
    __mzMallCompass=true;
  }else if(__mzMallCompass){
    __mzGame.updateCompass(__mzCamYaw);
    __mzMallCompass=false;
  }
}
function __mzShowMallEscalatorHint(hud) {
  if(!hud){
    if(__mzMallEscalatorNote&&!__mzMallEscalatorNote.hidden)__mzMallEscalatorNote.hidden=true;
    return;
  }
  if(!__mzMallEscalatorNote){
    const node=document.createElement('span');
    node.id='mall-escalator-hint';
    node.hidden=true;
    node.style.cssText='max-width:min(88vw,27rem);white-space:normal;text-align:center;overflow-wrap:anywhere';
    H('indoor-prompt').before(node);
    __mzMallEscalatorNote=node;
  }
  if(__mzMallEscalatorNote.textContent!==hud.hint)__mzMallEscalatorNote.textContent=hud.hint;
  if(__mzMallEscalatorNote.hidden)__mzMallEscalatorNote.hidden=false;
}
function __mzTouchAndJournalInside(time,escalatorHud,mallAction,mallExitDoor,mallLiftFloor) {""")
    game = replace_once(game, "  const text = H('ride').textContent;\n  const hasAction=",
        "  const text = mallAction??H('ride').textContent;\n  const hasAction=(v9?.active&&/^选购 · .+ F$/.test(text))||")
    game = replace_once(game,
        """  const action=C9&&S9?.visit ? (S9.prompt?text:'') : hasAction ? text : '';
  const prompt = H('indoor-prompt');
  prompt.hidden = !action||action==='电视遥控器 F';
  if (action && prompt.textContent !== action) prompt.textContent = action;
  __mzTouch?.(false, true, action.replace(' F', ''));""",
        """  const exitPrompt=mallExitDoor?'从'+['一','二','三'][mallExitDoor-1]+'号门回街面 F':'';
  const liftPrompt=mallLiftFloor===6?'观光电梯 · 去七楼 F':mallLiftFloor===0?'观光电梯 · 回一层 F':'';
  const action=exitPrompt||liftPrompt||(escalatorHud?(escalatorHud.shortcut?escalatorHud.shortcut+'（F）':''):
    C9&&S9?.visit ? (S9.prompt?text:'') : hasAction ? text : '');
  const prompt = H('indoor-prompt');
  prompt.hidden = !action||action==='电视遥控器 F';
  if (action && prompt.textContent !== action) prompt.textContent = action;
  __mzShowMallEscalatorHint(escalatorHud);
  __mzTouch?.(false, true, escalatorHud?escalatorHud.shortcut:action.replace(' F', ''));""")
    game = replace_once(game, "function q9(e){\n  __mzRadio?.update",
        """function q9(e){
  if(!v9?.active){
    if(__mzMallEscalatorNote)__mzShowMallEscalatorHint();
    // Keep the local label across frames; clear it on the first street frame.
    if(!(C9&&S9?.visit?.kind==='timesStreetSample'))__mzMallWayfinding();
  }
  __mzRadio?.update""")
    game = replace_once(game,
        """  if(v9?.active){
    __mzTouchAndJournalInside(e/1000);
    let{mode:n,button:r,exit:i}=v9.frame(v7,_7.aspect,m9,t,p9);if(__mzGarageSite&&v9.garageLift)r='乘客梯返回 '+__mzGarage.pose().ticket.id+' F';
    if(i)x9(i);""",
        """  if(v9?.active){
    let{mode:n,button:r,exit:i,escalatorHud,mallExitDoor,mallLiftFloor}=v9.frame(v7,_7.aspect,m9,t,p9);
    if(__mzGarageSite&&v9.garageLift){r='乘客梯返回 '+__mzGarage.pose().ticket.id+' F';escalatorHud=mallLiftFloor=void 0;}
    // A visit entered from the garage may return to parking with the same input.
    __mzTouchAndJournalInside(e/1000,i?void 0:escalatorHud,r,i||__mzGarageSite?0:mallExitDoor,i?void 0:mallLiftFloor);
    __mzMallWayfinding(i?void 0:v9.locationLabel);
    if(i)x9(i);""")
    return game


def build_game():
    game = (BASE / "game.js").read_text()
    # Qingcui-facing north tower: one shallow dark panel behind the existing
    # horizontal bands. The legacy footprint name is retained; no route or door changes.
    # The surveyed legacy roof shell stays in place. Add the two touching
    # fascia bands to its first edge only, with no new collision.
    game = replace_once(game, 'o?7838645:12103063,f)}}return!0}var wet={beds:', """o?7838645:12103063,f)}}
  if(a===0){
    const [[ax,az],[bx,bz]]=e.points,dx=bx-ax,dz=bz-az,span=Math.hypot(dx,dz),nx=dz/span,nz=-dx/span,yaw=Math.atan2(-dz,dx);
    const band=(rise,height,depth,offset,color)=>{const x=(ax+bx)/2+nx*offset,z=(az+bz)/2+nz*offset;n(x,u-i(x,z)+l+rise,z,span-.24,height,depth,color,yaw);};
    band(-.259,.47,.075,.026,0x293d44);band(-.482,.068,.046,.067,0xb1473a);
  }return!0}var wet={beds:""")
    game = replace_once(game, "function KHe(e,t,n,r,i){let a=e.points",
        "function KHe(e,t,n,r,i){const aOnly=e.id;let a=e.points")
    game = replace_once(game,
        "for(let t=0;t<=15;t++)S(e,t/15,o/2,.46,o,.19,12765902);",
        """for(let t=0;t<=15;t++){
  const v=t/15;
  if(e!==1||aOnly!==`furong-north-double-north`||v<.375||v>.51) S(e,v,o/2,.46,o,.19,12765902);
  else {
    S(e,v,o*.125,.46,o*.25,.19,12765902);
  }
}
if(e===1&&aOnly===`furong-north-double-north`)S(1+.075/b,.4425,o*.6025,.14,o*.705,x*.135,0x35474f);""")
    game = replace_once(game, '_(-42.7,20.11,-8.8,9.43,.16,6.04,l);for(let[e,t,n,r]of[[S,y,s,`正大广场 · 裙房拱券`],', '''_(-42.7,20.11,-8.8,9.43,.16,6.04,l);
  // Oufeng-facing commercial frontage: sparse upper fascia, fitted to the
  // surviving window openings. Colour and density only, not tenant addresses.
  const southFascia=[
    [[1,0,.52,-.08,0],[3,1,.55,.03,2]],
    [[0,0,.53,.04,3]],
    [[1,0,.62,.02,1],[4,0,.44,-.10,2],[5,1,.58,.055,3],[7,0,.51,-.065,0]],
    [[2,1,.51,.06,1]]
  ];
  iB.forEach(({start,end,bayCount,style},section)=>{
    const bay=(end-start)/bayCount;
    for(const [index,tier,ratio,slide,tint] of southFascia[section]??[]){
      if(index>=bayCount||bay<3.5)continue;
      const at=start+bay*(index+.5+slide),width=Math.min(3.20,bay*ratio);
      const y=tier?(style==='square'?8.42:8.978):5.343;
      const height=tier?.245:[.272,.308,.252,.288][tint];
      // Share the existing masonry / acrylic batches. No extra materials,
      // texture, point light, sign text, or shop registration.
      _(at,y,.283,width,height,.112,u);
      _(at,y,.349,width-.06,height-.053,.025,p[tint]);
      _(at,y-height*.345,.365,width*.9,.021,.015,tint%2?f:s);
      if(tint===0||tint===3)
        _(at-width*.235,y+height*.145,.365,width*.39,.024,.013,s);
    }
  });
  for(let[e,t,n,r]of[[S,y,s,`正大广场 · 裙房拱券`],''')
    imports = """import { createModelLoader, createVehicleDetails } from './models.js';
import { finishChapel } from './chapel.js';
import { advanceGait, createCharacterFactory } from './characters.js';
import { followSpeed, crossingMargin, indicator, routeTurn, yieldCycle } from './traffic-flow.js';
import { createGameplay as __mzCreateGameplay, makePlateTexture } from './gameplay.js';
import { createTreeCover, chooseTree } from './trees.js';
import {landCover} from './land-cover.js';
import {elevatedSigns} from './elevated-signs.js';
import {regionalSystem} from './regional-system.js';
import {installTransit,infillFleet} from './infill-transport.js';
import {campusNetwork} from './campus.js';
import {outerCity} from './outer-city.js';
import {installInfill,joinStreets} from './infill.js';
import { addTerrain, createRenderScale, surveyStream, pixelRatio, projectionHeight, roadPaint } from './render-budget.js';
import { atmosphere, asphaltWeather, contactTexture, groundShadow } from './atmosphere.js';
import { cityMedia } from './city-media.js';
import { registerRotundaSteps, gardenTreePoints, gardenBedEdges } from './runyuan-square.js';
import { registerPorchSteps } from './runyuan-porch.js';
import { runyuanEntry, runyuanEntries, buildRunyuanCourt, runyuanTower } from './runyuan-tower.js';
import { runyuanStudy } from './runyuan-study.js';
import { stadiumGround, stadiumRoom, stadiumTerraces } from './olympic-stadium.js';
import { stadiumApproach, stadiumJunction } from './stadium-approach.js';
import { hechaiEntries, hechaiWalk } from './hechai-walk.js';
import { hechaiExhibition } from './hechai-exhibitions.js';
import { visitRoom } from './venue-room.js';
import { aquariumRoom } from './aquarium-room.js';
import { aquaticsApproach,aquaticsRoom } from './aquatics-room.js';
import { hefeiTheatre } from './hefei-theatre.js';
import { broadcastCentre } from './broadcast-centre.js';
import { culturePark } from './culture-park.js';
import { feicuiLake } from './feicui-lake.js';
import { configureFeicuiGround,feicuiGround,feicuiLandTint,feicuiTerrainRect,feicuiTerrainUnderlay } from './feicui-terrain.js';
import { feicuiTraffic,feicuiJunctions,feicuiCycleStreets } from './feicui-streets.js';
import { playerBike } from './player-bike.js';
import { qingyuanCampus,qingyuanMetro } from './qingyuan-campus.js';
import { qingyuanTransit } from './qingyuan-transit.js';
import { busJourney } from './bus-journey.js';
import { regionalSites,regionalWaitingAreas,transferAt,transferPose } from './regional-fares.js';
import { courierStationModels,courierSites,courierShifts,courierDocks } from './courier-shifts.js';
import { bicycleNavigation } from './bicycle-navigation.js';
import { configureQingyuanGround,qingyuanGround,qingyuanTerrainRect,qingyuanTerrainUnderlay,campusTint } from './qingyuan-terrain.js';
import { nanyanLake,nanyanMetro } from './nanyan-lake.js';
import { nanyanNorthMetro } from './nanyan-access.js';
import { configureNanyanGround,nanyanGround,nanyanRect,nanyanUnderlay,nanyanTint } from './nanyan-terrain.js';
import { nanyanJunctions,nanyanTraffic } from './nanyan-streets.js';
import { configureLuogangGround,luogangGround,luogangRect,luogangUnderlay,luogangTint } from './luogang-terrain.js';
import { luogangPark } from './luogang-park.js';
import { airportAccess } from './luogang-airport.js';
import {terminalTwo} from './terminal-two.js';
import { luogangTerminal } from './luogang-terminal.js';
import { luogangTransit } from './luogang-transit.js';
import { hefeiSouth } from './hefei-south.js';
import { southConcourse } from './south-concourse.js';
import { coachFloor } from './south-rail.js';
import { southGround,southTerrainRect,leijieTerrainRect,southUnderlay,southTint } from './south-terrain.js';
import { southJunctions,southTraffic } from './south-mobility.js';
import { leijie,leijieStalls,leijieJunctions,leijieTraffic,registerLeijieShops } from './leijie.js';
import { configureDashuGround,dashuBounds,dashuGround,dashuSurvey,dashuUnderlay } from './dashu-terrain.js';
import { dashuPark,dashuTraffic } from './dashu-park.js';
import { dashuShuttle } from './dashu-shuttle.js';
import { wildlifePark } from './wildlife-park.js';
import { configureOldTown,oldTownGround,oldTownTerrain,oldTownUnderlay } from './old-town-terrain.js';
import { oldTown,oldTownTraffic,registerOldTownShops } from './old-town.js';
import { oldTownVenue } from './old-town-venues.js';
import { readingRoom } from './reading-room.js';
import { oldTownMetro,oldTownMetroStops } from './old-town-metro.js';
import { configureBotanicGround,botanicBounds,botanicGround,botanicSurvey,botanicUnderlay } from './botanic-terrain.js';
import { botanicGarden } from './botanic-garden.js';
import { botanicTransit,botanicMetroStops,botanicTraffic } from './botanic-transit.js';
import { poolTransit } from './pool-transit.js';
import { poolStreets, registerPoolShops } from './pool-streets.js';
import { taxiNetwork,taxiDistance } from './taxi-network.js';
import { taxiWorld } from './taxi-world.js';
import { cityTaxi } from './taxi.js';
import { fitRoadside } from './roadside-sites.js';
import { cityRoadside } from './roadside.js';
import { museumRoom } from './museum-room.js';
import { venueDoors } from './venue-doors.js';
import { streetLife } from './street-life.js';
import { districtMarkers } from './district-markers.js';
import { createCivicLife } from './civic-life.js';
import { streetMarket } from './stall-market.js';
import { installRoadSigns } from './road-furniture.js';
import { areaAtlas, placeFinder } from './area-atlas.js';
import { bridgeDeck, bridgePier, bridgeGeometry, bridgeMaterial, bridgePlaques } from './bridge-details.js';
import { shoreline } from './shoreline.js';
import { swanLake,swanMetroStops,cityBounds,cityMapScale,cityMapCentreX,cityMapCentreZ,lakeDistrictGround } from './swan-lake.js';
import { theatreBridgeWays } from './swan-theatre-plaza.js';
import { swanMobility } from './swan-mobility.js';
import {laneReservations,shapeReach,retreating,motionSteps,footprint,boxDepth,walkingBody,cycleBody,defaultCarBody} from './road-clearance.js';
import {streetSections} from './street-sections.js';
import { roadGardens } from './road-gardens.js';
import { roadLayout, swanStreets } from './swan-streets.js';
import { swanTraffic } from './swan-traffic.js';
import { worldFinish, updateStreetMap } from './world-finish.js';
import { streetPass } from './view-light.js';
import { cityFinish, loadCitySurfaces } from './city-surfaces.js';
import { groundFinish, taggedGround, beihaiWalk } from './ground-finishes.js';
import { shellStyle as ordinaryShell } from './roof-profile.js';
import { facadeFinish, facadeStyle, towerRoofEquipment } from './facade-finishes.js';
import { pedestrianLinkSites, pedestrianLinks } from './pedestrian-links.js';
import { metroFrontage } from './transit-frontage.js';
import { streetLighting } from './street-lighting.js';
import { isSignalApproach } from './junction-sites.js';
import { lakeReflections } from './lake-reflections.js';
import { clockText,hoursText,servicePhase,shift,signage,trading } from './city-commerce.js';
import { streetEquipment } from './street-equipment.js';
import { olympicHall } from './olympic-hall.js';
import {facilities} from './motor-pool.js';
import {cityDispatch} from './city-dispatch.js';
import {partyMenu} from './green-party.js';
import {commercialVehicle,fitCommercial,haulPose} from './commercial.js';
import {fleetPrint,fleetSeed,propulsion,roadProfile,reserveCampaign,forms as fleetForms,trailers as trailerTypes} from './fleet-art.js';
import {busCabin} from './bus-cabin.js';
import {carRadio} from './car-radio.js';
import {driverCabin} from './driver-cabin.js';
import {cityBuildings} from './building-life.js';
import {specialVenue} from './special-venue.js';
import {buildingRoom} from './city-rooms.js';
import {stationArt,stationSystem,metroPassage,metroControls} from './metro-art.js';
import {indoorView,aimPlayer,eyeBody} from './camera-modes.js';
import {driveMap} from './drive-map.js';
import {impacts} from './drive-impact.js';
import {autoTravel} from './auto-travel.js';
import {chassis,driveTerrain,surfaces} from './drive-surface.js';
import {roamingTraffic} from './roaming-traffic.js';
import {parkingOptions,walkRoute,followLeg} from './trip-legs.js';
import {streetDetails} from './street-details.js';
import {citySimulation,randomStream} from './city-simulation.js';
import {railShift} from './south-rail.js';
import {streetNavigation,roadLanes,laneSplit,driveLanePath} from './street-navigation.js';
import {approaches,garageRoom} from './parking-garages.js';
import {crossingViews,reserveCrossings} from './intersection-life.js';
import {waterState,roadWeather} from './road-water.js';
import {day,stages} from './daily-life.js';
import {streetRegion as __mzStreetRegion} from './regional-audio.js';
import {climate as __mzClimate,precinct as __mzPrecinct,quarter as __mzQuarter,occasion as __mzOccasion} from './district-mods.js';
import {busNetwork,communityBus} from './community-bus.js';
import {streetShelter} from './bridge-weather.js';
import { createDistrict } from './district.js';
import { createRetail } from './retail.js';
import { createCyclists } from './cyclists.js';
import { createSharedCycles } from './shared-cycles.js';
import { stationDetails } from './station-details.js';
import { stationSlabAroundLift } from './station-lift.js';
import { line4Colors,metroLevels,metroDisplay,metroPassenger,metroSeat,metroFleetRegistry,metroGroundExit } from './metro-ride.js';
import { metroInfillSurface,metroInfillStops,metroInfillTimings,metroConcourseTransfer,metroPortalOrder,metroLineTitle } from './drive-metro.js';
import { applyFinish,interiorFinish } from './interior-finishes.js';
import { strapY } from './platform-passengers.js';
import { gateFence, gateTrees } from './runyuan-gates.js';
import { runyuanRise, nearGrade, splitGrade } from './runyuan-grade.js';
import { createLandmarks, lotusLanding, runyuanServiceLane, runyuanServicePath } from './landmarks.js';
import { carPool, createNeighborhoods, plateNumber } from './neighborhoods.js';
import { walkDisplay, secondsUntilChange } from './walk-signal.js';
import {counter as storeCounter} from './shop-counter.js';
import {plazaTenant} from './tenants.js';
import { mallInterior, kartFascia, cinemaLobby, freshMarket, warehouseFloor } from './interiors.js';
import { producePacks } from './fresh-market.js';
import { warehouseShopping } from './warehouse-shopping.js';
import { samsNorthPlaza } from './sams-north-plaza.js';
import { finishSamTianduSign } from './sams-tiandu-sign.js';
import { createJournal } from './journal.js';
import { setupTouch, WalkKeys } from './touch.js';
import {busDriver,busPreset} from './bus-driver.js';
"""
    # Shape only the already east-facing Sam sign without touching the shared face artwork.
    game = replace_once(game, 'r.position.set(e,12.2,t),r.rotation.y=n,c.add(r)', 'r.position.set(e,12.2,t),r.rotation.y=n,c.add(r);if(e===38.5&&t===-49&&n===Math.PI/2)finishSamTianduSign(__mzTHREE,r)')
    game = replace_once(game, "import { createGameplay as __mzCreateGameplay } from './gameplay.js';\n", imports)
    game = replace_once(game,'return n.json()}async function mxt','return loadMap(await n.json())}async function mxt')
    game = "import {loadMap} from './map-paths.js';\n" + game
    game = externalize_textures(game)
    # Huiyuan's 2023 lighting trial showed vertical seams and changes by
    # height. Keep an understated still, not a claim about the nightly show.
    game = replace_once(game, 'return e=>{a.emissive.setHex(e?2385771:0),i.emissive.setHex(e?4357765:0)',
        r'''const ribTile=i.onBeforeCompile.bind(i),ribKey=i.customProgramCacheKey();
    i.customProgramCacheKey=()=>ribKey+'|hui-rib-v1';
    i.onBeforeCompile=(s,r)=>{
      ribTile(s,r);
      const v='#include <begin_vertex>',f='#include <emissivemap_fragment>',rib='varying vec2 huiRib;\n';
      s.vertexShader=rib+s.vertexShader.replace(v,v+'\n huiRib=vec2(position.y,uv.x);');
      s.fragmentShader=rib+s.fragmentShader.replace(f,f+`
        float huiY=huiRib.x;
        float huiEdge=abs(huiRib.y-.5);
        float huiStrip=mix(1.-.94*smoothstep(.15,.40,huiEdge),.58,smoothstep(.18,.85,fwidth(huiRib.y)));
        vec3 huiTint=mix(vec3(.44,.90,.97),vec3(.75,.66,.92),smoothstep(9.5,11.8,huiY));
        huiTint=mix(huiTint,vec3(.95,.68,.59),smoothstep(19.6,22.,huiY));
        huiTint=mix(huiTint,vec3(.62,.93,.84),smoothstep(24.7,27.1,huiY));
        totalEmissiveRadiance*=huiTint*mix(huiStrip,.64,smoothstep(25.4,27.2,huiY))*smoothstep(.3,.92,huiY);
      `);
    };
    return e=>{a.emissive.setHex(e?0x16363a:0),i.emissive.setHex(e?0xa7a7a7:0)''')

    # The west gate uses the atlas face in landmarks.js. Suppress the old
    # projected lettering so it cannot clip into or double up on the stone.
    game = replace_once(game, 'for(let e of[-1,1]){let[t,i]=zl(-2.02,6.58+e*1.84)',
                              'if(false)for(let e of[-1,1]){let[t,i]=zl(-2.02,6.58+e*1.84)')
    # The arcade material now follows the actual walk edges. Drop the old
    # constant-width overlay strips, not the path or the forecourt below.
    game = replace_once(game,
        'for(let t=11;t<62;t+=3.1){let n=-2.5-Math.max(0,t-16)*.03,r=t<25?3.05:2.37,i=.036;'
        'e(Bl([[n-r,t-i],[n+r,t-i],[n+r,t+i],[n-r,t+i]]),.126,.126,12102292,`mingzhu-west-gate-joints`,[],0,!0)}', '')
    # Keep cheap, merged distant proxies. Detailed bodies share the existing plate,
    # lamp, wheel and articulated door contracts with the traffic actors.
    game = replace_once(game,'function wfe(e=3311710)', '''function commercialKit(){
      return {Group:yn,Mesh:I,MeshBasicMaterial:Dr,MeshStandardMaterial:L,Color:P,BufferGeometry:_r,Float32BufferAttribute:F};
    }
    function wfe(e=3311710){return commercialVehicle(commercialKit(),'bus',e)}
    function bg(e=5404042){return commercialVehicle(commercialKit(),'truck',e)}
    function distantBus(e=3311710)''')
    game = replace_once(game,'function bg(e=5404042){let t=new hg','function distantTruck(e=5404042){let t=new hg')
    game = replace_once(game,'a.add(Pfe(a)),Ag.set(i,a)', 'a.add(Pfe(e==="bus"?distantBus(r):e==="truck"?distantTruck(r):a)),Ag.set(i,a)')
    game = replace_once(game,'e===`bus`||e===`truck`||e===`utility`||e===`scooter`){let t=new I(Wd,qd)', 'e===`utility`||e===`scooter`){let t=new I(Wd,qd)')
    game = replace_once(game, 'new ma(1.18,.186)', 'new ma(1.81,.288)')
    game = replace_once(game, 'o.position.set(0,2.912,6.002)', 'o.position.set(0,2.758,6.002)')

    game = replace_once(game, 'vec2 plaza= scienceSouthXZ', '{ vec2 plaza= scienceSouthXZ')
    game = replace_once(game, 'stagger*(1.-.06*(1.-smoothstep(.004,.018+aa,border)));',
                        'stagger*(1.-.06*(1.-smoothstep(.004,.018+aa,border))); }')
    # Align legacy vehicle paths with the gate posts and estate junctions.
    game = replace_once(game,'[452,-158.7],[463,-158.3],[470.1,-158.3],[481,-157.7]','[452,-158.7],[459.7,-158.45],[470.1,-158.3]')
    game = replace_once(game,'华地润园南门西侧通道`,type:`service`','华地润园南门西侧人行通道`,type:`footway`')
    game = replace_once(game,'[774.7,-247.1],[775,-240],[776,-232],[777.1,-223]','[777.1,-223]')
    game = replace_once(game,'[689,-47.9],[705,-47.5]','[689,-47.9],[696,-45],[703,-45],[705,-47.5]')
    game = replace_once(game, 'V(XJ.trees,[621,-175]', 'V(gardenTreePoints(XJ.trees).concat(gateTrees),[621,-175]')
    game = replace_span(game, 'let n=5+z7()*3,r=Math.hypot(e-S7,t-C7)<145;', 'var U7=e=>{};', '''
  const height=5+z7()*3,near=Math.hypot(e-S7,t-C7)<145;
  // The legacy vegetation used the shared seed, also used to space the next trees.
  for(let i=0;i<(near?9:5);i++)z7();
  __mzLegacyGroves.push([e,t,height+1.9,habitat]);
}
''')
    game = replace_once(game, 'function H7(e,t){', 'function H7(e,t,habitat=\'park\'){')
    game = replace_once(game, 'H7(r+(a-r)*t/s,i+(o-i)*t/s)', "H7(r+(a-r)*t/s,i+(o-i)*t/s,'street')")
    game = replace_once(game, '||H7(e,t)}}S+=f', "||H7(e,t,'street')}}S+=f")
    game = replace_once(game, 'of Got)H7(e,t);', "of Got)H7(e,t,'street');")
    game = replace_once(game, 'var U7=e=>{};', '''var U7=e=>{};
const __mzLegacyGroves=[];
function __mzShrub(x,z,width,height,depth,kind,seed,level=.16){
  __mzTrees().shrub(x,K(x,z)+level,z,width,height,depth,kind,seed);
}
function __mzRenewLegacyTrees(){
  const planting=__mzTrees();
  for(const [x,z,height,habitat] of __mzLegacyGroves){
    if(planting.nearPlant(x,z,2.12))continue;
    const seed=x*61.721+z*41.323,sample=Math.abs(Math.sin(seed)*14872.45)%1;
    planting.add(x,K(x,z)-.38,z,height,chooseTree(habitat,sample),seed,
      habitat==='park'?.93:.85,habitat==='park'?'soil':'street');
  }
  __mzLegacyGroves.length=0;
}''')
    # Public display court only: one veteran crape myrtle in the water garden.
    game = replace_once(game, 'Xie=[[865.53,77.17,4.2]', 'Xie=[[865.53,77.17,4.2,{treeKind:"crape"}]')
    game = replace_span(game, 'function V(e,t,n,r,i,a,o,s=!0){', 'function MGe(){', '''function V(points,_center,_draw,_group,floor){
  const planting=__mzTrees();
  for(const [x,z,size,plan] of points){
    if(planting.nearPlant(x,z,.95))continue;
    const seed=x*78.23+z*51.37,sample=Math.abs(Math.sin(seed)*8556.22)%1;
    const h=size?Math.min(21,Math.max(2.9,2.4+size*.80)):5.6+sample*2.8;
    const habitat=z>-341&&z<-70&&x>450&&x<830?'court':'street';
    planting.add(x,floor(x,z)-.43,z,h,plan?.treeKind??chooseTree(habitat,sample),seed,1,habitat==='street'?'street':'soil');
  }
}
''')
    game = replace_span(game, 'function Ul(e,t,n,r,i,a=', 'function ose(e){', '''function Ul(groves,avenue,_scene,floor,_cull,name='明珠广场'){
  const planting=__mzTrees();
  const garden=/院|庭|幼儿园|校园|徽园.*园/.test(name)?'court':/湖岸|河岸/.test(name)?'shore':'park';
  function plant([x,z,width,scale=1],roadside){
    if(planting.nearPlant(x,z,.95))return;
    const seed=x*32.731+z*47.642;
    const sample=Math.abs(Math.sin(seed)*17248.57)%1;
    const spread=width??5.3+sample*3.6;
    const h=(roadside?4.8+.47*spread:3.55+.67*spread)*scale*(.90+.24*sample);
    const habitat=roadside?'street':garden;
    planting.add(x,floor(x,z)-.126,z,h,chooseTree(habitat,sample),seed,
      Math.min(1.23,Math.max(.67,spread*scale/h)),roadside?'street':'soil');
  }
  for(const row of groves)plant(row,false);
  for(const row of avenue)plant(row,true);
}
''')
    game = replace_once(game, 'r(l,.87,u,1.4,.68+s%3*.08,1.5,[7901292,8426609,7374698][s%3],s*1.7,i)',
        "__mzShrub(l,u,2.73,1.12+s%3*.12,2.83,s%3?'osmanthus':'camphor',s*31+e,.41)")
    game = replace_once(game, 't(a,.55+i*.12,o,r*(.85+i*.045),.83+i*.15,r*.7,[6649669,7833413,5269565][i],PY+i*.9,u)',
        "__mzShrub(a,o,r*1.77,.92+i*.19,r*1.36,i===2?'camphor':'osmanthus',a*47+o*33,.19)")
    game = replace_once(game, 't(s,c-i(s,l)+a*.52,l,r*.53,a*.55,r*.48,o,e*.33,f)',
        "__mzShrub(s,l,r*1.10,a*.79,r*.99,o===9281380?'camphor':'osmanthus',e*51+n*21,c-i(s,l)+.26)")
    game = replace_once(game, 'let f=new fa(1,1);function p(e,n,r,a,o){let[s,l]=VB(e,n);',
        'function p(e,n,r,a,o){let[s,l]=VB(e,n);')
    game = replace_once(game, 'r(e,.48,t,1.52,.66,1.18,7178065,.34,o),r(e+.39,.64,t-.24,.86,.55,.8,8557661,.75,o)',
        "__mzShrub(e,t,2.86,1.11,2.21,'osmanthus',e*71+t*23,.145),__mzShrub(e+.39,t-.24,1.59,.85,1.51,'camphor',e*13+t*32,.33)")
    game = replace_once(game, 'e(u+.8*(i-u)/p,.5,f+.8*(a-f)/p,.68,.5,.68,n%3==1?6845523:7635547,n*.6,t)',
        "__mzShrub(u+.8*(i-u)/p,f+.8*(a-f)/p,1.39,.95,1.31,n%3===1?'camphor':'osmanthus',u*37+f*57,.13)")
    game = replace_once(game, 'n(e,.43,t,i,.46,i*.72,8753515,.12,r)',
        "__mzShrub(e,t,i*1.95,.83,i*1.40,'osmanthus',e*29+t*41,.16)")
    game = replace_once(game, 'hV(XJ.beds.map(([e])=>e),.135', 'hV(gardenBedEdges(XJ.beds.map(([e])=>e)),.135')
    game = replace_once(game,'function khe(e,t,n){for(let[t,r]of Object.entries(Ehe))', 'function khe(e,t,n){Object.assign(Ehe,gateFence());for(let[t,r]of Object.entries(Ehe))')
    game = replace_span(game,'function Ohe(e,t){','function khe(e,t,n){','const Ohe=runyuanRise;')
    # Same projections, split order and local grade; avoid three temporary
    # flattened coordinate lists for every road strip and ground polygon.
    game = replace_once(game,
        'function qc(e){let t=[e];for(let e of[e=>e[0],e=>e[1],e=>e[0]+e[1]]){let n=t.flat().map(e),r=Math.max(...n);for(let i=(Math.floor(Math.min(...n)/Kc)+1)*Kc;i<r;i+=Kc)t=t.flatMap(t=>Kae(t,t=>e(t)-i))}return t}',
        """const gradeAxes=[p=>p[0],p=>p[1],p=>p[0]+p[1]];
function qc(e){
  let pieces=[e];
  for(const value of gradeAxes){
    let minimum=Infinity,maximum=-Infinity;
    for(const poly of pieces)for(const point of poly){
      const v=value(point);minimum=Math.min(minimum,v);maximum=Math.max(maximum,v);
    }
    for(let cut=(Math.floor(minimum/Kc)+1)*Kc;cut<maximum;cut+=Kc)
      pieces=pieces.flatMap(poly=>Kae(poly,p=>value(p)-cut));
  }
  return splitGrade(pieces,Kae);
}
""")
    game = replace_once(game,'let r=e.map(e=>b[e]);if(s){let e=r.map','let r=e.map(e=>b[e]);if(s||(t-n<.23&&d===undefined&&f===undefined&&nearGrade(r.map(v=>[v.x,v.y])))){let e=r.map')
    game = replace_once(game,'K(C.getX(e),C.getZ(e))-.45','Gae(Obt,C.getX(e),C.getZ(e))-.45')
    # Follow the two sloping panes of the Fozhang Road shopfront. Keep each
    # original light, post, outer drip edge and the six existing dark rails.
    game = replace_once(game,
        'for(let n of[-.5,0,.5])_(e+n*(t+.08),3.864,.68,.064,.105,1.23,d);',
        'for(let n of[-.5,0,.5]){let z=e+n*(t+.08);i(806.68,l+3.833-s(806.68,z),z,.064,.046,1.2,d,g,void 0,.087)}')
    # Keep the north bay cornice. This name is historical, not the playable shop.
    game = replace_once(game, 'a(`淮南牛肉汤`,806.348,l+3.46,-217.74,2.64,.54,g,``,`#de7864`),', '')
    game = replace_once(game,'let D=Ztt(U,q,K);','runyuanServiceLane(X);X([[434,-128],[816,-128],[816,-26],[434,-26],[434,-128]],-.12,-.12,0x949174,`runyuan-soil`,[],0,true);let D=Ztt(U,q,K);')
    game = replace_once(game,'F9.rotation.x=It.damp(F9.rotation.x,y,7,t);', '''const carX=d9?o9:F9.position.x,carZ=d9?s9:F9.position.z,slopeHeading=d9?c9:F9.rotation.y;
  const ax=Math.sin(slopeHeading)*1.4,az=Math.cos(slopeHeading)*1.4;
  const gradePitch=Math.atan2(runyuanRise(carX-ax,carZ-az)-runyuanRise(carX+ax,carZ+az),2.8);
  F9.rotation.order='YXZ';
  F9.rotation.x=It.damp(F9.rotation.x,y+gradePitch,7,t);''')
    game = replace_once(game,'let m=[];for(let n of this.actors){let r=n.sample(e),i=n.position;',
                        'let m=[],viewX=n,viewZ=r,viewRadius=i;for(let n of this.actors){const b=n.extent;if(b&&!n.position&&(b[0]-viewX)**2+(b[1]-viewZ)**2>(b[2]+viewRadius+12)**2)continue;let r=n.sample(e),i=n.position;')
    game = replace_once(game,'let blocked=d9?z9.blocksVehicle','if(__mzLandmarks?.blocks(nx,nz,nh,d9))return null;let blocked=d9?z9.blocksVehicle')
    game = replace_once(game,'let t=Xbt();if(t)', 'if(!f9&&!d9&&__mzLandmarks?.interact(o9,s9,__mzGame.showToast))return;let t=Xbt();if(!t&&!d9&&!f9&&__mzUseStreet())return;if(t)')

    # Mingzhu's outer basin + canal and three shallow bowls, not the jets or lakes.
    quiet_water = 't.startsWith(`outdoor-pool-water:danxia:`)||t.startsWith(`eco-water:jiuxi:`)?.24'
    game = replace_once(game, quiet_water,
        't===`mingzhu-fountain-water:4484455`||t===`mingzhu-fountain-water:5471857`||' + quiet_water)
    game = replace_once(game,'return .89+.08*sin(waterClock*.87+phase)+.03*sin(waterClock*2.2+phase*2.);',
        """float bar=waterClock*.2945243;
   float sweep=.5+.5*cos(bar-phase*.72);
   float chorus=smoothstep(-.28,.82,sin(bar*.5));
   return .36+.47*sweep+.16*chorus+.055*sin(waterClock*1.52+phase);""")
    game = replace_once(game,'vec3(.67,.36,1.),dusk*lamp*.78',
        'mix(vec3(.26,.78,.91),vec3(.99,.61,.31),.5+.5*sin(waterClock*.14726+vPath.w*.34)),dusk*(.30+.68*lamp)')
    game = replace_once(game,'vec3(.62,.43,.83),dusk*fade*.68','mix(vec3(.31,.73,.83),vec3(.90,.61,.43),.5+.5*sin(waterClock*.14726+vImpact.z*.34)),dusk*fade*.72')
    game = replace_once(game, 'a.push({lamps:g,side:c}),n.push([u,d,.065,.065,3])',
                        'a.push({lamps:g,side:c,display:walkDisplay(__mzTHREE,e,u,h+3.13,d,m,.52)}),n.push([u,d,.065,.065,3])')
    game = replace_once(game, 'for(let{lamps:t,side:n}of a){let r=n===2?_he(e):ry(e,n)===2;',
                        'for(let{lamps:t,side:n,display}of a){const state=v=>n===2?_he(v):ry(v,n)===2;let r=state(e);display(r,secondsUntilChange(e,state));')
    game = replace_once(game,'if(blocked)return null;',
                        'if(blocked||__mzNeighborhoods?.blocks(nx,nz,ny,nh,d9,V9.radius))return null;')
    # The original vehicle lamps are retained. Controllers with their own
    # pedestrian scripts keep their original timing in both directions.
    game = replace_once(game, 'let a=i===`lotusMetroSignals`?ry(t,n):i===`jinzhaiFurongSignals`?_y(t,n):z_e(t+r,n);',
                        'let a=__mzRoadSigns?.junctions.survey.get(i)?.clock.read(t,n).state??(i===`lotusMetroSignals`?ry(t,n):i===`jinzhaiFurongSignals`?_y(t,n):z_e(t+r,n));')
    game = replace_once(game, '||bhe(e,n,t.position)||', '||__mzRoadSigns?.junctions.stopsTraffic(e,n,t.position)||__mzNeighborhoods?.stopsTraffic(n,t.position)||bhe(e,n,t.position)||')
    game = replace_once(game,'i=r||e===`huadiSouthGate`','i=r||e===\'runyuanBlock3\'||e.startsWith(\'dailyBus\')||e.startsWith(\'visit-\')||e.startsWith(\'marketCart\')||e.startsWith(\'roadSignSpot\')||e.startsWith(\'townMark\')||e.startsWith(\'lifeTour\')||e.startsWith(\'foodRack\')||e.startsWith(\'civicSpot\')||Object.hasOwn(__mzMediaViews,e)||Object.hasOwn(__mzNeighborhoods?.spots??{},e)||__mzLandmarks?.sites.some(s=>s.key===e)||__mzCycles?.hubs.some(s=>s.key===e)||e===`huadiSouthGate`')
    # Preserve the other three plaza fronts, retail candidates and original footprint.
    shangze_slab = "f(c*.54,.98,4.54,c*.44,.17,1.84,9149337),f(c*.54,1.94,4.55,c*.44,.19,.12,11384494)"
    game = replace_once(game, shangze_slab,
        "(mYe.some(row=>row.key==='southeast'&&row.base[3]===r&&row.base[0]===i)"
        "?__mzShangzePorch(e,t,n,r,i):(" + shangze_slab + "))")
    game = replace_once(game, "let D=Ztt(U,q,K);", "__mzPrepareRetail();let D=Ztt(U,q,K);")
    game = replace_once(game, "add:u,finish:d,setDusk:",
                        "add:(...bay)=>{__mzRetail.register(...bay);u(...bay)},finish:d,setDusk:")
    game = replace_once(game, "D.finish(),kbt()", "D.finish(),registerPoolShops(__mzRetail,K),registerOldTownShops(__mzRetail,e.oldTownMap,K),registerLeijieShops(__mzRetail,K),__mzRetail.finish(A9,e9,e.features,e.infill.districts.refit),kbt()")
    game = replace_once(game, "Brt(T0,g,r,l,u,w0,a),", "Brt(T0,g,r,l,u,w0,a),__mzRetail?.register(T0(Lrt,.755),w0,u,3.52,`legacy`,1,1.70),")
    surface = "function X(e,t,n,r,i,a=[],o=0,s=!1,c=!1,l=0,u=0,d,f,p){"
    game = replace_once(game, surface, surface + "\n  if(n===0&&!a.length&&(!s||i===`lianhua-market-wall`))__mzRetail?.consider(e,t,f,l,i===`lianhua-market-wall`);\n")
    game = replace_once(game, 'i===`pavement`&&Rs(e[0][0],e[0][1])&&(w=(r===7831168?`pavement:pbr:`:`pavement:walk:`)+r)',
        'i===`pavement`&&(w=(r===7831168?`pavement:pbr:`:`pavement:walk:`)+r+`/`+Math.floor(e[0][0]/256)+`/`+Math.floor(e[0][1]/256))')
    game = replace_once(game, '))?12958887:u===2?13286812:7831168,y=r===`huadi-central-walk`',
        '))?12958887:o===`pedestrian`?12367780:o===`footway`||o===`steps`?11710901:u===2?13286812:7831168,y=r===`huadi-central-walk`')
    game = replace_once(game, 'let e=Number.isInteger(c)&&c>0?c:2,o=p>1242.4',
        'let oneWay=[`yes`,`1`,`true`,`-1`].includes(n.oneway)||n.junction===`roundabout`,e=roadLanes(n,x),split=laneSplit(n,e),o=p>1242.4')
    game = replace_once(game, 'for(let n=1;!v&&n<e;n++){let a=(n/e-.5)*x;',
        'for(let n=1;!v&&n<e;n++){let a=(n/e-.5)*x,divider=!oneWay&&n===split?0xe8c866:0xe4e4db;if(divider===0xe8c866&&e>=4){for(let d0=0;d0<f;d0+=5){let f0=d0/f,f1=Math.min(1,(d0+5)/f),mid=(f0+f1)*.5;if(!Cpe(r,t+l*mid,i+d*mid))for(let side of [-.155,.155])$(t+l*f0,i+d*f0,t+l*f1,i+d*f1,.128,a+side,.105,divider,`lane-markings`)}continue;}')
    game = replace_once(game, '.15,a,.105,15852461,`lane-markings`)', '.15,a,.105,divider,`lane-markings`)')
    game = replace_once(game, 'if(!_&&!o&&!u&&(n.oneway===`yes`||n.oneway===`-1`)&&f>28&&Math.hypot(p,g)<1450)',
        'if(!_&&!o&&!u&&(n.oneway===`yes`||n.oneway===`-1`)&&f>28&&Math.hypot(p,g)<1450&&!isSignalApproach(p,g,b))')
    game = replace_once(game, "gue=[143,1475,Math.PI/2]", "gue=[142,1476.4,2.06]")
    game = replace_once(game, "vbt=e=>new Oa({color:e,side:2})", "vbt=e=>z(new L({color:e,side:2,roughness:.94}),`soil`)")
    game = replace_once(game, "new Oa({map:t,alphaTest:.53})", "new L({map:t,alphaTest:.53,roughness:.91})")
    game = replace_once(game, 'let w=new I(S,vbt(12895402));A4(w.material)',
        '''const earth=groundFinish(new L({color:0xbbb6a4,side:2,roughness:.96,envMapIntensity:.24}),'earth');
        let w=new I(S,earth);w.name='主城区 · 地表';A4(w.material)''')
    game = replace_once(game, 'let E=await y$e(S);A4(E.material)',
        "let E=await y$e(S);E.name='主城区 · 草地分布';groundFinish(E.material,'turf');A4(E.material)")
    # Fountain: join the cross-path at the old stage height. Trim the existing
    # 5-degree chords exactly, with three short returns into the taller seats.
    # Project onto canal axes only in these Fl predicates: long and split edges
    # otherwise disagree at a tie. Keep stone materials and shared risers.
    game = replace_span(game, 'for(let e=0;e<d.length;e++){let[t,n,r,c]=d[e],p=J0(t,n);',
                        'let p=new _r;p.setAttribute(`position`,new F(f,3)),p.computeVertexNormals();let m=new I(p,new Oa({color:10654332,side:2}));',
                        r'''const gap=1.1,w=d[0][2],depth=k=>gap+k*.4,stop=depth(3),cap=[.38,.57,.76,1];
    const edge=r=>{
      const a=Math.PI/36,b=(Math.floor(Math.asin(stop/r)/a)+.5)*a;
      return (r*Math.cos(a/2)-stop*Math.sin(b))/Math.cos(b)
    };
    const tip=(r,k,j)=>V0(-depth(k),r?j*edge(r):0);
    const arc=(r,k)=>{
      const a=J0(0,r).slice(0,-1),n=a.findIndex(([x,z])=>(L0[0]-x)*z0+(L0[1]-z)*B0>=stop);
      const b=[tip(r,3,1),...a.slice(n,-n),tip(r,3,-1)];
      return k<3?[tip(r,k,1),...b,tip(r,k,-1)]:b
    };
    const face=([x,z],[u,v],h,g)=>{
      if(h===g)return;
      const y=o(x,z),b=o(u,v);
      f.push(x,y+h,z,u,b+h,v,u,b+g,v,x,y+h,z,u,b+g,v,x,y+g,z)
    };
    const at=(x,z)=>Math.round(((x-L0[0])*z0+(z-L0[1])*B0)*1e9),
      across=(x,z)=>Math.round(((z-L0[1])*z0-(x-L0[0])*B0)*1e9),
      deck=(p,h)=>{
        const q=p.map(([x,z])=>[at(x,z),across(x,z)]);
        i(p,h,(_,x,z)=>at(x,z)<-stop*1e9?a(p,x,z):a(q,at(x,z),across(x,z)))
      };
    const tread=(p,h,c)=>{s(p,h,c,`mingzhu-fountain-seating`);deck(p,h)};
    for(let e=0;e<d.length;e++){
      const [t,n,r,c]=d[e],m=d[e+1]?.[2]??.065,k=cap.findIndex(v=>v>=r),h=arc(n,k);
      const ring=b=>H0(t?[...b,...arc(t,k).reverse()]:b);
      tread(ring(h),r,c);
      if(t)s(ring(arc(t+.25,k)),r+.012,u,l);
      const pad=k<3?1:0;
      for(let b=pad+1;b<h.length-pad;b++)face(h[b-1],h[b],r,m);
      for(const j of [-1,1]){
        for(let b=0;b<3;b++)face(tip(n,b,j),tip(n,b+1,j),Math.min(r,cap[b]),Math.min(d[e+1]?.[2]??0,cap[b]));
        for(let b=0;b<=k;b++){
          let x=tip(t,b,j),y=tip(n,b,j);
          face(x,y,Math.min(r,cap[b]),b?cap[b-1]:t>=29.6?0:w);
          if(t&&b===k)face(x,tip(t+.25,b,j),Math.min(r,cap[b])+.012,Math.min(r,cap[b]));
        }
      }
    }
    for(const j of [-1,1]){
      for(const [b,t,n] of [[0,17.9,31.5],[1,20.5,31.5],[2,25.9,29.6]]){
        tread(H0([tip(t,b,j),tip(n,b,j),tip(n,b+1,j),tip(t,b+1,j)]),cap[b],d[2][3])
      }
      face(V0(0,j*G0),V0(0,j*2.7),.22,w);
      face(V0(-gap,j*29.8),V0(0,j*29.8),w,0);
    }
    face(V0(0,-29.8),V0(0,29.8),w,0);
    const strip=H0([V0(-gap,-29.8),V0(0,-29.8),V0(0,29.8),V0(-gap,29.8)]);
    s(strip,w,11969163,`mingzhu-fountain-crosswalk`);deck(strip,w);
    ''')
    # Mingzhu fountain NE walk: fit one narrow lawn seam between the two
    # diagonal approaches. Use the measured game edge, not a new collider.
    game = replace_once(game, 'for(let[e,...t]of Y0.woods)', '''{
      const p=(s,d)=>V0(R0+s,-(30.02647+.02931*s+d));
      X(H0([p(-68,1.50),p(-32.7,1.50),p(-32.7,2.55),p(-68,2.55)]),.085,.085,f.lawn,`central-lawn`,[],0,!0);
    }for(let[e,...t]of Y0.woods)''')
    game = replace_once(game, 'function Tbt(e,t,n){',
        '''function Tbt(e,t,n){
        const ground=taggedGround(e);
        if(ground)return groundFinish(new L({color:t,roughness:.94,envMapIntensity:.26,side:2}),ground);
        // Historical 2023 photo fit: the public name-stone bed has a low leaf edge.
        // Keep its surveyed mesh, colour and lip. Use the existing continuous leaf grain.
        if(e==='primary-name-stone-bed:6450498')
          return z(new L({color:t,side:2,roughness:.94}),'grass');
        // Oufeng west entrance: keep Qnt's tints and use unjointed grain under the existing radial inlays.
        if(e==='oufeng-west-apron:13287077'||e==='oufeng-west-walk:13879475'||
           e==='oufeng-c-walk:13352872')
          return z(new L({color:t,side:2,roughness:.94}),'pavers');
        if(e==='oufeng-west-circle:14801606'||e==='oufeng-west-paving-inlay:12629143'||
           e==='oufeng-west-paving-inlay:13089697'||e==='oufeng-west-paving-inlay:12826524')
          return z(new L({color:t,side:2,roughness:.94}),'granite');
        ''')
    # Remove only the old visual cuboids and caps from the public name-stone bed.
    game = replace_once(game, ';for(let e=0;e<23;e++){let n=-3.16+e*.28,r=.12+e*7%5*.024;t(s+.87,.23+r*.5,c+n,.23,r,.27,e%3==0?6978888:8293202,e*.74),e%4==1&&t(s+.89,.265+r,c+n,.095,.069,.11,e%3==0?13674629:12020324)}', '')
    game = replace_once(game, 'if(!(t instanceof L)||t.userData.pbrTile)return;',
        'if(!(t instanceof L)||t.userData.pbrTile||t.userData.groundFinish)return;')
    game = replace_once(game, 'function Qbt(e,t,n,r,i,a,o,s,c,l){({features:e,roadDetails:t}=zoe(e,t))',
        'function Qbt(e,t,n,r,i,a,o,s,c,l){e=e.filter(row=>!theatreBridgeWays.has(row[1]));({features:e,roadDetails:t}=zoe(e,t))')
    game = replace_once(game, 'Koe(e,t);for(let[n,r,,,,i]of e)',
        'Koe(e,t);beihaiWalk(e,X);for(let[n,r,,,,i]of e)')
    # The terrain stencil is used by reflection passes as well as the camera.
    # Preserve CubeUV lighting on those materials and omit the unused cube sampler.
    stencil_start = game.index("function A4(e,t,n")
    stencil_end = game.index("var fct=", stencil_start)
    stencil = game[stencil_start:stencil_end]
    guard = "#if defined(USE_ENVMAP) && !defined(ENVMAP_TYPE_CUBE_UV)\n#undef USE_ENVMAP\n#endif\n"
    stencil = stencil.replace("e.vertexShader=`varying vec2 trenchXZ;", "e.vertexShader=`" + guard + "varying vec2 trenchXZ;")
    stencil = stencil.replace("e.fragmentShader=(n?", "e.fragmentShader=`" + guard + "`+(n?")
    game = game[:stencil_start] + stencil + game[stencil_end:]
    game = replace_once(game, "e.fragmentShader=`varying vec2 stoneXZ;", "e.fragmentShader=`" + guard + "varying vec2 stoneXZ;")
    # Offscreen shop-window views can compile the tiles with a cube sampler on the tile atlas unit.
    for stage, anchor in (("vertex", "varying vec3 tileWorld;"), ("fragment", "uniform sampler2D tileSurface;")):
        old = f"e.{stage}Shader=`\n   {anchor}"
        game = replace_once(game, old, f"e.{stage}Shader=`{guard}   {anchor}")
    game = replace_once(game, "wind: { value: 0.85 }", "wind: { value: 0.85 }, dark: { value: 0 }")
    game = replace_once(game, "s.uniforms.uWindAmp=__mzU.wind;", "s.uniforms.uWindAmp=__mzU.wind;s.uniforms.mzFoliageDark=__mzU.dark;")
    needle = "s.fragmentShader=s.fragmentShader.replace(`#include <normal_fragment_begin>`"
    override = (
        "s.fragmentShader=`uniform float mzFoliageDark;\n`+s.fragmentShader.replace(`#include <emissivemap_fragment>`,"
        "`#include <emissivemap_fragment>\n   totalEmissiveRadiance *= 1.-mzFoliageDark*.94;`)"
        ".replace(`#include <normal_fragment_begin>`"
    )
    game = replace_once(game, needle, override)
    game = replace_once(game, "`)}," + "e}function Rs(e,t)", "`)},asphaltWeather(e,t),e}function Rs(e,t)")
    game = replace_span(game, "function aae(e,t,n)", "function B(e,t,n=", """function aae(renderer,scene,sky){
  renderer.toneMapping=4;
  renderer.toneMappingExposure=.98;
  renderer.outputColorSpace=Ke;
  const probeScene=new Dn();
  const material=sky.material.clone();
  material.uniforms.clouds.value=sky.material.uniforms.clouds.value;
  material.uniforms.ibl.value=1;
  probeScene.add(new I(new _a(24,36,18),material));
  const pmrem=new xo(renderer), probes=new Map();
  let active, loadedVersion=-1;
  return weather=>{
    const key=typeof weather==='string'?weather:weather?'dusk':'sunny';
    const source=sky.material.uniforms, version=source.clouds.value.version;
    if(active===key&&version===loadedVersion)return;
    const cached=probes.get(key);
    if(cached?.version===version)scene.environment=cached.target.texture;
    else{
      material.uniforms.dusk.value=source.dusk.value;
      material.uniforms.nightSky.value=Number(key==='night');
      material.uniforms.rainSky.value=Number(key==='rain');
      material.uniforms.sunDirection.value.copy(source.sunDirection.value);
      const target=pmrem.fromScene(probeScene,.022,.1,40,{size:128});
      scene.environment=target.texture;
      cached?.target.dispose();
      probes.set(key,{version,target});
    }
    scene.environmentIntensity=key==='night'?.72:key==='rain'?.69:.83;
    active=key;loadedVersion=version;
  };
}""")
    game = replace_once(game, 'return new L({color:new P(e).multiplyScalar(t===`road`?.76:t===`stone`?.92:1),roughness:i,metalness:t===`metal`?.38:0,envMapIntensity:t===`metal`?.85:t===`road`?.3:.49,side:n?0:2,vertexColors:r})}function zs',
        'const material=new L({color:new P(e).multiplyScalar(t===`road`?.76:t===`stone`?.92:1),roughness:i,metalness:t===`metal`?.38:0,envMapIntensity:t===`metal`?.85:t===`road`?.3:.49,side:n?0:2,vertexColors:r});return t===`wall`?cityFinish(material,\'concrete\'):material}function zs')
    game = replace_once(game, "uniforms:{dusk:{value:0},ibl:{value:0},clouds:{value:n},sunDirection:{value:e}}",
                        "uniforms:{dusk:{value:0},nightSky:{value:0},rainSky:{value:0},ibl:{value:0},clouds:{value:n},sunDirection:{value:e}}")
    sky_start = game.index("fragmentShader:`", game.index("function ett(")) + len("fragmentShader:`")
    sky_end = game.index("`", sky_start)
    game = game[:sky_start] + read_source("sky.glsl") + game[sky_end:]
    game = replace_once(game, 'gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);\n   }`,fragmentShader:`uniform float dusk;',
        'gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);\n    gl_Position.z=gl_Position.w*.99998;\n   }`,fragmentShader:`uniform float dusk;')
    game = replace_span(game, ",Zf=[{name:`commuter`", "var ap=21", """;
let characterFactory;
function Vle(style,child=false,role){
  characterFactory??=createCharacterFactory({Group:yn,Bone:Jr,Skeleton:Bee,SkinnedMesh:Ree,
    BufferGeometry:_r,Float32BufferAttribute:F,Uint16BufferAttribute:sr,MeshStandardMaterial:L,MeshPhysicalMaterial:Ea,Color:P,
    CanvasTexture:yi,SRGBColorSpace:Ke,DoubleSide:2,PlaneGeometry:ma,Sphere:ur,Vector3:N});
  return characterFactory(style,child,role);
}
function ip(style=0,child=false,role){
  const group=new yn(),body=Vle(style,child,role??'pedestrian'),{proxy}=body;
  const stature=body.group.userData.mzPortrait.age==='child'?.70:1;
  group.scale.setScalar(stature);
  const impostor=new I(proxy.front,proxy.material);
  impostor.name='远景行人';impostor.position.y=proxy.center;impostor.castShadow=impostor.receiveShadow=true;
  body.group.visible=role==='player';impostor.visible=!body.group.visible;
  group.add(impostor,body.group);
  group.userData.mzPortrait=body.group.userData.mzPortrait;
  group.userData.mzRig=body.rig;
  group.userData.mzMotion={stride:(typeof style==='number'?style*.17:0)%1};
  group.userData.releaseBones=body.group.userData.releaseBones;
  group.userData.face=(camera,yaw,time,moving)=>{
    const {x,z}=group.position,dx=camera.position.x-x,dz=camera.position.z-z;
    if(role!=='player'&&group.visible){
      const q=impacts.pedestrian(group,x,group.position.y,z,yaw);
      if(q)group.position.set(q.x,q.y,q.z);
    }
    const detail=role==='player'||dx*dx+dz*dz<(body.group.visible?18:16)**2;
    body.group.visible=detail;impostor.visible=!detail;
    if(detail){
      group.rotation.y=yaw;
      body.pose(advanceGait(group.userData.mzMotion,time,x,z,moving?1:0,group.scale.y*body.stride));
    }else{
      group.rotation.y=Math.atan2(dx,dz);
      const sight=(Math.sin(yaw)*dx+Math.cos(yaw)*dz)/Math.max(1,Math.hypot(dx,dz));
      impostor.geometry=sight>=0?proxy.front:proxy.back;
      impostor.scale.x=.83+.17*Math.abs(sight);
      impostor.rotation.z=moving?.028*Math.sin(time*7.8+x):0;
    }
  };
  return group;
}
""")
    game = replace_once(game, "var P9=ip(),F9=", "var P9=ip(0,false,'player'),F9=")
    game = replace_span(game, "async function mxt(", "async function hxt(", """async function mxt(entry){
  if(!entry)return;
  const [x,z]=entry.geometry.coordinates;
  Z.push([[-8,-13],[8,-13],[8,10],[-8,10],[-8,-13]].map(([a,b])=>nbt(x,z,a,b)));
  e9.chapel=[...nbt(x,z,0,52),h7+Math.PI];
  const chapel=await __mzLoadAsset('chapel');
  chapel.name='欧风街 · 婚礼堂';
  chapel.traverse(finishChapel);
  chapel.rotation.y=h7;
  const box=new Vn().setFromObject(chapel), center=box.getCenter(new N());
  chapel.position.set(x-center.x,K(x,z)-box.min.y,z-center.z);
  U.add(chapel);
  v7.shadowMap.needsUpdate=true;
}""")
    # Nine static bikes at the Jinzhai crossing. The .125 m stone landing is
    # above terrain; the 18-sided tyres already clear terrain by .01206 m.
    crossing_bikes = 'r0(-197.1+e*1.14,-13.65-e%2*.16),a=n(r,i)'
    game = replace_once(game, crossing_bikes, crossing_bikes + '+.113')
    # drt builds six fixed batches. Their unit geometry is at the origin;
    # seal instance bounds once after the last setMatrixAt, before world culling.
    game = replace_once(game, 'r.add(n)}e.add(r)}var frt=Math.hypot(41,31)',
        'r.add(n)}for(const bike of r.children){bike.computeBoundingSphere();'
        'bike.userData.oufengWestBike=true}e.add(r)}var frt=Math.hypot(41,31)')
    game = replace_once(game, 'let s=o.geometry.boundingSphere;',
        'let s=o.userData?.oufengWestBike===true?o.boundingSphere:o.geometry.boundingSphere;')
    game = replace_once(game, "mall:[...qz(124,-187),Kz-2.94]", "mall:[...qz(124,-187),matchMedia('(pointer: coarse) and (orientation: portrait)').matches?.16:-.19]")
    game = replace_once(game, "e===`beihai`?-3.35:3.4,n=o9+", "e===`beihai`?-3.35:e===`mall`?2.07:3.4,n=o9+")
    game = replace_once(game, "F9.position.set(n,.1+a9+K(n,r),r),F9.rotation.y=c9",
                        "F9.position.set(n,.1+a9+K(n,r),r),F9.rotation.y=e===`mall`?-.19:c9")
    game = replace_once(game, "a9=t[3]??0,Q=-.02;let n=", "a9=t[3]??0,Q=e===`mall`?-.03:-.02;let n=")
    game = replace_once(game,'function K(e,t){return Gae(Obt,e,t)+Ohe(e,t)}',
        '''var groundSamples;
function K(x,z){
  // Fit repeated wall corners, road edges and tree bases to the same exact height.
  const cache=groundSamples;
  const slot=(Math.imul(Math.round(x*256),1597334677)^Math.imul(Math.round(z*256),3812015801))&32767;
  const i=slot*3;
  if(cache&&cache[i]===x&&cache[i+1]===z)return cache[i+2];
  const height=oldTownGround(x,z,botanicGround(x,z,dashuGround(x,z,southGround(x,z,luogangGround(x,z,nanyanGround(x,z,qingyuanGround(x,z,feicuiGround(x,z,lakeDistrictGround(x,z,Gae(Obt,x,z))))))))))+Ohe(x,z);
  if(cache){cache[i]=x;cache[i+1]=z;cache[i+2]=height;}
  return height;
}''')
    # Oufeng A return, five upper window shades facing the chapel (Sohu 743431851, Hefei Metro 5338270042161404).
    return_bays = 'for(let e of[1.95,6.1,10.35,14.65,18.65,22])'
    return_windows = ('o(Y1(27.08,e),J1+Math.PI/2,s,2.8,`european`,Math.round(e)),'
                      'h(27.21,4.81,e,.4,.14,2.23,c),h(26.96,5.58,e,.41,1.31,1.52,l);')
    game = replace_once(game, return_bays + return_windows, return_bays + '{' + return_windows + '''
  if(e!==1.95){
    // Recess the rear edge into the wall as the last two bays taper toward the park.
    const rear=e===22?26.12:e===18.65?26.71:26.99,run=27.98-rear,rust=0x983e38;
    const [x,z]=Y1(rear+run/2,e);
    t(x,6.55+s-a(x,z),z,2,.065,Math.hypot(run,.34),rust,J1+Math.PI/2,void 0,Math.atan2(.34,run));
    h(27.98,6.34,e,.075,.13,2.02,rust);
  }
}''')
    # Oufeng C, the two upper faces overlooking the chapel square only.
    # Photo references: sohu.com/a/743431851_120510459 (1), weibo.com/2/detail/5338270042161404 (6).
    game = replace_once(game, 'function yrt(e,t,n,r,i,a,o,s){', '''var oufengCArch;
function yrt(e,t,n,r,i,a,o,s){
  const corner=e==='d53a6ac0-293c-454d-a26b-c54474e1b891'&&t.length===7&&
    t[4][0]===99.9&&t[4][1]===-143.4&&t[5][0]===107&&t[5][1]===-137.3&&
    t[6][0]===120.2&&t[6][1]===-152.5;
  if(corner&&!oufengCArch){
    // Keep the entire old unit box below the spring and the original sill at -.5.
    const outline=new Gi;
    outline.moveTo(-.5,-.5);outline.lineTo(.5,-.5);outline.lineTo(.5,1);
    outline.absellipse(0,1,.5,.5,0,Math.PI,false,0);outline.closePath();
    oufengCArch=new da(outline,{depth:1,curveSegments:4,bevelEnabled:false}).translate(0,0,-.5);
  }
''')
    game = replace_once(game, 'C=Math.max(2,Math.round(g/3.85));',
        'C=Math.max(2,Math.round(g/3.85)),upper=corner&&e>=5?oufengCArch:void 0;')
    game = replace_once(game, 'r(a,l+5.6,c,1.68,1.66,.35,p,S),r(a+b*.22,l+5.6,c+x*.22,1.26,1.32,.13,f,S)',
        'r(a,l+5.6,c,1.68,1.66,.35,p,S,upper),r(a+b*.22,l+5.6,c+x*.22,1.26,1.32,.13,f,S,upper)')
    game = replace_once(game, 'let u=[Math.floor(e/360),Math.floor(n/360),c.uuid].join(`:`),d=M7.get(u);d||(d={g:c,items:[],x:e,z:n},M7.set(u,d)),',
        '''const detail=(c===O7||c===oufengCArch)&&t>5.5&&Math.min(r,i,a)<.28&&Math.max(r,i,a)<7.5;
      const size=detail?144:360,gx=Math.floor(e/size),gz=Math.floor(n/size);
      let u=[gx,gz,c.uuid,+detail].join(`:`),d=M7.get(u);
      if(!d){d={g:c,items:[],x:e,z:n,detail,gx:(gx+.5)*size,gz:(gz+.5)*size};M7.set(u,d);}
      ''')
    game = replace_once(game, 'for(let{g:t,items:n,x:r,z:i}of M7.values())', 'for(let{g:t,items:n,x:r,z:i,detail,gx,gz}of M7.values())')
    game = replace_once(game, 'u.matrixAutoUpdate=!1,U.add(u),W.set(u,[r,i])}M7.clear()',
        'u.matrixAutoUpdate=!1,U.add(u),W.set(u,detail?[gx,gz]:[r,i]),u.userData.facadeDetail=detail}M7.clear()')
    game = replace_once(game,'function Il(e,t,n){let r=1/0',
        'function Il(e,t,n,reach=.65){const deck=__mzLuogang?.airfield?.deck(e,t,n,reach)??__mzElevated?.level(e,t,n,reach)??__mzFill?.transit?.deckLevel(e,t,n,reach)??__mzSwan?.deckLevel(e,t,n,reach)??__mzFeicui?.deckLevel(e,t,n,reach)??__mzNanyan?.deckLevel(e,t,n,reach)??__mzOldTown?.deckLevel(e,t,n,reach);if(deck!=null)return deck;let r=1/0')
    game = replace_once(game,'Math.abs(n-v)>.65))continue;let y=h>=', 'Math.abs(n-v)>reach))continue;let y=h>=')
    # The old terrain skirt used the height of the old northern edge across the new city.
    game = replace_once(game,'r.push(t*i,e(t*3e3,o*3e3)*a-.45,o*i)',
        'r.push(t*i,oldTownUnderlay(t*i,o*i,botanicUnderlay(t*i,o*i,dashuUnderlay(t*i,o*i,southUnderlay(t*i,o*i,luogangUnderlay(t*i,o*i,nanyanUnderlay(t*i,o*i,qingyuanTerrainUnderlay(t*i,o*i,feicuiTerrainUnderlay(t*i,o*i,(o===-1?Math.min(-1.6,e(t*3e3,-3e3)*a):e(t*3e3,o*3e3)*a)-.45)))))))),o*i)')
    game = replace_once(game,'Obt=t.map(', 'configureFeicuiGround(e.feicuiMap);Obt=t.map(')
    game = replace_once(game,'let S=new ma(6e3,6e3,80,80);',
        'configureQingyuanGround(e.qingyuanMap,(x,z)=>feicuiGround(x,z,Gae(Obt,x,z)));configureNanyanGround(e.nanyanMap);configureLuogangGround(e.luogangMap);configureDashuGround(e.dashuMap);configureBotanicGround(e.botanicMap);configureOldTown(e.oldTownMap);groundSamples=new Float64Array(32768*3).fill(NaN);let S=new ma(6e3,6e3,80,80);')
    game = replace_once(game,'C.setY(e,Gae(Obt,C.getX(e),C.getZ(e))-.45)',
        'C.setY(e,nanyanUnderlay(C.getX(e),C.getZ(e),feicuiTerrainUnderlay(C.getX(e),C.getZ(e),Gae(Obt,C.getX(e),C.getZ(e))-.45)))')
    game = replace_once(game,'U.add(w);let T=new I(jze(K),w.material);',
        '''U.add(w);
        const northernGround=new ma(6000,1800,80,24).rotateX(-Math.PI/2).translate(0,0,-3900);
        const northernVertices=northernGround.attributes.position;
        for(let i=0;i<northernVertices.count;i++){const x=northernVertices.getX(i),z=northernVertices.getZ(i);northernVertices.setY(i,K(x,z)-.45);}
        northernGround.computeVertexNormals();
        const northMesh=new I(northernGround,w.material);northMesh.name='北侧城区 · 地表';northMesh.receiveShadow=true;northMesh.renderOrder=-30;addTerrain(__mzTHREE,U,northMesh);
        const [west,,,south]=qingyuanTerrainRect,[,east,north]=feicuiTerrainRect;
        const feicuiTerrain=new ma(east-west,south-north,254,355).rotateX(-Math.PI/2).translate((west+east)/2,0,(north+south)/2);
        const feicuiVertices=feicuiTerrain.attributes.position,tints=new Float32Array(feicuiVertices.count*3);
        for(let i=0;i<feicuiVertices.count;i++){
          const x=feicuiVertices.getX(i),z=feicuiVertices.getZ(i);feicuiVertices.setY(i,K(x,z)-.43);
          const blend=(1-It.smoothstep(x,-4290,-3650))*It.smoothstep(z,70,390)*(1-It.smoothstep(z,2430,2740));
          const tint=campusTint(x,z);
          tints.set(feicuiLandTint(x,z).map((channel,i)=>It.lerp(channel,tint[i],blend)),i*3);
        }
        feicuiTerrain.setAttribute('color',new F(tints,3));
        feicuiTerrain.computeVertexNormals();
        const westMaterial=groundFinish(w.material.clone(),'earth');westMaterial.color.setHex(0xffffff);westMaterial.vertexColors=true;A4(westMaterial);
        const westMesh=new I(feicuiTerrain,westMaterial);westMesh.name='翡翠湖 · 磬苑地形';westMesh.receiveShadow=true;westMesh.renderOrder=-30;addTerrain(__mzTHREE,U,westMesh);
        {
          const [nx,ex,nz,sz]=nanyanRect;
          const survey=new ma(ex-nx,sz-nz,213,305).rotateX(-Math.PI/2).translate((nx+ex)/2,0,(nz+sz)/2);
          const vertices=survey.attributes.position,colors=new Float32Array(vertices.count*3);
          for(let i=0;i<vertices.count;i++){
            const x=vertices.getX(i),z=vertices.getZ(i);
            vertices.setY(i,K(x,z)-.428);
            colors.set(nanyanTint(x,z),i*3);
          }
          survey.setAttribute('color',new F(colors,3));survey.computeVertexNormals();
          const eastMesh=new I(survey,westMaterial);eastMesh.name='南艳湖东区地形';eastMesh.receiveShadow=true;eastMesh.renderOrder=-30;addTerrain(__mzTHREE,U,eastMesh);
        }
        {
          const [left,right,top,bottom]=luogangRect;
          const survey=new ma(right-left,bottom-top,218,217).rotateX(-Math.PI/2).translate((left+right)/2,0,(top+bottom)/2);
          const positions=survey.attributes.position,colors=new Float32Array(positions.count*3);
          for(let i=0;i<positions.count;i++){
            const x=positions.getX(i),z=positions.getZ(i);
            positions.setY(i,K(x,z)-.432-It.smoothstep(4490-x,0,300)*.028);
            colors.set(luogangTint(x,z),i*3);
          }
          survey.setAttribute('color',new F(colors,3));survey.computeVertexNormals();
          const eastMesh=new I(survey,westMaterial);eastMesh.name='骆岗公园地形';eastMesh.receiveShadow=true;eastMesh.renderOrder=-30;addTerrain(__mzTHREE,U,eastMesh);
        }
        {
          const [left,right,top,bottom]=southTerrainRect;
          const survey=new ma(right-left,bottom-top,234,103).rotateX(-Math.PI/2).translate((left+right)/2,0,(top+bottom)/2);
          const vertices=survey.attributes.position,colors=new Float32Array(vertices.count*3);
          for(let i=0;i<vertices.count;i++){
            const x=vertices.getX(i),z=vertices.getZ(i);
            vertices.setY(i,K(x,z)-.404);colors.set(southTint(x,z),i*3);
          }
          survey.setAttribute('color',new F(colors,3));survey.computeVertexNormals();
          const hubGround=new I(survey,westMaterial);hubGround.name='龙川路 · 合肥南站地形';hubGround.receiveShadow=true;hubGround.renderOrder=-30;addTerrain(__mzTHREE,U,hubGround);
        }
        {
          const [left,right,top,bottom]=leijieTerrainRect;
          const survey=new ma(right-left,bottom-top,104,79).rotateX(-Math.PI/2).translate((left+right)/2,0,(top+bottom)/2);
          const vertices=survey.attributes.position,colors=new Float32Array(vertices.count*3);
          for(let i=0;i<vertices.count;i++){
            const x=vertices.getX(i),z=vertices.getZ(i);
            vertices.setY(i,K(x,z)-.404);colors.set(southTint(x,z),i*3);
          }
          survey.setAttribute('color',new F(colors,3));survey.computeVertexNormals();
          const groundMesh=new I(survey,westMaterial);groundMesh.name='宁国南路 · 罍街地形';groundMesh.receiveShadow=true;groundMesh.renderOrder=-30;addTerrain(__mzTHREE,U,groundMesh);
        }
        A4(oldTownTerrain(__mzTHREE,U,K,westMaterial)[0].material);
        dashuSurvey(__mzTHREE,U,K);
        __mzBotanicSurvey=botanicSurvey(__mzTHREE,U,K);
        let T=new I(jze(K),w.material);T.name='外围远景地表';''')
    game = replace_once(game,'if(Math.hypot(nx,nz)>=3e3-V9.radius)return null;','if(!cityBounds(nx,nz,V9.radius))return null;')
    game = replace_once(game,'Math.hypot(e,t)<2999.58&&Math.abs(Il(e,t,a9)-a9)<.65',
        'cityBounds(e,t,.42)&&!__mzSiteBlocked(e,t,a9)&&Math.abs(Il(e,t,a9)-a9)<.65')
    game = replace_once(game,'Math.hypot(c,l)>=3e3-V9.radius&&(H(`status`).textContent=`已到 3 公里边界，请转向返回街区`);',
        '!cityBounds(c,l,V9.radius)&&(H(`status`).textContent=`已到街区边界，请转向返回`);')
    game = replace_once(game,'ext=ds(Z7,A9,e,1568)','ext=ds(Z7,A9,e,2816)')
    game = replace_once(game,'for(let[t,n]of e)l(t,n?', """if(__mzFill?.outer){
      a.fillStyle='#476776';
      for(const [,,ring,holes] of __mzFill.regional.water){
        a.beginPath();s(ring);for(const hole of holes)s(hole);a.fill('evenodd');
      }
      for(const [,,name,type,,road] of __mzFill.outer.roads){
        const major=/^(trunk|motorway|primary|secondary)$/.test(type);
        if(major||r>300)l(road,major?'#a4bfa9':'#758f85',Math.max(major?9:4,(major?.95:.52)/o));
      }
      for(const [id,,,w,,pts] of __mzFill.transport.decks)if(__mzFill.transport.access[id])l(pts,'#e5cd9c',Math.max(w,.94/o));
    }for(let[t,n]of e)l(t,n?""")
    game = replace_once(game,'o=.032*r/196;a.fillStyle','o=cityMapScale*r/196;a.fillStyle')
    game = replace_once(game,'a.setTransform(o,0,0,o,r/2,r/2);',
        'a.setTransform(o,0,0,o,r/2-cityMapCentreX*o,r/2-cityMapCentreZ*o);')
    game = replace_once(game,'let a=.032*t.width/196;e.fillStyle','let a=cityMapScale*t.width/196;e.fillStyle')
    game = replace_once(game,'t.height/2+r*a-98','t.height/2+(r-cityMapCentreZ)*a-98')
    game = replace_once(game,'t.width/2+n*a-98','t.width/2+(n-cityMapCentreX)*a-98')
    game = replace_once(game,'98+o9*.032,98+s9*.032,3','98+(o9-cityMapCentreX)*cityMapScale,98+(s9-cityMapCentreZ)*cityMapScale,3')
    game = game.replace('98+e*.032,98+t*.032','98+(e-cityMapCentreX)*cityMapScale,98+(t-cityMapCentreZ)*cityMapScale')
    game = replace_once(game,'96+t*.032,96+n*.032,4,4','96+(t-cityMapCentreX)*cityMapScale,96+(n-cityMapCentreZ)*cityMapScale,4,4')
    game = replace_once(game,'for(let e of n)l(e.points,`#ac9c90`,Math.max(2,.6/o));',
                        'for(let e of n)l(e.points,`#ac9c90`,Math.max(2,.6/o));for(const area of [__mzDashu,__mzBotanic,__mzZoo,__mzOldTown])for(const trail of area?.mapTrails??[])l(trail,`#ad9b71`,Math.max(2,.28/o));')
    game = replace_once(game,'function __mzSyncFog(){\n  let cfg=__mzGame?.weatherCfg;',
        'let __mzLakeVisibility=0,__mzMountainVisibility=0;\nfunction __mzSyncFog(){\n  let cfg=__mzGame?.weatherCfg;')
    game = replace_once(game,'V9=new H9.Ball(.42),f9=!1,u9=0','V9=new H9.Ball(.42),f9=!1,__mzSyncFog(),u9=0')
    game = replace_once(game,'D7.density=f9?cfg.fogOverview:x7?cfg.fogSmooth:cfg.fogHigh;',
        'D7.density=(f9?cfg.fogOverview:x7?cfg.fogSmooth:cfg.fogHigh)*(1-__mzLakeVisibility*(cfg.rain?.28:.57))*(1-__mzMountainVisibility*(cfg.rain?.16:.55));')
    game = replace_once(game, 'U.fog.color.setHex(cfg.fogColor);', '''U.fog.color.setHex(cfg.fogColor);
    // Keep distant terrain until less than one percent of its color is visible through the fog.
    const far=f9||!x7?8600:Math.min(8600,Math.max(1500,2.25/D7.density));
    const near=f9?12:.25;
    if(_7.near!==near||_7.far!==far){_7.near=near;_7.far=far;_7.updateProjectionMatrix();}''')
    # Tile batches that formerly joined unrelated roads and buildings across the whole map.
    # Keep the original material key because it carries surface and landmark styling.
    game = replace_once(game, 'q7.has(w)||q7.set(w,[r,[]]),q7.get(w)[1].push(C)',
        '''const [bx,bz]=e[0];
      const placed=w.startsWith('lake-water:')||w.startsWith('pavement:');
      const batch=placed?w:w+'/'+Math.floor(bx/416)+'/'+Math.floor(bz/416);
      if(!q7.has(batch))q7.set(batch,[r,[],w]);
      q7.get(batch)[1].push(C)''')
    game = replace_once(game, 'for(let[t,[n,r]]of q7)', 'for(let[n,r,t]of q7.values())')
    game = replace_once(game, 'for(let[e,[t,n]]of q7)', 'for(let[t,n,e]of q7.values())')
    game = replace_once(game,'a.material.isMeshStandardMaterial&&(a.receiveShadow=!t.startsWith(`pavement:pbr:`))',
        '''t.startsWith(`facade:`)&&(i.computeBoundingBox(),a.castShadow=a.receiveShadow=true,a.userData.solarFacade=true,
          a.userData.lakeSkyline=i.boundingBox.max.y>35&&i.boundingBox.max.z< -2810),
        t.startsWith(`pavement:`)&&(a.userData.streetSurface=t.startsWith(`pavement:walk:`)?`paving`:`asphalt`),
        a.material.isMeshStandardMaterial&&(a.receiveShadow=true)''')
    game = replace_once(game,"t.startsWith(`pavement:`)&&(a.userData.streetSurface=t.startsWith(`pavement:walk:`)?`paving`:`asphalt`),",
        """t.startsWith(`pavement:`)&&(a.userData.streetSurface=t.startsWith(`pavement:walk:`)?`paving`:`asphalt`),
        /^(arena-court|oly-north-court|oly-north-key):/.test(t)&&(a.material=applyFinish(__mzTHREE,new L({color:n,side:2}), 'sportCourt'),a.name='OLY PARK · 悬浮拼装运动地板'),""")
    game = replace_span(game, 'function _ct(e=!1){', 'var vct=', '''function _ct(e=!1){
      if(!mct.has(e)){
        const options={map:pct??=gct(),side:2,vertexColors:true};
        const material=e?new L({...options,roughness:.86,envMapIntensity:.42}):new Oa(options);
        mct.set(e,facadeFinish(material,fct));
      }
      return mct.get(e);
    }''')
    game = replace_once(game, 'let S=x.length/3;if(g)for(let e=0;e<x.length;e+=3)_.push(.01,.01);',
        '''const shape=arguments[16];
      if(shape?.slopes)x=shape.slopes.flat(2);
      let S=x.length/3,showWalls=!shape?.slopes&&(t-n>.5||skyline&&t-n>.02);
      const facadeMetres=g&&!o?new Float32Array(4*(S+(showWalls?6*y.reduce((sum,ring)=>sum+ring.length,0):0))):null;
      if(g)for(let e=0;e<x.length;e+=3)_.push(.01,.01);''')
    game = replace_once(game, 'r=l===2?6.5:l===4?4.6:l===5?4.85:3.8,',
        'r=shape?.bay??(l===2?6.5:l===4?4.6:l===5?4.85:3.8),')
    game = replace_once(game, 'if(t-n>.5)for(let e of y)', 'if(showWalls)for(let e of y)')
    game = replace_once(game, '_.push(f+m,d,p+m,0,f+m,0,f+m,d,p+m,d,p+m,0)',
        '''if(facadeMetres){
        const height=t-n;
        const seed=.10+.89*(Math.abs(Math.sin(i.x*.379+i.y*.643)*43758.5453)%1);
        const street=(seed+(shape?.mode??0))*(n===0&&e>=4.5?1:-1);
        facadeMetres.set([
          0,height,e,street,e,0,e,street,0,0,e,street,
          0,height,e,street,e,height,e,street,e,0,e,street
        ],4*(x.length/3-6));
      }
      _.push(f+m,d,p+m,0,f+m,0,f+m,d,p+m,d,p+m,0)''')
    game = replace_once(game, 'C.setAttribute(`facadeFamily`,new or(n,1)),w=`facade:`+i',
        'C.setAttribute(`facadeFamily`,new or(n,1)),C.setAttribute(`facadeMetres`,new or(facadeMetres,4)),w=`facade:`+i+(skyline?`:tower`:``)')
    game = replace_once(game, 'function X(e,t,n,r,i,a=[],o=0,s=!1,c=!1,l=0,u=0,d,f,p){',
        'function X(e,t,n,r,i,a=[],o=0,s=!1,c=!1,l=0,u=0,d,f,p,style=l,skyline=false){')
    game = replace_once(game, 'R(i,e,a),t-n>.5&&J7.set(e,t);',
        'l=style;R(i,e,a),t-n>.5&&J7.set(e,t);')
    game = replace_once(game,
        'X(e,o,0,a?13617078:13879473,t,[],0,!1,!1,1,a?a/3:0),X(e,o+.45,o-.12,11973793,`surveyed-tower-edge`),J7.set(e,o),Z.push(e);continue',
        '''const skyline=o>=45;
        X(e,o,0,a?13617078:13879473,t,[],0,!1,!1,1,a?a/3:0,void 0,void 0,void 0,1,skyline);
        const roof=(ring,top,bottom,color)=>X(ring,o+top,o+bottom,color,t,[],0,!1,!1,-1,1,void 0,void 0,void 0,-1,skyline);
        roof(e,.45,-.12,11973793);
        if(skyline)towerRoofEquipment(e,(ring,top,bottom,color)=>roof(ring,top+.45,bottom+.45,color));
        J7.set(e,o),Z.push(e);continue''')
    game = replace_once(game,
        'i.castShadow=i.receiveShadow=!/^rose-(classroom-roof-|central-roof-array:|roof-)/.test(e),F7(i),n.forEach(e=>e.dispose())',
        '''if(e.endsWith(':tower')){i.name='天际线 · 高楼与屋面';i.userData.cityTower=true;}
        i.castShadow=i.receiveShadow=!/^rose-(classroom-roof-|central-roof-array:|roof-)/.test(e),F7(i),n.forEach(e=>e.dispose())''')
    game = replace_once(game,
        't&&t.radius<450&&N7.push({mesh:e,x:t.center.x,z:t.center.z,radius:t.radius})',
        't&&(t.radius<450||e.userData.cityTower)&&N7.push({mesh:e,x:t.center.x,z:t.center.z,radius:t.radius})')
    game = replace_once(game,
        'let o=A0e[r],u=s||o||8+Number(r)%13*2.2;X(l,u,0,o?13878963:[12431268,13879733,12698557,13678501][Number(r)%4],f,[],0,!1,i,o?1:a[r]??0,c[r]??0)',
        '''const estimate=A0e[r],u=s||estimate||8+Number(r)%13*2.2;
        const family=estimate?1:a[r]??0;
        const style=facadeStyle(o,family,u);
        const finish=!roadName&&!estimate&&!i&&r!=='1539968541'?ordinaryShell(l,u,style):null;
        X(l,u,0,finish?.wall??(estimate?13878963:[12431268,13879733,12698557,13678501][Number(r)%4]),
          f,[],0,!1,i,family,c[r]??0,undefined,undefined,undefined,style,false,finish)''')
    game = replace_once(game,'a=f9?2600:i<16?(x7?240:420):(x7?460:860)+i;return t.visible=',
        'a=f9?2600:s9< -3260&&t.userData.lakeSkyline?1320+i:i<16?(x7?240:420):(x7?460:860)+i;return t.visible=')
    game = replace_once(game,'keys:[`museumStationA`,`museumStationB`,`museumStationC`]}],Nge=',
        'keys:[`museumStationA`,`museumStationB`,`museumStationC`]},swanMetroStops[0],{name:"合肥大剧院",surface:"swanTheatreMetro",keys:["swanTheatreMetro"]},...metroInfillStops(3)],Nge=')
    game = replace_once(game,'Eb=[{name:`工大翡翠湖校区`','Eb=[qingyuanMetro,{name:`工大翡翠湖校区`')
    game = replace_once(game,
        '{name:`南艳湖北`,surface:`nanyanNorthStationD`,keys:[`nanyanNorthStationA`,`nanyanNorthStationB`,`nanyanNorthStationC`,`nanyanNorthStationD`]}',
        'nanyanNorthMetro')
    game = replace_once(game,'keys:[`school168StationA`,`school168StationD`]}],Eb=',
        '''keys:[`school168StationA`,`school168StationD`]},...nanyanMetro,
        ...metroInfillStops(7)],Eb=''')
    game = replace_once(game,'7:{stops:Tb,times:[16,15,15,13,16,13],terminal:',
        '7:{stops:Tb,times:[16,15,15,13,16,13,17,15,...metroInfillTimings(7)],terminal:')
    game = replace_once(game,'3:{stops:Eb,times:[16,13,14,17],terminal:',
        '1:{stops:[...metroInfillStops(1),...oldTownMetroStops],times:[...metroInfillTimings(1),18,17,15,16,21,17,17],terminal:["九联圩","张洼"],color:"#d6575e"},2:{stops:[...botanicMetroStops,...metroInfillStops(2)],times:[20,17,15,18,...metroInfillTimings(2)],terminal:["南岗","撮镇"],color:"#61a9ec"},4:{stops:[...metroInfillStops(4),...swanMetroStops],times:[...metroInfillTimings(4),15,13,19,18,21,16,14,20],terminal:["烧脉岗","综保区"],color:line4Colors.display},5:{stops:[...metroInfillStops(5),{name:"合肥南站",surface:"southRailMetro",keys:["southRailMetro"]}],times:metroInfillTimings(5),terminal:["汲桥路","贵阳路"],color:"#407b3b"},6:{stops:metroInfillStops(6),times:metroInfillTimings(6).slice(1),terminal:["青龙岗","龙塘"],color:"#7c518a"},8:{stops:metroInfillStops(8),times:metroInfillTimings(8).slice(1),terminal:["一里井","北城高铁站"],color:"#476c90"},S1:{stops:metroInfillStops("S1"),times:metroInfillTimings("S1").slice(1),terminal:["省中医院西区","新桥2号航站楼"],color:"#855d4c"},3:{stops:Eb,times:[15,16,13,14,17,15,14,...metroInfillTimings(3)],terminal:')
    game = replace_once(game,'se()[ue].name+`站  ·  `+ae+` 号线`','se()[ue].name+`站  ·  `+metroLineTitle(String(ae))')
    game = replace_once(game,'ae+` 号线   →   站台 / Platform`','metroLineTitle(String(ae))+`   →   站台 / Platform`')
    # PuZhen Line 7 train reference: yellow triangular grab handles.
    game = replace_once(game,'color:14473936,roughness:.36','color:o?0xf1b833:14473936,roughness:.36')
    game = replace_once(game,'let r=Hge(n,t);return r.root.visible=!1',
                        'let r=Hge(n,t);r.passengerInfo=metroDisplay(__mzTHREE,__mzNeighborhoods.materials,r.root);return r.root.visible=!1')
    game = replace_once(game, 'e.add(s);let u=``;return function(e){let{current:t,next:r,direction:a,moving:o,openSide:s}=e',
                        's.name="车门上方线路图屏";e.add(s);let u=``;const routeScreenTexture=a;return function(e){let{current:t,next:r,direction:a,moving:o,openSide:s}=e')
    game = replace_once(game, 'i.fillText(s?`车门已开`:a===1?`往省文化和非遗馆`:`往翡翠公园`,748,31)',
                        'i.fillText(s?`车门已开`:o?`行驶中`:`往`+(a===1?n.at(-1):n[0]),748,31,212)')
    game = replace_once(game, 'i.fillText(a,s,118,97)}}}var ub=',
                        'i.fillText(a,s,118,97)}routeScreenTexture.needsUpdate=!0}}var ub=')
    game = replace_once(game,'e.add(r,i);let a=Bb(r),o=a.box,s=11778492,c=10859189,l=5860728,u=My(10664894,.25);',
        '''e.add(r,i);
let s=11778492,c=10859189,l=5860728,u=My(10664894,.25);
const stationFinishes={
  [s]:'metroHall',[c]:'enamel',12173248:'metroPlatform',11450814:'concrete',12830921:'concrete',
  [l]:'steel',6913155:'ribbedMetal',7439501:'steel',14204014:'tactile',
  9018022:'acoustic',8162459:'acoustic',10201263:'acoustic'
};
const finishStation=color=>stationFinishes[color]?interiorFinish(__mzTHREE,stationFinishes[color],color):jy(color);
const paintStation=stationArt(__mzTHREE,__mzNeighborhoods.materials,r);
let a=Bb(r,finishStation),o=a.box;''')
    game = replace_once(game,'let y=new yn,b=Bb(y),x=new yn,S=Bb(x);','let y=new yn,b=Bb(y,finishStation),x=new yn,S=Bb(x,finishStation);')
    game = replace_once(game,'let T=new yn,E=Bb(T);','let T=new yn,E=Bb(T,finishStation);')
    game = replace_once(game,'o(18.5,-7.18,0,17,.36,15,s);','stationSlabAroundLift(o,10,27,-7.18,.36,15,s);')
    game = replace_once(game,'o(37.5,-9.77,0,55,.21,18,9018022);','stationSlabAroundLift(o,10,65,-9.77,.21,18,9018022);')
    game = replace_once(game,'E.box(t,-11.49,e*1.87,.68,3,.66,l)',
                        'E.box(t,-11.49,e*1.87,.68,3,.66,11450814)')
    game = replace_once(game,'_(b,ky(10461600,.55,.39)),_(x,ky(11843252,.32,.47))',
                        "_(b,interiorFinish(__mzTHREE,'concrete',0xd9dfdc)),_(x,interiorFinish(__mzTHREE,'concrete',0xf2f3ec))")
    game = replace_once(game,'o(0,-12.978,e*4.03,117,.045,.18,14204014)','o(0,-12.977,e*3.98,117,.045,.31,14204014)')
    game = replace_once(game,'function f(e,t,n,r=!1){let i=Bb(e),a=',
        'function f(e,t,n,r=!1){let i=Bb(e,finishStation),a=')
    game = replace_once(game,'let _=new yn,v=Bb(_);d(v.box',
        'let _=new yn,v=Bb(_,finishStation);d(v.box')
    game = replace_once(game,'Se=mge(Bb,kb,Ob);let e=Bb(Se.root);',
        'Se=mge(Bb,kb,Ob);let e=Bb(Se.root,finishStation);')
    game = replace_once(game,'let r=new L({color:e,roughness:e===c||e===u?.38:.47});',
        "let r=e===c||e===l?interiorFinish(__mzTHREE,'seatWeave',e):new L({color:e,roughness:.43});")
    game = replace_once(game,'m=new L({color:r,roughness:.45}),h=new L({color:d,roughness:.91})',
                        "m=interiorFinish(__mzTHREE,'powderCoat',r),h=new L({color:d,roughness:.91})")
    game = replace_once(game,'a?Py(10791596,.37):jy(4673108)',
                        "a?interiorFinish(__mzTHREE,'powderCoat',10791596):jy(4673108)")
    game = replace_once(game,'n.add(new I(Ss(C),Py(12699336,.28,!0)))',
        "n.add(new I(Ss(C),applyFinish(__mzTHREE,Py(12699336,.28,!0),'steel')))")
    game = replace_once(game,'n.add(new I(Ss(S),Vge(s)))',
        "n.add(new I(Ss(S),applyFinish(__mzTHREE,Vge(s),'rubberDeck')))")
    game = replace_once(game,'let re=ne(),ie,ae=7',
        'const fleets=metroFleetRegistry(ne,{1:0xbd454e,2:0x2979b9,3:Nge,4:line4Colors.paint,7:undefined});fleets.activate(7);let ae=7')
    game = replace_once(game,'ae===3&&!ie&&(ie=ne(Nge));for(let e of ae===3?re:ie??[])e.root.visible=!1',
        'fleets.activate(ae)')
    game = replace_once(game,'(ae===7?re:ie).entries()',' metroFleet().entries()')
    game = replace_once(game,'for(let e of[7,3]){let t=e===7?Tb:Eb;', 'for(let e of metroPortalOrder(Pge)){let t=Pge[e].stops;')
    game = replace_once(game,'(je()?`B3 下行厅`:`B1 站厅`)', '(je()?`B3 下行厅`:metroLevels(se()[ue],ae)[0]+` 站厅`)')
    game = replace_once(game,'je()?`← B3 下行厅 / 换乘`:`←  B1 站厅 / 出站`',
        'je()?(ae===7?`← 上至 B1 站厅换乘 3 号线`:`← 经 B1 站厅换乘 7 号线`):`←  `+metroLevels(se()[ue],ae)[0]+` 站厅 / 出站`')
    game = replace_once(game, '繁华大道 · 靠近开放车门可上车，沿楼梯可换乘 7 号线',
        '繁华大道 · 靠近开放车门上车；换乘 7 号线请上至 B1 站厅')
    game = replace_once(game,'Math.hypot(o9-r[0],s9-r[1])<12)return{index:n,key:t,line:e}',
        'Math.hypot(o9-r[0],s9-r[1])<(e===1?4.5:12))return{index:n,key:t,line:e}')
    game = replace_once(game, "kbt(),mxt(i.find(e=>e.source===`amap/B02270I3Q4`)).catch(()=>{})",
                        "kbt(),__mzPrepareDistrict(e.features,e.ecology?.surfaces??[],i.find(site=>site.source==='way/846186629').blocks,e.roadDetails,e.swanMap,e.cultureMap,e.feicuiMap,e.qingyuanMap,e.nanyanMap,e.luogangMap,e.southMap,e.leijieMap,e.dashuMap,e.botanicMap,e.oldTownMap,e.buildingLevels,n),mxt(i.find(e=>e.source===`amap/B02270I3Q4`)).catch(console.warn)")
    game = replace_once(game, "__mzInitV2(),", "__mzInitV3(),")
    game = replace_span(game, "function __mzSetOutfit(", "function __mzBuildExtraCull(", read_source("integration.js"))
    game = replace_once(game, '0,4.62,-9.3,5.1', '0,4.67,-9.3,4.50')
    game = replace_once(game, '0,3.72,-9.25,5.25', '0,3.53,-9.30,4.30')
    game = replace_once(game, 'function Ie(){let t=je(),n=Ae(),a=Me();',
        '''const transferLine=()=>{
  const name=se()[ue]?.name;
  const next=metroConcourseTransfer(Pge,name,ae,__mzStations?.controls?.preferredTransfer(name,ae));
  return next==='S1'?next:(Number(next)||0);
};
const canTransfer=()=>!ye&&!!transferLine()&&services?.transferNear(pe,me,he);
const hasPassengerServices=()=>!je()&&!Me();
const liftAvailable=()=>!(ae===3&&je());
const liftPrompt=()=>liftAvailable()&&!ye?services?.lift.prompt(pe,me,he):'';
const trip=metroPassenger((title,text)=>__mzGame.showToast(title,text),()=>__mzAudio.playDoorChime());
const metroFleet=()=>fleets.get(ae);
let passengerSeat=null,services,unloadingTrain,shownTransfer;
function paintTransferSign(force){
  const next=transferLine();
  if(!force&&next===shownTransfer)return;
  services.transfer(se()[ue].name,next);shownTransfer=next;
}
function standMetro(){
  he=ye.direction*jb+Math.sign(passengerSeat.z)*.39;passengerSeat=null;
}
const availableSeat=()=>ye&&metroSeat(pe,he-ye.direction*jb,metroFleet()?.[ye.direction===1?1:0]?.root,services.seatClaims(ye.direction));
function Ie(){let t=je(),n=Ae(),a=Me();if(!services)services=stationDetails(__mzTHREE,r,__mzNeighborhoods.materials,Tb,Rb,__mzPerson,Pb,()=>__mzAudio.playDoorChime(),__mzMedia,()=>__mzAudio.playGateScan(),__mzStations);services.root.visible=hasPassengerServices();services.station(ae,se(),ue);paintTransferSign(true);''')
    game = replace_once(game, 'let E=a.toneMapping;a.toneMapping=7;try{a.render(e,t)}', 'services?.hall(fe,pe,me,he,!ye&&hasPassengerServices());services?.circulation(fe,pe,me,he,!ye&&hasPassengerServices()&&r.visible,Pe());let E=a.toneMapping;a.toneMapping=7;try{a.render(e,t)}')
    game = replace_once(game, 'if(o)for(let e=-7.5;e<8;e+=.63)', 'for(let e=-7.5;e<8;e+=.63)')
    game = replace_once(game, 'translate(t+e,2.12,r)),b(t+e,2.225,r,.026,.13,.035,14015444)',
                        'translate(t+e,strapY,r)),b(t+e,(2.32+strapY+.095)*.5,r,.026,2.32-strapY-.095,.035,14015444)')
    game = replace_once(game,'function et(e,t){let n=[];', '''function et(e,t){
      const liftFloor=liftAvailable()?services?.lift.floorAt(e,t,pe,he,me):undefined;
      if(liftFloor!==undefined)return liftFloor??undefined;
      if(hasPassengerServices()&&services?.blocks(e,me,t))return;let n=[];''')
    game = replace_once(game,'interact(){if(ye){if(Ze())', '''interact(){
        if(liftPrompt()&&services.lift.interact(pe,me,he))return;
        if(canTransfer()){
          const stop=se()[ue];ae=transferLine();ue=se().findIndex(s=>s.surface===stop.surface);me=kb;pe=-11.4;he=-2.05;ge=Math.PI/2;ve=_e=0;fe=0;We();
          __mzGame.showToast(stop.name+' · '+metroLineTitle(String(ae)),'沿站厅标识前往站台。');return;
        }if(!ye&&hasPassengerServices()&&services.near(pe,me,he)){services.consult(pe,__mzGame.showToast);return}if(ye){if(Ze())''')
    game = replace_once(game,'function Qe(e){let t=fe+19-Ke(e)', 'function Qe(e){passengerSeat=null;trip.reset();let t=fe+19-Ke(e)')
    game = replace_once(game,'let Ze=()=>ye&&fe>=ye.arrive+.7;',
        'let Ze=()=>ye&&fe>=ye.arrive+.7&&(fe<ye.arrive+zge-.50||!ce(ye.next+ye.direction));')
    game = replace_once(game,'function $e(){if(!Ze())return;let{direction:e}=ye;',
        'function $e(){if(!Ze())return;passengerSeat=null;trip.reset();let{direction:e,arrive:arrival}=ye;')
    game = replace_once(game,'fe=9-(e===1?0:14)+36,ye=void 0',
        '''fe=Math.min(18.25,7+fe-arrival)-(e===1?0:14)+36,
        unloadingTrain=!ce(ue+e)?{direction:e,line:ae,stop:ue,until:27-(e===1?0:14)+36}:null,
        ye=void 0''')
    game = replace_once(game,'if(ye){if(Ze()){$e();return}return}if(Re())', '''if(ye){
      if(passengerSeat){standMetro();return;}
      if(Ze()){$e();return;}
      const seat=availableSeat();
      if(seat){passengerSeat=seat;pe=seat.x;he=ye.direction*jb+seat.z;ge=seat.yaw;ve=_e=0;}
      return;
    }if(Re())''')
    game = replace_once(game,'return{get active(){return Ge},enter(e,t,n=7){Ge=!0,ae=n,ue=e,de=t;',
                        'return{get active(){return Ge},trip,enter(e,t,n=7){passengerSeat=null;unloadingTrain=null;services?.lift.reset();trip.reset();Ge=!0,ae=n,ue=e,de=t;')
    game = replace_once(game,'close(){Ge=!1,ye=void 0}', 'close(){Ge=!1,ye=void 0;entryDefaultExit=false;passengerSeat=null;services?.lift.reset();trip.reset()}')
    game = replace_once(game,'frame(a,o,s,c,l=!1){fe+=c;let u=', '''frame(a,o,s,c,l=!1){fe+=c;
      paintStation(ae,se()[ue]?.name);
      const liftLevel=services?.lift.tick(fe,c,liftAvailable(),pe,me,he);
      if(!ye&&liftLevel!==undefined)me=liftLevel;
      let u=''')
    game = replace_once(game,'if(ye){let{direction:e,next:t,arrive:n}=ye;', 'if(ye){if(passengerSeat&&f)standMetro();let{direction:e,next:t,arrive:n}=ye;')
    game = replace_once(game,'ye&&Math.abs(_)<51.6', 'ye&&!passengerSeat&&Math.abs(_)<51.6')
    game = replace_once(game,'Ze()&&Math.abs(v-e*jb)>.98', '!passengerSeat&&Ze()&&Math.abs(v-e*jb)>.98')
    game = replace_once(game,'t.display?.({current:ue,next:ce(e)?e:-1,direction:n,moving:y,openSide:c>.87?n===1?-1:1:0})',
      '''t.display?.({current:ue,next:ce(e)?e:-1,direction:n,moving:y,openSide:c>.87?n===1?-1:1:0});
      t.passengerInfo(ae,se(),ue,e,y,c>.87&&!y,n);''')
    game = replace_once(game,'T=(b?_b.y:ye?Ob:me)+1.67+r.position.y;',
      'seatEye=passengerSeat?1.24:1.67,T=(b?_b.y:ye?Ob:me)+seatEye+r.position.y;')
    game = replace_once(game,'T-1.67,b?_b.x', 'T-seatEye,b?_b.x')
    game = replace_once(game,'if(ye)return{mode:y?`乘坐地铁 · 行驶中`',
      '''trip.update(ye?{route:se(),line:ae,station:ue,next:ye.next,direction:ye.direction,arrived:Boolean(Ze()),moving:y,progress:(fe-ye.leave)/Math.max(1,ye.arrive-ye.leave)}:null);
      if(ye)return{mode:passengerSeat?`地铁车厢 · 坐席`:y?`乘坐地铁 · 行驶中`''')
    game = replace_once(game,'button:Ze()?`下地铁 F`:`地铁车厢`',
      'button:passengerSeat?`起身 F`:Ze()?`下地铁 F`:availableSeat()?`在空座坐下 F`:`地铁车厢`')
    game = replace_once(game,'s=fe>=ye.arrive?hb((fe-ye.arrive)/.65):fe<ye.leave?hb((ye.leave-fe)/.65):0',
        '''s=fe>=ye.arrive?Math.min(hb((fe-ye.arrive)/.65),ce(ye.next+n)?hb((ye.arrive+zge-fe)/.65):1):fe<ye.leave?hb((ye.leave-fe)/.65):0''')
    game = replace_once(game,',t.root.visible=(!y||i)&&(i||ce(ue+n)&&a.visible);let c=t.root.visible?s:0;if(t.doors(c)',
        ''';const boarding=ce(ue+n),unloading=unloadingTrain?.direction===n&&unloadingTrain.line===ae&&
          unloadingTrain.stop===ue&&fe<unloadingTrain.until;
        t.root.visible=(b||i||me< -5.6)&&(!y||i)&&(i||(boarding||unloading)&&a.visible);let c=t.root.visible?s:0;
        const arrival=i&&fe>=ye.arrive?ye:null;
        const clock=i&&y?19.05:arrival?7+fe-arrival.arrive:Ke(n);
        services.train(n,{clock,open:c,available:i||boarding||unloading,boarding,audible:me< -12.45,
          train:t.root,nearX:pe,t:fe,aboard:i,platformVisible:!b&&!y&&me< -5.6,arrival});
        if(t.doors(c)''')
    game = replace_once(game,'return{mode:O?`地铁站台`', 'return{mode:liftAvailable()&&services.lift.aboard(pe,me,he)?`无障碍电梯`:O?`地铁站台`')
    game = replace_once(game,'button:D?`返回地面 F`','button:liftPrompt()||(canTransfer()?`换乘 ${transferLine()} 号线 F`:hasPassengerServices()&&services.near(pe,me,he)?services.label(pe)+` F`:D?`返回地面 F`')
    game = replace_once(game,'A?`上地铁 F`:`地铁内步行`,status:D&&Me()', 'A?`上地铁 F`:`地铁内步行`),status:D&&Me()')
    # Hefei CP Mall opening photo, atrium view from the escalator: ivory
    # balcony fronts, warm slit coves, large light-grey honed stone.
    game = replace_once(game, 'm=Cyt(),h=new L({color:14273469,roughness:.74,side:1})',
        "m=applyFinish(__mzTHREE,Cyt(),'mallAtriumStone'),h=applyFinish(__mzTHREE,new L({color:16119285,emissive:16445677,emissiveIntensity:.07,side:1}),'mallAtriumPaint'),atriumFascia=applyFinish(__mzTHREE,new L({color:16316153,emissive:16445677,emissiveIntensity:.11}),'mallAtriumPaint')")
    game = replace_once(game, 'C(r,i,t-.19,.35,.4,o),C(r,i,t-.34,.18,.047,f)',
        'C(r,i,t-.19,.35,.4,atriumFascia),C(r,i,t-.406,.158,.032,f)')
    # CP Hefei historic gallery photo: a narrow darker line above the
    # ivory fascia. Fit just 2F, reusing the clipped handrail footprints.
    # The 2019 escalator view also shows the lit fronts through the glass.
    # Use the existing lighter glazing only in those same curved 2F bays.
    game = replace_once(game,
        'C(e,n,t+.57,.034,1.03,u),C(e,n,t+1.11,.058,.054,c)',
        'C(e,n,t+.57,.034,1.03,t===I5?d:u),C(e,n,t+1.11,.058,.054,c),t===I5&&C(e,n,t+.05,.058,.092,c)')
    # CP Hefei's atrium slide is documented, not its current finish.
    # Reuse the satin maps, not the panel UV shader. Follow arc length
    # and close the circumference on three mirrored pairs. A soft cove
    # response fades as the tube's view normal becomes undersampled.
    game = replace_once(game,'e.add(new I(new ya(ce,114,.47,10,!1),g))',r'''{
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
    }''')
    # Warm narrow coves and recessed white downlights in public CP Hefei
    # atrium photos. Fitted to the game slab, not surveyed lamp positions.
    # The 32 mm diffuser was entirely inside the 400 mm skirt. Expose the lens
    # below it; retain the existing batch, endpoints and light count.
    # The underside is a rotated ShapeGeometry; local XY maps to world X/-Z.
    # An unlit inset rim + small lens and local falloff, not a new light map.
    game = replace_once(game,'b.position.set(-10,32,-38);',r'''b.position.set(-10,32,-38);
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
    };''')
    # CP Hefei opening photographs show pale stone under the atrium. Ease
    # the doubled amber tint from map and base only around the game void.
    # Keep the entrance joint filter and the same stone cuts into the hall.
    # Fit fine joints; preserve their coverage per axis when filtering.
    game = replace_once(game,'''   float seam=1.-smoothstep(.001,.013+length(fwidth(tile))*.35,min(joint.x,joint.y));
   vec2 cell=floor(tile+.5);
   float stone=.032*sin(2.4*plan.y+sin(plan.x*.51)+sin(plan.y*.41)*2.)
     +.022*sin(1.64*plan.x+plan.y*.72)+.03*sin(dot(cell,vec2(.8,1.7)));''','''   vec2 cpStoneFoot=fwidth(tile);
   float seam=1.-smoothstep(.001,.013+length(cpStoneFoot)*.35,min(joint.x,joint.y));
   vec2 cell=floor(tile+.5);
   float cpSlabTint=sin(dot(cell,vec2(.8,1.7)));
   if(abs(cameraPosition.y-dot(viewMatrix[1].xyz,vViewPosition))<.02) {
     vec2 cpVoid=(plan+vec2(0.,40.))/vec2(15.2,21.8);
     float cpOpen=1.-smoothstep(.72,1.32,length(cpVoid));
     diffuseColor.rgb*=1.+vec3(.25,.50,.99)*cpOpen;
     float cpEntry=max(cpOpen,(1.-smoothstep(5.,7.,abs(tile.x)))*smoothstep(-14.,-12.,tile.y));
     if(cpEntry>0.){
       vec2 cpSpan=clamp(max(2.*cpStoneFoot,min(3.*cpStoneFoot,.011)),.0032,.5);
       vec2 cpGrout=(.0032/cpSpan)*(1.-smoothstep(vec2(0.),cpSpan,joint));
       seam=mix(seam,max(cpGrout.x,cpGrout.y),cpEntry);
       vec2 cpSlab=cell-clamp(.5-(tile-cell)/cpSpan,0.,1.);
       cpSlabTint=mix(cpSlabTint,sin(dot(cpSlab,vec2(.8,1.7))),cpEntry);
     }
   }
   float stone=.032*sin(2.4*plan.y+sin(plan.x*.51)+sin(plan.y*.41)*2.)
     +.022*sin(1.64*plan.x+plan.y*.72)+.03*cpSlabTint;''')
    # Replace the unbounded 5.6 m stripes with the actual ring and two
    # side bars. Keep the original slab seam, tint and bump inputs intact.
    game = replace_once(game,'''vec2 roof=plan+ray.xz*(4.5/max(.06,ray.y));
   float strip=exp(-abs(fract((roof.x+2.8)/5.6)-.5)*24.);
   float fresnel=pow(1.-max(0.,dot(geometryNormal,geometryViewDir)),3.);
   totalEmissiveRadiance+=vec3(1.,.79,.55)*strip*fresnel*.11*smoothstep(.08,.25,ray.y);''',
    '''float cpLevel=cameraPosition.y-dot(viewMatrix[1].xyz,vViewPosition);
   if(cpLevel<28. && ray.y>.08) {
     vec2 cpR=ray.xz/max(.08,ray.y);
     vec2 cpRing=plan+cpR*5.378;
     float cpEdge=abs(length((cpRing+vec2(0.,40.))/vec2(15.2,21.8))-1.)*18.;
     vec2 cpBar=plan+cpR*5.217;
     float cpD=abs(abs(cpBar.x)-21.);
     float cpEnd=1.-smoothstep(34.5,35.55,abs(cpBar.y+37.));
     float cpBlur=.34+.39*(1.-ray.y);
     float cpRim=1.-smoothstep(.025,cpBlur,cpEdge);
     float cpLine=1.-smoothstep(.02,cpBlur*.75,cpD);
     float cpSheen=(1.-smoothstep(.35,.98,ray.y))*smoothstep(.08,.2,ray.y);
     totalEmissiveRadiance+=(vec3(.191,.14,.080)*cpRim*cpRim
       +vec3(.128,.115,.095)*cpLine*cpLine*cpEnd)*cpSheen*(1.-.8*seam);
   }''')
    # Hefei-specific wheel-underlay appearance. Reuse the existing roof box batch.
    game = replace_once(game, 'for(let[e,t]of[[416,323]', '''/* A single visual sample on an existing 7F island. The Hefei roof photo shows
   a pale tensile cover below the wheel, not its surveyed position. */
{
 const x=265.5,z=418.5,rx=4.5,rz=3.7,base=49.45,N=8,p=[],idx=[];
 const roof=(u,v)=>{
   const [a,b]=Zz(x+rx*u*(.86+.14*v*v),z+rz*v*(.84+.16*u*u));
   return [a,base+3.08+.56*u*v-.24*(1-u*u)*(1-v*v),b];
 };
 for(let j=0;j<=N;j++)for(let i=0;i<=N;i++)p.push(...roof(i*2/N-1,j*2/N-1));
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){
   const a=j*(N+1)+i,b=a+1,c=a+N+1,d=c+1;
   idx.push(a,c,b,b,c,d);
 }
 for(const u of [-1,1])for(const v of [-1,1]){
   const top=roof(u,v)[1],h=top-base;
   s(x+rx*u,z+rz*v,base+h/2,.095,h,.095,0xe2dccf);
 }
 const g=new _r;
 g.setAttribute('position',new F(p,3));g.setIndex(idx);g.computeVertexNormals();
 const sail=new I(g,new L({color:0xe4ded3,roughness:.92,metalness:0,side:2}));
 sail.name='正大广场 · 轮下游戏拟合张拉雨篷';
 sail.receiveShadow=true;e.add(sail);
}for(let[e,t]of[[416,323]''')
    # CP Hefei 1F to 2F only. Recess the centre deck 12 cm along its
    # normal without moving the underside or either glass-bearing shoulder.
    # Thicken risers downwards; retain all 42 top faces at their original Y.
    game = replace_once(game, 'S(t,d,f,2.12,.32,m,g,0,p);',
        '''const cpTreads=e===vyt,cpStep=cpTreads?l.clone():l;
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
          cpHeight=position.y;`);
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
    }else S(t,d,f,2.12,.32,m,g,0,p);''')
    game = replace_once(game,
        'S(t,It.lerp(o,s,i)+.08,It.lerp(n,r,i),1.78,.104,Math.abs(r-n)/42,l)',
        'S(t,It.lerp(o,s,i)+(cpTreads ? .052 : .08),It.lerp(n,r,i),1.78,cpTreads ? .16 : .104,Math.abs(r-n)/42,cpStep)')
    # The existing 1F--2F transfer plates only. Historic Hefei photo:
    # satin grooves and a narrow yellow threshold, not solid brass.
    # The two outer halves face opposite ways; preserve all box extents.
    game = replace_once(game,
        'for(let[e,i]of[[n,o],[r,s]])S(t,i+.022,e,2.1,.044,.82,_)',
        '''let cpPad=_;
    if(cpTreads){
      const satin=interiorFinish(__mzTHREE,'mallSatinTrim');
      cpPad=new L({map:satin.map,roughnessMap:satin.roughnessMap,color:0xd6e8ff,roughness:.57,metalness:.29});
      cpPad.defines.MZ_INTERIOR_FINISH=1;
      cpPad.customProgramCacheKey=()=>'cp-landing-v1';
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
          }`);
      };
    }
    for(let[e,i]of[[n,o],[r,s]])S(t,i+.022,e,2.1,.044,.82,cpPad)''')
    # Feed the two first-bay headers from the same fictional tenants as
    # their F counters. Reuse the existing sign canvases, including subtitles.
    game = replace_once(game, 'te(e,n,-13-t*12.2,re[(t+ +(n===1))%re.length][e])',
        'te(e,n,-13-t*12.2,e===0&&t===0?plazaTenant(e,n).name:re[(t+ +(n===1))%re.length][e])')
    # Replace only the old display meshes. Keep the same two 4F barriers and floor markings.
    game = replace_once(game,
        'for(let[e,t]of[-2.8,2.8].entries()){c(30.5,t,.28,1.32,.24,2.28,N5[+!!e]),c(30.5,t-.14,.56,.62,.4,.64,M5),c(30.5,t+.54,.47,.51,.14,.62,N5[+!!e]);for(let e of[29.89,31.1])for(let n of[-.69,.68])c(e,t+n,.19,.23,.35,.38,M5);l(30.5,t,1.43,2.35)}',
        'for(let t of[-2.8,2.8])l(30.5,t,1.43,2.35);')
    # One existing 4F kart bay. Dress only its own header mesh, not the adjacent F kiosk.
    game = replace_once(game, 'Syt(t,n,c));l.position.set(r,i,a),l.rotation.y=s,e.add(l)',
        "Syt(t,n,c));if(t==='卡丁车探险乐园'&&n==='4F')kartFascia(__mzTHREE,l,t,n);l.position.set(r,i,a),l.rotation.y=s,e.add(l)")
    game = replace_once(game, 'ee.finish();let ae=', 'ee.finish();const mallDetails=mallInterior(__mzTHREE,e,w,__mzMedia,__mzNeighborhoods.materials,__mzPerson);let ae=')
    game = replace_once(game, 'ue.update(t,ye);for(let{person:', 'ue.update(t,ye);mallDetails.update(fe,t,ye);let groundGuest=0;for(let{person:')
    game = replace_once(game, 'let a=(ye*.022+i)%2,o=-12-Math.min(a,2-a)*54;',
        'if(!n){mallDetails.guest(groundGuest++,e,t,ye,i);continue;}let a=(ye*.022+i)%2,o=-12-Math.min(a,2-a)*54;')
    # B1: the supermarket return approaches the H5 lower landing toward +Z.
    # Face that approach only; 1F has its own down sign. Keep one mesh and original text/UV.
    game = replace_once(game, 'f.position.set(r,i,a),e.add(f)}u(0,-.08,-44.5',
                        'return f.position.set(r,i,a),e.add(f),f}u(0,-.08,-44.5')
    game = replace_once(game, 'f(`返回一层`,`1F  ↑  扶梯`,-19,3.2,-32.4,4.6,`#705743`)',
                        'f(`返回一层`,`1F  ↑  扶梯`,-19,3.2,-32.4,4.6,`#705743`).rotation.y=Math.PI')
    # B1: keep the name canvas; its dark fascia is batched by freshMarketCounters.
    game = replace_once(game,
        'u(-12,4.31,-42,10.1,.5,.61,C5),f(`永辉超市`,`B1 · FRESH MARKET`,-12,4.31,-41.66,8.6,`#b13429`)',
        'f(`永辉超市`,`B1 · FRESH MARKET`,-12,4.10,-41.66,6,`#514d4c`,`#faf7f2`)')
    # Keep the B1 lettering and its position; only the butcher uses unbacked ink.
    game = replace_once(game,
        'new ma(o,o/4),new Dr({map:d})',
        'new ma(o,o/4),new Dr(s===`transparent`?{map:d,transparent:!0,depthWrite:!1}:{map:d})')
    game = replace_once(game,
        'u(-23,4.45,-62.84,9.13,.045,.04,a),u(-23,3.56,-62.84,9.14,.1,.071,x5)',
        'u(-23,4.8275,-62.76,9.13,.045,.04,a),u(-23,3.215,-62.76,9.14,.05,.04,x5)')
    game = replace_once(game,
        'f(`原切肉铺`,`FRESH CUT BUTCHER`,-23,4.02,-62.765,6.2,`#765338`)',
        'f(`原切肉铺`,`FRESH CUT BUTCHER`,-23,4.02,-62.765,6.2,`transparent`)')
    # Keep the surveyed layout and existing fish tanks. Use their counter positions for the staffed displays.
    game = replace_once(game, 'function p(e,t,n,r,s,l,f=!1){u(e,.38,t,',
        'function p(e,t,n,r,s,l,f=!1,stock=!0){u(e,.38,t,')
    game = replace_once(game, 'd(e,t,n+.12,r+.12);let p=Math.ceil(n/.45)',
        'd(e,t,n+.12,r+.12);if(!stock)return;let p=Math.ceil(n/.45)')
    # The legacy next generic SKU after chilled steak is an appliance.
    # Only the two original cut-meat islands get dedicated trays.
    for old in ('p(-23,e,8.5,2.7,[12212561,10437174,14057849],12,!0)',
                'p(-9,e,6.1,2.9,[13580335,10373436],10)', 'p(-20,e,4.9,2.25,[10580301,12686176],4)',
                'p(23,e,7.2,1.65,[14725478,13338721],4,!0)'):
        game = replace_once(game, old, old[:-1] + (',!1)' if old.endswith('!0)') else ',!1,!1)'))
    # The two B1 produce tables use generic fruit/pasta cartons. Keep the fruit
    # slots and send only the alternating pasta transforms to a local batch.
    game = replace_once(game, 'i.add(c,.94,d,n/p*.88,.076,r/m*.86,l+(a+o)%2)',
        '(stock!==!0&&(a+o)%2?stock:i).add(c,.94,d,n/p*.88,.076,r/m*.86,l+(a+o)%2)')
    produce = 'p(-9,-68,6.8,2.7,[7970890,5536832,9149006],10),p(-9,-72.8,6.8,2.4,[9281108,5531201],10)'
    game = replace_once(game, produce, 'const greens=producePacks(__mzTHREE,e);' +
                        produce.replace(',10)', ',10,!1,greens)') + ',greens.finish()')
    game = replace_once(game, 'let y=[],b=new _a(1,9,6),x=new wi(.135,.23,3),S=4412753;', 'let S=4412753;')
    game = replace_span(game, 'for(let n=0;n<8;n++){let r=new yn,i=l([7569536', 'd(23,t,6.8,2.7)', '')
    game = replace_span(game, 'let ie=[[[-17,-41]', 'function dyt(){',
        '''const market=freshMarket(__mzTHREE,e,__mzNeighborhoods.materials,__mzPerson);
return{root:e,barriers:t,update:market.update,service:market}}''')
    game = replace_span(game, 'let A=[[-7,-20]', 'function ne(){ee=!ee}',
        '''const lobby=cinemaLobby(__mzTHREE,t,n,__mzMedia,__mzNeighborhoods.materials,__mzPerson,b,E);
let ee=false;function te(){ee=false;lobby.reset()}''')
    game = replace_once(game, 'for(let{person:n,heading:r}of A)n.userData.face(e,r,t,!1)}return{scene:e,levelAt:E,clear:re',
        'lobby.update(e,t)}return{scene:e,levelAt:E,clear:re,lobby')
    game = replace_once(game, 'd=s(8205639,.78),f=s(3157052,.93),p=s(2104101,.86)',
        '''d=applyFinish(__mzTHREE,s(10437730,.78),'seatWeave'),
f=applyFinish(__mzTHREE,s(4210977,.93),'fabric'),p=applyFinish(__mzTHREE,s(3157032,.86),'acoustic')''')
    game = replace_once(game, 'function Te(e=0,t=!1,n=1){de=!0,ye=0',
        'function Te(e=0,t=!1,n=1){ue.service.reset();de=!0,ye=0')
    game = replace_once(game, 'function Pe(){if(be||xe)return;', """const atDesk=()=>fe===0&&Math.abs(pe+4.7)<2.8&&me>-19.6&&me<-17.4;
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
  if(atDesk()){__mzGame.showToast('中庭服务台','观光电梯在一号门内侧。B1 生鲜，3F 亲子，5–6F 餐饮，7F 影城。');return;}""")
    game = replace_once(game, 've=It.damp(ve,n*(i.has(`ShiftLeft`)?4.8:3),12,o)',
        've=fe===6&&Se.lobby.seated?0:It.damp(ve,n*(i.has(`ShiftLeft`)?4.8:3),12,o)')
    game = replace_once(game, 'Se.update(t,ye);let e=n.toneMapping;n.toneMapping=7',
        '''if(Se.lobby.seated){
        const [x,y,z]=Se.lobby.view;
        t.position.set(x,y,z);t.lookAt(x+Math.sin(l)*8,y+Math.tan(_e)*8,z+Math.cos(l)*8);
      }
      Se.update(t,ye);let e=n.toneMapping;n.toneMapping=7''')
    game = replace_once(game, 'let r=Oe()?`去屋顶露台 F`:De()?`回一层 F`:ke()?Se.playing?`暂停放映 F`:`开始放映 F`:`影城内步行`;',
        '''const service=servicePrompt();
      let r=Oe()?`去屋顶露台 F`:De()?`回一层 F`:service?service+' F':ke()?Se.playing?`暂停放映 F`:`开始放映 F`:`影城内步行`;''')
    game = replace_once(game, 'let f=je(),p=Ae();return{exit:void 0,mode:be?', 'let f=je(),p=Ae(),service=servicePrompt();return{exit:void 0,mode:be?')
    game = replace_once(game, 'f?Me(f):`商场内步行`','f?Me(f):service?service+` F`:atDesk()?`咨询服务台 F`:exhibitAtPlayer()?`查看岩石标本 F`:`商场内步行`')
    game = replace_once(game, 'function T(n){let o=n*d7', '''let tasting,checkout;
const shopping=warehouseShopping({T:__mzTHREE,materials:__mzNeighborhoods.materials,
  toast:(...message)=>__mzGame.showToast(...message),chime:()=>__mzAudio.playGateScan()},t,e);
function T(n){let o=n*d7''')
    game = replace_once(game, 'i=Uyt(),a=Kyt()', "i=applyFinish(__mzTHREE,Uyt(),'warehouseResin'),a=Kyt()")
    game = replace_once(game, 'S(e,n,t,r,0,!1,Lyt())', "S(e,n,t,r,0,!1,applyFinish(__mzTHREE,Lyt(),'warehouseResin'))")
    game = replace_once(game, ',y.goods(e,1.71,-9.57,.75,.22,.42,4);y.label(`山姆餐吧`', ';y.label(`山姆餐吧`')
    game = replace_once(game, 'for(let[e,t]of $5.entries()){i(t,-7.4,1.44,3.64),',
        'for(let[e,t]of $5.entries()){if(e%2===1)continue;i(t,-7.4,1.44,3.64),')
    game = replace_once(game, 'Nyt(s,y);for(let[e,t]of $5.entries()){let n=ip(`checkout`);n.scale.setScalar(.87+e%3*.025),n.position.set(t+.97,.02,-6.74),h.push(n),s.add(n)}', 'Nyt(s,y)')
    game = replace_once(game, 'p=It.damp,m=[],h=[],g=new Map', 'p=It.damp,m=[],g=new Map')
    game = replace_once(game, 'C.box(e,d7/2,o,1.36,.17,i,5660775,a)', 'C.box(e,d7/2,o,1.55,.17,i,5660775,a)')
    game = replace_once(game, 'p.finish(),_.finish();let O=[-33',
        'const station=warehouseFloor(__mzTHREE,s,n,y.block,ip,__mzMedia,__mzNeighborhoods.materials,__mzPerson,$5,e);shopping.decorate(s,n,y.block);if(n)checkout=station;else tasting=station;p.finish(),_.finish();let O=[-33')
    game = replace_once(game, 'for(let e=0;e<(n?17:14);e++)', 'for(let e=0;e<14;e++)')
    game = replace_once(game, 'let u=n===1&&e>=14,d=e%3==1||u?cyt():void 0;',
        'let d=e%3==1?cyt():void 0;')
    game = replace_once(game, 'let p=$5[(e-14)*2],h=u?[[p-1.07,-12.8],[p-1.07,-4.4],[p+1.45,-4.4],[p+1.45,-12.8]]:e===13&&!n?',
        'let h=e===13&&!n?')
    game = replace_once(game, 'function oe(t){E=!0,D=0,O=e,k=-2.1','function oe(t){tasting.reset();E=!0,shopping.reset(),D=0,O=e,k=-2.1')
    game = replace_once(game, 'function se(){E=!1,ie=void 0}function ce(){', 'function se(){shopping.reset();E=!1,ie=void 0}function ce(){')
    game = replace_once(game, 'if(ie)return`扶梯运行中`;if(D===0&&k>-5.8',
        'if(ie)return`扶梯运行中`;const buy=shopping.action(D,O,k);if(buy)return buy.text+` F`;if(D===0&&k>-5.8')
    game = replace_once(game, 'return`出山姆 F`;let t=p7[D]', 'return`出山姆 F`;if(!D&&Math.abs(O+26)<1.75&&k>-14.45&&k<-12.8)return `领取试吃 F`;let t=p7[D]')
    game = replace_once(game, 'function ce(){let e=ae();if(e===`出山姆 F`)', '''function ce(){
  if(!ie&&shopping.use(D,O,k,A,ue))return !1;
  let e=ae();if(e===`领取试吃 F`){tasting.serve(re,__mzGame.showToast);return !1;}if(e===`出山姆 F`)''')
    game = replace_once(game, 'function de(r,i,a,o){re+=o;let c=',
        'const rampHeight=z=>d7*It.clamp((-z-8.8)/29,0,1);function de(r,i,a,o){re+=o;let c=')
    game = replace_once(game, 'l=d7*It.clamp((-k-8.8)/29,0,1),r===1', 'l=rampHeight(k),r===1')
    game = replace_once(game, 'A+=o*1.92*(c(`KeyA`,`ArrowLeft`)-c(`KeyD`,`ArrowRight`));let t=', '''const heading=A+o*1.92*(c(`KeyA`,`ArrowLeft`)-c(`KeyD`,`ArrowRight`));
  if(!shopping.pushing||shopping.clear(O,k,heading,ue))A=heading;
  let t=''')
    game = replace_once(game, 'ne=p(ne,t*(a.has(`ShiftLeft`)?5:2.95),10,o);let n=k+',
        'ne=p(ne,t*(shopping.pushing?2.58:a.has(`ShiftLeft`)?5:2.95),10,o);let n=k+')
    game = replace_once(game, 'if(D===0&&n>-.54&&Math.abs(r-e)<2.25&&n>k)',
        'if(D===0&&n>(shopping.pushing?-2.02:-.54)&&Math.abs(r-e)<2.25&&n>k)')
    game = replace_once(game, 'ue(r,k)&&(O=r),ue(O,n)&&(k=n)}let u=A+ee;',
        'shopping.clear(r,k,A,ue)&&(O=r),shopping.clear(O,n,A,ue)&&(k=n)}let u=A+ee;')
    game = replace_once(game, 'for(let e of h)f[1].visible&&e.userData.face(n,-Math.PI/2,re,!1);',
        'tasting.update(n,re);if(f[1].visible)checkout.update(n,re);shopping.update(O,l,k,A,ie?rampHeight:null);')
    game = replace_once(game, 'e.fillRect(i+(t-o)*r,a+(n-s)*r,2*o*r,2*s*r);e.save(),e.translate(i+O*r,a+k*r)',
        'e.fillRect(i+(t-o)*r,a+(n-s)*r,2*o*r,2*s*r);shopping.map(e,D,i,a,r);e.save(),e.translate(i+O*r,a+k*r)')
    game = replace_once(game, 'for(let e of[194,314]){h(e,179,44,28,3.12,.24,6648980);for(let t of[-19,19])for(let n of[-11,11])h(e+t,179+n,.7,.7,1.5,3,9279382),r.push([X5+p(e+t),Z5+m(179+n),.14,.14,3])}', '')
    # update the touch buttons and HUD during existing indoor simulations.
    for before in ("if(v9?.active){\n    let{mode", "if(_9?.active){\n    let{mode"):
        game = replace_once(game, before, before.replace("\n    let", "\n    __mzTouchAndJournalInside(e/1000);\n    let"))
    game = replace_once(game,'H(`ride`).textContent!==i&&(H(`ride`).textContent=i),e-G9>=80&&(G9=e,E9.drawMap(k9)),',
      'H(`ride`).textContent!==i&&(H(`ride`).textContent=i),__mzTouchAndJournalInside(e/1000),__mzJourney.update(),e-G9>=80&&(G9=e,E9.drawMap(k9)),')
    game = replace_once(game,'E9.drawMap(k9)),__mzAudio.update({dt:t,time:n,driving:!1,speed:0,paused:!0}',
                                      'E9.drawMap(k9)),__mzAudio.update({transit:E9.trip.sound,dt:t,time:e/1000,driving:!1,speed:0,paused:!0}')
    game = replace_once(game, "S9.frame(v7,_7.aspect,m9,t,n,p9),", "__mzTouchAndJournalInside(n),S9.frame(v7,_7.aspect,m9,t,n,p9),")
    game = replace_once(game, "if(e.target instanceof HTMLSelectElement)return;",
        """if(S9?.shopping)return;
  if(e.code==='KeyJ'&&!e.repeat&&!(e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement)){e.preventDefault();__mzDispatch?.open();return;}
  if(__mzDispatch?.active||e.target instanceof HTMLSelectElement)return;
  if(e.code===`Escape`&&(__mzJourney?.close()||__mzJournal?.escape()||__mzNanyan?.football.cancel())){e.preventDefault();return;}
  if(__mzJournal?.active)return;
  if(!e.repeat&&e.code===`Enter`&&__mzGame?.photoMode){e.preventDefault();__mzJournal?.requestPhoto();return;}
  if(!e.repeat&&e.code===`KeyX`){if(__mzBus?.aboard)__mzBus.sitPassenger();else __mzJournal?.writeNote();return;}
  if(e.code===`KeyW`&&!H('arrival-hint').hidden)__mzHideArrivalHint();""")
    game = replace_once(game, "targetSpd=inLen>0?(shiftOn?8.5:4.2):0", "targetSpd=inLen>0?(shiftOn?6.15:2.52):0")
    game = replace_once(game, "P9.userData.face(_7,c9,n,moveMag>.2)", "P9.userData.face(_7,c9,n,moveMag>.2?moveMag:0)")
    game = replace_once(game, "let hx=o9+Math.sin(c9)*.68,hz=s9+Math.cos(c9)*.68,hy=E+1.58*(preset?.scale?.[1]??1);",
                        "let hx=o9+Math.sin(c9)*.78,hz=s9+Math.cos(c9)*.78,hy=E+(preset?.viewHeight??1.57);")
    game = replace_span(game, "    let baseDist=d9?6.6+", "  w7.position.copy", """    __mzChaseView(C,E,g,busDriving,t);
  }
""")
    game = replace_once(game, "__mzGame?.update({dt:t", """__mzUpdateOutside(t,n,E,b,i===`上车 / 下车 F`?'':i.replace(/ F$/,''));
  __mzGame?.update({smooth:x7,dt:t""")
    game = replace_once(game, "sprint:shiftOn,paused:!1", "sprint:shiftOn,paused:!1,ambient:__mzRoofSound||__mzAmbientSite.sound")
    game = replace_once(game, "  v7.render(U,_7),requestAnimationFrame(q9)",
                        "  __mzRenderStreet(t,braking||v>2.4),__mzJournal.capture(v7.domElement),requestAnimationFrame(q9)")
    game = replace_once(game, "left:-95,right:95,top:95,bottom:-95", "left:-78,right:78,top:78,bottom:-78")
    game = replace_once(game, "if(child.renderOrder<=-20)continue;",
                        "if(child.renderOrder<=-20||child.userData.dashuVisibility||child.userData.botanicVisibility||child.userData.treeVisibility)continue;")
    game = replace_once(game, "child.traverse(o=>{\n      if(o.userData",
                        "child.traverse(o=>{\n      if(o.isSkinnedMesh){hasDynamic=true;return;}\n      if(o.userData")
    start = game.index("    let e=(f9?2600:x7?520:960)+6;")
    end = game.index("\n  }\n  wxt(n);", start)
    cull = game[start:end]
    cull = re.sub(r"\b(o9|s9|f9)\b", lambda match: {"o9": "viewX", "s9": "viewZ", "f9": "overview"}[match[0]], cull)
    cull = cull.replace("xbt(e)", "xbt(e,viewX,viewZ,overview)").replace("xbt(p)", "xbt(p,viewX,viewZ,overview)")
    cull = replace_once(cull, "let a=Math.min(i,e);", "let a=Math.min(i,e,t.userData.facadeDetail&&(x7||overview)?270:Infinity);")
    game = game[:start] + "    __mzCullWorld();" + game[end:]
    game = replace_once(game, "function __mzBuildExtraCull(){",
                        "function __mzCullWorld(viewX=o9,viewZ=s9,overview=f9){\n" + cull + "\n}\nfunction __mzBuildExtraCull(){")
    game = replace_once(game,
        'function xbt(e){let{mesh:t,x:n,z:r,radius:i}=e,a=f9?2600:s9< -3260&&t.userData.lakeSkyline?1320+i:i<16?(x7?240:420):(x7?460:860)+i;return t.visible=(o9-n)**2+(s9-r)**2<a*a}',
        'function xbt(e,viewX=o9,viewZ=s9,overview=f9){let{mesh:t,x:n,z:r,radius:i}=e,a=overview?2600:t.userData.cityTower?(x7?1120:1640)+i:viewZ< -3260&&t.userData.lakeSkyline?1320+i:i<16?(x7?240:420):(x7?460:860)+i;return t.visible=(viewX-n)**2+(viewZ-r)**2<a*a}')
    game = replace_once(game,
        "E7.build(U,W),gbt(p9),v7.extensions.has(`KHR_parallel_shader_compile`)&&(H(`status`).textContent=`正在准备街景材质…`,await v7.compileAsync(U,_7)),V9=new O.Ball(.42),O9(),__mzLoadPct(92,`正在初始化光影、音效与玩法…`),__mzBuildExtraCull(),__mzInitV3(),rae(x7),",
        "E7.build(U,W),V9=new O.Ball(.42),__mzResolveArrivals(),O9(),__mzRenewLegacyTrees(),await Promise.all([__mzTrees().ready,characterFactory.ready]),__mzTrees().update(o9,s9,f9,x7,dashuBounds(o9,s9)),__mzLoadPct(92,`正在初始化街区光影…`),__mzBuildExtraCull(),__mzCullWorld(),__mzInitV3(),__mzTrackSun(0,0),rae(x7),v7.extensions.has(`KHR_parallel_shader_compile`)&&await v7.compileAsync(U,_7),")
    game = replace_span(game, "  let k=(o9-683)**2+(s9+679)**2<210**2", "  (o9-Ap[0])**2", "  __mzTrackSun(e,moveMag);\n")
    game = replace_once(game, "y7.shadow.normalBias=.12,y7.shadow.bias=-32e-5",
                        "y7.shadow.normalBias=.057,y7.shadow.bias=-14e-5")
    # Keep the base renderer's native multisampling for every scene. The
    # browser may provide fewer samples than requested, so report the actual count.
    game = replace_span(game, 'function $9(){let cap=x7?1.25', '_7.updateProjectionMatrix()}addEventListener(`resize`,$9)',
        """const renderScale=createRenderScale($9,v7);
    const __mzLowDetail=()=>x7&&(__mzEconomy||renderScale.constrained)&&!__mzPhotoRender;
    const displayGL=v7.getContext(),displaySamples=displayGL.getParameter(displayGL.SAMPLES);
    function $9(){
      const mobile=matchMedia('(pointer: coarse)').matches;
      // CSS owns the layout. A landscape pixel width left inline can expand
      // the mobile visual viewport and shrink the entire portrait HUD.
      const canvas=v7.domElement;
      const w=canvas.clientWidth||document.documentElement.clientWidth||innerWidth;
      const h=canvas.clientHeight||document.documentElement.clientHeight||innerHeight;
      const ratio=pixelRatio(w,h,devicePixelRatio,mobile,x7&&!__mzPhotoRender,renderScale.value,__mzEconomy);
      if(v7.getPixelRatio()!==ratio||canvas.width!==Math.floor(w*ratio)||canvas.height!==Math.floor(h*ratio))
        v7.setDrawingBufferSize(w,h,ratio);
      projectionHeight.value=canvas.height;
      H('render-status').textContent=(x7&&!__mzPhotoRender?(__mzEconomy?'省资源':'自适应'):'固定清晰度')+' · '+canvas.width+' × '+canvas.height+
        (displaySamples>1?' · '+displaySamples+'× 抗锯齿':' · 单采样');
      _7.aspect=w/h;
      """)
    game = replace_once(game, 'Ebt(t,a.material),F7(a)', """Ebt(t,a.material);
        // The original surface is cut by A4. Layer grain on its final hook, not Tbt.
        if(t==='campus-paving:primary-east-gate::8489349'){
          const m=a.material,base=m.onBeforeCompile.bind(m),key=m.customProgramCacheKey();
          m.customProgramCacheKey=()=>key+'|primary-public-gray-a4';
          m.onBeforeCompile=(s,renderer)=>{
            base(s,renderer);
            // Do not paint with an unverified coordinate or drop terrain openings.
            if(!s.vertexShader.includes('trenchXZ=position.xz;')||!s.fragmentShader.includes('uniform sampler2D trenchMask;'))return;
            s.uniforms.primaryHardGrain={value:iae('asphalt')};
            s.uniforms.primaryGrainQuality=Ls;
            s.fragmentShader='uniform sampler2D primaryHardGrain;\\n'+
              'uniform float primaryGrainQuality;\\n'+
              s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
                {
                  vec2 primaryUV=trenchXZ/${Fs.asphalt.metres.toFixed(3)};
                  vec2 primaryDx=dFdx(primaryUV),primaryDy=dFdy(primaryUV);
                  float primarySpan=max(length(primaryDx),length(primaryDy));
                  float primaryDetail=(1.-smoothstep(.043,.19,primarySpan))
                    *(1.-smoothstep(15.*primaryGrainQuality,38.*primaryGrainQuality,vViewPosition.z));
                  float primaryBlend=smoothstep(816.30,816.66,trenchXZ.x)*primaryDetail;
                  if(primaryBlend>.001){
                    float primaryGray=textureGrad(primaryHardGrain,primaryUV,primaryDx,primaryDy).a;
                    diffuseColor.rgb*=1.+(primaryGray-.93264)*.66*primaryBlend;
                  }
                }`);
          };
        }
        if(t.startsWith('lane-markings:')||t.startsWith('street-paint:')){
          a.userData.roadPaint=true;roadPaint(a.material);a.renderOrder=1;
        }
        F7(a)""")
    game = replace_once(game, 'function q9(e){', 'function q9(e){\n  __mzRadio?.update(h9&&(__mzGarageActive?__mzGarage.pose().driving:d9&&!C9&&!__mzBike?.riding));\n  if(__mzDriveMap?.open||document.querySelector("#home-tv[open]")){vxt=e;requestAnimationFrame(q9);return;}\n  renderScale.frame(e,x7&&!__mzPhotoRender&&!__mzEconomy,document.hidden);')
    game = replace_once(game, 'BufferGeometry: _r, Float32BufferAttribute: F, InstancedBufferAttribute: Zr,',
                        'BufferGeometry: _r, Float32BufferAttribute: F, InstancedBufferAttribute: Zr, Box3: Vn, Sphere: ur,')
    game = replace_once(game, 'l.width=2048,l.height=2048;let u=l.getContext(`2d`)',
                        'l.width=2048,l.height=2048;let u=l.getContext(`2d`,{willReadFrequently:true})')
    # Three's material warmup ordinarily visits hidden models as well as nearby objects.
    game = replace_once(game, 'let r=new Set;return e.traverse(function(e){if(!(e.isMesh||e.isPoints||e.isLine||e.isSprite))',
                        'let r=new Set;return e.traverseVisible(function(e){if(!(e.isMesh||e.isPoints||e.isLine||e.isSprite))')
    # Retrieving all three diagnostic logs stalls compilation on some drivers.
    # Keep full diagnostics for failed shaders.
    game = replace_once(game, 'function S(t){if(e.debug.checkShaderErrors){let n=i.getProgramInfoLog(m)',
        'function S(t){if(e.debug.checkShaderErrors&&i.getProgramParameter(m,i.LINK_STATUS)===!1){let n=i.getProgramInfoLog(m)')
    game = replace_once(game, 'U.updateMatrixWorld(!0),U.matrixAutoUpdate=!1,bbt()',
        '''U.updateMatrixWorld(!0),U.matrixAutoUpdate=!1;
      const updateAll=U.updateMatrixWorld;
      U.updateMatrixWorld=function(force){
        if(force||this.matrixWorldNeedsUpdate){updateAll.call(this,force);return;}
        for(const child of this.children)if(child.visible)child.updateMatrixWorld(false);
      };
      bbt()''')
    # Read maps and initialise WASM together. Yield between construction stages so the
    # loading screen can paint, including on devices that need longer to build the map.
    game = replace_once(game, 'async function hxt(){', '''
H('load-retry').onclick=()=>location.reload();
function nextWorldTask(){return new Promise(resolve=>setTimeout(resolve,0));}
async function hxt(){''')
    game = replace_once(game, 'let[e,t,n,r,i]=await Promise.all([U9(`district`),U9(`terrain`),U9(`footprints`),U9(`routes`),U9(`site-map`)])',
        '''const engine=import('./engine.js').then(async ({default:physics})=>{await physics.init();return physics;});
      let[e,t,n,r,i,O]=await Promise.all([U9(`district`),U9(`terrain`),U9(`footprints`),U9(`routes`),U9(`site-map`),engine])''')
    game = replace_once(game, 'let O=(await mbt(async()=>{let{default:e}=await import(`./engine.js`);return{default:e}},[])).default;await O.init(),H9=O',
        '__mzLoadPct(82,`正在连接道路与建筑碰撞…`);await nextWorldTask();H9=O')
    game = replace_once(game, '__mzLoadPct(52,`正在构建 3D 建筑、行道树与交通路网…`),',
                        '__mzLoadPct(39,`正在生成各片区地形…`);await nextWorldTask();')
    game = replace_once(game, 'T7=D.setDusk,T7(p9),Qbt(p,',
        'T7=D.setDusk;T7(p9);__mzLoadPct(52,`正在构建建筑、道路与行道树…`);await nextWorldTask();await Qbt(p,')
    game = replace_once(game, 'function Qbt(e,t,n,r,i,a,o,s,c,l){', 'async function Qbt(e,t,n,r,i,a,o,s,c,l){')
    game = replace_once(game, 'for(let[n,r,t]of q7.values()){let i=Ss(r)',
        'await nextWorldTask();let tileCount=0;for(let[n,r,t]of q7.values()){if(++tileCount%192===0)await nextWorldTask();let i=Ss(r)')
    game = replace_once(game, "可探索 · 明珠 2.0", "可探索 · 明珠街区")
    game = replace_once(game, "hxt().catch(e=>{H(`status`).textContent=String(e),console.error(e)})",
                        "hxt().catch(e=>{__mzLoadPct(100,`街区载入失败，请检查网络后重试`);H('load-retry').hidden=false;console.error(e)})")
    game = replace_once(game,'let t=e9[e];[o9,s9,c9]=t', "let t=e9[e];if(e.startsWith('lifeTour'))__mzTown.activityArrival(e,vxt/1000,t);[o9,s9,c9]=t")
    game = replace_once(game,'let a=J9.findIndex(t=>t.key===e);', '''
        if(__mzMediaViews[e]){g9=true;Q=__mzMediaViews[e].pitch;}
        if(e.startsWith('dashu')){g9=true;Q=e.endsWith('Lookout')||e.endsWith('West')?-.10:.03;}
        if(e.startsWith('zoo')){g9=true;Q=.045;}
        if(e.startsWith('oldTown')||e.startsWith('oldMetro-')){
          g9=true;Q=e==='oldTownPavilion'?-.13:.024;
          if(arrivalReason==='rail-exit'&&e.startsWith('oldMetro-'))c9=e==='oldMetro-dadongmen-A'?__mzOldTown.eastExitYaw:c9+Math.PI;
        }
        if(e.startsWith('botanic')||e.startsWith('botMetro-')||e.startsWith('pool')){g9=true;Q=.035;}
        if(e==='lianhuaShimenPlaza'&&t===Ait&&h9&&!d9){
          const [,p,q]=X0.crossings[0]; // Far edge of the existing north crosswalk.
          c9=Math.atan2((p[0]+q[0])*.5-o9,(p[1]+q[1])*.5-s9);
        }
        const lakeView=__mzSwan?.poses[e];
        if(lakeView?.pitch!==undefined){g9=true;Q=lakeView.pitch;}
        if(e.startsWith('swanBus')||e.startsWith('stadium')||e.startsWith('hechai')){g9=true;Q=.015;}
        if(e.startsWith('lifeTour')){const view=__mzTown.activityBearing(e,o9,s9,vxt/1000);if(view)[c9,Q]=view;}
        let a=J9.findIndex(t=>t.key===e);''')
    game = replace_once(game,"e.startsWith('dailyBus')||e.startsWith('visit-')",
                        "e.startsWith('dailyBus')||e.startsWith('swanBus')||__mzSwan?.footDestination(e)||e.startsWith('stadium')||e.startsWith('hechai')||e.startsWith('culture')||e.startsWith('feicuiLake')||e.startsWith('qingyuan')||e.startsWith('nanyan')||e.startsWith('luogang')||e.startsWith('south')||e.startsWith('dashu')||e.startsWith('courier-')||e.startsWith('visit-')")
    game = replace_once(game,'if(Math.abs(nd-a9)>=.66)return null;',
        'if(!Number.isFinite(nd)||Math.abs(nd-a9)>=.66||__mzSiteBlocked(nx,nz,nd,d9))return null;')
    # The optional depth pass consumes already display-encoded colours. Keep the
    # same shader variants and tone mapping as a draw to the default framebuffer.
    # Other offscreen scenes (water, CCTV, mirrors) retain linear colour.
    for target, renderer in (("t", "e"), ("A", "e"), ("pe", "ae")):
        needle = f"{target}===null?{renderer}.outputColorSpace:{target}.isXRRenderTarget"
        game = replace_once(game, needle, needle.replace("===null?", f"===null||{target}.mzDisplay?"))
    for target in ("A", "pe"):
        needle = f"({target}===null||{target}.isXRRenderTarget===!0)&&("
        game = replace_once(game, needle, needle.replace("===null||", f"===null||{target}.mzDisplay||"))
    game = replace_once(game,'e.onBeforeCompile(s,ae),d=Ze.acquireProgram(s,c)','e.onBeforeCompile(s,ae),worldFinish(s,e),d=Ze.acquireProgram(s,c)')
    game = replace_once(game,'for(let[n,r,i,o,s,l,u]of e.map(cct)){let[i,d]=l[0],',
        'const bridgeShapes=bridgeGeometry(__mzTHREE,O7,I7);for(let[n,r,roadName,o,s,l,u]of e.map(cct)){let[i,d]=l[0],')
    # Keep Jinzhai's measured footprint, canopy and upper decks. Replace the
    # old unmarked box booths and their axis-aligned colliders as one system.
    game = replace_span(game,'for(let e=-49;e<=49;e+=7){let[n,i]=s(0,e);','var Qst={retired:',
        '__mzExistingToll={centre:x4.centre,angle:x4.angle,span:107,base:l};}')
    game = replace_once(game,'q(v,C-.18,y,h,.48,E,8884370,S,O7,T);let D=n.jinzhaiMain?cc(y):0;', '''
        let D=n.jinzhaiMain?cc(y):0;
        const viaduct=/^(?:trunk|motorway)(?:_link)?$/.test(o)&&Math.min(s.rise,u.rise)>2.85&&n.bridge==='yes';
        if(bridgeDeck(q,K,bridgeShapes,s,u,h,t,m,S,T,n.jinzhaiMain,o,D,viaduct,r,_)){Pl(s,u,h);t+=m;continue;}
        q(v,C-.18,y,h,.48,E,0x90948d,S,bridgeShapes.concrete,T);''')
    game = replace_once(game,'if(q(t,o/2,n,1.35,o,1.35,10198164),G.push(',
        "if(bridgePier(q,bridgeShapes,t,n,o,S,al[r]?'锦绣立交':roadName||((D>.025)?'金寨路高架':'')),G.push(")
    game = replace_once(game,'let a=D>.2,o=i-(D>.025?D:0)-(a?.72:0);',
        'let a=D>.2||viaduct&&h>7.2&&i>5.4,o=i-(D>.025?D:0)-(a?.72:0);')
    game = replace_once(game,'q(t,o+.27,n,e,.54,1.5,11250079,S),G.push(',
        'q(t,o+.27,n,e,.54,1.5,11250079,S,bridgeShapes.concrete),G.push(')
    game = replace_once(game,'let a=t===I7?`concrete`:t===Dbt?`bark`:void 0,o=t===O7&&Rs(r,i),s=t.hasAttribute(`color`),c=a??(o?`standard`:`lambert`)+`:`+s,',
        'let finish=t.userData.bridgeSurface,a=t===Dbt?`bark`:void 0,o=t===O7&&Rs(r,i),s=t.hasAttribute(`color`),c=finish?`bridge:`+finish:a??(o?`standard`:`lambert`)+`:`+s,')
    game = replace_once(game,'l||(l=a?z(B(16777215,`wall`,!0),a):o?B(16777215,`wall`,!0,s):new Oa({color:16777215,side:2,vertexColors:s}),e.set(c,l));',
        'l||(l=finish?bridgeMaterial(__mzTHREE,finish):a?z(B(16777215,`wall`,!0),a):o?B(16777215,`wall`,!0,s):new Oa({color:16777215,side:2,vertexColors:s}),e.set(c,l));')
    game = replace_once(game,'u.castShadow=u.receiveShadow=t!==Wd&&Math.hypot(r-S7,i-C7)<530,u.updateMatrix(),',
        'u.castShadow=finish===`concrete`||t!==Wd&&Math.hypot(r-S7,i-C7)<530,u.receiveShadow=!!finish||u.castShadow,finish&&(u.name=l.name),u.updateMatrix(),')
    # Weimar Group's public Anlan display courtyard, not the housing layout.
    # Fit half-round grey tile crests to the existing strips beside the steps.
    # Three closed segments keep the old box's 12 triangles and material.
    game = replace_once(game, 'let v=[],y=Yl;for(let e of au)', '''
        const crest=new Ci(.5,.465,1,3,1,false,Math.PI/2,Math.PI);
        crest.userData.anlanCrest=true;
        const ash=[0x46474a,0x515253,0x4b4b4d,0x434446];
        let v=[],y=Yl;for(let e of au)''')
    game = replace_once(game, 't((n+r)/2,a+.09,o,r-n,.047,.062,4540740)',
        '''t((n+r)/2,a+.037,o,.146,r-n-.012,.157,
           ash[(Math.round(n*89)^Math.trunc(n*o*100))&3],Math.PI/2,crest,Math.PI/2)''')
    game = replace_once(game, 'o=t===O7&&Rs(r,i)', 'o=(t===O7||t===oufengCArch||t.userData.anlanCrest)&&Rs(r,i)')
    # Aim across the existing paved opening, not along the display pier's collision edge.
    game = replace_once(game, 'Yie=[840.7,76.1,1.57]', 'Yie=[840.7,72,1.17]')
    game = replace_once(game, '皖投安澜府 · 东庭阶梯', '皖投安澜府 · 东庭阶梯（展示区示意）')
    game = replace_once(game, 'kbt(),__mzPrepareDistrict(',
        'kbt();bridgePlaques(__mzTHREE,U,K);__mzLoadPct(68,`正在布置街区、车站与公园…`);await nextWorldTask();await __mzPrepareDistrict(')
    game = replace_once(game,'let v={value:1};g(Ule(v)',"""for(const x of [-6.8,-5.3]){
      g(c,x,.63,-16.48,.065,1.13,.065);g(c,x,.63,-15.95,.065,1.13,.065);
    }
    for(const z of [-16.48,-15.95]){g(s,-6.05,.39,z,1.55,.055,.055);g(s,-6.05,.79,z,1.55,.055,.055);}
    const ballShape=new _a(.119,12,9);for(let j=0;j<5;j++){
      let ball=new I(ballShape,u);ball.position.set(-6.65+j*.27,.58,-16.22);e.add(ball);
    }
    let v={value:1};g(Ule(v)""")
    game = replace_once(game,'function Kbt(){S9??=Gle()', 'function Kbt(){S9=__mzSchoolRoom??=Gle()')
    game = replace_once(game,'if(e===`mingzhuPrimaryHallPreview`){Kbt();return}', """if(e==='olympicHallInside'){H('place').value='arenaHallDoor';O9();__mzOpenArena();return}
if(e===`mingzhuPrimaryHallPreview`){Kbt();return}""")
    game = replace_once(game,'if(C9){qbt(!0);return}', 'if(C9){if((S9===__mzOlympicRoom||S9?.visit)&&S9.use(__mzGame.showToast))return;qbt(!0);return}')
    game = replace_once(game,'if(vxt=e,C9&&S9){',"""vxt=e;__mzMedia.art.clock.value=n;
  if(C9&&__mzStreetPass?.active)__mzStreetPass.release();
  if(C9&&(S9===__mzOlympicRoom||S9?.visit)){
    S9.frame(v7,_7.aspect,m9,t,n,__mzGame.showToast);
    if(S9.position)__mzGame.updateCompass(S9.position[2]);
    H('mode').textContent=S9.mode??S9.visit?.name??'奥体中心体育馆';H('ride').textContent=S9.prompt?S9.prompt+' F':'步行参观';__mzTouchAndJournalInside(n);
    if(S9.detail)H('status').textContent=S9.detail;
    if(e-G9>=80){G9=e;S9.drawMap(k9);}
    const room=S9.soundRoom??(S9.visit?.kind==='museum'?'museum':S9.visit?.key==='visit-swanTheatre'?'theatre':S9.visit?.key==='visit-swanTV'?'studio':'hall');
    __mzAudio.update({dt:t,time:n,driving:false,speed:0,paused:true,room,flight:S9.flightSound});requestAnimationFrame(q9);return;
  }
  if(C9&&S9){""")
    game=replace_once(game,'if(d9&&e.code===`Space`)e.preventDefault();', '''if(C9&&S9?.flying){
    if(e.code.startsWith('Arrow')||e.code==='Space')e.preventDefault();
    if(S9.flightKey?.(e.code,e.repeat)){e.preventDefault();return;}
    m9.add(e.code);
    if(!e.repeat&&(e.code==='KeyF'||e.code==='Escape'))gxt();
    return;
  }
  if(d9&&e.code===`Space`)e.preventDefault();''')
    game=replace_once(game,'function qbt(e=!1){C9&&','function qbt(e=!1){if(C9&&S9?.visit){const room=S9;S9=null;room.dispose();if(e){__mzResetView(room.visit.exitYaw,.015);Q=.015;}}C9&&')
    game = replace_span(game, 'for(let e=0;e<80;e++){let t=e*Math.PI/40,n=(e+1)*Math.PI/40;for(let r=0;r<30;r++){',
        'for(let e=0;e<80;e++){let t=e*Math.PI/40,n=(e+1)*Math.PI/40;if(Math.abs(Math.cos((t+n)/2))<.48)',
        'stadiumTerraces(l,u);')
    game = replace_span(game, 'for(let[e,n]of i$e.entries()){', 'var sq=([e,t])=>', '}')
    game=replace_once(game,'function O9(){Zbt()', 'function O9(){if(C9&&S9?.visit)qbt();Zbt()')
    assert game.count('speed:0,paused:!0}')==4
    game=game.replace('speed:0,paused:!0}',"speed:0,paused:!0,room:C9?'hall':E9?.active?'station':'indoor'}")
    game=replace_once(game,'function gxt(){if(!h9)return;', 'function gxt(){if(!h9)return;if(__mzBusUse())return;')
    game=replace_once(game,'function O9(){if(C9', 'function O9(){if(__mzBus?.aboard){__mzBus.reset();D9(false);N9.disabled=false;}if(C9')
    game=replace_once(game,'vxt=e;__mzMedia.art.clock.value=n;', """vxt=e;__mzMedia.art.clock.value=n;__mzClockTick(n);
  const streetPlayer=__mzDispatchPlayer();
  __mzRoadside.update(t,streetPlayer,__mzGame.weatherCfg.lamps);__mzJobAction=__mzDispatch.tick(streetPlayer);
  const hiddenStreet=f9||C9||E9?.active||v9?.active||_9?.active||__mzGarageActive;
  __mzBus.step(t,n,o9,s9,hiddenStreet);
  __mzTraffic.update(t,n,{x:o9,y:K(o9,s9)+a9,z:s9,heading:c9,driving:d9,radius:.40},__mzBus.lines[1]?.bus,hiddenStreet,__mzGame.weatherCfg.lamps,x7,day.minute);
  __mzBus.alightIfRequested(__mzBusExit);""")
    game=replace_once(game,'let E=K(o9,s9)+a9;', """if(__mzBus.aboard){o9=__mzBus.bus.x;s9=__mzBus.bus.z;a9=__mzBus.bus.y-K(o9,s9);c9=__mzBus.bus.heading;u9=0;}
  let E=K(o9,s9)+a9;""")
    game=replace_once(game,'if(__mzLandmarks?.blocks(nx,nz,nh,d9))', 'if(__mzGateBlocks(nx,nz,d9)||!__mzBus?.aboard&&__mzBus?.blocks(nx,nz,d9?1.2:.35,ny)||__mzTraffic?.blocks(nx,nz,ny,nh,d9,V9.radius))return null;if(__mzLandmarks?.blocks(nx,nz,nh,d9))')
    game=replace_once(game,'||__mzRoadSigns?.junctions.stopsTraffic(e,n,t.position)', '||(__mzBus?.blocks(n.x,n.z,n.halfWidth??.9)&&(!t.position||!__mzBus.blocks(t.position.x,t.position.z,n.halfWidth??.9)))||__mzRoadSigns?.junctions.stopsTraffic(e,n,t.position)')
    game=replace_once(game,'let D=f9?`鸟瞰`', "let D=__mzBus.aboard?__mzBus.name+' · 乘车中':f9?`鸟瞰`")
    game=replace_once(game,'let desiredYaw=d9?__mzWrap(c9+l9):__mzWalkYaw;', 'let desiredYaw=__mzBus.aboard?__mzBus.bus.heading+__mzWalkYaw-__mzBusLook:d9?__mzWrap(c9+l9):__mzWalkYaw;')
    game=replace_once(game,'if(__mzBusUse())return;', 'if((__mzBus.aboard&&__mzBusUse())||__mzDispatch?.use()||__mzGarageUse()||__mzBusUse())return;')
    game=replace_once(game,'function O9(){if(__mzBus','function O9(){__mzDispatch?.cancelRaceForTravel();__mzGarageReset();if(__mzBus')
    game=replace_once(game,'F9.rotation.y=e===`mall`?-.19:c9}}','F9.rotation.y=e===`mall`?-.19:c9}if(e.startsWith("parking")){F9.position.set(o9+.85*Math.cos(c9),K(o9,s9)+.1,s9-.85*Math.sin(c9));F9.rotation.y=c9;}}')
    game=replace_once(game,'__mzBus.alightIfRequested(__mzBusExit);','__mzBus.alightIfRequested(__mzBusAutoExit,__mzGame.showToast);if(__mzGarageActive||C9||E9?.active||_9?.active||v9?.active)__mzAudio.streetSound(null);if(__mzGarageActive){__mzGarageFrame(t,n);requestAnimationFrame(q9);return;}')
    game=replace_once(game,'get active(){return de},get elevatorFloor','walkToShop(){const path=walkRoute(pe,me,11.6,-17.13,Ie,.33);if(!path)return null;ve=ge=_e=0;return dt=>{if(!path.length)return true;[pe,me,he]=followLeg(path,pe,me,dt*2.8);if(!path.length)he=Math.PI;return !path.length;};},toyEntry(){pe=11.6;me=-17.13;he=Math.PI;ge=_e=.025;ve=0;},arriveParking(){pe=3.5;me=-4.37;he=-1.93;},get garageLift(){return fe===0&&Math.hypot(pe-3.5,me+5.9)<2.35},get active(){return de},get elevatorFloor')
    game=replace_once(game,'get active(){return E},enter:oe','arriveParking(){O=-24;k=-4.37;A=1.84;},get garageLift(){return D===0&&Math.hypot(O+24,k+5.9)<2.35},get active(){return E},enter:oe')
    for target,call in [('v9','v7,_7.aspect,m9,t,p9'),('_9','v7,_7.aspect,m9,t')]:
        anchor=f'let{{mode:n,button:r,exit:i}}={target}.frame({call});'
        game=replace_once(game,anchor,anchor+f"if(__mzGarageSite&&{target}.garageLift)r='乘客梯返回 '+__mzGarage.pose().ticket.id+' F';")
    game=replace_once(game,'function x9(e){if(!v9','function x9(e){if(e&&e!==`terrace`&&__mzGarageSite&&v9?.active){__mzReturnLift();return;}if(!v9')
    game=replace_once(game,'function T9(e){_9?.active','function T9(e){if(e&&__mzGarageSite&&_9?.active){__mzReturnLift();return;}_9?.active')
    game=replace_once(game,'let E=K(o9,s9)+a9;', 'if(__mzBench){[o9,s9]=__mzBench;u9=0;}let E=K(o9,s9)+a9;')
    game=replace_once(game,'||__mzRoadSigns?.junctions.stopsTraffic(e,n,t.position)','||__mzTraffic?.obstructsVehicle(n,t.position)||__mzRoadSigns?.junctions.yields(e,n,t.position)||__mzRoadSigns?.junctions.stopsTraffic(e,n,t.position)')
    # Clear the junction when the long vehicle's nose is already past
    # the waiting car. Keep the swept bodies separate at every step.
    game=replace_once(game,'Dy(n,e.position,Ty)', 'Dy(n,e.position,t.position?crossingMargin(n,e.position,Ty):Ty)')
    game=replace_once(game,'let e=Dy(i,a,Ty)||o&&Oy(i,o,Ty)?0:Ty,r=+!f(n,c(n.clock+Math.max(.24,n.rate*.85)),e),l=1-Math.exp(-t*(r?2.1:5));',
        """let e=Dy(i,a,Ty)||o&&Oy(i,o,Ty)?0:Ty;
        if(i.halfWidth<=.56){
          const pass=yieldCycle(n,p,t,q=>!f(n,q,e)&&__mzPassingSpace(q));
          i=n.position;
          if(pass){
            const base=c;
            c=time=>{const q=base(time);q.x+=pass.dx*pass.distance;q.z+=pass.dz*pass.distance;return q;};
          }
        }
        const wet=atmosphere.wet.value,previewTime=Math.max(.28,n.rate*.85),peek=c(n.clock+previewTime);
        i.cycling=i.halfWidth<=.56;
        i.exitPoint=c(n.clock+Math.min(8,45*previewTime/Math.max(.5,Math.hypot(peek.x-i.x,peek.z-i.z))));
        let pace=__mzRoadSigns?.junctions.speedLimit(this.latestTime,i,wet)??Infinity;
        for(const other of p)if(other!==n&&other.position)pace=Math.min(pace,followSpeed(i,other.position,wet));
        const expected=Math.max(.35,Math.hypot(peek.x-i.x,peek.z-i.z)/previewTime);
        const density=__mzCity?.demand(i.x,i.z)??1;
        pace=Math.min(pace,i.limit??Infinity,expected/(1+.26*Math.max(0,density-.82)));
        const spec=n.profile;
        const r=f(n,peek,e)?0:Math.min(1,pace/expected),l=1-Math.exp(-t*(r>n.rate?2.1*(spec?.torque??1):4.5*(spec?.regen??1)));
        """)
    game=replace_once(game,'d.speed=t>0?Math.hypot(d.x-i.x,d.z-i.z)/t:0,n.position=d)',
        'd.speed=t>0?Math.hypot(d.x-i.x,d.z-i.z)/t:0,d.braking=(i.speed??0)-d.speed>t*.95||(d.speed<.23&&r<.22),n.position=d)')
    game=replace_once(game,'o>0?o*maxFwd:o<0?o*-maxRev:0','o>0?o*maxFwd*__mzDispatch.performance:o<0?o*-maxRev:0')
    game=replace_once(game,'let slid=!1;\n    let tryHeadings=d9','const impactSpeed=Math.abs(u9);let slid=!1;\n    let tryHeadings=d9')
    game=replace_once(game,'  }\n  d9&&F9.userData.roll(u9*t);','    if(d9)__mzDispatch.impact(impactSpeed-Math.abs(u9),n);\n  }\n  d9&&F9.userData.roll(u9*t);')
    game=replace_once(game,'if(e.startsWith("parking"))','if(e.startsWith("motorPool")){__mzArriveMotorPool(e);return;}if(e.startsWith("parking"))')
    game=replace_once(game,'function O9(){__mzDispatch?.cancelRaceForTravel();',
        "function O9(arrivalReason){__mzNanyan?.football.reset();__mzQingyuan?.race.reset();__mzLuogang?.kite.reset();__mzDashu?.reset();__mzBike?.reset();__mzDispatch?.cancelRaceForTravel();__mzDispatch?.restartDeliveryForTravel(arrivalReason==='rail-exit');")
    game=replace_once(game,'e===`metroD1`?`metro`:e,O9());return}',
        "e===`metroD1`?`metro`:e,O9('rail-exit'));return}")
    game=replace_once(game,'function gxt(){if(!h9)return;',
        'function gxt(){if(!h9)return;if(__mzNanyan.football.use(__mzPenaltyPlayer())||__mzLuogang.kite.use(__mzPenaltyPlayer())||__mzDispatch?.useCourier()||__mzBikeUse()||__mzBike.riding||__mzQingyuan.race.use(__mzCampusPlayer()))return;')
    game=replace_once(game,'__mzBus.step(t,n,o9,s9,hiddenStreet);',
        'if(hiddenStreet){if(__mzQingyuan.race.active)__mzQingyuan.race.reset();if(__mzNanyan.football.state)__mzNanyan.football.reset();}__mzBus.step(t,n,o9,s9,hiddenStreet);')
    game=replace_once(game,'services.consult(pe,__mzGame.showToast);return',
        'const chosenExit=services.consult(pe,__mzGame.showToast);if(chosenExit){viaLift=false;groundExit=de=chosenExit;entryDefaultExit=false;}return')
    game=replace_once(game,'let preset=__mzGame?.preset;\n  if(d9){',"""let preset=__mzGame?.preset;
  if(__mzBike.riding){
    steerIn=Number(m9.has('KeyA')||m9.has('ArrowLeft'))-Number(m9.has('KeyD')||m9.has('ArrowRight'));
    __mzSteer=It.damp(__mzSteer,steerIn,10,t);
    braking=o<0||m9.has('Space');
    const electric=__mzBike.electric,cruise=electric?6.9:shiftOn?7.2:5.55;
    u9=It.damp(u9,braking?0:o>0?cruise:0,braking?8.8:o>0?(electric?2.35:1.7):.89,t);
    if(u9<.055)u9=0;
    c9=__mzWrap(c9+It.clamp(u9*Math.tan(__mzSteer*.31)/1.10,-1.88,1.88)*t);
    vx=Math.sin(c9)*u9;vz=Math.cos(c9)*u9;
    c=o9+vx*t;l=s9+vz*t;moveMag=u9;
    if(__mzDragTimer>0)__mzDragTimer=Math.max(0,__mzDragTimer-t);
    else if(__mzLook.follow&&u9>.5){l9=It.damp(l9,0,3.3,t);Q=It.damp(Q,.035,1.8,t);}
  }else if(d9){""")
    game=replace_once(game,'if(r&&moveMag>.15){','if(r&&!__mzBike.riding&&moveMag>.15){')
    game=replace_once(game,'if(u&&!d9&&!f9&&Math.abs(a9)<.5', 'if(u&&!d9&&!__mzBike.riding&&!f9&&Math.abs(a9)<.5')
    game=replace_once(game,'P9.visible=!d9&&(!b||f9);','P9.visible=!d9&&!__mzBike.riding&&(!b||f9);')
    game=replace_once(game,'d9?__mzWrap(c9+l9):__mzWalkYaw;','d9||__mzBike.riding?__mzWrap(c9+l9):__mzWalkYaw;')
    game=replace_once(game,'__mzCamYaw=f9||!d9?desiredYaw:',
        '__mzCamYaw=f9||!d9&&!__mzBike.riding?desiredYaw:')
    game=replace_once(game,'if(d9){\n      l9=__mzWrap(l9-dx*.0052);',
        'if(d9||__mzBike?.riding){\n      l9=__mzWrap(l9-dx*.0052);')
    game=replace_once(game,'let hy=E+1.68+bob;','let hy=E+(__mzBike.riding?1.89:1.68+bob);')
    game=replace_once(game,'f9?`鸟瞰`:d9?`驾驶 · `','f9?`鸟瞰`:__mzBike.riding?(__mzBike.electric?`配送骑行 · `:`骑行 · `)+Math.round(u9*3.6)+` km/h`:d9?`驾驶 · `')
    game=replace_once(game,"if(e.code==='KeyJ'&&!e.repeat",
        """if(e.code==='KeyT'&&!e.repeat&&!(e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement)){
    e.preventDefault();__mzTaxi?.open();return;
  }
  if(!__mzTaxi?.active&&e.code==='KeyJ'&&!e.repeat""")
    game=replace_once(game,'if(__mzDispatch?.active||e.target instanceof HTMLSelectElement)',
        'if(__mzDispatch?.active||__mzTaxi?.active||e.target instanceof HTMLSelectElement)')
    game=replace_once(game,'function gxt(){if(!h9)return;', 'function gxt(){if(!h9||__mzTaxi?.use(__mzTaxiPlayer()))return;')
    game=replace_once(game,'if(!t&&!d9&&!f9&&__mzUseStreet())return;',
        "if(!t&&!d9&&!f9){if(__mzUseStreet())return;if(__mzTaxi?.prompt(__mzTaxiPlayer())==='叫车'){__mzTaxi.open();return;}}")
    game=replace_once(game,'function O9(arrivalReason){',
        "function O9(arrivalReason){if(__mzTaxi?.aboard){H('place').value=w9;__mzTaxi.earlyStop();return;}__mzTaxi?.travel();")
    game=replace_once(game,"e.startsWith('south')||e.startsWith('dashu')||e.startsWith('courier-')",
        "e.startsWith('south')||e.startsWith('dashu')||e.startsWith('zoo')||e.startsWith('oldTown')||e.startsWith('oldMetro-')||e.startsWith('botanic')||e.startsWith('botMetro-')||e.startsWith('pool')||e==='westDaputou'||e.startsWith('taxi')||e.startsWith('roadside-')||e.startsWith('courier-')")
    game=replace_once(game,'if(e.startsWith("motorPool")){__mzArriveMotorPool(e);return;}',
        'if(e.startsWith("roadside-"))__mzArriveRoadside(e);if(e.startsWith("motorPool")){__mzArriveMotorPool(e);return;}')
    # Aim walkers between the two modelled tactile pads after parking. Keep
    # the vehicle and any relocated or obstructed arrival on the original pose.
    anchor = 'if(e.startsWith("roadside-"))__mzArriveRoadside(e);'
    game = replace_once(game, anchor, """if(e==='oufengWestLink'&&t===lrt&&h9&&!d9){
      const [x,z]=r0(-202.62,10.2),[u,v]=r0(-203.32,-12.5);
      if(__mzLandingClear(x,z)){o9=x;s9=z;__mzResetView(Math.atan2(u-x,v-z),Q);}
    }""" + anchor)
    # CP forecourt: after parking, face Gate 1 on its axis beyond the planter and bench.
    game = replace_once(game, anchor, """if(e==='mallWalk'&&t===Jz.mallWalk&&h9&&!d9){
      const [x,z]=qz(141,-198);
      if(!__mzAtlas.waterAt(x,z)&&__mzLandingClear(x,z)){o9=x;s9=z;}
    }""" + anchor)
    # The explicit street-entrance choice starts just outside the original Gate 1
    # interaction range, still on the same walkable plaza. Keep the atlas, route,
    # vehicle and other arrival modes on their old anchors.
    game = replace_once(game, anchor, """if(e==='mallGateOne'&&arrivalReason===void 0&&h9&&!d9&&!f9&&Math.abs(a9)<.1){
      const gate=Hbt[0],[side,depth]=gate.local(o9,s9);
      if(gate.number===1&&Math.abs(side)<.01&&Math.abs(depth-14.59)<.01&&Math.abs(__mzWrap(c9-gate.yaw-Math.PI))<.02){
        const clear=[8.6,8.25,7.9,7.55,7.2].every(n=>[-.3,0,.3].every(w=>{
          const [atX,atZ]=gate.at(n),x=atX+Math.cos(gate.yaw)*w,z=atZ-Math.sin(gate.yaw)*w;
          const surface=__mzTerrain(x,z,0).cost;
          return (surface===2||surface===10)&&!__mzAtlas.waterAt(x,z)&&__mzLandingClear(x,z);
        }));
        if(clear)[o9,s9]=gate.at(8.6);
      }
    }""" + anchor)
    # The Times Street front court marker sits beside an existing display car.
    # Only the interactive walking arrival may nudge west, without moving that
    # car or the surveyed/e9 anchor; keep the original camera and do not touch A.
    game = replace_once(game, anchor, """if(e==='timesStreet'&&arrivalReason===void 0&&h9&&!d9&&!f9&&Math.abs(a9)<.1&&
       Math.hypot(o9-459,s9-228)<.02&&!__mzDoorClear(o9,s9,a9)){
      const sin=Math.sin(c9),cos=Math.cos(c9);
      for(const [x,z] of [[458,228],[457.5,228],[457.5,230.5]]){
        const probes=[[x-.32,z],[x+.32,z],...[0,.4,.8,1.2].map(d=>[x+sin*d,z+cos*d])];
        if(probes.every(([px,pz])=>{
          const cost=__mzTerrain(px,pz,0).cost;
          return (cost===2||cost===10)&&!__mzAtlas.waterAt(px,pz)&&__mzLandingClear(px,pz);
        })){o9=x;s9=z;break;}
      }
    }""" + anchor)
    # Keep the guide/map/vehicle anchor; only place walkers on the existing east sidewalk.
    game = replace_once(game, anchor, """if(e==='qingcuiPaint'&&t===nVe&&h9&&!d9&&o9===t[0]&&s9===t[1]){
      const x=510.9,z=-697.25;
      if(!__mzAtlas.waterAt(x,z)&&__mzLandingClear(x,z)){o9=x;s9=z;}
    }""" + anchor)
    game=replace_once(game,'function _xt(){','function _xt(){if(__mzTaxi?.aboard)return;')
    game=replace_once(game,'heading:c9,driving:d9,radius:.40},__mzBus.lines[1]?.bus,hiddenStreet,__mzGame.weatherCfg.lamps,x7,day.minute);',
        """heading:c9,driving:d9,radius:.40,aboardTaxi:__mzTaxi.aboard,speed:Math.max(0,u9)},__mzBus.bus,hiddenStreet,__mzGame.weatherCfg.lamps,x7,day.minute,
    [...__mzBus.lines.map(line=>line.bus),__mzTaxi.body,...__mzRoadside.bodies,...z9.wasNear.map(actor=>actor.position)].filter(Boolean),atmosphere.wet.value);
  __mzTaxi.update(t,__mzTaxiPlayer(),__mzGame.weatherCfg.lamps,__mzFirstPerson);
  if(__mzTaxi.aboard){const cab=__mzTaxi.body;o9=cab.x;s9=cab.z;c9=cab.heading;a9=cab.y-K(o9,s9);u9=0;}""")
    game=replace_once(game,'let preset=__mzGame?.preset;\n  if(__mzBike.riding){',
        'let preset=__mzGame?.preset;\n  if(__mzTaxi.aboard){u9=0;__mzSteer=0;}else if(__mzBike.riding){')
    game=replace_once(game,'if(__mzGateBlocks(nx,nz,d9)||',
        'if(__mzTaxiBlocksPlayer(nx,nz,ny,nh,d9)||__mzRoadsideBlocksPlayer(nx,nz,ny,nh,d9)||__mzGateBlocks(nx,nz,d9)||')
    game=replace_once(game,'||(__mzBus?.blocks(n.x,n.z,n.halfWidth??.9)',
        '||t.passing&&!__mzPassingSpace(n)||__mzTaxiBlocksVehicle(n,t.position)||__mzRoadsideBlocksVehicle(n,t.position)||(__mzBus?.blocks(n.x,n.z,n.halfWidth??.9)')
    game=replace_once(game,'d9?void 0:{x:o9,y:K(o9,s9)+a9,z:s9,radius:V9.radius}',
        'd9||__mzTaxi.aboard?void 0:{x:o9,y:K(o9,s9)+a9,z:s9,radius:V9.radius}')
    game=replace_once(game,"let D=__mzBus.aboard?", "let D=__mzTaxi.aboard?(__mzFirstPerson?'出租车 · 后座':'出租车 · 车外'):__mzBus.aboard?")
    game=replace_once(game,'let desiredYaw=__mzBus.aboard?',
        'let desiredYaw=__mzTaxi.aboard?__mzTaxi.body.heading+__mzWalkYaw-__mzTaxiLook:__mzBus.aboard?')
    game=replace_once(game,'  __mzAudio.update({dt:t,time:n,driving:d9,speed:u9,throttle:o,braking,steer:__mzSteer,',
        """  const hired=__mzTaxi.aboard?__mzTaxi.trip:null;
  __mzAudio.update({dt:t,time:n,driving:d9||!!hired,speed:hired?.speed??u9,transit:__mzBus.sound,
    throttle:hired?(hired.braking?0:.28):o,braking:hired?.braking??braking,steer:__mzSteer,""")
    # The base renderer owns the blink cadence. Feed it the direction of the upcoming turn.
    game=replace_once(game,'e.userData.roadLamps(n,lampsOn,i.speed<.13||a>1.7,Math.abs(r)>.24?Math.sign(r):0,!0),',
        'e.userData.roadLamps(n,lampsOn,i.braking||i.speed<.13||a>1.7,routeTurn(i.heading,driver.sample(driver.clock+1.28).heading)||(Math.abs(r)>.24?Math.sign(r):0),!0),')
    game=replace_once(game,'for(let{vehicle:e,actor:r}of dxt){\n    let i=r.position;',
        'for(let{vehicle:e,actor:r}of dxt){\n    const driver=r;let i=r.position;')
    game=replace_once(game,'let g=kg(o,jg++,n.body,!!n.electric);return o.userData.roadLamps=sg(o,n.body),o}',
        """let g=kg(o,jg++,n.body,!!n.electric);
        o.userData.trafficBody=n.body;o.userData.paintCode=r;
        if(n.body===`saloon`||n.body===`utility`){
          const suv=n.body===`utility`,size=o.userData.roadSize;
          o.userData.trafficLook={model:suv?'suv':'sedan',color:r,id:jg-1,plate:o.userData.plateLabel,
            electric:!!n.electric,scale:[size.halfWidth/(suv?1.06:1.03),n.scale[1],size.halfLength/(suv?2.29:2.25)]};
        }
        return o.userData.roadLamps=sg(o,n.body),o}""")
    game=replace_once(game,'  Bs.value=n,K7&&','  __mzDrawNearbyCars(t,n,lampsOn);\n  Bs.value=n,K7&&')
    game=replace_once(game,'function __mzCanMove(nx,nz,nh,prev){',
        'function __mzCanMove(nx,nz,nh,prev,throughBeds=false){if(__mzBusDriver?.active)return __mzMoveBus(nx,nz,nh,prev);')
    game=replace_once(game,'function gxt(){if(!h9||__mzTaxi?.use(__mzTaxiPlayer()))return;',
        'function gxt(){if(!h9||__mzBusDriver?.use(__mzDispatchPlayer())||__mzTaxi?.use(__mzTaxiPlayer()))return;')
    game=replace_once(game,"function O9(arrivalReason){if(__mzTaxi?.aboard)",
        "function O9(arrivalReason){if(arrivalReason!=='bus-report')__mzBusDriver?.travel();if(__mzTaxi?.aboard)")
    game=replace_once(game,'function _xt(){if(__mzTaxi?.aboard)return;',
        'function _xt(){if(__mzTaxi?.aboard||__mzBusDriver?.active)return;')
    game=replace_once(game,"if(e.code==='KeyT'&&!e.repeat","if(!__mzBusDriver?.active&&e.code==='KeyT'&&!e.repeat")
    game=replace_once(game,'let preset=__mzGame?.preset;\n  if(__mzTaxi.aboard)',
        """const busDriving=__mzBusDriver.active,carDriving=d9&&!busDriving;
  let preset=busDriving?busPreset:__mzGame?.preset;
  if(busDriving&&__mzBusDriver.locked){o=0;u9=0;s=true;}
  if(__mzTaxi.aboard)""")
    game=replace_once(game,'o*maxFwd*__mzDispatch.performance', 'o*maxFwd*(busDriving?1:__mzDispatch.performance)')
    game=replace_once(game,'o!==0?3.6:1.9;', 'o!==0?(busDriving?1.9:3.6):(busDriving?1.35:1.9);')
    game=replace_once(game,'Q=It.damp(Q,.03,1.8,t);','Q=It.damp(Q,busDriving?-.115:.03,1.8,t);')
    game=replace_once(game,'if(r&&!__mzBike.riding&&moveMag>.15)', 'if(r&&!busDriving&&!__mzBike.riding&&moveMag>.15)')
    game=replace_once(game,'let prevState={x:o9,y:K(o9,s9)+a9,z:s9,heading:a,...Cy};',
        'let prevState=busDriving?__mzBusBody(o9,s9,a9,a):{x:o9,y:K(o9,s9)+a9,z:s9,heading:a,...Cy};')
    game=replace_once(game,'if(d9)__mzDispatch.impact(impactSpeed-Math.abs(u9),n);',
        'if(busDriving)__mzBusDriver.impact(impactSpeed-Math.abs(u9));else if(d9)__mzDispatch.impact(impactSpeed-Math.abs(u9),n);')
    game=replace_once(game,'d9&&F9.userData.roll(u9*t);\n  let h=F9.userData.lastLampSpeed??0,g=d9?Math.abs(u9):0,_=d9?steerIn:0,v=(h-g)/Math.max(t,.008);',
        '''carDriving&&F9.userData.roll(u9*t);
  let h=F9.userData.lastLampSpeed??0,g=d9?Math.abs(u9):0,_=carDriving?steerIn:0,v=(h-(carDriving?g:0))/Math.max(t,.008);''')
    game=replace_once(game,'lampsOn,d9&&(braking||v>2.4),_,!0','lampsOn,carDriving&&(braking||v>2.4),_,!0')
    game=replace_once(game,'let y=d9?It.clamp(v*.005,-.018,.024):0;','let y=carDriving?It.clamp(v*.005,-.018,.024):0;')
    game=replace_once(game,'const carX=d9?o9:F9.position.x,carZ=d9?s9:F9.position.z,slopeHeading=d9?c9:F9.rotation.y;',
        'const carX=carDriving?o9:F9.position.x,carZ=carDriving?s9:F9.position.z,slopeHeading=carDriving?c9:F9.rotation.y;')
    game=replace_once(game,'F9.rotation.z,d9?-__mzSteer','F9.rotation.z,carDriving?-__mzSteer')
    game=replace_once(game,'lastLampSpeed=g,F9.userData.lowBeam(d9&&lampsOn&&!f9),F9.userData.steer(d9?',
        'lastLampSpeed=carDriving?g:0,F9.userData.lowBeam(carDriving&&lampsOn&&!f9),F9.userData.steer(carDriving?')
    game=replace_once(game,'let x=d9?F9:P9;\n  x.position.set(o9,.1,s9),x.rotation.y=c9;',
        'let x=busDriving?null:d9?F9:P9;\n  if(x){x.position.set(o9,.1,s9);x.rotation.y=c9;}')
    game=replace_once(game,'let S=d9?{x:o9,y:K(o9,s9)+a9,z:s9,heading:c9,...Cy}:',
        'let S=busDriving?__mzBusBody(o9,s9,a9,c9):d9?{x:o9,y:K(o9,s9)+a9,z:s9,heading:c9,...Cy}:')
    game=replace_once(game,'let hx=o9+Math.sin(c9)*.78,hz=s9+Math.cos(c9)*.78,hy=E+(preset?.viewHeight??1.57);',
        '''const forward=busDriving?2.92:.78,side=busDriving?.61:0;
    let hx=o9+Math.sin(c9)*forward+Math.cos(c9)*side,hz=s9+Math.cos(c9)*forward-Math.sin(c9)*side,hy=E+(preset?.viewHeight??1.57);''')
    game=replace_once(game,'w7.position.copy(_7.position),x.position.y+=E,P9.userData.face',
        '''if(x)x.position.y+=E;
  if(busDriving){
    if(__mzRoadSigns.junctions.stopsTraffic(n,S,prevState))__mzBusDriver.impact(3);
    __mzBusDriver.update(t,n,{...S,speed:u9,steer:__mzSteer,braking},__mzFirstPerson,C);
  }
  w7.position.copy(_7.position),P9.userData.face''')
    game=replace_once(game,'transit:__mzBus.sound,',
        "transit:busDriving?{kind:'bus',speed:Math.abs(u9)}:__mzBus.sound,")
    game=replace_once(game,'let D=__mzTaxi.aboard?', "let D=busDriving?(__mzFirstPerson?'公交驾驶舱':'公交车外')+' · '+Math.round(Math.abs(u9)*3.6)+' km/h':__mzTaxi.aboard?")
    game=replace_once(game,'if(S9.position)__mzGame.updateCompass(S9.position[2]);',
        '''if(S9.visit?.kind==='timesStreetSample')__mzMallWayfinding(S9.locationLabel);
    else if(S9.position)__mzGame.updateCompass(S9.compassYaw??S9.position[2]);''')
    game=replace_once(game,'paused:true,room,flight:S9.flightSound}',
        'paused:true,room,flight:S9.flightSound,transit:S9.transitSound}')
    game=replace_once(game,'  __mzTraffic.update(t,n,{x:o9,y:K(o9,s9)+a9,z:s9,heading:c9,driving:d9,radius:.40,aboardTaxi:__mzTaxi.aboard,speed:Math.max(0,u9)},__mzBus.bus,hiddenStreet,',
        '''  const railEye=C9?S9?.railEye:null;
  const trafficObserver=railEye?{...railEye,y:railEye.y+coachFloor,heading:railEye.yaw,driving:false,radius:.0,aboardTaxi:true,speed:0}:
    {x:o9,y:K(o9,s9)+a9,z:s9,heading:c9,driving:d9,radius:.40,aboardTaxi:__mzTaxi.aboard,speed:Math.max(0,u9)};
  const trafficObstacles=[...__mzBus.lines.map(line=>line.bus),__mzTaxi.body,...__mzRoadside.bodies,...z9.wasNear.map(actor=>actor.position)].filter(Boolean);
  if(__mzPersonalCar)trafficObstacles.push(__mzPersonalCar.pose);
  for(const car of __mzParkedStreetCars.values())trafficObstacles.push(car.pose);
  impacts.frame(t,trafficObserver,__mzShiftValid);
  impacts.reset('pose');
  __mzTraffic.update(t,n,trafficObserver,__mzBus.bus,hiddenStreet&&!railEye,''')
    game = replace_once(game, '[...__mzBus.lines.map(line=>line.bus),__mzTaxi.body,...__mzRoadside.bodies,...z9.wasNear.map(actor=>actor.position)].filter(Boolean),atmosphere.wet.value);',
        'trafficObstacles,atmosphere.wet.value);')
    game = replace_once(game, 'createCollider(e,t){let n=this.world.createCollider(e),r={collider:n,bounds:t},[i,,a,o,,s]=t;',
        'createCollider(e,t,bind){let n=this.world.createCollider(e),r={collider:n,bounds:t},[i,,a,o,,s]=t;if(typeof bind===\'function\')bind(enabled=>{r.disabled=!enabled;n.setEnabled?.(enabled);});')
    game = replace_once(game, 'for(let{collider:s,bounds:[c,u,d,f,p,m]}of l)if(!(',
        'for(let{collider:s,bounds:[c,u,d,f,p,m],disabled}of l)if(!disabled&&!(')
    game = replace_once(game, 'for(let[e,t,n,r,i=20,a=0,o=0]of G)', 'for(let[e,t,n,r,i=20,a=0,o=0,bind]of G)')
    game = replace_once(game, 'B9.createCollider(s,[e-u,a,t-d,e+u,a+i,t+d])', 'B9.createCollider(s,[e-u,a,t-d,e+u,a+i,t+d],bind)')
    game = replace_once(game, 'for(let n of this.actors){const b=n.extent;', 'for(let n of this.actors){if(n.taken)continue;const b=n.extent;')
    game = replace_once(game, '||__mzTraffic?.obstructsVehicle(n,t.position)||',
        '||__mzTraffic?.obstructsVehicle(n,t.position)||__mzParkedCarBlocks(n,t.position,true)||')
    game = replace_once(game, 'if(blocked||__mzNeighborhoods?.blocks(nx,nz,ny,nh,d9,V9.radius))return null;',
        '''const shape={x:nx,z:nz,y:ny,heading:nh,radius:V9.radius,...Cy};
  if(__mzGardenHit(nx,nz,nh,nd,prev,throughBeds))return null;
  if(d9&&__mzOffRoadSolid(nx,nz,nh,nd))return null;
  if(blocked||__mzNeighborhoods?.blocks(nx,nz,ny,nh,d9,V9.radius)||__mzParkedCarBlocks(shape,prev,d9))return null;''')
    game = replace_once(game, '__mzBike?.reset();__mzDispatch?.cancelRaceForTravel();',
        '__mzBike?.reset([o9,s9,c9,a9]);__mzDispatch?.cancelRaceForTravel();')
    game = replace_once(game, "__mzDispatch?.restartDeliveryForTravel(arrivalReason==='rail-exit');__mzGarageReset();",
        "__mzDispatch?.restartDeliveryForTravel(arrivalReason==='rail-exit');__mzGarageReset();__mzParkStreetCar();")
    game = replace_once(game, "let t=Xbt();if(!t&&!d9&&!f9){if(__mzUseStreet())return;if(__mzTaxi?.prompt(__mzTaxiPlayer())==='叫车')",
        "let t=Xbt(),streetCar=null;if(!t&&!d9&&!f9){if(__mzUseStreet())return;streetCar=__mzFindStreetCar();if(!streetCar&&__mzTaxi?.prompt(__mzTaxiPlayer())==='叫车')")
    game = replace_once(game, 'else{if(d9){let e=[-1,1].map(e=>[o9+e*Math.cos(c9)*1.9,s9-e*Math.sin(c9)*1.9])',
        'else{if(d9){if(__mzStreetCar&&Math.abs(u9)>1.3){__mzGame.showToast(\'停车后再下车\');return;}let e=[-1,1].map(e=>[o9+e*Math.cos(c9)*1.9,s9-e*Math.sin(c9)*1.9])')
    game = replace_once(game, "[o9,s9]=e,d9=!1}else{if(Math.hypot(o9-F9.position.x,s9-F9.position.z)>5)",
        "__mzParkStreetCar();[o9,s9]=e,d9=!1}else{if(streetCar&&!__mzSelectStreetCar(streetCar))return;if(Math.hypot(o9-F9.position.x,s9-F9.position.z)>5)")
    game = replace_once(game, '__mzBike.electric?`配送骑行 · `:`骑行 · `',
        '__mzBike.courier?`配送骑行 · `:__mzBike.electric?`电动车骑行 · `:`骑行 · `')
    game = replace_once(game, '||__mzBikeUse()||__mzBike.riding||',
        '||__mzBike.riding&&__mzBikeUse()||__mzBike.riding||')
    game = replace_once(game, "if(__mzUseStreet())return;streetCar=__mzFindStreetCar();if(!streetCar&&__mzTaxi?.prompt(__mzTaxiPlayer())==='叫车')",
        """const choices=__mzStreetChoices();
        const choice=__mzShownAction?choices.find(c=>c.key===__mzShownAction):choices[0];
        if(__mzShownAction&&!choice){__mzGame.showToast('目标已离开，请重新选择');return;}
        if(choice?.bike){__mzBikeUse(choice.bike);return;}
        if(choice?.street){__mzUseStreet(choice.street);return;}
        streetCar=choice?.car;
        if(!choice&&__mzTaxi?.prompt(__mzTaxiPlayer())==='叫车')""")
    game = replace_once(game,"{__mzTaxi.open();return;}}if(t)E9", """{__mzTaxi.open();return;}
        if(!choice){__mzGame.showToast('靠近车辆或入口再互动');return;}}
      if(t)E9""")
    game = replace_once(game,'function O9(arrivalReason){', 'function O9(arrivalReason){__mzShownAction=__mzChosenAction=null;')
    game = replace_once(game,'H(`ride`).textContent!==i&&(H(`ride`).textContent=i),Bbt(n)', 'Bbt(n)')
    game = replace_once(game, '  if(__mzDispatch?.active||__mzTaxi?.active||e.target instanceof HTMLSelectElement)return;',
        '''  if(__mzDispatch?.active||__mzTaxi?.active||e.target instanceof HTMLSelectElement)return;
  if(e.code==='Tab'&&!e.repeat&&!H('menu-dock').classList.contains('open')&&!H('map-dock').classList.contains('open')&&__mzCycleStreetChoice()){
    e.preventDefault();return;
  }''')
    game = replace_once(game, 'let r=e.getContext(`2d`),i=n.getContext(`2d`),a=(e,t,n,i,a)=>',
        'let r=e.getContext(`2d`,{willReadFrequently:true}),i=n.getContext(`2d`,{willReadFrequently:true}),a=(e,t,n,i,a)=>')
    # Shangze Mingzhu A: keep both independent roof ranges and flight meshes.
    # Only suppress the caps when the existing upper glass is distance-culled.
    game = replace_once(game, 'i.set(d,[323,220]),t(Yv($v),119.13',
        'shangzeUpper=d,i.set(d,[323,220]),t(Yv($v),119.13')
    game = replace_once(game, 'function F7(e){P7.add(e)', '''let shangzeUpper;
const shangzeCaps=[];
function syncShangzeCaps(){
  if(shangzeUpper?.visible===false)for(const cap of shangzeCaps)cap.visible=false;
}
function F7(e){e.userData.surveyMesh=true;P7.add(e)''')
    game = replace_once(game, 'F7(a),r.forEach(e=>e.dispose())', '''if(t==='shangze-mingzhu-roof:11777969'||t==='shangze-mingzhu-roof:9739679')shangzeCaps.push(a);
        F7(a),r.forEach(e=>e.dispose())''')
    game = replace_once(game, 'for(let e of N7)xbt(e,viewX,viewZ,overview);',
        'for(let e of N7)xbt(e,viewX,viewZ,overview);\n    syncShangzeCaps();')
    # Separate registration from visual work. Triangles used as collision
    # shapes (holes, solid roofs) and water shaders stay on the startup path.
    game = replace_once(game, 'l=style;R(i,e,a),t-n>.5&&J7.set(e,t);', '''
      R(i,e,a);if(t-n>.5)J7.set(e,t);
      if(surveyPhase<2&&e.length>=4&&!a.length&&!c&&i!=='lake-water'&&
         __mzSurvey.defer(e,arguments,surveyPhase))return;
      surveyPolygon(...arguments);
    }
    function surveyPolygon(e,t,n,r,i,a=[],o=0,s=false,c=false,l=0,u=0,d,f,p,style=l,skyline=false){
      l=style;''')
    game = replace_once(game, 'async function hxt(){', '''let surveyPhase=0;
const surveyDraw=[];
const __mzSurvey=surveyStream(e9[H('place').value]??e9.mall??[0,0],(rows,phase)=>{
  const first=N7.length;
  for(const args of rows)surveyPolygon(...args);
  for(const row of q7.values())surveyDraw[phase](row);
  q7.clear();
  Sbt();
  for(let i=first;i<N7.length;i++)xbt(N7[i]);
  syncShangzeCaps();
});
async function hxt(){''')
    game = replace_once(game, 'function $bt(e,t,n){', 'async function $bt(e,t,n){')
    game = replace_once(game, ',$bt(f,e.features.find(', ";__mzLoadPct(61,'正在布置楼宇与沿街店铺…');await nextWorldTask();await $bt(f,e.features.find(")
    game = replace_once(game, 'for(let r of e){if(bX.has(r.id)', 'let buildings=0;for(let r of e){if(++buildings%600===0)await nextWorldTask();if(bX.has(r.id)')
    for header, variables, name in (
        ('await nextWorldTask();let tileCount=0;for(let[n,r,t]of q7.values()){if(++tileCount%192===0)await nextWorldTask();', 'n,r,t', 'surveyFaces'),
        ('for(let[t,n,e]of q7.values()){', 't,n,e', 'surveyBuildings'),
    ):
        first = game.index(header)
        last = game.index('}q7.clear()', first)
        draw = game[first+len(header):last]
        game = game[:first] + f'''function {name}([{variables}]){{{draw}}}
  surveyDraw[surveyPhase++]={name};
  let tiles=0;
  for(const row of q7.values()){{if(++tiles%128===0)await nextWorldTask();{name}(row);}}
  q7.clear()''' + game[last+len('}q7.clear()'):]
    game = replace_once(game,'await Qbt(p,','__mzFill=installInfill(__mzTHREE,U,e.infill,K,X,__mzSurvey);await Qbt(p,')
    game = replace_once(game, 'const renderScale=createRenderScale($9,v7);', '''const renderScale=createRenderScale($9,v7);
    if(renderScale.software||__mzEconomy)v7.shadowMap.enabled=false;''')
    game = replace_once(game, 'H(`quality`).onclick=()=>{', """let __mzEconomy=false;
    try{__mzEconomy=localStorage.getItem('mz-render-economy')==='1';}catch{}
    const __mzEcoButton=H('eco-quality');
    function __mzRefreshEconomy(){
      __mzEcoButton.setAttribute('aria-pressed',String(__mzEconomy));
      __mzEcoButton.textContent=__mzEconomy?'省资源 · 开':'省资源 · 关';
      try{localStorage.setItem('mz-render-economy',__mzEconomy?'1':'0');}catch{}
    }
    __mzEcoButton.setAttribute('aria-pressed',String(__mzEconomy));
    __mzEcoButton.textContent=__mzEconomy?'省资源 · 开':'省资源 · 关';
    __mzEcoButton.onclick=()=>{
      if(!x7){H('quality').click();__mzEconomy=true;}
      else __mzEconomy=!__mzEconomy;
      __mzRefreshEconomy();
      v7.shadowMap.enabled=!__mzEconomy&&!renderScale.software;
      if(!v7.shadowMap.enabled){y7.shadow.map?.dispose();y7.shadow.map=null;}
      v7.shadowMap.needsUpdate=true;$9();K9=Infinity;__mzSyncFog();
    };
    H(`quality`).onclick=()=>{""")
    game = replace_once(game, 'x7=!x7,rae(x7)', """x7=!x7;
      if(!x7&&__mzEconomy){__mzEconomy=false;__mzRefreshEconomy();}
      v7.shadowMap.enabled=!x7||(!__mzEconomy&&!renderScale.software);rae(x7)""")
    game = replace_once(game, '__mzLoadPct(92,`正在初始化街区光影…`),', '''__mzLoadPct(92,`正在初始化街区光影…`);await nextWorldTask();''')
    game = replace_once(game, 'rae(x7),v7.extensions.has(', '''rae(x7);__mzLoadPct(96,'正在准备街景材质…');await nextWorldTask();v7.extensions.has(''')
    game = replace_once(game, '__mzLoadPct(100,`欢迎来到明珠广场`)', '__mzLoadPct(99,`正在绘制首帧…`)')
    game = replace_once(game, 'setTimeout(()=>document.getElementById(`loading-screen`)?.classList.add(`done`),120),requestAnimationFrame(q9)',
        '''requestAnimationFrame(q9);
      requestAnimationFrame(()=>{__mzLoadPct(100,'欢迎来到明珠广场');H('loading-screen').classList.add('done');})''')
    game = replace_once(game, '[o9,s9,c9]=t,a9=t[3]??0,Q=e===',
        '[o9,s9,c9]=t;if(h9)__mzSurvey.arrive(o9,s9);a9=t[3]??0,Q=e===')
    game = replace_once(game, '  let r=Ubt(),i=Wbt()?', '  __mzSurvey.update(o9,s9,c9,u9,f9,__mzEconomy&&!__mzPhotoRender);\n  let r=Ubt(),i=Wbt()?')
    # Name the door actually selected by the existing ground threshold.
    # Roof access has its own action and does not enter the ground floor.
    game = replace_once(game, "r?`进正大广场 F`:",
        "r?`进正大广场 · ${['一','二','三'][r.number-1]}号门（${W5[0]}） F`:")
    game = replace_once(game, 'let e=H(`place`).value;if(e===\'olympicHallInside\')',
        'let e=H(`place`).value;__mzPlaces?.visited(e);if(e===\'olympicHallInside\')')
    game = replace_once(game, 'k9.arc(98+(o9-cityMapCentreX)*cityMapScale,98+(s9-cityMapCentreZ)*cityMapScale,3,0,7),k9.fill())',
        'k9.arc(98+(o9-cityMapCentreX)*cityMapScale,98+(s9-cityMapCentreZ)*cityMapScale,3,0,7),k9.fill());\n    if(!t)__mzDrawMapAccess(M9&&!N9.disabled);')
    game = replace_once(game, 'm9=new Set,h9=', 'm9=new WalkKeys,h9=')
    game = replace_once(game, 'Number(m9.has(`KeyW`)||m9.has(`ArrowUp`))-Number(m9.has(`KeyS`)||m9.has(`ArrowDown`))',
        "m9.axis('KeyW','KeyS',m9.forward,'ArrowUp','ArrowDown')")
    for quote in ("'", "`"):
        steering = "Number(m9.has('KeyA')||m9.has('ArrowLeft'))-Number(m9.has('KeyD')||m9.has('ArrowRight'))".replace("'",quote)
        game = replace_once(game, steering, "m9.axis('KeyA','KeyD',m9.left,'ArrowLeft','ArrowRight')")
    game = replace_once(game, 'let strafe=Number(m9.has(`KeyA`))-Number(m9.has(`KeyD`));', "let strafe=m9.axis('KeyA','KeyD',m9.left);")
    game = replace_once(game, 'targetSpd=inLen>0?(shiftOn?6.15:2.52):0', 'targetSpd=inLen>0?Math.min(1,inLen)*(shiftOn?6.15:2.52)*__mzFootPace(o9,s9):0')
    game = replace_once(game, 'braking?0:o>0?cruise:0', 'braking?0:o>0?cruise*o:0')
    game = replace_once(game, 'function __mzLoadPct(pct, msg) {', """function __mzLoadPct(pct, msg) {
      H('load-pct').textContent=pct+'%';""")
    game = replace_once(game, "  if(e.code==='Tab'&&!e.repeat", """  if(e.isComposing||e.target instanceof HTMLInputElement||e.target.isContentEditable)return;
  if(h9&&e.code==='KeyL'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!__mzJournal.active&&!__mzGame.photoMode&&!document.querySelector('dialog[open]')){
    e.preventDefault();__mzDriveMap.show();return;
  }
  if(h9&&e.code==='Slash'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!__mzJournal.active&&!__mzGame.photoMode&&!document.querySelector('dialog[open]')){
    e.preventDefault();
    if(!H('menu-dock').classList.contains('open'))H('menu-toggle').click();
    H('place-search').focus();H('place-search').select();return;
  }
  if(e.code==='Tab'&&!e.shiftKey&&!__mzJournal?.active&&!__mzGame?.photoMode&&!document.querySelector('dialog[open]')&&!e.repeat""")
    game = replace_once(game, "for(let[n,r,roadName,o,s,l,u]of e.map(cct)){",
        """let roadRows=0;
      __mzLoadPct(56,'正在铺设道路与桥梁…');await nextWorldTask();
      for(let[n,r,roadName,o,s,l,u]of e.map(cct)){
        if(++roadRows%450===0)await nextWorldTask();""")
    game = replace_once(game, 'if(e-G9>=(movedMap?65:220)){', "if(H('map-dock').classList.contains('open')&&e-G9>=(movedMap?65:220)){")
    game = replace_once(game, 'let e=(overview?2600:x7?520:960)+6;', """const low=__mzLowDetail();
    let e=(overview?2600:low?335:x7?520:960)+6;""")
    game = replace_once(game,'let smallLim=overview?1400:x7?240:440,bigLim=overview?2600:x7?520:920;',
        'let smallLim=overview?1400:low?160:x7?240:440,bigLim=overview?2600:low?365:x7?520:920;')
    game = replace_once(game, 'if(fullResolution!==__mzPhotoRender){__mzPhotoRender=fullResolution;', 'if(fullResolution!==__mzPhotoRender){K9=Infinity;__mzPhotoRender=fullResolution;')
    game = replace_once(game,'let a=J9.findIndex(t=>t.key===e);',"""__mzSyncCamBtn();
        let a=J9.findIndex(t=>t.key===e);""")
    game = replace_span(game,'function __mzClampCam(', 'H(`camMode`)&&(H(`camMode`).onclick=',
        read_source('street-camera.js') + '\n')
    # Keep junction reservations for NPC traffic only. The player collides
    # with physical cars, never with an entire occupied intersection.
    game = replace_span(game,'blocksVehicle(e,t){let n=t?this.junctionAt(e)', 'blocksWalker(e){', '''blocksVehicle(e,t){
      return this.wasNear.some(actor=>actor.position&&!actor.taken&&__mzVehicleHits(actor.position,e,t));
    }''')
    game = replace_once(game,'function O9(arrivalReason){','function O9(arrivalReason){__mzStopAuto();')
    game = replace_once(game,'function gxt(){if(!h9','function gxt(){__mzStopAuto();if(!h9')
    game = replace_once(game,'const streetPlayer=__mzDispatchPlayer();','''if(__mzLeg)__mzLegFrame(t);
  const streetPlayer=__mzDispatchPlayer();
  const travel=__mzAutoFrame(streetPlayer,t);''')
    game = replace_once(game,'if(__mzTaxi.aboard){u9=0;__mzSteer=0;}else if(__mzBike.riding){','''if(travel){
    braking=travel.speed<u9-.1;u9=travel.speed;moveMag=u9;
    c9=travel.heading;steerIn=travel.steer;
    __mzSteer=It.damp(__mzSteer,steerIn,9,t);
    vx=Math.sin(c9)*u9;vz=Math.cos(c9)*u9;
    c=o9+vx*t;l=s9+vz*t;
    // Keep the viewing offset relative to the route through every turn.
    if(!d9&&!__mzBike.riding)__mzWalkYaw=__mzWrap(c9+l9);
  }else if(__mzTaxi.aboard){u9=0;__mzSteer=0;}else if(__mzBike.riding){''')
    game = replace_once(game,'if(r&&!busDriving&&!__mzBike.riding&&moveMag>.15)','if(!travel&&r&&!busDriving&&!__mzBike.riding&&moveMag>.15)')
    game = replace_once(game,'if(u&&!d9&&!__mzBike.riding&&!f9&&Math.abs(a9)<.5','if(!travel&&u&&!d9&&!__mzBike.riding&&!f9&&Math.abs(a9)<.5')
    game = replace_once(game,'if(!cityBounds(nx,nz,V9.radius))return null;', 'if(!__mzStreetBounds(nx,nz,V9.radius))return null;')
    game = replace_once(game,'!cityBounds(c,l,V9.radius)&&(H(', '!__mzStreetBounds(c,l,V9.radius)&&(H(')
    game = replace_once(game,'__mzTraffic?.blocks(nx,nz,ny,nh,d9,V9.radius)', '__mzTraffic?.blocks(nx,nz,ny,nh,d9,V9.radius,prev)')
    game = replace_once(game,'  let nextD=__mzCanMove(c,l,c9,prevState);',"""  const fromX=o9,fromZ=s9;
  let nextD=__mzCanMove(c,l,c9,prevState);""")
    game = replace_once(game,'  carDriving&&F9.userData.roll(u9*t);',"""  __mzBlockedHint(c,l,c9,!!o&&nextD===null&&Math.hypot(o9-fromX,s9-fromZ)<.002,n);
  carDriving&&F9.userData.roll(u9*t);""")
    game = replace_once(game,'}else if(d9&&__mzFirstPerson){','}else if(d9&&(busDriving?__mzFirstPerson:__mzCabinOn)){')
    game = replace_once(game,'const forward=busDriving?2.92:.78,side=busDriving?.61:0;', '''const forward=busDriving?2.92:.09,side=busDriving?.61:.36;
    if(!busDriving)C=c9+It.clamp(__mzWrap(C-c9),-.95,1.02);''')
    game = replace_once(game,'hy=E+(preset?.viewHeight??1.57);','hy=E+(preset?.viewHeight??1.57)-(busDriving?0:.24);')
    game = replace_once(game,'hy+Math.tan(__mzCamPitch)*14-.32','hy+Math.tan(busDriving?__mzCamPitch:It.clamp(__mzCamPitch,-.31,.36))*14-.32')
    game = replace_once(game,'d9?`驾驶 · `+Math.round(Math.abs(u9)',"d9?(__mzCabinOn?'车内 · ':'车外 · ')+Math.round(Math.abs(u9)")
    game = replace_once(game,"__mzPlaces?.visited(e);if(e==='olympicHallInside')",'''__mzPlaces?.visited(e);
  if(e==='greenParty'||e==='greenHome'){
    const shop=e==='greenParty';
    H('place').value=shop?'mallGateOne':'runyuanBlock3';O9('door');
    if(shop){b9(0);v9.toyEntry();}
    else{__mzUseStreet({residence:runyuanEntry});S9.enter201(__mzGame.showToast);}
    H('place').value=e;__mzPlaces.visited(e);return;
  }
  if(e==='olympicHallInside')''')
    # Keep passenger controls independent of the driver's ownership and controls.
    game = replace_once(game,'function gxt(){__mzStopAuto();','function gxt(){__mzStopAuto();if(__mzHitch){__mzExitNPC();return;}')
    game = replace_once(game,'function O9(arrivalReason){__mzStopAuto();','function O9(arrivalReason){__mzHailing=false;if(__mzHitch)__mzExitNPC();__mzStopAuto();')
    game = replace_once(game,'if(choice?.bike){','if(choice?.hitch){__mzBoardNPC(choice.hitch);return;}if(choice?.bike){')
    game = replace_once(game,'if(__mzJournal?.active)return;', '''if(__mzJournal?.active)return;
  if(C9&&S9?.quick&&!e.repeat&&/^Digit[123]$/.test(e.code)){__mzAirportQuick(['lounge','passenger','pilot'][Number(e.code.slice(-1))-1]);return;}
  if(!C9&&!e.repeat&&e.code==='KeyG'&&!e.ctrlKey&&!e.metaKey&&!e.altKey){__mzToggleHail();return;}''')
    game = replace_once(game,'aboardTaxi:__mzTaxi.aboard,','aboardTaxi:__mzTaxi.aboard||!!__mzHitch,')
    game = replace_once(game,'d9||__mzTaxi.aboard?void 0:', 'd9||__mzTaxi.aboard||__mzHitch?void 0:')
    game = replace_once(game,'if(__mzTaxi.aboard){u9=0;__mzSteer=0;}', 'if(__mzTaxi.aboard||__mzHitch){u9=0;__mzSteer=0;}')
    game = replace_once(game,'__mzDrawNearbyCars(t,n,lampsOn);','__mzDrawNearbyCars(t,n,lampsOn);__mzFollowNPC();')
    game = replace_once(game,'let D=busDriving?', '''let D=__mzHitch?'搭乘'+__mzHitch.name+' · '+Math.round(__mzHitch.speed*3.6)+' km/h':busDriving?''')
    game = replace_once(game,'}else if(!d9&&b){','}else if(__mzHitch&&__mzFirstPerson){__mzPassengerCamera(E);}else if(!d9&&b){')
    game = replace_once(game,'for(let e of this.wasNear)e.position=void 0;this.wasNear=[],this.latestTime=NaN', '''for(let e of this.wasNear)if(e!==__mzHitch?.actor)e.position=void 0;this.wasNear=this.wasNear.filter(e=>e.position),this.latestTime=NaN''')
    game = replace_once(game,'z9.update(n,t,o9,s9,f9?', "impacts.reset('position');__mzRouteTraffic();z9.update(n,t,o9,s9,f9?")
    game = replace_once(game,'for(let n of this.actors){if(n.taken)continue;', '''for(let n of this.actors){if(n.taken)continue;
      if(!n.position&&n.baseSample){n.sample=n.baseSample;delete n.baseSample;delete n.roam;}''')
    game = replace_once(game,'let r=n.sample(e),i=n.position;if(!s(r,12)&&!i)continue;', 'let i=n.position;if(!i){n.passing=null;if(!s(n.sample(e),12))continue;}')
    game = replace_once(game,'y:this.elevation(t.x,t.z)+.095','y:(t.bridge?__mzTaxiMap.height(t.x,t.z,true):this.elevation(t.x,t.z))+.095')
    game = replace_once(game,'const hired=__mzTaxi.aboard?__mzTaxi.trip:null;', 'const hired=__mzTaxi.aboard?__mzTaxi.trip:__mzHitch?.openSeat?null:__mzHitch;')
    game = replace_once(game,'__mzBlockedHint(c,l,c9,!!o&&','__mzBlockedHint(c,l,c9,!__mzHitch&&!!o&&')
    game = replace_span(game,'function Xbt(){','function D9(e){','function Xbt(){return __mzMetroDoor()}')
    game = replace_once(game,'function O9(arrivalReason){__mzHailing=false;', 'function O9(arrivalReason){__mzStopLift();__mzHailing=false;')
    game = replace_once(game,"if(e==='greenParty'||e==='greenHome'){", '''if(e==='airportHall'){
    H('place').value='airportT2';O9('door');
    __mzUseStreet(__mzDoorAction(__mzLuogang.airfield.entry[2]));__mzAirportQuick('atrium');H('place').value=e;return;
  }
  if(e==='greenParty'||e==='greenHome'){''')
    game = replace_once(game,'if(!h9||__mzBusDriver?.use(__mzDispatchPlayer())', '''if(__mzLiftRide){__mzFinishLift();m9.clear();return;}
  if(E9?.active&&E9.atLift){
    const entry=__mzStations.byKey.get(E9.atLift);
    if(entry){__mzLeaveMetro(entry.key);return;}
  }
  if(h9&&__mzAccessOnFoot()){
    const entry=__mzMetroDoor();
    if(entry){__mzEnterMetro(entry);return;}
    if(__mzAtTerminal()){__mzOpenTerminal();return;}
  }
  if(!h9||__mzBusDriver?.use(__mzDispatchPlayer())''')
    game=replace_once(game,"if(E9?.active){let e=E9.interact();e&&(H(`place`).value=e===`metroD1`?`metro`:e,O9('rail-exit'));return}","""if(E9?.active){let e=E9.interact();if(e)__mzLeaveMetro(metroGroundExit(E9.station,e,E9.usesEntryDefaultExit));return}""")
    game=replace_once(game,'ue=t,de=se()[t].surface,We()', 'ue=t,viaLift=false,groundExit=de=se()[t].surface,entryDefaultExit=false,We()')
    game = replace_once(game,'return{get active(){return Ge},trip,enter(e,t,n=7){',"""let groundExit=null,viaLift=false,entryDefaultExit=false;
  return{get active(){return Ge},get usesEntryDefaultExit(){return entryDefaultExit},trip,
    get station(){
      if(!Ge)return null;
      const state={line:ae,index:ue,name:se()[ue].name,aboard:!!ye,direction:ye?.direction,exit:groundExit,viaLift};
      const walked=Le()?.key;
      const effective=metroGroundExit(state,walked,entryDefaultExit);
      return {...state,exitApproach:walked==='metroB'&&effective===walked&&effective!==groundExit&&entryDefaultExit?effective:null};
    },
    syncTransferSign(){if(Ge&&!ye)paintTransferSign(false);},
    chooseExit(key,lift=false){
      if(!Ge||ye||__mzStations.byKey.get(key)?.name!==se()[ue].name)return false;
      groundExit=de=key;viaLift=lift;entryDefaultExit=false;return true;
    },
    fromLift(lift){
      viaLift=lift;groundExit=de;
      entryDefaultExit=!lift;
      pe=Ne()?-68:-25.6;he=0;me=Ne()?5:kb;ge=Math.PI/2;ve=_e=0;
    },
    get atLift(){
      if(!groundExit||!Ge||ye||__mzStations.byKey.get(groundExit)?.name!==se()[ue].name)return null;
      return Math.abs(me-(Ne()?5:kb))<.25&&Math.hypot(pe-(Ne()?-68:-25.6),he)<1.65?groundExit:null;
    },
    enter(e,t,n=7){groundExit=null;viaLift=false;entryDefaultExit=false;""")
    game = replace_once(game,'let{mode:n,status:r,button:i}=E9.frame(v7,_7.aspect,m9,t,p9);',"""let{mode:n,status:r,button:i}=E9.frame(v7,_7.aspect,m9,t,p9);
    if(E9.atLift){
      const door=__mzStations.byKey.get(E9.atLift);
      i='出站 · '+door.label+' '+(E9.station.viaLift?'直梯':'扶梯')+' F';r='向前去站台 · 回到这里可出站';
    }else if(i==='返回地面 F'&&E9.station.exitApproach){
      const door=__mzStations.byKey.get(E9.station.exitApproach);
      if(door){i='从 '+door.label+' 口出站 F';r=E9.station.name+' · '+door.label+' 口 · 返回地面';}
    }""")
    game = replace_once(game,'vxt=e;__mzMedia.art.clock.value=n;',"""vxt=e;
  __mzStations?.controls?.update(!!__mzLiftRide);
  if(__mzLiftRide&&__mzLiftFrame(e,t)){
    if(__mzLiftRide.arrival){
      if(E9?.active)E9.frame(v7,_7.aspect,new Set(),0,p9);
      else v7.render(U,_7);
    }
    requestAnimationFrame(q9);return;
  }
  __mzMedia.art.clock.value=n;""")
    game = replace_once(game,'  carDriving&&F9.userData.roll(u9*t);','''  if(!travel&&moveMag>.1&&__mzWalkIn(fromX,fromZ)){requestAnimationFrame(q9);return;}
  if(F9.userData.wearUniform)F9.userData.wearUniform.value=(__mzDispatch?.state?.wear??0)*.01;
  carDriving&&F9.userData.roll(u9*t);''')
    game = replace_once(game,'function _xt(){if(__mzTaxi?.aboard', 'function _xt(){if(__mzHitch||__mzTaxi?.aboard')
    # The city uses metres. Use travelled distance for the instruments, including wall slides.
    game=replace_once(game,"o*maxFwd*(busDriving?1:__mzDispatch.performance)","o*(busDriving?maxFwd:200/3.6)")
    game=replace_once(game,"u9=It.damp(u9,targetV,accelLambda,t);", """if(!busDriving&&o>0&&!braking){
      const grip=propulsion(F9.userData.profile,u9,atmosphere.wet.value);
      const accel=grip*(shiftOn?9.8:7.4)*(maxFwd/(shiftOn?26:20))*__mzDispatch.performance;
      u9=Math.min(targetV>u9?targetV:It.damp(u9,targetV,2.6,t),u9+t*accel*(1-.38*Math.max(0,u9)/(200/3.6)));
    }else u9=It.damp(u9,targetV,accelLambda*(busDriving?1:(1-.26*atmosphere.wet.value)*(o===0&&!braking?(F9.userData.profile?.regen??1):1)),t);
    if(!busDriving&&Math.abs(u9)>.5&&!braking)u9=It.clamp(u9+9.81*Math.sin(F9.rotation.x)*t,-12,200/3.6);""")
    game=replace_once(game,"F9.userData.roadLamps(n,lampsOn,carDriving","F9.userData.roadLamps(n,lampsOn||!!__mzRadio?.high,carDriving")
    game=replace_once(game,"F9.userData.lowBeam(carDriving&&lampsOn&&!f9)","F9.userData.lowBeam(carDriving&&(lampsOn||!!__mzRadio?.high)&&!f9)")
    game=replace_once(game,"    c9=__mzWrap(c9+yawRate*t);\n    vx=Math.sin(c9)*u9;vz=Math.cos(c9)*u9;","""    if(!busDriving&&absV>10){
      const traction=(15-4*atmosphere.wet.value)/absV;
      yawRate=It.clamp(yawRate,-traction,traction);
    }
    if(carDriving){
      const response=__mzChassis.advance(__mzGroundUnderCar(o9,s9,c9,a9),o9,s9,u9,yawRate,atmosphere.wet.value,t,!__mzAuto?.active);
      u9=response.velocity;yawRate=response.yaw;absV=Math.abs(u9);
    }
    c9=__mzWrap(c9+yawRate*t);
    const courseYaw=c9+(carDriving?__mzChassis.slip:0);
    vx=Math.sin(courseYaw)*u9;vz=Math.cos(courseYaw)*u9;""")
    game=replace_once(game,'  if(travel){\n    braking=travel.speed', '''  if(!carDriving)__mzChassis.reset();
  else if(travel)__mzChassis.advance(__mzGroundUnderCar(o9,s9,c9,a9),o9,s9,travel.speed,0,atmosphere.wet.value,t,false);
  if(travel){
    braking=travel.speed''')
    for call in ['c,l,c9','c,s9,hTry','o9,l,hTry']:
        game=replace_once(game,'__mzCanMove('+call+',prevState)','__mzCheckDriveStep('+call+',prevState)')
    game=replace_once(game,"  carDriving&&F9.userData.roll(u9*t);","""  __mzActualSpeed=carDriving&&t>0?(u9<0?-1:1)*Math.hypot(o9-fromX,s9-fromZ)/t:u9;
  if(carDriving){
    __mzChassis.travel(Math.abs(__mzActualSpeed)*t,t);
    F9.userData.roll(__mzActualSpeed*t);
  }""")
    game=replace_once(game,'y+gradePitch,7,t','y+gradePitch+__mzChassis.pitch,7,t')
    game=replace_once(game,'-__mzSteer*Math.min(g,18)*.0032:0,8,t','-__mzSteer*Math.min(g,18)*.0032+__mzChassis.roll:0,8,t')
    game=replace_once(game,"camYaw:C,driving:d9,speed:u9,steer:__mzSteer","camYaw:C,driving:d9,speed:__mzActualSpeed,steer:__mzSteer")
    game=replace_once(game,"(__mzCabinOn?'车内 · ':'车外 · ')+Math.round(Math.abs(u9)", "(__mzCabinOn?'车内 · ':'车外 · ')+Math.round(Math.abs(__mzActualSpeed)")
    game=replace_once(game,'__mzCheckDriveStep(c,l,c9,prevState)','__mzCheckDriveStep(c,l,c9,prevState,carDriving&&!__mzAuto?.active&&Math.abs(u9)>.14)')
    game=replace_once(game,'const impactSpeed=Math.abs(u9);','const impactSpeed=Math.abs(u9);if(carDriving&&!__mzAuto?.active)impacts.feedback(impactSpeed,__mzAudio);')
    # Broad phase and walkers see both oriented bodies, also during trial moves.
    game=replace_once(game,'function Dy(e,t,n=0){', '''function Dy(e,t,n=0){
      return __mzBodyHits(e,t,n)||!!(e.trailer&&__mzBodyHits(e.trailer,t,n));
    }function __mzBodyHits(e,t,n=0){
      if(t.trailer&&__mzBodyHits(e,t.trailer,n))return true;''')
    game=replace_once(game,'function Oy(e,t,n=0){', '''function Oy(e,t,n=0){
      if(e.trailer&&Oy(e.trailer,t,n))return true;''')
    game=replace_once(game,'let t=n.sample(e);return{...t,...n.size,y:', 'let t=n.sample(e);const body={...t,...n.size,y:')
    game=replace_once(game,'this.elevation(t.x,t.z))+.095}};if(i){let e=Dy', '''this.elevation(t.x,t.z))+.095};
      return n.profile?.trailer?haulPose(body,i,n.profile.trailer):body};
      if(i){let e=Dy''')
    game=replace_once(game,'e.rotation.y=i.heading,e.position.set(i.x,i.y,i.z)', '''e.rotation.y=i.heading,e.position.set(i.x,i.y,i.z);
    if(e.userData.articulate){
      e.rotation.x=0;e.userData.articulate(i);
      if(i.trailer)i.trailer.speed=i.speed;
    }''')
    game=replace_once(game,'let carDetailLimit=', '''for(const actor of z9.wasNear)impacts.vehicle(actor,'position');
  let carDetailLimit=''')
    game=replace_once(game,'w7.position.copy(_7.position),P9.userData.face','impacts.walkers.length=0;if(carDriving&&!f9){impacts.shake(_7);_7.position.y+=__mzChassis.bob*(__mzCabinOn?.72:.42);}w7.position.copy(_7.position),P9.userData.face')
    game=replace_once(game,'  O.textContent!==D&&(O.textContent=D);',"""  if(carDriving&&!f9&&__mzChassis.surface.label)D+=' · '+__mzChassis.surface.label;
  O.textContent!==D&&(O.textContent=D);""")
    # One controller handles keyboard and touch, including scenes with their own camera.
    game=replace_span(game,'function __mzSyncCamBtn(){','let __mzLakeVisibility=0',read_source('player-view.js'))
    game=replace_once(game,'if(!e.repeat&&e.code===`KeyV`)__mzToggleCam();','')
    game=replace_once(game,'if(S9?.shopping)return;',"""if(e.code==='KeyV'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.isComposing&&
    !e.target.closest?.('input,textarea,[contenteditable=true]')&&!document.querySelector('dialog[open]')){
    e.preventDefault();if(!e.repeat)__mzToggleCam();return;
  }
  if(S9?.shopping)return;""")
    game=replace_once(game,'__mzU.time.value=n;', '__mzU.time.value=n;__mzSyncCamBtn();')
    game=replace_once(game,'let b=g9||__mzFirstPerson||a9<-5.8&&gu(o9,s9)||Math.abs(a9)<.66&&ec(o9,s9);','let b=__mzStreetFirst();')
    game=replace_once(game,'t.position.set(C,T,w),t.lookAt(C+Math.sin(S)', 't.userData.eyeHeight=seatEye,t.userData.seated=!!passengerSeat,t.position.set(C,T,w),t.lookAt(C+Math.sin(S)')
    # Body movement uses the same broad phase as camera ball queries. A
    # cuboid has no radius and the height of a capsule includes its shaft.
    game=replace_once(game,'intersectionWithShape({x:e,y:t,z:n},r,i){let a=i.radius+jH',
        'intersectionWithShape({x:e,y:t,z:n},r,i,previous){let a=shapeReach(i)+jH')
    game=replace_once(game,'&&s.intersectsShape(i,o,r))return s',
        '&&s.intersectsShape(i,o,r)&&!retreating(s,i,o,r,previous))return s')
    game=replace_once(game,'!__mzBus?.aboard&&__mzBus?.blocks(nx,nz,d9?1.2:.35,ny)','__mzBusBlocksPlayer(nx,nz,ny,nh,prev)')
    game=replace_once(game,'__mzTraffic?.blocks(nx,nz,ny,nh,d9,V9.radius,prev)','__mzTraffic?.blocks(nx,nz,ny,nh,d9,V9.radius,prev,Cy)')
    game=replace_once(game,'__mzNeighborhoods?.blocks(nx,nz,ny,nh,d9,V9.radius)','__mzNeighborhoods?.blocks(nx,nz,ny,nh,d9,V9.radius,Cy)')
    game=replace_once(game,'const trafficObstacles=[','if(d9)Object.assign(trafficObserver,__mzBusDriver.active?{halfWidth:__mzBus.lines[0].bus.halfWidth,halfLength:__mzBus.lines[0].bus.halfLength}:Cy);\n  const trafficObstacles=[')
    game=replace_once(game,'__mzGateBlocks(nx,nz,d9)','__mzGateBlocks(nx,nz,d9,nh,__mzPlayerBody())')
    game=replace_once(game,'__mzSiteBlocked(nx,nz,nd,d9)','__mzSiteBlocked(nx,nz,nd,d9,__mzPlayerBody(),nh,prev)')
    game=replace_once(game,'if(B9.intersectionWithShape({x:nx,y:nd+1,z:nz},{x:0,y:0,z:0,w:1},V9))return null;',
        'if(__mzBodyHit(nx,nz,nd,nh,__mzPlayerBody(),prev))return null;')
    game=replace_once(game,'if(d9&&c9!==a&&__mzCanMove(o9,s9,a,prevState)!==null)c9=a;',
        'if(d9||__mzBike.riding)c9=a;')
    game=replace_once(game,'let tryHeadings=d9&&c9!==a?[c9,a]:[c9];',
        'let tryHeadings=(d9||__mzBike.riding)&&c9!==a?[c9,a]:[c9];')
    game=replace_once(game,'if(dX!==null){o9=c,','if(dX!==null&&Math.abs(c-o9)>1e-7){o9=c,')
    game=replace_once(game,'if(dZ!==null){s9=l,','if(dZ!==null&&Math.abs(l-s9)>1e-7){s9=l,')
    game=replace_span(game,'let e=[-1,1].map(e=>[o9+e*Math.cos(c9)*1.9,','if(!e){H(`status`).textContent=`两侧有障碍',
        'let e=__mzExitCarPoint();')
    game=replace_once(game,'body.pose(advanceGait(group.userData.mzMotion,time,x,z,moving?1:0,group.scale.y*body.stride));',
        """const gait=advanceGait(group.userData.mzMotion,time,x,z,moving?1:0,group.scale.y*body.stride);
      if(role==='player'&&group===P9&&group.visible&&gait.walk>.02&&__mzTightStride(x,z,yaw))gait.walk=Math.min(gait.walk,.42);
      body.pose(gait);""")
    # Keep the surveyed poses, street paving and surrounding blocks. The
    # metro kit now owns all street shells, signs and matching colliders.
    game = replace_span(game, 'function IZ(e,t,n,r,i,a,o,s,c=7){', 'var LZ=FZ(',
        'function IZ(e,t,n,r){for(const {plinth:p} of e)r(p,.11,.11,12170922,n+"-metro-plinth",[],0,true)}')
    game = replace_span(game, 'let _=(e,n,r,a,o,s,c)=>{let[l,d]=m(e,n);t(l,r+g-i(l,d)', 'function FZ(e)', '}}')
    game = replace_span(game, 'let{at:a,size:[o,s],point:[c,l],plinth:u}=g$', 'var _$=(e,t,n,r)',
        'e(g$.plinth,.115,.115,11776422,"hospital-entry-base",[],0,true)}')
    game = replace_span(game, 'let d=new Map;function f(e,t,n,r,i,a,s){let c=d.get(s)', 'for(let[e,a,o,s,c]of[[`A`,757,209,822,241]', '')
    game = replace_span(game, 't(l,.24,u,d-.8,.08,p-.55,10067609)', 'r[`metro`+e]=', '')
    game = replace_span(game, 'for(let[e,t]of d){let n=e===11975349?', 'r.metro=r.metroD1;', '')
    # Sam's north square: 2026-03-13 dated orthophoto confirms central
    # pale hardscape. Keep both beds, every existing surface and all access.
    game = replace_once(game,'[342,233],[169,235]],.157,11119265);',
        '[342,233],[169,235]],.157,12236970);')
    # Sam's photo-inspired stone steps; seat each foot on the local plaza grade.
    # Preserve the original row, stone batch and gameplay bounds.
    game = replace_once(game,
        'D=new Ci(.273,.31,.108,16);for(let e=-10;e<=10;e+=2.5)T.push(E.clone().translate(o+e,.443,6.2)),T.push(D.clone().translate(o+e,.057,6.2)),r.push([a+e,222,.3,.3,.79]);',
        '''D=new pa([[.31,.132],[.31,.205],[.265,.205],[.244,.255],[.17,.255]].map(p=>new M(...p)),16);
for(let e=-10;e<=10;e+=2.5){
    const y=n(a+e,222)-s;
    T.push(E.clone().translate(o+e,y+.53,6.2),D.clone().translate(o+e,y,6.2));
    r.push([a+e,222,.3,.3,.79]);
}''')
    # Sam's Hefei opening photo: a subdued transom across the fixed side panes.
    # Use the existing door glass and metal batches, not the moving door geometry.
    game = replace_once(game,
        'u(o+e*5.54,2.13,.26,5.58,4.02,.23,2308680);',
        'u(o+e*5.54,1.35,.26,5.58,2.46,.23,2308680),u(o+e*5.54,3.37,.26,5.58,1.54,.23,4150368),u(o+e*5.54,2.59,.29,5.59,.066,.33,2504516);')
    game = install_view_controls(game)
    game_file = RELEASE / "game.js"
    subprocess.run(["node", "--check", "--input-type=module"], input=game, text=True, check=True)
    # Exterior branding follows the published green/blue design study; the
    # existing roof shell and surveyed plaza remain untouched.
    game = replace_once(game, 'D(`#99c654`', 'D(`#bfd650`')
    game = replace_once(game, 'D(`#1978a3`', 'D(`#279cd4`')
    game = replace_once(game, 'D(`#d3ded1`', 'D(`#c5e6ec`')
    game = replace_once(game, 'E.fillText(`活力玩家`,253,254),E.fillText(`社交盒子`,253,292)',
        'E.fillText(`城市更新`,253,254),E.fillText(`方案模拟`,253,292)')
    game = fanhua_visible_rim_tone(game)
    game = animate_mall_escalators(game)
    game = automate_mall_escalator_boarding(game)
    game = synchronize_mall_escalator_speed(game)
    game = refine_mall_upper_escalator_facade(game)
    game = expose_zhengda_upper_escalator_treads(game)
    game = refine_zhengda_escalator_hud(game)
    game_file.write_text(game)
    if node := shutil.which("node"):
        subprocess.run([node, "--check", str(game_file)], check=True)


def build_gameplay():
    game = (BASE / "gameplay.js").read_text()
    game = "import { createRain } from './rain.js';\n\n" + game[game.index("const WEATHER_ORDER"):]
    game = "import {personalCars,roofs,titles} from './fleet-art.js';\n" + game
    game = replace_once(game, 'const LANDMARK_DEFS =', "CAR_PRESETS.push(...personalCars(CAR_PRESETS));\nconst LANDMARK_DEFS =")
    game = replace_span(game, "  // -------------------------------------------------------------------------", "  // Tire Dust", """  let streetPreset=null;
  function selectStreetCar(style) {
    if(!style){
      streetPreset=null;
      applyCarPreset(carIndex);
      return;
    }
    const base=CAR_PRESETS.find(preset=>preset.id===style.model);
    streetPreset={...base,street:true,profile:style.profile,streetScale:style.scale,color:style.color,plate:style.plate,
      plateBg:style.electric?'#a9d49a':'#235795',plateFg:style.electric?'#182d27':'#fffbea',
      short:style.profile?.title??(style.model==='suv'?'街区 SUV':'街区轿车')};
    vehicle.select(streetPreset);
    const button=document.getElementById('carPreset');
    if(button)button.textContent=streetPreset.short+' · '+style.plate;
  }
  function applyCarPreset(index, notify = false) {
    if(streetPreset){
      if(notify)showToast('停好街区车辆后可切换自用座驾');
      return;
    }
    carIndex = ((index % CAR_PRESETS.length) + CAR_PRESETS.length) % CAR_PRESETS.length;
    const preset = CAR_PRESETS[carIndex];
    vehicle.select(preset);
    const button = document.getElementById('carPreset');
    if (button) button.textContent = '座驾 · ' + preset.short + ' ' + (carIndex+1) + '/' + CAR_PRESETS.length;
    persist();
    if (notify) showToast('已切换座驾', preset.name);
  }
  applyCarPreset(carIndex);

""")
    game = replace_once(game, 'get preset() { return CAR_PRESETS[carIndex]; },',
                        'get preset() { return streetPreset??CAR_PRESETS[carIndex]; },\n    selectStreetCar,')
    game = replace_span(game, "  // -------------------------------------------------------------------------", "  function setWeather", "  const updateRain = createRain(THREE, scene);\n\n")
    game = replace_span(game, "      // GPU Rain streak animation", "      // Landmark beacons", """      updateRain(frame, cfg.rain);

""")
    game = replace_span(game, "      // Update headlight cones", "      // Tire dust", "")
    game=replace_once(game,'    cycleWeather() {',"    setDaySky(key){setWeather(WEATHER_ORDER.indexOf(key),false);},\n    cycleWeather() {")
    game = game.replace("function makePlateTexture", "export function makePlateTexture")
    game = game.replace("THREE, scene, car, getGroundY", "THREE, scene, vehicle, getGroundY")
    game = game.replace("key: 'mingzhuD1Walk', desc: '欧式", "key: 'oufengWestPlaza', desc: '欧式")
    game = game.replace("    rainMesh.visible = cfg.rain;\n", "")
    game = game.replace("    togglePhotoMode,\n", "    togglePhotoMode,\n    showToast,\n")
    game = game.replace("  const DIRS = ['南', '东南', '东', '东北', '北', '西北', '西', '西南'];",
                        "  const DIRS = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];")
    game = game.replace("const norm = ((camYaw %", "const norm = (((Math.PI - camYaw) %")
    game = game.replace("Math.round(norm * 180 / Math.PI);", "Math.round(norm * 180 / Math.PI) % 360;")
    compass_start = game.index("      if (compassEl) {")
    compass_end = game.index("\n      }", compass_start) + len("\n      }")
    compass = game[compass_start:compass_end]
    game = game[:compass_start] + "      updateCompass(camYaw);" + game[compass_end:]
    # When an interior supplies a place label, restore the existing
    # compass/landmark readout whenever the caller returns to the street.
    compass = compass.replace("        compassEl.textContent = `${DIRS[idx]} ${deg}°`;",
                              "        const display = `${DIRS[idx]} ${deg}°`;\n"
                              "        if (compassEl.textContent !== display) compassEl.textContent = display;")
    game = replace_once(game, "  const speedHud =", """  const compassProgress = [...document.querySelectorAll('#landmark-count,#delivery-count')];
  let indoorCompass = false;
  function updateCompass(camYaw, locationLabel) {
    if(indoorCompass!==!!locationLabel){
      indoorCompass=!!locationLabel;
      for(const count of compassProgress)count.hidden=indoorCompass;
    }
    if(locationLabel){
      if(compassEl&&compassEl.textContent!==locationLabel)compassEl.textContent=locationLabel;
      return;
    }
""" + compass + "\n  }\n  const speedHud =")
    game = replace_once(game, "    togglePhotoMode,\n    showToast,", "    togglePhotoMode,\n    updateCompass,\n    showToast,")
    game = replace_span(game, "  const mBeam = new THREE.Mesh(", "  missionBeacon.visible", "")
    # The temporary cylinder beacons existed throughout the city. Keep the capture radius and show a small marker nearby.
    game = replace_span(game, "    const beam = new THREE.Mesh(", "    const gem", "")
    game = game.replace("d2 < 900 * 900", "d2 < 135 * 135")
    game = replace_span(game, "    box.innerHTML =", "    box.hidden = false;", """    const heading = document.createElement('strong');
    heading.textContent = title;
    box.replaceChildren(heading);
    if (sub) {
      const detail = document.createElement('span');
      detail.textContent = sub;
      box.append(detail);
    }
""")
    game = game.replace("    if (photoMode) showToast('拍照模式已开启', '按 P 或 Esc 恢复界面');",
                        "    if (photoMode) document.getElementById('photo-ready').textContent = '按 Enter 拍摄';")
    game = game.replace("  let outfitIndex = saved.outfitIndex;", "  let outfitIndex = Math.max(0, Math.min(3, saved.outfitIndex));")
    game = game.replace("['商务夹克', '活力运动', '学院背包', '休闲风衣']", "['藏蓝飞行夹克', '沙色帽衫', '橄榄通勤外套', '酒红运动夹克']")
    game = game.replace("    update({ dt, time, px, py, pz, heading, camYaw, driving, speed, steer, braking, throttle, shift, overview, inside }) {",
                        "    update(frame) {\n      const { dt, time, px, py, pz, heading, camYaw, driving, speed, steer, braking, shift, overview, inside } = frame;")
    game = game.replace("spoiler: false, roofRack: false, wheelbase: 2.7,", "wheelbase: 2.7, viewHeight: 1.53, plateMount: [.51, 2.244, .60, -2.217],")
    game = game.replace("spoiler: false, roofRack: true, wheelbase: 2.85,", "wheelbase: 2.85, viewHeight: 1.78, plateMount: [.58, 2.29, .67, -2.255],")
    game = game.replace("spoiler: true, roofRack: false, wheelbase: 2.55,", "wheelbase: 2.55, viewHeight: 1.35, plateMount: [.43, 2.29, .56, -2.232],")
    # Values in metres and light intensity are tuned against the shaded 3D scene.
    game = game.replace("sunColor: 0xfff5d8, sunY: 122, sunInt: 2.45", "sunColor: 0xffeed4, sunY: 83, sunInt: 2.65")
    game = game.replace("hemiSky: 0xfff8ea, hemiGround: 0x96a89a, hemiInt: 1.55", "hemiSky: 0xdce7ee, hemiGround: 0x778372, hemiInt: .95")
    game = game.replace("exposure: 0.99", "exposure: .91")
    game = game.replace("sunColor: 0xffa95a, sunY: 56, sunInt: 1.85", "sunColor: 0xffaf70, sunY: 33, sunInt: 2.08")
    game = game.replace("hemiSky: 0xffc694, hemiGround: 0x62505c, hemiInt: 1.15", "hemiSky: 0xabbccc, hemiGround: 0x715d54, hemiInt: .94")
    game = game.replace("sunColor: 0x5c7db8, sunY: 85, sunInt: 0.58", "sunColor: 0x829ac1, sunY: 112, sunInt: .44")
    game = game.replace("hemiSky: 0x26385c, hemiGround: 0x161b26, hemiInt: 0.68", "hemiSky: 0x73859c, hemiGround: 0x4c4f4e, hemiInt: .91")
    game = game.replace("exposure: 0.96", "exposure: 1.08")
    game = game.replace("fogColor: 0x101829", "fogColor: 0x252f3c")
    game = game.replace("label: '小雨', duskVal: 0.35", "label: '小雨', duskVal: .69")
    game = game.replace("sunColor: 0xb9cad8, sunY: 95, sunInt: 1.18", "sunColor: 0xb5c6db, sunY: 94, sunInt: .63")
    game = game.replace("hemiSky: 0x9cb1c2, hemiGround: 0x4b565c, hemiInt: 1.15", "hemiSky: 0x92a9bc, hemiGround: 0x626a6e, hemiInt: .87")
    game = game.replace("fogColor: 0x8fa4b2", "fogColor: 0x465666")
    game = replace_once(game, "document.getElementById('carPreset')?.addEventListener('click', () => applyCarPreset(carIndex + 1, true));",
                        read_source("fleet-picker.js"))
    target = RELEASE / "gameplay.js"
    target.write_text(game)
    if shutil.which("bun"):
        # Preserve shared imports, including the singleton fleet catalogue.
        compact = subprocess.check_output(
            ["bun","build","./gameplay.js","--target=browser","--minify","--external=./*"],cwd=RELEASE)
        target.write_bytes(compact)


def build_audio():
    audio = (BASE / "audio.js").read_text()
    for name in ("playCheckpoint", "playMissionStart", "playMissionComplete"):
        audio = replace_once(audio, f"    {name}() {{\n      unlock();\n", f"    {name}() {{\n")
    audio = replace_once(audio, "    playHorn() {", """    playVenueNote(hz){
      if(enabled&&ctx?.state==='running')tone(ctx.currentTime,.21,hz,hz,.062,'triangle');
    },
    playImpact(k){
      if(!enabled||ctx?.state!=='running')return;
      const t=ctx.currentTime;
      tone(t,.16,115,34,.17*k,'sine');tone(t,.08,290,73,.09*k,'triangle');
      playBrakeHiss(k*.85);
    },
    venueLevel(level){
      if(ctx?.state==='running'&&(level||venueChannel))(venueChannel??=venueSound(ctx,master,noiseBuf)).level(level);
    },
    venueNote(...note){if(enabled&&ctx?.state==='running')venueChannel?.note(...note);},
    venueEvent(kind){if(enabled&&ctx?.state==='running')(venueChannel??=venueSound(ctx,master,noiseBuf)).event(kind);},
    streetSound(info){if(!enabled||ctx?.state!=='running'||!noiseBuf)return;if(info||streetChannel)(streetChannel??=streetMixer(ctx,master,noiseBuf)).update(info);},
    streetEvent(kind,volume=1,pan=0){if(enabled&&ctx?.state==='running'&&noiseBuf)(streetChannel??=streetMixer(ctx,master,noiseBuf)).event(kind,volume,pan);},
    bridgeJoint(echo,gain){
      if(!enabled||ctx?.state!=='running')return;
      const t=ctx.currentTime;
      for(const off of [0,.16]){tone(t+off,.095,112,42,.14*gain,'sine');
        if(echo)tone(t+off+.13,.18,77,39,.057*gain,'triangle');}
    },
    cheer(volume){
      if(!enabled||ctx?.state!=='running'||!noiseBuf)return;
      const now=ctx.currentTime;
      for(let i=0;i<3;i++){
        const src=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain(),t=now+i*.13;
        src.buffer=noiseBuf;src.loop=true;f.type='bandpass';f.frequency.value=730+i*440;f.Q.value=1.6;
        g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.065*volume,t+.23);g.gain.exponentialRampToValueAtTime(.0001,t+1.32);
        src.connect(f).connect(g).connect(master);src.start(t);src.stop(t+1.35);
      }
    },
    playGateScan() {
      if (!enabled || !ctx || ctx.state !== 'running') return;
      const now=ctx.currentTime;
      tone(now,.063,1062,1078,.027,'sine');tone(now+.075,.073,1468,1468,.023,'sine');
    },
    playDoorChime() {
      if (!enabled || !ctx || ctx.state !== 'running') return;
      const now=ctx.currentTime;
      tone(now,.14,784,784,.048,'sine');tone(now+.19,.18,622,622,.048,'sine');
    },
    playBallContact(kind) {
      if(!enabled||ctx?.state!=='running')return;
      const t=ctx.currentTime;
      if(kind==='post'){tone(t,.29,426,348,.093,'triangle');tone(t,.14,907,725,.044,'sine');}
      else{tone(t,.086,kind==='kick'?143:89,42,.135,'sine');tone(t,.043,331,83,.051,'triangle');}
    },
    playShutter() {
      if (!enabled || !ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      tone(now, .038, 1240, 720, .052, 'triangle');
      tone(now + .035, .033, 2150, 1270, .032, 'triangle');
    },
    playHorn() {""")
    audio = replace_once(audio, "  let running = false;", "  let running = false;\n  let birdAt = 0,streetChannel,venueChannel;")
    audio = replace_once(audio, "sprint, paused })", "sprint, paused, ambient='street', room, flight, transit })")
    audio = replace_once(audio,"      if (!enabled || !ctx || ctx.state !== 'running' || paused) {","""      if(flight&&enabled&&ctx?.state==='running'){
        const now=ctx.currentTime,power=flight.power;
        const fan=53+power*62;
        engineOsc1.frequency.setTargetAtTime(fan,now,.25);
        engineOsc2.frequency.setTargetAtTime(fan*2.06,now,.29);
        engineFilter.frequency.setTargetAtTime(107+power*127,now,.21);
        engineGain.gain.setTargetAtTime(.004+power*.026,now,.28);
        ambientFilter.frequency.setTargetAtTime(271+flight.speed*5.4,now,.32);
        ambientFilter.Q.setTargetAtTime(.53,now,.25);
        ambientGain.gain.setTargetAtTime(.031+power*.048,now,.33);
        return;
      }
      if(transit&&enabled&&ctx?.state==='running'){
        const now=ctx.currentTime,highSpeed=transit.kind==='rail',rails=highSpeed||transit.kind==='metro';
        const moving=Math.min(1,transit.speed/(highSpeed?41:rails?17:12));
        const tone=highSpeed?31+moving*91:rails?34+moving*53:31+moving*36;
        engineOsc1.frequency.setTargetAtTime(tone,now,.21);engineOsc2.frequency.setTargetAtTime(tone*1.96,now,.28);
        engineFilter.frequency.setTargetAtTime(rails?94+220*moving:114+124*moving,now,.23);
        engineGain.gain.setTargetAtTime(.004+(rails?.012:.019)*moving,now,.27);
        ambientFilter.frequency.setTargetAtTime(highSpeed?335+621*moving:rails?282+441*moving:293+218*moving,now,.24);
        ambientGain.gain.setTargetAtTime(.020+(rails?.063:.036)*moving,now,.25);
        return;
      }
      if(room && enabled && ctx?.state==='running'){
        const now=ctx.currentTime,[hz,gain]=regionalBed(room,now,false,false,0);
        engineGain.gain.setTargetAtTime(.0001,now,.08);ambientFilter.frequency.setTargetAtTime(hz,now,.28);
        ambientFilter.Q.setTargetAtTime(.7,now,.23);
        ambientGain.gain.setTargetAtTime(gain,now,.25);
        if(now>=birdAt){regionalEvent(room,now,false,tone);birdAt=now+8+Math.random()*8;}
        return;
      }
      if (!enabled || !ctx || ctx.state !== 'running' || paused) {""")
    audio = replace_span(audio, "      // Ambient city breeze / rain bed", "    },\n  };", """      const rain=weather==='rain';
      const [hz,gain]=regionalBed(ambient,time,rain,driving,absV);
      ambientFilter.frequency.setTargetAtTime(hz,now,.29);ambientFilter.Q.setTargetAtTime(rain?.48:.70,now,.29);
      ambientGain.gain.setTargetAtTime(gain,now,.26);
      if((!rain||ambient==='local-rain')&&!driving&&now>=birdAt){regionalEvent(ambient,now,weather==='night',tone);birdAt=now+5+Math.random()*8;}
""")
    (RELEASE / "audio.js").write_text("import {streetMixer} from './street-sound.js';\nimport {regionalBed,regionalEvent} from './regional-audio.js';\nimport {venueSound} from './venue-cues.js';\n"+audio)


def build_interface():
    html = (BASE / "index.html").read_text()
    html = html.replace("明珠散步 2.0", "明珠散步").replace("合肥明珠广场 3km","合肥开放街区")
    html = replace_once(html,'<div class="load-bar">','<button id="load-retry" type="button" hidden>重新加载</button><div class="load-bar">')
    html = replace_once(html,'<h2>明珠散步</h2>', """<svg class="skyline" viewBox="0 0 340 68" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
      <circle cx="255" cy="26" r="15" fill="#f7d29a" stroke="none"/>
      <path d="M0 56h24v-9h13V30h12v26h9V39h15V21h14v35h16l3-20 5-9-3-5h13l-3 5 5 9 3 20h18V43h11V16l9-7 9 7v40h16l7-18 11 18h13q14-27 32-12t32-4l8 16h17V34h11v22h30M114 22V1M105 36h18M0 61h340" />
    </svg><h2>明珠散步 <output id="load-pct">12%</output></h2>""")
    html = replace_once(html,'<main id="world"></main>','<main id="world"></main><button id="stroll-quick" hidden></button>')
    html = replace_once(html,'☰ 菜单','☰ 地点与菜单')
    html = replace_once(html,'地点传送','查找地点 <span class="key-tip">/ 搜索　回车传送　Shift + 回车自动前往</span>')
    html = replace_once(html,'<div class="menu-tips">','<div class="menu-tips"><span class="touch-tip">拖动左侧摇杆移动，滑动画面转向。按住跑可加速。</span><span class="key-tip">Tab 切换附近目标，F 互动。<br>')
    html = replace_once(html,'<a href="https://www.openstreetmap','</span><a href="https://www.openstreetmap')
    html = replace_once(html,'<link rel="stylesheet" href="./style.css">', """<link rel="stylesheet" href="./style.css">
  <link rel="modulepreload" href="./game.js">
  <link rel="modulepreload" href="./engine.js">
  <link rel="preload" href="./assets/physics.wasm" as="fetch" crossorigin>
  <link rel="preload" href="./assets/district.json" as="fetch" crossorigin>""")
    html = replace_once(html,'<button id="go"','<button type="button" id="place-guide">导航</button><button id="go"')
    html = replace_once(html,'<button type="button" id="place-guide">',
        '<button type="button" id="place-star" aria-pressed="false" aria-label="收藏当前地点">☆</button><button type="button" id="place-guide">')
    html = replace_once(html,'<button id="go" type="button">前往</button>\n        </div>', '''<button id="go" type="button">传送</button>
        </div>
        <button type="button" id="place-auto" hidden>自动前往</button>''')
    html = replace_once(html,'<div class="place-row">','<input id="place-search" type="search" aria-label="搜索地点" placeholder="搜索地点或区域" autocomplete="off"><div id="place-matches" hidden></div><div class="place-row">')
    html = replace_once(html,'<div id="place-matches" hidden></div>', '''<div class="place-tools">
          <button type="button" id="place-saved" aria-pressed="false">收藏</button>
          <button type="button" id="place-recent" aria-pressed="false">最近</button>
          <button type="button" id="stroll-recover">回到安全地点</button>
        </div>
        <button type="button" id="stroll-resume" hidden>继续上次位置</button>
        <div id="place-matches" hidden></div>''')
    html = replace_once(html,'<canvas id="map" width="196" height="196"></canvas>', '''<canvas id="map" width="196" height="196"></canvas>
      <button id="drive-open" type="button" aria-haspopup="dialog">地图选点 <span class="key-tip">L</span></button>
      <select id="map-access-filter" aria-label="地图标记">
        <option value="">地图标记</option><option value="cycles">共享停车区</option>
        <option value="entrances">场馆步行入口</option><option value="car">自用座驾</option>
      </select>''')
    html=replace_once(html,'<button id="siteMap" type="button">位置核对</button>',
        '<button id="siteMap" type="button">位置核对</button><span id="render-status"></span>')
    html=replace_once(html,'<div class="gear-row">','''<div id="windshield-next" hidden>
       <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
         <path class="bend" d="M18 21v-7q0-6-6-6H4m5-5L4 8l5 5"/>
         <path class="ahead" d="M12 21V3m-7 7 7-7 7 7"/>
         <path class="uturn" d="M19 21V9a6 6 0 0 0-12 0v8m-5-5 5 5 5-5"/>
         <path class="end" d="M4 13l5 5L20 6"/>
       </svg><span></span></div>
       <div class="gear-row">''')
    html=replace_once(html,'<button id="quality"', '<button id="eco-quality" type="button" aria-pressed="false" title="降低 3D 分辨率和动态阴影，保留界面清晰度">省资源 · 关</button><button id="districtTime" type="button">10:30 · 午间</button><button id="districtSeason" type="button">春季 · 自动</button><button id="districtStyle" type="button">街区风格</button><button id="districtLife" type="button">街区活动</button><button id="arenaDay" type="button">奥体 · 比赛日</button><button id="quality"')
    html = replace_once(html,'<div class="place-row">', '<button type="button" id="drive-menu" aria-haspopup="dialog">地图选点与自驾路线 <span class="key-tip">L</span></button><div class="place-row" hidden>')
    html = html.replace("开放街区 2.0", f"开放街区 {VERSION.rsplit('.',1)[0]}")
    html = replace_once(html, '>© OSM</a>', '>© OpenStreetMap 贡献者</a>')
    html = replace_once(html, '        <select id="mallElevator" aria-label="正大广场电梯选层" hidden style="margin-top:5px;width:100%"></select>\n', '')
    html = re.sub(r'  <link rel="prefetch"[^\n]+>\n', '', html)
    html=replace_once(html,'<button id="carPreset"', '<button type="button" id="toy-bag">玩具背包</button><button type="button" id="dispatch-btn" aria-controls="dispatch-phone" aria-expanded="false">任务中心 · J</button><button type="button" id="taxi-btn" aria-controls="taxi-phone" aria-expanded="false">叫出租车 · T</button><button id="carPreset"')
    html = replace_once(html, '<button id="missionBtn" type="button">接单挑战</button>',
                        '<button id="missionBtn" type="button">接单挑战</button>\n'
                        '        <button id="journalBtn" type="button" aria-controls="journal" aria-expanded="false">街区手记</button>')
    html = replace_once(html, '<span id="mission-meta"></span>\n    </div>',
                        '<span id="mission-meta"></span>\n    </div>\n'
                        '    <div class="hud-pill" id="walk-hud" hidden><span id="walk-arrow" aria-hidden="true">▲</span>'
                        '<strong id="walk-title"></strong><span id="walk-distance"></span></div>')
    html = replace_once(html, '· P 拍照<br>', '· P 相机 · X 街角手记<br>')
    html = replace_span(html, '  <div class="photo-hint"', '  <script type="module"', read_source('interface.html') + '\n')
    html = replace_once(html, '<div class="menu-sec-label">查找地点', '''<button type="button" id="guide-open" aria-haspopup="dialog" aria-controls="view-guide">帮助 · 操作手册<span>视角设置　›</span></button>
        <div class="menu-sec-label" style="margin-top:12px">查找地点''')
    html = replace_once(html, '<button type="button" id="touch-view">视角</button>',
                        '<div class="view-pair"><button type="button" id="touch-glance" aria-pressed="false">环视</button><button type="button" id="touch-view">视角</button></div>')
    html = replace_once(html, '<main id="world"></main>', '<main id="world"></main>' + read_source('view-guide.html'))
    html = replace_once(html, '拖动左侧摇杆移动，滑动画面转向。按住跑可加速。', '左手移动，右手滑动转头。上滑抬头，下滑低头，双击回正。')
    html = replace_once(html, '拖动或 Q/E/←/→ 转视角', '拖动环视 · Q/E 左右看 · PgUp/PgDn 抬头低头')
    (RELEASE / "index.html").write_text(html)
    base_css = (BASE / "style.css").read_text()
    (RELEASE / "style.css").write_text(base_css + '\n' + read_source("interface.css") + '\n' + read_source("view-guide.css"))


def bundle_scenes():
    """Join entry-only modules without duplicating shared state or changing game.js bindings."""
    if not shutil.which("bun"):
        (RELEASE / "scenes.js").unlink(missing_ok=True)
        return
    entry = RELEASE / "game.js"
    game = entry.read_text()
    modules = {p.name:p for p in RELEASE.glob("*.js") if p != entry}
    refs = re.compile(r"""['"]\./([\w-]+[.]js)['"]""")
    dependencies = {name: set(refs.findall(module.read_text()))
                    for name, module in modules.items() if name != "scenes.js"}
    shared = set().union(*dependencies.values())
    # Retain independent entry points used by the map and scene inspection tools.
    standalone = {"audio.js","gameplay.js","olympic-stadium.js","street-lighting.js","ad-art.js",
                  "bridge-weather.js","neighborhood-scenes.js","city-commerce.js","intersection-life.js"}
    shared.update(standalone)
    imports = re.compile(r"^import (\{[^}]+\}) from '(\./[\w-]+[.]js)';$",re.M)
    selected = [(bindings,source) for bindings,source in imports.findall(game) if source[2:] not in shared]
    if not selected:
        return
    # Keep the ZIP within BookStark's file limit. Inline only leaf modules
    # whose callers are all included in this bundle. Preserve shared imports.
    roots = {source[2:] for _, source in selected}
    external = standalone | set(refs.findall(game))
    for name, deps in dependencies.items():
        if name not in roots:
            external.update(deps)
    leaves = {name for name in shared - external if dependencies.get(name) == set()}
    # Inline small consumer-only helpers while their shared dependencies
    # (district state and official metro data) keep a single owner.
    leaves.update(n for n in {"street-detail-art.js","station-wayfinding.js"} & (shared - external)
                  if dependencies[n] <= shared)
    shared.difference_update(leaves)
    combined = RELEASE / "scenes.js"
    script = "".join(f"export {bindings} from '{source}';\n" for bindings,source in selected)
    with tempfile.NamedTemporaryFile(mode="w",suffix=".js",dir=RELEASE) as builder:
        builder.write(script)
        builder.flush()
        subprocess.run(["bun","build",builder.name,"--target=browser","--minify","--outfile",str(combined),
                        *["--external=./"+name for name in sorted(shared)]],cwd=RELEASE,check=True,stdout=subprocess.DEVNULL)
    for bindings,source in selected:
        game = replace_once(game,f"import {bindings} from '{source}';",f"import {bindings} from './scenes.js';")
        modules[source[2:]].unlink()
    for name in leaves:
        modules[name].unlink()
    entry.write_text(game)


def write_manifest(version):
    manifest = json.loads((BASE / "manifest.template.json").read_text())
    manifest['permissions']['network']=True
    manifest.update(
        version=version,
        description="走访合肥明珠广场、天鹅湖、淮河路、逍遥津、大蜀山、翡翠湖、骆岗公园和罍街。可开车听广播、骑车、乘公交地铁、逛场馆，从合肥西站东广场步行进站，也能在骆岗登机观景和驾驶客机。",
        notes="依据公开照片，将欧风街礼堂前灰瓦楼原有两个外立面的二层窗改成拱窗，保留一楼、屋顶和通行。把欧风街 C01 东北临街的一段灰砖硬铺从泥地改回既有石砖，保留原边界、分缝和动线，内街暂不改。减弱明珠广场主池与长渠的大片水面高光，保留小水波、喷流与平面。移除误入明珠广场池心的一株树，保留周边植被；欧风街西入口原硬铺面改用既有石材，保持原圆环分缝和通行。保留明珠广场西石门两行原题字，微调显示抗锯齿以提高小尺寸辨认度，不复刻未核实字体。依据公开实景照片在明珠广场主池外围模拟浅暖色步道与放射铺装，原池水、长渠和玩家路线不变。参考明珠广场西石门公开照片，将原有步道和落脚平台改为沿门轴铺设的浅石材质，原横向分带、碰撞与通行保持。参考尚泽时代广场公开照片的材质，在石门路既有雨棚下细化固定玻璃、环境反光图案和石材分格，保留步道，不新增入口。按合肥银泰in77公开照片的材质关系，细化祁门路侧原导览牌后局部深玻璃、竖肋和檐带，保留原导览与通行。按安徽广电新中心公开外观资料，在既有主塔南弧补原创镂空饰面；保留北面玻璃和公共步道，不复刻实物文字。参照合肥体育中心综合体育馆公开赛场照片，给既有场边看台做暖红低区和蓝灰后区；不改坐席和训练。根据湖畔公开外观照片，调整合肥大剧院弧壳材料的分缝走向与疏密；不改建筑体量和玻璃。调整大剧院缓坡访客的回转路径，绕开落地花池，不改玩家路线。调整大剧院东侧现有步道牌至南木桥西端三岔口，按游戏步行方向分别提示观众入口、北桥和南桥；不改现实指引。按合肥经开山姆开业照片的雨棚风格，细化原南门底板分缝和暖白筒灯，不改步行和进店触发。把正大一楼原超市方向牌做成有金属背板和吊件的公共导视，保留原字、商铺、扶梯和通道。给正大B1鲜蔬区原有两张展示台补茶灰木托板，货箱落到台面，不改商品、互动和通行。修正正大B1鲜蔬区88盒误用意面包装的商品，换成净菜示意，保留原鲜果、货位、冷藏和通行。修正正大B1原切肉铺两座冷柜误用家电图案的货盒，以现有货位加封膜肉托和窄黑框玻璃，保留原通道和其余商品。用同商场历史实拍参考细化一楼原生活选物的玻璃首饰窗，加入窄铜边、浅木层格和灯线，不推定真实租户铺位。细化正大四楼既有两台静态展示卡丁车的轮胎、护边和座椅，保持原挡框和邻铺互动，外观为游戏示意。按永辉同店卖场的深框浅木与暖灯参考细化地下一层烘焙，校正玻璃框和麻薯试吃陈列，保留原交互。参考高德同名门面在四楼细化卡丁车入口牌与两悬屏，保留原通行；一楼两个原顾客改织物衣料及帆布包，未增加人群。正大一楼使用浅石、暖白涂料、木皮、拉丝金属专用贴图并露出暖灯槽，校正照地反亮。正大一楼首对门头与游戏店名统一；B1按公开照片改暗灰门楣、暖灯和木条饰面，保留原进出路线。合肥正大一楼按实拍细化暖白裙边、窄灯槽、保留原分缝的浅石铺面与运动和服饰橱窗，重排原有访客动线。时代天街北海路侧补浅石铺地、安澜府东庭加弧瓦、尚泽沿街玻璃雨棚加分肋，按公开照片和已有场景拟合。修复山姆与正大在同一局连续进入时室内标签图集填满导致无法进店，保留价签、包装、海报和导览材质分辨率。明珠广场西石门柱灯采用小花镂纹与暖灰灯片；佛掌路安澜府按公开展示区资料细化门廊材质，不改变原过街或入口。正大广场一楼展台改透明罩并修正访客绕滑梯的走位，保留店铺与室内通行。经开山姆既有入口按开业照片风格细化蓝檐与金属包边。参照公开老照片调整华地润园中庭石钵、花草和拼砖，改善佛掌路旧招遮挡，并补时代天街北海路侧立面细节。铺面与植栽位置为游戏拟合。细化合肥南站二层候车厅地面颗粒与柱面板缝，保留窗带和灯光倒影。调整寿春路分隔栏，避让斑马线；补充骆岗 T2 三层前往四层值机区的室内电梯指引。逍遥津南门外新增双向步行导引，标出北油坊巷东口，距离按游戏步道估算。合肥南站二层新增便民充电台，可坐下查看游戏中 12A 检票状态。完善南站南广场、P4 接驳点和合肥西站东广场；修饰虚构骆岗 T2 的 B07 客舱与驾驶舱。优化夜雨水面倒影的开场准备，不改交通路线或操控。细化汇金附近游戏虚构餐厅「寻味烤肉」的木纹器皿柜、卡座和回收贴牌，保留原有入口及用餐互动；不代表真实门店布局。参考皖投置业公开设计效果图，在安澜府规划沙盘的原南侧窄商业体屋顶补局部绿色面；不代表已建实景，不改街区通行。修正正大广场游戏内原 B1「返回一层」导视的朝向，使其面向超市返程步道。保留原扶梯、下行指引及通行，不代表真实商场导视。正大广场现有六段扶梯改用循环踏步、黑色扶手、分段玻璃和金属梳齿板；走上踏步后可自动随梯移动。保留原 F 快速乘梯、B1 导视和 7F 客梯，不把游戏布局冒称实测。正大广场扶梯前增加自动乘梯和快捷操作提示，到站只隐藏当前梯的反向快捷提示，保留原 F 和触屏互动。B1 原扶梯底端两件盖板复用原有冷银色材质；不改变路线、碰撞、乘梯速度或真实设备说明。",
    )
    (RELEASE / "tool.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")


def bundle(version):
    write_manifest(version)
    delivered = ROOT / f"bookstark-mingzhu-walk-{version}.zip"
    # Keep the previous archive readable while assembling and compressing its replacement.
    with tempfile.TemporaryDirectory(dir=ROOT, prefix=".package-") as tmp:
        candidate = Path(tmp) / delivered.name
        with zipfile.ZipFile(candidate, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
            for file in sorted(RELEASE.rglob("*")):
                if file.is_file():
                    name = file.relative_to(RELEASE).as_posix()
                    member = zipfile.ZipInfo(name, date_time=(2026, 12, 10, 0, 0, 0))
                    member.compress_type = zipfile.ZIP_DEFLATED
                    archive.writestr(member, file.read_bytes(), compresslevel=9)
        if not os.getenv("MZ_QUICK") and shutil.which("7z"):
            staging = Path(tmp) / "content"
            shutil.copytree(RELEASE, staging)
            members = sorted(p.relative_to(staging).as_posix() for p in staging.rglob("*") if p.is_file())
            for member in members:
                os.utime(staging / member, (1796860800, 1796860800))
            packed = Path(tmp) / "deflate.zip"
            subprocess.run(["7z", "a", "-tzip", "-mm=Deflate", "-mx=9", "-mfb=258",
                            "-mpass=12", "-mtc=off", str(packed), *members],
                           cwd=staging, stdout=subprocess.DEVNULL, check=True)
            if packed.stat().st_size < candidate.stat().st_size:
                packed.replace(candidate)
        if advzip := (not os.getenv("MZ_QUICK") and shutil.which("advzip")):
            packed = Path(tmp) / "recompressed.zip"
            shutil.copyfile(candidate, packed)
            result = subprocess.run([advzip, "-z", "-4", "-i", "6", str(packed)],
                                    stdout=subprocess.DEVNULL, check=False)
            if result.returncode == 0 and packed.stat().st_size < candidate.stat().st_size:
                packed.replace(candidate)
        # Mirrored from source/internal/toolpackage/package.go (MaxFiles).
        with zipfile.ZipFile(candidate) as archive:
            count = len(archive.infolist())
            if count > 256:
                raise ValueError(f"BookStark allows 256 files, found {count}. Check scene bundling and Bun.")
        candidate.replace(delivered)
    print(f"{delivered.name} ({delivered.stat().st_size:,} bytes)")


def compile_scripts(only=None, embedded_inputs=None):
    with tempfile.TemporaryDirectory() as folder:
        stage_modules(Path(folder))
        _compile_scripts(Path(folder), only, embedded_inputs)


def _compile_scripts(staged, only, embedded_inputs):
    """Common Bun pipeline for a full build or selected pre-merge output names."""
    if shutil.which("bun"):
        modules = [p for p in sorted(staged.glob("*.js")) if p.name != "integration.js" and
                   ((RELEASE / p.name).is_file() if only is None else p.name in only)]
        if modules:
            subprocess.run(["bun","build","--target=browser","--minify","--external","./*","--outdir",str(RELEASE),
                            *["./"+p.name for p in modules]],cwd=staged,stdout=subprocess.DEVNULL,check=True)

        def combine(name, external):
            if only is not None and name not in only:
                return
            # For a preview seed record actual transitive inputs, not just the
            # named helper: some (e.g. metro-kit) import other inline modules.
            cmd = ["bun", "build", "./"+name, "--target=browser", "--minify",
                   *["--external="+p for p in external], "--outfile", str(RELEASE/name)]
            with tempfile.TemporaryDirectory() as temp:
                meta = Path(temp) / "inputs.json"
                if embedded_inputs is not None:
                    cmd.append("--metafile="+str(meta))
                subprocess.run(cmd, cwd=staged, stdout=subprocess.DEVNULL, check=True)
                if embedded_inputs is not None:
                    embedded_inputs[name] = sorted(json.loads(meta.read_text())["inputs"])

        # Keep the new catalogs inside the consumer modules. Share the
        # renderer, clock, map and material caches across bundle boundaries.
        for entry, embedded in (("station-details","station-restroom"),("station-hall","station-security"),("district-mods","precinct-kits"),("tenants","market-mix"),("building-life","frontage-plan"),("metro-art", "metro-kit"), ("shared-cycles", "mobility-kit"), ("cyclists", "rider-districts"), ("roof-profile", "estate-kit"), ("building-plan", "home-kit"), ("room-furniture", "interior-parts"), ("city-rooms", "facility-annex"), ("cycle-bays", "connection-bays")):
            files = [staged / (n + ".js") for n in (entry, embedded)]
            extras = {"building-plan":["facility-plan","decor-styles"],
                      "room-furniture":["facility-parts","decor-details"],
                      "city-rooms":["room-surfaces","museum-art","museum-catalog"]}
            files.extend(staged / (name+".js") for name in extras.get(entry,()))
            if only is not None and files[0].name not in only:
                continue
            deps = set(re.findall(r"from '(\./[\w-]+\.js)'", "\n".join(f.read_text() for f in files)))
            deps.difference_update("./"+p.name for p in files[1:])
            if entry == "shared-cycles":
                deps.discard("./two-wheel.js")
            if entry == "metro-art":
                deps -= {"./metro-passage.js", "./metro-guide.js"}
                deps.add('./daily-life.js')
            combine(files[0].name, sorted(deps))
            for part in files[1:]:
                (RELEASE / part.name).unlink(missing_ok=only is not None)
        # Keep a single shared fleet identity and shader cache across renderers.
        combine("fleet-art.js", ["./city-kit.js", "./texture-image.js"])
        # Inline only the pure controller. Keep the shared pedestrian and
        # traffic modules external to avoid duplicate clocks or asset state.
        deps = re.findall(r"from '(\./[\w-]+\.js)'", read_source("junction-signals.js"))
        combine("junction-signals.js", [p for p in deps if p != "./signal-plan.js"])
    for file, name, scales in (
        ("street-equipment-sites.js", "equipmentSites", [10, 10, 1000, 0]),
        ("street-locations.js", "roadSigns", [10, 10, 1000, 0, 0, 0]),
        ("street-families.js", "familyPaths", [100, 100, 100000, 100, 0]),
        ("civic-sites.js", "civicSites", [10, 10, 1000, 0, 0]),
        ("retail-streets.js", "retailStreets", [100, 100, 10000, 100]),
        ("courier-streets.js", "courierStreets", [100, 100, 100000, 100, 100]),
        ("order-stops.js", "orderStops", [100, 100, 100000, 0, 1]),
    ):
        if only is not None and file not in only:
            continue
        (RELEASE / file).write_text(pack_placements((staged / file).read_text(), name, scales))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model-deps", type=Path, help="Folder containing installed glTF Transform 4.2 and meshoptimizer dependencies")
    parser.add_argument("--no-zip", action="store_true", help="Prepare a reusable world for preview_v3.py; do not write or optimize a ZIP")
    args = parser.parse_args()
    if args.no_zip:
        from preview_v3 import fingerprints, save_cache
        if args.model_deps or os.getenv("MZ_DRIVE_CORE") or not shutil.which("bun"):
            parser.error("--no-zip requires Bun, prebuilt models and the complete world")
        prepared = fingerprints()
    (RELEASE / "assets").mkdir(parents=True, exist_ok=True)
    # The repository ships the five optimized GLBs and decoder so that
    # a clean build needs neither a previous release nor an asset download.
    cached = ROOT / "prebuilt"
    if cached.is_dir():
        if not args.model_deps:
            shutil.copytree(cached, RELEASE, dirs_exist_ok=True)
        else:
            shutil.copyfile(cached / "CITY-ASSET-LICENSE.txt", RELEASE / "CITY-ASSET-LICENSE.txt")
    if args.model_deps:
        subprocess.run(
            ["node", str(ROOT / "scripts" / "optimize-models.mjs"), str(args.model_deps),
             str(ROOT / "dist" / "assets"), str(BASE / "assets"), str(RELEASE)], check=True,
        )
    if not (RELEASE / "assets" / "chapel.glb").exists():
        parser.error("Run with --model-deps to build the compact GLB files")
    for name in ("district", "footprints", "routes", "site-map", "terrain"):
        source = (BASE / "assets" / (name + ".json")).read_bytes()
        if name == "district":
            district = json.loads(source)
            # The mall frontage is 欧风北街, not the adjoining north–south 欧风东街.
            # https://www.thepaper.cn/newsDetail_forward_22113391 (步仙路 to 欧风东街)
            # https://feng.ifeng.com/c/8xAgNeSax3w (金寨路 junction, October 2026)
            frontage, = (r for r in district["features"] if r[:2] == ["road", "1209430387"])
            frontage[2] = "欧风北街"
            # A purpose-built Pavilion replaces the generic extrusion, but keeps
            # its site-map POI and nearby buildings. The scene owns its collider.
            pavilion = lambda row: row[0] == "building" and str(row[1]) == "333027581"
            if sum(pavilion(row) for row in district["features"]) != 1:
                raise ValueError("Missing or duplicate Huiyuan Expo Pavilion footprint")
            district["features"] = [row for row in district["features"] if not pavilion(row)]
            swan = json.loads((SOURCE / "assets/swan-map.json").read_text())
            district["features"].extend(swan["features"])
            district["roadDetails"].update(swan["roadDetails"])
            district["buildingLevels"].update(swan["buildingLevels"])
            district["swanMap"] = {key: value for key, value in swan.items()
                                   if key not in ("features", "roadDetails", "buildingLevels")}
            culture = json.loads((SOURCE / "assets/culture-park.json").read_text())
            replaced = {key for layer in ("buildings", "pools", "paving", "trails") for key in culture[layer]}
            replaced.add("318705767")
            district["features"] = [row for row in district["features"] if row[1] not in replaced]
            for key in replaced:
                district["roadDetails"].pop(key, None)
                district["buildingLevels"].pop(key, None)
            district["cultureMap"] = culture
            feicui = json.loads((SOURCE / "assets/feicui-map.json").read_text())
            district["features"].extend(feicui.pop("features"))
            district["roadDetails"].update(feicui.pop("roadDetails"))
            district["buildingLevels"].update(feicui.pop("buildingLevels"))
            district["ecology"]["surfaces"] = [row for row in district["ecology"]["surfaces"] if row[0] != "r1300837"]
            district["feicuiMap"] = feicui
            qingyuan = json.loads((SOURCE / "assets/qingyuan-map.json").read_text())
            replaced = {"596492242", "486295750", "486296718", "474264258"}
            district["features"] = [row for row in district["features"] if str(row[1]) not in replaced]
            district["features"].extend(qingyuan.pop("features"))
            district["roadDetails"].update(qingyuan.pop("roadDetails"))
            district["buildingLevels"].update(qingyuan.pop("buildingLevels"))
            district["qingyuanMap"] = qingyuan
            nanyan = json.loads((SOURCE / "assets/nanyan-map.json").read_text())
            replaced = {"89764855", *nanyan["ponds"]}
            district["features"] = [row for row in district["features"] if str(row[1]) not in replaced]
            water_shapes = {"r10098285", *("w" + key for key in replaced)}
            district["ecology"]["surfaces"] = [row for row in district["ecology"]["surfaces"]
                if row[0] not in water_shapes]
            district["features"].extend(nanyan.pop("features"))
            district["roadDetails"].update(nanyan.pop("roadDetails"))
            district["buildingLevels"].update(nanyan.pop("buildingLevels"))
            district["nanyanMap"] = nanyan
            luogang = json.loads((SOURCE / "assets/luogang-map.json").read_text())
            district["features"].extend(luogang.pop("features"))
            district["roadDetails"].update(luogang.pop("roadDetails"))
            district["buildingLevels"].update(luogang.pop("buildingLevels"))
            district["luogangMap"] = luogang
            south = json.loads((SOURCE / "assets/hefei-south-map.json").read_text())
            district["features"].extend(south.pop("features"))
            district["roadDetails"].update(south.pop("roadDetails"))
            district["buildingLevels"].update(south.pop("buildingLevels"))
            district["southMap"] = south
            leijie = json.loads((SOURCE / "assets/leijie-map.json").read_text())
            district["features"].extend(leijie.pop("features"))
            district["roadDetails"].update(leijie.pop("roadDetails"))
            district["buildingLevels"].update(leijie.pop("buildingLevels"))
            district["leijieMap"] = leijie
            dashu = json.loads((SOURCE / "assets/dashu-map.json").read_text())
            zoo = json.loads((SOURCE / "assets/zoo-map.json").read_text())
            fit_zoo_roads(dashu, zoo)
            dashu["zoo"] = zoo
            district["features"].extend(dashu.pop("features"))
            district["roadDetails"].update(dashu.pop("roadDetails"))
            district["buildingLevels"].update(dashu.pop("buildingLevels"))
            district["dashuMap"] = dashu
            botanic = json.loads((SOURCE / "assets/botanic-map.json").read_text())
            fit_junctions(botanic)
            botanic["pool"] = json.loads((SOURCE / "assets/pool-map.json").read_text())
            district["features"].extend(botanic.pop("features"))
            district["roadDetails"].update(botanic.pop("roadDetails"))
            district["buildingLevels"].update(botanic.pop("buildingLevels"))
            district["botanicMap"] = botanic
            old = json.loads((SOURCE / "assets/old-town-map.json").read_text())
            # The museum from this surveyed footprint has a tiled facade and its own doorway.
            district["features"].extend(row for row in old.pop("features") if str(row[1]) != "1461698904")
            district["roadDetails"].update(old.pop("roadDetails"))
            district["buildingLevels"].update(old.pop("buildingLevels"))
            district["oldTownMap"] = old
            join_changjiang_carriageways(district["features"])
            fill = json.loads((ROOT / "infill/ground.json").read_text())
            district["features"].extend(fill.pop("roads"))
            district["roadDetails"].update(fill.pop("details"))
            fill["guidance"] = json.loads((ROOT / "infill/guide-data.json").read_text())
            fill["regional"] = json.loads((ROOT / "infill/regional.json").read_text())
            fill["transport"] = json.loads((ROOT / "infill/transport.json").read_text())
            fill.update(json.loads((ROOT / "infill/routes.json").read_text()))
            blocks = json.loads((ROOT / "infill/blocks.json").read_text())
            fill["districts"] = {k:v for k,v in blocks.items() if k!="doors"}
            retail_plan = json.loads((ROOT / "infill/streetscape.json").read_text())
            fill["districts"].update(walks=retail_plan["walks"], arcades=retail_plan["arcades"], refit=retail_plan["refit"])
            fill["districts"]["facilities"] = json.loads((ROOT / "infill/facility-lots.json").read_text())
            fill["districts"]["context"] = json.loads((ROOT / "infill/street-context.json").read_text())
            district["infill"] = fill
            from scripts.pack_streets import compile_sections
            # Reuse the original MZ03 outlines on foot. Each new bridge has a
            # single height profile shared by traffic, collision and the mesh.
            if not os.getenv("MZ_DRIVE_CORE"):
                outer = json.loads((ROOT / "infill/outer.json").read_bytes())
                transit = fill["transport"]
                profiles = outer.pop("profiles")
                for deck in transit["decks"]:
                    if deck[0] in profiles:
                        deck[-1] = profiles[deck[0]]
                transit["decks"].extend(outer.pop("extra"))
                transit["access"].update(outer.pop("access"))
                fill["outer"] = outer
            compile_sections(district,report=os.getenv("MZ_ROAD_REPORT"))
            from scripts.pack_swan_in77 import split_swan_in77
            split_swan_in77(district)
            shutil.copyfile(ROOT / "infill/flight.bin", RELEASE / "assets/hefei-air.bin")
            source = json.dumps(district, ensure_ascii=False, separators=(",", ":")).encode()
        if name == "site-map":
            sites = json.loads(source)
            estate = next(site for site in sites if site["source"] == "way/846186629")
            wayfinding = json.loads((SOURCE / "assets" / "runyuan-wayfinding.json").read_text())
            for block in wayfinding["additionalBlocks"]:
                estate["blocks"].append({**block, "name": f"华地·润园-{block['number']}栋", "source": "腾讯地图楼栋标注"})
            entrances = {number: pose for number, *pose in wayfinding["doors"]}
            estate["blocks"].sort(key=lambda block: block["number"])
            assert len(entrances) == len(estate["blocks"]) == 24
            roofs = {item["id"]: item for item in json.loads((BASE / "assets" / "footprints.json").read_bytes())
                     if item["site"] == "846186629"}
            for block in estate["blocks"]:
                block["entrance"] = entrances[block["number"]]
                roof = roofs[block.get("roof") or block["estimatedRoof"]]
                # The lift serves the floors drawn on the existing model facade.
                podium_height = 48 + round(roof["area"]) % 6 * 3.1
                block["floors"] = round(roof.get("heightEstimate", podium_height) / 3.12)
            estate["note"] += wayfinding["source"]
            fozhang = next(site for site in sites if site.get("key") == "huadiFozhangShops")
            fozhang["note"] += "旧模型记录 2019-07-31 影像中的「淮南牛肉汤」字样；只作历史参考，不代表该跨现店。可进入的店铺为游戏模拟。"
            source = json.dumps(sites, ensure_ascii=False).encode()
        path_file = RELEASE / "assets" / (name + "-paths.bin") if name in ("district", "footprints", "site-map") else None
        packed = pack_map(source, path_file) if name != "terrain" else source
        (RELEASE / "assets" / (name + ".json")).write_bytes(packed)
    if not os.getenv("MZ_DRIVE_CORE"):
        subprocess.run(["node", "--no-warnings", "infill/traffic-controls.mjs", "--pack"], cwd=ROOT, check=True)
    licences = (BASE / "THIRD-PARTY-LICENSES.txt").read_text(encoding="utf-8").rstrip()
    (RELEASE / "THIRD-PARTY-LICENSES.txt").write_text(licences + """

Additional ground and aerial layers · OSM contributors, ODbL 1.0
Anhui extract via Geofabrik, 2026-12-11 https://download.geofabrik.de/asia/china/anhui.html
CMAB · Zhang, Y., Zhao, H. and Long, Y. (2025). A Multi-Attribute Building Dataset of China
https://doi.org/10.6084/m9.figshare.27992417.v2  CC BY 4.0 https://creativecommons.org/licenses/by/4.0/
Hefei subset via https://huggingface.co/datasets/DannHiroaki/China-Building-Footprints-CMAB-Mirror
Reprojected, locally aligned, simplified and filtered footprints. Heights and uses are estimates.
Hefei airborne terrain · Contains modified Copernicus Sentinel data 2025
Sentinel-2 L2A TCI, B04, B08 and SCL S2A_50SNA_20251009_0_L2A, 2025-10-09, 10 metres per pixel.
Sentinel-2 Cloud-Optimized GeoTIFFs accessed 2026-12-12 from https://registry.opendata.aws/sentinel-2-l2a-cogs/
https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/50/S/NA/2025/10/S2A_50SNA_20251009_0_L2A/TCI.tif
EPSG:32650 subset (507000,3505000)-(537000,3535000), WebP, combined in-game with local map features.

Ground and airborne land cover · ESA WorldCover 2021 v200
© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021).
Zanaga et al., 2022. https://doi.org/10.5281/zenodo.7254221  CC BY 4.0 https://creativecommons.org/licenses/by/4.0/
Tile N30E117. Reprojected to the Hefei grid, classified, filtered and combined with
2025 Sentinel-2 vegetation indices, OSM exclusions and GLO-30 local relief.
Tree species, positions, heights and crop patterns are procedural estimates.

OpenStreetMap geographic data
© OpenStreetMap contributors · https://www.openstreetmap.org/copyright
The OpenStreetMap data in the map assets is available under the Open Database
License (ODbL) 1.0 · https://opendatacommons.org/licenses/odbl/1-0/

Swan Lake district map references
Shoreline and islands · https://www.openstreetmap.org/relation/2338893
Hefei Grand Theatre footprint · https://www.openstreetmap.org/way/88785654
Theatre access street · https://www.openstreetmap.org/way/290169192
Tian’e Lake metro entrance B · https://www.openstreetmap.org/node/9434711372
Green Axis walking links · https://www.openstreetmap.org/way/408995185
Olympic stadium footprint · https://www.openstreetmap.org/way/290171418
Anhui TV Centre architectural reference · https://www.ndateam.com/cn/anhui-hefei-tv-center
The aluminium panel's raster glyphs were drawn using LXGW Seal, under SIL Open
Font License 1.1 · https://github.com/lxgw/LxgwSeal/blob/main/OFL.txt

Hechai 1972 cultural park · https://www.binhugroup.cn/display.php?id=5582
Appliance museum entrance and interior · https://pdf.dfcfw.com/pdf/H2_AN202108021507609291_1.pdf#page=87
The two hall footprints and the pedestrian axis · https://www.openstreetmap.org/way/623042132
https://www.openstreetmap.org/way/623042133 · https://www.openstreetmap.org/way/1460944496

Anhui Culture and Museum Park · https://www.openstreetmap.org/relation/20987650
Museum of Anhui · https://www.openstreetmap.org/way/318703618
Anhui Geological Museum · https://www.openstreetmap.org/way/318703617
Pedestrian bridge · https://www.openstreetmap.org/way/318705767

Feicui Lake and western streets
Shoreline and island · https://www.openstreetmap.org/relation/1300837
Feicui Park · https://www.openstreetmap.org/way/859830385
East pedestrian bridge · https://www.openstreetmap.org/way/330070947
West pedestrian bridge · https://www.openstreetmap.org/way/835974847
Hefei University of Technology west gate · https://www.openstreetmap.org/node/3358975564

Anhui University Qingyuan Campus · https://www.openstreetmap.org/relation/20701346
North stadium · https://www.openstreetmap.org/way/474264258
Wendiange Library · https://www.openstreetmap.org/way/596492242
Qingyuan Campus metro · https://www.openstreetmap.org/node/3473112197
Metro entrances · https://www.openstreetmap.org/node/8570567789
https://www.openstreetmap.org/node/8570567787 · https://www.openstreetmap.org/node/8570567788

Nanyan Lake and Li Ning Sports Park
Shoreline and islands · https://www.openstreetmap.org/relation/10098285
Park boundary · https://www.openstreetmap.org/way/89764855
Sports park and football pitch · https://www.openstreetmap.org/way/1305650562
https://www.openstreetmap.org/way/1305650564
Lakeside reading room · https://www.openstreetmap.org/way/1461526314
Metro entrance samples · https://www.openstreetmap.org/node/13986111650
https://www.openstreetmap.org/node/13986126267

Luogang Park and the former airport
Historical runway 14/32 · https://www.icao.int/sites/default/files/APAC/Documents/edocs/FASID/AOP1.pdf#page=9
A320ceo proportions and primary cockpit reference · https://www.aircraft.airbus.com/en/aircraft/a320-family/a320ceo
Cockpit displays · https://www.airbus.com/en/products-services/commercial-aircraft/cockpits
Park and gardens · https://www.openstreetmap.org/relation/20671180
https://www.openstreetmap.org/relation/20671181
Runway lawn · https://www.openstreetmap.org/relation/20671183
Former terminal · https://www.openstreetmap.org/way/1256899859
Hangar Theatre · https://www.openstreetmap.org/way/983213816
Park gate 27 · https://www.openstreetmap.org/node/13452039011
West access and service road · https://www.openstreetmap.org/way/873176114
https://www.openstreetmap.org/way/1211933159
Beacon tower · https://www.openstreetmap.org/node/11103921340
Huancui Lake · https://www.openstreetmap.org/way/1464080065
Begonia Bay · https://www.openstreetmap.org/way/1256899880

Hefei South Railway Station and Wanghu
Terminal outline · https://www.openstreetmap.org/way/328506500
Squares · https://www.openstreetmap.org/way/324758295
https://www.openstreetmap.org/way/373715187
Wanghu Park · https://www.openstreetmap.org/way/217636126
Line 4 station · https://www.openstreetmap.org/node/7284562662

Leijie and the South Second Ring green corridor
East market block · https://www.openstreetmap.org/way/422751293
South market block · https://www.openstreetmap.org/way/1491796347
Green corridor · https://www.openstreetmap.org/way/217636134
Market lane · https://www.openstreetmap.org/way/802404851
Ningguo South Road · https://www.openstreetmap.org/way/422751292
Shuiyangjiang Road · https://www.openstreetmap.org/way/92356541

Dashu Mountain and the western street connection
Forest · https://www.openstreetmap.org/way/217633712
Park · https://www.openstreetmap.org/way/909019199
Banbian Street · https://www.openstreetmap.org/way/807157981
Changjiang West Road, western connection · https://www.openstreetmap.org/way/347306486
Westbound carriageway · https://www.openstreetmap.org/way/512320919
Frontage road · https://www.openstreetmap.org/way/347306491
Commercial bodywork visual references (original geometry, no photo files included)
Ankai · https://www.jac.com.cn/news/20251022/6612.html
Junling · https://www.chinatruck.org/pic/202103/23743.html
Kangling · https://www.chinatruck.org/product/truck/23247.html
Reference for the mountain tour bus · https://m.thepaper.cn/newsDetail_forward_30347630
Eastern hiking steps · https://www.openstreetmap.org/way/1461778351
Summit and elevation · https://www.openstreetmap.org/node/2720857095
Broadcast tower · https://www.openstreetmap.org/way/266469921

Hefei Wildlife Park and public approaches
Park outline · https://www.openstreetmap.org/way/909019198
East entrance path · https://www.openstreetmap.org/way/356901736
South entrance path · https://www.openstreetmap.org/way/356901737
East parking · https://www.openstreetmap.org/way/807519763
South parking · https://www.openstreetmap.org/way/499788539

Botanical Garden, Dongpu Reservoir and the western metro corridor
Hefei Botanical Garden · https://www.openstreetmap.org/relation/20682569
Dongpu Reservoir · https://www.openstreetmap.org/relation/2048090
Hefei Metro Line 2 · https://www.openstreetmap.org/relation/7949335
Changjiang West Road Viaduct · https://www.openstreetmap.org/way/192093908
Daputou Market · https://www.openstreetmap.org/way/807675487

Shegang Road and the 2002 community bus corridor
Shegang Road · https://www.openstreetmap.org/way/804833157
Golden Pond · https://www.openstreetmap.org/relation/11108444
Shuyuan · https://www.openstreetmap.org/way/804642517
Taiyangwan · https://www.openstreetmap.org/way/804832067
Shuxifu · https://www.openstreetmap.org/way/804829757

Copernicus DEM GLO-30 · N31 E117
Adapted elevation grid produced using Copernicus WorldDEM-30 © DLR e.V.
2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under
COPERNICUS by the European Union and ESA; all rights reserved.
The organisations in charge of the Copernicus programme by law or by
delegation do not incur any liability for any use of the Copernicus
WorldDEM-30.
https://registry.opendata.aws/copernicus-dem/
https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM/resources/license/License-COPDEM-30.pdf

Home paintings · Courtesy National Gallery of Art, Washington
https://www.nga.gov/artworks/free-images-and-open-access
https://github.com/NationalGalleryOfArt/opendata
The game selects from 640 Open Access paintings and fetches a small JPEG
from the game WebDAV library on entering a furnished home. Only image IDs
and brief catalog details are packaged. Original offline prints are drawn locally.

Indoor surface textures · ambientCG (CC0 1.0)
Tiles040 · https://ambientcg.com/view?id=Tiles040
WoodFloor051 · https://ambientcg.com/view?id=WoodFloor051
Metal010 · https://ambientcg.com/view?id=Metal010
Fabric030 · https://ambientcg.com/view?id=Fabric030
Adapted into a tiled WebP atlas and tinted in the game. Original OpenAI ImageGen
textures supply terrazzo, granite, porcelain, brushed steel, rubber, woven
upholstery, ribbed and perforated metal, brick, laminate, resin, seat vinyl and
the boarding bridge's embossed metal floor. A second compact OpenAI ImageGen
atlas supplies cast concrete, powder-coated metal, glazed ceramics, quartz,
two carpets, molded conveyor rubber and railway seat moquette.

Street material detail · OpenAI ImageGen
Asphalt, sidewalk pavers, granite, concrete, sign sheeting, facing brick,
automotive trim and cotton twill share one compact grayscale WebP atlas.

Character art · OpenAI ImageGen
Original animated-film Chinese residents. ImageGen face and wardrobe sheets
informed the hand-shaped head, body, footwear, clothes and hair mesh designs.
The wardrobe sheet supplies the fabric grains. The distant figures are rendered
from the same stylized 3D meshes and share one lightweight texture.
""", encoding="utf-8")
    for name in ("models", "chapel", "characters", "cartoon-mesh", "cartoon-faces", "cartoon-population", "trees", "traffic-flow", "texture-image", "commercial", "fleet-art", "vehicle-markings", "atmosphere", "district", "journal", "rain", "touch", "retail", "interior-finishes", "indoor-activities", "sams-north-plaza", "sams-tiandu-sign", "warehouse-shopping", "swan-lake", "swan-shore-life", "swan-theatre-plaza", "swan-mobility", "swan-streets", "swan-traffic", "city-surfaces", "transit-frontage",
                 "ground-finishes", "venue-walk", "venue-cues", "hefei-theatre", "theatre-foyer", "broadcast-centre", "aquarium-room", "aquarium-fauna", "aquatics-room", "runyuan-study", "olympic-stadium", "stadium-approach", "hechai-walk", "hechai-exhibitions",
                 "culture-park", "museum-collection", "museum-models", "museum-interiors", "museum-room", "anlan-preview", "market-simulation",
                 "feicui-lake", "feicui-terrain", "feicui-streets", "player-bike",
                 "qingyuan-campus", "qingyuan-terrain", "campus-track",
                 "qingyuan-transit", "bus-journey", "regional-fares",
                 "courier-shifts", "bicycle-navigation", "street-lighting", "road-gardens", "street-sections", "road-clearance", "drive-surface", "water-surface", "lake-reflections", "city-commerce",
                 "junction-surface", "vehicle-surfaces", "facade-finishes", "pedestrian-links", "dashu-shuttle", "dashu-frontage", "zoo-entry", "zoo-parking",
                 "nanyan-lake", "nanyan-access", "nanyan-greenway", "nanyan-terrain", "nanyan-football", "nanyan-streets", "arena-stands", "basketball-activity",
                 "luogang-park", "luogang-terrain", "luogang-terminal", "luogang-transit", "luogang-airport",
                 "rail-landmarks", "rail-yard", "transport-profiles", "vehicle-shell", "ship-model", "regional-park", "ride-window", "harbour", "rolling-stock", "regional-system", "regional-rail", "terminal-fitout", "terminal-plan", "terminal-shell", "airport-fleet", "airport-plan", "airfield", "hub-interior", "hub-kit", "terminal-two", "terminal-transfer", "terminal-shuttle", "airport-aircraft", "airport-boarding", "airport-arrivals", "airport-ground", "airport-cabin", "airport-cockpit", "airport-flight", "infill", "outer-city", "infill-transport", "flight-city", "airport-trainer",
                 "hefei-south", "south-terrain", "south-mobility", "south-rail", "south-arrivals", "south-concourse", "rail-cabin", "leijie", "dashu-terrain", "dashu-park", "wildlife-park", "zoo-observations", "zoo-animals", "botanic-terrain", "botanic-transit", "botanic-garden", "pool-transit", "pool-streets",
                 "old-town", "old-town-terrain", "old-town-metro", "heritage-architecture", "old-town-venues", "reading-room", "render-budget", "roof-profile",
                 "taxi", "taxi-network", "taxi-world", "roadside", "roadside-sites",
                 "market-mix","frontage-plan","trip-legs","behavior-mods","street-detail-plan","street-details","street-detail-art","city-simulation","land-cover","expressway-kit","toll-plaza","elevated-guide","elevated-signs","district-mods","precinct-kits","estate-kit","home-kit","decor-styles","decor-details","museum-art","museum-catalog","facility-plan","facility-parts","facility-annex","room-surfaces","interior-parts","tenants","shop-counter","city-dispatch","city-race","motor-pool","dispatch-world","city-contracts","toy-catalog","toy-models","toy-shows","home-television","green-party","driver-cabin","car-radio","drive-impact","auto-travel","drive-map","drive-map-canvas","drive-metro","camera-modes","city-kit","building-life","campus","venue-style","special-venue","venue-parts","venue-activities","city-props","city-rooms","building-plan","room-furniture","metro-art","metro-kit","connection-bays","mobility-kit","roaming-traffic","street-navigation","block-activities","street-sound","road-water","parking-garages","intersection-life","daily-life","community-bus","bus-driver","neighborhood-scenes","bridge-weather", "shop-layout", "retail-streets", "shop-signs", "shop-life", "shop-materials", "interiors", "indoor-prints", "fresh-market", "cinema-service",
                 "neighborhoods", "community-traffic", "community-street", "community-sites", "walk-signal", "landmarks", "landmark-kit", "runyuan-porch", "runyuan-gates", "runyuan-grade", "station-details", "station-restroom", "station-lift", "station-hall", "station-security", "station-circulation", "metro-ride", "bus-cabin", "cycle-bays", "shared-cycles", "sams-worksite", "cyclists", "rider-districts", "rider-routes", "parcel-lockers", "gate-residents", "chess-garden", "platform-passengers", "station-wayfinding", "plaza-pigeons", "plaza-exercise", "construction-lift", "map-paths", "area-atlas", "world-finish", "view-light", "olympic-hall", "street-equipment", "street-equipment-sites", "regional-audio", "bridge-details", "shoreline", "ad-art", "city-media", "venue-room", "venue-doors", "food-menu", "food-orders", "meal-service", "street-locations", "stall-market", "road-furniture", "junction-sites", "junction-signals", "civic-life", "civic-sites", "civic-catalog", "civic-art", "civic-models", "civic-activity", "courier", "courier-streets", "street-families", "place-markers", "order-stops", "street-life", "street-animals", "district-markers", "home-furniture","home-north","home-details","runyuan-home", "runyuan-square", "runyuan-tower", "runyuan-gardens"):
        (RELEASE / (name + ".js")).write_text(read_source(name + ".js"))
    shutil.copyfile(SOURCE / "assets" / "interior-photos.webp", RELEASE / "assets" / "interior-photos.webp")
    shutil.copyfile(SOURCE / "assets" / "street-campaigns.webp", RELEASE / "assets" / "street-campaigns.webp")
    shutil.copyfile(SOURCE / "assets" / "fleet-brands.webp", RELEASE / "assets" / "fleet-brands.webp")
    shutil.copyfile(ROOT / "infill" / "cover.bin", RELEASE / "assets" / "hefei-cover.bin")
    shutil.copyfile(SOURCE / "assets" / "hefei-sentinel.webp", RELEASE / "assets" / "hefei-sentinel.webp")
    shutil.copyfile(SOURCE / "assets" / "hedge-atlas.webp", RELEASE / "assets" / "hedge-atlas.webp")
    for asset in ("verge-leaves.webp", "shop-windows.webp"):
        shutil.copyfile(SOURCE/"assets"/asset, RELEASE/"assets"/asset)
    shutil.copyfile(SOURCE / "assets" / "tree-canopy.webp", RELEASE / "assets" / "tree-canopy.webp")
    shutil.copyfile(SOURCE / "assets" / "venue-surfaces.webp", RELEASE / "assets" / "venue-surfaces.webp")
    shutil.copyfile(SOURCE / "assets" / "venue-finish-details.webp", RELEASE / "assets" / "venue-finish-details.webp")
    shutil.copyfile(SOURCE / "assets" / "city-surface-atlas.webp", RELEASE / "assets" / "city-surface-atlas.webp")
    from scripts.pack_buildings import pack_buildings,surfaces
    pack_buildings(RELEASE)
    shutil.copyfile(SOURCE/"assets"/"campus.json", RELEASE/"assets"/"campus.json")
    for asset in ("city-props.bin",*(s+".webp" for s in surfaces),"character-distance.webp", "character-cloth.webp", "tv-seal-screen.webp"):
        shutil.copyfile(SOURCE / "assets" / asset, RELEASE / "assets" / asset)
    for asset in ("character-faces.webp", "character-surface.webp", "character-hair-flow.webp", "character-bodies.bin"):
        (RELEASE / "assets" / asset).unlink(missing_ok=True)
    (RELEASE / "resident-model-data.js").unlink(missing_ok=True)
    (RELEASE / "airport-materials.js").unlink(missing_ok=True)
    (RELEASE / "assets" / "airport-materials.webp").unlink(missing_ok=True)
    (RELEASE / "assets" / "interior-finishes.webp").unlink(missing_ok=True)
    (RELEASE / "assets" / "tree-atlas.webp").unlink(missing_ok=True)
    embedded_inputs = {} if args.no_zip else None
    compile_scripts(embedded_inputs=embedded_inputs)
    build_game()
    engine_assets()
    build_gameplay()
    build_audio()
    build_interface()
    # The previous version's modular bodies can be recovered from its ZIP.
    for index in range(4):
        (RELEASE / "assets" / f"char-{index}.glb").unlink(missing_ok=True)
    from scripts.pack_tv import pack_tv
    pack_tv(RELEASE)
    subprocess.run(['node','--no-warnings','infill/retail-profiles.mjs','--pack'],cwd=ROOT,check=True)
    if args.no_zip:
        loose = {p.name:p.read_bytes() for p in RELEASE.glob("*.js") if p.name != "scenes.js"}
        bundle_scenes()
        write_manifest(VERSION)
        save_cache(prepared, loose, embedded_inputs)
    else:
        bundle_scenes()
        bundle(VERSION)


if __name__ == "__main__":
    main()
