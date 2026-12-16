"""Replay a cut that used to change the winner with one millisecond of jitter.
Use browser_checkpoint's unpacked preview. Only fixtures and frame intervals
are injected; contacts, pockets, spins and decisions use the page's engine.
"""
import argparse
import hashlib
import json
from pathlib import Path

from playwright.sync_api import sync_playwright

from browser_checkpoint import MODE8, configure, menu_action, open_game, preview, validate


PROBE = b"""
window.contactTiming = () => {
  const originalAI=game.aiLevel, sound=sfx.enabled, click=sfx.ballClick;
  const intervals={
    slow:n=>1/30, normal:n=>1/60, fast:n=>1/120, high:n=>1/144,
    jitter:n=>1/60+(n%2?-.0005:.0005), delayed:n=>1/60+(n===0?.001:0),
    stalled:n=>n%11===0?.5:1/60,
  };
  const rows=[];
  game.aiLevel='pvp';
  sfx.setEnabled(false);
  try {
    for (const [schedule,dt] of Object.entries(intervals)) {
      for (const [power,edge] of [[40,null],[50,null],[68,-.0005],[68,.0005]]) {
        setupRack();
        const pool=game.mode==='eightball', cue=getCueBall();
        const target=game.balls.find(b=>pool?b.kind==='eight':b.colorKey==='black');
        for (const b of game.balls) b.pocketed=true;
        respotBall(cue,...(edge===null?[-.4,-.4-2*game.ballR]:[-.43,-2*game.ballR-edge]));
        respotBall(target,0,0);
        Object.assign(game,{power,aimAngle:edge===null?Math.PI/4:0,spinX:0,spinY:0,elevDeg:6,
          isBreakShot:false,p8Groups:['solids','stripes'],p8Frames:[0,0],snkColorSeqIdx:5});
        const prediction=computeAimPrediction(game.aimAngle);
        let first=null;
        sfx.ballClick=()=>{
          if (!first) first={target:game.shotFirstHit===target,dx:target.x-cue.x,dz:target.z-cue.z};
        };
        executeShot();
        for (let n=0;n<2000&&game.phase==='moving';n++) {
          stepPhysics(dt(n));
          if (edge!==null&&(first||cue.x>.1)) break;
        }
        rows.push({schedule,power,edge,predicted:prediction?.hitBall===target,first,
          crossed:cue.x>.1,potted:game.shotPotted.map(b=>b.id),phase:game.phase,
          score:pool?game.p8Frames:game.snkScores,stop:[cue.x,cue.z]});
      }
    }
    return rows;
  } finally {
    sfx.ballClick=click;
    game.aiLevel=originalAI;
    sfx.setEnabled(sound);
    setupRack();
  }
};
"""


def check(mode, rows):
    stops = {}
    for row in rows:
        edge, hit = row['edge'], row['first']
        if edge is not None and edge > 0:
            validate(not row['predicted'] and not hit and row['crossed'], row)
            continue
        validate(row['predicted'] and hit and hit['target'], row)
        if edge is None:
            pool = mode == 'eightball'
            validate(abs(hit['dx']) < 1e-7 and hit['dz'] > 0, row)
            validate(row['phase'] == 'gameover' and row['potted'] == ['pool-8' if pool else 'black'], row)
            validate(row['score'] == ([1, 0] if pool else [7, 0]), row)
            validate(row['stop'] == stops.setdefault(row['power'], row['stop']), row)


def run(args):
    args.out.mkdir()
    paths = preview(args.root.resolve())
    report = {'app_sha256': hashlib.sha256(paths['app.js']).hexdigest(), 'errors': []}
    paths['app.js'] += PROBE
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.chromium, headless=True,
            args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
        try:
            page = browser.new_page(viewport={'width': 667, 'height': 375},
                                    is_mobile=True, has_touch=True, service_workers='block')
            configure(page, paths, report['errors'])
            open_game(page)
            for mode in ('snooker', 'eightball'):
                if mode == 'eightball':
                    menu_action(page, MODE8)
                report[mode] = page.evaluate('window.contactTiming()')
                check(mode, report[mode])
            validate(not report['errors'], report)
            report['passed'] = True
        finally:
            browser.close()
            (args.out/'result.json').write_text(json.dumps(report, indent=2)+'\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('--chromium', required=True)
    run(parser.parse_args())
