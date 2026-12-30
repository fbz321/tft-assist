import unittest

from augments import DB, PATHS, POLICIES, compare, order_test, profiles, simulate
from economy import Account, Effects, step


class EffectsTest(unittest.TestCase):
    def test_loss_before_interest(self):
        row = step(Account(18, 4), (2, 1), "loss", effects=Effects(loss_gold=2, loss_rolls=1))
        self.assertEqual((row.interest, row.end.gold, row.end.free_rolls), (2, 26, 1))

    def test_pve_and_round_grants(self):
        e = Effects(pvp_start_gold=3, loss_gold=2, loss_xp=3, round_rolls=1)
        a = step(Account(10, 4), (2, 6), "loss", effects=e)
        b = step(a.end, (2, 7), "pve", effects=e)
        self.assertEqual((a.round_gold, b.round_gold, b.combat_gold), (0, 3, 0))
        self.assertEqual((b.end.xp, b.end.free_rolls), (7, 2))

    @unittest.skipUnless(DB.exists(), "requires S19 snapshot")
    def test_paired_experiments(self):
        results = list(compare())
        self.assertEqual(len(results), 144)
        rows = {(r[1], r[2]): r for r in results if r[0] == "交替"}
        self.assertEqual(rows["买六次经验", "升级咯！"][7], 20)
        self.assertEqual(rows["存钱", "耐心学习"][7], 25)
        self.assertEqual(rows["每轮D一次", "DD街区"][-2:], [11, 1])

    @unittest.skipUnless(DB.exists(), "requires S19 snapshot")
    def test_gold_conservation(self):
        for _, rules, effects in profiles():
            for path in PATHS.values():
                for actions in POLICIES.values():
                    gold = 20 + effects.pick_gold
                    for row in simulate(path, actions, rules, effects):
                        gold += (row.win + row.combat_gold + row.base + row.interest
                                 + row.streak_bonus + row.round_gold - row.action_cost)
                        self.assertEqual(gold, row.end.gold)

    @unittest.skipUnless(DB.exists(), "requires S19 snapshot")
    def test_order_bounds(self):
        data = {r[0]: r[2:] for r in order_test() if r[1] == "花到上头"}
        self.assertEqual(data["存钱"], [252, -18, -18, -18, 0])
        self.assertEqual(data["每战买牌7金"], [252, 13, 18.06, 20, 252])
