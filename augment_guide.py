"""Build the local S19 grade shortlist and attach reviewed route heuristics."""
import csv
import live_s19
import json
import re
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parent
RAW = ROOT / "data/raw"
SOURCE = "https://metabot.gg/zh_CN/TFT/19/augments"
ROUNDS = "https://tftdesk.com/en/augments/"
RARITY = {"Gold":"黄金", "Prismatic":"棱彩", "Silver":"白银"}
# Ordered by mechanical fit only. No per-comp outcome data is available here.
# A missing list means the augment can follow any of the qualified templates.
GROUPS = [
    ("来牌","","优先留与当前阵容重合的弈子，其余可换成升级或搜牌资金。","弈子配送|弈子配送+|弈子空投|扩展包|扩展包+|扩展包++|重聚演出|重聚演出 II|四分之四拍|认知过载"),
    ("升级","43JM8","优先给需要上八、上九找高费主 C 的阵容。","耐心学习|升级咯！|新纪元|新纪元+|生日聚会|纷乱头脑|8级D干的传说|独自升级|物尽其用+|志存高远|双排|镀金钢铁|四喜临门|版税|游神的眷顾"),
    ("跳级","43JM8","能撑过禁用商店的三回合再拿，缺对子时风险高。","时间跳跃"),
    ("经济","43JM8","优先补高人口路线的升级预算，急需补战力时慎选。","高级贷款|高级贷款+|贪财|贪财+|资本利得 II|摇钱树|获得21金币|金字塔骗局|闪若金鳞|对冲基金|投资策略 II|投资+|投资++"),
    ("免费刷新","76","追二费三星时优先拿，每轮用掉免费刷新。准备速八时先比较升级收益。","DD街区|DD街区+"),
    ("五杀乐队","M","需要凑出五杀乐队，尽早开始积累击杀。","风暴聚集"),
    ("过渡","7659","只有战败才有补偿，适合留对子再集中搜牌。","存心失利"),
    ("追星","7659","在五至七级持续找低费核心，刷新或复制收益更容易兑现。","棱彩门票|英勇福袋|英勇福袋+|英勇福袋++|团队建设|贸易中心|刷新.exe|D个痛快！|克隆|潘朵拉的备战席|顶尖构筑"),
    ("低费","967","先看随机来牌，命中阵容核心再考虑追三星。","挑个好伙计！|值得等待|值得等待 II|别再错过|征战之路|一二二三"),
    ("三费","5","已有三费核心时更好兑现，先看纹章和持牌。","三幻神"),
    ("法系","496","优先给萨勒芬妮或阿狸补法强和启动装备。","法师学徒|法杖溢流|杖之工匠 II|泪流成河|炽天使之拥|纺织魔法|源计划上行链路|悬枪济世"),
    ("物理","35J78","物理输出更容易消化大剑和攻击力加成。","大剑溢流|剑之工匠 II|战时补给：暴风大剑|集中火力"),
    ("攻速","538M9","优先给依赖普攻的主 C，缺反曲弓时收益更高。","射手学徒|战时补给：反曲之弓|一波带走俩|浓缩咖啡"),
    ("近战","76M","优先补贴近敌人的战士和刺客。","战士学徒|战斗机编队 II"),
    ("续航","765M","贴脸输出容易掉血，已有足够回复装备时收益下降。","星界赐福|星界赐福 II|星界赐福 III|治疗法球 II"),
    ("后排","354J89","把主 C 放后两排，前排能保护输出位时再拿。","玻璃大炮 II|坚守防线|是我，宝贝！"),
    ("持久战","6435M8J","前排要能撑到效果启动，护卫和多坦阵容更稳。","飞升|部分飞升|男爵幻域|灵魂唤醒|Drop|Drop II|双城赢家"),
    ("承伤","67M","近战单位多，容易靠承伤触发范围伤害。","电火花 II"),
    ("前排","6435J8M97","优先补前排坦度，为主 C 争取输出时间。","救赎盔甲|承诺之护|兹若特传送门|大而有力|单身板甲|带之工匠 II|腰带溢流|战时补给：巨人腰带|坦克学徒|皮纳塔|应急护盾|心之钢|假人祭品"),
    ("技能","6435J89","技能型主 C 优先，已有技能暴击装时先看其他选项。","珠光莲花|珠光莲花 II"),
    ("羁绊","67M893","护卫、五杀乐队等同羁绊单位越多，越能吃满加成。","纵深 II|纵深 III"),
    ("转装","","多余散件留在备战席，优先补当前阵容缺的装备。","潘朵拉的装备|潘朵拉的装备 II|潘朵拉的装备 II+|潘朵拉的装备 II++|潘朵拉的装备 III"),
    ("装备","","按主 C 和前排的空装备位分配，随机结果可能改变路线。","大百宝袋|世界巡演|装备百宝袋|便携锻炉|可大可小|黄金赌约|黄金赌约+|黄金赌约++|小小福袋|光明圣物|光明无赖|反响|黑铁资产|专属定制|窃贼帮派|1个霸符，2个霸符|锻造器套娃|锻造器套娃+"),
    ("战力","","全队都能受益，优先延续持牌、装备最合适的路线。","成吨的属性！|成吨的属性|科学狂人|源计划植入"),
    ("延迟收益","43JM8","能安全等到孵化才拿，当前回合不会立即补强。","金蛋"),
    ("K/DA","764","优先给缺装备的 K/DA 弈子，满装备后收益下降。","叫嚣着狂乱的极致"),
    ("经纪人","34","有经纪人基础再拿，先确认纹章能开更高档羁绊。","生涯规划+"),
    ("非主流","7","先凑非主流，再让奇亚娜拿暴击装备收割。","丶掷骰犭王人灬"),
    ("心之钢","-","当前强势库缺少心之钢本命路线。","一枝独秀"),
    ("专属","-","需要专属英雄或羁绊，当前强势库没有对应核心。","救生员值班中|举高点，提伯斯！我看不到舞台|在剧院中永生"),
    ("离子火花","8","需要尽早凑离子火花，后期由金克丝接装。","各绽异彩，光芒万丈|夜空正被点亮"),
    ("随机","","奖励有波动，先按当前持牌与装备选方向。","混沌召唤|魔法投掷|轻量魔法投掷|意料之中的意外"),
]
PROFILES = {n:(tag,ids,why) for tag,ids,why,names in GROUPS for n in names.split('|')}
CONDITIONAL = {'过渡','跳级','延迟收益','离子火花','心之钢','低费','专属'}
GRANTS = {'法杖溢流':[2]*4,'大剑溢流':[0]*4,'腰带溢流':[7]*4,'浓缩咖啡':[1],
          '法师学徒':[3],'源计划上行链路':[3],'泪流成河':[3],'射手学徒':[1],
          '战士学徒':[4],'坦克学徒':[7],'战时补给：反曲之弓':[1],
          '战时补给：暴风大剑':[0],'战时补给：巨人腰带':[7]}


def describe(raw):
    effects = {k.lower():v for k,v in raw['effects'].items()}
    def fill(match):
        key, _, factor = match[1].partition('*')
        val = effects[key.lower()] * float(factor or '1')
        return f"{val:.3f}".rstrip('0').rstrip('.')
    if raw.get('name')=='纺织魔法':
        return '获得随机散件，弈子累计消耗法力值后再获得额外散件。'
    body = re.split(r'<rules>20[0-9]{2}|\{Augment\.',raw['desc'])[0]
    return re.sub(r'@([^@]+)@',fill,re.sub('<[^>]*>','',body)).strip()


def guide(db):
    grades = json.loads((RAW/'metabot-s19-grades.json').read_text())
    desk = json.loads((RAW/'tftdesk-augments.json').read_text())
    return build_pool(db,grades,desk)


def build_pool(db,grades,desk):
    if len(grades)!=179 or not set(grades.values())<=set('SABCD'):
        raise ValueError('Recheck MetaBot S19 grades')
    current = live_s19.load()
    live=current["desk"]
    pool = {}
    for uid,name,raw in db.execute('select id,name,raw from augments order by name'):
        if name not in grades or uid not in desk:
            continue
        entry = desk[uid]
        rounds = entry['rounds']
        if not rounds or set(rounds)-{'2-1','3-2','4-2'} or name in pool:
            raise ValueError('Check stage or duplicate: '+name)
        grade = grades[name]
        if grade in 'SA' and name not in PROFILES:
            raise ValueError('Review new high-grade augment: '+name)
        tag,ids,why = PROFILES.get(name,('通用','','先看实际奖励和来牌，以下按本局资源匹配。'))
        stage={k:live['grades'][uid][k] for k in rounds}
        if not set(stage.values())<=set('SABC'):
            raise ValueError('Missing round grade: '+name)
        pool[name] = dict(grade=grade,quality=any(v in 'SA' for v in stage.values()),
                          stage=stage,links=live['dd'].get(uid),rounds=rounds,
                          rarity=RARITY[entry['tier']],desc=describe(json.loads(raw)),
                          tag=tag,why=why,conditional=tag in CONDITIONAL,
                          routes=['t'+i for i in ids if i!="-"] if ids else None,
                          grants=GRANTS.get(name,[]))
    if set(grades)-pool.keys() != {'能量圣杯','兰顿之兆','基克的先驱','闪若金鳞+'}:
        raise ValueError("Recheck local catalog and stage mapping")
    return dict(pool=pool,date='2026-12-30',source=SOURCE,roundSource=ROUNDS,
                deskSource=live['url'],total=len(grades),high=sum(a['quality'] for a in pool.values()))


def report(data,teams,out):
    with (out/'TFT-S19-海克斯评级.csv').open('w',encoding='utf-8-sig',newline='') as f:
        w = csv.writer(f)
        w.writerow(['海克斯','S19 评级','2-1 版本评级','3-2 版本评级','4-2 版本评级','稀有度','可选轮次','方向','适配阵容（规则推算）','提示','赛季统计','轮次来源'])
        for name,a in sorted(data['pool'].items(),key=lambda x:'SABCD'.index(x[1]['grade'])):
            suited = [t['name'] for t in teams if a['routes'] is None or t['id'] in a['routes']]
            w.writerow([name,a['grade'],*[a['stage'].get(k,'') for k in ('2-1','3-2','4-2')],a['rarity'],' / '.join(a['rounds']),
                        a['tag'],'、'.join(suited) or '无匹配',a['why'],data['source'],data['deskSource']])



def import_snapshot(grades_path, catalog_path):
    """Accept a local name-to-grade JSON or a two-column CSV and the public catalog."""
    if grades_path.suffix.lower()=='.csv':
        with grades_path.open(encoding='utf-8-sig',newline='') as f:
            grades = {r['海克斯']:r['S19 评级'] for r in csv.DictReader(f)}
    else:
        grades = json.loads(grades_path.read_text())
    catalog = json.loads(catalog_path.read_text())
    if catalog.get('assetVersion') != '16.24.1':
        raise ValueError('Expected S19 19.2b catalog')
    desk = {entry['id']:dict(tier=entry['tier'],rounds=entry.get('rounds',[]))
            for entry in catalog['catalog']['augments']}
    with sqlite3.connect((ROOT/'data/S19/tft.sqlite').as_uri()+'?mode=ro',uri=True) as db:
        build_pool(db,grades,desk)
    RAW.mkdir(exist_ok=True,parents=True)
    for filename,obj in [('metabot-s19-grades.json',grades),('tftdesk-augments.json',desk)]:
        (RAW/filename).write_text(json.dumps(obj,ensure_ascii=False,indent=2),encoding='utf-8')


if __name__=='__main__':
    import argparse
    parser=argparse.ArgumentParser()
    parser.add_argument('--import-snapshot',nargs=2,type=Path,metavar=('GRADES','CATALOG'))
    args=parser.parse_args()
    if args.import_snapshot:
        import_snapshot(*args.import_snapshot)
    with sqlite3.connect((ROOT/'data/S19/tft.sqlite').as_uri()+'?mode=ro',uri=True) as db:
        data=guide(db)
    print(len(data['pool']),data['high'])
