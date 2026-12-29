import unittest
from shop import hit_probability as hit


class ShopTest(unittest.TestCase):
    def test_without_replacement(self):
        self.assertAlmostEqual(hit(1, 5, 1, 1, 2), 2/5)

    def test_reset_between_shops(self):
        self.assertAlmostEqual(hit(1, 5, 1, 2, 2), 1-(3/5)**2)

    def test_mixed_tiers(self):
        self.assertAlmostEqual(hit(2, 4, 0.5, 1, 2), 0.5*0.5 + 0.25*5/6)

    def test_boundaries(self):
        self.assertEqual(hit(0, 8, 0.2, 5), 0)
        self.assertEqual(hit(3, 8, 0, 5), 0)
        self.assertEqual(hit(3, 8, 1, 0), 0)
        self.assertEqual(hit(8, 8, 1, 1), 1)

    def test_invalid_pool(self):
        with self.assertRaises(ValueError):
            hit(9, 8, 0.2, 1)
