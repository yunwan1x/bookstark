"""Check ordered physical cue/rail events and the eight-ball free-placement UI."""
import argparse
import hashlib
import json
import math
import re
import subprocess
from pathlib import Path

from playwright.sync_api import sync_playwright

from browser_checkpoint import MODE8, SHOOT, UNDO, configure, menu_action, low_power, open_game, preview, validate


CASES = {
    'soft': ([0,0],[.18,0],0,5,['ball']),
    'pre-only': ([0,.52],[.27,.43],math.pi/4,5,['rail','ball']),
    'post-rail': ([0,.3],[.20,.57],math.atan2(.27,.20),8,['ball','rail']),
    'cue-rail': ([.30,.48],[.374,.55],math.pi/2,5,['ball','rail']),
    'jaw': ([.0807,.22],[.0807,.42],math.pi/2,8,['ball','rail']),
    'same-frame-post': ([.35,.5366],[.35,.6187],math.pi/2,5,['ball','rail']),
    'same-frame-pre': ([.30,.61899],[.3833,.61399],math.pi/4,5,['rail','ball']),
    'pot': ([0,.32],[0,.52],math.pi/2,10,['ball','pocket']),
    'soft-break': ([0,0],[.18,0],0,5,['ball']),
    'scratch': ([0,.30],[.70,0],math.pi/2,12,['pocket']),
    'wrong-first': ([0,0],[.18,0],0,5,['ball']),
    'eight-wins': ([0,.32],[0,.52],math.pi/2,10,['ball','pocket']),
}

for name,gap in (('touch-tie',0),('touch-first-clear',-.0004),('rail-first-clear',.0006)):
    CASES[name]=([.35-.10*math.cos(math.pi/6),.619+gap-.05],
                 [.35+math.sqrt(.082**2-.010**2),.619+gap-.010],math.pi/6,5,['rail','ball'])

PROBE = b"""
window.railFoulProbe=(()=>{
  let session;
  const pos=b=>[b.x,b.z,b.vx,b.vz,b.wx,b.wz,b.wy,b.pocketed];
  const board=()=>({phase:game.phase,turn:game.turn,cam:game.camMode,p8:[...game.p8Groups],
    frames:[...game.p8Frames],score:[...game.snkScores],cue:pos(getCueBall()),object:pos(session.object),
    hint:!$('placementHint').hidden,banner:$('broadcastBanner').textContent,
    disabled:$('btnShootNow').disabled,railFlag:game.shotRailAfterContact??null,breakShot:game.isBreakShot});
  function place(name,cpos,opos,angle,power,sx=1,sz=1){
    session?.dispose?.();setupRack();
    const cue=getCueBall(),eight=game.mode==='eightball';
    const number=name==='wrong-first'?9:name==='eight-wins'?8:1;
    const object=game.balls.find(b=>eight?b.poolNum===number:b.id==='red-1');
    for(const b of game.balls){b.pocketed=true;b.mesh.visible=false;b.shadow.visible=false;}
    function seed(b,[x,z]){
      // Valid non-overlapping balls can finish a previous shot closer than
      // the separate free-placement margin. Keep those exact ordered poses.
      b.x=x*sx;b.z=z*sz;
      b.vx=b.vz=b.wx=b.wz=b.wy=b.swerveX=b.swerveZ=0;
      b.pocketed=false;b.mesh.visible=true;b.shadow.visible=true;
      b.mesh.position.set(b.x,game.ballR,b.z);b.shadow.position.set(b.x,.001,b.z);
    }
    seed(cue,cpos);seed(object,opos);
    if(name==='wrong-first')seed(game.balls.find(b=>b.poolNum===1),[-.71,-.29]);
    game.isBreakShot=name==='soft-break';
    if(['wrong-first','eight-wins'].includes(name))game.p8Groups=['solids','stripes'];
    game.aiLevel='pvp';game.turn=1;game.phase='aiming';game.p8Frames=[0,0];game.snkScores=[0,0];
    clearTimeout(bannerTimer);$('broadcastBanner').hidden=true;
    session={object,cue,angle:Math.atan2(sz*Math.sin(angle),sx*Math.cos(angle)),power,trace:[],taps:[]};
    updateScoreboardUI();updateTurnControls();renderPending=true;
  }
  function instrument(){
    const hit=sfx.ballClick,rail=sfx.cushionHit,pocket=sfx.pocketDrop,finish=adjudicateTurnEnd;
    session.marker=0;
    function note(kind,strength){session.trace.push({kind,strength,frame:session.marker,
      after:Boolean(game.shotFirstHit),x:pos(session.cue),o:pos(session.object)});}
    sfx.ballClick=function(s){note('ball',s);return hit.call(this,s);};
    sfx.cushionHit=function(s){note('rail',s);return rail.call(this,s);};
    sfx.pocketDrop=function(){note('pocket');return pocket.call(this);};
    adjudicateTurnEnd=function(){session.beforeSettlement={cue:pos(session.cue),object:pos(session.object)};return finish();};
    session.dispose=()=>{ sfx.ballClick=hit;sfx.cushionHit=rail;sfx.pocketDrop=pocket;
      adjudicateTurnEnd=finish;session.dispose=null; };
  }
  function sample(spec,rate){
    place(...spec);instrument();
    const enabled=sfx.enabled;sfx.setEnabled(false);
    try {
      game.aimAngle=session.angle;
      executeShot(session.power,session.angle,0,0,0);
      for(;session.marker<8*rate&&game.phase==='moving';session.marker++)stepPhysics(1/rate);
      return {trace:session.trace,physical:session.beforeSettlement,board:board()};
    }finally{session.dispose();sfx.setEnabled(enabled);setupRack();}
  }
  function project(x,z){const p=new THREE.Vector3(x,game.ballR,z).project(camera);return {x:(1+p.x)*innerWidth/2,y:(1-p.y)*innerHeight/2};}
  return {sample,place,instrument,board,project,
    settled(){return camera.position.distanceToSquared(camDesired)<=0.000001;},
    objectPoint(){return project(session.object.x,session.object.z);},
    watch(){ $('webglCanvas').addEventListener('pointerdown',e=>session.taps.push([e.pointerType,e.isTrusted])); },
    taps(){return session.taps;},
  };
})();
"""


def spec(name,sx=1,sz=1):
    c,o,a,p,_=CASES['soft' if name=='snooker-soft' else name]
    return [name,c,o,a,p,sx,sz]


def verify(name,row,strict):
    b=row['board'];e=row['trace'];expected=CASES['soft' if name=='snooker-soft' else name][4]
    observed=[v['kind'] for v in e][:2 if name=='same-frame-post' else None]
    validate((sorted(observed)==['ball','rail'] if name=='touch-first-clear' else observed==expected)
             and row['physical'],row)
    if name.startswith('same-frame'):validate(e[0]['frame']==e[1]['frame'],row)
    if name in ('soft','pre-only','same-frame-pre','rail-first-clear'):
        validate(b['phase']==('ball_in_hand' if strict else 'aiming') and b['turn']==2,row)
        if strict:validate(b['railFlag'] is False and b['hint'] and '首碰后未碰库' in b['banner'],row)
    elif name in ('scratch','wrong-first'):
        validate(b['phase']=='ball_in_hand' and b['turn']==2 and
                 ('母球落袋' if name=='scratch' else '首球误击') in b['banner'],row)
    elif name=='eight-wins':validate(b['phase']=='gameover' and b['frames']==[1,0],row)
    elif name=='pot':validate(b['phase']=='aiming' and b['turn']==1 and b['p8']==['solids','stripes'],row)
    else:
        validate(b['phase']=='aiming' and b['turn']==2 and not b['hint'],row)
        if strict and name in ('post-rail','cue-rail','jaw','same-frame-post','touch-tie','touch-first-clear'):
            validate(b['railFlag'] is True,row)
            if name not in ('touch-tie','touch-first-clear'):
                validate(next(v for v in e if v['kind']=='rail')['after'],row)


def frames(page):
    page.evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')


def tap_point(page,point):
    page.touchscreen.tap(point['x'],point['y'])
    frames(page)


def live(page,out,strict):
    menu_action(page, '#aiDifficultySelect','pvp')
    page.evaluate('s=>window.railFoulProbe.place(...s)',spec('soft'))
    page.evaluate('window.railFoulProbe.watch();window.railFoulProbe.instrument()')
    menu_action(page, '[data-cam="top"]');page.tap('#btnResetSpin');low_power(page);frames(page)
    page.wait_for_function('window.railFoulProbe.settled()',timeout=15000)
    tap_point(page,page.evaluate('window.railFoulProbe.project(.30,0)'))
    menu_action(page, '[data-cam="tactical"]');frames(page)
    initial=page.evaluate('window.railFoulProbe.board()')
    page.tap(SHOOT)
    page.wait_for_function('window.railFoulProbe.board().turn===2',timeout=45000)
    outcome=page.evaluate('window.railFoulProbe.board()')
    shots=page.evaluate('events')
    validate(['pointerdown','touch',True] in shots and ['pointerup','touch',True] in shots,shots)
    page.screenshot(path=out/'eightball-touch-ruling.png')
    result={'initial':initial,'outcome':outcome,'shoot':shots}
    if not strict:
        validate(outcome['phase']=='aiming' and not outcome['hint'] and outcome['cam']=='tactical',outcome)
        return result
    validate(outcome['phase']=='ball_in_hand' and outcome['cam']=='top' and outcome['hint']
             and outcome['disabled'] and '首碰后未碰库' in outcome['banner'],outcome)
    page.wait_for_function('window.railFoulProbe.settled()',timeout=15000)
    tap_point(page,page.evaluate('window.railFoulProbe.objectPoint()'))
    reject=page.evaluate('window.railFoulProbe.board()')
    validate(reject['phase']=='ball_in_hand' and reject['cue']==outcome['cue'],reject)
    tap_point(page,page.evaluate('window.railFoulProbe.project(-.50,-.23)'))
    placed=page.evaluate('window.railFoulProbe.board()')
    validate(placed['phase']=='aiming' and placed['cam']=='tactical' and placed['turn']==2
             and math.dist(placed['cue'][:2],(-.50,-.23))<.025 and not placed['disabled'],placed)
    menu_action(page, UNDO); undo=page.evaluate('window.railFoulProbe.board()')
    validate(undo['phase']=='aiming' and undo['turn']==1 and undo['cue']==initial['cue']
             and undo['object']==initial['object'] and undo['railFlag'] is False,undo)
    page.tap(SHOOT);page.wait_for_function('window.railFoulProbe.board().phase==="ball_in_hand"',timeout=45000)
    taps=page.evaluate('window.railFoulProbe.taps()')
    validate(len(taps)>=3 and all(t==['touch',True] for t in taps),taps)
    return {**result,'occupied':reject,'placed':placed,'undo':undo,'replay':page.evaluate('window.railFoulProbe.board()')}


def run(args):
    root=args.root.resolve();out=args.out.resolve();out.mkdir();paths=preview(root);errors=[]
    if args.reference_app:
        validate(re.fullmatch('[0-9a-f]{40}',args.reference_app),'an exact local commit is required')
        changed=subprocess.check_output(['git','-C',str(root),'diff','--name-only',args.reference_app,
                                         '--','tools/billiards-3d/web'],text=True).splitlines()
        validate(set(changed)<= {'tools/billiards-3d/web/app.js'},changed)
        paths['app.js']=subprocess.check_output(['git','-C',str(root),'show',args.reference_app+':tools/billiards-3d/web/app.js'])
    result={'app_sha256':hashlib.sha256(paths['app.js']).hexdigest()}; paths['app.js']+=PROBE
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=args.chromium,headless=True,
            args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
        result['chromium']=browser.version;page=browser.new_context(viewport={'width':812,'height':375},
                                    has_touch=True,is_mobile=True,locale='zh-CN',service_workers='block').new_page()
        configure(page,paths,errors)
        try:
            open_game(page)
            control=page.evaluate('q=>window.railFoulProbe.sample(q,240)',spec('snooker-soft'))
            verify('snooker-soft',control,args.require_rail);result['snooker']=control
            menu_action(page, MODE8)
            result['eightball']=[]
            for name in CASES:
                for sign in (1,-1):
                    for rate in (30,240):
                        row=page.evaluate('q=>window.railFoulProbe.sample(...q)',[spec(name,sign,sign),rate])
                        result['eightball'].append({'name':name,'sign':sign,'rate':rate,**row})
                        verify(name,row,args.require_rail)
                print(name, row['board']['phase'],[e['kind'] for e in row['trace']],flush=True)
            if args.live_input:result['live']=live(page,out,args.require_rail)
            validate(not errors,errors);result['passed']=True
        finally:
            browser.close();result['errors']=errors
            (out/'result.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('root',type=Path);p.add_argument('out',type=Path);p.add_argument('--chromium',required=True)
    p.add_argument('--reference-app',help='Exact local commit of app.js; all other web assets must match')
    p.add_argument('--require-rail',action='store_true');p.add_argument('--live-input',action='store_true')
    run(p.parse_args())
