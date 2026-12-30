import unittest

import live_s19


class CnImportTests(unittest.TestCase):
    def test_scoring(self):
        self.assertEqual(live_s19.score(55.4,15.5,5.3),(116.08,''))
        self.assertEqual(live_s19.score(53.9,12.6,1),(105,''))
        self.assertEqual(live_s19.score(57,15,.9)[1],'出场率低')
        with self.assertRaises(ValueError):
            live_s19.score(12,20,6)

    def test_window_and_count_guards(self):
        with self.assertRaisesRegex(ValueError,'dates'):
            live_s19.read_rank('19.1')
        with self.assertRaisesRegex(ValueError,'primary'):
            live_s19.read_rank('国服排位 67.5 万局，版本 19.2b（12-19 至 12-30）')

    def test_mismatched_snapshot(self):
        with self.assertRaisesRegex(ValueError,'Inconsistent'):
            live_s19.read_desk({'displayPatch':'19.1'},{},'')
