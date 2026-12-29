---
slug: cisp-pte-web-http-parameter-pollution
format: essay
lang: zh-CN
author: Zoran
maturity: growing
draft: false
publication: approved
title: Web 安全基础（一）｜信息收集与 HTTP 参数污染分析
description: 从一份重复披露 PHP 版本号的 HTTP 响应出发，分析域名与应用归属、同名查询参数的解析差异，以及参数污染的影响判定和回归验证。
date: 2022-05-29
tags:
  - CISP-PTE
  - Web 安全
  - 信息收集
  - HTTP
  - HPP
---

一份 HTTP 响应里，PHP 的版本号出现了两次。如果把其中一个字段删掉，外面还能看到这个版本号吗？

## 0x01 信息收集与资产归属

先看一份 2022 年 2 月 10 日的响应，保留状态行和其中几个字段。

```http
HTTP/1.1 200 OK
Date: Thu, 10 Feb 2022 13:04:45 GMT
Server: Apache/2.4.10 (Win32) OpenSSL/1.0.1h PHP/5.4.31
X-Powered-By: PHP/5.4.31
Content-Type: text/html;charset=utf-8
Content-Length: 35423
```

假如整改要求是「不再向客户端暴露 PHP 版本」，只去掉 `X-Powered-By` 显然不够。再往上看一行，`Server` 的末尾也写着同一个版本号。

这两个字段足以确认一件事，客户端收到的响应里有明确的软件版本信息。但如果把结论写成「生产服务器运行 PHP 5.4.31，存在某个版本漏洞」，就多走了两步。首先要确认这份响应对应哪套环境，其次要核实部署版本、补丁状态和具体的受影响条件。

### 域名、解析记录与应用

以一个接入 CDN 的站点为例，资产清单里常常会出现三个不同的主体。域名由公司注册，用户连接的是 CDN 的边缘节点，应用由另一支团队维护。把其中任意一个主体当作另外两个，后面的判断就容易出错。

| 信息来源 | 可以确认的内容 | 还需要核对什么 |
| --- | --- | --- |
| 域名注册信息 | 公开的注册商、登记日期和名称服务器 | 业务归属与实际维护人 |
| DNS 记录 | 某一时刻的别名关系或解析地址 | 该地址对应边缘节点还是应用入口 |
| HTTP 响应 | 客户端实际收到的字段和正文 | 哪一层生成、追加或改写了字段 |
| 部署清单与配置 | 应用使用的组件、构建版本及配置 | 记录是否对应本次响应所在的环境和时间 |

这里尤其容易混淆的是子域名和服务器的关系。[DNS 的 CNAME 记录](https://www.rfc-editor.org/rfc/rfc1035.html#section-3.3.1)描述名称之间的别名关系。即便两个子域名最终解析到同一个地址，HTTP/1.1 仍可通过 [Host 字段](https://www.rfc-editor.org/rfc/rfc7230.html#section-5.4)区分请求的目标主机。两份响应来自同一地址，不能据此把它们归到同一个应用。

### 一条可验证的整改结论

回到开头的响应。[RFC 7231 对 Server 字段的建议](https://www.rfc-editor.org/rfc/rfc7231.html#section-7.4.2)是限制不必要的产品细节。在这个例子中，可以把两项验收分开。

- **信息披露**。以客户端收到的完整响应为准，核对两个字段是否仍然包含具体版本号。
- **组件安全**。以对应环境的部署记录和补丁状态为准，确认组件是否受影响。

即使第一项已经通过，第二项也需要单独验证。反过来，组件打过补丁，对外返回的版本字符串也可能没有变化。

## 0x02 同名参数的三种回显

响应里的两个字段写着同一个版本号。换到请求这一侧，情况恰好反过来，同一个名字可以带着两个不同的值。

```http
GET /search?q=usa&q=china HTTP/1.1
Host: google.com
```

上面是一份简化的搜索请求。同样是依次提交 `usa` 和 `china`，三家搜索引擎在 2020 年 12 月 18 日的结果页上有三种不同的回显。

| 搜索引擎 | 地址栏中的查询参数 | 结果页搜索框 |
| --- | --- | --- |
| Google | `q=usa&q=china` | `usa china` |
| 百度 | `wd=usa&wd=china` | `usa` |
| Yahoo 香港 | `p=usa&p=china` | `china` |

单看百度这一行，能否断定它在解析请求时丢弃了第二个 `wd`？还有一种可能。解析器完整保存了两个值，页面回填时只读了第一个。

这两种实现返回的页面可以完全一样。区别在于，后面的代码还有没有机会读到 `china`。

## 0x03 解析与取值

先看请求行。按照 [HTTP/1.1 对请求目标的定义](https://www.rfc-editor.org/rfc/rfc7230.html#section-5.3.1)，这里的路径是 `/search`，查询字符串是 `q=usa&q=china`。[RFC 3986](https://www.rfc-editor.org/rfc/rfc3986.html#section-3.4) 描述了查询部分的语法，应用如何处理重复的键，由具体接口决定。

用 JavaScript 的 `URLSearchParams` 读取同一段查询字符串，依次输出单个值、全部值和重新序列化的结果。

```javascript
const params = new URLSearchParams('q=usa&q=china')

console.log(params.get('q'))
console.log(JSON.stringify(params.getAll('q')))
console.log(params.toString())
```

输出如下。

```text
usa
["usa","china"]
q=usa&q=china
```

第一次调用已经返回了 `usa`，第二次调用仍然可以读到 `china`。再把对象序列化，两个值连同它们原来的顺序都保留了下来。

原因可以在 [URL 标准对这两个方法的定义](https://url.spec.whatwg.org/#dom-urlsearchparams-get)中找到。`get()` 返回首个匹配项的值，`getAll()` 按顺序返回全部匹配项的值。两次调用读的是同一份列表。

所以，看到搜索框里只有 `usa`，最多能确认页面回填了第一个值。要判断检索服务实际使用了哪个词，还得知道它从哪里取值。三家网站的回显差异本身不足以认定其中任何一家存在漏洞。

## 0x04 参数的作用域与来源

再看一行请求头。

```http
Accept-Language: zh-CN,zh;q=0.8,en-US;q=0.5,en;q=0.3
```

这里一共出现了三次 `q`，却没有「取第一个还是取最后一个」的问题。按逗号拆开，三个 `q` 各自修饰前面的语言范围。`zh` 的权重为 0.8，`en-US` 为 0.5，`en` 为 0.3。没有显式指定权重的 `zh-CN` 取[默认值 1](https://www.rfc-editor.org/rfc/rfc7231.html#section-5.3.1)。

查询字符串里的两个 `q` 属于同一组查询参数。请求头里这三个 `q` 分属不同的语言项。光统计报文中一个名字出现了几次，连它们是否属于同一个字段都判断不了。

这个区别在处理表单时更容易被忽略。

```http
POST /do HTTP/1.1
Host: e.firefoxchina.cn
Content-Type: application/x-www-form-urlencoded; charset=UTF-8
Content-Length: 38

checkweatherdata=yes&citycode=CHXX0008
```

这份天气查询请求中，空行之后是 38 字节的表单正文。`citycode` 来自正文，请求目标 `/do` 本身没有查询字符串。

如果接口还接受 URL 中的城市代码，就需要先回答一个问题，**当查询字符串和表单正文同时提供城市代码时，哪一个才是业务代码认可的输入？**

一旦框架把两个来源合并成一个单值，后面再检查它是不是合法的城市代码，已经无法判断客户端最初提交了几个值、分别来自哪里。

## 0x05 HTTP 参数污染的安全影响

HTTP 参数污染（HTTP Parameter Pollution，HPP）值得关注的一类风险，是同一份输入在安全检查和业务处理时产生了不同的解释。

以对象访问控制为例。一次读取操作里，应用需要判断当前用户能否访问目标对象，随后再从存储层读出这个对象。审查这段逻辑时，我会把两个对象编号单独记下来。

| 处理阶段 | 需要确认的值 |
| --- | --- |
| 请求解析 | 原始参数的来源、数量及顺序 |
| 权限判断 | 实际参与授权判断的对象编号 |
| 数据读取 | 实际传入查询操作的对象编号 |
| 响应生成 | 最终返回的数据属于哪个对象 |

假设授权检查通过的对象是 A，实际读取的却是 B。即使权限判断对 A 完全正确，它也没有回答当前用户能否访问 B。

这里还需要区分两种结论。

- **解析不一致**。有证据表明，授权和读取阶段使用了不同的对象编号。
- **越权读取**。在上述差异之外，还能确认当前用户无权访问 B，且响应确实返回了 B 的受限数据。

如果数据层又对 B 做了一次权限检查并拒绝读取，前面的取值差异仍然存在，但不能据此认定发生了数据泄露。同样，单独一条 `200 OK` 也证明不了响应里包含受限内容。

## 0x06 修复与回归验证

单值校验很容易做晚一步。下面两组输入，一个只传了一个搜索词，另一个传了两个。

```text
q=usa
q=usa&q=china
```

如果先取首值，再检查返回值是不是非空字符串，两次检查拿到的都是 `usa`，自然都会通过。

**应当在原始值列表仍然可用时检查数量。** 如果接口约定查询字符串中必须有且只有一个非空的 `q`，可以把这条约定直接写进取值函数。

```javascript
function readSearchTerm(params) {
  const values = params.getAll('q')
  if (values.length !== 1 || values[0].trim() === '') {
    throw new TypeError('Expected one non-empty search term')
  }
  return values[0]
}
```

这里先检查数量，再检查内容。两个完全相同的值也会被拒绝，因为接口约定的是「只出现一次」。对于允许多选的字段，应保留整个列表，按业务规则逐项校验。

如果参数参与授权，解析完成后还要把确认过的对象编号直接传给权限检查和数据读取函数。两处代码各自回到原始请求里重新取值，就又引入了两套取值规则。

下面用六组输入验证这条约定。空字符串对应没有提交查询参数的请求。

```javascript
const cases = [
  ['q=usa', 'usa'],
  ['', null],
  ['q=', null],
  ['q=usa&q=usa', null],
  ['q=usa&q=china', null],
  ['q=china&q=usa', null]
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

运行结果如下。

```text
6 cases passed
```

第四组故意传了两个相同的值。如果程序先去重再检查数量，这一组就会被误放行。最后两组交换了参数顺序，用于确认单值校验对两种顺序都生效。

开头的版本号出现了两次，删掉一个字段，另一个字段还在。这里的搜索词也出现了两次，只读出一个值，另一个值同样还在。前者要核对最终发给客户端的完整响应，后者要在取出单值之前检查完整的参数列表。
