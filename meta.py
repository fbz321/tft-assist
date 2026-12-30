"""Score one public TFT Desk ranked snapshot. No cross-site or cross-patch joins."""
import csv
import json
import re
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SNAPSHOT = ROOT / 'data/raw/tftdesk-19.2b.json'
URL = 'https://tftdesk.com/en/'
MIN_GAMES = 1000
MIN_TOP = 50
MIN_WIN = 12.5
MIN_INDEX = 105
# Stable ids preserve valid local selections. The first two slots drive gear suggestions.
BOARDS = {
    'kda-qiyana': ('t7','K/DA · 奇亚娜 / 伊芙琳',6,
                   '奇亚娜 古拉加斯 伊芙琳 阿萝拉 格雷福斯 艾克 奎桑提 凯南'),
    'slayer-viego-briar': ('t2','佛耶戈 / 贝蕾亚',7,
                           '佛耶戈 阿木木 贝蕾亚 亚索 永恩 盖伦 卡蜜尔 凯隐'),
    'illbeats-draven': ('t5','德莱文 / 卡莎',7,
                        '德莱文 布隆 卡莎 斯维因 崔斯特 薇恩 俄洛伊 奥拉夫'),
    'bodyguard-jax': ('t6','护卫 · 萨勒芬妮 / 贾克斯',6,
                     '萨勒芬妮 内瑟斯 贾克斯 蔚 蕾欧娜 奎桑提 莉莉娅 凯南'),
    'choreographer-fast-9': ('t4','编舞九五 · 阿狸',9,
                            '阿狸 盖伦 奈德丽 蒙多医生 芮尔 蕾欧娜 努努和威朗普 奎桑提 加里奥'),
    'gu-feng-xayah-3-manager': ('t3','霞 / 孙悟空',8,
                                '霞 孙悟空 李青 迦娜 厄运小姐 蒙多医生 蕾欧娜 拉露恩 奎桑提')
}


def extract(html):
    tag = re.search(r'<script id="tft-ssr-guide" type="application/json">(.*?)</script>', html, re.S)
    if not tag:
        raise ValueError("Public ranking format changed")
    data = json.loads(tag[1])
    if data['set'] != 19 or data['patch'] != '19.2b' or data['catalogPatch'] != data['patch']:
        raise ValueError('Recheck lineup mappings before changing patch')
    if f"{data['totalBoards']:,} Platinum+ ranked boards" not in html:
        raise ValueError('Check rank filter')
    snapshot = {k:data[k] for k in ('patch','generatedDate','liveRegions','totalBoards')}
    snapshot.update(set=19, source_url=URL, region=data['liveRegions'], rank='Platinum+',
                    queue='ranked', window=None, sample_size=data['totalBoards'],
                    usage_notes="Local analysis only. Ranking page does not specify exact time window.")
    snapshot['comps'] = [{k:r[k] for k in ('slug','name','top','win','sample')} for r in data['comps']]
    return snapshot


def assess(row):
    games = row['sample']
    top, win = Decimal(str(row['top'])), Decimal(str(row['win']))
    if type(games) is not int or games < 1 or not 0 <= win <= top <= 100:
        raise ValueError('Invalid ranked rates or sample size')
    # Percent points. Exact decimals preserve the inclusive cutoff.
    index = top*Decimal('1.2') + win*Decimal('3.2')
    failed = []
    if games < MIN_GAMES:
        failed.append('样本不足')
    if top < MIN_TOP:
        failed.append('前四率低')
    if win < MIN_WIN:
        failed.append('登顶率低')
    if index < MIN_INDEX:
        failed.append('指数不足')
    return dict(row,score=float(index),reason='、'.join(failed),
                url=URL+'comps/'+row['slug']+'/')


def evaluate(snapshot):
    rows = sorted(map(assess,snapshot['comps']),key=lambda r:-r['score'])
    if (snapshot['set'] != 19 or snapshot['patch'] != '19.2b' or snapshot['rank'] != 'Platinum+'
            or snapshot['queue'] != 'ranked' or snapshot['source_url'] != URL
            or sorted(snapshot['liveRegions']) != ['EUW1','KR','NA1','TW2','VN2']
            or len(rows) != 30 or len({r['slug'] for r in rows}) != 30):
        raise ValueError('Expected 30 distinct 19.2b compositions')
    selected = []
    for row in rows:
        if row['reason']:
            continue
        if row['slug'] not in BOARDS:
            raise ValueError('Review new qualifying core: '+row['slug'])
        uid,name,level,units = BOARDS[row['slug']]
        selected.append(dict(id=uid,name=name,units=units.split(),level=level,
                             meta={k:row[k] for k in ('top','win','score','sample','url')}))
    if not selected:
        raise ValueError('No qualifying comps')
    return dict(patch=snapshot['patch'],date=snapshot['generatedDate'],regions=snapshot['liveRegions'],
                boards=snapshot['totalBoards'],total=len(rows),source=URL,teams=selected,
                limits=dict(games=MIN_GAMES,top=MIN_TOP,win=MIN_WIN,index=MIN_INDEX)),rows


def load():
    return evaluate(json.loads(SNAPSHOT.read_text(encoding='utf8')))[0]


if __name__=='__main__':
    import argparse
    parser=argparse.ArgumentParser()
    parser.add_argument('html',nargs='?',type=Path)
    args=parser.parse_args()
    data = extract(args.html.read_text()) if args.html else json.loads(SNAPSHOT.read_text())
    if args.html:
        data['retrieved_at_utc'] = datetime.fromtimestamp(args.html.stat().st_mtime,timezone.utc).isoformat()
    report,rows = evaluate(data)
    if args.html:
        SNAPSHOT.parent.mkdir(parents=True,exist_ok=True)
        SNAPSHOT.write_text(json.dumps(data,ensure_ascii=False,indent=2))
    out=ROOT/'outputs'
    out.mkdir(exist_ok=True)
    with (out/'TFT-19.2b-海外历史评分.csv').open('w',encoding='utf-8-sig',newline='') as f:
        writer=csv.writer(f)
        writer.writerow(['补丁','快照','插件名称','平台阵容','前四率(%)','登顶率(%)','样本量','强度指数','筛选','来源'])
        for r in sorted(rows,key=lambda x:bool(x['reason'])):
            writer.writerow([report['patch'],report['date'],BOARDS[r['slug']][1] if r['slug'] in BOARDS else '',r['name'],r['top'],r['win'],
                             r['sample'],r['score'],r['reason'] or '入选',r['url']])
    print(report['date'],report['regions'],report['boards'],len(report['teams']))
