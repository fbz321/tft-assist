"""Build a local S19 snapshot from a downloaded zh_cn.json file."""
import argparse
import hashlib
import json
import os
from datetime import datetime, timezone
from pathlib import Path
import sqlite3
import tempfile

SEVEN = {"DA_BaronNashor19", "DA_Sona19", "DA_Rakan19", "DA_Smeech19"}
SOURCE = "https://raw.communitydragon.org/latest/cdragon/tft/zh_cn.json"

SCHEMA = """
PRAGMA foreign_keys=ON;
CREATE TABLE sources(kind TEXT PRIMARY KEY, url TEXT, patch TEXT, file_utc TEXT,
 sha256 TEXT, notes TEXT);
CREATE TABLE champions(id TEXT PRIMARY KEY, name TEXT NOT NULL, raw_cost INTEGER,
 buy_cost INTEGER, role TEXT, hp REAL, attack REAL, armor REAL, mana REAL, raw TEXT);
CREATE INDEX champion_name ON champions(name);
CREATE TABLE traits(id TEXT PRIMARY KEY, name TEXT UNIQUE NOT NULL, raw TEXT);
CREATE TABLE champion_traits(champion TEXT REFERENCES champions, trait TEXT REFERENCES traits,
 PRIMARY KEY(champion,trait));
CREATE TABLE items(id TEXT PRIMARY KEY, name TEXT NOT NULL, raw TEXT);
CREATE TABLE recipes(result TEXT REFERENCES items, slot INTEGER, component TEXT REFERENCES items,
 PRIMARY KEY(result,slot));
CREATE TABLE augments(id TEXT PRIMARY KEY, name TEXT NOT NULL, refs INTEGER, raw TEXT);
CREATE TABLE comps(name TEXT PRIMARY KEY, avg_place REAL CHECK(avg_place BETWEEN 1 AND 8),
 top4_pct REAL CHECK(top4_pct BETWEEN 0 AND 100));
CREATE TABLE cores(comp TEXT REFERENCES comps, champion TEXT REFERENCES champions,
 PRIMARY KEY(comp,champion));
"""


def dump(obj):
    return json.dumps(obj, ensure_ascii=False, allow_nan=False)


def record(db, kind, path, url, patch, notes):
    content = path.read_bytes()
    stamp = datetime.fromtimestamp(path.stat().st_mtime, timezone.utc).isoformat()
    db.execute("INSERT INTO sources VALUES(?,?,?,?,?,?)",
               (kind, url, patch, stamp, hashlib.sha256(content).hexdigest(), notes))
    return json.loads(content)


def populate(db, raw, cores=None):
    db.executescript(SCHEMA)
    data = record(db, "static", raw, SOURCE, None, "zh_CN · S19 · 补丁未独立确认")
    season, = [x for x in data["setData"] if x["mutator"] == "TFTSet19" and x["number"] == 19]
    traits = {}
    for t in season["traits"]:
        traits[t["name"]] = t["apiName"]
        db.execute("INSERT INTO traits VALUES(?,?,?)", (t["apiName"], t["name"], dump(t)))
    for c in season["champions"]:
        uid, s = c["apiName"], c["stats"]
        price = 7 if uid in SEVEN else c["cost"]
        db.execute("INSERT INTO champions VALUES(?,?,?,?,?,?,?,?,?,?)",
                   (uid, c["name"], c["cost"], price, c["role"], s["hp"],
                    s["damage"], s["armor"], s["mana"], dump(c)))
        db.executemany("INSERT INTO champion_traits VALUES(?,?)",
                       [(uid, traits[name]) for name in c["traits"]])
    wanted = set(season["items"] + season["augments"])
    lookup = {}
    for x in data["items"]:
        uid = x["apiName"]
        if uid in wanted:
            if uid in lookup:
                raise ValueError(f"duplicate definition: {uid}")
            lookup[uid] = x
    for uid in season["items"]:
        obj = lookup[uid]
        db.execute("INSERT INTO items VALUES(?,?,?)", (uid, obj["name"], dump(obj)))
    for uid in season["items"]:
        for slot, part in enumerate(lookup[uid]["composition"] or [], 1):
            db.execute("INSERT INTO recipes VALUES(?,?,?)", (uid, slot, part))
    for uid in sorted(set(season["augments"])):
        obj = lookup[uid]
        db.execute("INSERT INTO augments VALUES(?,?,?,?)",
                   (uid, obj["name"], season["augments"].count(uid), dump(obj)))
    if cores:
        rows = record(db, "cores", cores, "https://tftdesk.com/en/", "19.2b",
                      "KR NA1 EUW1 VN2 TW2 · 排位白金以上 · 仅核心，单阵容样本量与时间窗未知")
        for name, avg, rate, units in rows:
            db.execute("INSERT INTO comps VALUES(?,?,?)", (name, avg, rate))
            for unit in units.split():
                (uid,), = db.execute("SELECT id FROM champions WHERE name=? OR id=?", (unit, unit))
                db.execute("INSERT INTO cores VALUES(?,?)", (name, uid))
    if db.execute("PRAGMA integrity_check").fetchone() != ("ok",) or db.execute("PRAGMA foreign_key_check").fetchall():
        raise ValueError("SQLite integrity check failed")


def build(raw, output, cores=None):
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=output.parent, delete=False) as temp:
        path = Path(temp.name)
    try:
        db = sqlite3.connect(path)
        try:
            with db:
                populate(db, raw, cores)
        finally:
            db.close()
        os.replace(path, output)
    finally:
        path.unlink(missing_ok=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--raw", type=Path, default=Path("data/raw/zh_cn.json"))
    parser.add_argument("--cores", type=Path, help="Optional TFT Desk 19.2b core rows")
    parser.add_argument("--output", type=Path, default=Path("data/S19/tft.sqlite"))
    args = parser.parse_args()
    build(args.raw, args.output, args.cores)
    print(args.output)
