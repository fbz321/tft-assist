# E3 · 有限共享卡池下的追牌概率

问题限定为一次备战内，指定目标全部买齐的概率。胜负、利息、强化选择和跨回合等待不参与计算。只比较留级刷新和先升级再刷新，不求全局最优。

## 复现

使用本地 [S19 数据库](../data/S19/sources.md) 的英雄与价格表。在仓库根目录运行 `python3 shop_experiment.py` 和 `python3 -m unittest discover -s tests`。每组随机模拟 10000 次，种子在[情景表](shop-results.csv)中。另见[升级对比](shop-levels.csv)。

```python
from economy import Account
from shop_s19 import Goal, Shop, compare_levels, roster

prices = roster()
goals = [Goal("阿狸", 3), Goal("盖伦", 3)]
pool = dict(owned={"阿狸": 1, "盖伦": 1}, outside={"阿狸": 3})
model = Shop(prices, 8, goals, **pool)
print(model.exact(50), model.sample(50, trials=10000))
print(compare_levels(Account(50, 7, 36), prices, goals, reserve=10, **pool))
```

数量按基础张数计，二星填 3，三星填 9。owned 是自己的持有，outside 为其他玩家棋盘、备战席和未归还商店等固定占用，不包含自己。当前商店视作已处理并退回未买牌。未填的占用按零处理。目标用唯一中文名，两个阿卡丽用内部 ID。unlocked 传已解锁英雄，guarantee 传下一次刷新保底英雄，unlockers 指定含自己在内的解锁人数，ignored 记录初始忽略次数。free 或账户 free_rolls 表示本轮可用免费刷新。

## 模型与证据

- [TFT Flow](https://tftflow.com/tables/set19/shop-odds-pool-size-xp-table) 提供各级费用概率，每个英雄的库存按费用为 30、25、18、10、9 张。七费归入传奇档，每种 9 张。2 至 10 级与[上游配置](https://github.com/HayatoKanee/tft-s19-sim/blob/c2856c45a23456cce6ed61591aa67625d52704ae/src/client.data)一致。固定等级可指定 11 级，升级比较仅到 10 级。
- [解锁名单](https://mobalytics.gg/tft/guides/set-19-unlockable-champions)共 32 条。按[官方说明](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-1/)，未解锁的牌不参与抽样，保底占下次商店一格。只接受已知解锁状态，不自动判断任务。假定保底时有库存。
- [上游商店模型](https://github.com/HayatoKanee/tft-s19-sim/blob/c2856c45a23456cce6ed61591aa67625d52704ae/src/game/market.rs)对自己未持有的解锁牌按每次忽略降低 20 个百分点，最低 20%。这里按输入固定初始忽略次数，首次购买后恢复。高费解锁牌持有至少 3 张且全场不足 4 人解锁时，默认权重乘 0.5，可通过 penalty 修改。具体系数为实验假设。商店内权重锁定，下一刷更新。非目标牌的忽略次数不随刷新递增。
- 每格先抽费用，再按剩余张数乘权重抽英雄，空档重新归一化。展示即暂扣，五格结束后买入所需目标并归还其余牌。每次刷新仅改变自己的目标持有量。忽略备战席容量、复制器、特殊商店和对手后续变动。

## 计算方法

全部成功路径必付同一笔购牌款 C。可用资金 G 已扣除升级和保留金币。若 G 小于 C，成功率为零，否则最多可支付 floor((G−C)/2) 次刷新，另外加免费刷新。预留法只用于计算全部买齐概率，不能由此推断失败时的实际花费。

外层动态规划以各目标累计新购数量为状态。内层按五格逐一展开剩余库存分布，将同档同权重的非目标合并。吸收态为全部买齐。蒙特卡洛逐格采样，不读取 DP 转移表。两者共用参数与库存初始化，吻合只能验证模型内部一致性。目标数增多时联合状态空间快速增长，建议先测一至两个核心。

## 结果和解释

- 7 级 50 金、已有 1 张阿狸、无场外占用、未开启额外解锁，预留 8 金买牌。留级刷 21 次成功率 15.3413%。经验 32 或 34 时先升级花 28 金，仅剩 7 刷，成功率 15.3387%，近乎持平。经验 36 时升级花 24 金，剩 9 刷，成功率 22.5282%。每次买经验以 4 金为单位，出现阶梯。
- 同一 8 级局面，场外占用 3 张阿狸使成功率从 61.9893% 降至 40.1682%。改成移除 20 张非目标四费时升至 71.0855%。两者是独立对照。
- 已有 7 张阿狸，场外再占 2 张时，仅剩 1 张可抽，预算再多也无法单靠刷新追三。
- 17 组模拟与 DP 最大绝对差约 0.95 个百分点。固定级别比较不含升人口费用。不要把阵容成型率解释为胜率。
