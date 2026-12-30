"""Build the offline S19 choice pool from versioned, ID-matched evidence."""
import csv
import json
import re
from pathlib import Path
from statistics import median
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parent
STAGES = ('2-1', '3-2', '4-2')
POINTS = {'S': 88, 'A': 75, 'B': 59, 'C': 35, 'D': 22}
SOURCES = {
    'pivot': ('PivotTFT', 'https://www.pivottft.com/augments/'),
    'build': ('TFT Build', 'https://tft.build/augments/'),
    'guide': ('TFT Guide', 'https://tftguide.org/en/augments/gold'),
    'alpha': ('AlphaSim', 'https://tftalphasim.com/en/augments'),
    'meta': ('MetaBot', 'https://metabot.gg/zh_CN/TFT/19/augments'),
}
DESK = 'https://data.tftdesk.com/data/patches/19.2/1798612312226-38a1b717.augments.json'
INACTIVE = {
    'DA_KDA19_StarPower': '19.2 版本已暂停投放。',
    **{f'DA_19_PyramidScheme_Level{i}': '金字塔骗局的传播等级，不能独立选取。'
       for i in range(2, 9)}
}


def letter(score):
    # Nearest anchor. A tie goes to the more conservative grade.
    return min(POINTS, key=lambda k: (abs(POINTS[k] - score), POINTS[k]))


def rate(a):
    """Keep publisher grades intact. Never borrow a grade from another stage."""
    grades, desk = a['platforms'], a['desk']
    if len(grades) < 2 or not grades.keys() <= SOURCES.keys():
        raise ValueError('Insufficient or unknown sources for ' + a['id'])
    if not a['rounds'] or not desk.keys() <= set(a['rounds']) <= set(STAGES):
        raise ValueError('Invalid stage for ' + a['id'])
    overall = median(POINTS[v] for v in grades.values())
    scores = {}
    for k in a['rounds']:
        score = overall
        if k in desk:
            anchor = POINTS[desk[k]]
            score = anchor + max(-10, min(10, .30 * (overall - anchor)))
        scores[k] = int(score + .5)
    stage = {k: letter(v) for k, v in scores.items()}
    a.update(stage=stage, scores=scores, quality=any(v in 'SA' for v in stage.values()),
             grade=grades.get('meta', letter(overall)))


def routes(data, row):
    trait = next(iter(row.get('traits', [])), None)
    if not row.get('isHero') and not (trait and (
            row.get('isEmblem') or row.get('isTour') or row['tag'] == '羁绊强化')):
        return None

    def matches(team):
        if row.get('isHero'):
            return row['unit'] in team['units']
        return sum(trait in data['heroes'][n]['traits'].split(' / ') for n in team['units']) >= 2
    return [t['id'] for t in data['meta']['teams'] if matches(t)]


def rewards(data, a):
    # Only definite immediate rewards in these templates. Never sample a shop.
    if a.get('isEmblem'):
        fixed = []
        for count, star, name in re.findall(r'(\d+)个(2星)?【([^】]+)】', a['desc'].split('。')[0]):
            if name == '烈娜塔':
                name = '烈娜塔·戈拉斯克'
            fixed.extend([name] * int(count) * (3 if star else 1))
        units = [n for n in fixed if n in data['heroes']]
        items = [n for n in fixed if n in data['items']]
        if len(units) + len(items) != len(fixed) or not units or not items:
            raise ValueError('Unknown emblem reward ' + a['id'])
        return dict(units=units, items=items)
    if a.get('isHero') and not a['legacy']:
        return dict(units=[a['unit']])
    if a['name'] in ('基克的先驱', '能量圣杯', '兰顿之兆'):
        return dict(items=[a['name']])


def extend(data):
    guide = data['guide']
    original = guide['pool']
    rows = json.loads((ROOT/'data/S19/augments-19.2b.json').read_text(encoding='utf8'))
    art = {x['id']: x for x in data['augments']}
    if set(art) - set(rows) != INACTIVE.keys() or len(rows) != 350:
        raise ValueError('Review S19 augment coverage')
    with ZipFile(ROOT/'downloads/TFT-S19-Augments.zip') as z:
        icons = {name: z.read(name) for name in z.namelist()}
    silver = art['DA_BundleOShrooms']['icon']
    pool = {}
    for uid, row in rows.items():
        name = row['name']
        icon = 'icons/' + uid + '.png'
        if uid == 'DA_BundleOShroomsSilver':
            icon = silver
        elif icon not in icons:
            icon = art[uid]['icon']
        art[uid] = dict(name=name, id=uid, icon=icon)
        old = original.get(name)
        row.update(id=uid, legacy=bool(old))
        if old:
            row.update({k: old[k] for k in ('links','conditional','grants','routes')})
            if old['tag'] != '通用':
                row['tag'] = old['tag']
            row.setdefault('why', old['why'])
            if row['tag'] in ('升档','任务','连胜','延迟收益'):
                row['conditional'] = True
        else:
            row.update(routes=routes(data, row), links=None, grants=[],
                       conditional=bool(row.get('isHero') or row.get('isTour') or row.get('isEmblem')
                                        or row['tag'] in ('羁绊强化','任务','风险','盲盒','连胜','献祭','纵向羁绊')))
        gift = rewards(data, row)
        if gift:
            row['gift'] = gift
        rate(row)
        pool[name] = row
    if not original.keys() <= pool.keys() or len(pool) != len(rows):
        raise ValueError('Dropped or duplicate S19 augment')
    for uid, reason in INACTIVE.items():
        art[uid]['inactive'] = reason
    data['augments'] = sorted(art.values(), key=lambda x: x['name'])
    guide.update(pool=pool, total=len(pool), high=sum(a['quality'] for a in pool.values()),
                 sources=SOURCES, deskSource=DESK, date='2026-12-30')
    add_hints(pool)
    return icons


def add_hints(pool):
    """Isolated slot benchmark. Actual three-slot recommendations use hexPlan."""
    for a in pool.values():
        a['hints'] = {}
        for k in a['rounds']:
            def score(row):
                return row['scores'][k] - 6 * row['conditional']
            peers = [b for b in pool.values() if b is not a and k in b['rounds']
                     and b['rarity'] == a['rarity']]
            better = sum(score(b) > score(a) for b in peers)
            edge = sum(map(score, peers)) / len(peers) - score(a)
            action = ('优先刷' if edge > 0 else '看条件' if a['conditional']
                      else '优先留' if not better or a['stage'][k] in 'SA' else '留作备选')
            a['hints'][k] = dict(action=action, better=better, total=len(peers))


def report(guide, out):
    with (out/'TFT-S19-海克斯评级.csv').open('w', encoding='utf-8-sig', newline='') as f:
        w = csv.writer(f)
        fields = ['综合档','基础分','刷新参考','更高分项/同阶其他项','Desk 原档','依据']
        w.writerow(['海克斯','品阶','方向',*[r+' '+n for r in STAGES for n in fields],
                    *(v[0]+' 综合' for v in SOURCES.values()),'提示','效果','ID'])
        for name, a in sorted(guide['pool'].items()):
            row = [name, a['rarity'], a['tag']]
            for k in STAGES:
                if k not in a['rounds']:
                    row.extend(['']*len(fields))
                    continue
                h = a['hints'][k]
                row.extend([a['stage'][k], a['scores'][k], h['action'],
                            f"{h['better']} / {h['total']} 项", a['desk'].get(k,''),
                            '轮次与综合评级' if k in a['desk'] else '综合榜推算'])
            w.writerow(row+[a['platforms'].get(key, '') for key in SOURCES]+[a['why'],a['desc'],a['id']])
