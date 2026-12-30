"""Generate offline E4-E7 experiment tables. No external packages or network."""
import csv
from functools import lru_cache
from math import sqrt, isfinite
from pathlib import Path
from random import Random

from economy import Account
from shop_experiment import cases
from shop_s19 import Goal, roster
from formation import formation_cost, bottlenecks
from planner import Outcome, Planner, Route, Solver, marginal_values

TRIALS = 10000
SEED = 1907
ACTIONS = {"end": "结束备战", "roll": "刷新", "xp": "买一次经验"}


def example(prices, variable=False, objective=lambda o: o.joint):
    def forecast(s):
        # Illustrative inputs, not fitted TFT probabilities.
        win = .30 + .15*(s.account.level >= 8) + .35*(s.bought == (2,))
        return win, ({6:.25, 8:.5, 10:.25} if variable else 8)
    return Planner(prices, [Goal("阿狸",3)], forecast, horizon=3,
                   owned={"阿狸":1}, objective=objective)


def interval(successes, n):
    z = 1.96
    p = successes/n
    mid = (p+z*z/(2*n))/(1+z*z/n)
    diff = z*sqrt(p*(1-p)/n+z*z/(4*n*n))/(1+z*z/n)
    return max(0, mid-diff), min(1, mid+diff)


def sample_policy(solver, start, trials=TRIALS, seed=SEED):
    """Cross-check the expected outcomes via sampling the joint transition tree."""
    @lru_cache(None)
    def choices(s):
        action = solver.solve(s).action
        total, edges = 0., []
        for branch in solver.model.branches(s, action):
            total += branch.probability
            edges.append((total, solver.resolve(branch)))
        if abs(1-total) > 1e-9:
            raise ArithmeticError("transition mass is not one")
        return action, edges

    # Corresponding turns and paid/free reroll indices share uniforms across policies.
    end_rng = [Random(seed+2*i) for i in range(len(solver.model.rounds))]
    roll_rng = [Random(seed+2*i+1) for i in range(len(solver.model.rounds))]
    counts = [0]*3
    for _ in range(trials):
        settlement = [r.random() for r in end_rng]
        rolls = [Random(r.getrandbits(64)) for r in roll_rng]
        s = start
        while not isinstance(s, Outcome):
            action, edges = choices(s)
            if action == "xp":
                s = edges[0][1]
            else:
                draw = settlement[s.turn] if action == "end" else rolls[s.turn].random()
                s = next((node for limit,node in edges if draw < limit), edges[-1][1])
        for i,x in enumerate((s.joint,s.formed,s.depleted)):
            counts[i] += x
    return [(count/trials,*interval(count,trials)) for count in counts]


def write(name, header, rows):
    with Path("docs", name+".csv").open("w", encoding="utf-8-sig", newline="") as f:
        out = csv.writer(f, lineterminator="\n")
        out.writerow(header.split())
        for row in rows:
            out.writerow([round(x,7) if isinstance(x,float) else x for x in row])


def costs(prices):
    for title, shop, gold, free in cases(prices):
        c = formation_cost(shop,free)
        blocked = "、".join(f"{unit}({reason})" for unit,reason in c.blocked)
        shortage = bottlenecks(shop,gold,free)
        yield [title,free,c.purchase,c.expected if isfinite(c.expected) else "不可达",
               *c.quantiles.values(),blocked or "可达",
               " / ".join(f"{n} {p:.2%}" for n,p in shortage.items())]


def compare(model, state):
    policies = [
        ("只看自然商店", Route(wait=3)), ("最后一轮D", Route(wait=2)),
        ("直接D", Route()), ("先上8再D", Route(level=8)),
        ("留20金D", Route(floor=20)), ("动态规划", None)
    ]
    for name,route in policies:
        solver = Solver(model,route)
        action, o = solver.solve(state)
        stats = sample_policy(solver,state)
        yield [name,ACTIONS[action],*o,TRIALS,SEED,*(v for triple in stats for v in triple)]


def sensitivities(prices):
    for variable in [False,True]:
        model = example(prices,variable)
        solver = Solver(model)
        for hp in [8,9,16,17,24,25]:
            state = model.initial(Account(30,7,48),hp)
            m = marginal_values(solver,state,limit=12)
            yield ["浮动" if variable else "固定",hp,ACTIONS[solver.solve(state).action],
                   m.base,m.hp_gain,m.gold_gain,
                   m.equivalent_gold if m.equivalent_gold is not None else "12金内无解"]


def first_moves(prices):
    for label,objective in [("存活且成型", lambda o:o.joint),("仅存活",lambda o:o.alive)]:
        model = example(prices,objective=objective)
        solver = Solver(model)
        for hp in (8,16,17,25):
            state = model.initial(Account(30,7,48),hp)
            for action,o in solver.choices(state):
                yield [label,hp,ACTIONS[action],int(action==solver.solve(state).action),*o]


if __name__ == "__main__":
    prices = roster()
    m = example(prices)
    metrics = "存活且成型率 存活率 成型率 期末平均血量 期末平均金币 资金不足率"
    write("formation", "情景 免费刷新 购牌成本 期望成本 P50 P80 P90 状态 50金仅缺该目标概率",costs(prices))
    write("routes", "路线 首步 "+metrics+" 样本数 种子 联合模拟 联合下界 联合上界 成型模拟 成型下界 成型上界 资金不足模拟 资金不足下界 资金不足上界",
          compare(m,m.initial(Account(30,7,48),16)))
    write("marginals","伤害 血量 首步 联合概率 加1血增量 加1金增量 等效金币",sensitivities(prices))
    write("actions","优化目标 血量 首步 是否选中 "+metrics,first_moves(prices))
