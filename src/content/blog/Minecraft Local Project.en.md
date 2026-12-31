---
author: Zoran
title: Minecraft Local Server Deployment Tutorial
date: 2025-12-23
description: Host a Minecraft Java Edition server locally with Ubuntu, Paper and MCSManager, using FRP and a public VPS for multiplayer access.
tags:
  - Technology
ShowToc: true
TocOpen: true
ShowWordCount: true
ShowReadingTime: true
ShowBreadCrumbs: true
ShowShareButtons: true
lang: en
translationKey: minecraft-local-project
slug: minecraft-local-project-en
updated: 2026-12-31
---

Renting a powerful VPS to host Minecraft makes little sense when a capable computer is already available at home. On a connection without a public IPv4 address, a practical alternative is to run the game locally and use a small public VPS to relay incoming connections.

This setup is intended for a small Minecraft Java Edition server shared among friends. An Ubuntu virtual machine runs Paper and MCSManager, while the VPS provides a public entry point. The original deployment in December 2025 used NPS. This December 2026 revision replaces it with FRP. Screenshots document the original setup; the updated configuration follows current official documentation and has not been fully retested in the original environment.

## 01 Network layout

The connection path is straightforward:

```text
Players → Public VPS (frps:25565/TCP)
                  ↕ FRP tunnel
           Home network (frpc)
                  ↓
           Ubuntu VM / Paper:25565
```

World generation, entity processing and saves all take place locally. The VPS handles public connectivity rather than running the game itself. This avoids paying for unnecessary cloud CPU and memory, but the VPS route, traffic allowance and home broadband upload speed still matter. A home connection with a usable public address may instead support direct port forwarding, without the additional VPS hop.

## 02 Ubuntu virtual machine and networking

Create an Ubuntu Server 24.04 LTS virtual machine in VMware Workstation. For a small server, 4 vCPUs, 6–8 GB of RAM and SSD storage are reasonable starting points, subject to the host's available resources, player count and plugin load.

![Ubuntu virtual machine in VMware, from the 2025 deployment](https://e5d9f02.webp.fi/image-20251223184012710.png)

Bridged networking lets the VM obtain an address as a separate device on the LAN. Reserve its DHCP address on the router so that it stays predictable after a reboot. Bridging through a wired adapter makes troubleshooting easier, although FRP itself only requires outbound internet connectivity and does not depend on bridged mode.

![Bridged network settings from the original deployment](https://e5d9f02.webp.fi/image-20251223184828438.png)

![Diagram of bridged networking](https://e5d9f02.webp.fi/image-20251223210655233.png)

Check the VM's addresses and default route:

```bash
ip -br addr
ip route
```

## 03 Java and MCSManager

Choose Java according to the Paper version rather than assuming that JDK 21 works for every release. Paper's official recommendations at the time of this revision are:

| Paper version | Recommended Java |
| --- | --- |
| 1.17–1.19 | 17 |
| 1.20–1.21.11 | 21 |
| 26.1 and newer | 25 |

For example, a Paper 1.21 server can use JDK 21 on Ubuntu 24.04:

```bash
sudo apt update
sudo apt install openjdk-21-jdk
java -version
```

For a release requiring Java 25, follow the [Paper documentation](https://docs.papermc.io/paper/getting-started/) and check which Java executable the game instance actually uses, not just the version reported in the shell.

![Java version check from the original deployment](https://e5d9f02.webp.fi/image-20251223192206195.png)

MCSManager provides process management, a web console and file management. Follow the [official Linux installation instructions](https://docs.mcsmanager.com/), using the official release package or reviewing the official installer before running it. For an installation using systemd, check both services:

```bash
sudo systemctl status mcsm-daemon.service mcsm-web.service
```

On a trusted LAN, open the VM's address on port 23333 and set up a strong, unique administrator password. The default web panel and daemon ports are 23333 and 24444 respectively. Neither should be exposed to the internet. Restrict daemon connectivity to necessary hosts and use a private management network for remote administration.

![MCSManager's web panel in the original version](https://e5d9f02.webp.fi/image-20251223190902081.png)

## 04 Create the Minecraft instance

Create a Java game instance in MCSManager and download the required JAR from the [official Paper downloads page](https://papermc.io/downloads/paper). Choose compatible versions of the client, server and plugins. The original hard-coded download link for Paper 1.20.4 is no longer the default.

![Creating an instance in MCSManager](https://e5d9f02.webp.fi/image-20251223203352299.png)

Upload the JAR to the instance's working directory. The example below assumes it has been renamed to `paper.jar`.

```bash
java -Xms2G -Xmx4G -jar paper.jar --nogui
```

The 4 GB figure is an example JVM heap limit, not the VM's total memory requirement. Leave room for Ubuntu, the panel and Java's other memory overhead.

![Uploading a server JAR](https://e5d9f02.webp.fi/image-20251223203548710.png)

The first launch creates `eula.txt`. Read the [Minecraft EULA](https://www.minecraft.net/eula) and, if you agree, change `eula=false` to `eula=true` in that file before restarting the instance.

![EULA prompt on the first launch](https://e5d9f02.webp.fi/image-20251223203805442.png)

For a private server shared with friends, retain these settings in `server.properties`:

```properties
server-ip=
server-port=25565
online-mode=true
white-list=true
enable-rcon=false
```

Add permitted players using `whitelist add PLAYER_NAME` in the console. Once the server reports Done, join it from a Minecraft client on the same LAN using the VM's address. There is no need for the VPS at this stage.

## 05 Public access with FRP

The original setup used ehang-io/nps v0.26.10, whose release history is dated, and specified a 32-bit x86 client archive. FRP is the recommended replacement for new deployments in this guide. The underlying design remains the same: forward a public TCP connection to the local game server.

Download the matching frps and frpc release from [FRP's official releases](https://github.com/fatedier/frp/releases), selecting the appropriate architecture for each machine (check with `uname -m`). Run frps on the VPS and frpc on the Ubuntu VM.

Example `frps.toml` on the VPS:

```toml
bindPort = 7000
auth.method = "token"
auth.token = "REPLACE_WITH_RANDOM_SECRET"
transport.tls.force = true
allowPorts = [{ single = 25565 }]
```

Example `frpc.toml` on the Ubuntu VM:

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

Replace the example domain and use the same long random token at both ends. Restrict access to the configuration files to the service account. If frpc runs on a different machine from Paper, set localIP to the game server's LAN address. TLS protects tunnel transport; use trusted certificates as described in the official documentation if strict server identity verification is required.

For this setup, the VPS security group and host firewall need to permit TCP 7000 for the tunnel (restrict its source where practical) and TCP 25565 for the game. The old NPS ports 80, 443, 8080 and 8024 are unnecessary here, and the MCSManager administration ports should remain private. Keep any legitimate rules required for existing SSH administration.

From the respective FRP extraction directories, start the two processes:

```bash
# VPS
./frps -c ./frps.toml
# Ubuntu VM
./frpc -c ./frpc.toml
```

Once the proxy registers successfully, follow the official documentation to configure systemd startup instead of relying on an open terminal. The host computer must also stay powered on and avoid sleeping while the server is in use.

## 06 External testing and ongoing maintenance

From a network outside the home LAN, join the VPS's public address in Minecraft (include the port when using a non-default one). A DNS A record can point a dedicated hostname to the VPS. With Cloudflare DNS, ordinary Minecraft TCP connections require a DNS-only record rather than the standard HTTP proxy.

If a player cannot connect, check in this order: whether Paper accepts LAN connections, whether the FRP proxy is online, whether the VPS firewall and cloud security group permit the public port, and whether DNS resolves to the correct VPS.

The original deployment successfully connected through Minecraft's multiplayer screen:

![Multiplayer connection in the original 2025 setup](https://e5d9f02.webp.fi/image-20251223204230564.png)

Bandwidth cannot be translated into a fixed number of players. Chunk loading, players exploring in different directions, plugins and latency all affect the experience. The original estimate of two or three players on 1 Mbps is only a rough observation, not a capacity guarantee. When lag occurs, distinguish network latency from server-side TPS and MSPT before adjusting view distance, simulation distance or the network path. Back up worlds, configuration files and plugins with the server stopped; keep a rollback copy before upgrades.

## References

- [Paper: Getting started](https://docs.papermc.io/paper/getting-started/)
- [MCSManager documentation](https://docs.mcsmanager.com/)
- [FRP documentation: TCP/UDP forwarding](https://gofrp.org/en/docs/features/tcp-udp/)
- [FRP releases](https://github.com/fatedier/frp/releases)
- [Minecraft EULA](https://www.minecraft.net/eula)
- [Original NPS project releases](https://github.com/ehang-io/nps/releases) (historical reference)
