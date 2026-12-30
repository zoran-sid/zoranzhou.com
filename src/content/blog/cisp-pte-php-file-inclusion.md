---
slug: cisp-pte-php-file-inclusion
format: essay
lang: zh-CN
author: Zoran
maturity: growing
draft: false
publication: approved
title: PHP 文件包含与流包装器
description: 一个以 .txt 结尾的文件，为什么会显示 PHP 配置表？从同一份文件的原文、输出和返回值说起，分析本地与远程文件包含、流包装器和自动补后缀的处理逻辑。
date: 2022-06-05
tags:
  - CISP-PTE
  - Web 安全
  - PHP
  - 文件包含
  - 流包装器
updated: 2026-12-30
---

向入口页面传入 `page=phpinfo.txt` 后，页面顶部先打出一句英文，紧接着下面渲染出一张再熟悉不过的紫色表格：

```text
请求参数    ?page=phpinfo.txt
页面输出    Pass value to page

            PHP Version 5.4.31
```

真正耐人寻味的细节藏在文件名末尾——明明请求的是一个 `.txt` 文件，浏览器里却跑出了完整的 PHP 配置表。回头核对入口脚本才发现，第一行英文是入口脚本自己输出的，下面那张配置表，则来自被它包含进来的 `phpinfo.txt`。

后缀名并不是 PHP 决定「是否执行代码」的依据。本文从这个看似反常的 `.txt` 文件切入，依次拆解 `include` 与普通文件读取的底层差异、返回值与输出缓冲、`_once` 及缺失文件时的错误处理，再延伸到本地/远程文件包含（LFI/RFI）、流包装器（Stream Wrapper），最后落到白名单映射与转义输出两类修复方案。

---

## 0x01 同一个 txt 文件的两种结果

先把上面的场景缩到最小：保留入口文件里的那句英文，把配置表换成上一篇用过的算式 `3 - 1`，再在文件首尾各放一个字母，方便观察 PHP 究竟从哪里进入代码解析、又在哪里退回普通文本。

目录结构如下：

```text
/demo/
├── main.php
└── page.txt
```

其中 `page.txt` 只有一行内容，末尾不带换行符：

```php
A<?php echo 3 - 1; ?>B
```

下面几段入口代码均单独放入 `main.php` 运行一次，输出按响应原文记录。先看普通的文件读取：

```php
<?php
$file = __DIR__ . '/page.txt';
echo file_get_contents($file), PHP_EOL;
```

输出为文件原文：

```text
A<?php echo 3 - 1; ?>B
```

再把读取方式换成 `include`，并加回开头那句英文：

```php
<?php
echo 'Pass value to page', PHP_EOL;
include __DIR__ . '/page.txt';
```

这次的输出完全变了：

```text
Pass value to page
A2B
```

首尾的 `A` 和 `B` 原封不动地留在了页面上，中间的 PHP 代码块则只剩下计算结果 `2`。把这一行按解析阶段拆开，恰好是三段：

```text
A                    → 原样输出 A
<?php echo 3 - 1; ?> → 执行后输出 2
B                    → 原样输出 B
```

当客户端直接请求一个文件时，由 Web 服务器根据配置（常见如扩展名或路径规则）决定交给谁处理；但在这个例子里，Web 服务器早已把入口脚本 `main.php` 交给了 PHP 引擎。脚本执行到 `include` 时，PHP 打开第二个文件，默认从普通文本（HTML 模式）起步，直到遇见 PHP 起始标记 `<?php` 才切入代码解析区，遇到结束标记 `?>` 后再切回文本模式（详见 [PHP 对 include 的说明](https://www.php.net/manual/en/function.include.php)）。这既解释了为什么 `.txt` 里的代码会被执行，也解释了为什么两端的 `A` 和 `B` 都能原样保留。

---

## 0x02 页面上是 2，返回值却是 1

将 `include` 的表达式结果赋给变量，并紧接着打印出来：

```php
<?php
$file = __DIR__ . '/page.txt';
$result = include $file;
echo PHP_EOL;
var_dump($result);
```

运行结果如下：

```text
A2B
int(1)
```

算式的结果出现在第一行，`$result` 拿到的值却在第二行。二者并不来自同一个通道：

```text
page.txt 里的 echo    → 输出 2
include 表达式         → 返回 1
```

被包含文件中的 `echo` 直接把 `2` 写进了标准输出；由于 `page.txt` 中没有显式的 `return` 语句，包含成功后 `include` 表达式默认返回整数 `1`。如果业务代码需要把执行产生的整段 `A2B` 捕获到变量里，就需要借助输出缓冲（Output Buffering）来承接：

```php
<?php
$file = __DIR__ . '/page.txt';
$raw = file_get_contents($file);
ob_start();
include $file;
$html = ob_get_clean();

var_dump($raw === $html);
var_dump($html);
```

运行输出：

```text
bool(false)
string(3) "A2B"
```

针对同一个 `page.txt`，现在已经衍生出三种截然不同的结果：

| 取值方式 | 拿到的内容 |
| --- | --- |
| `file_get_contents($file)` | 磁盘上的原始文本，连同 `<?php ... ?>` 标记一并保留 |
| `ob_get_clean()` | 文件在 `include` 执行期间产生的输出 `A2B` |
| `include $file` | 本次包含表达式本身的返回值 `1` |

> 排查代码时很容易把「页面已经显示的内容」与「参与后续逻辑比较的值」混为一谈。例如，某个页面同时调用了 `show_source()`、`include` 和 `file_get_contents()`：前者只负责把源码高亮渲染到页面上，真正送入字符串比较的，是 `file_get_contents()` 读回来的原始字符（参见 [show_source](https://www.php.net/manual/en/function.show-source.php) 与 [file_get_contents](https://www.php.net/manual/en/function.file-get-contents.php)）。

---

## 0x03 include、require 与两种 once

### 同一份文件包含两次

连续调用两次 `include`：

```php
<?php
$file = __DIR__ . '/page.txt';
include $file;
include $file;
echo PHP_EOL;
```

文件内容会被连续执行并输出两遍：

```text
A2BA2B
```

将语句换成 `include_once`，并把两次调用的返回值分别记录下来：

```php
<?php
$file = __DIR__ . '/page.txt';
$first = include_once $file;
$again = include_once $file;
echo PHP_EOL;
var_dump($first, $again);
```

输出如下：

```text
A2B
int(1)
bool(true)
```

第一次调用实际加载并执行了 `page.txt`，返回前文看到的整数 `1`；第二次遇到同一份文件时，PHP 直接跳过文件内容，返回布尔值 `true`。

这里特意选用 `var_dump()` 而非 `echo`——如果直接用 `echo` 打印，整数 `1` 和布尔值 `true` 在输出中都会显示成字符 `1`，恰好把两次调用的本质差异抹平了。

把同样两行换成 `require_once`，现象完全一致：

```php
<?php
$file = __DIR__ . '/page.txt';
$first = require_once $file;
$again = require_once $file;
echo PHP_EOL;
var_dump($first, $again);
```

```text
A2B
int(1)
bool(true)
```

需要明确的是，`_once` 的去重作用域仅限于**单次脚本执行生命周期内**；客户端重新发起一次 HTTP 请求时，页面依然会再输出一遍 `A2B`。

### 文件找不到时

目录中依然只有 `main.php` 和 `page.txt`。现在故意将目标改为不存在的 `missing.txt`，并在包含语句前后各放一行输出作为执行标记：

```php
<?php
echo "before\n";
$result = include __DIR__ . '/missing.txt';
var_dump($result);
echo "after\n";
```

省去警告文本中的具体路径与行号后，输出包含以下几项：

```text
before
Warning ... No such file or directory
Warning ... Failed opening ...
bool(false)
after
```

可以看到，`include` 失败后发出警告并返回 `false`，脚本随后继续执行，顺利打印出了 `after`。再对比 `require` 的表现：

```php
<?php
echo "before\n";
require __DIR__ . '/missing.txt';
echo "after\n";
```

```text
PHP 7.4    before → Warning → Fatal error
PHP 8.1    before → Warning → Uncaught Error
```

两个版本下脚本都当场中断，没能走到 `after`。自 PHP 8 起，`require` 失败会抛出可捕获的 `Error`（此处未做 `try/catch` 处理，详见 [PHP 对 require 失败行为的说明](https://www.php.net/manual/en/function.require.php)）。回到文章开头提到的那个 PHP 5 入口脚本，它的顶部还写了一句 `error_reporting(0)`——在错误显示被静默屏蔽的环境下，如果只看浏览器里有没有打印警告，很容易连「脚本究竟执行到了哪一行才停下」一并看漏。

---

## 0x04 本地文件包含与远程文件包含

文章开头的页面把外部传入的 `page` 参数直接交给了包含语句；另一个常见入口则接收 `file` 参数，当未指定目标文件时，顺手把入口脚本自身的源码打印出来。将两处逻辑的执行分支并排对比：

```text
入口一    打印 Pass value to page
          └─ 指定了 page → 包含对应文件

入口二    检查 file
          ├─ 已设置 → 包含对应文件
          └─ 未设置 → 显示入口源码
```

与前面 `/demo/main.php` 把路径写死在代码里不同，这里访问者提交的参数直接参与了文件路径的构造。一旦程序允许外部输入选中原本不该由访问者指定的文件，文件包含漏洞便随之产生。

### 本地文件包含（LFI）

这里的「本地」指的是运行 PHP 的那台服务器本身。除了应用代码，服务器上通常还存放着访问日志、会话文件和用户上传的附件——尽管写入它们的程序各不相同，却都落在同一套本地文件系统里：

| 文件类型 | 内容来源 | 正常用途 |
| --- | --- | --- |
| 访问日志 | Web 服务器记录的 HTTP 请求信息 | 排查请求与响应状态 |
| 文件型 Session | 应用持久化保存的会话状态 | 在多次请求之间恢复用户状态 |
| 上传的附件 | 用户通过业务接口提交的文件 | 供后续下载或在线预览 |

以访问日志为例，一条请求被写入日志文件时，Web 服务器只是在忠实记录一次访问行为。但后续如果有 PHP 页面需要读取并展示这份日志，选用哪种 API 就会立刻复现第一节的分野：

```text
保存到磁盘的文本
├─ 读取内容 → 得到字符串 → 转义后显示
└─ 交给包含语句 → PHP 解析文件内容
```

文件上传与文件包含也经常在攻击链里结伴出现：上传接口决定「哪些文件能落盘」，包含语句决定「落盘后的哪些内容会被 PHP 解析执行」。这两处缺陷完全可以分布在两个毫无直接关联的业务页面上。

### 远程文件包含（RFI）

再回头细看文章开头那张紫色配置表，把与远程包含直接相关的两行配置摘出来：

```text
PHP Version 5.4.31

Directive           Local Value    Master Value
allow_url_fopen     On             On
allow_url_include   On             On
```

根据 [PHP 文件系统配置](https://www.php.net/manual/en/filesystem.configuration.php)，`allow_url_fopen` 控制是否允许文件系统函数通过 URL 访问远程资源，`allow_url_include` 则进一步控制 `include` / `require` 类语句能否使用支持 URL 的流包装器，后者依赖前者开启。上表记录的是当年测试环境的特定配置，在官方默认配置中，`allow_url_include` 为 `Off`。

沿用第一节的减法示例，假设远端服务器收到请求后，先将那行代码当作 PHP 执行完毕，再把结果发回本地：

```text
远端文件内容    A<?php echo 3 - 1; ?>B
远端响应正文    A2B
本地收到的内容  A2B
```

此时本地 PHP 通过 HTTP 拿到的只是远端的**响应正文**。减法运算在远端早已结束，传回来的只剩 `A2B` 三个普通字符，本地再经过一次解析，页面上呈现的依然是 `A2B`。单看最终输出的这三个字符，根本无法分辨算式究竟是在远端还是在本地执行的。

---

## 0x05 PHP 里的伪协议

安全测试中常说的 PHP「伪协议」，在官方文档中对应的正式名称是 **流包装器（`stream wrapper`）**。前面读写的都是磁盘上的常规文件，而切换不同的流包装器，读取的数据源也可以变成当前请求的原始正文或归档文件内部条目：

| 常见写法 | 指向的数据来源 |
| --- | --- |
| `file://` | 本地文件系统 |
| `php://input` | 当前请求的原始正文 |
| `php://filter` | 打开流时对数据挂载过滤器链 |
| `data://` | 直接内联写在 URI 中的数据 |
| `zip://` | ZIP 归档包内部的文件 |
| `phar://` | PHP 归档包内部的文件 |

### input 和 filter

这里藏着一个容易数错的小细节：把上表中的 6 行拿去和 `stream_get_wrappers()` 返回的注册列表一一比对，最终只能找到 5 个对应的包装器名称：

```php
<?php
$wrappers = stream_get_wrappers();
foreach (['file', 'php', 'data', 'zip', 'phar'] as $name) {
    $found = in_array($name, $wrappers, true);
    echo $name, ' ', ($found ? 'yes' : 'no'), PHP_EOL;
}
```

运行输出：

```text
file yes
php yes
data yes
zip yes
phar yes
```

原因是 `input` 和 `filter` 都归属在 `php` 包装器之下。`stream_get_wrappers()` 反映的是当前运行环境已经注册了哪些流包装器，至于具体能用它们执行哪些操作，还需要结合包装器自身的能力以及对应配置项来判断（参见 [PHP 支持的协议与包装器](https://www.php.net/manual/en/wrappers.php)）。

### 请求正文里的 page.txt

把 `page.txt` 这 8 个字符作为纯文本放进 HTTP 请求正文，末尾不加换行：

```http
Content-Type: text/plain
Content-Length: 8

page.txt
```

入口脚本只通过 `php://input` 做一次读取：

```php
<?php
$body = file_get_contents('php://input');
var_dump($body);
```

输出结果：

```text
string(8) "page.txt"
```

对照第一节的 `file_get_contents($file)`：当时它从磁盘读回了 `A<?php echo 3 - 1; ?>B`；同样调用 `file_get_contents()`，换用 `php://input` 后读到的则是请求正文里的 8 个字符——客户端在正文里发了什么，它就原样读回什么（详见 [PHP 输入流](https://www.php.net/manual/en/wrappers.php.php)）。到这一行为止，程序压根还没有碰过磁盘上那份真实的 `page.txt`。

---

## 0x06 自动补上的 .txt

实际业务里常见另一类看似做了限制的写法：程序会自动在传入的参数末尾拼接 `.txt` 后缀。沿用前面的目录结构，把这段路径拼接逻辑单独抽出来运行：

```php
<?php
foreach (['page', 'page.txt'] as $page) {
    $file = __DIR__ . '/' . $page . '.txt';
    echo $file, PHP_EOL;
}
```

拼接结果如下：

```text
/demo/page.txt
/demo/page.txt.txt
```

传入 `page` 时，刚好拼出磁盘上现存的文件路径；反倒传入完整的 `page.txt` 时，末尾多了一截 `.txt`。由于前缀目录与后缀名都由服务端硬编码补齐，只盯着用户输入的参数值，往往看不清最终真正交给 PHP 的完整路径。

更关键的是，即便每一次拼接产出的路径都严格以 `.txt` 结尾，第一节里那段减法代码照样会被 PHP 执行。归根结底，这个业务页面真正想让访问者选择的，本来就只是「展示哪一个预设页面」，而不是「读取磁盘上的任意路径」。

### 把页面名和文件名分开

最直接的修复思路，是彻底切断用户输入与文件系统路径之间的拼接关系：入口仅接收一个逻辑上的页面名 `page`，对应的真实文件路径完全由服务端通过白名单映射表指定。下面用 `404` 标记未命中映射表的分支：

```php
<?php
function render($page)
{
    $views = ['page' => __DIR__ . '/page.txt'];
    if (!is_string($page) || !isset($views[$page])) {
        echo "404";
        return;
    }

    require $views[$page];
}

foreach (['page', 'page.txt', '', ['page']] as $page) {
    render($page);
    echo PHP_EOL;
}
```

执行输出：

```text
A2B
404
404
404
```

四组输入里，只有第一组 `'page'` 成功命中了模板。即便第二组传入的 `page.txt` 是磁盘上真实存在的文件，也同样被拦进了 `404` 分支——因为它根本不在 `$views` 的白名单键中。同时，前置的 `is_string($page)` 检查也顺手挡掉了数组等非字符串类型的异常传参。

最后再回看文章开头那份 `phpinfo.txt`。如果业务诉求本来就只是在页面上展示一段静态文本，其实连模板选择和 `require` 都可以省掉——直接用 `file_get_contents()` 读出原文，经 HTML 转义后输出即可：

```php
<?php
$text = file_get_contents(__DIR__ . '/page.txt');
if ($text !== false) {
    echo htmlspecialchars($text, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}
```

发往浏览器的 HTML 源码如下：

```text
A&lt;?php echo 3 - 1; ?&gt;B
```

浏览器渲染时会将 `&lt;` 与 `&gt;` 还原为尖括号。这一次，夹在 `A` 和 `B` 中间的，终于不再是悄悄执行后的结果 `2`，而是原原本本呈现在眼前的那句 `echo 3 - 1;`。
