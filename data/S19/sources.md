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
