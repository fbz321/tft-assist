# TFT Intelligence Lab ｜ 云顶之弈数值研究与 AI 助手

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

[体验与构建说明](docs/assist.md) · `python3 build_assist.py` 从本地 S19 库、Hexdata 国服排位、TFT Desk 轮次与 MetaBot 赛季评级生成单文件预览和 Manifest V3 扩展。按前四率、登顶率与出场率筛选强势阵容，提供队伍编辑、海克斯三档建议与适配阵容、模拟掉装与装备组合比较。
