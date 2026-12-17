import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {expandMap} from '../src/world/map-paths.js';
import {huiyuanAnhuiSite} from '../src/landmarks/landmarks.js';
const assetRoot=process.argv[2]??'release/assets';
const raw=JSON.parse(read(assetRoot+'/district.json'));
const district=expandMap(raw,read(assetRoot+'/'+raw.pathFile));
assert(!district.features.some(([kind,id])=>kind==='building'&&String(id)==='333027581'),
  'simulated office facade must not remain on top of the authored pavilion');
const siteMap=read(assetRoot+'/site-map.json','utf8');
assert(siteMap.includes('世博安徽馆'),'do not remove the named pavilion from the POI map');
assert.equal(huiyuanAnhuiSite.key,'huiyuanAnhuiWall');
console.log('The package keeps the pavilion POI and removes only its generic facade.');
