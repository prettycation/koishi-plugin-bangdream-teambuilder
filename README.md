# BanG Dream! 组队计算

Koishi 4 插件。复用 Tsugu 的本地玩家绑定，调用支持 `/calcResult/team` 的 Tsugu 后端。计算在后端执行。

## 配置

1. 启用 Koishi 数据库和 `koishi-plugin-tsugu-bangdream-bot`，使用本地绑定并通过「玩家状态列表」确认主服。
2. 停用旧版同名组队插件以避免指令冲突。在插件市场搜索 `@prettycation/koishi-plugin-bangdream-teambuilder`。
3. 设置 `backendUrl` 为可信 Tsugu API 根地址。若单独部署组队 API，用 `calcBackendUrl` 覆盖所有组队请求的根地址。启用鉴权时填写 `token`。跨网络访问请使用 HTTPS。

插件只读取主服和玩家绑定，不改写显示服务器列表。旧版已写入的错误值需要在 Tsugu 中重新设置服务器顺序。后端会保存选定活动、模拟卡组和曲目等数据。请求包含游戏玩家 ID 和服务器编号，不发送聊天账号或完整玩家列表。

## 从导入到计算

| 指令 | 用途 |
| --- | --- |
| 导入配置 | 将绑定玩家的主乐队导入模拟配置 |
| 组队计算 333 | 选择活动并查看配置 |
| 查组队 333 | 查看推荐队伍 |
| 添加卡牌 -s 5 -r 0 947 | 按技能和突破等级添加模拟卡牌 |
| 删除卡牌 947 | 移除模拟卡牌 |
| 选择歌曲 1 232 ex | 位置可用 1、2、3、all，难度可用 ez、nm、hd、ex、sp |
| 重置歌曲 | 恢复默认歌曲 |
| 一键升级 / 重置等级 | 调整模拟加成 |
| 开始计算 | 计算当前活动最高分队伍 |
| 微操计算 | 计算包含击打时机优化的最高分队伍 |
| PT计算 333 -l solo -b 290000 | 按指定支援综合力计算单人活动 PT |
| PT计算 333 -l cooperative -b 290000 -z 380000 -s 150 -t 7 | 以四名相同队友估算协力 PT |

以上数值仅作示例。任务活动的 `-b` 请填实际支援乐队综合力。协力需提供队友综合力、队长加分百分比和技能秒数。演出模式由活动决定，可选 solo、cooperative、versus、festival、medley、challenge_cp。部分活动默认协力，单人计算请显式写 `-l solo`。

仅支持本地绑定。只提供旧版 `/ptMaximize` 的后端不兼容。未实现远程绑定、全量库存导入、自动控分和上传方案。

## 开发

Node.js 20+，Koishi 4.18.2+。运行 `node --test` 检查绑定选择、PT 参数和后端响应。无需构建。

指令设计参考 [miyazaki1211 的同名项目](https://github.com/miyazaki1211/koishi-plugin-bangdream-teambuilder)。本项目独立实现，非上游官方版本。
