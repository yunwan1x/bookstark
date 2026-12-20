"""Source-level regression for the packed span/pier interface. python -m unittest discover -s tests -p test_bridge_piers.py"""
from pathlib import Path
import json
import sys
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from scripts.bridge_piers import correct_deck_piers

def road(key, points, width=8):
    return [key,key,'trunk',width,1,points]

class BridgePiers(unittest.TestCase):
    def test_changed_profile_legacy_unambiguous_and_unchanged_sites(self):
        n=road('upper',[[0,0,8],[0,18,12],[0,40,16]])
        orig=[[0,0,8],[0,18,10],[0,40,12],[400,0,6]]
        data={'decks':[n],'piers':orig.copy()}
        s=correct_deck_piers(data,{(0,40,12):16})
        self.assertEqual(data['piers'],[[0,0,8],[0,18,12],[0,40,16],[400,0,6]])
        self.assertEqual(s['retargeted'],2)
        self.assertIs(data['piers'][0],orig[0])
        self.assertIs(data['decks'][0],n)

    def test_crossing_support_only_beneath_lower_slab_and_real_foundation(self):
        D=[road('upper',[[0,-26,14],[0,0,14],[0,26,14]]),
           road('lower',[[-10,0,7.5],[10,0,7.5]],9)]
        src=[[0,-26,14],[0,0,14],[0,26,14]]
        d={'decks':D,'piers':src}
        s=correct_deck_piers(d,{})
        self.assertEqual(d['piers'],[src[0],[0,0,7.5],src[2]])
        self.assertEqual((s['support_lower'],s['omitted']),(1,0))
        before=list(d['piers']);correct_deck_piers(d,{})
        self.assertEqual(d['piers'],before)

    def test_partial_road_or_rail_edge_and_underpass_clearance(self):
        # q1: just touching the carriageway cannot become its own support.
        # q2: deep bore is below the already-vetted foundation. q3: shallow
        # portal needs free headroom above its negative road level.
        q=[[0,4.7,22],[40,0,12],[80,0,12],[120,2,12]]
        d={'decks':[road('a',[[-4,0,7],[4,0,7]]),road('b',[[36,0,-9],[44,0,-9]]),
                    road('c',[[76,0,-2],[84,0,-2]])],
           'rail':[['rail','passenger',1,[[116,0,7],[124,0,7]]]],'piers':q.copy()}
        s=correct_deck_piers(d,{})
        self.assertEqual(d['piers'],[q[1]]);self.assertEqual(s['omitted'],3)

    def test_actual_old_outer_profile_changes_on_silihe_bridge(self):
        base=Path(__file__).resolve().parents[1]
        d=json.loads((base/'infill/transport.json').read_bytes())
        outer=json.loads((base/'infill/outer.json').read_bytes())
        for deck in d['decks']:
            deck[-1]=outer['profiles'].get(deck[0],deck[-1])
        d['decks']+=outer['extra']
        src=list(d['piers']);s=correct_deck_piers(d,{})
        self.assertIn([2154.1,-10392,7.5],d['piers'])
        self.assertNotIn([2154.1,-10392,15],d['piers'])
        self.assertGreater(s['unchanged'],1000)
        # No unvetted new foundation on a road, footway, water or building.
        self.assertTrue({tuple(p[:2]) for p in d['piers']}<={tuple(p[:2]) for p in src})

if __name__=='__main__':
    unittest.main()
