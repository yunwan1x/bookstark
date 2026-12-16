"""Deterministic engine probes inside the real Chromium billiards page.

Test-only instrumentation isolates shots, contacts and rail/pocket geometry.
It is not hardware, rules, or calibration evidence.
"""
import argparse
import hashlib
import json
from pathlib import Path

from playwright.sync_api import sync_playwright

from browser_checkpoint import MODE8, SHOOT, configure, menu_action, open_game, preview, validate


PROBE = b"""
window.prepareLiveDraw = () => {
  setupRack();
  const cue=getCueBall(), target=game.balls.find(b=>b.poolNum===1);
  for(const ball of game.balls){
    ball.pocketed=true;
    ball.mesh.visible=false;
    ball.shadow.visible=false;
  }
  respotBall(cue,-.19,0);
  respotBall(target,0,0);
  game.aimAngle=0;
  updateScoreboardUI();
};
window.liveDrawState = () => ({
  x:getCueBall().x,vx:getCueBall().vx,phase:game.phase,hit:game.shotFirstHit?.id,
  spin:game.spinY,power:game.power,
});
window.runBilliardsPhysicsProbe = () => {
  const dt=1/120;
  const mode=game.mode;
  const originalAI=game.aiLevel, soundEnabled=sfx.enabled;
  game.aiLevel='pvp';
  sfx.setEnabled(false);
  const pack=(ball)=>({x:ball.x,z:ball.z,vx:ball.vx,vz:ball.vz,wx:ball.wx,wz:ball.wz,pocketed:ball.pocketed});
  const init=(cuePos, objPos)=>{
    setupRack();
    const cue=getCueBall();
    const object=game.balls.find(b=>b.kind===(mode==='snooker'?'red':'solid'));
    for(const ball of game.balls){
      ball.pocketed=true;
      ball.mesh.visible=false;
      ball.shadow.visible=false;
    }
    if(cuePos) respotBall(cue,...cuePos);
    if(objPos) respotBall(object,...objPos);
    return {cue,object};
  };
  const go=(seconds,stop=()=>false)=>{
    let i=0;
    for(;i<seconds/dt && game.phase==='moving' && !stop();i++) stepPhysics(dt);
    return i*dt;
  };
  const coast=(ball,vx,vz,wy=0)=>{
    ball.vx=ball.wx=vx; ball.vz=ball.wz=vz; ball.wy=wy;
    game.phase='moving';
  };
  const shots=[];
  const sanity={};
  try {
    for(const distance of [.11,.19,.30,.45]){
      const trials={};
      for(const [label,spin] of [['draw',-.85],['center',0],['follow',.85]]){
        const {cue,object}=init([-distance,0],[0,0]);
        executeShot(12,0,0,spin,0);
        const untilContact=go(2,()=>game.shotFirstHit===object);
        const didContact=game.shotFirstHit===object;
        const atContact=pack(cue), objectAtContact=pack(object);
        const sampleTime=go(.8);
        trials[label]={didContact,untilContact,sampleTime,atContact,objectAtContact,
                       delta:cue.x-atContact.x, after:pack(cue)};
      }
      shots.push({distance,trials});
    }

    {
      const {cue}=init([.43,.38],null);
      coast(cue,.31,.86);
      const seconds=go(2,()=>cue.vz<0);
      sanity.rail={...pack(cue),seconds,limit:game.tableH/2-game.ballR};
    }
    for(const direction of [-1,1]){
      const {cue}=init([.43,.38*direction],null);
      coast(cue,.31,.86*direction,1.25*direction);
      go(2,()=>cue.vz*direction<0);
      (sanity.spinRail??=[]).push(pack(cue));
    }
    for(const [name,x] of [['pocket',0],['flank',game.pocketR*1.12]]){
      const {object}=init([-.75,-.2],[x,.4]);
      coast(object,0,.79);
      const seconds=go(2,()=>object.pocketed || object.vz<0);
      sanity[name]={...pack(object),seconds,registered:game.shotPotted.includes(object)};
    }
    {
      const {object}=init([-.75,-.2],[-.65,.26]);
      coast(object,.4,0);
      const start=object.x, seconds=go(4);
      sanity.rest={seconds,meters:object.x-start,speed:Math.hypot(object.vx,object.vz),
                   rolling:Math.hypot(object.wx,object.wz),phase:game.phase};
    }
    {
      const samples=[.033,.5].map(seconds=>{
        const {cue}=init([-.5,0],null);
        coast(cue,.70,0);
        stepPhysics(seconds);
        return {seconds,x:cue.x,z:cue.z,orientation:cue.mesh.quaternion.clone()};
      });
      sanity.longFrame={translation:Math.hypot(samples[0].x-samples[1].x,samples[0].z-samples[1].z),
                        radians:samples[0].orientation.angleTo(samples[1].orientation)};
    }
    return {mode,shots,sanity};
  } finally {
    game.aiLevel=originalAI;
    sfx.setEnabled(soundEnabled);
    setupRack();
  }
};
"""


def check(state, expect_fix):
    sanity=state['sanity']
    rail=sanity['rail']
    validate(not rail['pocketed'] and rail['vz']<-.3 and rail['vx']>0
             and abs(rail['z']) <= rail['limit']+.0001
             and (rail['vx']**2+rail['vz']**2) < (.31**2+.86**2),rail)
    left,right=sanity['spinRail']
    validate(left['vz']>0 and right['vz']<0 and abs(left['vx']-right['vx'])<.001
             and right['vx']<rail['vx']-.02,sanity['spinRail'])
    validate(sanity['pocket']['registered'] and sanity['pocket']['pocketed'],sanity['pocket'])
    validate(not sanity['flank']['registered'] and not sanity['flank']['pocketed']
             and sanity['flank']['vz']<0,sanity['flank'])
    rest=sanity['rest']
    validate(rest['phase']!='moving' and rest['speed']==rest['rolling']==0
             and 1.75<rest['seconds']<2.1 and .34<rest['meters']<.43,rest)
    validate(sanity['longFrame']['translation']<1e-12,sanity['longFrame'])
    if expect_fix:
        validate(sanity['longFrame']['radians']<3e-7,sanity['longFrame'])
    for sample in state['shots']:
        trials=sample['trials']
        for t in trials.values():
            validate(t['didContact'] and t['objectAtContact']['vx']>t['atContact']['vx']*5
                     and abs(t['objectAtContact']['vz'])<1e-9,t)
        if expect_fix:
            validate(trials['draw']['delta']<-.05 and
                     trials['follow']['delta']>trials['center']['delta']+.05,trials)


def live_draw(page,out):
    # Only the ball arrangement is injected. Power, spin, aiming view and
    # strike use the actual page controls and trusted Chromium touch events.
    menu_action(page, '#aiDifficultySelect','pvp')
    page.evaluate('window.prepareLiveDraw()')
    menu_action(page, '[data-cam="top"]')
    page.tap('#btnResetSpin')
    gauge=page.locator('#powerGaugeWrap').bounding_box()
    page.touchscreen.tap(gauge['x']+gauge['width']/2,gauge['y']+gauge['height']*.88)
    pad=page.locator('#cueBallPad').bounding_box()
    page.touchscreen.tap(pad['x']+pad['width']/2,pad['y']+pad['height']*.925)
    setup=page.evaluate('window.liveDrawState()')
    validate(10<=setup['power']<=14 and -.88<=setup['spin']<-.78,setup)
    page.tap(SHOOT)
    page.wait_for_function("""() => {
      const s=window.liveDrawState();
      return s.hit==='pool-1' && s.x<-.14 && s.vx<0;
    }""",timeout=20000)
    state=page.evaluate('window.liveDrawState()')
    events=page.evaluate('events')
    validate(['pointerdown','touch',True] in events and ['pointerup','touch',True] in events,events)
    page.screenshot(path=out/'touch-draw-after-contact.png')
    return {'setup':setup,'after':state,'shoot_events':events}


def run(args):
    out=args.out.resolve()
    out.mkdir()
    paths=preview(args.root.resolve())
    results={'app_sha256':hashlib.sha256(paths['app.js']).hexdigest()}
    paths['app.js']+=PROBE
    errors=[]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=args.chromium,headless=True,
            args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
        results['chromium']=browser.version
        context=browser.new_context(viewport={'width':667,'height':375},is_mobile=True,
                                    has_touch=True,service_workers='block')
        page=context.new_page()
        configure(page,paths,errors)
        try:
            open_game(page)
            for mode in ('snooker','eightball'):
                if mode=='eightball':
                    menu_action(page, MODE8)
                data=page.evaluate('window.runBilliardsPhysicsProbe()')
                results[mode]=data
                print(mode,'draw mm:',[round(1000*s['trials']['draw']['delta'],2)
                      for s in data['shots']],'slow frame:',data['sanity']['longFrame'],flush=True)
                check(data,args.expect_fix)
            if args.live_input:
                results['live_touch_draw']=live_draw(page,out)
                print('trusted touch draw',results['live_touch_draw'],flush=True)
            validate(not errors,errors)
            results['passed']=True
        finally:
            results['errors']=errors
            (out/'result.json').write_text(json.dumps(results,indent=2,ensure_ascii=False)+'\n')
            browser.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    parser.add_argument('out',type=Path)
    parser.add_argument('--chromium',required=True)
    parser.add_argument('--expect-fix',action='store_true')
    parser.add_argument('--live-input',action='store_true',help='Also shoot the isolated draw using real touch controls')
    run(parser.parse_args())
