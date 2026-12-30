import unittest

from economy import Account, Effects
from planner import Planner, Route, Solver, marginal_values
from planning_experiment import sample_policy
from shop_s19 import Goal


def example(**kwargs):
    return Planner({"A":1,"B":1}, [Goal("A",1)], lambda s:(1,0),
                   outside={"A":29,"B":21}, **kwargs)


class PlanningTests(unittest.TestCase):
    def test_roll_down_reproduces_shop(self):
        m = example(horizon=1)
        for g in range(10):
            for free in (0,1):
                s = m.initial(Account(g,2,free_rolls=free),10)
                p = m.shop(2).exact(g,free)
                self.assertAlmostEqual(Solver(m,Route()).solve(s).outcome.joint,p)
                self.assertAlmostEqual(Solver(m).solve(s).outcome.joint,p)

    def test_automatic_shop_is_separate(self):
        m = example(horizon=2, effects=Effects(round_rolls=1))
        s = m.initial(Account(0,2),10)
        self.assertAlmostEqual(Solver(m,Route(wait=2)).solve(s).outcome.joint,.5)
        for edge in m.branches(s,"end"):
            self.assertEqual(edge.target.account.free_rolls,1)

    def test_reserve_and_free(self):
        m = example(horizon=1, reserve=10)
        s = m.initial(Account(11,2,free_rolls=1),10)
        self.assertAlmostEqual(Solver(m).solve(s).outcome.joint,.5)
        with self.assertRaises(ValueError):
            m.initial(Account(4,2),10)

    def test_elimination_and_partial_damage(self):
        m = Planner({"A":1},[Goal("A",1)],lambda s:(.25,{3:.4,5:.6}),
                    owned={"A":1},horizon=1)
        s = m.initial(Account(0,3),5)
        o = Solver(m).solve(s).outcome
        self.assertAlmostEqual(o.joint,.55)
        self.assertEqual(o.formed,1)
        self.assertAlmostEqual(o.hp,1.85)
        self.assertAlmostEqual(o.gold,.25*6+.3*5)

    def test_health_threshold_and_plateau(self):
        m = Planner({"A":1},[Goal("A",1)],lambda s:(0,5),horizon=1,owned={"A":1})
        solver = Solver(m)
        marginal = marginal_values(solver,m.initial(Account(0,2),5),3)
        self.assertEqual(marginal.hp_gain,1)
        self.assertEqual(marginal.gold_gain,0)
        self.assertIsNone(marginal.equivalent_gold)
        self.assertEqual(marginal_values(solver,m.initial(Account(0,2),6)).equivalent_gold,0)

    def test_cannot_see_shop_before_deciding_to_roll(self):
        m = example(horizon=1)
        s = m.initial(Account(3,2),10)
        solver = Solver(m)
        self.assertEqual(solver.solve(s).action,"roll")
        self.assertAlmostEqual(solver.solve(s).outcome.joint,.5)
        for edge in m.branches(s,"roll"):
            node = solver.resolve(edge)
            self.assertEqual(node.account.gold,1-node.bought[0])
            self.assertEqual(solver.solve(node).action,"end")

    def test_level_first_and_pve(self):
        m = Planner({"A":2},[Goal("A",1)],lambda s: self.fail("PvE called forecast"),
                    start_round=(2,7),horizon=1)
        s = m.initial(Account(8,2),1)
        choice = Solver(m).solve(s)
        self.assertEqual(choice.action,"xp")
        self.assertEqual(choice.outcome.joint,1)

    def test_one_guarantee_not_repeated(self):
        m = Planner({"金克丝":4,"A":1},[Goal("金克丝",2)],lambda s:(1,0),
                    unlocked=["金克丝"],guarantee="金克丝", horizon=1)
        s = m.initial(Account(10,2,free_rolls=3),10)
        self.assertEqual(Solver(m).solve(s).outcome.joint,0)

    def test_optimum_and_sampling(self):
        m = example(horizon=2)
        s = m.initial(Account(8,2),10)
        best = Solver(m).solve(s).outcome.joint
        for route in [Route(),Route(wait=1),Route(level=3),Route(floor=4)]:
            self.assertGreaterEqual(best+1e-10,Solver(m,route).solve(s).outcome.joint)
        solver = Solver(m,Route(wait=2))
        trial = sample_policy(solver,s,1000)
        self.assertEqual(trial,sample_policy(solver,s,1000))
        self.assertAlmostEqual(trial[0][0],.5,delta=.06)

    def test_bad_probabilities(self):
        m = Planner({"A":1}, [Goal("A",1)],lambda s:(.7,{5:.3}))
        with self.assertRaises(ValueError):
            Solver(m).solve(m.initial(Account(0,2),5))
