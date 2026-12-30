"""E4. First passage costs for fixed-level Shop instances."""
from collections import defaultdict
from dataclasses import dataclass
from functools import lru_cache
from math import inf


@dataclass(frozen=True)
class Cost:
    expected: float
    quantiles: dict  # None means not reached by the search ceiling
    blocked: tuple
    purchase: int
    ceiling: int


def formation_cost(shop, free=0, targets=(.5, .8, .9), max_rolls=5000):
    """Unlimited mean and minimum budgets for a list of completion probabilities."""
    targets = tuple(targets)
    if any(not 0 < p < 1 for p in targets):
        raise ValueError("quantiles must lie strictly between zero and one")
    if any(type(x) is not int or x < 0 for x in (free, max_rolls)) or max_rolls < free:
        raise ValueError("require 0 <= free <= max_rolls")
    blocked = []
    for i, n in enumerate(shop.need):
        if n > shop.stock[i]:
            blocked.append((shop.names[i], "库存不足或未解锁"))
        elif n > int(shop.forced == i) and not shop.odds[shop.tiers[i]-1]:
            blocked.append((shop.names[i], "当前等级不出该费用"))
    budgets = dict.fromkeys(targets)
    if blocked:
        return Cost(inf, budgets, tuple(blocked), shop.cost, max_rolls)

    # Condition on the first shop that changes the state, removing self-loops.
    @lru_cache(None)
    def remaining(state, pending):
        if state == shop.need:
            return 0.
        edges = shop.transitions(state, pending)
        gain = [(s, p) for s, p in edges.items() if pending or s != state]
        leave = sum(p for _, p in gain)
        return (1 + sum(p * remaining(s, False) for s, p in gain)) / leave

    pending = shop.forced is not None
    states = {shop.zero: 1.}
    for r in range(max_rolls + 1):
        cdf = states.get(shop.need, 0.)
        for p in budgets:
            if budgets[p] is None and cdf + 1e-13 >= p:
                budgets[p] = shop.cost + 2 * max(0, r-free)
        if r == free:
            # Average residual time after consuming the free offers.
            mean = sum(mass * remaining(s, pending and r == 0) for s, mass in states.items())
        if r == max_rolls or (r >= free and None not in budgets.values()):
            break
        nxt = defaultdict(float)
        for s, mass in states.items():
            if s == shop.need:
                nxt[s] += mass
            else:
                for end, q in shop.transitions(s, pending and r == 0).items():
                    nxt[end] += mass * q
        states = nxt
    return Cost(shop.cost + 2 * mean, budgets, (), shop.cost, max_rolls)


def bottlenecks(shop, gold, free=0):
    """Probability that only this target is short, keeping the same shop count."""
    rolls = shop.rolls(gold, free)
    if rolls < 0:
        raise ValueError("cannot cover required purchases")
    states = {shop.zero: 1.}
    for r in range(rolls):
        nxt = defaultdict(float)
        for s, mass in states.items():
            for end, q in shop.transitions(s, shop.forced is not None and r == 0).items():
                nxt[end] += mass*q
        states = nxt
    result = dict.fromkeys(shop.names, 0.)
    for state, prob in states.items():
        missing = [i for i, count in enumerate(state) if count < shop.need[i]]
        if len(missing) == 1:
            result[shop.names[missing[0]]] += prob
    return result
