"""Reproduce the exact known multilayer failures from the packed map's inputs.
Run with python -B tests/qa_deck_clearance.py. Browser driving remains a separate gate.
"""
from copy import deepcopy
import json
import math
from pathlib import Path
import sys
import unittest

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from scripts.bridge_clearance import separate_road_decks, SLAB

def load(f): return json.loads((ROOT/f).read_bytes())

def sample(road,x,z):
    best=(float("inf"),None)
    for a,b in zip(road,road[1:]):
        dx=b[0]-a[0];dz=b[1]-a[1];den=dx*dx+dz*dz
        if den==0:continue
        f=max(0,min(1,((x-a[0])*dx+(z-a[1])*dz)/den))
        d=math.hypot(a[0]+dx*f-x,a[1]+dz*f-z)
        best=min(best,(d,a[2]+f*(b[2]-a[2])))
    assert best[0]<.025,(x,z,best)
    return best[1]

class Grade(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        transit=load('infill/transport.json');outer=load('infill/outer.json')
        for row in transit['decks']:row[-1]=outer['profiles'].get(row[0],row[-1])
        transit['decks']+=outer['extra'];transit['access'].update(outer['access'])
        surface=load('base/assets/district.json')['features']+load('infill/ground.json')['roads']+outer['roads']
        cls.base=deepcopy({r[0]:r[-1] for r in transit['decks']})
        cls.end=deepcopy({r[1]:r[5] for r in surface if r[0]=='road'})
        cls.changed=separate_road_decks(transit,surface)
        cls.final={r[0]:r[-1] for r in transit['decks']}
        cls.surface={r[1]:r[5] for r in surface if r[0]=='road'}
    def test_real_separate_levels(self):
        pairs=[
          ('deck-329248499-323','deck-329248490-317',2317.4914,-4206.3424),
          ('deck-1069023703-856','deck-1069023700-855',5445.535,-13303.251),
          ('deck-192886006-64','deck-192886019-66',2514.89,-4122.92),
          ('deck-329247968-310','deck-491764104-420',2210.967,-8167.313),
          ('deck-x1184083592-212','deck-x1184057648-203',-4212.691,-99.945),
          ('deck-1281213455-1085','deck-x1582402515-323',-8068.404,-18258.612),
        ]
        for hi,lo,x,z in pairs:
            with self.subTest(upper=hi):
                def gap(roads):return sample(roads[hi],x,z)-sample(roads[lo],x,z)-SLAB
                self.assertLess(gap(self.base),4.50)
                self.assertGreaterEqual(gap(self.final),4.50)
    def test_ramps_are_not_cliffs(self):
        for id,limit in [('deck-192886019-66',.121),('deck-192886006-64',.121),('deck-x1184083592-212',.076),('deck-1281213455-1085',.101)]:
            p=self.final[id]
            with self.subTest(id=id):
                self.assertLessEqual(max(abs(a[2]-b[2])/math.dist(a[:2],b[:2]) for a,b in zip(p,p[1:])),limit)
    def test_zero_and_true_join(self):
        # This was *inside* two connected ramps with no real surface road at
        # the node; clamping it blindly to zero had made the level inversion.
        pt=(2320.5,-4114.6,0.0)
        h=self.changed[pt]
        for id in ['deck-329248497-322','deck-262813264-91']:
            self.assertIn([pt[0],pt[1],h],self.final[id])
        # In contrast the at-grade toe on the actual named road is preserved.
        self.assertIn([2530.7,-4151.9,0],self.final['deck-192886019-66'])
        # A legitimate longer rising road remains at the same layer/grade.
        self.assertEqual(self.base['deck-1069647487-889'],self.final['deck-1069647487-889'])
    def test_portals_use_same_alignment(self):
        key='rim-1184083593-4921';bridge='deck-x1184083592-212'
        a,old=self.end[key];A,new=self.surface[key]
        self.assertEqual(A,a);self.assertAlmostEqual(math.dist(new,old),60,places=2)
        # The ground/raised drive graph joins at the exact same xyz (zero).
        self.assertEqual(new+[0],self.final[bridge][0])
        self.assertAlmostEqual(math.dist(a,old),math.dist(a,new)+math.dist(new,old),places=4)
        self.assertEqual(self.base['deck-x1184057648-203'],self.final['deck-x1184057648-203'])
        self.assertEqual(self.base['deck-x1582402515-323'],self.final['deck-x1582402515-323'])
        self.assertTrue(all(v==self.end[k] for k,v in self.surface.items() if k!=key))
if __name__=='__main__':unittest.main()
