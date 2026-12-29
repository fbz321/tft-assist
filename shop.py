"""Offline one-copy probability for a synthetic shop."""
from math import comb


def hit_probability(target, pool, tier_rate, rolls, slots=5):
    """Mix the no-hit hypergeometric probabilities over tier slot counts."""
    if any(type(n) is not int for n in (target, pool, rolls, slots)):
        raise TypeError("counts must be integers")
    if not (0 <= target <= pool and pool >= slots > 0 and rolls >= 0
            and 0 <= tier_rate <= 1):
        raise ValueError("invalid pool, odds or shop parameters")
    if target == 0 or rolls == 0:
        return 0.0
    miss = 0.0
    for k in range(slots + 1):
        weight = comb(slots, k) * tier_rate**k * (1 - tier_rate)**(slots-k)
        miss += weight * comb(pool-target, k) / comb(pool, k)
    return 1 - min(1.0, miss)**rolls


if __name__ == "__main__":
    rolls = (20 - 4) // 2
    for remaining in (8, 4, 2, 0):
        chance = hit_probability(remaining, 80 + remaining, 0.2, rolls)
        print(f"目标剩余 {remaining} 张，{rolls} 次刷新命中率 {chance:.2%}")
