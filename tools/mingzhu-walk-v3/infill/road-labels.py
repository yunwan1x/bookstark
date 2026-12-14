"""Refresh offline road labels and optionally the signal cache from zones.py."""
import argparse
import json
import re
from pathlib import Path
from pypinyin import lazy_pinyin

def label(road):
    if not re.fullmatch(r'[\u4e00-\u9fff]{2,10}',road):
        return
    for suffix,street in [('大道','Ave'),('大街','St'),('公路','Hwy'),('路','Rd'),('街','St'),('巷','Ln')]:
        if road.endswith(suffix) and len(road)>len(suffix):
            stem=road[:-len(suffix)]
            direction=''
            if len(stem)>2 and stem[-1] in '东西南北':
                direction=' '+dict(东='E',西='W',南='S',北='N')[stem[-1]]
                stem=stem[:-1]
            text=''.join(lazy_pinyin(stem)).capitalize()
            if stem=='六安':
                text="Lu'an"
            return f'{text}{direction} {street}'
if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--zones',type=Path,help='GIS zones.json from the same projection')
    options=parser.parse_args()
    if options.zones:
        signals=json.loads(options.zones.read_text())['traffic_signals']
        if not signals or not all(len(p)==2 and -14002<=p[0]<=15997 and -18837<=p[1]<=11162 for p in signals):
            parser.error('Missing or out-of-bounds local signal coordinates')
        Path('infill/traffic-signals.json').write_text(json.dumps(signals,separators=(',',':'))+'\n')
    roads=json.loads(Path('release/assets/district.json').read_text())['data']
    names={r[2] for r in roads['features']+roads['infill']['outer']['roads'] if r[0]=='road' and r[2]}
    labels={r:label(r) for r in sorted(names) if label(r)}
    Path('infill/road-labels.json').write_text(json.dumps(labels,ensure_ascii=False,indent=1)+'\n')
