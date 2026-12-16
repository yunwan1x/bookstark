"""Run the actual AI planner, cue strike and rules on reproducible layouts.

The two optional live cases prepare, aim and strike on the normal render
loop; deterministic fixtures and the post-strike settle use the same physics
with accelerated time. No application or browser network state is modified.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path

from playwright.sync_api import sync_playwright

from browser_checkpoint import MODE8, configure, menu_action, open_game, preview, validate

PROBE = b"""
window.aiPocketProbe=(()=>{
  let trial, reset;
  const board=()=>({turn:game.turn,phase:game.phase,score:[...game.snkScores],
    snookerScoreUI:$('snkP2Score').textContent,groups:[...game.p8Groups],
    poolLabel:$('p8P2GroupLabel').textContent,frames:[...game.p8Frames],
    potted:game.shotPotted.map(b=>b.id),firstHit:game.shotFirstHit?.id??null});
  function prepare(label,sx,sz,level='master',random=.5){
    reset?.();
    setupRack();
    const eight=game.mode==='eightball',r=game.ballR,X=game.tableW/2,Z=game.tableH/2;
    const cue=getCueBall();
    const bad=game.balls.find(b=>eight?b.poolNum===1:b.id==='red-1');
    const extra=game.balls.find(b=>eight?b.poolNum===2:b.id==='red-2');
    for(const b of game.balls){b.pocketed=true;b.mesh.visible=false;b.shadow.visible=false;}
    const hanging=label==='hanging',open=label==='open';
    const value=label==='value';
    const x=hanging?0:sx*(X-(open?.38:value?.57:.16));
    const z=sz*(Z-(hanging?r+.001:open?.29:(value?1.07:1.55)*r));
    const px=hanging?0:sx*(X+.012),pz=sz*(Z+(hanging?.022:.012));
    const vx=px-x,vz=pz-z,d=Math.hypot(vx,vz);
    respotBall(cue,x-.27*vx/d,z-.27*vz/d);
    respotBall(bad,x,z);
    if(label==='choice'||value){
      respotBall(extra,sx*.18,sz*-.35);
      if(!eight)respotBall(game.balls.find(b=>b.colorKey==='yellow'),-sx*(X-.20),sz*.08);
    }
    game.turn=2;game.aiLevel=level;game.isBreakShot=false;
    const events=[], priorHit=sfx.ballClick,priorDrop=sfx.pocketDrop,priorRail=sfx.cushionHit;
    const priorStage=setAiStage,priorFinish=adjudicateTurnEnd;
    const sound=sfx.enabled;
    sfx.setEnabled(false);
    const stages=[];
    sfx.ballClick=function(strength){if(events.length<32)events.push(['ball',game.shotFirstHit?.id??null,strength]);return priorHit.call(this,strength);};
    sfx.cushionHit=function(strength){if(events.length<32)events.push(['rail',game.shotFirstHit?.id??null,strength]);return priorRail.call(this,strength);};
    sfx.pocketDrop=function(){if(events.length<32)events.push(['pocket',game.shotPotted.at(-1)?.id??null]);return priorDrop.call(this);};
    setAiStage=function(stage,message){stages.push(stage);return priorStage(stage,message);};
    let final=null;
    adjudicateTurnEnd=function(){priorFinish();final??=board();};
    reset=()=>{
      sfx.ballClick=priorHit;sfx.pocketDrop=priorDrop;sfx.cushionHit=priorRail;
      setAiStage=priorStage;adjudicateTurnEnd=priorFinish;sfx.setEnabled(sound);reset=null;
    };
    const rng=Math.random;
    try{Math.random=()=>random;startTurn(false);}finally{Math.random=rng;}
    if(!aiStroke||game.phase!=='ai_thinking')throw Error('expected a real AI stroke');
    const shot={...aiStroke.shot,angle:aiStroke.angle};
    trial={label,sx,sz,level,random,shot,events,stages,bad:bad.id,extra:extra.id,
      origin:[cue.x,cue.z],desired:Math.atan2(vz,vx),get final(){return final;}};
    return trial;
  }
  function finish(animated){
    if(!animated){const st=aiStroke;executeShot(st.shot.power,st.angle,st.shot.spinX,st.shot.spinY,4);}
    for(let f=0;f<1200&&game.phase==='moving';f++)stepPhysics(1/120);
    const value={...trial};
    reset?.();
    return value;
  }
  return {prepare,finish,ready:()=>game.phase==='moving',state:()=>({phase:game.phase,stages:trial.stages})};
})();
"""


def verify(rows, strict):
    cases={k:[r for r in rows if r['label']==k] for k in ('choice','value','fallback','open','hanging')}
    for r in [*cases['choice'],*cases['value']]:
        assert r['final'] and r['final']['firstHit'] in (r['bad'],r['extra']),r
        if strict:
            validate(r['final']['firstHit']==r['extra'] and r['extra'] in r['final']['potted']
                     and r['bad'] not in r['final']['potted'] and r['final']['turn']==2,r)
            if r['mode']=='snooker':
                validate(r['final']['score']==[0,1] and r['final']['snookerScoreUI']=='1'
                         and r['final']['phase']=='ai_thinking',r)
            else:
                validate(r['final']['groups']==['stripes','solids'] and '全色球' in r['final']['poolLabel'],r)
        else:
            validate(r['final']['firstHit']==r['bad'] and r['extra'] not in r['final']['potted']
                     and any(e[0]=='rail' for e in r['events']),r)
            if r['label']=='value':
                validate(r['final']['score']==[0,0] and not r['final']['potted'] and r['final']['turn']==1,r)
    for r in cases['fallback']:
        if strict:
            validate(r['shot']['power']==46 and r['shot']['spinY']==-.2 and r['shot']['spinX']==0,r)
    for r in [*cases['open'],*cases['hanging']]:
        validate(r['final']['firstHit']==r['bad'] and r['bad'] in r['final']['potted']
                 and r['shot']['spinY']==-.35 and r['shot']['spinX']==0,r)


def run(args):
    out=args.out.resolve();out.mkdir()
    paths=preview(args.root.resolve()); errors=[]
    result={'app_sha256':hashlib.sha256(paths['app.js']).hexdigest()};paths['app.js']+=PROBE
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=args.chromium,headless=True,
            args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
        result['chromium']=browser.version
        page=browser.new_context(viewport={'width':812,'height':375},has_touch=True,is_mobile=True,
                                 locale='zh-CN',service_workers='block').new_page();configure(page,paths,errors)
        try:
            open_game(page)
            for mode in (('snooker',) if args.snooker_only else ('snooker','eightball')):
                if mode=='eightball':menu_action(page, MODE8)
                menu_action(page, '[data-cam="top"]')
                rows=[];result[mode]=rows
                labels=('choice','fallback','open','hanging')+ (('value',) if mode=='snooker' else ())
                for label in labels:
                    for sx,sz in ((1,1),(-1,1),(1,-1),(-1,-1)):
                        page.evaluate('a=>window.aiPocketProbe.prepare(...a)',[label,sx,sz])
                        rows.append({'mode':mode,**page.evaluate('window.aiPocketProbe.finish(false)')})
                if args.animate:
                    page.evaluate('label=>window.aiPocketProbe.prepare(label,1,1)',
                                  'value' if mode=='snooker' else 'choice')
                    page.wait_for_function("window.aiPocketProbe.state().stages.includes('strike')",timeout=45000)
                    animated={'mode':mode,**page.evaluate('window.aiPocketProbe.finish(true)')}
                    validate(all(s in animated['stages'] for s in ('walk','aim','strike')),animated)
                    verify([animated],args.require_geometry)
                    result[f'{mode}_animated']=animated
                    page.screenshot(path=out/f'{mode}-scored.png')
                verify(rows,args.require_geometry)
                print(mode,[(r['label'],r['final']['firstHit'],r['final']['potted'],r['shot']['power'])
                           for r in rows if r['sx']==r['sz']==1],flush=True)
            validate(not errors,errors);result['passed']=True
        finally:
            browser.close();result['errors']=errors
            (out/'result.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('root',type=Path);p.add_argument('out',type=Path);p.add_argument('--chromium',required=True)
    p.add_argument('--require-geometry',action='store_true');p.add_argument('--animate',action='store_true')
    p.add_argument('--snooker-only',action='store_true',help='Rerun only the Snooker follow-up')
    run(p.parse_args())
