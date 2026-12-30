"""Summarize the actual bookstark.cjs evidence in one place."""
from pathlib import Path
from PIL import Image,ImageChops
import sys,json
d=Path(sys.argv[1])
rows=json.loads((d/'offline-units.json').read_text())
bay=json.loads((d/'offline-bay-audio.json').read_text())
cache=json.loads((d/'warmed.json').read_text())
expected=['bay','posts','parallel','exit','turn','uturn','ramp','encounter','blind','merge','overhang']
assert [row['key'] for row in rows]==expected[1:]
assert not json.loads((d/'installed.json').read_text())['errors']
a,b=(Image.open(d/(p+'.png')).convert('RGB') for p in ['installed','reopened'])
assert a.size==b.size==(1440,960)
# bookstark.cjs then resizes for opening the director and changing lessons.
lesson_size=(1180,790)
box=ImageChops.difference(a,b).getbbox()
tracks={e['file'][:-4] for e in cache if e['file'].endswith('.mp3') and e['status']==200}
results=[]
for u in [dict(key='bay',voice=bay),*rows]:
    audio=u['voice']
    assert audio['volume']>0 and not audio['muted'] and audio['local']
    assert audio['t']>0 and audio['frame']>0 and audio['duration']>0
    assert u['key'] in tracks
    if u['key']!='bay':
        assert u['offline'] and u['mode']=='实时三维' and not u['overflows']
        for side in ['mirror','top']:
            with Image.open(d/f"offline-{u['key']}-{side}.png") as shot:
                assert shot.size==lesson_size
    results.append(dict(course=u['key'],target=u.get('frame',264),
        duration=audio['duration'],observedFrame=audio['frame'],audioTime=audio['t'],
        deltaAtProbe=round(audio['t']*30-audio['frame'],3)))
assert Image.open(d/'offline-homecoming.png').size==lesson_size
print(json.dumps(dict(viewport=a.size,courseViewport=lesson_size,openingDiff=box,cached=len(cache),tracks=len(tracks),
    courses=results,totalSeconds=sum(i['duration'] for i in results)),ensure_ascii=False,indent=2))
