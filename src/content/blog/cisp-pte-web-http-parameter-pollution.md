---
slug: cisp-pte-web-http-parameter-pollution
format: essay
lang: zh-CN
author: Zoran
maturity: growing
draft: false
publication: approved
title: 信息收集与 HTTP 参数污染分析
description: 从一份重复披露 PHP 版本的响应出发，核对 RDAP 登记信息、CDN 缓存与 HTTP 消息边界，再用 JavaScript 验证同名参数在取值和对象转换时的差异。
date: 2022-05-29
tags:
  - CISP-PTE
  - Web 安全
  - 信息收集
  - HTTP
  - HPP
updated: 2026-12-30
translationKey: blog-78dbf955b6f9
---

一份 HTTP 响应把 PHP 版本写了两遍。删掉 `X-Powered-By`，另一行仍然能读到完整的版本号。

看响应时，把客户端实际收到的信息和部署记录对起来。查参数时也一样，页面显示的值、日志记下的值和业务用到的值，需要分别核对。

---

## 0x01 信息收集与资产归属

先把这份响应的首部展开。

```http
HTTP/1.1 200 OK
Date: Thu, 10 Feb 2022 13:04:45 GMT
Server: Apache/2.4.10 (Win32) OpenSSL/1.0.1h PHP/5.4.31
X-Powered-By: PHP/5.4.31
Content-Type: text/html;charset=utf-8
Content-Length: 35423
```

另一处就在 `Server` 末尾，紧跟着 OpenSSL 版本号。只查 `X-Powered-By`，会漏掉这一行。

把响应中的 `Date` 和 [PHP 历史版本支持周期](https://www.php.net/eol.php) 对起来，这个 PHP 版本在响应所标注的日期就已经停更。响应头记录的是客户端读到的标识。实际运行环境和补丁状态要查部署记录。

### 主动收集与被动收集

我把**响应生成时间、实际观察时间和观察位置**分开记录。`Date` 是发送方给出的消息生成时间。缓存可以在稍后重用这份响应，客户端何时收到它还要对照本地记录。[RFC 9110 §6.6.1](https://www.rfc-editor.org/rfc/rfc9110.html#section-6.6.1)

查阅留存的 DNS 记录、公开登记信息和历史索引，属于**被动收集**。维护方直接请求自有服务，记录当次返回，属于**主动收集**。历史记录要看采集日期。直接请求也要记观察位置，从客户端拿到的可能是缓存节点上的副本。

几种来源各能回答资产清单里的一部分问题。

| 信息来源 | 能回答的问题 | 仍需另行确认 |
| --- | --- | --- |
| RDAP、WHOIS 与网站备案 | 注册商、登记时间、备案主办单位等公开信息 | 具体业务由哪个团队维护 |
| DNS 区域配置 | 域名指向的别名或目标地址 | 该解析记录当前是否仍在承接业务 |
| 搜索引擎、网络空间搜索引擎 | 某一历史时间点收录的页面或服务画像 | 采集日期、当前存活状态与资产归属 |
| 证书与部署清单 | 证书覆盖的域名范围、实际部署的服务列表 | 哪一个入口正在使用哪一张证书 |

### 域名注册数据与 RDAP

2025 年 1 月 28 日起，RDAP 成为通用顶级域名（gTLD）注册数据的权威查询来源。部分后缀仍提供 WHOIS，国家和地区顶级域名（ccTLD）按各注册局的政策查询。[ICANN 对 RDAP 与 WHOIS 的说明](https://www.icann.org/en/contracted-parties/registry-operators/resources/registration-data-access-protocol)

RDAP 能把登记事件和主体角色拆成结构化字段。注册商、注册人和备案主办单位应分别记录，备案信息从备案查询核对。公开登记中因隐私保护而缺失的注册人信息，可以回内部台账补齐。业务负责人也以内部维护记录为准。

### 子域名的生命周期

有时 DNS 里还留着一个子域名，业务清单却找不到应用。可能是下线后留下了记录，也可能是服务仍在运行，维护人没有登记。

把 DNS 配置、发布记录和业务负责人放在一起核对。
- **已停用的子域名**：确认无残余客户端依赖后再执行清理。
- **仍有流量的子域名**：及时补齐维护人、服务用途和下次复核日期。

> 移动端要额外核对旧版本 App。服务端改完入口后，未升级的客户端可能还在使用旧地址。

---

## 0x02 CDN、源站与共享地址

CDN 边缘节点可以从缓存直接返回完整页面。这样的请求可能只出现在边缘日志里。

```text
浏览器 ──→ CDN 边缘节点 ──→ 反向代理 ──→ Web 应用
             │
             └── 缓存命中时，可直接返回已有响应
```

源站改完配置，客户端仍看到旧版 PHP 标识时，先看响应里的缓存信息。

`Age` 以秒计，表示缓存估算的响应年龄，从源站生成或成功验证响应时算起。估算值也包含传输和各级缓存中的时间。[RFC 9111 §5.1](https://www.rfc-editor.org/rfc/rfc9111.html#section-5.1)

如果缓存层提供 `Cache-Status`，可以进一步区分直接命中和重新验证。下面是两条独立样例。[RFC 9211 缓存状态示例](https://www.rfc-editor.org/rfc/rfc9211.html#section-3)

```http
Cache-Status: ExampleCache; hit
```

```http
Cache-Status: ExampleCache; fwd=stale; fwd-status=304
```

第一条是缓存直接命中，第二条是缓存过期后向上游重新验证，得到 `304 Not Modified`。浏览器在两种情况下都可能收到带正文的 `200 OK`。第二种还可以查上游的 `304`，看新返回的首部怎样更新缓存里的字段。[RFC 9111 §4.3.4](https://www.rfc-editor.org/rfc/rfc9111.html#section-4.3.4)

### DNS 别名、证书覆盖范围与邮件中继

CNAME 记录的是域名之间的别名关系。接入 CDN 后，不同地区可能解析到不同的边缘 IP。历史地址也可能已经重新分配。资产表里给地址注明采集时间和当时的用途。[DNS 的 CNAME 记录](https://www.rfc-editor.org/rfc/rfc1035.html#section-3.3.1)

证书和邮件头也各有对应的核对项。
- **TLS 证书**：单张证书可同时覆盖多个域名，通配符证书更无法证明其覆盖下的某个子域名已经上线。
- **邮件中继**：邮件头里的 [Received 字段](https://www.rfc-editor.org/rfc/rfc5321.html#section-4.4) 记录的是邮件流转的中继链路。即便邮件与官网共用同一域名，邮件服务与 Web 应用也完全可能托管在不同的服务商处。

架构要求业务流量经过 CDN 时，在源站的网络层或代理层限制直连，并在台账里记录例外入口和用途。DNS 指向和源站访问控制要分别验收。

### 共享主机与网段归属

多个站点可以共享同一个 IP。HTTP/1.1 的 `Host` 字段标明目标主机和可选端口，HTTP/2 和 HTTP/3 则使用 `:authority`。合并日志前，先核对「目标主机」这一列取自哪个字段。[RFC 9110 §7.2](https://www.rfc-editor.org/rfc/rfc9110.html#section-7.2)

共用入口的站点可能属于不同业务或租户。即使在同一台主机上，进程、文件和数据权限也可以分开。网段用 CIDR 前缀登记，例如 IPv4 的 `/24`。业务归属另查地址分配记录和租户清单。

---

## 0x03 端口、服务与网站指纹

读端口记录时，把端口号、服务名称和监听进程分别记下来。

| 常见 TCP 端口 | 约定用途 | 维护方核对重点 |
| --- | --- | --- |
| 80、443 | HTTP、HTTPS | 站点绑定、TLS 证书与请求转发链路 |
| 22、3389 | SSH、远程桌面 | 运维访问白名单及登录审计记录 |
| 25、587 | 邮件传输、邮件提交 | 邮件服务职责边界与发信认证策略 |
| 3306、5432 | MySQL、PostgreSQL | 数据库实例归属与允许访问的应用范围 |

对外的 443 连接可能终止在负载均衡器，应用进程未必监听 443。端口约定只提供线索，实际服务要对照监听进程和代理转发配置。[RFC 7605](https://www.rfc-editor.org/rfc/rfc7605.html)

本机监听清单说明进程有没有监听。授权范围内的探测记录说明从当时的位置能否连通。外部索引反映历史观察。三者对不上时，核对采集时间、网络位置、传输协议和防火墙策略。

### 系统、中间件与 CMS 的版本标识

把开头响应的 `Server` 字段拆开，可以读到四个组件标识。

```text
Apache/2.4.10   Web 服务器标识
(Win32)         构建平台标识
OpenSSL/1.0.1h  TLS 组件标识
PHP/5.4.31      语言运行时标识
```

这行有 Web 服务器、运行环境和语言组件的标识。CMS 和插件要从部署记录或应用本身另行确认。

核对历史漏洞时，把公告里的组件、版本区间和触发条件与补丁记录对起来。发行版可能把修复移植到旧分支，版本号维持原样。响应首部的显示也应另行验收。

### WAF 与错误页面

WAF、反向代理和应用都可能返回 `403 Forbidden`。各层透传并记录同一个请求 ID 后，就能用边缘拦截日志和应用访问日志定位返回响应的位置。

`404 Not Found` 也要单独验收。正常页面关闭调试后，异常分支仍可能用默认模板，返回版本号、内部路径或调用栈。

---

## 0x04 网站之外的公开信息

除了动态接口的首部，再从发布产物里检查这些位置。

| 暴露位置 | 检查重点 | 处置方式 |
| --- | --- | --- |
| 公开目录与静态文件 | 备份包、日志、配置副本是否误入发布目录 | 从构建产物中排除，将敏感文件移出公开路径 |
| HTML 与前端脚本 | 源码注释、调试输出中是否残留内部接口或测试数据 | 以浏览器实际拿到的最终产物为准进行审查 |
| GitHub 等代码仓库 | 历史提交记录中是否曾泄露至今有效的凭据 | 立即撤销、轮换凭据，并审计泄露期间的使用日志 |
| App 安装包 | 客户端是否硬编码了应由服务端保管的密钥或凭据 | 将鉴权与密钥收归服务端，并评估旧版本影响面 |

> 删掉仓库里的代码，只改变后续检出的内容。已经泄露的凭据要撤销或轮换。已分发到用户设备的旧版 App 也要纳入核对。

### 版本信息的验收标准

`Server` 只保留必要的产品信息。回到开头那份响应，验收时分别记录信息披露和运行组件的补丁状态。[RFC 9110 §10.2.4](https://www.rfc-editor.org/rfc/rfc9110.html#section-10.2.4)

- **信息披露**：以客户端实际收到的完整响应为准，核对 `Server` 与 `X-Powered-By` 两个字段是否仍暴露具体版本号。
- **组件安全**：以对应环境的部署记录与补丁状态为准，核实底层组件是否真正受已知漏洞影响。

---

## 0x05 Burp Suite 中的报文视图与协议边界

抓包工具里的文本是给人读的。核对协议边界时，要再看实际协议和字段。

Burp Suite 可以把 HTTP/2 请求展示成类似 HTTP/1 的文本，线上传输仍使用二进制帧。我通常先核对 `HTTP history` 的协议列，再在 `Inspector` 里看伪首部。[Burp Suite 的 HTTP/2 消息视图](https://portswigger.net/burp/documentation/desktop/http2)

### HTTP/1.1 的空行与正文长度

把开头响应里的不可见字符展开，就能看见首部在什么位置结束。

```text
Content-Type: text/html;charset=utf-8\r\n
Content-Length: 35423\r\n
\r\n
```

`CR`（`\r`）是回车，`LF`（`\n`）是换行。`Content-Length` 行末的 `CRLF` 结束这个字段，后面的空行 `\r\n` 结束首部。这条 `200 OK` 如果对应普通 `GET`，且没有传输编码，正文就是 35423 字节。

如果请求是 `HEAD`，`Content-Length` 仍可说明对应 `GET` 的正文大小，但空行就结束了整条响应，实际正文字节数是 **0**。[RFC 9112 §6.3](https://www.rfc-editor.org/rfc/rfc9112.html#section-6.3)

回车或换行进入响应字段值时，会破坏原有的首部边界，这就是 CRLF 注入要检查的地方。用框架的响应头接口拒绝非法控制字符，错误响应和重定向也走同样的校验。

### HTTP/2 与 HTTP/3 的流边界

2022 年 6 月发布的 HTTP 标准分别描述通用语义、缓存和各版本的传输格式。各版本判断消息结束的方法不同。

| 协议版本 | 常见传输层 | 普通响应的结束判定方式 |
| --- | --- | --- |
| HTTP/1.1 | TCP | 结合请求方法、状态码及报文长度规则综合判断 |
| HTTP/2 | TCP 上的多路复用流 | 对应流上收到带有 `END_STREAM` 标记的帧 |
| HTTP/3 | 基于 UDP 的 QUIC | 对应 QUIC 流的响应发送方向正常关闭 |

带正文的 HTTP/2 和 HTTP/3 消息通过流边界判断结束。如果还声明了 `Content-Length`，它必须与承载该正文的 `DATA` 帧内容长度之和一致。[RFC 9113 §8.1](https://www.rfc-editor.org/rfc/rfc9113.html#section-8.1)和 [RFC 9114 §4.1](https://www.rfc-editor.org/rfc/rfc9114.html#section-4.1)

同一个站点可以在 `TCP 443` 提供 HTTP/2，在 `UDP 443` 提供 HTTP/3。浏览器到边缘走 HTTP/3，边缘回源走 HTTP/1.1，两处日志自然会记下不同的协议。

排查 HTTP 请求走私风险时，先核对每一跳使用的协议，以及代理和后端怎样判断消息结束。边界有歧义的报文应在转发前拒绝。

---

## 0x06 同名参数的三种回显

这条 HTTP/1.1 请求的查询字符串里有两个 `q`。

```http
GET /search?q=usa&q=china HTTP/1.1
Host: google.com
```

2020 年 12 月的记录里，三个搜索框对依次传入的 `usa` 和 `china` 给出了不同回显。

| 搜索引擎 | 地址栏查询参数 | 结果页搜索框回显 |
| --- | --- | --- |
| Google | `q=usa&q=china` | `usa china` |
| 百度 | `wd=usa&wd=china` | `usa` |
| Yahoo 香港 | `p=usa&p=china` | `china` |

![Google 的历史搜索截图，搜索框里回显 usa china。](https://e5d9f02.webp.fi/studio/v1/8d222191-a3b4-4414-9bfe-a8a9660f020b.jpg)

*Google 的历史搜索截图，搜索框里回显 usa china。*

![百度的历史搜索截图，搜索框里回显 usa。](https://e5d9f02.webp.fi/studio/v1/d47a9cb8-fcc3-4921-9bab-44e978d5d045.jpg)

*百度的历史搜索截图，搜索框里回显 usa。*

![Yahoo 香港的历史搜索截图，搜索框里回显 china。](https://e5d9f02.webp.fi/studio/v1/49faccf9-c05a-453a-beb6-48bf8b2f3a08.jpg)

*Yahoo 香港的历史搜索截图，搜索框里回显 china。*

百度的搜索框里只有 `usa`。有可能是解析器只留下首值，也可能是它保留了两项，回填搜索框时才取第一项。这两种处理会得到同一个页面。

---

## 0x07 解析与取值

这条请求的路径是 `/search`，查询字符串是 `q=usa&q=china`。查询字符串的规范定义了语法，重复键怎么处理由解析库和业务代码决定。[HTTP/1.1 对请求目标的定义](https://www.rfc-editor.org/rfc/rfc9112.html#section-3.2.1)和 [RFC 3986](https://www.rfc-editor.org/rfc/rfc3986.html#section-3.4)

用同一个 `URLSearchParams` 实例，分别取首值、整组值和转成对象后的值。

```javascript
const params = new URLSearchParams('q=usa&q=china')

console.log(params.get('q'))
console.log(JSON.stringify(params.getAll('q')))
console.log(Object.fromEntries(params).q)
console.log(params.toString())
```

```text
usa
["usa","china"]
china
q=usa&q=china
```

`get()` 取第一个匹配值，`getAll()` 按顺序保留全部值。第三行转成普通对象，后写的 `china` 覆盖了 `usa`。第四行把原来的参数列表序列化，两项都还在。[URL 标准](https://url.spec.whatwg.org/#dom-urlsearchparams-get)和 [ECMAScript 对 Object.fromEntries 的定义](https://tc39.es/ecma262/multipage/fundamental-objects.html#sec-object.fromentries)

> 如果审计日志用 `params.get('q')`，业务控制器用 `Object.fromEntries(params)` 转成对象，日志会记下 `usa`，业务用到的是 `china`。两处用的是同一份参数列表。

前面的截图能确认搜索框显示了什么。用哪个词检索，还要查服务端记录。

---

## 0x08 参数的作用域与来源

同名字段还要看作用范围。比如下面这行请求头。

```http
Accept-Language: zh-CN,zh;q=0.8,en-US;q=0.5,en;q=0.3
```

这里的三个 `q` 分别修饰逗号隔开的语言条目。`zh` 权重为 `0.8`，`en-US` 为 `0.5`，`en` 为 `0.3`。`zh-CN` 没有显式权重，默认取 `1`。查询字符串里的两个 `q` 则位于同一个参数列表中。[RFC 9110 §12.4.2](https://www.rfc-editor.org/rfc/rfc9110.html#section-12.4.2)

表单请求还要分开看查询字符串和正文。

```http
POST /do HTTP/1.1
Host: e.firefoxchina.cn
Content-Type: application/x-www-form-urlencoded; charset=UTF-8
Content-Length: 38

checkweatherdata=yes&citycode=CHXX0008
```

天气查询的表单正文在空行之后，共 38 字节。`citycode` 来自正文，请求目标 `/do` 没有查询字符串。

如果接口约定 `citycode` 只从表单正文读取，就保留查询参数和表单字段的来源，遇到来源冲突时拒绝处理。两组数据一旦合并成不带来源的单值字典，后续校验就无法区分值来自哪里。

---

## 0x09 HTTP 参数污染的安全影响

HTTP 参数污染的风险出现在校验和业务执行采用了不同的取值结果时。

以对象级访问控制为例，逐步记录从请求解析、鉴权到实际读取使用的对象编号。

| 处理阶段 | 需核实的关键值 |
| --- | --- |
| 请求解析 | 原始参数的来源位置、出现次数及排列顺序 |
| 权限判断 | 实际送入鉴权逻辑的对象编号 |
| 数据读取 | 实际拼入查询语句或存储接口的对象编号 |
| 响应生成 | 最终返回给客户端的数据归属于哪一个对象 |

比如鉴权拿到的是对象 `A`，数据层读取的是对象 `B`。前面的放行只适用于 `A`，读取 `B` 需要有自己的权限依据。

报告里分别记录观察到的解析差异和响应里实际返回的数据。

- **解析不一致**：已有明确证据表明，鉴权与数据读取两处使用了不同的对象编号。
- **越权读取**：在解析不一致的基础上，进一步证实当前用户无权访问 `B`，且响应正文确实返回了 `B` 的受限数据。

如果数据层拦下了对 `B` 的读取，就记录解析不一致和拦截结果。是否有数据泄露，要检查响应正文。

---

## 0x0A 修复与回归验证

先取首值再校验，会错过重复字段。对照下面两组输入。

```text
q=usa
q=usa&q=china
```

先调用 `get('q')` 时，两组输入都会得到 `usa`。之后的非空检查看不到第二组里多出的值。

如果接口只收一个非空的 `q`，先检查完整列表中出现的次数，再取出那个值。

```javascript
function readSearchTerm(params) {
  const values = params.getAll('q')
  if (values.length !== 1 || values[0].trim() === '') {
    throw new TypeError('Expected one non-empty search term')
  }
  return values[0]
}
```

`q=usa&q=usa` 也会被拒绝，因为它出现了两次。业务允许多选时则保留数组，逐项校验。

对需要鉴权的参数，解析和校验后，把同一个对象编号传给鉴权和数据读取。两处共用这个值，避免各自从请求里重新取值。

八组回归样例覆盖了缺失、空值、重复同值、重复异值、纯空白和带空格的合法输入。

```javascript
const cases = [
  ['q=usa', 'usa'],
  ['', null],
  ['q=', null],
  ['q=usa&q=usa', null],
  ['q=usa&q=china', null],
  ['q=china&q=usa', null],
  ['q=+++', null],
  ['q=usa+china', 'usa china']
]

for (const [query, expected] of cases) {
  let result
  try {
    result = readSearchTerm(new URLSearchParams(query))
  } catch (error) {
    if (!(error instanceof TypeError)) throw error
    result = null
  }
  if (result !== expected) throw new Error(query)
}
console.log(cases.length + ' cases passed')
```

```text
8 cases passed
```

几组容易混淆的输入可以放在一起看。
- **第 4 组（`q=usa&q=usa`）**：专门用于拦截「先去重、再计数」的错误实现。
- **第 5、6 组**：互换参数顺序，验证校验结论与排列次序无关。
- **第 8 组（`q=usa+china`）**：再次呼应了前文 Google 搜索框里的 `usa china`。按照 [表单编码的解析规则](https://url.spec.whatwg.org/#urlencoded-parsing)，`+` 会在解析阶段还原为空格，此时两个词从一开始就属于同一个合法参数值。

两个独立参数合起来，也能显示成 `usa china`。最后回到请求，确认参数出现了几次、来自哪里。
