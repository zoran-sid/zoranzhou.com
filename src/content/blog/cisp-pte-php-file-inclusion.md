---
slug: cisp-pte-php-file-inclusion
format: essay
lang: zh-CN
author: Zoran
maturity: growing
draft: false
publication: approved
title: Web 安全基础（三）｜PHP 文件包含与流包装器
description: 一个以 .txt 结尾的文件，为什么会显示 PHP 配置表？从同一份文件的原文、输出和返回值说起，分析本地与远程文件包含、流包装器和自动补后缀的处理逻辑。
date: 2022-06-05
tags:
  - CISP-PTE
  - Web 安全
  - PHP
  - 文件包含
  - 流包装器
---

页面先打出一句英文，下面紧跟着一张很眼熟的紫色表格。

```text
Pass value to page

PHP Version 5.4.31
```

有意思的地方在文件名末尾。明明是 `.txt`，页面上却出现了 PHP 的配置表。再往回看入口文件，第一行英文是它自己输出的，下面那张表才来自被包含的文件。

## 0x01 同一个 txt 文件的两种结果

把这个页面缩小一点。保留入口文件里的英文，配置表换成上一篇用过的 `3 - 1`。在文件前后各放一个字母，方便看清 PHP 从哪里开始解析，又在哪里停下来。

```text
/demo/
├── main.php
└── page.txt
```

`page.txt` 只有一行，末尾没有换行。

```php
A<?php echo 3 - 1; ?>B
```

先看普通读取。下面每段入口代码都单独放进 `main.php` 运行一次，输出按响应原文记录。

```php
<?php
$file = __DIR__ . '/page.txt';
echo file_get_contents($file), PHP_EOL;
```

```text
A<?php echo 3 - 1; ?>B
```

再换成 `include`，把开头那句英文也加回来。

```php
<?php
echo 'Pass value to page', PHP_EOL;
include __DIR__ . '/page.txt';
```

```text
Pass value to page
A2B
```

`A` 和 `B` 原样出现在页面上，中间的算式只剩下计算结果。把这一行拆开看，恰好是三段。

```text
A                    → 原样输出 A
<?php echo 3 - 1; ?> → 执行后输出 2
B                    → 原样输出 B
```

直接请求一个文件时，Web 服务器根据配置决定交给谁处理。这里 Web 服务器已经把入口脚本交给了 PHP。执行到 `include` 时，PHP 打开第二个文件，从普通文本开始，遇到 PHP 起始标记才进入代码区。这个过程也解释了为什么两个字母都留了下来。[PHP 对 include 的说明](https://www.php.net/manual/en/function.include.php)

## 0x02 页面上是 2，返回值却是 1

把包含的结果赋给变量，顺手打出来。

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

算式的结果在第一行，`$result` 的值在第二行。

```text
page.txt 里的 echo    → 输出 2
include 表达式         → 返回 1
```

`echo` 把 2 写进了输出。`page.txt` 里没有显式的 `return`，包含成功后，`include` 默认返回整数 1。要把整段 `A2B` 存下来，可以用输出缓冲区接住它。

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

同一个文件，现在有三个值了。

| 取值的位置 | 拿到的内容 |
| --- | --- |
| `file_get_contents($file)` | 磁盘上的原文，连 PHP 标记也在 |
| `ob_get_clean()` | 执行期间产生的输出 `A2B` |
| `include $file` | 这次包含的返回值 `1` |

有个页面同时用了 `show_source()`、`include` 和 `file_get_contents()`。读到后面的字符串比较时，很容易把页面上已经显示出来的东西也算进去。其实 `show_source()` 负责把源码高亮显示，比较用的是 `file_get_contents()` 读回来的那串字符。[show_source](https://www.php.net/manual/en/function.show-source.php) 和 [file_get_contents](https://www.php.net/manual/en/function.file-get-contents.php)

## 0x03 include、require 和两种 once

### 同一份文件包含两次

```php
<?php
$file = __DIR__ . '/page.txt';
include $file;
include $file;
echo PHP_EOL;
```

```text
A2BA2B
```

换成 `include_once`。这次把两次调用的返回值都留下来。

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

第一次读进 `page.txt`，得到前面那个整数 1。第二次执行到同一个文件时，PHP 跳过了文件内容，返回布尔值 `true`。

这里特意用了 `var_dump()`。直接用 `echo` 打印两个返回值，整数 `1` 和布尔值 `true` 看上去都是 `1`，恰好把这个差别抹掉了。

再把同样两行换成 `require_once`。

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

`_once` 管的是同一次脚本执行期间有没有包含过这份文件。重新请求一次页面，又能看到一遍 `A2B`。

### 文件找不到时

目录中只有 `main.php` 和 `page.txt`。把文件名写成 `missing.txt`，在包含语句前后各留一行输出。

```php
<?php
echo "before\n";
$result = include __DIR__ . '/missing.txt';
var_dump($result);
echo "after\n";
```

省略警告里的目录和行号后，能看见下面几项。

```text
before
Warning ... No such file or directory
Warning ... Failed opening ...
bool(false)
after
```

再看 `require`。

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

两次都没有走到 `after`。PHP 8 起，`require` 失败会抛出 `Error`，这里没有捕获它。原来那个 PHP 5 入口脚本开头还有一句 `error_reporting(0)`。只看浏览器里有没有打印警告，很容易把「执行到了哪一行」也一起看漏。[PHP 对 require 失败行为的说明](https://www.php.net/manual/en/function.require.php)

## 0x04 本地文件包含与远程文件包含

开头的页面把 `page` 交给了包含语句。另一个入口用的是 `file`，没有指定文件时，页面直接显示入口脚本的源码。把两处的执行顺序放在一起看。

```text
入口一    打印 Pass value to page
          └─ 指定了 page → 包含对应文件

入口二    检查 file
          ├─ 已设置 → 包含对应文件
          └─ 未设置 → 显示入口源码
```

前面的 `/demo/main.php` 把路径写死了。这里，访问者提交的值参与了文件选择。如果程序允许这个值决定原本不该由访问者选择的文件，就出现了文件包含漏洞。

### 本地文件包含（LFI）

「本地」指运行 PHP 的那台服务器。日志、会话文件和上传的附件都有可能存放在这台机器上，写入它们的程序却各不相同。

| 文件 | 内容从哪里来 | 正常用途 |
| --- | --- | --- |
| 访问日志 | Web 服务器记录的请求信息 | 查阅请求和响应情况 |
| 文件型 Session | 应用保存的会话状态 | 在请求之间恢复状态 |
| 上传的附件 | 用户提交的文件 | 下载或预览 |

拿访问日志来说，一条记录写进日志时，Web 服务器只是在记下这次请求。后面如果有 PHP 页面需要显示这段记录，选用哪个读取方式，就会出现第一节里的区别。

```text
保存到磁盘的文本
├─ 读取内容 → 得到字符串 → 转义后显示
└─ 交给包含语句 → PHP 解析文件内容
```

上传和包含也经常出现在同一个例子里。上传功能决定哪些文件能存下来，包含语句决定其中哪些内容会被 PHP 解析。这两处可以分属两个完全不同的页面。

### 远程文件包含（RFI）

再看开头那张紫色表格。这里摘出当时的两行配置。

```text
PHP Version 5.4.31

Directive           Local Value    Master Value
allow_url_fopen     On             On
allow_url_include   On             On
```

`allow_url_fopen` 管理支持 URL 的文件访问，`allow_url_include` 进一步涉及包含语句对相应 URL 包装器的使用。后者依赖前者。上面两行记录的是当时这台机器的配置。`allow_url_include` 的默认值是 `Off`。[PHP 文件系统配置](https://www.php.net/manual/en/filesystem.configuration.php)

以第一节的减法为例，假设远端把那一行内容作为 PHP 执行，再将结果发回来。

```text
远端文件内容    A<?php echo 3 - 1; ?>B
远端响应正文    A2B
本地收到的内容  A2B
```

本地 PHP 读到的是 HTTP 响应正文。减法在远端已经算完了，响应里只剩三个普通字符。本地再解析这一遍，页面上仍然是 `A2B`。单凭最后这三个字符，分不清算式究竟在哪台机器上执行。

## 0x05 PHP 里的伪协议

平时说的 PHP「伪协议」，在手册里可以查到对应的名字，`stream wrapper`，流包装器。前面读的是磁盘上的文件，换一种流，读到的也可能是请求正文。

| 常见写法 | 对应的内容 |
| --- | --- |
| `file://` | 本地文件系统 |
| `php://input` | 当前请求的原始正文 |
| `php://filter` | 打开流时对数据应用过滤器 |
| `data://` | 直接写在 URI 里的数据 |
| `zip://` | ZIP 归档里的文件 |
| `phar://` | PHP 归档里的文件 |

### input 和 filter

有个细节很容易数错。把上面六行拿去和 `stream_get_wrappers()` 的结果一一对照，只能找到五个对应的名字。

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

`input` 和 `filter` 都在 `php` 下面。这个列表记录当前环境已经注册的包装器。具体能用它做什么，还要看包装器本身支持的操作和对应的配置。[PHP 支持的协议与包装器](https://www.php.net/manual/en/wrappers.php)

### 请求正文里的 page.txt

把 `page.txt` 这八个字符当作纯文本放进请求正文，末尾不加换行。

```http
Content-Type: text/plain
Content-Length: 8

page.txt
```

入口脚本只做一次读取。

```php
<?php
$body = file_get_contents('php://input');
var_dump($body);
```

```text
string(8) "page.txt"
```

第一节里的 `file_get_contents($file)` 读回了 `A<?php echo 3 - 1; ?>B`。同样调用 `file_get_contents()`，这次返回的是正文里的八个字符。请求正文写了什么，`php://input` 就读到什么。到这一行为止，程序还没有打开磁盘上的 `page.txt`。[PHP 输入流](https://www.php.net/manual/en/wrappers.php.php)

## 0x06 自动补上的 .txt

另一个页面有个很明显的特点，程序总会在传入的名字后面补上 `.txt`。用前面的目录把拼接过程单独写出来。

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

传 `page` 时，程序刚好拼出磁盘上那份文件的路径。传完整的 `page.txt`，末尾反倒多出了一截。前缀和后缀都是程序补上的，只盯着输入框里的名字，看不出最后交给 PHP 的路径。

即使每次都得到一个以 `.txt` 结尾的名字，第一节里的减法照样会执行。这个页面真正需要让访问者选择的，其实只有哪一页。

### 把页面名和文件名分开

给入口留一个页面名 `page`，文件路径由程序指定。下面用 `404` 这三个字符标出没有匹配到页面的分支。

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

四次调用里，只有第一次选中了模板。第二次传的 `page.txt` 恰好是磁盘上真实存在的文件，照样落进了 `404` 分支。它没有出现在 `$views` 的键里。

再回来看开头的 `phpinfo.txt`。如果这个页面只需要展示一段文字，连模板选择都可以省掉。把第一节读回来的原文转义后，直接显示在页面里。

```php
<?php
$text = file_get_contents(__DIR__ . '/page.txt');
if ($text !== false) {
    echo htmlspecialchars($text, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}
```

```text
A&lt;?php echo 3 - 1; ?&gt;B
```

上面是发给浏览器的 HTML 源码。浏览器把 `&lt;` 和 `&gt;` 显示为尖括号。这一次，`A` 和 `B` 中间终于能看见那句 `echo 3 - 1;` 了。
