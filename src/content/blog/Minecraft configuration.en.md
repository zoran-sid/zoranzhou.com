---
author: "Zoran"
title: "Minecraft Server Tuning Guide"
date: "2025-12-23"
description: "Optimizing Minecraft server performance"
tags:
  - Technology
  - Gaming
  - Minecraft
ShowToc: true
TocOpen: true
ShowWordCount: true
ShowReadingTime: true
ShowBreadCrumbs: true
ShowShareButtons: true
lang: en
translationKey: minecraft-configuration
slug: minecraft-configuration-en
---

This report outlines performance tuning for a Minecraft Java Edition survival server, using Paper as the example. Tuning takes three steps: identify the scenario where lag occurs, locate the corresponding configuration file, and evaluate the result against consistent metrics.

The scope includes choosing server software, establishing a performance baseline, configuring `server.properties`, entity and spawning settings in `spigot.yml` and `bukkit.yml`, `config/paper-global.yml`, `config/paper-world-defaults.yml`, startup flags, and acceptance criteria.

The tables use two sources: defaults come from the official Paper configuration reference, while suggested values are starting points from optimization guides or directions given in official documentation. The guide's suggested settings have not been individually benchmarked and are starting points rather than conclusions. Third-party measurements include their test conditions and limitations. Common claims that were not adopted are listed in the appendix.

## Choosing server software

Start with the plugins, mods, and vanilla mechanics the server needs. Before migrating an existing world, test redstone contraptions, dimension data, and plugin permissions on a copy.

- **Vanilla.** Advantage: preserves vanilla mechanics in the corresponding version. Disadvantage: lacks Bukkit plugins and Paper performance settings. Suitable for servers that need vanilla redstone and technical gameplay, or as a runtime environment or comparison baseline. [Official server download](https://www.minecraft.net/en-us/download/server)
- **Paper.** Advantage: supports many Bukkit/Spigot plugins, provides chunk and world settings, and bundles spark (`spark.enabled` in `paper-global.yml`). Disadvantage: some redstone and technical gameplay differ from vanilla. Suitable for conventional survival servers that need claims, permissions, and management plugins. [Paper migration documentation](https://docs.papermc.io/paper/migration/) · [Paper's vanilla mechanics documentation](https://docs.papermc.io/paper/vanilla/)
- **Purpur.** Advantage: inherits Paper's settings and plugin ecosystem and adds gameplay switches. Disadvantage: broader maintenance scope; enabled mechanics require individual acceptance tests. Suitable when specific Purpur gameplay features are needed. [Purpur documentation](https://purpurmc.org/docs/purpur/)
- **Spigot.** Advantage: a mature Bukkit plugin ecosystem; existing deployments can retain tested configurations. Disadvantage: lacks Paper-specific APIs and tuning options. The optimization guide explicitly recommends avoiding Bukkit, CraftBukkit, and Spigot. Suitable for older servers with existing compatibility requirements. [Spigot documentation](https://www.spigotmc.org/wiki/about-spigotmc/)
- **Fabric, NeoForge, and Forge.** Advantage: run mods from their respective ecosystems. Disadvantage: the game version, loader, and mod dependencies all need to match; modpacks containing client-side content also require matching clients. Choose the loader specified by the intended mod or modpack. [Fabric server installation](https://docs.fabricmc.net/players/installing-fabric/server) · [NeoForge server installation](https://docs.neoforged.net/user/docs/server/)
- **Folia.** Advantage: processes independent regions in parallel. Disadvantage: parallelism is limited when players gather in the same region, and existing plugins must be checked for compatibility. Evaluate when player activity is distributed across the world and essential plugins have passed testing. [Folia project](https://github.com/PaperMC/Folia) · [Plugin compatibility documentation](https://docs.papermc.io/paper/dev/folia-support/)

Paper's recommended Java version depends on the server version:

| Paper version | Recommended Java version |
| --- | --- |
| 1.7.10–1.11 | Java 8 |
| 1.12–1.16.4 | Java 11 |
| 1.16.5 | Java 16 |
| 1.17–1.19 | Java 17 |
| 1.20–1.21.11 | Java 21 |
| 26.1+ | Java 25 |

For non-Paper server implementations (including Vanilla, Fabric, and Spigot), manually set `sync-chunk-writes` to `false` in `server.properties` to move chunk saving off the main thread. Paper already forces this option off, so no change is needed.

Avoid software that loads, unloads, or reloads plugins during runtime, and avoid `/reload` for the same reason: loading can disrupt tracking data, and unloading can produce errors when dependencies are removed.

## Performance baseline before tuning

- **Tick budget.** At 20 TPS, each tick has about 50 ms. The first two values from `/mspt` below 50 indicate that average and typical tick times remain within this budget; a maximum above 50 indicates at least one slow tick.
- **Metrics.** Use P95 MSPT to track the slower group of ticks and match individual peaks to their timestamps.
- **Sampling.** Record player count, player distribution, and ongoing activities.
- **Repeatable scenarios.** Test players idling at a base, exploring new terrain, and teleporting together separately. Record entity processing time, chunk generation time, and the time for terrain to appear.

Paper's bundled spark can report server health, profile slow ticks, and monitor garbage collection. [spark commands](https://spark.lucko.me/docs/command-usage/) · [Finding lag spikes](https://spark.lucko.me/docs/guides/Finding-lag-spikes/)

```text
/spark tps
/spark health
/spark tickmonitor --threshold-tick 50
/spark profiler start --timeout 600
/spark profiler --only-ticks-over 150
/spark gc
/spark gcmonitor
```

By default, `tickmonitor` reports ticks that exceed the average duration by 100%. The `--threshold-tick 50` option reports ticks longer than 50 ms. Use the monitor to identify slow ticks, then profile only ticks above the chosen threshold with `--only-ticks-over`, so averaging does not obscure intermittent spikes.

Investigate plugin, farm, and chunk workloads before changing JVM flags. Continuous entity growth and unrestricted exploration need to be addressed at the workload level.

## server.properties

| Setting | Default | Suggested | Explanation |
| --- | --- | --- | --- |
| `simulation-distance` | 10 (3–32) | 4 | Entity update radius. Entities outside this range do not update and are not visible. |
| `view-distance` | 10 (3–32) | 7 | Radius of chunks sent to clients. |
| `network-compression-threshold` | 256 | 256 | Packets at or above this size in bytes are compressed. A negative value disables compression. |
| `sync-chunk-writes` | true | No change in Paper | Paper forces this off; set it to `false` manually on other implementations. |
| `max-tick-time` | 60000 | Keep | The watchdog shuts down the server when a tick exceeds this duration in milliseconds; `-1` disables it entirely. |
| `entity-broadcast-range-percentage` | 100 (10–1000) | Keep | Percentage of entity broadcast distance to clients. |

The effective view radius sent by the server is the greater of `simulation-distance` and `view-distance`. The optimization guide suggests a simulation distance of 3–4 and a greater view distance, preserving visibility while reducing simulation work.

In `spigot.yml`, `world-settings.default.view-distance` and `simulation-distance` default to `default`, meaning they inherit `server.properties`. If individual worlds override these settings, check the effective values for the world being tested. [Paper server properties](https://docs.papermc.io/paper/reference/server-properties/) · [Spigot configuration](https://docs.papermc.io/paper/reference/spigot-configuration/)

A higher compression threshold reduces compression work but uses more bandwidth; a lower threshold brings more small packets into compression. Only consider disabling compression when on the same machine or behind a proxy with latency below 2 ms.

```properties
# Comparison values when entity updates dominate tick time
simulation-distance=4
view-distance=7
```

## spigot.yml and world entity configuration

Entity activation and tracking, mob spawn range, item merging, and hopper timing are configured under `world-settings.default` in `spigot.yml`. Spawn limits and intervals are in `bukkit.yml`. Some community guides group these keys under the Paper world configuration; refer to the official configuration reference for their actual locations.

### Entity activation and tracking

| Setting | Default | Suggested |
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

- Activation ranges are measured in blocks. Loaded entities beyond their activation range tick less frequently. Zero or a negative value disables the activation-range limit for that category.
- The `misc` category includes dropped items. Outside the activation range, items travelling in water can appear delayed, bounce back, or move backwards.
- Reducing activation ranges can break farms, particularly iron farms. Disabling `tick-inactive-villagers` stops out-of-range villagers from ticking and can affect iron farms and trade restocking.
- `entity-tracking-range` should exceed activation range to avoid entities suddenly appearing near players. Defaults are 128 for players, 96 for animals, monsters and miscellaneous entities, and 64 for other entities.

### Mob caps and spawn distribution

| Setting | File | Default | Suggested |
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

- Mob caps scale with the player count; lowering a cap reduces entity load and natural spawn density.
- `mob-spawn-range` is measured in chunks. Keep it at or below simulation distance and no greater than hard despawn distance divided by 16. A lower range concentrates mobs closer to players.
- World-specific overrides are under `entities.spawning.spawn-limits` and `entities.spawning.ticks-per-spawn` in `paper-world-defaults.yml`. Their default `-1` inherits `bukkit.yml`. [Bukkit configuration](https://docs.papermc.io/paper/reference/bukkit-configuration/) · [Paper world configuration](https://docs.papermc.io/paper/reference/world-configuration/)

### Item merging and hoppers

| Setting | Default | Suggested |
| --- | --- | --- |
| `merge-radius.item` | 0.5 | 3.5 |
| `merge-radius.exp` | -1 | 4.0 |
| `ticks-per.hopper-check` | 1 | 8 |
| `ticks-per.hopper-transfer` | 8 | 8 |
| `hopper-amount` | 1 | 1 |

- An excessive merge radius can make items appear to disappear or merge through walls. Experience orbs merge only when they spawn.
- Increasing hopper intervals reduces load from large numbers of hoppers, but can break hopper clocks and sorting systems. Increasing `hopper-amount` can disrupt mechanisms that depend on an exact transfer quantity.

## config/paper-global.yml

| Setting | Default | Explanation |
| --- | --- | --- |
| `chunk-loading-basic.player-max-chunk-generate-rate` | -1.0 (disabled) | Caps the rate at which an individual player requests chunk generation. |
| `chunk-loading-basic.player-max-chunk-load-rate` | 100 | Caps chunk loads per player. Loading includes checking whether a chunk already exists, so the setting also affects generation. |
| `chunk-loading-basic.player-max-chunk-send-rate` | 75 | Maximum chunks sent per player per second. |
| `chunk-loading-advanced.player-max-concurrent-chunk-generates` | 0 (automatic) | Concurrent chunk generation tasks per player. |
| `chunk-system.io-threads` | -1 | Chunk I/O threads; negative values use one thread. |
| `chunk-system.worker-threads` | -1 | Chunk generation workers; negative values select automatically, using half of physical cores, or one worker when there are at most three physical cores. |

Generation, loading, and transmission interact. Change only one limit at a time: investigate generation when players exploring different areas cause slow ticks, and transmission when simultaneous teleports cause outbound traffic spikes. Use the same world snapshot and route for both runs when testing new terrain. [Paper global chunk settings](https://docs.papermc.io/paper/reference/global-configuration/#chunk-loading-basic)

According to the guide, chunk generation has improved in recent years, so pregeneration is now especially useful for single-threaded or very weak CPUs and when preparing terrain for map plugins. Under Paper, chunk loading does not affect TPS, but loading will slow noticeably when the CPU is overloaded. Chunky recommends pregenerating before players join. Start with a manageable radius (5000 is an example) and estimate disk usage with its world-size calculator. Configure boundaries for the Overworld, Nether, and End separately; the Nether normally uses the 8:1 coordinate scale. Reading and transmitting pregenerated chunks still requires resources. [Chunky pregeneration guide](https://github.com/pop4959/Chunky/wiki/Pregeneration) · [Chunky commands](https://github.com/pop4959/Chunky/wiki/Commands)

```text
chunky radius 5000
chunky start
chunky pause
chunky continue
chunky progress
```

## config/paper-world-defaults.yml

An individual world can override these defaults in `world/dimensions/<namespace>/<key>/paper-world.yml`. Check which configuration is effective before comparing results.

### Chunks

| Setting | Default | Suggested | Explanation |
| --- | --- | --- | --- |
| `chunks.max-auto-save-chunks-per-tick` | 24 (vanilla 200) | Keep or lower | Caps chunks processed per tick during autosaves. |
| `chunks.delay-chunk-unloads-by` | 10s | 10s | Time before chunks no longer in use unload. |
| `chunks.prevent-moving-into-unloaded-chunks` | false | true | Stops players entering unloaded chunks to avoid synchronous loads on the main thread. Players meet this boundary more often at a lower view distance. |
| `chunks.entity-per-chunk-save-limit` | Experience orbs: -1 (disabled) | Set projectile limits | Limits saved entities of specified types per chunk; `-1` disables the limit. |

Increasing `delay-chunk-unloads-by` can reduce repeated loading and unloading when players travel back and forth. The trade-off is that more chunks remain in memory. Monitor both loading activity and the number of loaded chunks. [Paper world chunk settings](https://docs.papermc.io/paper/reference/world-configuration/#chunks)

### Entities and spawning

| Setting | Default | Suggested | Explanation |
| --- | --- | --- | --- |
| `entities.spawning.per-player-mob-spawns` | true | true | Distributes spawn opportunities by player, preventing a single farm from consuming the cap. Paper's documentation indicates that the total entity count remains broadly similar. |
| `entities.spawning.despawn-ranges` | default | soft 30 / hard 72 | Random despawning within the soft range, immediate despawning beyond the hard range. Estimate the hard range with (simulation distance × 16) + 8. |
| `entities.spawning.alt-item-despawn-rate` | Disabled | Enable and configure by item | Sets individual item despawn times and can replace item-clearing plugins. |
| `collisions.max-entity-collisions` | 8 | 2 | Caps collisions processed per entity. At 0, entities cannot push one another. The vanilla `maxEntityCramming` rule takes precedence when its value exceeds this setting. |
| `entities.armor-stands.tick` | true | false | Disabling ticking stops armor stands being pushed by water or affected by gravity. |
| `entities.armor-stands.do-collision-entity-lookups` | true | false | Disables entity collision lookups for armor stands. |
| `misc.update-pathfinding-on-block-update` | true | false | Paper's documentation describes a substantial performance improvement with minimal gameplay impact when disabled, especially for servers with many entities, automated farms or redstone clocks. |

### Redstone, hoppers, and environment

| Setting | Default | Suggested | Explanation |
| --- | --- | --- | --- |
| `misc.redstone-implementation` | VANILLA | ALTERNATE_CURRENT | Alternative implementations optimize power calculation and reduce block and shape updates, improving redstone dust performance. Both change redstone behavior. |
| `hopper.cooldown-when-full` | true | true | Adds a short cooldown to full hoppers instead of repeatedly attempting extraction. |
| `hopper.disable-move-event` | false | false | Disabling move events can improve hopper performance but breaks plugins relying on `InventoryMoveItemEvent`, including protection plugins. Set to true only after confirming no plugin depends on the event. |
| `hopper.ignore-occluding-blocks` | false | true | Speeds up checks for hopper insertion locations, but can break mechanisms that rely on the original behavior. |
| `environment.optimize-explosions` | false | true | Caches entity lookups during explosions, improving performance. |
| `environment.treasure-maps.enabled` | true | false | Locating structures in ungenerated terrain can be very expensive and stall the server. It is safe only after pregeneration is complete and world boundaries are set. |
| `environment.treasure-maps.find-already-discovered` | loot-tables: default; villager-trade: false | Set both to true | Allows treasure maps to point to already discovered structures. |
| `environment.nether-ceiling-void-damage-height` | disabled | 127 | Prevents players from building above the Nether ceiling by applying void damage. |
| `anticheat.anti-xray.enabled` | false | true | The guide notes a performance cost but describes Paper's built-in implementation as more efficient than anti-xray plugins, with usually modest overhead. |

### Tick rates

| Setting | Default | Suggested | Explanation |
| --- | --- | --- | --- |
| `tick-rates.mob-spawner` | 1 | 2 | Spawner check interval. Increasing it can reduce spawner workload but can lower spawn rates. |
| `tick-rates.grass-spread` | 1 | 4 | Grass spread interval. Increasing it slows grass growth across large dirt areas. |
| `tick-rates.container-update` | 1 | 1 | Paper notes that values above 1 can cause desynchronized items, ghost items, or reset block-breaking progress. Keep the default to avoid apparent lag. |
| `tick-rates.behavior.villager.validatenearbypoi` | -1 (vanilla) | 60 | Villager behavior trigger interval. |
| `tick-rates.sensor.villager.secondarypoisensor` | 40 | 80 | Villager sensor interval. |

Under `tick-rates.behavior` and `tick-rates.sensor`, entries can be added by entity type and behavior or sensor name. A default of `-1` uses vanilla timing. The reference notes that these names can be found in timings and may change across versions. The optimization guide also suggests `acquirepoi` at 120 and `nearestbedsensor` at 80 for villagers; add them manually only after confirming the names on the test server.

## Startup flags and acceptance criteria

### Official position

Paper's startup script generator recommends beginning with the JVM defaults on Java 17, 21, or newer. Modern JVM garbage collection is adequate for many applications. Evaluate Aikar's flags when GC becomes a measurable problem or when running older Minecraft and Java versions. [Startup script generator](https://docs.papermc.io/misc/tools/start-script-gen/) · [Aikar's flags](https://docs.papermc.io/paper/aikars-flags/)

### Aikar's flags

The official documentation currently provides the following flags:

```text
java -Xms10G -Xmx10G -XX:+AlwaysPreTouch -XX:+DisableExplicitGC -XX:+PerfDisableSharedMem -XX:+UnlockExperimentalVMOptions -XX:+UseG1GC -XX:G1HeapRegionSize=8M -XX:G1MaxNewSizePercent=40 -XX:G1MixedGCCountTarget=4 -XX:G1MixedGCLiveThresholdPercent=90 -XX:G1NewSizePercent=30 -XX:G1RSetUpdatingPauseTimePercent=5 -XX:G1ReservePercent=20 -XX:InitiatingHeapOccupancyPercent=15 -XX:MaxTenuringThreshold=1 -XX:SurvivorRatio=32 -XX:+UseCompactObjectHeaders -jar server.jar --nogui
```

- Keep `-Xms` and `-Xmx` equal for this example. Paper's guidance suggests at least 6–10 GB and leaving about 1000–1500 MB outside `Xmx` for the system and other processes. Allocate according to the actual machine and workload, as increasing heap size eventually yields diminishing returns.
- The example omits two informational `-D` system properties from the official list. The current list does not contain `MaxGCPauseMillis` or `ParallelRefProcEnabled` and includes `UseCompactObjectHeaders`; the original 2018 post contained the first two flags.
- GC logging provides useful evidence for later analysis. The documentation describes it as having no performance impact in its recommended setup:

```text
-Xlog:gc*:logs/gc.log:time,uptime:filecount=5,filesize=1M
```

- Transparent huge pages: Paper's documentation describes this option as controversial and suggests it only for advanced users who cannot configure HugeTLBFS, with `AlwaysPreTouch` enabled. It does not provide Minecraft-specific measurements of the effect.

### Community benchmarks and third-party measurements

- [Minecraft-Performance-Flags-Benchmarks](https://github.com/brucethemoose/Minecraft-Performance-Flags-Benchmarks) tests individual flags for regressions. Its results indicate that flags can reduce some stuttering, with limited TPS gains and somewhat higher CPU and memory use. Profiling the actual lag source remains important. Its server G1 configuration uses `MaxGCPauseMillis=130`, allowing longer pauses on the server; the 37 ms configuration is for clients. The repository suggests ZGC for large-heap, multicore Java 17 servers and reports lower throughput with Shenandoah in its tests.
- A [third-party JVM comparison](https://developer.aliyun.com/article/1079907) used a 4-core, 8 GB VM running Java 17 and a Fabric 1.18.1 modpack. Chunky generated 4,225 chunks within a radius of 500; each JVM was tested once.

| JVM | Generation time |
| --- | --- |
| Azul Zing | 8 min 51 sec |
| OpenJDK | 8 min 59 sec |
| Temurin | 9 min 15 sec |
| Azul Zulu | 9 min 17 sec |
| IBM Semeru | 11 min 20 sec |

Under the same conditions, switching OpenJDK to ZGC increased the time to 10 min 45 sec. Enabling ReadyNow on Zing increased the time from 8 min 51 sec to 9 min 21 sec. Enabling transparent huge pages after adjusting promotion settings resulted in 8 min 52 sec.

The test was a single run per configuration in a 2022 Java 17 environment, with other programs running on the host. Commercial use of Zing requires a paid license. The optimization guide also reports that alternative JVMs such as OpenJ9 are unsupported by Paper and have known issues. Interpret these results within that test environment.

### Acceptance criteria

- **Change one group of settings at a time.** Record the configuration file, key, original value, and new value.
- **Repeat the scenarios.** Include idle startup, multiple players joining, exploration, farm operation, map rendering, database backups, and restarts where applicable.
- **Record the metrics.** Average and peak MSPT, heap occupancy, GC pauses, and available system memory.
- **Retain a change only if it helps.** The target metrics should improve consistently while farm output, terrain arrival time, and memory use remain acceptable. If a change shows no benefit during peak activity, roll it back and continue investigating entities, chunk workloads, and plugin tasks.

Use a log like this for each round:

| File | Setting | Previous value | New value | Test metric | Result |
| --- | --- | --- | --- | --- | --- |
|  |  |  |  |  |  |

## Conclusion

The tuning sequence is fixed: identify the lag scenario and establish a baseline, then adjust settings file by file, changing only one setting at a time, and restart to retest the same scenario. Chunk generation, loading, and transmission interact and need to be diagnosed separately. Changes to entities and spawning also require testing the gameplay experience. JVM flags come after plugins, maps, and configuration; on modern Java, the default flags are often sufficient. Roll back changes that fail to meet the acceptance criteria.
