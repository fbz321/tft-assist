import json
import unittest

import meta


def row(top=53.9, win=12.6, sample=1000, slug='slayer-viego-briar'):
    return dict(top=top, win=win, sample=sample, slug=slug, name='test')


class StrengthTest(unittest.TestCase):
    def test_exact_cutoffs_and_baseline(self):
        self.assertEqual(meta.assess(row(50, 12.5))['score'], 100)
        self.assertEqual(meta.assess(row())['score'], 105)
        self.assertEqual(meta.assess(row())['reason'], '')
        self.assertEqual(meta.assess(row(53.8))['reason'], '指数不足')
        self.assertEqual(meta.assess(row(71, 36, 999))['reason'], '样本不足')
        self.assertEqual(meta.assess(row(49, 20))['reason'], '前四率低')
        self.assertEqual(meta.assess(row(60, 12))['reason'], '登顶率低')

    def test_invalid_rates_or_sample(self):
        for data in (row(101), row(40, 42), row(win=-1), row(sample=0), row(sample=3.5)):
            with self.assertRaises(ValueError):
                meta.assess(data)

    def test_import_filter_and_patch_guard(self):
        rows = [row(slug=str(i), sample=250) for i in range(28)]
        rows += [row(), row(55, 17, slug='kda-qiyana')]
        source = dict(set=19, patch='19.2b', catalogPatch='19.2b', generatedDate='2026-12-28',
                      totalBoards=9000, liveRegions=['KR','NA1','EUW1','VN2','TW2'], comps=rows)
        html = ('9,000 Platinum+ ranked boards<script id="tft-ssr-guide" type="application/json">'
                + json.dumps(source) + '</script>')
        snapshot = meta.extract(html)
        report, audit = meta.evaluate(snapshot)
        self.assertEqual([t['id'] for t in report['teams']], ['t7', 't2'])
        self.assertEqual(len(audit), 30)
        for bad in (html.replace('19.2b', '19.3'), html.replace('Platinum+', 'Gold+')):
            with self.assertRaises(ValueError):
                meta.extract(bad)
        snapshot['comps'][0]['sample'] = 1000
        with self.assertRaisesRegex(ValueError, 'new qualifying'):
            meta.evaluate(snapshot)
        snapshot['comps'][0] = snapshot['comps'][1]
        with self.assertRaisesRegex(ValueError, 'distinct'):
            meta.evaluate(snapshot)
