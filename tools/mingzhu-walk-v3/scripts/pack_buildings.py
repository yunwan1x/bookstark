"""Compile the door survey made with tests/qa_auto.mjs building-survey against the collision map."""
import json, math, re, zlib
from pathlib import Path

surfaces='brick_wall_003 brick_wall_005 concrete_wall_004 floor_tiles_02 floor_tiles_06 marble_01 wood_floor_deck'.split()
models='SchoolChair_01 book_encyclopedia_set_01 cardboard_box_01 desk_lamp_arm_01 dining_chair_02 industrial_wall_lamp metal_office_desk modern_arm_chair_01 modern_coffee_table_01 modern_wooden_cabinet planter_box_01 power_box_01 rollershutter_door rollershutter_window_01 sofa_02 wheelchair_01'.split()

def category(name,use,family,seed):
    for i,pattern in enumerate(('医院|门诊|卫生院|诊所|hospital|clinic','酒店|宾馆|旅馆|hotel','教学|中学|小学|学院|图书馆|幼儿园|school|university|college|kindergarten','宿舍|住宅|公寓|apartments|residential|house|dormitory','仓储|仓库|厂房|industrial|warehouse','超市|商场|百货|retail|mall','办公|公司|中心|office|commercial')):
        if re.search(pattern,name+' '+use):return [6,5,3,0,4,1,2][i]
    return [[0,1,2,0,5][seed%5],0,4,1,3,2][family]

def venue_assignments(data, catalog):
    """Classify explicit names first. Fill sparse game services on anonymous
    commercial footprints only. Stable choices independent of survey order."""
    patterns = [(c[0],re.compile(c[4],re.I)) for c in catalog]
    assigned, sites, pool = {}, {c[0]:[] for c in catalog}, []
    for row in data:
        key,name,use,family,h,area,road,custom,x,z,yaw,offset,width = row
        match = next((k for text in (name,use) for k,rx in patterns if rx.search(text)),None)
        if match:
            assigned[key]=(match,False)
            sites[match].append((x,z))
        elif (not name and not custom and family==3 and use in ('','commercial','retail')
              and area>=160 and width>=3.2 and offset<=1.3):
            pool.append(row)
    # No fictional railway, runway or metro tunnel. These are off-site transfer halls.
    used=[]
    for c in catalog:
        k=c[0]
        target=2 if k in ('rail','metro','airport') else 6
        bulky=k in ('stadium','pool','park','mall','cinema','theatre','coach','bus','dealer','fire')
        for j in range(len(sites[k]),target):
            def score(row):
                x,z=row[8:10]
                far=min([((x-X)**2+(z-Z)**2)**.5 for X,Z in sites[k]]+[4600])
                other=min([((x-X)**2+(z-Z)**2)**.5 for X,Z in used]+[450])
                jitter=zlib.crc32((row[0]+k).encode())/4294967296
                return (min(1,row[5]/(600 if bulky else 220))*2+far/1300+other/300+jitter,row[0])
            if not pool:break
            row=max(pool,key=score)
            pool.remove(row)
            sites[k].append(row[8:10]);used.append(row[8:10])
            assigned[row[0]]=(k,True)
    assert all(sites.values())
    return assigned

def pack_buildings(release):
    data=json.loads(Path(__file__).parents[1].joinpath('qa-auto').joinpath('building-survey.json').read_text())
    catalog=json.loads(Path(__file__).parents[1].joinpath('src').joinpath('venue-catalog.json').read_text())
    by_type={c[0]:c for c in catalog}
    assert len(by_type)==len(catalog)==30
    assignments=venue_assignments(data['result'],catalog)
    public=[dict(zip(('id','label','title','kind','layout','tone','desk','zone','verb','action','fee','themes'),c[:4]+c[5:])) for c in catalog]
    (release/'venue-data.js').write_text('export const catalog='+json.dumps(public,ensure_ascii=False,separators=(',',':'))+';\nexport const types=Object.fromEntries(catalog.map(t=>[t.id,t]));\n')
    blocks=json.loads(Path(__file__).parents[1].joinpath('infill').joinpath('blocks.json').read_text())
    fronts=json.loads(Path(__file__).parents[1].joinpath('infill').joinpath('streetscape.json').read_text())['shops']
    rows=[]; ids=set(); numbers={}
    for id,name,use,family,h,area,road,custom,x,z,yaw,offset,width in data['result']:
        seed=zlib.crc32(id.encode())
        assert seed not in ids
        ids.add(seed)
        kind=category(name,use,family,seed)
        spec,generated=assignments.get(id,(None,False))
        zone,front=blocks['doors'].get(str(seed),(-1,0))
        # Resolve explicit building names before accepting an unknown-use
        # fallback. Keep curated venues and surveyed storefronts unchanged.
        if zone>=0 and not (spec or custom or front or str(seed) in fronts):
            if re.search('实验楼|实验室|理化楼|实训楼|科研楼|教学馆|工程训练中心',name):kind=3
            elif re.search('行政楼|办公楼',name):kind=2
            elif re.search('住宅楼|居民楼|(?:苑|花园|小区|公馆)(?:[东西南北]区)?[- ]?[0-9]+号楼$',name):kind=0
        if spec:
            kind=by_type[spec][3]
            if not name:
                name=(road or '街区')+' '+by_type[spec][2]+' '+str(100+seed%900)
        if not name:
            group=(road,kind)
            used=numbers.setdefault(group,set())
            number=100+seed%900
            while number in used:number+=1
            used.add(number)
            name=(road or '街区')+' '+['住宅','商店','办公楼','教学楼','仓库','酒店','门诊'][kind]+' '+str(number)
        levels=max(1,min(100,math.floor(h/[3,4,3.65,3.6,5,3.4,3.8][kind]+.45)))
        rows.append([seed,x,z,yaw,kind,levels,min(3,area//180),0 if custom or offset>1.3 else min(width,14),name,road]+([spec,int(generated),h] if spec else []))
        if zone>=0:
            # Positive code = regional finish. Negative also allows street retail.
            rows[-1]+=[None]*(13-len(rows[-1]))+[-zone-1 if front and kind==1 and not spec else zone+1]
        if str(seed) in fronts:
            assert zone>=0 and not front and not custom and not spec and kind in (0,1,2)
            rows[-1].append(fronts[str(seed)])
    (release/'assets/blocks.json').write_text(json.dumps(rows,separators=(',',':'),ensure_ascii=False))
    (release/'CITY-ASSET-LICENSE.txt').write_text('Poly Haven · CC0 1.0 · https://polyhaven.com/license\nReduced models and materials\n'+'\n'.join('https://polyhaven.com/a/'+name for name in models+surfaces))
