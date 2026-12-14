"""Reuse the project's satellite viewer with the overlay computed by cover.py."""
from pathlib import Path
import gzip, zlib, json, base64
from base64 import b64encode
root=Path(__file__).resolve().parents[1]
dest=root/'qa-cover'
view=(root/'qa-map-gaps/view.html.in').read_text()
# Reuse the viewer shell and original, licensed aerial texture unchanged.
view=view.split('function path(rows)')[0]+(dest/'map.js').read_text()+'\n'+view[view.index('img.onload=render'):view.index('function zoom(all)')]+view[view.index('</script>'):]
head,tail=view.split('<aside>')
view=head.replace('从空中看，哪些街区还缺路和楼？','合肥地表覆盖与植被参数').replace('道路与建筑数据叠加在卫星图上','地表覆盖与植被对照').replace('版本 3.102.0　 /　补图预览','游戏地表').replace('路网与楼宇补图核对','游戏地表')+'<aside>'+tail[tail.index('</aside>'):]
view=view.split('<footer>')[0]+'<footer>'+view[view.index('</footer>'):]
packed=gzip.decompress((root/'infill/cover.bin').read_bytes())
assert packed[:4]==b'MZC2'
assert zlib.decompress(base64.b64decode(json.loads((dest/'study.json').read_text())['strength']))==packed[24:9000024]
view=view.replace('MAP_DATA',(dest/'study.json').read_text()).replace('RASTER_DATA',b64encode((root/'src/assets/hefei-sentinel.webp').read_bytes()).decode())
(dest/'hefei-cover.html').write_text(view)
