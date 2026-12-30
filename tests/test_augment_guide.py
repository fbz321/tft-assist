import unittest
from augment_guide import describe, build_pool


class GuideTests(unittest.TestCase):
    def test_describe(self):
        entry=dict(effects={'Damage':.34,'Count':2},
                   desc='<b>@count@</b>次，每次@Damage*100@%。<br><rules>2025赛事</rules>')
        self.assertEqual(describe(entry),'2次，每次34%。')

    def test_grade_source_guard(self):
        for grades in [{}, {str(i):'X' for i in range(179)}]:
            with self.assertRaisesRegex(ValueError,'MetaBot'):
                build_pool(None,grades,{})
