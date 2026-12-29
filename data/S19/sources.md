# S19 公开数据登记表

首个候选补丁为 19.2b。以下为待接入来源，尚未下载原始数据。每次导入前复核补丁和使用条件。

| 来源 | 用途 | 校验重点 |
| --- | --- | --- |
| [Riot 19.1](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-1/) | 赛季基础规则 | 解锁、必出格、特殊权重 |
| [Riot 19.2](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-2/) | 平衡调整 | 区分补丁与热修 |
| [Riot 开发者平台](https://developer.riotgames.com/docs/tft) | 对局接口及产品规范 | 接口授权、字段覆盖、离线使用范围 |
| [CommunityDragon](https://www.communitydragon.org/) | 静态配置候选 | 版本与实体 ID |
| [TFT Desk](https://tftdesk.com/en/) 和 [Tactics.tools](https://tactics.tools/) | 阵容及变体候选 | 样本口径、聚类差异和再利用权限 |

快照必填字段为 set、patch、source_url、retrieved_at_utc、region、queue、rank、window、sample_size、usage_notes。缺失信息写 null 并说明原因。不同补丁或地区分开保存，不把多个站点可能重叠的样本直接相加。

英雄、装备、羁绊、强化、经济规则、阵容模板分别建表，以赛季、补丁和实体 ID 关联。模板区分必需英雄和可替换组。未确认许可的原始数据、个人记录和密钥不入库。
