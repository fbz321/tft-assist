import unittest
from pathlib import Path

from shop import hit_probability
from shop_s19 import Goal, Shop, ODDS, LOCKED, roster


class RollDown(unittest.TestCase):
    def test_one_copy_closed_form(self):
        model = Shop({"A":4,"B":4,"C":1,"D":2,"E":3,"F":5},8,[Goal("A",3)],{"A":2})
        self.assertAlmostEqual(model.exact(24),hit_probability(8,18,.30,10))

    def test_multiple_copies_without_replacement(self):
        model = Shop({"A":1,"B":1},2,[Goal("A",2)],outside={"A":28,"B":26})
        self.assertAlmostEqual(model.exact(4),4/6)
        self.assertAlmostEqual(model.exact(6),1)

    def test_shared_pool_and_joint_probability(self):
        model = Shop({"A":1,"B":1,"C":1},2,[Goal("A",1),Goal("B",1)],
                     outside={"A":29,"B":29,"C":26})
        self.assertAlmostEqual(model.exact(4),4/6)
        self.assertEqual(model.exact(3),0)
        self.assertAlmostEqual(model.exact(2,free=1),4/6)
        self.assertEqual(model.exact(1,free=20),0)

    def test_mixed_costs(self):
        model = Shop({"A":1,"B":2},3,[Goal("A",1),Goal("B",1)])
        self.assertAlmostEqual(model.exact(5),1-.75**5-.25**5)

    def test_empty_tier_and_exhaustion(self):
        model = Shop({"A":2},3,[Goal("A",2)],outside={"A":23})
        self.assertEqual(model.exact(6),1)
        self.assertEqual(model.sample(6,trials=20),1)
        self.assertEqual(Shop({"A":1},2,[Goal("A",3)],outside={"A":28}).exact(100),0)

    def test_unlock_and_price(self):
        prices = {"娑娜":7,"A":1}
        goal = [Goal("娑娜",1)]
        self.assertEqual(Shop(prices,8,goal).exact(100),0)
        model = Shop(prices,8,goal,unlocked=["娑娜"],guarantee="娑娜")
        self.assertEqual(model.cost,7)
        self.assertEqual(model.exact(8),0)
        self.assertAlmostEqual(model.exact(9),1)
        self.assertEqual(model.sample(7,free=1,trials=10),1)

    def test_guarantee_consumes_one_slot(self):
        model = Shop({"A":1,"B":1,"艾希":2},2,[Goal("A",1)],
                     unlocked=["艾希"],guarantee="艾希")
        self.assertAlmostEqual(model.exact(3),hit_probability(30,60,1,1,slots=4))

    def test_unlock_penalty(self):
        def model(n):
            return Shop({"金克丝":4,"A":4},8,[Goal("金克丝",9)],{"金克丝":7},
                        unlocked=["金克丝"],unlockers={"金克丝":n})
        self.assertLess(model(1).exact(10),model(4).exact(10))

    def test_already_complete_and_invalid_input(self):
        self.assertEqual(Shop({"A":4},8,[Goal("A",3)],{"A":3}).exact(0),1)
        with self.assertRaises(ValueError):
            Shop({"A":4},8,[Goal("A",3)],{"A":3},{"A":8})

    def test_seeded_sample(self):
        model = Shop({"A":1,"B":1},2,[Goal("A",3)])
        p = model.sample(5,trials=4000)
        self.assertAlmostEqual(p,model.exact(5),delta=.03)
        self.assertEqual(p,model.sample(5,trials=4000))

    @unittest.skipUnless(Path("data/S19/tft.sqlite").exists(), "requires S19 snapshot")
    def test_s19(self):
        prices = roster()
        self.assertEqual(len(LOCKED),32)
        self.assertTrue(all(sum(row)==100 for row in ODDS.values()))
        s = Shop(prices,8,[Goal("阿狸",3)],{"阿狸":1})
        self.assertEqual(s.rolls(50),21)
        self.assertAlmostEqual(s.exact(50),.61989303)
        self.assertAlmostEqual(sum(s.transitions((0,),False).values()),1)

    def test_level_plans_round_up_xp(self):
        from economy import Account
        from shop_s19 import compare_levels
        plans = compare_levels(Account(50,7,54,free_rolls=2),{"A":4,"B":1},
                               [Goal("A",3)],reserve=10,owned={"A":1})
        self.assertEqual([(p.level,p.xp_spend,p.max_rolls) for p in plans],
                         [(7,0,18),(8,8,14)])
