"""Build a fixed-seed comparison table, without loading any live game state."""
import csv
from pathlib import Path
from shop_s19 import Goal, Shop, roster

TRIALS = 10000


def cases(prices):
    def ahri(level=8, outside=None, extra=False):
        owned = {"阿狸":1}
        goals = [Goal("阿狸",3)]
        if extra:
            goals.append(Goal("盖伦",3))
            owned["盖伦"] = 1
        return Shop(prices, level, goals, owned, outside)

    for level in (7,8,9):
        yield f"{level}级阿狸追二", ahri(level), 50, 0
    yield "8级同行持有3张阿狸", ahri(outside={"阿狸":3}), 50, 0
    yield "8级其他四费移除20张", ahri(outside={"盖伦":7,"蕾欧娜":7,"霞":6}), 50, 0
    yield "8级阿狸追二额外5次免费刷新", ahri(), 50, 5
    yield "8级阿狸盖伦各1张同时追二", ahri(extra=True), 50, 0
    for level in (6,7,8):
        yield f"{level}级佛耶戈6张追三", Shop(prices,level,[Goal("佛耶戈",9)],{"佛耶戈":6}), 50, 0
    for n in (0,1,2):
        yield f"8级阿狸7张追三场外{n}张", Shop(prices,8,[Goal("阿狸",9)],{"阿狸":7},{"阿狸":n}), 50, 0
    for pending in (False, True):
        yield ("8级金克丝从零追二"+("有保底" if pending else "无保底")), Shop(
            prices,8,[Goal("金克丝",3)],unlocked=["金克丝"],
            guarantee="金克丝" if pending else None), 50, 0
    for count in (1,4):
        yield f"8级金克丝7张追三{count}人解锁", Shop(
            prices,8,[Goal("金克丝",9)],{"金克丝":7},unlocked=["金克丝"],
            unlockers={"金克丝":count}), 50, 0


if __name__ == "__main__":
    with Path("docs/shop-results.csv").open("w",encoding="utf-8-sig",newline="") as f:
        writer = csv.writer(f,lineterminator="\n")
        writer.writerow("情景 总金币 免费刷新 购牌预留 最多刷新 DP百分比 模拟百分比 绝对误差百分点 模拟次数 种子".split())
        for i,(name,model,gold,free) in enumerate(cases(roster())):
            p = model.exact(gold,free)
            q = model.sample(gold,free,TRIALS,19+i)
            writer.writerow([name,gold,free,model.cost,model.rolls(gold,free),
                             round(100*p,4),round(100*q,4),round(100*abs(p-q),4),TRIALS,19+i])
            f.flush()
    from economy import Account
    from shop_s19 import compare_levels
    prices = roster()
    with Path("docs/shop-levels.csv").open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow("七级当前经验 刷新等级 升级花费 买牌预留 最多刷新 追二概率百分比".split())
        for xp in range(0,60,2):
            for plan in compare_levels(Account(50,7,xp),prices,[Goal("阿狸",3)],owned={"阿狸":1}):
                writer.writerow([xp,plan.level,plan.xp_spend,plan.buy_reserve,
                                 plan.max_rolls,round(plan.success*100,4)])
