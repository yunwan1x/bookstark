"""Exact slab envelopes and fixed network seams at the paired South Ring landing."""
from copy import deepcopy
import json
from math import hypot
from pathlib import Path
import sys
import unittest

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from scripts.bridge_clearance import separate_road_decks
from scripts.bridge_piers import correct_deck_piers
from scripts.parallel_bridge_fit import fit_parallel_landing, SETUPS

def read(f):return json.loads((ROOT/f).read_bytes())

def data(outer=True):
    transit=read('infill/transport.json')
    surface=read('base/assets/district.json')['features']+read('infill/ground.json')['roads']
    if outer:
        additions=read('infill/outer.json')
        for row in transit['decks']:row[-1]=additions['profiles'].get(row[0],row[-1])
        transit['decks']+=additions['extra'];transit['access'].update(additions['access'])
        surface+=additions['roads']
    return transit,surface

def cross(a,b,c):return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])

def bounds(a,b,w):
    x,z,*_=a;X,Z,*_=b;dx,dz=X-x,Z-z;ln=hypot(dx,dz)
    s,c=dx/ln,dz/ln
    # Full concrete/asphalt strips, including the renderer's longitudinal lap.
    v=w/2;pad=.09
    return [(x-s*pad+c*v,z-c*pad-s*v),(X+s*pad+c*v,Z+c*pad-s*v),
            (X+s*pad-c*v,Z+c*pad+s*v),(x-s*pad-c*v,z-c*pad+s*v)]

def clipped(p,q):
    for c,d in zip(q,q[1:]+q[:1]):
        out=[]
        for a,b in zip(p,p[1:]+p[:1]):
            u=cross(c,d,a);v=cross(c,d,b)
            if u>=0:out.append(a)
            if (u>=0)!=(v>=0):out.append(tuple(x+(y-x)*u/(u-v) for x,y in zip(a,b)))
        p=out
        if not p:break
    return p

def overlap(a,b):
    p=clipped(a,b)
    return abs(sum(cross((0,0),u,v) for u,v in zip(p,p[1:]+p[:1]))*.5)

def distance(p,a,b):
    dx=b[0]-a[0];dz=b[1]-a[1];s=dx*dx+dz*dz
    f=max(0,min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(s or 1)))
    return hypot(a[0]+dx*f-p[0],a[1]+dz*f-p[1])

def gap(a,b):
    if overlap(a,b)>.000001:return 0
    return min(distance(p,u,v) for A,B in ((a,b),(b,a)) for p in A for u,v in zip(B,B[1:]+B[:1]))

def slabs(rows,prefix):
    for id,_,_,w,_,p in rows:
        if not id.startswith(prefix):continue
        for a,b in zip(p,p[1:]):
            if max(a[0],b[0])<3990 or min(a[0],b[0])>4234:continue
            if min(a[1],b[1])> -3910 or max(a[1],b[1])< -4015:continue
            if hypot(a[0]-b[0],a[1]-b[1])>.001:yield bounds(a,b,w)

class ParallelLanding(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.transit,cls.surface=data()
        cls.changes=separate_road_decks(cls.transit,cls.surface)
        cls.baseline=deepcopy(cls.transit)
        cls.unchanged_piers=deepcopy(cls.transit)
        ids={ground for _,_,_,ground,*_ in SETUPS}|{'fill-303075085-557','fill-926487365-2282'}
        cls.original={r[1]:deepcopy(r[5]) for r in cls.surface if r[1] in ids}
        cls.fit=fit_parallel_landing(cls.transit,cls.surface)
        cls.before={r[0]:r for r in cls.baseline['decks']}
        cls.after={r[0]:r for r in cls.transit['decks']}
        cls.at_grade={r[1]:r[5] for r in cls.surface if r[1] in ids}
    def test_true_ramps_move_out_of_both_running_slabs(self):
        east,re,west,rw = 'deck-131892063-42','deck-926477775-737','deck-512262931-454','deck-926477781-740'
        for main,ramp,min_clear in [(east,re,.29),(west,rw,.34),(east,west,.14)]:
            with self.subTest(main=main,ramp=ramp):
                a,b=list(slabs(self.transit['decks'],main)),list(slabs(self.transit['decks'],ramp))
                self.assertTrue(a and b)
                self.assertGreater(min(gap(p,q) for p in a for q in b),min_clear)
        for m,r in [(east,re),(west,rw)]:
            a,b=list(slabs(self.baseline['decks'],m)),list(slabs(self.baseline['decks'],r))
            self.assertGreater(sum(overlap(p,q) for p in a for q in b),80)
    def test_topology_width_grade_and_unaffected_frontage(self):
        self.assertEqual(len(self.fit['sections']),4)
        for key,ramp,toe,ground,connect,*_ in SETUPS:
            a,b,c=[self.after[n] for n in (key,key+'001',key+'002')]
            self.assertEqual([a[3],b[3],c[3]],[10.5,10.05,9.6])
            self.assertEqual(self.before[ramp],self.after[ramp])
            for row in (a,b,c):
                meta=self.transit['access'][row[0]]
                self.assertEqual(int(meta.get('lanes',round(row[3]/3.25))),3)
                self.assertEqual(meta['width'],row[3])
            # Every affected old height sample remains present at the same
            # longitudinal x; only the local horizontal alignment changed.
            old={tuple((p[0],p[2])) for p in self.before[key][-1]}
            allp={tuple((p[0],p[2])) for row in (a,b,c) for p in row[-1]}
            self.assertTrue(old<=allp)
            ends=[[tuple(p) for p in (row[-1][0],row[-1][-1])] for row in (a,b,c)]
            self.assertEqual(len(set(ends[0])&set(ends[1])),1)
            self.assertEqual(len(set(ends[1])&set(ends[2])),1)
            landing=next(p for p in ends[2] if p[0]==toe[0])
            self.assertEqual(landing[2],0)
            self.assertIn(list(landing[:2]),self.at_grade[ground])
            self.assertIn(list(connect),self.at_grade[ground])
            self.assertLess(max(abs(x[2]-y[2])/hypot(x[0]-y[0],x[1]-y[1])
                         for r in (b,c) for x,y in zip(r[-1],r[-1][1:])),.078)
        for key in ['fill-303075085-557','fill-926487365-2282']:
            self.assertEqual(self.original[key],self.at_grade[key])
        # The other near-parallel finding was a real West Ring merge.
        for key in ['deck-1182176014-958','deck-1416453873-1215']:
            self.assertEqual(self.before[key],self.after[key])
    def test_original_column_caps_still_seated(self):
        self.assertEqual(self.fit['seatAdjustments'],7)
        self.assertLessEqual(self.fit['shiftedFoundations'],1)
        for old,new in zip(self.baseline['piers'],self.transit['piers']):
            if old==new:continue
            self.assertLess(hypot(old[0]-new[0],old[1]-new[1]),.40)
            for k in ('fill-303075085-557','fill-926487365-2282'):
                w=self.at_grade[k];self.assertGreater(min(distance(new,a,b) for a,b in zip(w,w[1:])),5.15)
        fused=deepcopy(self.transit)
        aa=correct_deck_piers(fused,self.changes);bb=correct_deck_piers(self.unchanged_piers,self.changes)
        self.assertEqual(aa['after'],bb['after'])
    def test_core_build_and_drift(self):
        p,q=data(False);separate_road_decks(p,q)
        self.assertEqual(len(fit_parallel_landing(p,q)['sections']),4)
        self.assertIsNone(fit_parallel_landing(p,q),'never apply the fit twice')
        p,q=data(False);p['access'].pop('deck-512262931-454')
        intact=deepcopy(p)
        self.assertIsNone(fit_parallel_landing(p,q))
        self.assertEqual(p,intact,'topology drift must not half-apply the pair')

if __name__=='__main__':unittest.main()
