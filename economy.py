"""Offline 19.1C simulator comparison profile, starting at stage 2."""
from dataclasses import dataclass, replace


@dataclass(frozen=True)
class Rules:
    interest_cap: int = 5
    streak_step: int = 1
    xp_price: int = 4
    xp_amount: int = 4
    # Entry i is XP needed to leave level i.
    thresholds: tuple = (0, 2, 2, 6, 10, 20, 36, 60, 68, 68)


@dataclass(frozen=True)
class Effects:
    pick_gold: int = 0
    pick_xp: int = 0
    loss_gold: int = 0
    loss_rolls: int = 0
    loss_xp: int = 0
    win_xp: int = 0
    pvp_start_gold: int = 0
    round_rolls: int = 0


@dataclass(frozen=True)
class Account:
    gold: int
    level: int
    xp: int = 0
    streak: int = 0
    free_rolls: int = 0

    def __post_init__(self):
        if min(self.gold, self.xp, self.free_rolls) < 0 or not 1 <= self.level <= 10:
            raise ValueError("invalid account")


@dataclass(frozen=True)
class Ledger:
    action_cost: int
    win: int
    base: int
    interest: int
    streak_bonus: int
    end: Account
    combat_gold: int = 0
    round_gold: int = 0
    rolls_used: int = 0


def gain_xp(state, amount, rules):
    level, xp = state.level, state.xp + amount
    while level < 10 and xp >= rules.thresholds[level]:
        xp -= rules.thresholds[level]
        level += 1
    return replace(state, level=level, xp=xp)


def income(round_id, cash, streak, rules=Rules()):
    """Base, interest and streak payout on entry, after combat rewards."""
    stage, n = round_id
    if stage == 1 or n == 4:
        return 0, 0, 0
    base = 4 if round_id == (2, 2) else 5
    interest = min(cash // 10, rules.interest_cap)
    bonus = sum(abs(streak) >= threshold for threshold in (2, 5, 6))
    return base, interest, bonus


def step(start, round_id, result, actions=(), rules=Rules(), effects=Effects()):
    """Settle one stage 2+ planning phase through the next planning start.

    round_id is (stage, round). Trade values are externally verified.
    """
    stage, n = round_id
    if stage < 2 or n not in (1, 2, 3, 5, 6, 7):
        raise ValueError("expected a stage 2+ planning round, excluding carousel")
    if result not in (("pve",) if n == 7 else ("win", "loss")):
        raise ValueError("result incompatible with round")
    state = start
    for action in actions:
        if action == "roll":
            if state.free_rolls:
                state = replace(state, free_rolls=state.free_rolls - 1)
            else:
                state = replace(state, gold=state.gold - 2)
        elif action == "xp" and state.level < 10:
            state = gain_xp(replace(state, gold=state.gold-rules.xp_price),
                            rules.xp_amount, rules)
        elif (isinstance(action, tuple) and len(action) == 2
              and action[0] in ("buy", "sell") and type(action[1]) is int and action[1] > 0):
            delta = action[1] if action[0] == "sell" else -action[1]
            state = replace(state, gold=state.gold + delta)
        else:
            raise ValueError(f"invalid action {action!r}")
    win = int(result == "win")
    streak = state.streak
    if result != "pve":
        direction = 1 if win else -1
        streak = direction * (max(0, direction * streak) + rules.streak_step)
    combat_gold = effects.loss_gold if result == "loss" else 0
    combat_rolls = effects.loss_rolls if result == "loss" else 0
    combat_xp = {"win": effects.win_xp, "loss": effects.loss_xp, "pve": 0}[result]
    cash = state.gold + win + combat_gold
    next_round = (stage+1, 1) if n == 7 else (stage, 5 if n == 3 else n+1)
    base, interest, bonus = income(next_round, cash, streak, rules)
    round_gold = effects.pvp_start_gold if next_round[1] != 7 else 0
    end = replace(state, gold=cash+base+interest+bonus+round_gold, streak=streak,
                  free_rolls=state.free_rolls+combat_rolls+effects.round_rolls)
    return Ledger(start.gold-state.gold, win, base, interest, bonus,
                  gain_xp(end, 2+combat_xp, rules), combat_gold, round_gold,
                  start.free_rolls-state.free_rolls)


if __name__ == "__main__":
    start = Account(49, 7, 54, 4)
    print("4-2 → 4-3 | 49 金，7 级 54/60，四连胜")
    for result in ("win", "loss"):
        for label, actions in [("存钱", []), ("D一次", ["roll"]), ("买经验", ["xp"])]:
            row = step(start, (4, 2), result, actions)
            print(result, label, f"利息 {row.interest}，连胜败 {row.streak_bonus}，"
                  f"下轮 {row.end.gold} 金，{row.end.level} 级 {row.end.xp} 经验")
