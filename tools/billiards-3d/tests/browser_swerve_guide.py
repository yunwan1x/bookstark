"""A real-browser check for aim guidance on physically bending cue shots."""
import argparse
import hashlib
import json
import math
import re
import subprocess
from pathlib import Path

from playwright.sync_api import sync_playwright

from browser_checkpoint import MODE8, SHOOT, configure, menu_action, open_game, preview, validate


PROBE = b"""
window.swerveProbe=(()=>{
  let pose, watch;
  function snapshot(b){return [b.x,b.z,b.vx,b.vz,b.wx,b.wz,b.wy,b.swerveX,b.swerveZ,b.pocketed];}
  function prepare(sign,flat=false){
    watch?.reset();
    setupRack();
    const cue=getCueBall(),target=game.balls.find(b=>game.mode==='eightball'?b.poolNum===1:b.id==='red-1');
    for(const b of game.balls){b.pocketed=true;b.mesh.visible=false;b.shadow.visible=false;}
    respotBall(cue,0,sign*(flat?.21:-.53));
    respotBall(target,0,sign*(flat?.46:.27));
    cue.spotX=cue.x;cue.spotZ=cue.z;
    clearTimeout(bannerTimer);$('broadcastBanner').hidden=true;updateScoreboardUI();
    const angle=sign*Math.PI/2;
    pose={cue,target,angle,point:new THREE.Vector3(0,game.ballR,sign*.03),pointer:null,inputs:[]};
    return angle;
  }
  function observe(){
    const {cue,target}=pose;
    const before=JSON.stringify([snapshot(cue),snapshot(target)]);
    const clearance=cueClearance(game,cue,game.aimAngle,game.spinX,game.spinY,game.elevDeg).elevation;
    const p=computeAimPrediction(game.aimAngle);
    const pos=aimLineMesh.geometry.attributes.position.array;
    const drawnX=(pos[6]+pos[9])/2,drawnZ=(pos[8]+pos[11])/2;
    return {requested:game.elevDeg,clearance,spinX:game.spinX,spinY:game.spinY,power:game.power,
      angle:game.aimAngle,desired:pose.angle,hit:p?.hitBall?.id??null,pot:p?.targetPocket??null,
      initial:!!p?.initialOnly,aimLength:Math.hypot(drawnX-cue.x,drawnZ-cue.z),
      shown:{ghost:ghostBallMesh.visible,ghostRing:ghostRingMesh.visible,object:targetLineMesh.visible,
        deflect:deflectLineMesh.visible,pocket:pocketHighlightRing.visible},
      unchanged:before===JSON.stringify([snapshot(cue),snapshot(target)]),pointer:pose.pointer,inputs:pose.inputs};
  }
  function arm(){
    watch?.reset();
    const hit=sfx.ballClick,drop=sfx.pocketDrop,rail=sfx.cushionHit,strike=sfx.cueHit;
    const events=[], launch=[];
    const note=(type)=>{if(events.length<8)events.push({type,first:game.shotFirstHit?.id??null,
      cue:snapshot(pose.cue),target:snapshot(pose.target)});};
    sfx.cueHit=function(strength){launch.push(snapshot(pose.cue));return strike.call(this,strength);};
    sfx.ballClick=function(strength){note('ball');return hit.call(this,strength);};
    sfx.cushionHit=function(strength){note('rail');return rail.call(this,strength);};
    sfx.pocketDrop=function(){note('pocket');return drop.call(this);};
    watch={events,launch,reset(){sfx.ballClick=hit;sfx.cushionHit=rail;sfx.pocketDrop=drop;sfx.cueHit=strike;watch=null;}};
    return watch;
  }
  function trial(sign,side,elev,power,flat){
    prepare(sign,flat);
    game.aimAngle=pose.angle;
    game.spinX=side;game.spinY=0;game.elevDeg=elev;game.power=power;
    updateGuides3D(performance.now());
    const guide=observe(), audit=arm(), enabled=sfx.enabled, ai=game.aiLevel;
    game.aiLevel='pvp';sfx.setEnabled(false);
    executeShot(power,pose.angle,side,0,elev);
    try{
      for(let i=0;i<1450&&game.phase==='moving';i++)stepPhysics(1/480);
      return {guide,physics:{events:audit.events,launch:audit.launch,final:[snapshot(pose.cue),snapshot(pose.target)]}};
    }finally{audit.reset();sfx.setEnabled(enabled);game.aiLevel=ai;setupRack();}
  }
  function thresholdFixture(){
    prepare(1,true);
    game.aimAngle=pose.angle;game.spinX=.03;game.spinY=0;game.elevDeg=4;
    $('elevSlider').value=4;updateSpinUI();
  }
  return {prepare,arm,trial,observe,thresholdFixture,
    settled(){return camera.position.distanceToSquared(camDesired)<=0.000001 && !renderPending && !renderer.shadowMap.needsUpdate;},
    tapWatch(){
      $('webglCanvas').addEventListener('pointerdown',e=>{pose.pointer=[e.pointerType,e.isTrusted];},{once:true});
      $('cueBallPad').addEventListener('pointerdown',e=>pose.inputs.push(['spin',e.pointerType,e.isTrusted]),{once:true});
      $('elevSlider').addEventListener('input',e=>pose.inputs.push(['elev',e.isTrusted]),{once:true});
    }, project(){const p=pose.point.clone().project(camera);return {x:(1+p.x)*innerWidth/2,y:(1-p.y)*innerHeight/2};},
    shot(){return {first:watch?.events?.[0]??null,launch:watch?.launch?.[0]??null,
        firstHit:game.shotFirstHit?.id??null,phase:game.phase};},
  };
})();
"""

CASES = {
    'neutral-high':(0,25,24,False), 'right':(.84,25,24,False),
    'left':(-.84,25,24,False), 'faster':(.72,25,45,False),
    'rail-raises':(.72,0,24,False), 'flat-side':(.72,0,24,True),
    'tiny-below':(.0005,25,24,False), 'tiny-above':(.00115,25,24,False),
}


def visual(guide, suppress):
    validate(guide['unchanged'], guide)
    if suppress:
        validate(guide['initial'] and not guide['hit'] and guide['pot'] is None and
                 not any(guide['shown'].values()) and .005<guide['aimLength']<.231,guide)
    else:
        validate(not guide['initial'] and guide['hit'] and guide['pot'] and all(guide['shown'].values()),guide)


def analyse(row, strict):
    label=row['name'];guide=row['guide'];physics=row['physics']; launch=physics['launch'][0]; first=physics['events'][0]
    active=max(abs(launch[7]),abs(launch[8]))>.001
    validate(active==(label in {'right','left','faster','rail-raises','tiny-above'}),row)
    visual(guide,strict and active)
    if label in ('right','left'):
        validate(first['type']=='rail' and first['first'] is None and not physics['final'][1][-1],row)
    if label in ('neutral-high','flat-side','tiny-below','tiny-above'):
        validate(first['type']=='ball' and physics['final'][1][-1],row)
    if label=='rail-raises':validate(guide['requested']==0 and guide['clearance']>3,row)
    if label=='flat-side':validate(guide['requested']==0 and guide['clearance']<=3,row)
    return active


def frames(page):
    page.evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')


def raise_stick(page):
    slider=page.locator('#elevSlider');b=slider.bounding_box()
    orientation=slider.evaluate('e=>[getComputedStyle(e).writingMode,getComputedStyle(e).direction]')
    if orientation[0]=='horizontal-tb':
        sign=1 if orientation[1]=='ltr' else -1
        page.touchscreen.tap(b['x']+b['width']/2+sign*(b['width']/2-1),b['y']+b['height']/2)
    else:
        sign=-1 if orientation[1]=='rtl' else 1
        page.touchscreen.tap(b['x']+b['width']/2,b['y']+b['height']/2+sign*(b['height']/2-1))
    if slider.input_value()!='25':
        slider.focus();page.keyboard.press('End')
    validate(slider.input_value()=='25','range control did not reach 25°')


def side_spin(page):
    point=page.locator('#cueBallPad').evaluate("""pad=>{
      const b=pad.getBoundingClientRect();
      for(const fraction of [.07,.08,.09,.93,.92,.91])for(const row of [.5,.47,.53]){
        const x=b.x+b.width*fraction,y=b.y+b.height*row;
        if(document.elementFromPoint(x,y)?.closest('#cueBallPad')===pad)return {x,y};
      }
      return null;
    }""")
    validate(point,'the visible spin pad has no reachable high-sidespin point')
    page.touchscreen.tap(point['x'],point['y'])
    frames(page)


def power_threshold(page, strict):
    # Controlled tiny sidespin; only real gauge taps change the strength.
    page.evaluate('window.swerveProbe.thresholdFixture()')
    frames(page)
    page.wait_for_function('window.swerveProbe.settled()',timeout=15000)
    b=page.locator('#powerGaugeWrap').bounding_box()
    out=[]
    for where in (.985,.015,.985):
        page.touchscreen.tap(b['x']+b['width']/2,b['y']+b['height']*where)
        frames(page)
        out.append(page.evaluate('window.swerveProbe.observe()'))
    low,high,back=out
    validate(low['power']==back['power']==5 and high['power']>=96 and
             all(r['clearance']==4 and r['spinX']==.03 and abs(r['angle']-math.pi/2)<1e-7 for r in out),out)
    visual(low,False);visual(high,strict);visual(back,False)
    return out


def live_case(page,out,name,strict):
    menu_action(page, '#aiDifficultySnooker' if name=='snooker' else '#aiDifficultySelect','pvp')
    page.evaluate('window.swerveProbe.prepare(1)')
    menu_action(page, '[data-cam="top"]');page.tap('#btnResetSpin')
    page.evaluate('window.swerveProbe.tapWatch()')
    raise_stick(page)
    power=page.locator('#powerGaugeWrap').bounding_box()
    page.touchscreen.tap(power['x']+power['width']/2,power['y']+power['height']*.76)
    frames(page)
    p=page.evaluate('window.swerveProbe.project()')
    page.touchscreen.tap(p['x'],p['y']);frames(page)
    direct=page.evaluate('window.swerveProbe.observe()')
    visual(direct,False)
    validate(direct['pointer']==['touch',True] and abs(direct['angle']-math.pi/2)<.023 and
             22<=direct['power']<=26 and direct['clearance']>=24.99,direct)
    side_spin(page)
    angled=page.evaluate('window.swerveProbe.observe()');visual(angled,strict)
    validate(abs(angled['spinX'])>.80 and angled['clearance']>=24.99 and
             ['spin','touch',True] in angled['inputs'] and ['elev',True] in angled['inputs'],angled)
    page.screenshot(path=out/f'{name}-bending-guide.png')
    page.tap('#btnResetSpin');frames(page)
    reset=page.evaluate('window.swerveProbe.observe()');visual(reset,False)
    validate(abs(reset['spinX'])<.001 and abs(reset['angle']-direct['angle'])<1e-9,reset)
    raise_stick(page);side_spin(page)
    page.evaluate('window.swerveProbe.arm() && true')
    page.tap(SHOOT)
    page.wait_for_function('window.swerveProbe.shot().first!==null',timeout=45000)
    actual=page.evaluate('window.swerveProbe.shot()')
    ev=page.evaluate('events')
    validate(actual['first']['type']=='rail' and actual['first']['first'] is None and
             ['pointerdown','touch',True] in ev and ['pointerup','touch',True] in ev,actual)
    return {'straight':direct,'bending':angled,'reset':reset,'railContact':actual,'events':ev}


def run(args):
    out=args.out.resolve();out.mkdir();root=args.root.resolve();paths=preview(root);errors=[]
    if args.reference_app:
        validate(re.fullmatch('[0-9a-f]{40}',args.reference_app),'an exact local commit is required')
        changed=subprocess.check_output(['git','-C',str(root),'diff','--name-only',args.reference_app,
                                         '--','tools/billiards-3d/web'],text=True).splitlines()
        validate(set(changed)<= {'tools/billiards-3d/web/app.js'},changed)
        paths['app.js']=subprocess.check_output(['git','-C',str(root),'show',
                                                 args.reference_app+':tools/billiards-3d/web/app.js'])
    result={'app_sha256':hashlib.sha256(paths['app.js']).hexdigest()};paths['app.js']+=PROBE
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=args.chromium,headless=True,
            args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
        result['chromium']=browser.version
        page=browser.new_context(viewport={'width':812,'height':375},has_touch=True,is_mobile=True,
                                 locale='zh-CN',service_workers='block').new_page();configure(page,paths,errors)
        try:
            open_game(page)
            for mode in ('snooker','eightball'):
                if mode=='eightball':menu_action(page, MODE8)
                menu_action(page, '[data-cam="top"]')
                rows=[];result[mode]=rows
                for name,params in CASES.items():
                    for sign in (1,-1):
                        row={'name':name,'sign':sign,**page.evaluate('x=>window.swerveProbe.trial(...x)',[sign,*params])}
                        rows.append(row);row['powered_swerve']=analyse(row,args.require_swerve)
                print(mode,[(r['name'],round(r['guide']['clearance'],2),r['powered_swerve'],
                             r['physics']['events'][0]['type'],r['guide']['shown']['pocket']) for r in rows if r['sign']==1],flush=True)
                if args.live_input:
                    result[mode+'_power']=power_threshold(page,args.require_swerve)
                    result[mode+'_live']=live_case(page,out,mode,args.require_swerve)
            validate(not errors,errors);result['passed']=True
        finally:
            browser.close();result['errors']=errors
            (out/'result.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('root',type=Path);p.add_argument('out',type=Path);p.add_argument('--chromium',required=True)
    p.add_argument('--require-swerve',action='store_true');p.add_argument('--live-input',action='store_true')
    p.add_argument('--reference-app',help='Exact local commit of app.js; all other web assets must match')
    run(p.parse_args())
