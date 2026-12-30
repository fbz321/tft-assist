"""Generate an unpacked MV3 extension and a standalone offline preview."""
import json
import sqlite3
from pathlib import Path
from shutil import copyfile
from zipfile import ZipFile, ZIP_DEFLATED
from shop_s19 import LOCKED, Goal, Shop, roster

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "extension"
OUT = ROOT / "outputs"
DEST = OUT / "tft-assist"


def export(db):
    heroes = {}
    for uid, name, cost, role, traits in db.execute("""
        SELECT c.id,c.name,c.buy_cost,c.role,group_concat(t.name,' / ')
        FROM champions c JOIN champion_traits ct ON c.id=ct.champion
        JOIN traits t ON t.id=ct.trait GROUP BY c.id ORDER BY c.buy_cost,c.id"""):
        locked = name in LOCKED or uid in LOCKED
        if name == "阿卡丽":
            name += "·KDA" if "KDA" in uid else "·真实"
        heroes[name] = dict(cost=cost,role=role,traits=traits,locked=locked)
    recipes = {}
    for item, component in db.execute("""
        SELECT i.name,c.name FROM recipes r JOIN items i ON r.result=i.id
        JOIN items c ON r.component=c.id ORDER BY r.result,r.slot"""):
        recipes.setdefault(item,[]).append(component)
    if len(heroes) != 94 or len(recipes) != 55 or any(len(v)!=2 for v in recipes.values()):
        raise ValueError("S19 data incomplete")
    return dict(heroes=heroes,recipes=recipes)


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
    finally:
        db.close()
    benchmark(data["heroes"])
    script = "const catalog = "+json.dumps(data,ensure_ascii=False).replace("<","\\u003c")+";\n"
    (DEST/"data.js").write_text(script, encoding="utf8")
    names = ["index.html","theme.css","model.js","app.js","manifest.json","open.js"]
    for name in names:
        copyfile(SOURCE/name, DEST/name)
    html = (SOURCE/"index.html").read_text()
    html = html.replace('<link rel="stylesheet" href="theme.css">',
                        '<style>'+(SOURCE/"theme.css").read_text()+'</style>')
    for name in ["data.js","model.js","app.js"]:
        html = html.replace(f'<script src="{name}"></script>',
                            "<script>"+(DEST/name).read_text()+"</script>")
    (OUT/"TFT-Assist.html").write_text(html, encoding="utf8")
    with ZipFile(OUT/"TFT-Assist-MV3.zip","w",ZIP_DEFLATED) as z:
        for name in names+["data.js"]:
            z.write(DEST/name,name)


if __name__ == "__main__":
    build()
