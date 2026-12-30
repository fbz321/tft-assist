"""Generate an unpacked MV3 extension and a standalone offline preview."""
import json
import live_s19
import assist_catalog
import assist_augments
import assist_opening
import augment_guide
import re
from base64 import b64encode
from assist_icons import local, sources, valid
import sqlite3
from pathlib import Path
from shutil import copyfile
from zipfile import ZipFile, ZIP_DEFLATED
from shop_s19 import LOCKED, Goal, Shop, roster, ODDS, COPIES
from economy import Rules
from dataclasses import asdict
import argparse

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "extension"
OUT = ROOT / "outputs"
DEST = OUT / "tft-assist"


def export(db):
    icons = {uid: "icons/"+local(path).name for uid,path in sources(db)}
    heroes = {}
    for uid, name, cost, role, traits in db.execute("""
        SELECT c.id,c.name,c.buy_cost,c.role,group_concat(t.name,' / ')
        FROM champions c JOIN champion_traits ct ON c.id=ct.champion
        JOIN traits t ON t.id=ct.trait GROUP BY c.id ORDER BY c.buy_cost,c.id"""):
        locked = name in LOCKED or uid in LOCKED
        if name == "阿卡丽":
            name += "·KDA" if "KDA" in uid else "·真实"
        heroes[name] = dict(icon=icons[uid],id=uid,cost=cost,role=role,traits=traits,locked=locked)
    recipes = {}
    for item, component in db.execute("""
        SELECT i.name,c.name FROM recipes r JOIN items i ON r.result=i.id
        JOIN items c ON r.component=c.id ORDER BY r.result,r.slot"""):
        recipes.setdefault(item,[]).append(component)
    if len(heroes) != 94 or len(recipes) != 55 or any(len(v)!=2 for v in recipes.values()):
        raise ValueError("S19 data incomplete")
    augments = [dict(name=name,id=uid,icon=icons[uid])
                for uid,name in db.execute("SELECT id,name FROM augments ORDER BY name,id")]
    if len(augments) != 349:
        raise ValueError("S19 augment list incomplete")
    return dict(heroes=heroes,recipes=recipes,augments=augments)


def benchmark(heroes):
    """Same tier, buy price and unlock flag yield identical isolated probabilities."""
    prices = roster(ROOT / "data/S19/tft.sqlite")
    table = {}
    for h in heroes.values():
        key = h["cost"], h["locked"]
        if key not in table:
            unit = next(n for n, price in prices.items()
                        if price == h["cost"] and (n in LOCKED) == h["locked"])
            table[key] = {}
            for level in range(5, 11):
                shop = Shop(prices, level, [Goal(unit,3)], owned={unit:1},
                            unlocked=[unit] if h["locked"] else [])
                table[key][level] = round(100*shop.exact(30), 2)
        h["benchmark"] = table[key]


def build():
    DEST.mkdir(exist_ok=True,parents=True)
    db = sqlite3.connect((ROOT / "data/S19/tft.sqlite").as_uri()+"?mode=ro",uri=True)
    try:
        data = export(db)
        data["guide"] = augment_guide.guide(db)
    finally:
        db.close()
    current = live_s19.load()
    data["meta"] = current["meta"]
    live_s19.report(current,OUT)
    for team in data["meta"]["teams"]:
        units = team["units"]
        if len(set(units)) != len(units) or set(units).difference(data["heroes"]):
            raise ValueError("Check S19 lineup: " + team["name"])
    benchmark(data["heroes"])
    package(data)


def package(data, archive=None):
    DEST.mkdir(exist_ok=True, parents=True)
    data["rules"] = dict(**asdict(Rules()), odds=ODDS, copies=COPIES)
    equipment = assist_catalog.extend(data)
    data["opening"] = assist_opening.load(data)
    stats = json.loads((ROOT / "data/S19/combat-19.2b.json").read_text(encoding="utf8"))
    if set(stats) != {hero["id"] for hero in data["heroes"].values()}:
        raise ValueError("S19 combat data does not match the champion list")
    for hero in data["heroes"].values():
        hero["stats"] = stats[hero["id"]]
    equipment.update(assist_augments.extend(data))
    assist_augments.report(data["guide"], OUT)
    paths = set(equipment) | {x["icon"] for x in [*data["heroes"].values(), *data["augments"]]}
    embedded = {}
    icon_names = {}
    aliases = {}
    (DEST / "icons").mkdir(exist_ok=True)
    for name in sorted(paths):
        raw = equipment.get(name)
        if raw is None:
            raw = archive.read(name) if archive else (ROOT/"data/raw"/name).read_bytes()
        if not valid(raw):
            raise ValueError(name)
        (DEST/name).write_bytes(raw)
        # Some distinct catalog paths contain byte-identical PNGs. Store
        # their payload only once in the single-file HTML, preserving all keys.
        if raw in icon_names:
            aliases[name] = icon_names[raw]
        else:
            icon_names[raw] = name
            embedded[name] = b64encode(raw).decode("ascii")
    if not archive:
        with ZipFile(OUT/"S19-Icons.zip","w",ZIP_DEFLATED) as z:
            for group, records in (("英雄", data["heroes"].items()),
                                   ("装备", data["items"].items()),
                                   ("海克斯", ((a["name"],a) for a in data["augments"]))):
                for label, entry in records:
                    stem = re.sub(r'[\\/:*?"<>|]', "_", label+"__"+entry["id"])
                    z.write(DEST/entry["icon"], f"{group}/{stem}.png")
    script = "const catalog = "+json.dumps(data,ensure_ascii=False).replace("<","\\u003c")+";\n"
    (DEST/"data.js").write_text(script, encoding="utf8")
    styles = ["theme.css", "scoreboard.css", "hexcontext.css", "hexui.css"]
    scripts = ["loot.js", "timed.js", "rounds.js", "opening.js", "model.js", "rivals.js",
               "duel.js", "arena.js", "contest.js", "lobby.js", "scoreboard.js",
               "augmentfit.js", "valuation.js", "hexplan.js", "hexcontext.js", "hexui.js", "app.js"]
    names = ["index.html", *styles, *scripts, "manifest.json", "open.js"]
    for name in names:
        copyfile(SOURCE/name, DEST/name)
    html = (SOURCE/"index.html").read_text()
    for name in styles:
        html = html.replace(f'<link rel="stylesheet" href="{name}">',
                            '<style>'+(SOURCE/name).read_text()+'</style>')
    for name in ["data.js", *scripts]:
        html = html.replace(f'<script src="{name}"></script>',
                            "<script>"+(DEST/name).read_text()+"</script>")
    reuse = "".join(f"globalThis.localArt[{json.dumps(name)}]=globalThis.localArt[{json.dumps(source)}];"
                    for name, source in aliases.items())
    offline = "<script>globalThis.localArt="+json.dumps(embedded)+";"+reuse+"</script>"
    html = html.replace("<script>const catalog", offline+"<script>const catalog",1)
    (OUT/"TFT-Assist.html").write_text(html, encoding="utf8")
    (OUT/"TFT-Hextech.html").write_text(html.replace("<body>", '<body data-start="hex">', 1), encoding="utf8")
    with ZipFile(OUT/"TFT-Assist-MV3.zip","w",ZIP_DEFLATED) as z:
        for name in names+["data.js"]+sorted(paths):
            z.write(DEST/name,name)


def from_snapshot():
    """Rebuild the UI from the repository's catalog without a private SQLite export."""
    with ZipFile(ROOT/"downloads/TFT-Assist-MV3.zip") as archive:
        script = archive.read("data.js").decode("utf8").strip()
        if not script.startswith("const catalog = ") or not script.endswith(";"):
            raise ValueError("unexpected catalog wrapper")
        package(json.loads(script[len("const catalog = "):-1]), archive)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--snapshot", action="store_true", help="reuse the bundled S19 catalog")
    if parser.parse_args().snapshot:
        from_snapshot()
    else:
        build()
