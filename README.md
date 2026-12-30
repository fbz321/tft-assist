# TFT Intelligence Lab ｜ 云顶之弈数值研究与 AI 助手

## TFT Assist v0.13.0 · 海克斯助手

**[下载离线版 HTML](https://github.com/fbz321/tft-assist/raw/refs/heads/main/downloads/TFT-Hextech-0.13.0.html)**　｜　**[下载 Chrome / Edge 扩展 ZIP](https://github.com/fbz321/tft-assist/raw/refs/heads/main/downloads/TFT-Assist-MV3-0.13.0.zip)**　｜　**[下载分轮评级表 CSV](https://github.com/fbz321/tft-assist/raw/refs/heads/main/downloads/TFT-Augments-S19-0.13.0.csv)**

下载 HTML 后直接用浏览器打开。扩展版解压后，在浏览器扩展管理页开启开发者模式，加载包含 manifest.json 的目录。关闭海克斯助手即可进入八人模拟。

「评级库」覆盖普通模式 350 项强化，可对照三个回合的评级、刷新参考和各站分歧。2-1 可选 175 项，3-2 可选 171 项，4-2 可选 136 项。按轮次和品阶搜索后，展开条目查看各平台原档。12 个缺少可靠轮次分的变体以综合榜推算。

<details>
<summary>离线构建与旧版下载</summary>

运行 `python3 build_assist.py --snapshot`，打开 `outputs/TFT-Hextech.html`。扩展安装包和完整评级表分别生成到 `outputs/TFT-Assist-MV3.zip`、`outputs/TFT-S19-海克斯评级.csv`。构建可离线完成。

v0.12.0　[离线版 HTML](https://github.com/fbz321/tft-assist/raw/refs/heads/main/downloads/TFT-Hextech-0.12.0.html)　｜　[扩展 ZIP](https://github.com/fbz321/tft-assist/raw/refs/heads/main/downloads/TFT-Assist-MV3-0.12.0.zip)

</details>

### 录入和刷新

用浏览器打开 `outputs/TFT-Hextech.html` 或点击扩展图标，直接比较海克斯。先选 2-1、3-2 或 4-2，再从左到右录入三个同级选项。点击「查看建议」可看到当前首选、先刷哪一格、保留哪一格，以及每刷一次后如何调整。输入前轮已选强化、持牌、场外张数、装备和经济可以细化比较。只在离线练习中使用。

每格可「录入刷新结果」或「模拟刷新」一次。中途开始可标记已刷位置。「保住首选」默认保留一个最高分选项，「按期望」允许在风险可见的情况下刷新最后的首选。按 19.2b 同轮同阶的剩余候选等概率、不放回估算，实际投放权重未知。分数和概率用于练习。[选项示例与计算方法](docs/assist.md)

### 八人共享卡池与逐轮血量

新开一局后，点击「同局侦察」下的任一座位，查看该玩家的上场棋子、备战席、装备、强化和每轮扣血。点击「逐轮血量」比较全场八人的记录。商店旁的「共享卡池」可调整目标、等级和搜牌预算，对比当前库存和无人占牌时的概率。推荐会区分暂时拿牌和追同一主 C，也会检查主坦是否难以升星。旧存档和专项练习仍按原单人规则运行。

首次打开和「新开一局」直接进入 1-2。随机获得一张一费棋子，逐轮开法球，1-3 和 1-4 可以交易。根据已知持牌、装备和金币推荐当轮上场组合与买牌顺序。2-1、3-2 和 4-2 先根据已有资源选择强化，确认后再看本轮商店、判断买牌和转阵。手动标记只作对照。打开「过渡库」查看 80 种四人组合与五级补位。1、2 费追三星检查早期来牌和强化，3 费到 3-5 再看经济、等级、搭档和装备。在「逐轮账本」输入种子可重放。「阵容库 → 三费对照练习」保留三组固定条件实验。[多平台数据、判断依据和复现步骤](docs/opening.md)

打开「图鉴 → 装备」可查阅 172 条 S19 装备和道具记录，点击散件反查合成配方。打开「阵容库」可查看国服 19.2b 主榜的 27 套阵容，每套包含两条练习变阵。点击「变阵 × 2」比较保留、换下和补入的棋子，再按需标记。

从 1-2 到 6-7 最多 38 轮，用 S19 阶段掉落、商店、基础收入与经验表模拟。在「结算对战」中调整出战棋子和装备，点击「自动推演本轮」同步结算所有存活玩家的战斗。也可直接录入胜负与掉血。战报估算出局顺序和幸存人数，账本按实际结算更新收入、血量和强化奖励。[练习口径与测试](docs/assist.md)

在仓库根目录运行 `python3 build_assist.py --snapshot`，打开 `outputs/TFT-Hextech.html` 直接使用助手，打开 `outputs/TFT-Assist.html` 从 1-2 开始模拟，或解压 `outputs/TFT-Assist-MV3.zip`。构建会读取下方 v0.5.0 的基础快照和仓库中的增量数据，无需联网或本地数据库。

## 下载 TFT Assist v0.5.0 · S19 离线练习

**[下载浏览器插件 ZIP](https://github.com/fbz321/tft-assist/raw/refs/heads/main/downloads/TFT-Assist-MV3.zip)**　｜　**[下载单文件离线版 HTML](https://github.com/fbz321/tft-assist/raw/refs/heads/main/downloads/TFT-Assist.html)**

- **Chrome / Edge 插件**　解压 ZIP 并保留文件夹。打开 `chrome://extensions` 或 `edge://extensions`，开启「开发者模式」，点击「加载已解压的扩展程序」，选择含 `manifest.json` 的文件夹。点击插件图标开始练习。
- **免安装体验**　将 HTML 保存到本地，用浏览器打开。两种版本都已包含运行所需的英雄、海克斯图标和数据快照，无需配置 Python 或数据库。

本版本为离线练习原型，阵容与强化建议仍在调整。素材版权归 Riot Games 所有，本项目为非官方作品。

给定同一局面，把金币用于刷新还是升级？本项目从经济与战力两方面比较阵容路线，用离线模拟和赛后复盘检验判断。

**离线经济模型 · 端游 S19**　[项目立项书](docs/charter.md) · [公开数据登记表](data/S19/sources.md)

## E4–E7 成型成本与跨回合决策

[模型说明与使用示例](docs/planning.md) · [成型预算](docs/formation.csv) · [路线比较](docs/routes.csv) · [血量价值](docs/marginals.csv) · [首步比较](docs/actions.csv)

在本地生成 data/S19/tft.sqlite 后，执行 `python3 planning_experiment.py` 重建四张表。示例战斗参数为合成假设，可以用回调替换。尚无数据库时可运行下方独立示例和单元测试。

## 第一个可复现实验

目标棋子差一张升星。假设有 20 金币，预留 4 金币买牌，每次刷新花 2 金币。保持同费用的其他棋子数量不变，减少目标棋子的剩余数量，比较 8 次刷新内至少命中一次的概率。

在仓库根目录使用 Python 3.9 或更新版本，无需安装依赖。

```sh
python3 shop.py
python3 -m unittest discover -s tests -v
```

实验参数为合成数据。每格独立决定费用，同费用格子在一次商店内无放回抽取，未买棋子在下次刷新前归还。假设外部卡池不变、无免费刷新、无解锁或保底。结果仅衡量单张牌的可得性，不能视为阵容胜率或正式服实测值。

## 研究边界

只处理模拟局面与已结束的对局，不连接运行中的客户端。已完成 [S19 中文 SQLite 数据库](data/S19/sources.md) 的首版导入和关联验证。概率示例仍使用合成参数，尚未训练模型。

## 经济系统

运行 `python3 economy.py` 对比存钱、刷新和买经验。[源码调研与实验口径](docs/economy.md)

[经济强化对照实验](docs/augments.md) · 运行 `python3 augments.py`，读取本地 S19 数据库并生成两张 CSV 表。

## E3 共享卡池

[追牌模型与复现说明](docs/shop.md) · [17 组模拟](docs/shop-results.csv) · [升级成本对比](docs/shop-levels.csv)。运行 `python3 shop_experiment.py`，需本地 S19 库。

## 离线训练插件

[体验与构建说明](docs/assist.md) · `python3 build_assist.py` 从本地 S19 库、Hexdata 国服排位、TFT Desk 的过渡组合与轮次快照、MetaBot 赛季评级生成单文件预览和 Manifest V3 扩展。按前四率、登顶率与出场率筛选强势阵容，提供队伍编辑、海克斯三档建议与适配阵容、模拟掉装与装备组合比较。
