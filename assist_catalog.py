"""Pinned S19 equipment and CN lineups for the offline exercise."""
import argparse
import csv
import hashlib
import json
from pathlib import Path
import re
from zipfile import ZIP_DEFLATED, ZipFile

from assist_icons import local, valid
from live_s19 import FRONT, read_rank, score

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data/S19"
SNAPSHOT = DATA / "lineups-19.2b.json"
ITEMS = ROOT / "downloads/TFT-S19-Items.zip"
# Keep the original nine route IDs, in particular those used in saved sessions.
TANKS = {
    "c00":"奎桑提", "c02":"芮尔", "c03":"古拉加斯", "c08":"扎克",
    "c09":"约里克", "c10":"安妮", "c11":"希瓦娜", "c12":"俄洛伊",
    "c13":"蕾欧娜", "c14":"斯维因", "c15":"蒙多医生", "c17":"艾克",
    "c20":"内瑟斯", "c21":"盖伦", "c24":"扎克", "c28":"俄洛伊",
    "c37":"艾克", "c39":"约里克"
}


def read_core(row, text, heroes):
    code = row['path'].split('/')[-1]
    name = row['name']
    if name+'阵容' not in text or '版本 19.2b（12-19 至 12-30）' not in text:
        raise ValueError('Wrong detail snapshot: '+code)
    uid, tank = FRONT[name] if name in FRONT else ('t'+code, TANKS[code])
    ids = {h["id"].lower(): n for n, h in heroes.items()}
    roster = {}
    for li in re.findall(r'<li>(.*?)</li>', text):
        hero = re.search(r'/tft/units/([^"]+)">([^<]+)</a>（([0-9]) 费）',li)
        if not hero:
            continue
        key, label, price = hero.groups()
        unit = ids[key]
        alias = {"阿卡丽·KDA":"阿卡丽（K/DA）", "阿卡丽·真实":"阿卡丽（真实伤害）"}
        # Hexdata shows Smeech's raw tier. Keep the local 7-gold buy price.
        raw_tier = 5 if key=='da_smeech19' else heroes[unit]['cost']
        if label != alias.get(unit,unit) or int(price)!=raw_tier or unit in roster:
            raise ValueError(f'Invalid hero in {code}: {unit}')
        roster[unit] = re.findall(r'/tft/items/[^"]+">([^<]+)</a>',li)
    lead, gear = re.search(r'主 C ([^，<]+)，常带([^。]+)。',text).groups()
    # c02 lists its carry in the heading and the optional group only.
    if lead not in roster and (code,lead)!=("c02","泽丽"):
        raise ValueError("Unlisted carry: "+code)
    if lead in roster and roster[lead] != gear.split("、"):
        raise ValueError("Carry gear mismatch: "+code)
    units = [lead,tank]+[n for n in roster if n not in (lead,tank)]
    meta = {k:row[k] for k in ('top','win','score','pick','url','tier')}
    meta['gear'] = [gear.split("、"),roster[tank]]
    return dict(id=uid,name=name,units=units,level=heroes[lead]["cost"]+4,meta=meta)


def category(x):
    if x['name'].endswith("纹章"):
        return "纹章"
    if x['name'].endswith("冠冕"):
        return "冠冕"
    if x['apiName'].startswith("DA_Component_"):
        return "散件"
    if x['composition']:
        return "成装"
    for tag, label in [('Radiant','光明'),('Artifact','神器'),('Support','辅助')]:
        if 'Item.Equippable.Item.'+tag in x['tags']:
            return label
    if any(tag.startswith('Item.Equippable.Consumable') or tag=='Item.Equippable.Reusable'
           for tag in x['tags']):
        return "道具"
    return "赛季专属"


def import_snapshot(folder, heroes, recipes):
    """Import public CN HTML and the S19 equipment PNGs."""
    rows = read_rank((folder/'cn-list.html').read_text(encoding='utf8'))
    teams = [read_core(r,(folder/(r['path'].split('/')[-1]+'.html')).read_text(encoding='utf8'),heroes)
             for r in rows]
    raw = json.loads((folder/'zh.json').read_text(encoding='utf8'))
    season, = [s for s in raw['setData'] if s['mutator']=='TFTSet19']
    lookup = {x['apiName']:x for x in raw['items'] if x['apiName'] in season['items']}
    items = {}
    for x in lookup.values():
        name, path = x['name'], x['icon']
        png = folder/'icons'/local(path).name
        raw_png = png.read_bytes()
        if not valid(raw_png):
            raise ValueError("Bad icon: "+path)
        if x['composition'] and recipes[name] != [lookup[n]['name'] for n in x['composition']]:
            raise ValueError("Recipe mismatch: "+name)
        items[name] = dict(id=x['apiName'],icon='icons/'+png.name,source=path,kind=category(x),
                           sha256=hashlib.sha256(raw_png).hexdigest())
    paths = {x['icon'] for x in items.values()}
    if len(items)!=172 or len(paths)!=128:
        raise ValueError("Review S19 equipment catalog")
    with ZipFile(ITEMS,'w',ZIP_DEFLATED) as z:
        for name in sorted(paths):
            z.writestr(name,(folder/name).read_bytes())
    SNAPSHOT.write_text(json.dumps(dict(patch="19.2b",teams=teams,items=items),
                                   ensure_ascii=False,indent=2)+'\n',encoding='utf8')


def extend(data):
    extra = json.loads(SNAPSHOT.read_text(encoding='utf8'))
    meta, heroes, recipes = data['meta'], data['heroes'], data['recipes']
    teams, items = extra['teams'], extra['items']
    if (extra['patch']!=meta['patch'] or meta['window']!='12-19 至 12-30'
            or len(teams)!=meta['total'] or len({t['id'] for t in teams})!=27):
        raise ValueError("Review the CN patch and window")
    if len(items)!=172 or not set(recipes).union(*recipes.values()) <= items.keys():
        raise ValueError("Incomplete item atlas")
    old = {t['id']:t for t in meta['teams']}
    for t in teams:
        m, units = t['meta'], t['units']
        if t['id'] in old and any(old[t['id']][k]!=t[k] for k in ('name','units','meta','level')):
            raise ValueError("Preset changed: "+t['id'])
        if (not 5<=len(units)<=10 or len(set(units))!=len(units) or set(units)-heroes.keys()
                or any(not g or set(g)-recipes.keys() for g in m['gear'])):
            raise ValueError('Invalid S19 lineup: '+t['name'])
        index, reason = score(m['top'],m['win'],m['pick'])
        if index!=m['score']:
            raise ValueError("Incorrect score: "+t['name'])
        t['featured'] = not reason
        t['variants'] = []
    attach_variants(teams, heroes)
    # Only extend tag-based heuristics. Never manufacture TFT Desk fit scores.
    for a in data['guide']['pool'].values():
        if a['routes'] is None or a['links']:
            continue
        for t in teams:
            if not t['featured'] and a['tag'] in training_tags(t, heroes) and t['id'] not in a['routes']:
                a['routes'].append(t['id'])
        if a['tag']=='心之钢':
            a['why']='先确认已有心之钢核心，再考虑围绕厄斐琉斯补齐阵容。'

    # Only these fixed grants or gated effects directly identify a carry.
    pool=data["guide"]["pool"]
    for name, routes, why in (
        ("救生员值班中",["tc12"],"雷克顿变为物理战士。先看雷克顿来牌、主唱前排和续航装。"),
        ("刷新.exe",["t9"],"立即获得二星吉格斯和基础刷新，仍需做出可酷伯的解锁条件。"),
        ("挑个好伙计！",["t9","tc03"],"仅下一个买入的一费弈子可变三星，先确认商店。")):
        pool[name].update(routes=routes,why=why)
    for a in pool.values():
        if a['tag']=='经济' and a['routes'] is not None:
            a['routes']=list(dict.fromkeys(a['routes']+['t5','tc37','tc21']))
            a['why']='可以支撑三费追三或升级。先扣升级和买牌开销，再看能留下多少刷新预算。'
        if a['links']:
            a['why']='本轮来牌和装备同时匹配时再考虑追三。单卡或手动标记不算定阵。'

    meta['teams'] = teams
    data['items'] = {n:dict(id=v['id'],icon=v['icon'],kind=v['kind']) for n,v in items.items()}
    with ZipFile(ITEMS) as z:
        images = {path:z.read(path) for path in {x['icon'] for x in items.values()}}
        for x in items.values():
            if hashlib.sha256(images[x['icon']]).hexdigest()!=x['sha256']:
                raise ValueError("Incorrect PNG: "+x['icon'])
    return images


def training_tags(team, heroes):
    lead = heroes[team['units'][0]]
    role, cost = lead['role'], lead['cost']
    tags = {'前排', '持久战'}
    if cost >= 4:
        tags.update(['升级', '经济', '跳级', '延迟收益'])
    else:
        tags.update(['过渡', '追星', '三费' if cost==3 else '低费'])
    if role.endswith(('Fighter','Tank')):
        tags.update(['近战', '续航', '承伤'])
    else:
        tags.add('后排')
    if role.endswith("Carry"):
        tags.add("攻速")
    if role.endswith("Caster"):
        tags.add("技能")
    if role.startswith("AP"):
        tags.add("法系")
    if role.startswith("AD") and not role.endswith("Tank"):
        tags.add("物理")
    for tag in ('K/DA', '心之钢', '五杀乐队', '非主流', '离子火花', '经纪人'):
        if sum(tag in heroes[u]['traits'].split(' / ') for u in team['units'])>=3:
            tags.add(tag)
    return tags


def attach_variants(teams, heroes):
    by_code = {t['meta']['url'].split('/')[-1]:t for t in teams}
    seen = {frozenset(t['units']) for t in teams}
    with (DATA/'variants-19.2b.csv').open(encoding='utf8',newline='') as f:
        for code, title, drop, add, when in list(csv.reader(f))[1:]:
            t = by_code[code]
            out, new = drop.split(), add.split()
            units = [n for n in t['units'] if n not in out]+new
            key = frozenset(units)
            if (not title or not when or not new or set(out)-set(t['units'][2:])
                    or set(new)&set(t['units']) or len(key)!=len(units) or key-heroes.keys()
                    or not 6<=len(units)<=10 or key in seen):
                raise ValueError(f'Invalid variant: {code} {title}')
            seen.add(key)
            t['variants'].append(dict(title=title,units=units,when=when))
    if any(len(t['variants'])!=2 for t in teams):
        raise ValueError('Expected two alternatives for every core')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('folder',type=Path)
    args = parser.parse_args()
    with ZipFile(ROOT/'downloads/TFT-Assist-MV3.zip') as archive:
        src = archive.read('data.js').decode('utf8').strip()
        base = json.loads(src.removeprefix('const catalog = ')[:-1])
    import_snapshot(args.folder,base['heroes'],base['recipes'])
