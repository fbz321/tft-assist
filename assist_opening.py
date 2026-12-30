"""Normalize the two independent 19.2b snapshots used by the offline planner."""
import argparse
import json
import re
from pathlib import Path

DATA = Path(__file__).resolve().parent / "data/S19"
SNAPSHOT = DATA / "opening-19.2b.json"
PATCH = "19.2b"
STAMP = "1798599131200-f34ee1c7"
ROOT = "https://data.tftdesk.com/data/patches/19.2/" + STAMP
# Translated triggers. The catalog gives the level gate separately.
TRIGGERS = {
    "可酷伯":"二星吉格斯带一件装备", "艾希":"一名海之歌弈子带两件装备",
    "璐璐":"激活高能流行后，该羁绊的弈子累计施法 10 次",
    "莎弥拉":"一名古典乐、非主流或花式射手弈子带两件装备",
    "萨勒芬妮":"在 2-4 选秀前主动刷新 4 次", "崔丝塔娜":"激活高能流行后参与 5 次击杀",
    "伊芙琳":"上阵 3 名不同的 K/DA 或非主流弈子", "提伯斯":"二星安妮带一件装备",
    "阿利斯塔":"给一名法师型或射手型弈子装备锁子甲",
    "拉露恩":"上阵 4 名不同的心之钢或天才弈子", "金克丝":"一名离子火花或音乐制作人弈子带三件装备",
    "凯尔":"上阵 4 名不同的五杀乐队或迅击鼓手弈子", "锤石":"古典乐使敌人累计沉醉 275 秒",
    "薇恩":"摇滚恶魔或花式射手的不同弈子合计 5 星", "孙悟空":"霞在场时友军累计造成 25000 伤害",
    "亚索":"真实伤害或舞者的不同弈子合计 6 星", "扎克":"上阵 5 名不同的海之歌或主宰弈子",
    "阿卡丽·KDA":"K/DA 的不同弈子合计 12 星，未解锁真实伤害阿卡丽",
    "阿卡丽·真实":"获得 320 真实伤害资源，未解锁 K/DA 阿卡丽",
    "厄斐琉斯":"二星拉露恩或二星永恩", "格温":"离子火花粉丝累计欢呼 250 次",
    "迦娜":"霞在场时累计获得 25 金利息", "李青":"霞在场时累计造成 40 玩家伤害",
    "莫德凯撒":"五杀乐队的不同弈子合计 9 星", "派克":"战斗结束时持有至少 85 金",
    "塔莉垭":"战斗开始时海之歌格上每个费用各有一名弈子", "提莫":"高能流行累计 900 热度",
    "弗拉基米尔":"前两排只留一人", "纳什男爵":"集齐男爵乐团 5 人，最强玛尔扎哈累计造成 60000 伤害",
    "洛":"4 连胜或 3 连败", "史密奇":"激活至少 9 个非独有羁绊", "娑娜":"合奏弈子在玩家对战中受到 20 次鼓舞",
}


def normalize(folder, heroes):
    def read(name):
        return json.loads((folder / name).read_text(encoding="utf8"))
    desk, tier, build, assets = [read(n+'.json') for n in ('tft','tierlist','buildups','desk-catalog')]
    if (desk["displayPatch"] != PATCH or tier["displayPatch"] != PATCH
            or desk["generatedAt"] != tier["windowEnd"] or build["patch"] != desk["patch"]
            or assets["assetVersion"] != desk["assetVersion"]
            or any(STAMP not in desk["sidecarUrls"][n] for n in ("tierlist","buildups"))):
        raise ValueError("Mismatched TFT Desk snapshots")
    ids = {h['id']:n for n,h in heroes.items()}
    lower = {i.lower():n for i,n in ids.items()}
    gear = json.loads((DATA/"lineups-19.2b.json").read_text(encoding="utf8"))
    standard = {x["id"]:n for n,x in gear["items"].items() if x["kind"]=="成装"}
    items = {}
    for x in tier["items"]:
        if x['id'] not in standard:
            continue
        uid, name = x['id'].lower(), standard[x['id']]
        html = (folder/(uid+'.html')).read_text(encoding='utf8')
        if '版本 19.2b（12-19 至 12-30）' not in html or name+'给谁带' not in html:
            raise ValueError('Wrong item snapshot '+name)
        cn = {lower[key]:float(rate) for key,rate in re.findall(
            r'/tft/units/([^"]+)">[^<]+</a>：占 ([\d.]+)%',html)}
        other = {ids[y['id']]:y['sample'] for y in x['bestHolders'] if y['sample']>=500}
        items[name] = dict(cn=cn, desk=other, sample=x['sample'], uid=uid)
    # Keep both sets of observed recipients. Item tables and comp slots have
    # different selection criteria and must not be interpreted as frequencies.
    comps = []
    for t in desk["stats"]["all"]["comps"]:
        if t["sample"]<1000:
            continue
        gear_by_unit = {ids[u['id']]:[standard[i] for i in u['items'] if i in standard]
                        for u in t['slots'] if u['id'] in t['carries'] + t['tanks']}
        comps.append(dict(name=t["name"],lead=ids[t["carry"]],units=[ids[i] for i in t['units']],
                          gear=gear_by_unit,sample=t['sample'],top=round(t['top'],1)))
    boards = {}
    for group in build["boardsByUnit"].values():
        for b in group:
            units = tuple(sorted(ids[i] for i in b["unitIds"]))
            if b["level"]!=4 or len(set(units))!=4:
                raise ValueError('Expected four unique units')
            boards.setdefault(units,set()).add(ids[b["lv5AddUnitId"]])
    unlocks = {ids[u["id"]]:dict(level=u['unlock']['minLevel'] or 1, reason=TRIGGERS[ids[u['id']]])
               for u in assets["catalog"]["units"] if u.get('unlock',{}).get('unlockable')}
    raw, = [x for x in read("zh.json")["setData"] if x["mutator"]=="TFTSet19"]
    traits = {x['name']:sorted({e['minUnits'] for e in x['effects'] if e['minUnits']>1})
              for x in raw["traits"] if len(x.get("effects",[]))>=2}
    return dict(patch=PATCH, url=ROOT,window=desk["window"],regions=desk['liveRegions'],
                itemBoards=tier['totalBoards'],comps=comps,items=items,traits=traits,unlocks=unlocks,
                boards=[dict(units=u,extra=sorted(extra)) for u,extra in sorted(boards.items())])


def load(data):
    result = json.loads(SNAPSHOT.read_text(encoding="utf8"))
    heroes, items = data["heroes"], data["items"]
    if (result['patch'] != data['meta']['patch'] or len(result['boards'])!=80
            or set(result['items'])!={n for n,x in items.items() if x['kind']=='成装'}
            or set(result['unlocks'])!={n for n,x in heroes.items() if x['locked']}):
        raise ValueError("Invalid opening data")
    for b in result['boards']:
        if len(set(b['units']))!=4 or set(b['units']+b['extra'])-heroes.keys():
            raise ValueError("Invalid early board")
    for x in result['items'].values():
        if not x['cn'] or (set(x['cn'])|set(x['desk']))-heroes.keys():
            raise ValueError("Invalid holder data")
    for t in result['comps']:
        if (t['sample']<1000 or t['lead'] not in t['units'] or set(t['units'])-heroes.keys()
                or set(t['gear'])-set(t['units']) or any(set(g)-result['items'].keys() for g in t['gear'].values())):
            raise ValueError('Invalid international comp')
    return result


if __name__=="__main__":
    parser=argparse.ArgumentParser(description="Refresh the normalized opening snapshot from cached public exports")
    parser.add_argument("folder",type=Path)
    parser.add_argument("--catalog",default=Path("outputs/tft-assist/data.js"),type=Path)
    args=parser.parse_args()
    data=json.loads(args.catalog.read_text(encoding="utf8").split("=",1)[1].strip()[:-1])
    snapshot=normalize(args.folder,data['heroes'])
    SNAPSHOT.write_text(json.dumps(snapshot,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    load(data)
