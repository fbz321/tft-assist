import math
import unittest

from formation import bottlenecks, formation_cost
from shop_s19 import Shop, Goal


class FormationTests(unittest.TestCase):
    def test_geometric_mean_free_and_quantiles(self):
        # 1 target among 10, shop size 5: geometric success probability 1/2.
        model = Shop({"A":1,"B":1}, 2, [Goal("A",1)], outside={"A":29,"B":21})
        for free in (0,1,3):
            c = formation_cost(model, free=free)
            self.assertAlmostEqual(c.expected, 1+4*(.5**free))
            self.assertEqual(c.quantiles[.5], 1+2*max(0,1-free))
            self.assertEqual(c.quantiles[.9], 1+2*max(0,4-free))
        limited = formation_cost(model,max_rolls=1)
        self.assertIsNone(limited.quantiles[.8])
        self.assertFalse(limited.blocked)
        self.assertAlmostEqual(limited.expected,5)

    def test_two_targets_and_missing_one(self):
        m = Shop({"A":1,"B":1,"C":1},2,[Goal("A",1),Goal("B",1)],
                 outside={"A":29,"B":29,"C":26})
        c = formation_cost(m)
        self.assertAlmostEqual(c.expected,2+2*(1+1/3))
        self.assertEqual(c.quantiles,{.5:4,.8:6,.9:6})
        for p in bottlenecks(m,4).values():
            self.assertAlmostEqual(p,1/6)

    def test_minimum_budget(self):
        m = Shop({"A":4,"B":4,"C":1,"D":2,"E":3,"F":5},8,
                 [Goal("A",3),Goal("B",3)],owned={"A":1})
        for p,budget in formation_cost(m,free=2).quantiles.items():
            self.assertGreaterEqual(m.exact(budget,2),p)
            self.assertLess(m.exact(budget-1,2),p)

    def test_unreachable_and_completed(self):
        for m in [Shop({"A":5},6,[Goal("A",1)]),
                  Shop({"A":4},8,[Goal("A",9)],outside={"A":2}),
                  Shop({"金克丝":4},8,[Goal("金克丝",1)])]:
            c = formation_cost(m)
            self.assertTrue(c.blocked)
            self.assertEqual(c.expected, math.inf)
        m = Shop({"A":4},8,[Goal("A",3)],owned={"A":3})
        self.assertEqual(formation_cost(m).expected,0)

    def test_pending_is_single_use(self):
        m = Shop({"金克丝":4,"A":1},2,[Goal("金克丝",1)],
                 unlocked=["金克丝"],guarantee="金克丝")
        self.assertAlmostEqual(formation_cost(m).expected,6)
        self.assertEqual(formation_cost(m,1).quantiles[.9],4)
        two = Shop({"金克丝":4,"A":1},2,[Goal("金克丝",2)],
                   unlocked=["金克丝"],guarantee="金克丝")
        self.assertTrue(formation_cost(two).blocked)
