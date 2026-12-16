"""Compare the actual drawn object line with the production first contact."""
import argparse
import hashlib
import json
import math
from pathlib import Path

from playwright.sync_api import sync_playwright

from browser_checkpoint import MODE8, URL, configure, open_game, preview, validate


PROBE = b"""
window.objectGuideProbe=(()=>{
  let pose;
  const layout=()=>game.balls.map(b=>[b.x,b.z,b.vx,b.vz,b.pocketed]);
  function prepare(label,sx=1,sz=1){
    setupRack();
    const cue=getCueBall(),eight=game.mode==='eightball',R=game.ballR;
    const object=game.balls.find(b=>eight?b.poolNum===1:b.id==='red-1');
    const blocker=game.balls.find(b=>eight?b.poolNum===2:b.id==='red-2');
    const W=game.tableW/2,H=game.tableH/2,P=game.pocketR;
    const [lx,lz,angle]=({
      block:[.30,-.1,Math.PI/2],edge:[.30,-.1,Math.PI/2],
      long:[.50,.38,Math.PI/2],end:[W-.43,.30,0],
      middleJaw:[1.08*P-.40*R,H-.28,Math.PI/2],
      cornerJaw:[W-1.18*P+.90*R,H-.45,Math.PI/2],
      pot:[0,-.10,Math.PI/2],uncertain:[0,H-R-.001,Math.PI/2],
    })[label];
    const sxz=[sx*Math.cos(angle),sz*Math.sin(angle)],x=lx*sx,z=lz*sz;
    for(const b of game.balls){b.pocketed=true;b.mesh.visible=false;b.shadow.visible=false;}
    respotBall(cue,x-.28*sxz[0],z-.28*sxz[1]);
    respotBall(object,x,z);
    if(label==='block'||label==='edge')respotBall(blocker,x+(label==='edge'?sx*1.97*R:0),z+sz*.24);
    const desired=Math.atan2(sxz[1],sxz[0]);
    pose={cue,object,x,z,sxz,desired,point:new THREE.Vector3(x-R*sxz[0],R,z-R*sxz[1]),pointer:null};
    clearTimeout(bannerTimer);$('broadcastBanner').hidden=true;updateScoreboardUI();
  }
  function observe(){
    const a=JSON.stringify(layout()), p=computeAimPrediction(game.aimAngle);
    const v=targetLineMesh.geometry.attributes.position.array;
    return {visible:targetLineMesh.visible,ring:pocketHighlightRing.visible,len:p?.targetLen,
      lineEnd:[(v[6]+v[9])/2,(v[8]+v[11])/2],ghost:[p?.gx,p?.gz],
      hit:p?.hitBall?.id??null,unchanged:a===JSON.stringify(layout()),
      angle:game.aimAngle,desired:pose.desired,pointer:pose.pointer,origin:[pose.x,pose.z]};
  }
  function sample(label,sx,sz){
    prepare(label,sx,sz);
    game.aimAngle=pose.desired;
    updateGuides3D(performance.now());
    const actual=observe(), {object,x,z,sxz:[dx,dz]}=pose;
    const ball=sfx.ballClick,rail=sfx.cushionHit,pot=sfx.pocketDrop,ai=game.aiLevel,enabled=sfx.enabled;
    let first=null;
    const at=kind=>{first??={kind,x:object.x,z:object.z,distance:(object.x-x)*dx+(object.z-z)*dz};};
    sfx.ballClick=()=>at('ball');sfx.cushionHit=()=>at('rail');sfx.pocketDrop=()=>at('pot');
    game.aiLevel='pvp';sfx.setEnabled(false);game.phase='moving';
    object.vx=object.wx=dx*1.5;object.vz=object.wz=dz*1.5;
    try{for(let n=0;n<720&&!first&&game.phase==='moving';n++)stepPhysics(1/480);}
    finally{sfx.ballClick=ball;sfx.cushionHit=rail;sfx.pocketDrop=pot;game.aiLevel=ai;sfx.setEnabled(enabled);setupRack();}
    return {...actual,first,face:game.tableH/2,kind:label,sx,sz};
  }
  return {prepare,observe,sample,
    watch(type){$('webglCanvas').addEventListener(type,e=>{pose.pointer=[e.pointerType,e.isTrusted];},{once:true});},
    point(){const p=pose.point.clone().project(camera);return {x:(1+p.x)*innerWidth/2,y:(1-p.y)*innerHeight/2};}};
})();
"""

CASES={'block':'ball','edge':'ball','long':'rail','end':'rail','middleJaw':'rail','cornerJaw':'rail',
       'pot':'pot','uncertain':'pot'}


def verify(row, strict):
    kind=row['kind'];end=row['lineEnd'];actual=row['first']
    validate(row['hit'] and row['unchanged'] and row['visible'] and actual['kind']==CASES[kind],row)
    validate(abs(math.dist(end,row['origin'])-row['len'])<.00001,row)
    validate(row['ring']==(kind=='pot'),row)
    if not strict:
        if kind!='pot':validate(row['len']==.72,row)
    elif kind=='uncertain':
        validate(abs(end[1]*row['sz']-row['face'])<.00001 and row['len']<=actual['distance']+.00001,row)
    else:
        validate(math.dist(end,(actual['x'],actual['z']))<.0023,row)


def aim_live(page,out,touch,strict):
    page.evaluate('window.objectGuideProbe.prepare("block")')
    page.evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
    page.evaluate('t=>window.objectGuideProbe.watch(t)','pointerdown' if touch else 'pointermove')
    pt=page.evaluate('window.objectGuideProbe.point()')
    if touch:page.touchscreen.tap(pt['x'],pt['y'])
    else:page.mouse.move(pt['x'],pt['y'])
    page.evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
    row=page.evaluate('window.objectGuideProbe.observe()')
    validate(row['pointer']==['touch' if touch else 'mouse',True] and row['visible'] and row['hit'] and
             row['unchanged'] and not row['ring'] and abs(row['desired']-row['angle'])<.03,row)
    if strict:validate(.147<row['len']<.179,row)
    else:validate(row['len']==.72,row)
    page.screenshot(path=out/f'{"touch" if touch else "mouse"}-blocked-line.png')
    return row


def run(args):
    out=args.out.resolve();out.mkdir()
    paths=preview(args.root.resolve());errors=[]
    result={'app_sha256':hashlib.sha256(paths['app.js']).hexdigest()};paths['app.js']+=PROBE
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=args.chromium,headless=True,
            args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
        result['chromium']=browser.version
        try:
            context=browser.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,
                                        locale='zh-CN',service_workers='block')
            page=context.new_page();configure(page,paths,errors);open_game(page)
            for mode in ('snooker','eightball'):
                if mode=='eightball':page.tap(MODE8)
                page.tap('[data-cam="top"]')
                result[mode]=rows=[]
                for label in CASES:
                    for sx,sz in ((1,1),(-1,1),(1,-1),(-1,-1)):
                        row=page.evaluate('a=>window.objectGuideProbe.sample(...a)',[label,sx,sz]);rows.append(row)
                        verify(row,args.require_clip)
                print(mode,[(r['kind'],round(r['len'],4),round(r['first']['distance'],4))
                            for r in rows if r['sx']==r['sz']==1],flush=True)
            result['mobile']=aim_live(page,out,True,args.require_clip);context.close()
            context=browser.new_context(viewport={'width':1280,'height':720},locale='zh-CN',service_workers='block')
            page=context.new_page();configure(page,paths,errors);page.goto(URL+'index.html')
            page.wait_for_function("document.querySelector('#snkOpponentName').textContent.includes('若岚')")
            validate(page.evaluate("!!document.querySelector('canvas').getContext('webgl2')"),'no desktop WebGL2')
            page.click('[data-cam="top"]')
            result['desktop']=aim_live(page,out,False,args.require_clip)
            validate(not errors,errors);result['passed']=True
        finally:
            browser.close();result['errors']=errors
            (out/'result.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('root',type=Path);p.add_argument('out',type=Path)
    p.add_argument('--chromium',required=True);p.add_argument('--require-clip',action='store_true')
    run(p.parse_args())
