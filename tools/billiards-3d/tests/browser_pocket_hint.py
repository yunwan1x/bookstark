"""Check the informational ring against true first events on both input layouts."""
import argparse
import hashlib
import json
import statistics
from pathlib import Path

from playwright.sync_api import sync_playwright

from browser_checkpoint import MODE8, URL, configure, open_game, preview, validate


PROBE = b"""
window.guideProbe=(()=>{
  let pose;
  const layout=()=>game.balls.map(b=>[b.x,b.z,b.vx,b.vz,b.pocketed]);
  function prepare(which){
    setupRack();
    const cue=getCueBall(), object=game.balls.find(b=>game.mode==='eightball'?b.poolNum===1:b.id==='red-1');
    const blocker=game.balls.find(b=>game.mode==='eightball'?b.poolNum===2:b.id==='red-2');
    const r=game.ballR,X=game.tableW/2,Z=game.tableH/2;
    const jaw=which==='jaw', corner=which==='clear-corner'||jaw;
    const x=jaw?X-1.18*game.pocketR+.90*r:corner?X-.63:.30;
    const z=jaw?Z-.45:corner?Z-.48:-.10;
    const toX=jaw?x:corner?X+.012:which==='miss'?.19:0;
    const toZ=Z+(corner?.012:.022);
    const angle=Math.atan2(toZ-z,toX-x), dx=Math.cos(angle), dz=Math.sin(angle);
    for(const b of game.balls){b.pocketed=true;b.mesh.visible=false;b.shadow.visible=false;}
    respotBall(cue,x-.28*dx,z-.28*dz);
    respotBall(object,x,z);
    const shift=which==='block'?0:which==='edge-block'?1.97*r:which==='off-lane'?2.4*r:null;
    if(shift!==null)respotBall(blocker,x+dx*.24-dz*shift,z+dz*.24+dx*shift);
    clearTimeout(bannerTimer);$('broadcastBanner').hidden=true;updateScoreboardUI();
    pose={cue,object,angle,dx,dz,point:new THREE.Vector3(x-r*dx,r,z-r*dz),pointer:null};
  }
  function view(){
    const before=JSON.stringify([layout(),game.aimAngle,game.power,game.turn,game.phase]);
    const pred=computeAimPrediction(game.aimAngle);
    const after=JSON.stringify([layout(),game.aimAngle,game.power,game.turn,game.phase]);
    return {target:pred?.hitBall?.id??null,hint:pred?.targetPocket??null,
      targetLen:pred?.targetLen,visual:pocketHighlightRing.visible,aim:game.aimAngle,
      requested:pose.angle,pointer:pose.pointer,stateUnchanged:before===after};
  }
  function compare(which){
    prepare(which);
    game.aimAngle=pose.angle;
    updateGuides3D(performance.now());
    const observed=view(), samples=[];
    for(let batch=0;batch<5;batch++){
      const start=performance.now();
      for(let i=0;i<1200;i++)computeAimPrediction(pose.angle);
      samples.push((performance.now()-start)/1200);
    }
    const hit=sfx.cushionHit,drop=sfx.pocketDrop,ball=sfx.ballClick;
    const ai=game.aiLevel, enabled=sfx.enabled;
    let event=null;
    sfx.cushionHit=()=>{event??='rail';};sfx.pocketDrop=()=>{event??='pocket';};sfx.ballClick=()=>{event??='ball';};
    game.aiLevel='pvp';sfx.setEnabled(false);game.phase='moving';
    pose.object.vx=pose.object.wx=1.5*pose.dx;pose.object.vz=pose.object.wz=1.5*pose.dz;
    try{for(let i=0;i<720&&!event&&game.phase==='moving';i++)stepPhysics(1/480);}
    finally{sfx.cushionHit=hit;sfx.pocketDrop=drop;sfx.ballClick=ball;game.aiLevel=ai;sfx.setEnabled(enabled);setupRack();}
    return {...observed,event,samples};
  }
  return {prepare,view,compare,arm(type){
    $('webglCanvas').addEventListener(type,e=>{pose.pointer=[e.pointerType,e.isTrusted];},{once:true});
  }, point(){const p=pose.point.clone().project(camera);return {x:(1+p.x)*innerWidth/2,y:(1-p.y)*innerHeight/2};}};
})();
"""

CASES = {
    'miss': ('rail', False), 'block': ('ball', False), 'edge-block': ('ball', False),
    'jaw': ('rail', False), 'off-lane': ('pocket', True),
    'clear-middle': ('pocket', True), 'clear-corner': ('pocket', True),
}


def two_frames(page):
    page.evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')


def trusted(page, out, kind, case, expect, shot_image=False):
    page.evaluate('x=>window.guideProbe.prepare(x)',case)
    two_frames(page)
    page.evaluate('t=>window.guideProbe.arm(t)', 'pointerdown' if kind=='touch' else 'pointermove')
    p=page.evaluate('window.guideProbe.point()')
    if kind=='touch': page.touchscreen.tap(p['x'],p['y'])
    else: page.mouse.move(p['x'],p['y'])
    two_frames(page)
    row=page.evaluate('window.guideProbe.view()')
    validate(row['pointer']==[kind,True] and row['target'] and abs(row['aim']-row['requested'])<.025
             and row['visual']==expect and row['stateUnchanged'],row)
    if shot_image: page.screenshot(path=out/f'{kind}-{case}.png')
    return row


def run(args):
    out=args.out.resolve(); out.mkdir()
    paths=preview(args.root.resolve()); errors=[]
    result={'app_sha256':hashlib.sha256(paths['app.js']).hexdigest()}
    paths['app.js']+=PROBE
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=args.chromium,headless=True,
            args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
        result['chromium']=browser.version
        try:
            context=browser.new_context(viewport={'width':390,'height':844},has_touch=True,
                                        is_mobile=True,locale='zh-CN',service_workers='block')
            page=context.new_page(); configure(page,paths,errors); open_game(page)
            for mode in ('snooker','eightball'):
                if mode=='eightball':page.tap(MODE8)
                page.tap('[data-cam="top"]')
                rows={};result[mode]=rows
                for label,(event,hint) in CASES.items():
                    row=page.evaluate('which=>window.guideProbe.compare(which)',label); rows[label]=row
                    validate(row['event']==event and row['stateUnchanged'] and row['target'],row)
                    if args.require_hint: validate(bool(row['hint'])==hint and row['visual']==hint,row)
                print(mode,[(label,row['event'],row['visual'],round(statistics.median(row['samples'])*1000,2))
                            for label,row in rows.items()],flush=True)
            result['portrait_touch']={c:trusted(page,out,'touch',c,not args.require_hint if c=='miss' else True)
                                      for c in ('miss','clear-middle')}
            context.close()
            context=browser.new_context(viewport={'width':1280,'height':720},locale='zh-CN',service_workers='block')
            page=context.new_page();configure(page,paths,errors);page.goto(URL+'index.html')
            page.wait_for_function("document.querySelector('#snkOpponentName').textContent.includes('若岚')")
            validate(page.evaluate("matchMedia('(pointer:fine)').matches"),'not fine pointer')
            validate(page.evaluate("!!document.querySelector('canvas').getContext('webgl2')"),'no desktop WebGL2')
            page.click('[data-cam="top"]')
            result['wide_mouse']={c:trusted(page,out,'mouse',c,not args.require_hint if c=='miss' else True,True)
                                  for c in ('miss','clear-middle')}
            validate(not errors,errors);result['passed']=True
        finally:
            browser.close();result['errors']=errors
            (out/'result.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('root',type=Path);p.add_argument('out',type=Path)
    p.add_argument('--chromium',required=True);p.add_argument('--require-hint',action='store_true')
    run(p.parse_args())
