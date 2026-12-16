"""Check a Snooker red-to-colour break through the real two-shot controls."""
import argparse
import hashlib
import json
import math
import re
import subprocess
from pathlib import Path

from playwright.sync_api import sync_playwright

from browser_checkpoint import SHOOT, UNDO, configure, open_game, preview, validate

PROBE = b"""
window.snookerChoiceProbe=(()=>{
  let state;
  const pos=b=>[b.id,b.x,b.z,b.vx,b.vz,b.wx,b.wz,b.wy,b.pocketed];
  function board(){
    return {phase:game.phase,turn:game.turn,scores:[...game.snkScores],run:game.snkBreak,onRed:game.snkOnRed,
      index:game.snkColorSeqIdx,angle:game.aimAngle,power:game.power,balls:game.balls.map(pos),
      target:$('snkTargetText').textContent,banner:$('broadcastBanner').hidden?'':$('broadcastBanner').textContent};
  }
  const snapshot=()=>game.balls.map(pos);
  function prepare(keepRed=false,reverse=false,legal=false){
    state?.dispose();
    setupRack();
    game.aiLevel='pvp';game.turn=1;game.phase='aiming';
    const spots={cue:[0,-.46],'red-1':[0,-.69],blue:[0,legal ? .64 : .57],
      black:legal?[1.22,-.31]:[0,.72],pink:[1.17,-.38]};
    for (const b of game.balls) {
      if (b.kind === 'color' && !spots[b.id]) spots[b.id] = [b.spotX,b.spotZ];
    }
    if(keepRed)spots['red-2']=[1.25,.43];
    const modeSign=reverse?-1:1;
    for(const b of game.balls){
      const p=spots[b.id];
      b.pocketed=!p;b.mesh.visible=b.shadow.visible=!!p;
      if(!p)continue;
      [b.x,b.z]=[p[0],modeSign*p[1]];
      b.vx=b.vz=b.wx=b.wz=b.wy=b.swerveX=b.swerveZ=0;
      b.mesh.position.set(b.x,game.ballR,b.z);b.shadow.position.set(b.x,.001,b.z);
    }
    clearTimeout(bannerTimer);$('broadcastBanner').hidden=true;
    state={rows:[],pending:null,touch:[],launch:[],frame:0};
    const hit=sfx.ballClick,rail=sfx.cushionHit,pocket=sfx.pocketDrop,cueHit=sfx.cueHit,finish=adjudicateTurnEnd;
    const tap=e=>state.touch.push([e.type,e.pointerType,e.isTrusted]);
    canvas.addEventListener('pointerdown',tap);
    function note(type,level){
      state.pending?.push([type,level??null,game.shotFirstHit?.id??null,game.shotPotted.map(b=>b.id),snapshot()]);
    }
    sfx.cueHit=function(power){state.pending=[];state.launch.push([power,game.aimAngle]);return cueHit.call(this,power);};
    sfx.ballClick=function(strength){note('ball',strength);return hit.call(this,strength);};
    sfx.cushionHit=function(strength){note('rail',strength);return rail.call(this,strength);};
    sfx.pocketDrop=function(){note('pocket');return pocket.call(this);};
    adjudicateTurnEnd=function(){
      const shot={trace:state.pending,physical:snapshot(),first:game.shotFirstHit?.id,
        pots:game.shotPotted.map(b=>b.id)};
      finish();shot.board=board();state.rows.push(shot);
    };
    state.dispose=()=>{
      sfx.ballClick=hit;sfx.cushionHit=rail;sfx.pocketDrop=pocket;sfx.cueHit=cueHit;
      adjudicateTurnEnd=finish;canvas.removeEventListener('pointerdown',tap);
    };
    updateScoreboardUI();renderPending=true;
  }
  function project(x,z){const p=new THREE.Vector3(x,game.ballR,z).project(camera);
    return {x:(1+p.x)*innerWidth/2,y:(1-p.y)*innerHeight/2};}
  function fast(keepRed,reverse,legal,hz){
    prepare(keepRed,reverse,legal);
    const enabled=sfx.enabled;sfx.setEnabled(false);
    const sign=reverse?-1:1;
    try {
      for(const [p,a] of [[12,-sign*Math.PI/2],[legal?18:28,sign*Math.PI/2]]){
        executeShot(p,a,0,0,0);
        for(let i=0;i<12*hz&&game.phase==='moving';i++)stepPhysics(1/hz);
      }
      return state.rows;
    }finally{state.dispose();state=null;sfx.setEnabled(enabled);setupRack();}
  }
  return {prepare,board,project,fast,
    settled:()=>camera.position.distanceToSquared(camDesired)<=.000001,
    result:()=>({rows:state.rows,touch:state.touch,launch:state.launch})};
})();
"""


def check(rows, changed, legal=False, keep_red=False):
    validate(len(rows) == 2, rows)
    red, color = rows
    b = red['board']
    validate(red['first'] == 'red-1' and red['pots'] == ['red-1']
             and b['scores'] == [1, 0] and b['turn'] == 1 and b['run'] == 1
             and not b['onRed'] and '任意彩球' in b['target'], red)
    b = color['board']
    want_color = 'blue' if legal else 'black'
    ball = next(p for p in b['balls'] if p[0] == want_color)
    validate(color['first'] == 'blue' and color['pots'] == [want_color] and not ball[-1]
             and b['phase'] == 'aiming' and b['onRed'] and b['index'] == 0
             and (('红球' if keep_red else '黄球') in b['target']), color)
    if legal:
        validate(b['scores'] == [6, 0] and b['turn'] == 1 and b['run'] == 6, color)
    elif changed:
        validate(b['scores'] == [1, 7] and b['turn'] == 2 and b['run'] == 0
                 and '黑球违例落袋' in b['banner'] and '+7' in b['banner'], color)
    else:
        validate(b['scores'] == [8, 0] and b['turn'] == 1 and b['run'] == 8
                 and '好球' in b['banner'], color)


def tap_world(page, x, z):
    p = page.evaluate('q=>window.snookerChoiceProbe.project(...q)', [x, z])
    validate(page.evaluate('q=>document.elementFromPoint(q.x,q.y)?.id==="webglCanvas"', p), p)
    page.touchscreen.tap(p['x'], p['y'])


def power(page, pct):
    slider = page.locator('#powerGaugeWrap')
    b = slider.bounding_box()
    page.touchscreen.tap(b['x'] + b['width']/2, b['y'] + b['height']*(1-pct/100))
    n = int(slider.get_attribute('aria-valuenow'))
    validate(abs(n-pct) <= 1, [n,pct])
    return n


def actual(page, out, changed):
    page.select_option('#aiDifficultySnooker', 'pvp', timeout=12000)
    page.evaluate('window.snookerChoiceProbe.prepare()')
    page.tap('[data-cam="top"]')
    page.tap('#btnResetSpin')
    page.wait_for_function('window.snookerChoiceProbe.settled()', timeout=15000)
    validate(page.locator('#snkTargetText').inner_text().find('红球') >= 0, 'initial red phase')
    strengths = []
    for i, z, pct in ((1, -.75, 12), (2, .48, 28)):
        tap_world(page, 0, z)
        a = page.evaluate('window.snookerChoiceProbe.board().angle')
        validate(abs(a-math.copysign(math.pi/2,z)) < .007, [z,a])
        strengths.append(power(page, pct))
        page.tap(SHOOT)
        print(f'Live shot {i}: gauge {strengths[-1]}%, angle {a:.6f}',flush=True)
        page.wait_for_function('n=>window.snookerChoiceProbe.result().rows.length===n', arg=i, timeout=55000)
        if i==1:
            validate('任意彩球' in page.locator('#snkTargetText').inner_text(), 'red did not unlock a colour')
            page.screenshot(path=out/'after-red.png')
    end = page.evaluate('window.snookerChoiceProbe.result()')
    check(end['rows'], changed)
    events = page.evaluate('events')
    validate(events.count(['pointerdown','touch',True]) == 2
             and events.count(['pointerup','touch',True]) == 2
             and end['touch'] == [['pointerdown','touch',True]]*2
             and len(end['launch']) == 2, [events,end])
    page.screenshot(path=out/'colour-ruling.png')
    page.tap(UNDO)
    undo=page.evaluate('window.snookerChoiceProbe.board()')
    validate(undo['scores'] == [1,0] and undo['turn'] == 1 and undo['run'] == 1
             and not undo['onRed'] and '任意彩球' in undo['target'],undo)
    validate(not next(b for b in undo['balls'] if b[0]=='black')[-1], undo)
    return {**end,'shoot':events,'gauge':strengths,'undo':undo}


def run(args):
    root=args.root.resolve();out=args.out.resolve();out.mkdir()
    paths=preview(root)
    if args.reference_app:
        validate(re.fullmatch('[0-9a-f]{40}',args.reference_app), 'exact local commit required')
        diff=subprocess.check_output(['git','-C',str(root),'diff','--name-only',args.reference_app,
                                      '--','tools/billiards-3d/web'],text=True).splitlines()
        validate(set(diff) <= {'tools/billiards-3d/web/app.js'},diff)
        paths['app.js']=subprocess.check_output(['git','-C',str(root),'show',
                                                args.reference_app+':tools/billiards-3d/web/app.js'])
    result={'app_sha256':hashlib.sha256(paths['app.js']).hexdigest(),'samples':[]}
    errors=[]
    paths['app.js']+=PROBE
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=args.chromium,headless=True,
            args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
        page=browser.new_context(viewport={'width':812,'height':375},has_touch=True,
                                 is_mobile=True,locale='zh-CN',service_workers='block').new_page()
        result['chromium']=browser.version
        configure(page,paths,errors)
        try:
            open_game(page)
            for keep in (False,True):
                for reverse in (False,True):
                    for legal in (False,True):
                        for hz in (30,240):
                            params=[keep,reverse,legal,hz]
                            rows=page.evaluate('q=>window.snookerChoiceProbe.fast(...q)',params)
                            check(rows,args.require_ruling,legal,keep)
                            result['samples'].append({'params':params,'rows':rows})
            print('Chromium fixed-step cases',len(result['samples']),flush=True)
            result['live']=actual(page,out,args.require_ruling)
            validate(not errors,errors);result['passed']=True
        finally:
            browser.close();result['errors']=errors
            (out/'result.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('root',type=Path);p.add_argument('out',type=Path)
    p.add_argument('--chromium',required=True);p.add_argument('--reference-app')
    p.add_argument('--require-ruling',action='store_true')
    run(p.parse_args())
