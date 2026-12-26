"""Embed the repository's live TV tool as one lazy, scoped module (no iframe)."""
from pathlib import Path
import json

def pack_tv(release):
    tools=Path(__file__).resolve().parents[2]
    web=tools/'live-tv/web' if tools.name=='tools' else tools.parent/'source/tools/live-tv/web'
    read=lambda name:(web/name).read_text()
    html=read('index.html').split('<body>',1)[1].split('<script',1)[0]
    css=read('app.css').replace(':root',':host').replace('html, body',':host')
    css+='\n:host{display:block;touch-action:auto;user-select:auto;text-align:left;letter-spacing:normal} input,textarea{user-select:text}'
    src=Path(__file__).parents[1]/'src/ui'
    css+=(src/'living-controls.css').read_text()
    app=read('app.js')
    start=app.index("    $('btn-fullscreen').onclick =")
    # Standalone phone fullscreen is not an embedded control. Preserve the
    # shared stage binding used by the later HUD listeners.
    phone_setup="    const togglePhone = phoneFullscreen(stage, $('btn-fullscreen'), resetHudHideTimer);\n"
    if app[:start].endswith('\n'+phone_setup):
        start-=len(phone_setup)
    end=app.index("    window.addEventListener('beforeunload'",start)
    app=app[:start]+(src/'living-controls.js').read_text()+app[end:]
    if 'phoneFullscreen' in app or 'togglePhone' in app:
        raise ValueError('Live-TV standalone phone fullscreen setup escaped embedded replacement')
    def patch(before,after):
        nonlocal app
        if before not in app:raise ValueError('Live-TV source changed: '+before)
        app=app.replace(before,after)
    for fn in ('getElementById','querySelector','addEventListener'):
        patch('document.'+fn,'root.'+fn)
    patch("window.addEventListener('beforeunload'", "lifetime.addEventListener('abort'")
    # Prepend the embedded receiver's special cases, preserving the player's
    # own media/network recovery, fatal-error / reconnect branch and per-stream startupTimer.
    error_hook='        hls.on(window.Hls.Events.ERROR, (_e, data) => {\n          if (!isCurrent() || !data.fatal) return;'
    patch(error_hook,"""        hls.on(window.Hls.Events.ERROR, (_e, data) => {
          if (!isCurrent()) return;
          if (line.protocol==='cctv' && data.response?.code===403 && Date.now()-(slot.lastRefresh||0)>30000) {
            slot.lastRefresh=Date.now();playSlotLine(slot,failoverDepth);return;
          }
          if (backupTimer && line.protocol==='cctv' && data.response?.code===403 && isFocused()){
            startBackup();return;
          }
          if (data.details === 'bufferAddCodecError') {
            handleSlotFailure(slot,ch,'当前线路的编码不受支持',failoverDepth,runId);return;
          }
          if (!data.fatal) return;""")
    patch('enableWorker: true','enableWorker: false')
    patch('if (location.origin &&', 'if (location.hostname==="cloud.vs2010wy.top" &&')
    patch("    bindEvents();","""
    bindEvents();
    const compactGuide=matchMedia('(max-width:1120px)');
    const fitGuide=()=>{
      if(compactGuide.matches && state.epgOpen) $('btn-epg-toggle').click();
    };
    fitGuide();compactGuide.addEventListener('change',fitGuide,{signal:lifetime});
    if(navigator.userActivation?.isActive)$('btn-play-pause').focus({preventScroll:true});
    """)
    patch("if (document.pictureInPictureElement === slot.video)", "if (root.pictureInPictureElement === slot.video)")
    # A fresh TV can try a second station. Never override the viewer's choice.
    patch('  async function selectChannel(channelId, lineIndex = 0, targetSlotIndex = state.activeSlot) {',"""
  let backupTimer=0,startBackup;
  function cancelStartup(){clearTimeout(backupTimer);backupTimer=0;startBackup=null;}
  lifetime.addEventListener('abort',cancelStartup,{once:true});
  async function selectChannel(channelId, lineIndex = 0, targetSlotIndex = state.activeSlot, startup=false) {
    cancelStartup();
    if(startup){
      startBackup=()=>{
        const slot=activeSlotObj();
        cancelStartup();
        if(lifetime.aborted||state.layout!==1||slot?.channelId!==channelId||slot.video.readyState>=2)return;
        toast('开机频道暂时没有画面，正在尝试浙江卫视','');
        setScope('satellite');
        selectChannel('10023');
      };
      backupTimer=setTimeout(startBackup,8500);
    }""")
    patch('      state.prefs.lastChannelId = ch.id;', '      if(!startup)state.prefs.lastChannelId = ch.id;')
    patch('      await selectChannel(initialCh.id, 0, 0);', """      await selectChannel(initialCh.id,0,0,
        !state.prefs.lastChannelId && state.prefs.autoFailover && initialCh.id==='10002');""")
    patch('        markedPlaying = true;',"""        markedPlaying = true;
        if(backupTimer&&isFocused()){
          cancelStartup();state.prefs.lastChannelId=ch.id;saveStorage();
        }""")
    patch("    $('btn-play-pause').onclick = () => {","    $('btn-play-pause').onclick = () => { cancelStartup();")
    patch("        active.lineIndex = idx;", "        cancelStartup();active.lineIndex = idx;")
    patch('window.LiveTVWall = {','host.wall = {activeVideo:()=>activeSlotObj()?.video,')
    play='async function playSlotLine(slot, failoverDepth = 0, reconnecting = false, fallbackUrls = null, fallbackIndex = 0) {'
    patch(play,play+' if(lifetime.aborted)return;')
    start=app.index('    const [catResp, idsResp]')
    end=app.index('    if (state.prefs.defaultTheater)',start)
    catalog=json.loads(read('lib/default-channels.json'))
    # The primary general channel can restrict programme availability.
    catalog['defaultChannelId']='10002'
    for channel in catalog['channels']:
        for line in channel.get('sources',[]):
            if line.get('protocol')=='cctv':channel['preferredSourceId']=line['id']
    app=app[:start]+'    state.defaultCatalog='+json.dumps(catalog,ensure_ascii=False)+';\n    state.officialIds='+read('lib/official-ids.json')+';\n'+app[end:]
    patch('    await setLayout(1);\n    syncPipUI();','    await setLayout(1);\n    if(lifetime.aborted)return;\n    syncPipUI();')
    patch('  boot().catch(err => {',"""  lifetime.addEventListener('abort',()=>{
    clearInterval(state.telemetryTimer);clearTimeout(state.hudTimer);
    for(const s of state.slots)destroySlot(s);
    stopDomPreview();stopWorldPreview();delete host.wall;
  },{once:true});
  boot().catch(err => {
    if(lifetime.aborted)return;""")
    # Both in-game receivers share one lazy HLS decoder and its license.
    radio=web.parents[1]/'radio/web'
    assert read('lib/hls.min.js')==(radio/'lib/hls.min.js').read_text()
    (release/'stream-hls.js').write_text(read('lib/hls.min.js').split('//# sourceMappingURL=')[0])
    (release/'radio-sources.js').write_text((radio/'sources.js').read_text()+'\nexport const sources=globalThis.RadioSources;\n')
    libraries=['lib/ysp-ts.js','lib/live-transform-loader.js','lib/cctv-resolver.js','lib/resolvers.js','lib/playback-watch.js','m3u.js','ysp-directory.js']
    prefix="import './stream-hls.js';\n"+'\n;'.join(read(k).split('//# sourceMappingURL=')[0] for k in libraries)
    template=json.dumps('<style>'+css+'</style>'+html,ensure_ascii=False)
    (release/'living-tv.js').write_text(prefix+'\nexport function mount(host,lifetime){\nconst root=host.attachShadow({mode:"open"});root.innerHTML='+template+""";
    const fetch=(url,opts={})=>window.fetch(url,{...opts,signal:opts.signal?AbortSignal.any([lifetime,opts.signal]):lifetime});
    """+app+'\n}\n')
    (release/'TV-LICENSE.txt').write_text(read('lib/LICENSE'))
