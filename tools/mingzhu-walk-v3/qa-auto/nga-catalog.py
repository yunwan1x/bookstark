"""Rebuild the curated game catalog from National Gallery of Art Open Data.
Usage: python3 qa-auto/nga-catalog.py /path/to/opendata/data /path/to/artifacts
Only metadata goes into the game. Download original IIIF previews separately.
Use a clean output directory when changing IDs or updating the image source.
"""
import csv
import json
from pathlib import Path
from uuid import UUID
from hashlib import sha256
from concurrent.futures import ThreadPoolExecutor
import argparse
import time
import requests
from PIL import Image
import io

# Curated paintings ONLY. Check IDs, eligibility, orientation and attribution.
by_artist = {
    "Johannes Vermeer": ("维米尔", {60:"戴红帽的女孩",1236:"持天平的女子",46437:"写信的女子"}),
    "Leonardo da Vinci": ("达·芬奇", {50724:"吉内薇拉·德·本奇"}),
    "Vincent van Gogh": ("梵高", {46505:"白衣女孩",106382:"自画像",52178:"普罗旺斯的农舍",61371:"荷兰的花田",72328:"玫瑰",163323:"奥维尔的绿色麦田",164923:"橙子、柠檬和蓝手套"}),
    "Claude Monet": ("莫奈", {61379:"撑阳伞的女人",52189:"韦特伊的花园",46654:"阳光下的鲁昂大教堂",46656:"菊芋花",74796:"日本桥",46523:"日落时的国会大厦",46657:"威尼斯的达穆拉宫",61374:"阿让特伊的桥",61377:"黄昏的滑铁卢桥",66425:"普维尔的悬崖",72138:"阿让特伊的花园",52186:"阿让特伊",46655:"吉维尼的塞纳河"}),
    "Mary Cassatt": ("卡萨特", {46569:"泛舟",46573:"拿向日葵的女人",61368:"蓝扶手椅上的小女孩"}),
    "Edgar Degas": ("德加", {46597:"四位舞者",1157:"赛马",46492:"红衣女孩"}),
    "Berthe Morisot": ("莫里索", {42285:"姐妹",46525:"女儿与鹦鹉",52192:"洛里昂港"}),
    "Henri Rousseau": ("卢梭", {61253:"有猴子的热带森林",46538:"岩石上的男孩"}),
    "Paul Gauguin": ("高更", {46623:"布列塔尼风景",53129:"布列塔尼的干草堆",93046:"牡丹静物"}),
    "John Constable": ("康斯特布尔", {1146:"白马",1147:"威文霍公园"}),
    "Winslow Homer": ("霍默", {30228:"顺风而行"}),
    "Camille Pissarro": ("毕沙罗",{46673:"晨光中的意大利大道",52195:"盛开的果园",52199:"巴黎卡鲁塞尔广场",66430:"伦敦查令十字桥"}),
    "Georges Seurat": ("修拉",{52225:"大碗岛习作",61383:"翁弗勒尔灯塔",157929:"格拉沃利讷海景"}),
    "Alfred Sisley": ("西斯莱",{62641:"初雪",46690:"林间小路"}),
    "Gustave Caillebotte": ("卡耶博特",{66404:"轻舟"}),
}

root=Path(__file__).resolve().parent

def compile_art(data):
    csv.field_size_limit(4_000_000)
    featured={str(i):(k,a,t) for k,(a,m) in by_artist.items() for i,t in m.items()}
    ids=(root/'nga-ids.txt').read_text().split()
    selected=set(ids)
    if len(selected)!=len(ids) or not featured.keys()<=selected:
        raise ValueError('Duplicate ID or missing featured painting')
    # Four records have two equally ranked open primary scans. Pin the
    # version used for this edition so CSV row ordering never changes it.
    scans={'43445':'8ab5b791-375d-4d74-86bd-a6e55ea36f07',
           '33255':'6fe00770-5a30-489e-8e67-973a985c4182',
           '126132':'d2d14906-88ef-43f6-b1a5-97c207b7797c',
           '32682':'f1ba2694-7733-49c5-80d4-a6bdd1b6f7c9'}
    info={}
    with (data/'objects.csv').open() as f:
        for row in csv.DictReader(f):
            key=row['objectid']
            if key not in selected:
                continue
            artist=row['attribution']
            if row['classification'].lower()!='painting' or not artist or not row['title']:
                raise ValueError(key)
            if key in featured and artist!=featured[key][0]:
                raise ValueError(key)
            info[key]={'id':int(key),'artist':artist,'title':row['title'],'date':row['displaydate']}
    with (data/'published_images.csv').open() as f:
        for im in csv.DictReader(f):
            key=im['depictstmsobjectid']
            if key not in selected or im['viewtype']!='primary':
                continue
            if key in scans and im['uuid']!=scans[key]:
                continue
            if im['openaccess']!='1' or im['maxpixels'] or im['iiifurl']!='https://api.nga.gov/iiif/'+str(UUID(im['uuid'])):
                raise ValueError(key)
            item=info[key]
            if 'uuid' in item:
                raise ValueError('Ambiguous primary image '+key)
            item.update(uuid=im['uuid'],ratio=round(int(im['width'])/int(im['height']),2))
            if key in featured:
                item['zh']=featured[key][1:]
    return [info[k] for k in ids]


def check_image(item,folder):
    url='https://api.nga.gov/iiif/'+item['uuid']+'/full/!640,640/0/default.jpg'
    path=folder/(str(item['id'])+'.jpg')
    if path.is_file():
        raw=path.read_bytes()
    else:
        for attempt in range(3):
            try:
                time.sleep(.36)
                response=requests.get(url,timeout=20)
                if response.status_code==429:
                    time.sleep(30)
                response.raise_for_status()
                if response.headers['Content-Type'].split(';')[0]!='image/jpeg':
                    raise ValueError('Bad response for '+url)
                raw=response.content
                break
            except requests.RequestException:
                if attempt==2:
                    raise
                time.sleep(3+attempt)
    with Image.open(io.BytesIO(raw)) as im:
        w,h=im.size
        if im.format!='JPEG' or max(w,h)!=640 or min(w,h)<120 or abs(w/h-item['ratio'])>.08 or len(raw)>1048576:
            raise ValueError(url)
        im.load()
    if not path.exists():
        path.write_bytes(raw)
    item.update(width=w,height=h,bytes=len(raw),sha256=sha256(raw).hexdigest())
    return item


if __name__=='__main__':
    args=argparse.ArgumentParser(description=__doc__)
    args.add_argument('data',type=Path)
    args.add_argument('out',type=Path)
    a=args.parse_args()
    folder=a.out/'collection'
    folder.mkdir(parents=True,exist_ok=True)
    works=compile_art(a.data)
    with ThreadPoolExecutor(4) as workers:
        rows=list(workers.map(lambda item:check_image(item,folder),works))
    if {f.name for f in folder.iterdir()}!={str(item['id'])+'.jpg' for item in rows}:
        raise ValueError('Unexpected file in the upload folder')
    if len({item['sha256'] for item in rows})!=len(rows):
        raise ValueError('Duplicate image in the selection')
    info=json.dumps(rows,ensure_ascii=False,indent=1)+'\n'
    edition='nga-'+str(len(rows))+'-'+sha256(info.encode()).hexdigest()[:12]
    (a.out/'collection.json').write_text(info)
    (a.out/'edition.txt').write_text(edition+'\n')
    def compact(item):
        author,title=item.get('zh',[item['artist'],item['title']])
        return [item['id'],round(item['width']/item['height'],3),author,title,int('zh' in item)]
    blob=',\n'.join(' '+json.dumps(compact(r),ensure_ascii=False,separators=(',',':')) for r in rows)
    path=root.parent/'src/landmarks/venues/museum-catalog.js'
    path.write_text('// National Gallery of Art, Washington. Generated by qa-auto/nga-catalog.py.\n'
                    "export const edition='"+edition+"';\nexport const works=[\n"+blob+'\n];\n')
    sizes=[r['bytes'] for r in rows]
    print(edition,'count',len(rows),'bytes',sum(sizes),'smallest',min(sizes),'largest',max(sizes),
          'portrait',sum(r['ratio']<1 for r in rows),'attributions',len({r['artist'] for r in rows}))
