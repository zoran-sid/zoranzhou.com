---
author: Zoran
title: Minecraft 本地服务器部署教程
date: 2025-12-23
description: 利用本地 Ubuntu 虚拟机运行 Paper 与 MCSManager，以公网 VPS 和 FRP 实现 Minecraft Java 版联机。
tags:
  - Technology
ShowToc: true
TocOpen: true
ShowWordCount: true
ShowReadingTime: true
ShowBreadCrumbs: true
ShowShareButtons: true
lang: zh-CN
translationKey: minecraft-local-project
updated: 2026-12-31
---

家里有一台性能不错的电脑，却还要为 Minecraft 联机租一台高配置 VPS，多少有些浪费。尤其是在家庭宽带没有公网 IPv4 的情况下，比较实用的做法是让本地电脑负责运行游戏，VPS 只负责转发连接。

这套方案适用于 Minecraft Java 版的小型朋友服：Ubuntu 虚拟机运行 Paper 和 MCSManager，公网 VPS 作为联机入口。原文于 2025 年 12 月使用 NPS 完成部署；2026 年 12 月修订时，内网穿透部分改为 FRP。旧截图仍然保留作参考，新的配置示例以官方文档为准，尚未在原环境重新完整测试。

## 01 网络拓扑

通信路径很简单：

```text
玩家 → 公网 VPS (frps:25565/TCP)
              ↕ FRP 隧道
       家庭网络 (frpc)
              ↓
       Ubuntu VM / Paper:25565
```

游戏的世界生成、实体运算和存档都发生在本地。VPS 负责公网接入，不运行 Minecraft 服务端。这样不需要为了 CPU 和内存购买高配置云服务器，但仍需要考虑 VPS 的线路、流量及家庭宽带的上行速度。如果家中已经有可用公网地址，也可以评估直接端口映射，不必额外绕行 VPS。

## 02 Ubuntu 虚拟机与网络

以 VMware Workstation 为例，创建 Ubuntu Server 24.04 LTS 虚拟机。小型服务器可先从 4 vCPU、6–8 GB 内存和 SSD 开始，实际分配取决于宿主机剩余资源、玩家数量和插件负载。

![VMware 中的 Ubuntu 虚拟机（2025 年部署截图）](https://e5d9f02.webp.fi/image-20251223184012710.png)

网卡使用桥接模式（Bridged），虚拟机便可以作为局域网中的独立主机获取地址。建议在路由器上为虚拟机做 DHCP 地址保留，避免重启后 IP 改变。桥接到有线网卡通常更容易排查问题，但 FRP 本身只需要虚拟机能够主动访问公网，并不要求桥接。

![原部署的桥接网络设置](https://e5d9f02.webp.fi/image-20251223184828438.png)

![桥接网络示意](https://e5d9f02.webp.fi/image-20251223210655233.png)

先在 Ubuntu 中确认网络地址和默认路由：

```bash
ip -br addr
ip route
```

## 03 Java 与 MCSManager

Java 版本取决于所选 Paper 版本，不建议直接照搬旧教程中的 JDK 21。Paper 官方截至本次修订给出的推荐版本如下：

| Paper 版本 | 推荐 Java |
| --- | --- |
| 1.17–1.19 | 17 |
| 1.20–1.21.11 | 21 |
| 26.1 及以上 | 25 |

例如，选择 1.21 系列时，在 Ubuntu 24.04 上可以安装 JDK 21：

```bash
sudo apt update
sudo apt install openjdk-21-jdk
java -version
```

若选择需要 Java 25 的版本，请按 [Paper 文档](https://docs.papermc.io/paper/getting-started/) 安装对应 JDK，并核对实际运行实例所使用的 Java 路径，而不只是终端中显示的版本。

![原部署中的 Java 版本检查](https://e5d9f02.webp.fi/image-20251223192206195.png)

MCSManager 用于管理服务端进程、控制台和文件。按 [官方 Linux 安装说明](https://docs.mcsmanager.com/) 安装，优先使用官方发布包或先阅读官方安装脚本，再执行。采用 systemd 安装方式时，可通过以下命令确认服务状态：

```bash
sudo systemctl status mcsm-daemon.service mcsm-web.service
```

在受信任的局域网中打开 `http://虚拟机IP:23333` 完成初始化，设置独立强密码。Web 面板默认端口为 23333，Daemon 默认端口为 24444；不要将两者映射到公网，节点通信仅允许必要的主机访问。需要远程管理时使用私有管理网络。

![MCSManager 控制面板（旧版界面）](https://e5d9f02.webp.fi/image-20251223190902081.png)

## 04 创建 Minecraft 实例

进入 MCSManager，新建 Java 游戏实例，再从 [Paper 官方下载页](https://papermc.io/downloads/paper) 下载所需版本的 JAR。客户端、服务端与插件应选择彼此兼容的版本；不再固定使用原文的 Paper 1.20.4 构建下载链接。

![MCSManager 中创建实例](https://e5d9f02.webp.fi/image-20251223203352299.png)

将文件上传到实例的工作目录，示例中统一命名为 `paper.jar`。启动命令：

```bash
java -Xms2G -Xmx4G -jar paper.jar --nogui
```

这里的 4 GB 是 JVM 堆上限示例，不是虚拟机总内存，应为 Ubuntu、面板和 Java 的其他开销留出余量。

![上传服务端 JAR](https://e5d9f02.webp.fi/image-20251223203548710.png)

首次启动会生成 `eula.txt`。阅读并同意 [Minecraft EULA](https://www.minecraft.net/eula) 后，才把该文件中的 `eula=false` 改为 `eula=true`，再启动实例。

![首次启动的协议提示](https://e5d9f02.webp.fi/image-20251223203805442.png)

朋友服建议在 `server.properties` 中保留以下设置：

```properties
server-ip=
server-port=25565
online-mode=true
white-list=true
enable-rcon=false
```

用控制台的 `whitelist add 玩家名` 添加成员。等服务端出现 Done 提示后，先用同一局域网内的 Minecraft 客户端连接虚拟机地址，确认能正常进入世界。此时还不需要 VPS。

## 05 公网联机：FRP

原方案使用 ehang-io/nps v0.26.10，其发布记录已经较旧，原文还选用了 32 位 x86 客户端包。新部署改用仍有文档和版本维护的 FRP，保留原来的 TCP 转发架构。

从 [FRP 官方 Releases](https://github.com/fatedier/frp/releases) 下载服务端和客户端，选与各自主机架构匹配的同一版本（用 `uname -m` 查看架构）。VPS 运行 frps，Ubuntu 虚拟机运行 frpc。

VPS 上的 `frps.toml` 示例：

```toml
bindPort = 7000
auth.method = "token"
auth.token = "REPLACE_WITH_RANDOM_SECRET"
transport.tls.force = true
allowPorts = [{ single = 25565 }]
```

Ubuntu 虚拟机上的 `frpc.toml` 示例：

```toml
serverAddr = "vps.example.com"
serverPort = 7000
auth.method = "token"
auth.token = "REPLACE_WITH_RANDOM_SECRET"
transport.tls.enable = true

[[proxies]]
name = "minecraft"
type = "tcp"
localIP = "127.0.0.1"
localPort = 25565
remotePort = 25565
```

替换示例域名与 token，两个端点使用同一个随机长密钥，配置文件仅供运行账户读取。如果 frpc 与 Paper 不在同一台机器，将 localIP 改为 Paper 的内网 IP。TLS 保护 FRP 隧道传输；需要严格验证服务端身份时，还应按官方文档配置受信任证书。

VPS 的云安全组及系统防火墙只需为这套方案允许 TCP 7000（隧道连接，能限制来源时优先限制）及 TCP 25565（游戏入口）。不需要开放原 NPS 的 80、443、8080 或 8024，也不应公开 MCSManager 管理端口。不要因此关闭原有管理 SSH 所需的合法规则。

从各自的 FRP 解压目录运行：

```bash
# VPS
./frps -c ./frps.toml
# Ubuntu VM
./frpc -c ./frpc.toml
```

确认代理注册成功后，再按官方文档配置 systemd 开机启动，避免退出终端就中断联机。宿主机也应保持运行，避免休眠。

## 06 外网验证与日常维护

先用不在家庭局域网内的客户端连接 VPS 的公网地址（非默认端口时加上端口）。也可以为 VPS 公网 IP 设置专门的 DNS A 记录；如果使用 Cloudflare DNS，普通 Minecraft TCP 连接应使用仅 DNS（灰云）记录，而非标准 HTTP 代理。

出现连接失败时，按顺序检查：Paper 是否启动且内网可进入、FRP 是否在线、公网端口和云安全组是否放行、域名是否解析到正确的 VPS。

原部署最终从 Minecraft 多人游戏页面完成联机：

![2025 年原方案的联机结果](https://e5d9f02.webp.fi/image-20251223204230564.png)

带宽没有固定的玩家人数换算公式。区块加载、玩家分散探索、插件和延迟都会影响表现；原文的 1 Mbps 对应 2–3 人只能作为当时的粗略经验，不能用作容量保证。遇到卡顿时，先区分网络延迟与服务端 TPS/MSPT，再决定是调整视距、模拟距离，还是改善 VPS 线路和家庭上行。定期停服备份世界、配置与插件，升级前保留可回滚副本。

## 参考资料

- [Paper：Getting started](https://docs.papermc.io/paper/getting-started/)
- [MCSManager 官方文档](https://docs.mcsmanager.com/)
- [FRP 官方文档：TCP/UDP 转发](https://gofrp.org/en/docs/features/tcp-udp/)
- [FRP 官方发布页](https://github.com/fatedier/frp/releases)
- [Minecraft EULA](https://www.minecraft.net/eula)
- [NPS 原项目发布记录](https://github.com/ehang-io/nps/releases)（旧方案参考）
