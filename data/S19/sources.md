# S19 公开数据登记表

首版静态数据来自 CommunityDragon 的中文 S19 快照，阵容核心样本来自 TFT Desk 19.2b。插件 0.5 的阵容与常见装备取 [Hexdata 国服排位](https://hexdata.com.cn/tft/comps)，海克斯对照 [MetaBot 赛季榜](https://metabot.gg/zh_CN/TFT/19/augments) 与 [TFT Desk 轮次评级](https://tftdesk.com/en/augments/)。每次导入前复核补丁和使用条件。

| 来源 | 用途 | 校验重点 |
| --- | --- | --- |
| [Riot 19.1](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-1/) | 赛季基础规则 | 解锁、必出格、特殊权重 |
| [Riot 19.2](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-2/) | 平衡调整 | 区分补丁与热修 |
| [Riot 开发者平台](https://developer.riotgames.com/docs/tft) | 对局接口及产品规范 | 接口授权、字段覆盖、离线使用范围 |
| [CommunityDragon](https://www.communitydragon.org/) | 静态配置候选 | 版本与实体 ID |
| [TFT Desk](https://tftdesk.com/en/) 和 [Tactics.tools](https://tactics.tools/) | 阵容及变体候选 | 样本口径、聚类差异和再利用权限 |

快照必填字段为 set、patch、source_url、retrieved_at_utc、region、queue、rank、window、sample_size、usage_notes。缺失信息写 null 并说明原因。不同补丁或地区分开保存，不把多个站点可能重叠的样本直接相加。

英雄、装备、羁绊、强化、经济规则、阵容模板分别建表，以赛季、补丁和实体 ID 关联。模板区分必需英雄和可替换组。未确认许可的原始数据、个人记录和密钥不入库。

## 本地重建

在项目根目录使用 Python 3.9+。下面的命令生成单独的静态库，保留已有的含阵容快照。

```sh
mkdir -p data/raw
curl -fL https://raw.communitydragon.org/latest/cdragon/tft/zh_cn.json -o data/raw/zh_cn.json
python3 build_s19.py --output data/S19/static.sqlite
python3 -m unittest discover -s tests -v
```

首批中文源文件 SHA-256 为 `e1c96daf369782ef34e8cdfc1344610d299b158f23343ff7995c9d3cc8750941`。latest 会变化，重现实验应保留原文件。sources 记录来源、文件修改时间和摘要。静态补丁未知，不能直接当作 19.2b。测试中的数量针对首批快照。

可选的本地阵容文件为 JSON 数组，每行格式为 `["阵容名",4.5,50.0,"英雄ID1 英雄ID2"]`，前四率单位为百分数。也可用无歧义的中文名。限定本次 TFT Desk 19.2b 样本口径。使用 `python3 build_s19.py --cores data/raw/cores.json` 重建 data/S19/tft.sqlite。第三方快照和成品库只保存在本机。

## 数据字典与核对

- champions 保存 94 条记录。raw_cost 保留源值，buy_cost 按[七费英雄资料](https://mobalytics.gg/tft/guides/set-19-unlockable-champions)及[赛季表](https://github.com/wanderlust252/tft-meta/blob/HEAD/data/set19_schema.json)修订纳什男爵、洛、史密奇和娑娜。抽卡权重仍需独立建模。
- traits 有 50 条，champion_traits 有 192 条。阿卡丽的两个形态按内部 ID 独立保存。raw 列保留技能及属性等源 JSON，描述含未解析占位符。
- items 有 172 条配置，recipes 按槽位记录 55 个配方，允许重复散件。augments 的 354 条引用合并为 349 个不同 ID，refs 记录引用次数，不能作为概率权重。
- comps 和 cores 保存 10 套阵容的六人核心、平均名次和前四率。仅作候选，缺少替补、星级、装备和单阵容样本量。经济规则、解锁条件尚待核对。

查询每套阵容的核心英雄及各买一张的价格合计，未计刷新和升星。

```sql
SELECT comp, group_concat(c.name, ' '), sum(c.buy_cost)
FROM cores JOIN champions c ON c.id=cores.champion GROUP BY comp;
```

## GitHub 调研

| 项目 | 可借鉴内容 | 取舍 |
| --- | --- | --- |
| [tftsolved](https://github.com/alexzxiang/tftsolved/blob/HEAD/engine/unlocks.py) | S19 解锁、路线评估 | 后续对照规则 |
| [tft-meta](https://github.com/wanderlust252/tft-meta) | 19.2b 费用分布和 PBE 19.1 目录 | 区分测试服与正式服 |
| [tft-atlas](https://github.com/Vhallian/tft-atlas/blob/HEAD/scripts/fetch-data.mjs) | 按赛季提取 CommunityDragon | 直接读取上游中文文件 |
| [academy-library](https://github.com/tacticians-academy/academy-library) | ISC 许可的数据提取项目 | 参考提取思路 |
| [tft-s19-sim](https://github.com/HayatoKanee/tft-s19-sim) | Apache 2.0 的 Rust 模拟器 | 后续仿真参考 |

导入器采用 Python 标准库独立实现，未复制上述仓库的代码或数据包。

## 0.7 阵容与装备快照

- 2026-12-30 从 [国服主榜](https://hexdata.com.cn/tft/comps)及其 27 个阵容详情页整理 S19 19.2b 国服排位数据。窗口为 12 月 19 日至 30 日，整体 67.5 万局，具体段位与每套样本量未披露。详情链接保留在每个主阵的 meta.url。变阵是训练建议，未分配主阵或外服成绩。
- [CommunityDragon 中文配置](https://raw.communitydragon.org/latest/cdragon/tft/zh_cn.json) 同日下载 SHA-256 为 `73a7fe340a97c1540a16dfc6746678626143310138d7eaf44fd8a8c07c52bd9f`。按 TFTSet19 的 172 个物品 ID 取 icon 字段。静态配置的具体补丁未独立确认，55 个配方均与原练习数据相符。PNG 来源前缀为 `https://raw.communitydragon.org/latest/game/`，原图属于 Riot Games。详细构建与校验见[离线练习说明](../../docs/assist.md)。

## 0.8 过渡与装备对照

- [Hexdata 装备](https://hexdata.com.cn/tft/items) 的 36 个常规成装详情按物品 ID 小写保存，例如 `da_infinityedge.html`。读取“常用棋子”的占比及 ID。校验国服窗口和成装名称。国服阵容与推荐装沿用 0.7 的同版本快照。
- [TFT Desk 五服分组](https://data.tftdesk.com/data/patches/19.2/1798599131200-f34ee1c7.json)保存为 `tft.json`。统计窗为 2026-12-27 10:52 至 12-30 10:52（上海时间）。保留普通分组中样本至少 1000 的 22 个，不混入纹章或英雄强化分组。
- 同批次 [tierlist.json](https://data.tftdesk.com/data/patches/19.2/1798599131200-f34ee1c7.tierlist.json) 使用装备榜的 bestHolders，单条样本至少 500。[buildups.json](https://data.tftdesk.com/data/patches/19.2/1798599131200-f34ee1c7.buildups.json) 使用 boardsByUnit，94 条模型示例按四人集合合并成 80 组。[desk-catalog.json](https://data.tftdesk.com/data/catalog/16.24.1-0ef99f4a0879.json) 用于解锁名单和最低等级，触发条件翻译见 assist_opening.py。羁绊人数取前述 CommunityDragon 中文 `zh.json`。特殊羁绊仅近似计数。
- [PivotTFT 追三分析](https://www.pivottft.com/guides/tft-reroll-comps/)、[BunnyMuffins 19.2b](https://bunnymuffins.lol/meta/) 和 [Riot 赛季规则](https://teamfighttactics.leagueoflegends.com/id-id/news/game-updates/teamfight-tactics-patch-19-1/) 用于核对阶段与前提。[具体比较与采用的练习假设](../../docs/opening.md)。

## 0.9 随机对局

按 2026 年 12 月 30 日查看的 S19 资料整理。下列第三方概率表用作模拟输入，详细实现和局限见[逐轮说明](../../docs/assist.md)。

- [Riot 19.1](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-1/)核对移除一散件开局及选秀改动。[TFTraits](https://tftraits.com/rounds)核对首轮不刷店、选秀与强化时点。
- [TopMETA](https://topmeta.gg/en/tables/economy/)与 [Mobalytics](https://mobalytics.gg/tft/guides/how-to-manage-your-economy-in-teamfight-tactics-three-strategies) 对照基础收入、利息和连胜败。[TFT Flow](https://tftflow.com/tables/set19/shop-odds-pool-size-xp-table)与 [aitft](https://www.aitft.com/rate?patch=19.2b&season=S19) 对照费用概率与经验。
- [TFT Flow 阶段掉落](https://tftflow.com/tables/set19/stage-loot-orbs)、[tftez 回合掉落](https://tftez.gg/info/rounds-loot/)、[TFTClimb 法球](https://www.tftclimb.com/en/cheatsheet/tft-loot-orbs)及[散件池](https://www.tftclimb.com/en/tools/tft-item-drop-odds)用于 `extension/loot.js`。采用 Flow 阶段组合，四舍五入后按表内相对权重归一化。金球铲锅分支按等概率取一件。
- [TFT Academy 强化阶位](https://tftacademy.com/tools/tables/augment-tier-odds)与[TFT Flow 强化表](https://tftflow.com/tables/set19/augment-odds)对照联合分布。按已揭晓的自然阶位依次条件抽样。[选秀表](https://tftflow.com/tables/set19/carousel-odds)用于简化的九组费用与装备分布。强化即时赠礼按本仓库的中文效果描述配置。

## 0.10 陪练、战报与延迟结算

2026 年 12 月 30 日对照 [TFTIQ 19.2](https://www.tftiq.com/en/tables/player-damages) 和 [TFT Flow S19](https://tftflow.com/tables/set19/player-damage-calculator)。后者页面注明伤害表更新至 19.1，两份表在第 2 至 6 阶段一致。练习采用 2、6、7、10、12 的阶段基础伤害，加上对方幸存棋子数量。固定轮换、陪练经济策略、战力系数、优先攻击顺序、升星倍率、波动和低血量买牌权重均为本地训练假设。

[战斗属性](combat-19.2b.json)从上文 SHA-256 以 `73a7fe34` 开头的 CommunityDragon 中文快照中提取 `sets.19.champions`，按 `apiName` 保存 `stats` 的 hp、armor、magicResist、damage、attackSpeed、range 六项，保留四个空生命值。强化奖励按同一中文目录对应的描述核对。计数、缺失值处理及未覆盖内容见[推演说明](../../docs/assist.md)。

## 0.11 八人共享卡池

2026 年 12 月 30 日核对，沿用仓库 S19 的商店费率和单卡库存。

- [Riot 19.1 解锁说明](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-1/)说明同一解锁单位共用卡池，出售返还该池，高于五费按九张处理。解锁后的下一刷最右格保留。官方还描述了弃购与少人解锁时的权重变化。当前模型未加入这些权重修正。
- [NoxuTFT S19](https://noxutft.com/zh/tft-shop-odds) 和 [Little Buddy Bot](https://www.littlebuddybot.com/zh/19.1/shop-odds/) 的单卡库存均为 30、25、18、10、9。[Esports Tales](https://www.esportstales.com/teamfight-tactics/champion-pool-size-and-draw-chances)对照出售和淘汰回池。
- [TFTIQ](https://www.tftiq.com/en/tables/player-damages) 与 [TFT Flow](https://tftflow.com/tables/set19/player-damage-calculator) 的掉血表用于全部存活玩家。商店预留时点、同血量选秀顺序、镜像匹配、同时淘汰的排序、经济门槛与同行判定采用[离线训练规则](../../docs/assist.md)。

### 0.12.0 强化符文与单格刷新

- [Riot 单格重掷说明](https://teamfighttactics.leagueoflegends.com/en-gb/news/game-updates/runeterra-reforged-mechanics-overview/)核对分格刷新。使用仓库原有的每格一次规则，未沿用旧赛季的英雄传说之力。
- [TFTIQ 19.2 互斥表](https://www.tftiq.com/en/tables/exclusive-augments)用于补充分轮评级库中能匹配的互斥关系。具体组见 `extension/rounds.js`。仅对前轮实际选定的强化应用排除，刷走不触发整组互斥。
- [Tactics.tools S19 中文强化表](https://tactics.tools/zh/info/augments)用于核对强化之能量的下轮升档。沿用现有 MetaBot 匹配范围、TFT Desk 19.2b 轮次评级以及 Hexdata 国服阵容数据。选择分与刷新概率为离线模型的输出，公开评级不能提供每个海克斯的条件发放权重。

### 0.13.0 全量分轮评级

快照按 2026 年 12 月 30 日发布的 S19 19.2b 数据核对。`data/S19/augments-19.2b.json` 保存用于计算的原始档位，`assist_augments.py` 在打包时生成显示档、分数、单项刷新提示和 CSV。离线构建不请求外部服务。

| 来源 | 采用的字段 | 本版使用范围 |
| --- | --- | --- |
| [Riot Data Dragon 16.24.1](https://ddragon.leagueoflegends.com/cdn/16.24.1/data/zh_CN/tft-augments.json) 与本地 S19 数据库 | 标识、效果和图标 | 并入稀有珍藏、能量圣杯、兰顿之兆、基克的先驱，独立保留黄金蘑菇大礼包 II |
| [Tactics.tools](https://tactics.tools/zh/info/augments) | 中文效果、品阶、亮起的出现回合 | 350 个普通模式选项，不含双人作战、无轮次项和停用项 |
| [TFT Desk 目录](https://data.tftdesk.com/data/catalog/16.24.1-0ef99f4a0879.json) 与 [19.2b 评级](https://data.tftdesk.com/data/patches/19.2/1798612312226-38a1b717.augments.json) | 匹配到实际效果及合法轮次的 `stageGrades` | 470 个强化与轮次组合 |
| [PivotTFT](https://www.pivottft.com/augments/) | 19.2b 编辑评级 | 350 项 |
| [TFT Build](https://tft.build/augments/) | 19.2 综合评级 | 344 项 |
| [TFT Guide 银](https://tftguide.org/en/augments/silver)、[金](https://tftguide.org/en/augments/gold)、[彩](https://tftguide.org/en/augments/prism) | 19.2b 分品阶榜，同站只计一次 | 349 项 |
| [AlphaSim](https://tftalphasim.com/en/augments) | 19.2 模拟分档 | 200 项战斗强化与 7 项英雄强化，剔除版本号为 19.1 的经济模型 |
| [MetaBot](https://metabot.gg/zh_CN/TFT/19/augments) | 中文名称对齐的 S19 综合评级 | 179 项 |
| [TFTIQ](https://www.tftiq.com/en/tables/exclusive-augments) 和 [LoLCHESS](https://lolchess.gg/augments/set19?hl=en) | 已选强化对后续选项的有向排除 | 按 ID 保存，只有实际选择才触发，不做传递闭包 |

综合榜可能共享资料，不能将多站覆盖当作独立的对局样本。评级聚合与刷新策略见[使用说明](../../docs/assist.md)。

#### ID 及版本差异

- [Riot 19.2 更新公告](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-2/)明确暂停 Star Power。巨星能量和 `DA_19_PyramidScheme_Level2` 至 `Level8` 只留在图鉴。
- 同名盲盒按 Tactics.tools 和 LoLCHESS 的轮次、品阶和扣金区分。白银在 2-1、3-2、4-2 分别扣 5、8、14 金。黄金在 2-1 和 3-2 分别扣 8、12 金。`DA_VIPAccess*` 对应 `DA_BlindBox*`。忽略另外三个变体错误的 2-1 评级。
- `DA_DangerousDuet*` 对应 `DA_StrangeDuet*`，`DA_Steamroll` 对应 `DA_KeepingTempo`，`DA_KnowledgeDownload` 对应白银 `DA_KnowledgeDownloadI`。同一内部 ID 跨数据源出现不同效果时，同时核对说明、数值和品阶。TFT Build 的 `DA_CritQuintessence`、`DA_FeelingLucky` 和 `DA_GainGold` 评级按实际含义分别归到暴击符文+、手气不错+、知识下载 II。
- 除三个盲盒外，闪若金鳞+、白银蘑菇大礼包、暴击符文与其加强版、手气不错与其加强版、获得21金币、获得28金币和知识下载 II 也仅用综合榜推算。其余 470 个组合有明确的 Desk 轮次原档。
- `downloads/TFT-S19-Augments.zip` 内含 Data Dragon 中文目录对应的 5 张 PNG，以及 Tactics.tools 上的暴击符文+、手气不错+、获得28金币和知识下载 II 四张图标的 PNG 格式副本。原有银色蘑菇大礼包继续使用快照内的图标。图标版权归 Riot Games 所有。
