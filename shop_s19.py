"""Fixed-level S19 roll-down. Exact finite-state DP and sampled five-slot shops."""
import sqlite3
from contextlib import closing
from dataclasses import dataclass
from functools import lru_cache
from collections import defaultdict
from random import Random
from pathlib import Path

ODDS = {
    1:(100,0,0,0,0), 2:(100,0,0,0,0), 3:(75,25,0,0,0),
    4:(55,30,15,0,0), 5:(45,33,20,2,0), 6:(30,40,25,5,0),
    7:(16,30,43,10,1), 8:(15,20,32,30,3), 9:(10,17,25,33,15),
    10:(5,10,20,40,25), 11:(1,2,12,50,35)
}
COPIES = {1:30, 2:25, 3:18, 4:10, 5:9}
LOCKED = set("""可酷伯 艾希 璐璐 莎弥拉 萨勒芬妮 崔丝塔娜 伊芙琳 提伯斯
阿利斯塔 拉露恩 金克丝 凯尔 锤石 薇恩 孙悟空 亚索 扎克
DA_AkaliKDA19 DA_Akali_TrueDamage19 厄斐琉斯 格温 迦娜 李青 莫德凯撒
派克 塔莉垭 提莫 弗拉基米尔 纳什男爵 洛 史密奇 娑娜""".split())


def roster(path=Path("data/S19/tft.sqlite")):
    with closing(sqlite3.connect(path.resolve().as_uri()+"?mode=ro", uri=True)) as db:
        rows = db.execute("SELECT id,name,buy_cost FROM champions").fetchall()
    prices = {uid if name == "阿卡丽" else name: cost for uid, name, cost in rows}
    if len(prices) != 94 or not LOCKED <= prices.keys():
        raise ValueError("unexpected S19 roster")
    return prices


@dataclass(frozen=True)
class Goal:
    name: str
    total: int   # desired number of base copies, including owned


class Shop:
    """Buy every needed target on sight. Other players hold fixed inventories."""
    def __init__(self, prices, level, goals, owned=None, outside=None, unlocked=(),
                 guarantee=None, unlockers=None, ignored=None, penalty=0.5):
        self.odds = ODDS[level]
        self.names = tuple(g.name for g in goals)
        if not self.names or len(set(self.names)) != len(self.names):
            raise ValueError("specify distinct goals")
        owned, outside = owned or {}, outside or {}
        unlocked = set(unlocked)
        unlockers, ignored = unlockers or {}, ignored or {}
        if not unlocked <= LOCKED or not (set(owned)|set(outside)|unlocked|set(self.names)) <= prices.keys():
            raise ValueError("invalid roster or unlock")
        if not set(unlockers) <= unlocked or not set(ignored) <= unlocked:
            raise ValueError("extra weights require unlocked units")
        if not 0 < penalty <= 1 or any(type(x) != int or not 1 <= x <= 8 for x in unlockers.values()):
            raise ValueError("invalid contested weight")
        if any(type(x) != int or not 0 <= x <= 4 for x in ignored.values()):
            raise ValueError("invalid skip count")
        if guarantee is not None and guarantee not in unlocked:
            raise ValueError("guaranteed card must be unlocked")
        self.penalty = penalty
        self.tiers = tuple(min(5, prices[n]) for n in self.names)
        self.start = tuple(owned.get(n, 0) for n in self.names)
        self.need = tuple(max(0, g.total-a) for g,a in zip(goals,self.start))
        if any(type(g.total) != int or g.total < 1 for g in goals):
            raise ValueError("invalid copy goal")
        self.cost = sum(prices[n]*k for n,k in zip(self.names,self.need))
        self.slow = tuple(t >= 4 and n in unlocked and unlockers.get(n,1)<4
                          for n,t in zip(self.names,self.tiers))
        # Non-target units with identical fixed weight share a bucket.
        buckets = defaultdict(int)
        self.stock = [0]*len(goals)
        self.weight = [1.0]*len(goals)
        self.forced = None
        forced_bucket = None
        for name, price in prices.items():
            tier = min(5, price)
            a,b = owned.get(name,0), outside.get(name,0)
            if any(type(x)!=int or x<0 for x in (a,b)) or a+b>COPIES[tier]:
                raise ValueError(f"impossible inventory: {name}")
            if name in LOCKED and name not in unlocked:
                continue
            left = COPIES[tier]-a-b
            w = 1-0.2*ignored.get(name,0) if not a else 1
            if name == guarantee and not left:
                raise ValueError("guarantee has no available copy")
            if name in self.names:
                j = self.names.index(name)
                self.stock[j], self.weight[j] = left, w
                if name == guarantee:
                    self.forced = j
            else:
                if name in unlocked and tier >= 4 and a >= 3 and unlockers.get(name,1)<4:
                    w *= penalty
                buckets[tier,w] += left
                if name == guarantee:
                    forced_bucket = tier,w
        tiers = list(self.tiers)
        for key, count in buckets.items():
            if key == forced_bucket:
                self.forced = len(tiers)
            tiers.append(key[0])
            self.stock.append(count)
            self.weight.append(key[1])
        self.groups = [tuple(i for i,t in enumerate(tiers) if t==k) for k in range(1,6)]
        self.zero = (0,)*len(goals)
        self.possible = all(a<=b for a,b in zip(self.need,self.stock))
        self.transitions = lru_cache(None)(self._transitions)

    def rolls(self, gold, free=0):
        if any(type(x)!=int or x<0 for x in (gold,free)):
            raise ValueError("invalid budget")
        return -1 if gold < self.cost else free+(gold-self.cost)//2

    def setup(self, bought, first):
        remaining, weights = self.stock.copy(), self.weight.copy()
        for i,k in enumerate(bought):
            remaining[i] -= k
            if k:
                weights[i] = 1
            if self.slow[i] and self.start[i]+k >= 3:
                weights[i] *= self.penalty
        if first:
            remaining[self.forced] -= 1
        return remaining, weights

    def finish(self, bought, remaining):
        return tuple(min(k,self.stock[i]-remaining[i]) for i,k in enumerate(self.need))

    def _transitions(self, bought, first):
        pool, weights = self.setup(bought, first)
        states = {tuple(pool):1.0}
        for _ in range(5-int(first)):
            nxt = defaultdict(float)
            for left, mass in states.items():
                active = [(p,g) for p,g in zip(self.odds,self.groups) if p and any(left[j] for j in g)]
                total = sum(p for p,g in active)
                if not total:
                    nxt[left] += mass
                for p,g in active:
                    denom = sum(left[j]*weights[j] for j in g)
                    for j in g:
                        if left[j]:
                            key = left[:j]+(left[j]-1,)+left[j+1:]
                            nxt[key] += mass*p/total*left[j]*weights[j]/denom
            states = nxt
        out = defaultdict(float)
        for left,mass in states.items():
            out[self.finish(bought,left)] += mass
        return dict(out)

    def exact(self, gold, free=0):
        limit = self.rolls(gold,free)
        if limit < 0 or not self.possible:
            return 0.0
        states = {self.zero:1.0}
        for r in range(limit):
            nxt = defaultdict(float)
            for bought,p in states.items():
                if bought == self.need:
                    nxt[bought] += p
                    continue
                for end,q in self.transitions(bought,r==0 and self.forced is not None).items():
                    nxt[end] += p*q
            states = nxt
        return min(1.0, states.get(self.need,0.0))

    def sample(self, gold, free=0, trials=10000, seed=19):
        if trials < 1:
            raise ValueError("need positive trials")
        limit = self.rolls(gold,free)
        if limit < 0 or not self.possible:
            return 0.0
        rng, hits = Random(seed), 0
        groups = self.groups
        # Draw slots independently of the DP transition table.
        for _ in range(trials):
            bought = self.zero
            for r in range(limit):
                if bought == self.need:
                    break
                first = r==0 and self.forced is not None
                left,w = self.setup(bought, first)
                odds = list(self.odds)
                for _ in range(5-int(first)):
                    while sum(odds):
                        draw = rng.randrange(sum(odds))
                        for t,p in enumerate(odds):
                            draw -= p
                            if draw < 0:
                                break
                        group = groups[t]
                        total = sum(left[i]*w[i] for i in group)
                        if total:
                            x = rng.random()*total
                            for i in group:
                                x -= left[i]*w[i]
                                if x < 0:
                                    left[i] -= 1
                                    break
                            break
                        odds[t] = 0
                # Remaining offers are returned before each subsequent roll.
                bought = self.finish(bought,left)
            hits += bought == self.need
        return hits/trials


@dataclass(frozen=True)
class Plan:
    level: int
    xp_spend: int
    buy_reserve: int
    max_rolls: int
    success: float


def compare_levels(account, prices, goals, reserve=0, rules=None, **pool):
    """One planning phase only. No passive XP, victory gold or early income."""
    from economy import Rules, gain_xp
    if type(reserve) != int or not 0 <= reserve <= account.gold:
        raise ValueError("invalid gold reserve")
    rules = rules or Rules()
    if rules.xp_price <= 0 or rules.xp_amount <= 0:
        raise ValueError("invalid XP purchase")
    state, spend = account, 0
    plans = []
    while True:
        model = Shop(prices, state.level, goals, **pool)
        budget = account.gold - reserve - spend
        plans.append(Plan(state.level, spend, model.cost,
                          max(0, model.rolls(budget, state.free_rolls)),
                          model.exact(budget, state.free_rolls)))
        if state.level == 10:
            break
        gap = rules.thresholds[state.level] - state.xp
        if gap <= 0:
            raise ValueError("unsettled level")
        purchases = (gap + rules.xp_amount-1)//rules.xp_amount
        spend += purchases * rules.xp_price
        if spend > account.gold-reserve:
            break
        state = gain_xp(state, purchases*rules.xp_amount, rules)
    return plans
