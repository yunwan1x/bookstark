"""Fast, offline smoke check for the live-TV dependency embedded by build_v3.py."""
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from scripts.pack_tv import pack_tv

with TemporaryDirectory() as temp:
    out = Path(temp)
    pack_tv(out)
    js = (out / "living-tv.js").read_text()
    subprocess.run(["node", "--input-type=module", "--check"], input=js, text=True, check=True)
    assert js.index("globalThis.LiveTVPlaybackWatch =") < js.index("LiveTVPlaybackWatch.watch(")
    assert "playSlotLine(slot, depth, true)" in js and "tryRecoverMediaError(" in js and "onFailure(`流媒体播放失败（" in js
    # The slot's reconnect timer and the receiver's initial backup are independent.
    assert "const startupTimer = setTimeout(" in js and "backupTimer=setTimeout(startBackup," in js
    assert "if(lifetime.aborted)return;" in js.split("async function playSlotLine(", 1)[1].split("if (!slot)", 1)[0]
    # Both preview players have their own error handlers, not main-slot state.
    assert js.count("slot.lastRefresh=Date.now()") == 1
    err_start = js.index("slot.lastRefresh=Date.now()")
    fatal_guard = js.index("if (!data.fatal) return;", err_start)
    assert err_start < fatal_guard < js.index("tryRecoverMediaError(`流媒体播放失败（", fatal_guard) < js.index("onFailure(`流媒体播放失败（", fatal_guard)
    print("PASS: embedded TV pack, playback watcher, reconnect, receiver lifetime and preview isolation")

    # The standalone app's phoneFullscreen setup precedes its onclick handler.
    # The embedded player already uses living-controls. Keep the actual shared
    # stage declaration for the original mouse/touch HUD listeners, but never
    # leave a standalone-only setup or alias behind in the emitted module.
    tools = Path(__file__).resolve().parents[2]
    web = tools/'live-tv/web' if tools.name=='tools' else tools.parent/'source/tools/live-tv/web'
    app_path = web/'app.js'
    app = app_path.read_text()
    setup = "    const togglePhone = phoneFullscreen(stage, $('btn-fullscreen'), resetHudHideTimer);\n"
    onclick = "    $('btn-fullscreen').onclick ="
    escaped = 'Live-TV standalone phone fullscreen setup escaped embedded replacement'
    assert 'phoneFullscreen' not in js and 'togglePhone' not in js
    start = js.index('  function bindEvents() {')
    end = js.index('  /* ==================== BOOT ==================== */', start)
    bindings = js[start:end]
    assert bindings.count("const stage = $('video-stage');") == 1
    assert bindings.count("const screen=$('video-stage'),full=$('btn-fullscreen'),dialog=host.closest('dialog');") == 1
    assert bindings.count("stage.addEventListener('mousemove', resetHudHideTimer);") == 1
    assert bindings.count("stage.addEventListener('touchstart', resetHudHideTimer, { passive: true });") == 1
    assert bindings.count('host.restoreStage=restore;') == 1
    assert bindings.count('maximize.onclick=toggle;') == 1
    assert js.index('bindEvents();', end) < js.index('state.defaultCatalog=', end)

    # Actual pack_tv input substitution in the isolated temporary output only.
    # Reuse the current source's legacy no-setup shape as a compatibility
    # control, then check that altered/duplicate/distant setup cannot silently
    # escape the exact whole-line splice. No external app file is edited.
    native_read = Path.read_text
    def pack_with_app(text):
        def read_input(path, *args, **kwargs):
            if path == app_path:
                return text
            return native_read(path, *args, **kwargs)
        with TemporaryDirectory() as isolated, patch.object(Path, 'read_text', read_input):
            dest = Path(isolated)
            pack_tv(dest)
            return {file.name: file.read_bytes() for file in dest.iterdir()}

    baseline = {file.name: file.read_bytes() for file in out.iterdir()}
    anchor = app.index(onclick)
    if app[:anchor].endswith('\n'+setup):
        legacy = app[:anchor-len(setup)] + app[anchor:]
        assert pack_with_app(legacy) == baseline
        assert pack_with_app(app) == baseline
        malformed = [
            app.replace(setup, ' '+setup, 1),
            app.replace(setup, setup+'    // extra separator\n', 1),
            app.replace(setup, setup+setup, 1),
            app.replace(setup, "    phoneFullscreen(stage);\n"+setup, 1),
            app.replace(setup, "    togglePhone();\n"+setup, 1),
        ]
    else:
        assert 'phoneFullscreen' not in app and 'togglePhone' not in app
        legacy = app
        # Exercise the new setup convention without modifying the actual old
        # app or moving its later stage binding. This is packer syntax/guard
        # coverage; the real new app separately exercises the stage lifetime.
        current_shape = app[:anchor] + setup + app[anchor:]
        assert pack_with_app(current_shape) == baseline
        malformed = [
            app[:anchor] + prefix + app[anchor:]
            for prefix in (' '+setup,setup+'    // extra separator\n',setup+setup,
                           '    phoneFullscreen(stage);\n'+setup,'    togglePhone();\n'+setup)
        ]
    assert len(malformed)==5 and all(text != app for text in malformed)
    for text in malformed:
        try:
            pack_with_app(text)
        except ValueError as error:
            assert str(error) == escaped
        else:
            raise AssertionError('malformed standalone phone fullscreen setup was accepted')
    missing = app.replace(onclick, "    $('btn-fullscreen').onpointerdown =", 1)
    assert missing != app
    try:
        pack_with_app(missing)
    except ValueError as error:
        assert str(error) == 'substring not found'
    else:
        raise AssertionError('missing original onclick anchor was accepted')
    assert app_path.read_text() == app
    print('PASS: embedded TV exact phone setup splice, legacy/current output, five malformed setups and missing anchor rejected')
