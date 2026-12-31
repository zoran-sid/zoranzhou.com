---
slug: cisp-pte-xss-csrf
format: essay
lang: zh-CN
author: Zoran
maturity: growing
draft: false
publication: approved
title: XSS 和 CSRF
description: 从搜索词的两处回显和留言板的提示框出发，分析反射型、存储型及 DOM 型 XSS，再用资料保存的回归验证梳理 CSRF、同源策略和 Cookie 的关系。
date: 2022-06-19
tags:
  - CISP-PTE
  - Web 安全
  - XSS
  - CSRF
  - 浏览器安全
updated: 2026-12-30
translationKey: blog-ccb3a985cd8d
---

搜索页把同一个词写了两遍。打开源码，标题里的词在两个标签之间，搜索框里的词夹在一对双引号里。

浏览器按各自的位置解释这两份输入。排查 XSS 时，要看数据在哪一步被当成了代码。排查 CSRF 时，则要去服务器确认一次写入是怎么通过校验的。

---

## 0x01 反射型 XSS 与两处回显

![闯关首页显示传入的用户名，输出出现在欢迎语里。](https://e5d9f02.webp.fi/studio/v1/336e8068-76f9-47c5-971f-46edd5ab38a8.jpg)

*闯关首页把请求里的用户名显示在欢迎语中。*

请求里带着一个名字，服务器生成 HTML 时把它写进当次响应。输入随请求发出，又随响应返回，这是**反射型 XSS** 里的数据流。

到了第二关，同一个搜索词出现在两个位置。

![搜索词 aaaaaa 同时出现在 h2 的文本和 input 的 value 属性里。](https://e5d9f02.webp.fi/studio/v1/4aa48982-3c28-4dcd-a0c6-a0b3ad0e69e1.jpg)

*搜索词 `aaaaaa` 同时出现在 `h2` 的文本和 `input` 的 `value` 属性里。*

从响应正文摘出这两行。

```html
<h2>没有找到和 aaaaaa 相关的结果</h2>
<input name="keyword" value="aaaaaa">
```

第一行的 `aaaaaa` 是元素文本。第二行的双引号标出属性值的起止。核对两个回显位置时，要分别读标题节点和搜索框的属性。

在 PHP 模板里，这两个位置都可以做 HTML 转义。属性值用引号包住，转义同时覆盖单引号和双引号。

```php
<?php
$keyword = 'A & B "样例"';
$safe = htmlspecialchars($keyword, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
?>
<h2><?= $safe ?></h2>
<input name="keyword" value="<?= $safe ?>">
```

浏览器把响应源码里的 `&amp;` 和 `&quot;` 解码成普通字符，用户看到的仍然是 `A & B "样例"`。数据放进 `href` 这类 URL 属性时，还要另外校验协议和用途。HTML 转义负责当前 HTML 位置的解析。[OWASP 的 XSS 防护指南](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html)

---

## 0x02 留言板与存储型 XSS

留言板上弹出「页面请求失败」的提示，底下已经露出了留言列表。

![Pikachu 留言板显示对话框。对话框文字属于页面行为的记录，单凭它无法判断哪一次网络请求成功或失败。](https://e5d9f02.webp.fi/studio/v1/6457acc6-c0d4-4578-aa1c-52990bcc13e2.jpg)

*Pikachu 留言板上的对话框。要确认哪次请求失败，需要对照网络记录。*

**存储型 XSS** 中间多了一次保存。提交时，应用把留言写入数据库。访客打开列表时，应用再把这条记录写进响应。排查时要把保存和显示两次请求对起来。

| 检查时机 | 核对重点 |
| --- | --- |
| 提交留言 | 数据库实际保存了什么内容 |
| 从另一个会话打开列表 | 服务器如何转义并输出已保存的留言 |
| 在管理后台打开同一条记录 | 后台模板是否采用了另一套输出规则 |

同一条留言还可能进管理后台。实验里把延迟到另一处界面才触发的情形叫「盲打」。前台列表和后台列表各有自己的模板，需要分别核对输出。

普通留言按纯文本输出。业务需要富文本时，先明确允许哪些标签和属性，再用专门的 HTML 清洗器处理。服务端的允许规则决定最终保留哪些格式。[OWASP 关于 HTML 清洗的说明](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html#html-sanitization)

---

## 0x03 DOM 型 XSS 与浏览器里的第二次解析

排查 **DOM 型 XSS** 时，从 Network 里的原始响应继续往下看。页面加载后，脚本仍可能把新数据写入 DOM。

![初始 DOM 来自服务器的 HTML。页面脚本随后可以读取数据并更新实时 DOM。](https://e5d9f02.webp.fi/studio/v1/a739222c-022c-4e43-a177-a667dbf70594.jpg)

*初始 DOM 来自服务器的 HTML。页面脚本随后可以读取数据并更新实时 DOM。*

以 URL 的片段标识符（fragment identifier）为例。`#` 后面的部分留在浏览器里，HTTP 请求不会把它发给服务器。页面脚本却能读到片段并写入页面。在开发者工具里，**Network 的 Response** 记录服务器返回的内容，**Elements** 显示此刻的 DOM。

假设页面已经有 `#preview` 元素，用一段固定字符串看文本写入的结果。

```javascript
const output = document.querySelector('#preview');
output.textContent = '<em>样例</em>';
```

页面显示字面上的 `<em>样例</em>`，Elements 里是一个文本节点。如果改用 `innerHTML`，浏览器会按 HTML 解析这段字符串，`em` 会成为一个元素。

> 审阅前端代码时，沿着地址栏、接口返回的 JSON 或已入库的数据找到写入点（sink）。「反射」和「存储」描述数据怎样到达页面，「DOM 型」指出解析发生在浏览器的哪一步。[OWASP 对安全 DOM 写入的说明](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html#safe-sinks)

---

## 0x04 同源策略、CORS 与 Cookie

图里的前两行只换了路径，仍属同源。第四行换了端口，结果就变了。

*同源判断比较协议、主机和端口。*

| 参照地址 `https://app.example.test/settings` | 是否同源 |
| --- | --- |
| `https://app.example.test/profile` | 是（仅路径不同） |
| `https://app.example.test:8443/profile` | 否（端口不同） |
| `https://api.example.test/profile` | 否（主机不同） |

**CORS** 决定页面脚本能否读取跨源响应。请求无需预检时，服务器可能已经收到了请求，浏览器随后才拦住脚本读取响应。如果请求需要预检（preflight），预检失败后，实际请求就不会发出。

实验笔记记了一条控制台里的跨域报错。排查时把请求、服务器日志和响应分别对上。[MDN 同源策略](https://developer.mozilla.org/en-US/docs/Web/Security/Same-origin_policy)和 [CORS 说明](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS)

- **请求是否发出**
- **服务器是否收到**
- **页面脚本能否读取响应**

`HttpOnly` 限制页面脚本直接读取 Cookie。符合发送条件时，浏览器仍可能随请求带上这个 Cookie。`SameSite` 则约束 Cookie 随跨站请求发送的条件。上表的两个子域名可以属于同一「站（site）」，同时是不同的「源（origin）」。[MDN Set-Cookie](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie)

---

## 0x05 CSRF 与已登录会话

以保存个人资料为例。用户登录后，服务器凭会话认出账户，再核对这次写入是否来自应用预期的操作。

*保存资料时，登录身份、请求校验和修改权限各有一步。*

**CSRF** 的防护落在服务器写入之前。跨源响应即使对发起请求的脚本不可读，写入也可能已经完成。验证时要回查数据库，或重新打开资料页确认存下来的值。

### GET 与 POST 的边界

GET 通常用于读取。如果带参数的链接能触发保存，用户点一次链接就可能改掉设置。旧版 PHP 应用用 `$_REQUEST` 统一取值时，需要检查路由是否在进入业务逻辑之前拒绝了 GET 写入请求。

改用 POST 后，服务端仍需验证**会话绑定的令牌**。浏览器也能发起跨源表单 POST。来源校验可以比对 `Origin`，适用时回退到 `Referer`，预期来源取自应用的固定配置。[OWASP 的 CSRF 防护指南](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)

### 修改资料的回归验证

用同一个测试账号，将初始值设为「原昵称」。每次请求结束后重新读取昵称。

| 输入条件 | 服务端预期 | 重新读取昵称 |
| --- | --- | --- |
| 已登录，用 GET 请求写入接口 | 拒绝该方法 | 原昵称 |
| 已登录，POST 缺少令牌 | 拒绝写入 | 原昵称 |
| 已登录，POST 使用另一会话的令牌 | 拒绝写入 | 原昵称 |
| 已登录，POST 来自应用页面，令牌有效，且有修改权限 | 写入成功 | 新昵称 |

表里列的是修复后的预期。每项都要断言最终保存的值，排除服务器返回错误时写入已经发生的情况。

---

## 0x06 在同一个页面检查两条路径

资料页上的「编辑」和「发留言」可以挨得很近。留言输出要防止内容被浏览器解析为代码，资料接口则要独立校验每次写入。脚本一旦在应用的源内执行，仅靠限制跨站请求无法防住这一侧。

![XSS 的检查点在浏览器处理数据的位置，CSRF 的检查点在服务器批准写入的位置。](https://e5d9f02.webp.fi/studio/v1/11c2a779-8b23-4a51-832d-a826e338ee0e.jpg)

*XSS 的检查点在浏览器处理数据的位置，CSRF 的检查点在服务器批准写入的位置。*

回到开头的 `aaaaaa`。检查回显，分别看标题文本和输入框属性。检查保存资料，再读一次数据库里的实际值。
