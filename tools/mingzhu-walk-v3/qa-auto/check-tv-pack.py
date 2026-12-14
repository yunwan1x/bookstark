"""Fast, offline smoke check for the live-TV dependency embedded by build_v3.py."""
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from pack_tv import pack_tv

with TemporaryDirectory() as temp:
    out = Path(temp)
    pack_tv(out)
    js = (out / "living-tv.js").read_text()
    subprocess.run(["node", "--input-type=module", "--check"], input=js, text=True, check=True)
    assert js.index("globalThis.LiveTVPlaybackWatch =") < js.index("LiveTVPlaybackWatch.watch(")
    assert "playSlotLine(slot, depth, true)" in js and "if (data.fatal) onFailure(" in js
    # The slot's reconnect timer and the receiver's initial backup are independent.
    assert "const startupTimer = setTimeout(" in js and "backupTimer=setTimeout(startBackup," in js
    assert "if(lifetime.aborted)return;" in js.split("async function playSlotLine(", 1)[1].split("if (!slot)", 1)[0]
    # Both preview players have their own error handlers, not main-slot state.
    assert js.count("slot.lastRefresh=Date.now()") == 1
    assert js.index("slot.lastRefresh=Date.now()") < js.index("if (data.fatal) onFailure(")
    print("PASS: embedded TV pack, playback watcher, reconnect, receiver lifetime and preview isolation")
