"""Chromium probe for supported rail passes, pocket entries, and half-ball cuts.

Ball positions are controlled separately from user input. The optional live
cut uses the shipped pointer, power and strike controls. The pocket tests
distinguish an inside-the-cushion false capture from unresolved jaw geometry.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path

from playwright.sync_api import sync_playwright

from browser_checkpoint import MODE8, SHOOT, configure, menu_action, open_game, preview, validate


PROBE = b"""
window.pocketCutProbe = (() => {
  const dt=1/480, copy=b=>({x:b.x,z:b.z,vx:b.vx,vz:b.vz,pocketed:b.pocketed});
  let watch, undoWatch;
  function init(cuePos, objectPos) {
    setupRack();
    const cue=getCueBall();
    const object=game.balls.find(b=>game.mode==='eightball'?b.poolNum===1:b.id==='red-1');
    for(const b of game.balls){
      b.pocketed=true; b.mesh.visible=false; b.shadow.visible=false;
    }
    if(cuePos)respotBall(cue,...cuePos);
    if(objectPos)respotBall(object,...objectPos);
    return {cue,object};
  }
  function until(seconds,done){
    for(let i=0;i<seconds/dt && game.phase==='moving' && !done();i++)stepPhysics(dt);
  }
  function aimPrediction(){
    const p=computeAimPrediction(game.aimAngle);
    return {angle:game.aimAngle,hit:p?.hitBall?.id??null,
            normal:p?.hitBall?[p.nx,p.nz]:null,ghost:p?[p.gx,p.gz]:null};
  }
  function measure(cue,object){
    undoWatch?.();
    const state={before:null,after:null};
    const priorStep=stepPhysics, priorClick=sfx.ballClick;
    const pair=()=>({cue:copy(cue),object:copy(object)});
    sfx.ballClick=function(speed){
      if(!state.before && game.shotFirstHit===object) state.before=pair();
      return priorClick.call(this,speed);
    };
    stepPhysics=function(elapsed){
      priorStep(elapsed);
      if(state.before&&!state.after)state.after=pair();
    };
    watch=state;
    undoWatch=()=>{
      sfx.ballClick=priorClick;
      stepPhysics=priorStep;
      undoWatch=null;
    };
    return state;
  }
  function pocket(name, pos, vx, vz){
    const {object}=init([-.65,0],pos);
    object.vx=object.wx=vx; object.vz=object.wz=vz;
    const hw=game.tableW/2-game.ballR, hh=game.tableH/2-game.ballR;
    const outset=[vx,vz];
    let sample, reflected=false, farX=0, farZ=0;
    game.phase='moving';
    until(3,()=>{
      farX=Math.max(farX,Math.abs(object.x));farZ=Math.max(farZ,Math.abs(object.z));
      if(game.shotPotted.includes(object)){
        sample=copy(object);
        return true;
      }
      if(vx*object.vx+vz*object.vz<-.008)reflected=true;
      return reflected;
    });
    if(game.shotPotted.includes(object)&&!sample)sample=copy(object);
    return {name,incoming:outset, registered:!!sample,reflected,
            crossAtCapture:sample ? (Math.abs(sample.x)>hw||Math.abs(sample.z)>hh) : null,
            sample, final:copy(object),farX,farZ,hw,hh};
  }
  function suite(){
    const priorAI=game.aiLevel, soundEnabled=sfx.enabled;
    game.aiLevel='pvp';
    sfx.setEnabled(false);
    const result={mode:game.mode,cuts:[],pockets:[]};
    try {
      for(const direction of [-1,1]) {
        const distance=.52;
        const {cue,object}=init([-distance,0],[0,0]);
        game.aimAngle=direction*Math.asin(game.ballR/distance);
        const prediction=aimPrediction();
        const trace=measure(cue,object);
        executeShot(18,game.aimAngle,0,0,0);
        until(2,()=>trace.after!==null);
        result.cuts.push({direction,prediction,trace});
        undoWatch?.();
      }
      const H=game.tableH/2, W=game.tableW/2, r=game.ballR, pr=game.pocketR;
      for(const side of [-1,1]){
        const halfMouth=1.08*pr;
        result.pockets.push(pocket('parallel-supported',[-.20,side*(H-r-.004)],.75,0));
        result.pockets.push(pocket('outside-jaw-rebound',[1.12*pr,side*.40],0,side*.79));
        result.pockets.push(pocket('jaw-overlap-observation',[halfMouth-.35*r,side*.40],0,side*.79));
        result.pockets.push(pocket('center-side',[0,side*.40],0,side*.79));
        result.pockets.push(pocket('offset-open-side',[(halfMouth-r)*.65,side*.40],0,side*.79));
        result.pockets.push(pocket('corner-diagonal',[side*(W-.25),side*(H-.25)],side*.61,side*.61));
        result.pockets.push(pocket('end-rail',[side*(W-.25),side*(H-.27)],side*.75,0));
      }
      return result;
    } finally {
      undoWatch?.();
      game.aiLevel=priorAI;
      sfx.setEnabled(soundEnabled);
      setupRack();
    }
  }
  function livePrepare(){
    const distance=.52;
    const {cue,object}=init([-distance,0],[0,0]);
    const angle=Math.asin(game.ballR/distance);
    clearTimeout(bannerTimer);
    $('broadcastBanner').hidden=true;
    updateScoreboardUI();
    const pointerTarget=new THREE.Vector3(cue.x+.44*Math.cos(angle),game.ballR,cue.z+.44*Math.sin(angle));
    measure(cue,object);
    window.cutPointerEvent=null;
    $('webglCanvas').addEventListener('pointerdown',e=>{
      window.cutPointerEvent=[e.pointerType,e.isTrusted];
    },{once:true});
    return {angle, point(){
      const point=pointerTarget.clone().project(camera);
      return {x:(1+point.x)*innerWidth/2,y:(1-point.y)*innerHeight/2};
    }};
  }
  function railFrame() {
    const savedAI=game.aiLevel, enabled=sfx.enabled;
    game.aiLevel='pvp';
    sfx.setEnabled(false);
    try {
      const edge=game.tableH/2-game.ballR;
      const {object}=init([-.65,0],[-.20,edge-.004]);
      object.vx=object.wx=.75;
      game.phase='moving';
      until(.30,()=>game.shotPotted.includes(object));
      const state={ball:copy(object),edge,registered:game.shotPotted.includes(object)};
      game.phase='aiming';
      clearTimeout(bannerTimer);
      $('broadcastBanner').hidden=true;
      updateScoreboardUI();
      renderer.shadowMap.needsUpdate=true;
      renderPending=true;
      return state;
    } finally {
      game.aiLevel=savedAI;
      sfx.setEnabled(enabled);
    }
  }
  let live;
  return {suite,railFrame,reset(){setupRack();},prepare(){live=livePrepare();},
          pointer(){return live.point();},
          liveState(){return {angle:live.angle,view:game.camMode,
            prediction:aimPrediction(),trace:watch,aimPointer:window.cutPointerEvent,power:game.power};}};
})();
"""


def cross(v,w):
    return v[0]*w[1]-v[1]*w[0]


def dot(v,w):
    return v[0]*w[0]+v[1]*w[1]


def assess_cut(prediction,trace):
    hit=prediction['hit']
    validate(hit is not None and trace['before'] and trace['after'],(prediction,trace))
    velocity=lambda state,key:(state[key]['vx'],state[key]['vz'])
    before,after=trace['before'],trace['after']
    incoming=velocity(before,'cue')
    object_after=velocity(after,'object')
    cue_after=velocity(after,'cue')
    energy=lambda state:sum(dot(velocity(state,key),velocity(state,key)) for key in ('cue','object'))
    angle=math.atan2(cross(incoming,object_after),dot(incoming,object_after))
    gap=math.atan2(cross(prediction['normal'],object_after),dot(prediction['normal'],object_after))
    ratio=energy(after)/energy(before)
    validate(abs(abs(angle)-math.pi/6)<.08,angle)
    validate(abs(gap)<.06,gap)
    validate(cross(incoming,object_after)*cross(incoming,cue_after)<0,(cue_after,object_after))
    validate(.82<ratio<=1.003,ratio)
    return {'target_degrees':math.degrees(angle),'guide_error_degrees':math.degrees(gap),'linear_energy_ratio':ratio}


def assess_pockets(pockets,require_edge):
    for case in pockets:
        name=case['name']
        if name in ('outside-jaw-rebound','end-rail'):
            validate(case['reflected'] and not case['registered'],case)
        elif name in ('center-side','offset-open-side','corner-diagonal'):
            validate(case['registered'],case)
            if require_edge:
                validate(case['crossAtCapture'],case)
        elif name=='parallel-supported' and require_edge:
            validate(not case['registered'] and not case['reflected'] and
                     case['final']['x']>.1 and case['farZ']<case['hh'],case)
    return {k:sum(c['registered'] for c in pockets if c['name']==k)
            for k in sorted(set(c['name'] for c in pockets))}


def live_cut(page,out):
    menu_action(page, '#aiDifficultySelect','pvp')
    page.evaluate('window.pocketCutProbe.prepare()')
    menu_action(page, '[data-cam="top"]')
    page.tap('#btnResetSpin')
    gauge=page.locator('#powerGaugeWrap').bounding_box()
    page.touchscreen.tap(gauge['x']+gauge['width']/2,gauge['y']+gauge['height']*.82)
    page.evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
    point=page.evaluate('window.pocketCutProbe.pointer()')
    page.touchscreen.tap(point['x'],point['y'])
    prediction=page.evaluate('window.pocketCutProbe.liveState()')
    validate(prediction['aimPointer']==['touch',True] and prediction['view']=='top'
             and prediction['prediction']['hit']=='pool-1' and 16<=prediction['power']<=20
             and abs(prediction['prediction']['angle']-prediction['angle'])<.012,prediction)
    page.screenshot(path=out/'cut-touch-aim.png')
    page.tap(SHOOT)
    page.wait_for_function("window.pocketCutProbe.liveState().trace?.after!==null",timeout=25000)
    hit=page.evaluate('window.pocketCutProbe.liveState()')
    result=assess_cut(prediction['prediction'],hit['trace'])
    events=page.evaluate('events')
    validate(['pointerdown','touch',True] in events and ['pointerup','touch',True] in events,events)
    page.screenshot(path=out/'cut-touch-contact.png')
    return {'prediction':prediction,'contact':hit,'measurement':result,'shot_events':events}


def run(args):
    out=args.out.resolve()
    out.mkdir()
    paths=preview(args.root.resolve())
    result={'app_sha256':hashlib.sha256(paths['app.js']).hexdigest()}
    paths['app.js']+=PROBE
    errors=[]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=args.chromium,headless=True,
            args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
        result['chromium']=browser.version
        context=browser.new_context(viewport={'width':667,'height':375},has_touch=True,
                                    is_mobile=True,locale='zh-CN',service_workers='block')
        page=context.new_page()
        configure(page,paths,errors)
        try:
            open_game(page)
            if args.rail_image:
                menu_action(page, '[data-cam="top"]')
                result['rail_frame']=page.evaluate('window.pocketCutProbe.railFrame()')
                if args.require_edge:
                    validate(not result['rail_frame']['registered'],result['rail_frame'])
                page.evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
                page.screenshot(path=out/'parallel-supported-crossing.png')
                page.evaluate('window.pocketCutProbe.reset()')
            for mode in ('snooker','eightball'):
                if mode=='eightball':
                    menu_action(page, MODE8)
                data=page.evaluate('window.pocketCutProbe.suite()')
                result[mode]=data
                data['measurements']=[assess_cut(c['prediction'],c['trace']) for c in data['cuts']]
                plus,minus=data['measurements']
                validate(abs(plus['target_degrees']+minus['target_degrees'])<.02,data['measurements'])
                data['capture_summary']=assess_pockets(data['pockets'],args.require_edge)
                print(mode,data['capture_summary'],data['measurements'],flush=True)
            if args.live_input:
                result['live_touch_cut']=live_cut(page,out)
                print('touch cut',result['live_touch_cut']['measurement'],flush=True)
            validate(not errors,errors)
            result['passed']=True
        finally:
            browser.close()
            result['errors']=errors
            (out/'result.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    parser.add_argument('out',type=Path)
    parser.add_argument('--chromium',required=True)
    parser.add_argument('--require-edge',action='store_true')
    parser.add_argument('--live-input',action='store_true')
    parser.add_argument('--rail-image',action='store_true',help='Save the same staged rail pass in the real viewport')
    run(parser.parse_args())
