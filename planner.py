"""E5-E7. Finite-horizon offline economy planning with an injected combat forecast."""
from dataclasses import dataclass, replace
from functools import lru_cache
from itertools import product
from typing import NamedTuple, Optional
from math import isclose

from economy import Account, Rules, Effects, step, gain_xp
from shop_s19 import Shop


@dataclass(frozen=True)
class State:
    account: Account
    hp: int
    bought: tuple  # new purchases since the beginning of this scenario
    turn: int = 0
    pending: bool = False


class Outcome(NamedTuple):
    joint: float  # alive AND all goals met
    alive: float
    formed: float  # includes players eliminated with a completed board
    hp: float
    gold: float  # spendable at horizon, zero on elimination
    depleted: float  # failed goals with insufficient funds at final planning stop


class Choice(NamedTuple):
    action: str
    outcome: Outcome


class Branch(NamedTuple):
    probability: float
    target: object  # Outcome or State
    offer: tuple = ()  # capped new totals visible at this shop


def average(weighted):
    values = [0.] * len(Outcome._fields)
    for p, outcome in weighted:
        for i, value in enumerate(outcome):
            values[i] += p*value
    return Outcome(*values)


def next_round(rid):
    stage, n = rid
    return (stage+1, 1) if n == 7 else (stage, 5 if n == 3 else n+1)


def success(o):
    return o.joint


class Planner:
    """Resolve offers before acting. Fixed routes and Bellman search use the same edges."""
    def __init__(self, prices, goals, forecast, start_round=(4, 2), horizon=2,
                 rules=Rules(), effects=Effects(), reserve=0, objective=success, **pool):
        if type(horizon) is not int or horizon < 1 or type(reserve) is not int or reserve < 0:
            raise ValueError("positive horizon and nonnegative reserve required")
        if start_round[0] < 2 or start_round[1] not in (1, 2, 3, 5, 6, 7):
            raise ValueError("invalid start round")
        if rules.xp_price <= 0 or rules.xp_amount <= 0:
            raise ValueError("XP purchase must consume gold and grant XP")
        self.rounds = [start_round]
        for _ in range(horizon-1):
            self.rounds.append(next_round(self.rounds[-1]))
        self.rules, self.effects, self.reserve = rules, effects, reserve
        self.forecast, self.objective = forecast, objective
        goals = tuple(goals)
        self.costs = tuple(prices[g.name] for g in goals)
        self.shop = lru_cache(None)(lambda level: Shop(prices, level, goals, **pool))
        self.need = self.shop(7).need

    def initial(self, account, hp):
        if type(hp) is not int or hp < 1 or account.gold < self.reserve:
            raise ValueError("invalid HP or reserve exceeds gold")
        if account.level < 10 and account.xp >= self.rules.thresholds[account.level]:
            raise ValueError("settle pending level before planning")
        model = self.shop(account.level)
        return State(account, hp, model.zero, pending=model.forced is not None)

    def rank(self, o):
        # Break numerical near-ties consistently. All primary scores are maximized.
        return (round(self.objective(o), 12), round(o.alive, 12),
                round(o.gold, 10), round(o.hp, 10))

    def actions(self, state):
        a = state.account
        yield "end"
        if state.bought != self.need and (a.free_rolls or a.gold-self.reserve >= 2):
            yield "roll"
        if a.level < 10 and a.gold-self.reserve >= self.rules.xp_price:
            yield "xp"

    def offers(self, s):
        shop = self.shop(s.account.level)
        after = replace(s, pending=False)
        if s.bought == self.need:
            yield Branch(1., after)
            return
        for offered, prob in shop.transitions(s.bought, s.pending).items():
            yield Branch(prob, after, offered)

    def purchases(self, s, offer):
        if not offer or offer == s.bought:
            yield s
            return
        for totals in product(*(range(b, m+1) for b,m in zip(s.bought, offer))):
            amount = sum((end-start)*price for end,start,price in zip(totals,s.bought,self.costs))
            if amount <= s.account.gold-self.reserve:
                yield replace(s, account=replace(s.account, gold=s.account.gold-amount),
                              bought=totals)

    def branches(self, s, action):
        a = s.account
        if action not in self.actions(s):
            raise ValueError(f"unavailable action {action}")
        if action == "xp":
            a = gain_xp(replace(a, gold=a.gold-self.rules.xp_price),
                        self.rules.xp_amount, self.rules)
            yield Branch(1., replace(s, account=a))
            return
        if action == "roll":
            a = (replace(a, free_rolls=a.free_rolls-1) if a.free_rolls
                 else replace(a, gold=a.gold-2))
            yield from self.offers(replace(s, account=a))
            return
        rid = self.rounds[s.turn]
        if rid[1] == 7:
            fights = [(1., "pve", 0)]
        else:
            win, damage = self.forecast(s)
            losses = {damage: 1.} if type(damage) is int else damage
            if (not 0 <= win <= 1 or not isinstance(losses, dict)
                    or any(type(d) is not int or d < 0 or not 0 <= p <= 1
                           for d,p in losses.items())
                    or not isclose(sum(losses.values()), 1., rel_tol=1e-12)):
                raise ValueError("invalid win probability or conditional loss distribution")
            fights = [(win, "win", 0)]
            fights.extend(((1-win)*p, "loss", d) for d,p in losses.items())
        for chance, result, damage in fights:
            if not chance:
                continue
            hp = max(s.hp-damage, 0)
            new = step(a, rid, result, rules=self.rules, effects=self.effects).end if hp else None
            if not hp or s.turn+1 == len(self.rounds):
                done = s.bought == self.need
                required = sum((n-k)*c for n,k,c in zip(self.need,s.bought,self.costs))
                short = not done and a.gold-self.reserve < required + (0 if a.free_rolls else 2)
                yield Branch(chance, Outcome(int(done and hp>0), int(hp>0), int(done),
                                             hp, new.gold if hp else 0, int(short)))
            else:
                # One automatic shop after settlement, without consuming a free roll.
                future = replace(s, turn=s.turn+1, hp=hp, account=new)
                for edge in self.offers(future):
                    yield edge._replace(probability=chance*edge.probability)


@dataclass(frozen=True)
class Route:
    """Save for wait turns, then pursue level, then reroll down to floor."""
    wait: int = 0
    level: int = 1
    floor: int = 0

    def __post_init__(self):
        if self.wait < 0 or not 1 <= self.level <= 10 or self.floor < 0:
            raise ValueError("invalid route")

    def act(self, model, s):
        a = s.account
        if s.turn < self.wait or s.bought == model.need:
            return "end"
        cash = a.gold-max(model.reserve, self.floor)
        if a.level < self.level:
            return "xp" if cash >= model.rules.xp_price else "end"
        return "roll" if a.free_rolls or cash >= 2 else "end"


class Solver:
    """Set route=None for optimal control. Each cache is local to one model and policy."""
    def __init__(self, model, route=None):
        self.model = model
        self.route = route
        self.solve = lru_cache(None)(self._solve)

    def resolve(self, edge):
        if isinstance(edge.target, Outcome) or not edge.offer or edge.offer == edge.target.bought:
            return edge.target
        options = self.model.purchases(edge.target, edge.offer)
        if self.route is None:
            return max(options, key=lambda s: self.model.rank(self.solve(s).outcome))
        # Fixed routes buy as many as possible, breaking ties by goal order.
        return max(options, key=lambda s: (sum(s.bought), s.bought))

    def evaluate(self, s, action):
        def outcomes():
            for edge in self.model.branches(s, action):
                node = self.resolve(edge)
                yield edge.probability, node if isinstance(node, Outcome) else self.solve(node).outcome
        return average(outcomes())

    def choices(self, s):
        actions = (self.model.actions(s) if self.route is None
                   else [self.route.act(self.model, s)])
        return [Choice(a,self.evaluate(s,a)) for a in actions]

    def _solve(self, s):
        return max(self.choices(s), key=lambda c: self.model.rank(c.outcome))


class Marginals(NamedTuple):
    base: float
    hp_gain: float
    gold_gain: float
    equivalent_gold: Optional[int]  # None if target is outside the search window


def marginal_values(solver, s, limit=10):
    """Re-solve perturbations. Never divide by a zero or nearly flat gold increment."""
    if solver.route is not None or type(limit) is not int or limit < 1:
        raise ValueError("use optimal control and a positive compensation bound")
    def value(state):
        return solver.model.objective(solver.solve(state).outcome)
    base = value(s)
    hp = value(replace(s,hp=s.hp+1))
    def money(k):
        return value(replace(s,account=replace(s.account,gold=s.account.gold+k)))
    equivalent = next((k for k in range(limit+1) if money(k)+1e-12 >= hp), None)
    return Marginals(base,hp-base,money(1)-base,equivalent)
