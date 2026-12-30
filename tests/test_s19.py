from pathlib import Path
import sqlite3
import tempfile
import unittest

from build_s19 import build

RAW = Path("data/raw/zh_cn.json")
CORES = Path("data/raw/cores.json")


@unittest.skipUnless(RAW.exists(), "download zh_cn.json for S19 integration tests")
class SnapshotTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        path = Path(folder.name) / "snapshot.sqlite"
        build(RAW, path, CORES if CORES.exists() else None)
        self.db = sqlite3.connect(path)
        self.addCleanup(self.db.close)

    def test_roster(self):
        rows = self.db.execute("SELECT buy_cost,count(*) FROM champions GROUP BY buy_cost")
        self.assertEqual(dict(rows), {1:15, 2:18, 3:16, 4:22, 5:19, 7:4})
        self.assertEqual(self.db.execute("SELECT count(*) FROM champions WHERE name='阿卡丽'").fetchone(), (2,))

    def test_links(self):
        self.assertEqual(self.db.execute("PRAGMA foreign_key_check").fetchall(), [])
        self.assertEqual(self.db.execute("SELECT count(*),sum(refs) FROM augments").fetchone(), (349,354))
        self.assertEqual(self.db.execute("SELECT count(*),count(distinct result) FROM recipes").fetchone(), (110,55))
        self.assertEqual(self.db.execute("SELECT count(*) FROM recipes WHERE result='DA_RabadonsDeathcap' AND component='DA_Component_NeedlesslyLargeRod'").fetchone(), (2,))

    @unittest.skipUnless(CORES.exists(), "optional local core snapshot")
    def test_cores(self):
        counts = self.db.execute("SELECT count(*) FROM cores GROUP BY comp")
        self.assertEqual([n for n, in counts], [6]*10)
