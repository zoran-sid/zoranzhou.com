---
slug: cisp-pte-php-file-inclusion
format: essay
lang: zh-CN
author: Zoran
maturity: growing
draft: false
publication: approved
title: PHP 文件包含与任意文件上传
description: 一个以 .txt 结尾的文件，为什么会显示 PHP 配置表？从同一份文件的原文、输出和返回值说起，分析本地与远程文件包含、流包装器和自动补后缀的处理逻辑。
date: 2022-06-05
tags:
  - CISP-PTE
  - Web 安全
  - PHP
  - 文件包含
  - 流包装器
updated: 2026-12-30
translationKey: blog-9df05ee911e9
---

入口页先打印一句 `Pass value to page`，下面却出现了一张 PHP 配置表。被包含的文件叫 `phpinfo.txt`。

```text
请求参数    ?page=phpinfo.txt
页面输出    Pass value to page

            PHP Version 5.4.31
```

第一行来自入口脚本，配置表来自 `phpinfo.txt`。文件名以 `.txt` 结尾，内容仍被 PHP 解析了。

---

## 0x01 同一个 txt 文件的两种结果

把配置表换成上一篇的算式 `3 - 1`，保留入口的英文提示。再在被包含文件的两端各放一个字母，看看哪些字符会原样输出。

```text
/demo/
├── main.php
└── page.txt
```

`page.txt` 只有一行，末尾没有换行。

```php
A<?php echo 3 - 1; ?>B
```

下面每段入口代码都单独放在 `main.php` 中运行。先读文件原文。

```php
<?php
$file = __DIR__ . '/page.txt';
echo file_get_contents($file), PHP_EOL;
```

```text
A<?php echo 3 - 1; ?>B
```

换成 `include`，把英文提示加回来。

```php
<?php
echo 'Pass value to page', PHP_EOL;
include __DIR__ . '/page.txt';
```

```text
Pass value to page
A2B
```

`A` 和 `B` 仍在两端，中间只剩算式的结果 `2`。

```text
A                    → 原样输出 A
<?php echo 3 - 1; ?> → 执行后输出 2
B                    → 原样输出 B
```

直接请求文件时，Web 服务器按路径等配置决定交给哪个处理器。这个例子里，`main.php` 已经交给了 PHP。执行 `include` 时，PHP 从普通文本开始读第二个文件，遇到 `<?php` 就解析代码，遇到 `?>` 再切回文本。[PHP 对 include 的说明](https://www.php.net/manual/en/function.include.php)

---

## 0x02 页面上是 2，返回值却是 1

把 `include` 表达式的值赋给变量，再打印变量。

```php
<?php
$file = __DIR__ . '/page.txt';
$result = include $file;
echo PHP_EOL;
var_dump($result);
```

```text
A2B
int(1)
```

上面第一行是文件输出，第二行才是 `$result`。

```text
page.txt 里的 echo    → 输出 2
include 表达式         → 返回 1
```

`echo` 把 `2` 写进输出。`page.txt` 没有显式 `return`，所以包含成功时，`include` 返回整数 `1`。要把整段 `A2B` 存到变量里，可以用输出缓冲（Output Buffering）。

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

```text
bool(false)
string(3) "A2B"
```

对同一个 `page.txt`，这三种写法取到的是不同的值。

| 取值方式 | 拿到的内容 |
| --- | --- |
| `file_get_contents($file)` | 磁盘上的原始文本，连同 `<?php ... ?>` 标记一并保留 |
| `ob_get_clean()` | 文件在 `include` 执行期间产生的输出 `A2B` |
| `include $file` | 本次包含表达式本身的返回值 `1` |

> 有个页面同时用了 `show_source()`、`include` 和 `file_get_contents()`。`show_source()` 把源码高亮输出，后面的字符串比较使用 `file_get_contents()` 返回的原文。[show_source](https://www.php.net/manual/en/function.show-source.php)和 [file_get_contents](https://www.php.net/manual/en/function.file-get-contents.php)

---

## 0x03 include、require 与两种 once

### 同一份文件包含两次

对同一条路径调用两次 `include`。

```php
<?php
$file = __DIR__ . '/page.txt';
include $file;
include $file;
echo PHP_EOL;
```

文件执行了两次，输出连在一起。

```text
A2BA2B
```

换成 `include_once`，保留两次返回值。

```php
<?php
$file = __DIR__ . '/page.txt';
$first = include_once $file;
$again = include_once $file;
echo PHP_EOL;
var_dump($first, $again);
```

```text
A2B
int(1)
bool(true)
```

第一次加载 `page.txt`，返回整数 `1`。第二次碰到同一份文件时，PHP 跳过文件内容，返回布尔值 `true`。

用 `var_dump()` 能看到整数 `1` 和布尔值 `true`。用 `echo` 打印，两者都会显示成字符 `1`。

换用 `require_once`，这次的输出和返回值相同。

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

`_once` 只在当前这次脚本执行中去重。重新发起一次 HTTP 请求，仍会输出一遍 `A2B`。

### 文件找不到时

目录里只有 `main.php` 和 `page.txt`。现在把目标换成不存在的 `missing.txt`，在包含语句前后各打印一行。

```php
<?php
echo "before\n";
$result = include __DIR__ . '/missing.txt';
var_dump($result);
echo "after\n";
```

这里省去了警告里的路径和行号。

```text
before
Warning ... No such file or directory
Warning ... Failed opening ...
bool(false)
after
```

`include` 发出警告，返回 `false`，然后继续打印 `after`。接着看 `require`。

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

两个版本都没走到 `after`。PHP 8 起，`require` 失败会抛出可捕获的 `Error`，这段代码没有 `try/catch`。旧的 PHP 5 入口脚本用了 `error_reporting(0)`。遇到这种页面，可以用前后的输出标记判断脚本走到了哪一步。[PHP 对 require 失败行为的说明](https://www.php.net/manual/en/function.require.php)

---

## 0x04 本地文件包含与远程文件包含

开头的入口把 `page` 交给包含语句。另一个入口接收 `file`，未指定时会显示入口脚本的源码。

```text
入口一    打印 Pass value to page
          └─ 指定了 page → 包含对应文件

入口二    检查 file
          ├─ 已设置 → 包含对应文件
          └─ 未设置 → 显示入口源码
```

![本地文件包含实验的原始页面。file 指向 view.html，页面显示了所选内容。](https://e5d9f02.webp.fi/studio/v1/84f27a5c-f6cd-4116-ab8c-fff448d72d8c.jpg)

*本地文件包含实验的原始页面。file 指向 view.html，页面显示了所选内容。*

`/demo/main.php` 的演示使用固定路径。这两个入口允许参数参与文件选择。如果访问者能选中应用原本不打算开放的文件，就会出现文件包含漏洞。

### 本地文件包含（LFI）

「本地」指运行 PHP 的服务器。访问日志、会话文件和上传附件都可能存在这台机器上，内容却来自不同的地方。

| 文件类型 | 内容来源 | 正常用途 |
| --- | --- | --- |
| 访问日志 | Web 服务器记录的 HTTP 请求信息 | 排查请求与响应状态 |
| 文件型 Session | 应用持久化保存的会话状态 | 在多次请求之间恢复用户状态 |
| 上传的附件 | 用户通过业务接口提交的文件 | 供后续下载或在线预览 |

访问日志本来是服务器保存的文本。PHP 页面如果要显示日志，普通读取和包含会走不同的处理路径。

```text
保存到磁盘的文本
├─ 读取内容 → 得到字符串 → 转义后显示
└─ 交给包含语句 → PHP 解析文件内容
```

上传接口决定文件能不能保存，包含语句决定文件内容会不会被 PHP 解析。这两处可以分布在不同的业务页面。

### 远程文件包含（RFI）

当时的 PHP 配置表里有两行和远程文件访问有关。

```text
PHP Version 5.4.31

Directive           Local Value    Master Value
allow_url_fopen     On             On
allow_url_include   On             On
```

`allow_url_fopen` 控制文件系统函数能否通过 URL 读取相应资源。`allow_url_include` 控制 `include`、`require` 能否使用相应的 URL 包装器，并依赖前者开启。当时的环境把两项都开了，`allow_url_include` 的默认值是 `Off`。[PHP 文件系统配置](https://www.php.net/manual/en/filesystem.configuration.php)

沿用第一节的算式。这里假设远端服务器先按 PHP 执行，再把输出发给本地。

```text
远端文件内容    A<?php echo 3 - 1; ?>B
远端响应正文    A2B
本地收到的内容  A2B
```

本地收到的是 HTTP 响应正文。这个例子里，远端已经把算式算完，传过来的 `A2B` 会被本地当作普通文本输出。仅凭页面上的三个字符，无法确定是哪一端执行了算式。

---

## 0x05 PHP 里的伪协议

常说的 PHP「伪协议」，在手册里的名称是流包装器（`stream wrapper`）。文件系统函数通过它可以读磁盘文件、请求正文或归档里的条目。

| 常见写法 | 指向的数据来源 |
| --- | --- |
| `file://` | 本地文件系统 |
| `php://input` | 当前请求的原始正文 |
| `php://filter` | 打开流时对数据挂载过滤器链 |
| `data://` | 直接内联写在 URI 中的数据 |
| `zip://` | ZIP 归档包内部的文件 |
| `phar://` | PHP 归档包内部的文件 |

### input 和 filter

把表中的六种写法和 `stream_get_wrappers()` 返回的名字对照，能找到五个对应的包装器。

```php
<?php
$wrappers = stream_get_wrappers();
foreach (['file', 'php', 'data', 'zip', 'phar'] as $name) {
    $found = in_array($name, $wrappers, true);
    echo $name, ' ', ($found ? 'yes' : 'no'), PHP_EOL;
}
```

```text
file yes
php yes
data yes
zip yes
phar yes
```

`input` 和 `filter` 同属 `php` 包装器。`stream_get_wrappers()` 列出当前环境已经注册的包装器。可用的操作还要看每种包装器支持什么，以及相应的 PHP 配置。[PHP 支持的协议与包装器](https://www.php.net/manual/en/wrappers.php)

### 请求正文里的 page.txt

把 `page.txt` 这 8 个字符作为纯文本放进 HTTP 请求体，末尾不加换行。

```http
Content-Type: text/plain
Content-Length: 8

page.txt
```

入口通过 `php://input` 读取请求体。

```php
<?php
$body = file_get_contents('php://input');
var_dump($body);
```

```text
string(8) "page.txt"
```

第一节的 `file_get_contents($file)` 从磁盘读回 `A<?php echo 3 - 1; ?>B`。这次 `file_get_contents()` 读取的是 `php://input`，返回请求体的 8 个字符。磁盘上的 `page.txt` 还没有被打开。[PHP 输入流](https://www.php.net/manual/en/wrappers.php.php)

---

## 0x06 自动补上的 .txt

另一个入口会在传入的名字末尾加上 `.txt`。用前面的目录单独看这一步。

```php
<?php
foreach (['page', 'page.txt'] as $page) {
    $file = __DIR__ . '/' . $page . '.txt';
    echo $file, PHP_EOL;
}
```

```text
/demo/page.txt
/demo/page.txt.txt
```

传 `page` 时，程序拼出实际存在的路径。传完整的 `page.txt`，末尾会再多一个 `.txt`。要确认 PHP 打开了什么，看的是前缀和后缀补齐后的完整路径。

![自动补后缀的原始实验页面。参数是 hello，页面显示了 hello.txt。](https://e5d9f02.webp.fi/studio/v1/6d8fd55c-cc49-4a63-90ea-bc998cb62d22.jpg)

*自动补后缀的原始实验页面。参数是 hello，页面显示了 hello.txt。*

即使路径始终以 `.txt` 结尾，第一节的算式仍会被 PHP 执行。这个页面只需要让访问者选一个预设页面，可以把文件路径交给服务器固定。

### 把页面名和文件名分开

入口只接收逻辑页面名 `page`。实际路径由服务端的白名单映射决定，`404` 表示没命中映射。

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

```text
A2B
404
404
404
```

第一组 `'page'` 命中了模板。磁盘上虽有 `page.txt`，它没有列在 `$views` 的键里，所以走 `404`。`is_string($page)` 则先排除了数组等非字符串输入。

如果 `phpinfo.txt` 里的内容只需要按原文展示，可以用 `file_get_contents()` 读取，再做 HTML 转义。

```php
<?php
$text = file_get_contents(__DIR__ . '/page.txt');
if ($text !== false) {
    echo htmlspecialchars($text, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}
```

浏览器收到的 HTML 源码如下。

```text
A&lt;?php echo 3 - 1; ?&gt;B
```

浏览器把 `&lt;` 和 `&gt;` 显示为尖括号。`A` 和 `B` 之间出现了原文里的 `echo 3 - 1;`。
