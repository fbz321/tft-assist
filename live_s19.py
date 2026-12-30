"""Import one public CN ranking plus a separate per-stage TFT Desk snapshot."""
import argparse
import csv
from decimal import Decimal
import json
from pathlib import Path
import re
import sqlite3

ROOT = Path(__file__).resolve().parent
CACHE = ROOT/'data/raw/guide-19.2b.json'
CN = 'https://hexdata.com.cn/tft/comps'
DESK = 'https://data.tftdesk.com'
# Hero ordering chooses a frontliner for the equipment exercise only.
# Stable local IDs keep old matching selections. Deprecated ids are not reused.
FRONT = {
    '护卫贾克斯': ('t6','内瑟斯'), '非主流奇亚娜': ('t7','古拉加斯'),
    '国风霞': ('t3','孙悟空'), '编舞师阿狸': ('t4','盖伦'),
    '花式射手德莱文': ('t5','布隆'), '高能流行吉格斯': ('t9','可酷伯'),
    '离子火花金克丝': ('t8','希瓦娜'), '古典乐烬': ('tJ','锤石'),
    '五杀乐队莫德凯撒': ('tM','约里克')
}


def score(top,win,pick):
    index=Decimal(str(top))*Decimal('1.2')+Decimal(str(win))*Decimal('3.2')
    if not 0<=win<=top<=100 or not 0<=pick<=100:
        raise ValueError('Invalid percentages')
    reasons=[why for fail,why in [(top<50,'前四率低'),(win<12.5,'登顶率低'),
                                 (index<105,'指数不足'),(pick<1,'出场率低')] if fail]
    return float(index),'、'.join(reasons)


def read_rank(html):
    if '国服排位 67.5 万局，版本 19.2b（12-19 至 12-30）' not in html:
        raise ValueError('Review CN patch, dates and coverage')
    pattern=(r'<li><a href="(/tft/comp/c\d+)">([^<]+)</a>：([SABCD]) 级，平均名次 [\d.]+，'
             r'前四率 ([\d.]+)%，吃鸡率 ([\d.]+)%，出场率 ([\d.]+)%')
    rows=[]
    for path,name,tier,top,win,pick in re.findall(pattern,html):
        top,win,pick=map(float,(top,win,pick))
        index,why=score(top,win,pick)
        rows.append(dict(path=path,name=name,tier=tier,top=top,win=win,pick=pick,
                         score=index,reason=why,url='https://hexdata.com.cn'+path))
    if len(rows)!=27 or len({r['path'] for r in rows})!=27:
        raise ValueError('Check primary CN ranking list')
    return sorted(rows,key=lambda r:-r['score'])


def read_team(row,html,db):
    name=row['name']
    if name not in FRONT or name+'阵容' not in html or '版本 19.2b（12-19 至 12-30）' not in html:
        raise ValueError('Check comp details: '+name)
    uid,tank=FRONT[name]
    lead=re.search('主 C ([^，<]+)，',html)[1]
    members={}
    for li in re.findall('<li>(.*?)</li>',html):
        hero=re.search('/tft/units/([^"]+)">([^<]+)</a>（([0-9]) 费）',li)
        if not hero:
            continue
        key,n,cost=hero.groups()
        if not db.execute('SELECT id FROM champions WHERE lower(id)=? AND name=? AND buy_cost=?',
                          (key,n,int(cost))).fetchone() or n in members:
            raise ValueError('Check unit id, cost or name: '+n)
        members[n]=(int(cost),re.findall('/tft/items/[^"]+">([^<]+)</a>',li))
    if not {lead,tank}<=members.keys() or not 5<=len(members)<=10:
        raise ValueError('Incomplete core: '+name)
    units=[lead,tank]+[u for u in members if u not in (lead,tank)]
    return dict(id=uid,name=name,units=units,level=members[lead][0]+4,
                meta=dict(**{k:row[k] for k in ('top','win','score','pick','url','tier')},
                          gear=[members[lead][1],members[tank][1]]))


def read_desk(patch,aug,link):
    if (patch['displayPatch']!='19.2b' or patch['set']!=19 or patch['patch']!=aug['patch']
            or patch['sidecarUrls']['augments']!=link or aug['kind']!='augments'):
        raise ValueError('Inconsistent TFT Desk sources')
    comps={r['id']:r for r in patch['stats']['all']['comps']}
    detail=aug['augmentInsights']['byId']
    stages={k:v['stageGrades'] for k,v in detail.items()}
    # Only transfer an archetype match after checking both carry and reroll plan.
    dd={}
    for uid in ('DA_TradeSector','DA_TradeSectorPlus'):
        dd[uid]={}
        for link_row in detail[uid]['linkedComps']:
            comp=comps.get(link_row['compId'])
            if not comp or not comp['guide']['reroll']:
                continue
            team={'DA_Qiyana19':'t7','DA_Jax19':'t6'}.get(comp['carry'])
            if team:
                dd[uid][team]=max(dd[uid].get(team,0),link_row['fitScore'])
        if set(dd[uid])!={'t6','t7'}:
            raise ValueError('Recheck DD routes')
    return dict(date=patch['generatedAt'],url=DESK+link,grades=stages,dd=dd)


def import_files(prefix):
    def read(key,suffix='json'):
        return Path(prefix+key+'.'+suffix).read_text(encoding='utf8')
    rows=read_rank(read('cn-list','html'))
    with sqlite3.connect((ROOT/'data/S19/tft.sqlite').as_uri()+'?mode=ro',uri=True) as db:
        teams=[read_team(r,read('cn-'+r['path'].split('/')[-1],'html'),db) for r in rows if not r['reason']]
    patch=json.loads(read('check-patch'))
    desk=read_desk(patch,json.loads(read('check-augments')),patch['sidecarUrls']['augments'])
    data=dict(meta=dict(teams=teams,patch='19.2b',total=len(rows),date='2026-12-30',
                        window='12-19 至 12-30',source=CN,volume='67.5 万局',
                        limits=dict(top=50,win=12.5,pick=1,index=105)),rows=rows,desk=desk)
    CACHE.parent.mkdir(parents=True,exist_ok=True)
    CACHE.write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf8')


def load():
    return json.loads(CACHE.read_text(encoding='utf8'))


def report(data,out):
    with (out/'TFT-19.2b-阵容评分.csv').open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f)
        w.writerow(['版本','统计窗口','国服阵容','平台评级','前四率(%)','登顶率(%)','出场率(%)','强度指数',
                    '筛选','主 C','训练前排','核心成员','详情'])
        selected={t['name']:t for t in data['meta']['teams']}
        for r in sorted(data['rows'],key=lambda x:bool(x['reason'])):
            units=selected.get(r['name'],{}).get('units',[])
            w.writerow(['19.2b',data['meta']['window'],r['name'],r['tier'],r['top'],r['win'],r['pick'],
                        r['score'],r['reason'] or '入选',*(units[:2] or ['','']),'、'.join(units),r['url']])


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('file_prefix',help='prefix for cn-list.html, cn-cXX.html and check-*.json')
    import_files(parser.parse_args().file_prefix)
    print([t['name'] for t in load()['meta']['teams']])
