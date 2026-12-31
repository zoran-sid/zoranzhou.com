---
author: "Zoran"
title: "Minecraft Java 生存服性能调参报告"
date: "2026-12-31"
description: "以 Paper 为例，按卡顿场景定位配置项，逐项调整并给出验收指标"
tags:
  - Technology
ShowToc: true
TocOpen: true
ShowWordCount: true
ShowReadingTime: true
ShowBreadCrumbs: true
ShowShareButtons: true
lang: zh-CN
translationKey: minecraft-server-tuning
---

## 概述

本报告整理 Minecraft Java 版生存服的性能调参方法，示例以 Paper 为例。调参分三步：先确定卡顿出现在什么场景，再打开对应的配置文件，最后按统一指标验收。

覆盖范围包括服务端选型、性能基线、`server.properties`、`spigot.yml` 与 `bukkit.yml` 的实体和刷怪配置、`config/paper-global.yml`、`config/paper-world-defaults.yml`，以及启动参数和验收要求。

文中的表格按两类来源填写：「默认」列取自 Paper 官方配置参考，「建议」列取自优化指南的起点值或官方文档给出的方向。指南的起点值没有逐项基准测试，是起点而不是结论。第三方实测会写明环境与局限。未采用的常见说法列在文末附录。

## 服务端核心选型

选型依据是必须支持的插件、模组和原版机制。迁移已有存档时，先用副本验收红石机器、各维度数据和插件权限。

- **Vanilla。** 优势是保留对应版本的原版机制。缺点是缺少 Bukkit 插件和 Paper 的性能配置。适用场景：需要保留原版红石与技术玩法，用作运行环境或对照基准。 [官方服务端](https://www.minecraft.net/en-us/download/server)
- **Paper。** 优势是能使用大量 Bukkit／Spigot 插件，提供区块和世界配置，并捆绑 spark（`paper-global.yml` 的 `spark.enabled`）。缺点是部分红石和技术玩法与原版有差异。适用场景：需要领地、权限和管理插件的常规生存服。 [Paper 迁移文档](https://docs.papermc.io/paper/migration/) · [Paper 的原版机制说明](https://docs.papermc.io/paper/vanilla/)
- **Purpur。** 优势是继承 Paper 的配置和插件生态，并增加玩法开关。缺点是维护范围更大，启用的机制要逐项验收。适用场景：有明确的 Purpur 专属玩法需求。 [Purpur 文档](https://purpurmc.org/docs/purpur/)
- **Spigot。** 优势是 Bukkit 插件生态成熟，现有部署可以沿用已验证的配置。缺点是缺少 Paper 独有的 API 和调优项，优化指南明确建议避开 Bukkit、CraftBukkit 和 Spigot。适用场景：已有兼容要求的旧服。 [Spigot 文档](https://www.spigotmc.org/wiki/about-spigotmc/)
- **Fabric、NeoForge 和 Forge。** 优势是可以运行各自生态的模组。缺点是游戏版本、加载器和模组依赖都要匹配，带客户端内容的整合包还要同步客户端。适用场景：按目标模组或整合包指定的加载器选择。 [Fabric 服务端安装](https://docs.fabricmc.net/players/installing-fabric/server) · [NeoForge 服务端安装](https://docs.neoforged.net/user/docs/server/)
- **Folia。** 优势是可并行处理独立区域。缺点是玩家挤在同一区域时并行空间有限，现有插件也要确认适配。适用场景：玩家活动范围明显分散、关键插件都通过测试时再评估。 [Folia 项目说明](https://github.com/PaperMC/Folia) · [插件兼容说明](https://docs.papermc.io/paper/dev/folia-support/)

Java 版本按 Paper 官方给出的对应表：

| Paper 版本 | 推荐 Java 版本 |
| --- | --- |
| 1.7.10 – 1.11 | Java 8 |
| 1.12 – 1.16.4 | Java 11 |
| 1.16.5 | Java 16 |
| 1.17 – 1.19 | Java 17 |
| 1.20 – 1.21.11 | Java 21 |
| 26.1+ | Java 25 |

非 Paper 核心（含 Vanilla、Fabric、Spigot）需要手动把 `server.properties` 的 `sync-chunk-writes` 设为 `false`，让区块保存离开主线程。Paper 已强制关闭该项，无需修改。

避免在运行时加载、卸载或重载插件的软件，`/reload` 命令同理：加载会破坏跟踪数据，卸载会因依赖被移除而报错。

## 调参前的性能基线

- **时间预算。** 20 TPS 对应每刻约 50 ms。`/mspt` 的前两个值低于 50 说明没有持续卡顿；第三个值超过 50 说明至少有一刻超时，这是正常波动。
- **观测指标。** 用 P95 MSPT 观察偏慢的一批游戏刻，用峰值和时间戳定位偶发停顿。
- **采样记录。** 记录在线人数、玩家分布和正在进行的活动。
- **固定场景。** 基地挂机、进入新区域和集中传送，分别记录实体耗时、区块生成耗时和地形到达时间。

工具用 Paper 捆绑的 spark。 [spark 命令文档](https://spark.lucko.me/docs/command-usage/) · [定位卡顿尖峰的指南](https://spark.lucko.me/docs/guides/Finding-lag-spikes/)

```text
/spark tps
/spark health
/spark tickmonitor --threshold-tick 50
/spark profiler start --timeout 600
/spark profiler --only-ticks-over 150
/spark gc
/spark gcmonitor
```

`tickmonitor` 默认阈值是相对平均刻耗时增加 100%；`--threshold-tick 50` 改为只报告超过 50 ms 的游戏刻。定位尖峰时先用 `tickmonitor` 找出超时的刻，再用 `--only-ticks-over` 只采样这些慢刻，避免平均值把尖峰抹平。

先排查插件和地图问题，再动 JVM 参数。JVM 参数无法掩盖无限农场和无边界跑图。

## server.properties

| 配置项 | 默认 | 建议 | 说明 |
| --- | --- | --- | --- |
| `simulation-distance` | 10（3–32） | 4 | 实体更新半径。范围外的实体不更新，也不可见。 |
| `view-distance` | 10（3–32） | 7 | 发送给客户端的区块半径。 |
| `network-compression-threshold` | 256 | 256 | 数据包达到该字节数才压缩，负值关闭压缩。 |
| `sync-chunk-writes` | true | Paper 无需改 | Paper 强制关闭；其他核心手动设为 `false`。 |
| `max-tick-time` | 60000 | 保留 | 单刻超过该毫秒数看门狗会关服；`-1` 完全关闭看门狗。 |
| `entity-broadcast-range-percentage` | 100（10–1000） | 保留 | 实体发送给客户端的距离百分比。 |

实际送出的总视距等于 `simulation-distance` 与 `view-distance` 中较大的一个。指南建议把模拟距离压到 3–4，同时保留较远的视距，让玩家看得远而服务器算得少。

`spigot.yml` 的 `world-settings.default.view-distance` 和 `simulation-distance` 默认是 `default`，即沿用 `server.properties`。使用分世界覆盖值时，先确认测试世界实际生效的设置。 [Paper 配置参考](https://docs.papermc.io/paper/reference/server-properties/) · [Spigot 配置参考](https://docs.papermc.io/paper/reference/spigot-configuration/)

压缩门槛调高省 CPU、费带宽，调低相反。只有在同机或经代理、延迟低于 2 ms 时才考虑关闭压缩。

```properties
# 实体更新占用较高时的一组对照值
simulation-distance=4
view-distance=7
```

## spigot.yml 和世界实体配置

实体激活、追踪、刷怪范围、物品合并和漏斗节拍都在 `spigot.yml` 的 `world-settings.default` 下；刷怪数量上限和刷怪间隔在 `bukkit.yml`。部分社区指南把这些键归到 paper-world 配置，实际文件以官方配置参考为准。

### 实体激活与追踪

| 配置项 | 默认 | 建议 |
| --- | --- | --- |
| `entity-activation-range.animals` | 32 | 16 |
| `entity-activation-range.monsters` | 32 | 24 |
| `entity-activation-range.raiders` | 64 | 48 |
| `entity-activation-range.misc` | 16 | 8 |
| `entity-activation-range.water` | 16 | 8 |
| `entity-activation-range.villagers` | 32 | 16 |
| `entity-activation-range.flying-monsters` | 32 | 48 |
| `entity-activation-range.tick-inactive-villagers` | true | false |
| `nerf-spawner-mobs` | false | true |

- 激活范围以方块为单位，范围之外的已加载实体更新频率降低。设成 0 或负值会关闭该类别的激活距离限制。
- `misc` 覆盖掉落物。范围外的物品在水流中可能出现视觉滞后、回弹或倒退。
- 调低激活范围可能让刷怪塔失效，刷铁塔最常见。关闭 `tick-inactive-villagers` 后，范围外的村民不再更新，可能影响刷铁塔和交易补货。
- 追踪范围 `entity-tracking-range`（默认玩家 128，动物、怪物、杂项 96，其他 64）应大于激活范围，否则实体会贴脸出现。

### 刷怪数量与分布

| 配置项 | 位置 | 默认 | 建议 |
| --- | --- | --- | --- |
| `spawn-limits.monsters` | bukkit.yml | 70 | 20 |
| `spawn-limits.animals` | bukkit.yml | 10 | 5 |
| `spawn-limits.water-animals` | bukkit.yml | 5 | 2 |
| `spawn-limits.water-ambient` | bukkit.yml | 20 | 2 |
| `spawn-limits.water-underground-creature` | bukkit.yml | 5 | 3 |
| `spawn-limits.axolotls` | bukkit.yml | 5 | 3 |
| `spawn-limits.ambient` | bukkit.yml | 15 | 1 |
| `ticks-per.monster-spawns` | bukkit.yml | 1 | 10 |
| `ticks-per.animal-spawns` | bukkit.yml | 400 | 400 |
| `mob-spawn-range` | spigot.yml | 8 | 3 |

- 数量上限按「在线人数 × 上限」计算。降低上限能减少实体总量，同时也会降低自然刷怪的玩法密度。
- `mob-spawn-range` 以区块为单位，应小于等于模拟距离，且不大于硬性消失范围除以 16。调低后玩家周围的怪显得更密集。
- 世界级覆盖在 `paper-world-defaults.yml` 的 `entities.spawning.spawn-limits` 和 `entities.spawning.ticks-per-spawn`，默认 `-1` 表示沿用 `bukkit.yml`。 [Bukkit 配置](https://docs.papermc.io/paper/reference/bukkit-configuration/) · [Paper 世界配置](https://docs.papermc.io/paper/reference/world-configuration/)

### 物品合并与漏斗

| 配置项 | 默认 | 建议 |
| --- | --- | --- |
| `merge-radius.item` | 0.5 | 3.5 |
| `merge-radius.exp` | -1 | 4.0 |
| `ticks-per.hopper-check` | 1 | 8 |
| `ticks-per.hopper-transfer` | 8 | 8 |
| `hopper-amount` | 1 | 1 |

- 合并半径过大会让物品看起来瞬间消失，并可能穿墙合并。经验球只在生成时合并。
- 漏斗节拍调高能减轻大量漏斗的负载，但会破坏基于漏斗的时钟和物品分类。`hopper-amount` 调大会打乱精确传输。

## config/paper-global.yml

| 配置项 | 默认 | 说明 |
| --- | --- | --- |
| `chunk-loading-basic.player-max-chunk-generate-rate` | -1.0（关闭） | 单个玩家发起区块生成的速率上限。 |
| `chunk-loading-basic.player-max-chunk-load-rate` | 100 | 单个玩家区块加载速率上限。加载会先查区块是否已生成，因此这一项同时影响生成。 |
| `chunk-loading-basic.player-max-chunk-send-rate` | 75 | 单个玩家每秒发送的区块数上限。 |
| `chunk-loading-advanced.player-max-concurrent-chunk-generates` | 0（自动） | 单个玩家的并发生成数。 |
| `chunk-system.io-threads` | -1 | 区块读写线程数，负值表示单线程。 |
| `chunk-system.worker-threads` | -1 | 并行生成线程数，负值表示自动：按物理核心数的一半，物理核心不超过 3 时只用 1 个。 |

三项限速按实际瓶颈只改一项：分头跑图带来慢刻时看生成，集中传送出现出口流量尖峰时看发送。新区域的两轮测试使用同一世界快照和同一路线。 [Paper 全局区块设置](https://docs.papermc.io/paper/reference/global-configuration/#chunk-loading-basic)

关于预生成：指南认为区块生成近年已优化，预生成现在主要对单线程或性能很弱的 CPU，以及需要给地图插件铺底时有用。Paper 下区块加载不影响 TPS，但 CPU 过载时加载速度会明显变慢。Chunky 文档建议在玩家进服前预生成，先从小半径开始（示例为 5000），并用世界大小计算器估算磁盘占用；主世界、下界和末地要分别设置世界边界，下界默认比主世界小 8 倍。预生成后读取和发送区块仍有成本。 [Chunky 预生成文档](https://github.com/pop4959/Chunky/wiki/Pregeneration) · [Chunky 命令文档](https://github.com/pop4959/Chunky/wiki/Commands)

```text
chunky radius 5000
chunky start
chunky pause
chunky continue
chunky progress
```

## config/paper-world-defaults.yml

单世界可在 `world/dimensions/<namespace>/<key>/paper-world.yml` 覆盖这里的默认值。对照前先确认实际生效的文件。

### 区块

| 配置项 | 默认 | 建议 | 说明 |
| --- | --- | --- | --- |
| `chunks.max-auto-save-chunks-per-tick` | 24（原版 200） | 保留或下调 | 自动保存每刻处理的区块数上限。 |
| `chunks.delay-chunk-unloads-by` | 10s | 10s | 区块离开使用范围后延迟多久卸载。 |
| `chunks.prevent-moving-into-unloaded-chunks` | false | true | 阻止玩家进入未加载区块，避免主线程同步加载。视距越低越容易撞上。 |
| `chunks.entity-per-chunk-save-limit` | 经验球 -1（关闭） | 给弹射物设上限 | 每区块可保存的指定类型实体数，`-1` 关闭限制。 |

`delay-chunk-unloads-by` 调长能减少玩家在相邻区域往返时的重复加载与卸载，代价是更多区块同时留在内存。验收时同时看加载活动和已加载区块数量。 [Paper 世界区块设置](https://docs.papermc.io/paper/reference/world-configuration/#chunks)

### 实体与刷怪

| 配置项 | 默认 | 建议 | 说明 |
| --- | --- | --- | --- |
| `entities.spawning.per-player-mob-spawns` | true | true | 上限按玩家计，分布更均匀，避免单个刷怪塔占满上限。官方说明实体总数基本不变。 |
| `entities.spawning.despawn-ranges` | default | soft 30 / hard 72 | 软范围内随机消失，硬范围外立即消失。硬范围可按（模拟距离 × 16）+ 8 估算。 |
| `entities.spawning.alt-item-despawn-rate` | 关闭 | 开启并按物品设置 | 指定物品的消失时间，可替代扫地插件。 |
| `collisions.max-entity-collisions` | 8 | 2 | 单个实体一次处理的碰撞数上限。设为 0 会无法推动其他实体；原版 `maxEntityCramming` 高于此值时该规则失效。 |
| `entities.armor-stands.tick` | true | false | 关闭后盔甲架不再被水推动或受重力影响。 |
| `entities.armor-stands.do-collision-entity-lookups` | true | false | 关闭盔甲架的实体碰撞检测。 |
| `misc.update-pathfinding-on-block-update` | true | false | 官方说明关闭后可显著提升性能，机制上几乎无感；实体多、有自动农场或红石时钟的服推荐关闭。 |

### 红石、漏斗与环境

| 配置项 | 默认 | 建议 | 说明 |
| --- | --- | --- | --- |
| `misc.redstone-implementation` | VANILLA | ALTERNATE_CURRENT | 官方说明替代实现通过优化功率计算、减少方块与形状更新，大幅降低红石粉负载；两种替代实现都会改变红石粉行为。 |
| `hopper.cooldown-when-full` | true | true | 漏斗满时加短暂冷却，不再持续尝试拉取。 |
| `hopper.disable-move-event` | false | false | 官方说明关闭后漏斗性能大幅提升，但会破坏保护插件等依赖 `InventoryMoveItemEvent` 的插件。确认没有插件监听该事件时才设为 true。 |
| `hopper.ignore-occluding-blocks` | false | true | 官方说明开启后漏斗检查插入位置时更快；会破坏依赖该行为的装置。 |
| `environment.optimize-explosions` | false | true | 官方说明缓存爆炸中的实体查找，显著加速爆炸。 |
| `environment.treasure-maps.enabled` | true | false | 定位未生成区块中的结构开销极大，可能卡死服务器。只有预生成完成并设置世界边界后才安全。 |
| `environment.treasure-maps.find-already-discovered` | loot-tables 为 default，villager-trade 为 false | 两项都设为 true | 允许藏宝图指向已发现的结构。 |
| `environment.nether-ceiling-void-damage-height` | disabled | 127 | 防止玩家在下界顶盖建造。 |
| `anticheat.anti-xray.enabled` | false | true | 指南说明会降低性能，但比任何反矿透插件都高效，影响通常可忽略。 |

### 刻速率

| 配置项 | 默认 | 建议 | 说明 |
| --- | --- | --- | --- |
| `tick-rates.mob-spawner` | 1 | 2 | 刷怪笼判定间隔。刷怪笼多时调高能减负，过高会降低刷怪率。 |
| `tick-rates.grass-spread` | 1 | 4 | 草皮扩散间隔，调高会让大面积泥土变草更慢。 |
| `tick-rates.container-update` | 1 | 1 | 官方说明大于 1 会造成物品不同步、幽灵物品或方块破坏进度重置，并产生类似卡顿的视觉假象。不建议调高。 |
| `tick-rates.behavior.villager.validatenearbypoi` | -1（原版） | 60 | 村民行为触发间隔。 |
| `tick-rates.sensor.villager.secondarypoisensor` | 40 | 80 | 村民传感器触发间隔。 |

`tick-rates.behavior` 和 `tick-rates.sensor` 下可以按 `<实体类型>: <行为名>` 追加条目，默认 `-1` 表示沿用原版。官方文档提示行为名和传感器名可从 timings 中查到，并且可能随版本变化。指南另外建议给村民的 `acquirepoi` 设 120、`nearestbedsensor` 设 80，这两项需要手动添加，添加前先在测试服确认名称仍然有效。

## 启动参数和验收

### 官方立场

Paper 的启动脚本生成器写明：在 Java 17、21 或更高版本上，先不加任何参数运行，现代 JVM 的默认 GC 设置已经能处理好各类应用。出现 GC 问题，或运行较旧的 Minecraft／Java 版本时，再使用 Aikar's flags。 [启动脚本生成器](https://docs.papermc.io/misc/tools/start-script-gen/) · [Aikar's flags 说明](https://docs.papermc.io/paper/aikars-flags/)

### Aikar's flags

官方文档当前给出的参数列表：

```text
java -Xms10G -Xmx10G -XX:+AlwaysPreTouch -XX:+DisableExplicitGC -XX:+PerfDisableSharedMem -XX:+UnlockExperimentalVMOptions -XX:+UseG1GC -XX:G1HeapRegionSize=8M -XX:G1MaxNewSizePercent=40 -XX:G1MixedGCCountTarget=4 -XX:G1MixedGCLiveThresholdPercent=90 -XX:G1NewSizePercent=30 -XX:G1RSetUpdatingPauseTimePercent=5 -XX:G1ReservePercent=20 -XX:InitiatingHeapOccupancyPercent=15 -XX:MaxTenuringThreshold=1 -XX:SurvivorRatio=32 -XX:+UseCompactObjectHeaders -jar server.jar --nogui
```

- `-Xms` 与 `-Xmx` 保持一致。官方建议至少 6–10 GB，并把 `Xmx` 比机器内存调低约 1000–1500 MB，给操作系统和其他进程留出空间。内存超过某个点后收益递减。
- 上面的列表去掉了官方示例里两个只作标记用的 `-D` 系统属性。该页面当前不含 `MaxGCPauseMillis` 和 `ParallelRefProcEnabled`，新增了 `UseCompactObjectHeaders`；2018 年的原始博客版本包含前两项。
- GC 日志可以常开，官方说明不影响性能：

```text
-Xlog:gc*:logs/gc.log:time,uptime:filecount=5,filesize=1M
```

- 透明大页：官方称该特性有争议，只建议无法配置 HugeTLBFS 的高级用户尝试，必须同时开启 `AlwaysPreTouch`，并明确表示没有测量过它对 Minecraft 的影响。

### 社区基准与第三方实测

- **逐项基准仓库。** [brucethemoose/Minecraft-Performance-Flags-Benchmarks](https://github.com/brucethemoose/Minecraft-Performance-Flags-Benchmarks) 对每个参数单独测试回归。结论是能减少部分卡顿，但 TPS 收益有限，内存和 CPU 占用略有上升，不能替代用 spark 清理卡顿源。仓库给服务端 G1 的 `MaxGCPauseMillis` 是 130，并说明服务端可以接受更长暂停；37 那一组是客户端配置。仓库建议大内存多核的 Java 17 服务端用 ZGC，Shenandoah 在其测试中会拖低服务端吞吐。
- **JVM 对比实测。** [一篇实测文章](https://developer.aliyun.com/article/1079907) 在 4 核 8 GB 虚拟机、Java 17、Fabric 1.18.1 整合包上，用 Chunky 生成半径 500 共 4225 个区块，每种 JVM 只跑一次：

| JVM | 生成耗时 |
| --- | --- |
| Azul Zing | 8 分 51 秒 |
| OpenJDK | 8 分 59 秒 |
| Temurin | 9 分 15 秒 |
| Azul Zulu | 9 分 17 秒 |
| IBM Semeru | 11 分 20 秒 |

  同一环境下给 OpenJDK 换 ZGC 后耗时增加到 10 分 45 秒；给 Zing 开启 ReadyNow 反而从 8 分 51 秒变成 9 分 21 秒；在调过晋升参数的基础上再开启透明大页，耗时为 8 分 52 秒。

  局限：单次测量，宿主机上还运行着其它程序，2022 年的 Java 17 环境；Zing 商用需付费；优化指南指出 OpenJ9 等替代 JVM 实现不被 Paper 支持，且已知存在问题。

### 验收

- **一次只改一组参数。** 记录文件路径、配置项、原值和新值。
- **复测场景。** 至少覆盖空服启动、多人加入、跑图、农场运行、地图渲染、数据库备份和重启。
- **记录指标。** 平均 MSPT、峰值 MSPT、堆占用、GC 停顿和系统剩余内存。
- **保留条件。** 目标指标稳定改善，同时农场产量、地形到达时间和内存占用仍在可接受范围内。新参数在高峰期没有改善就回退，继续排查实体、区块和插件任务。

变更记录按下面这张表逐轮填写：

| 文件 | 配置项 | 原值 | 新值 | 验收指标 | 结果 |
| --- | --- | --- | --- | --- | --- |
|  |  |  |  |  |  |

## 结论

调参顺序是固定的：先确定卡顿场景并建立基线，再按文件逐项调整，每次只改一项，重启后复测同一场景。区块的生成、加载、发送三项互相影响，要分开定位；实体与刷怪类的改动要同时验收玩法表现。JVM 参数排在插件、地图和配置之后，在现代 Java 上默认参数往往已经够用。没有达到保留条件的改动应回退。

## 附录：来源与核实

采用的来源：

- Paper 官方文档：配置参考（`server.properties`、`spigot.yml`、`bukkit.yml`、`paper-global.yml`、`paper-world-defaults.yml`）、Getting started 的 Java 版本表、Aikar's flags、启动脚本生成器。
- [YouHaveTrouble/minecraft-optimization](https://github.com/YouHaveTrouble/minecraft-optimization) 当前版本的建议起点。
- spark 文档与 Chunky wiki。
- brucethemoose 的参数基准仓库。
- 阿里云开发者社区的 JVM 对比实测文章。
- 辰隙互联关于启动参数与 GC 的方法论文章。

未采用或已纠正的常见说法：

- **`spigot.yml` 里默认开启的 `use-async-chunks`。** 当前配置参考中不存在该键。
- **Java 版本对应表。** 部分文章写「1.16.5 用 Java 17、1.15 及以下用 Java 8、1.20.5+ 用 Java 21」，与 Paper 官方的对应表不一致，本文按官方表填写。
- **`no-tick-view-distance`。** 当前 Paper 配置中已不存在，`server.properties` 的 `view-distance` 承担同类作用。
- **`use-faster-eigencraft-redstone`。** 已改为 `paper-world-defaults.yml` 的 `misc.redstone-implementation`，取值为 `VANILLA`、`EIGENCRAFT`、`ALTERNATE_CURRENT`。
- **实体激活、追踪、刷怪范围、物品合并和漏斗节拍的位置。** 它们在 `spigot.yml` 的 `world-settings.default` 下，不在 paper-world 配置中；部分指南的归类与官方配置参考不一致。
- **spark 的命令名。** 文档列出的子命令是 `profiler`、`health`、`ping`、`tps`、`tickmonitor`、`gc`、`gcmonitor`、`heapsummary`、`heapdump` 和 `activity`，其中没有 `/spark monitoring` 和 `/spark heap`。卡顿监控用 `/spark tickmonitor`，阈值参数是 `--threshold` 和 `--threshold-tick`；内存相关命令是 `/spark heapsummary` 和 `/spark heapdump`。`--interval` 没有出现在命令文档列出的 profiler 参数里，文档列出的是 `--timeout`、`--thread`、`--alloc`，另有定位尖峰指南中的 `--only-ticks-over`。
- **「生电服必须关闭红石优化」。** 官方文档只说明两种替代实现都会改变红石粉行为；优化指南的判断是可能与极技术性的红石有细微出入，但性能收益远大于这些小众问题。本文按指南写成「建议开启并验收」，不写成硬性禁止。
- **把 `ticks-per.hopper-transfer` 调到 24、`hopper-amount` 调到 3 的模板。** 这会破坏漏斗时钟和物品分类，同一篇文章的生电服章节也要求这两项保持 8 和 1，前后矛盾。本文按指南的 8 填写。
- **「TPS 每跌 1，24 小时留存率掉 12%」。** 找不到可核实的数据来源。
- **「每 1000×1000 区块约 60 MB，10 GB 内存建议半径不超过 2500」。** Chunky 文档没有给出这类换算。
- **`chunky threads` 命令。** Chunky 的命令列表中没有该命令。
- **按玩家数换算内存的系数表。** 没有可核实来源，改用 Paper 官方的内存建议。
- **「服务端 `MaxGCPauseMillis=37` 优于 Aikar 的 200」。** 37 是基准仓库的客户端配置，服务端建议值为 130，且该仓库明确说明整体收益有限。
- **LagFixer 的具体配置路径。** 与插件当前文档的结构不一致，需以插件自身文档为准。
