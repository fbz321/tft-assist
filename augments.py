"""Reproducible single-augment comparisons from 2-1 through entry into 4-1."""
import csv
import json
from itertools import combinations
from statistics import mean
import sqlite3
from contextlib import closing
from dataclasses import replace
from pathlib import Path

from economy import Account, Effects, Rules, gain_xp, step

ROUND_IDS = [(s, n) for s in (2, 3) for n in (1, 2, 3, 5, 6, 7)]
PATHS = {"全胜": "W"*10, "全败": "L"*10, "先败后胜": "LLLLLWWWWW",
         "交替": "LW"*5}
DB = Path("data/S19/tft.sqlite")


def profile(key, e):
    r = Rules()
    if key == "HedgeFund":
        return replace(r, interest_cap=5+e["IncMaxInterest"]), Effects(pick_gold=e["InstantGold"])
    if key == "InvestmentStrategy":
        return replace(r, interest_cap=5+e["MaxInterestInc"]), Effects(pick_gold=e["InstantGold"])
    if key == "Hustler":
        return replace(r, interest_cap=e["ReplacementInterest"]), Effects(
            pick_gold=e["GoldInstant"], pvp_start_gold=e["RoundStartBonusGold"])
    if key == "QuickStreaks":
        return replace(r, streak_step=2), Effects(pick_gold=e["Gold"])
    if key == "LevelUp":
        return replace(r, xp_amount=4+e["AdditionalXP"]), Effects(pick_xp=e["InstantXP"])
    if key == "PatientStudy":
        return r, Effects(win_xp=e["XPBonusWin"], loss_xp=e["XPBonusLose"])
    if key == "TradeSector":
        return r, Effects(pick_gold=e["NumGold"], round_rolls=e["NumFreeShopRerolls"])
    if key == "CalculatedLoss":
        return r, Effects(loss_gold=e["Gold"], loss_rolls=e["NumFreeRerolls"])
    raise ValueError(key)


def profiles(path=DB):
    yield "无强化", Rules(), Effects()
    with closing(sqlite3.connect(path.resolve().as_uri()+"?mode=ro", uri=True)) as db:
        for key in ("HedgeFund", "InvestmentStrategy", "Hustler", "QuickStreaks",
                    "LevelUp", "PatientStudy", "TradeSector", "CalculatedLoss"):
            name, raw = db.execute("SELECT name,raw FROM augments WHERE id=?",
                                   ("DA_"+key,)).fetchone()
            yield name, *profile(key, json.loads(raw)["effects"])


def simulate(path, actions, rules, effects, start=Account(20, 4)):
    if len(path) != 10 or set(path) - set("WL") or set(actions) - set(ROUND_IDS):
        raise ValueError("expected ten PvP outcomes and valid planning rounds")
    # Selection happens after entry into 2-1. Per-round grants start at 2-2.
    state = gain_xp(replace(start, gold=start.gold+effects.pick_gold), effects.pick_xp, rules)
    results = iter(path)
    rows = []
    for rid in ROUND_IDS:
        result = "pve" if rid[1] == 7 else ("win" if next(results) == "W" else "loss")
        row = step(state, rid, result, actions.get(rid, ()), rules, effects)
        rows.append(row)
        state = row.end
    return rows


POLICIES = {
    "存钱": {},
    "每轮D一次": {rid: ["roll"] for rid in ROUND_IDS},
    "买六次经验": {(3, 1): ["xp"]*3, (3, 5): ["xp"]*3},
    "每战买牌7金": {rid: [("buy", 4), ("buy", 3)] for rid in ROUND_IDS if rid[1] != 7},
}


def compare():
    variants = list(profiles())
    for label, path in PATHS.items():
        for policy, actions in POLICIES.items():
            for name, rules, effects in variants:
                rows = simulate(path, actions, rules, effects)
                end = rows[-1].end
                total_xp = sum(rules.thresholds[4:end.level])+end.xp
                if name == "无强化":
                    base_gold, base_xp = end.gold, total_xp
                yield [label, policy, name, end.gold, end.gold-base_gold, end.level,
                       end.xp, total_xp-base_xp, sum(r.interest for r in rows),
                       sum(r.streak_bonus for r in rows), sum(r.rolls_used for r in rows),
                       end.free_rolls]


def order_test():
    variants = list(profiles())
    paths = ["".join("W" if i in wins else "L" for i in range(10))
             for wins in combinations(range(10), 5)]
    for label, actions in POLICIES.items():
        for name, rules, effects in variants:
            balances = [simulate(path, actions, rules, effects)[-1].end.gold for path in paths]
            if name == "无强化":
                base = balances
                continue
            diff = [v-b for v, b in zip(balances, base)]
            yield [label, name, len(diff), min(diff), round(mean(diff), 2), max(diff),
                   sum(x > 0 for x in diff)]


if __name__ == "__main__":
    target = Path("docs/economy-results.csv")
    with target.open("w", encoding="utf-8-sig", newline="") as f:
        out = csv.writer(f, lineterminator="\n")
        out.writerow("胜负路径 操作 强化 期末金币 金币差 等级 当前经验 经验差 总利息 连胜败收入 免费刷新已用 免费刷新剩余".split())
        out.writerows(compare())
    print(target)
    with Path("docs/economy-order.csv").open("w", encoding="utf-8-sig", newline="") as f:
        out = csv.writer(f, lineterminator="\n")
        out.writerow("操作 强化 路径数 最低金币差 平均金币差 最高金币差 正收益路径数".split())
        out.writerows(order_test())
