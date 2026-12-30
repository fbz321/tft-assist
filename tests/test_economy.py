import unittest

from economy import Account, Rules, step


class EconomyTests(unittest.TestCase):
    def test_win_crosses_interest_threshold(self):
        start = Account(49, 7, 54, 4)
        save = step(start, (4, 2), "win")
        roll = step(start, (4, 2), "win", ["roll"])
        self.assertEqual(save.end, Account(62, 7, 56, 5))
        self.assertEqual(save.end.gold - roll.end.gold, 3)
        self.assertEqual(step(start, (4, 2), "loss").end.gold, 58)

    def test_streak_tiers_and_reversal(self):
        for length, bonus in enumerate([0, 1, 1, 1, 2, 3, 3], 1):
            for sign, result in [(1, "win"), (-1, "loss")]:
                a = Account(10, 6, streak=sign*(length-1))
                self.assertEqual(step(a, (3, 1), result).streak_bonus, bonus)
        row = step(Account(50, 6, streak=5), (3, 1), "loss")
        self.assertEqual((row.end.streak, row.streak_bonus), (-1, 0))

    def test_early_income_and_skipped_carousel(self):
        self.assertEqual(step(Account(0, 3), (2, 1), "loss").end.gold, 4)
        self.assertEqual(step(Account(0, 5), (2, 3), "loss").end, Account(5, 5, 2, -1))

    def test_pve_keeps_streak(self):
        row = step(Account(89, 7, streak=-6), (3, 7), "pve")
        self.assertEqual(row.end, Account(102, 7, 2, -6))

    def test_free_roll_and_trade_order(self):
        start = Account(0, 6, free_rolls=1)
        actions = ["roll", ("sell", 5), ("buy", 3), "roll"]
        self.assertEqual(step(start, (3, 2), "loss", actions).end, Account(5, 6, 2, -1))
        with self.assertRaises(ValueError):
            step(start, (3, 2), "loss", list(reversed(actions)))

    def test_xp_and_parameters(self):
        start = Account(100, 7, 54)
        self.assertEqual(step(start, (4, 2), "loss", ["xp"]).end, Account(106, 8, streak=-1))
        rules = Rules(interest_cap=10, xp_price=3, xp_amount=6, streak_step=2)
        row = step(start, (4, 2), "loss", ["xp"], rules)
        self.assertEqual(row.end, Account(112, 8, 2, -2))

    def test_reject_bad_round(self):
        for n in (4, 7):
            with self.assertRaises(ValueError):
                step(Account(0, 4), (2, n), "win")
