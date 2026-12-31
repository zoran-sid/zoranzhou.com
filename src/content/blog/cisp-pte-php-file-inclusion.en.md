---
slug: cisp-pte-php-file-inclusion-en
format: essay
lang: en
author: Zoran
maturity: growing
draft: false
publication: approved
title: PHP File Inclusion and Arbitrary File Uploads
description: A text file produces three different values in PHP. I compare its contents, the output buffer, and the return value of include, then trace how PHP resolves a path.
date: 2022-06-05
tags:
  - CISP-PTE
  - Web Security
  - PHP
  - File Inclusion
  - Stream Wrappers
updated: 2026-12-30
translationKey: blog-9df05ee911e9
translation:
  provider: deepl
  sourceHash: f07978da67693edf6ec25294dadb75fa11d9cf83682680bc8abcb93e68b62784
  outputHash: cc1d13894658b51e013cd1ad295009b019adbc54739e477252704167baf1a4f3
  rulesVersion: deepl-natural-context-export-v3
  translatedAt: 2026-12-31T12:09:42.897Z
---

The entry page first displays the message `Pass value to page`, but below that appears a PHP configuration table. The included file is named `phpinfo.txt`.

```text
Parameter    ?page=phpinfo.txt
Output    Pass value to page

            PHP Version 5.4.31
```

The first line comes from the entry script, and the configuration table comes from `phpinfo.txt`. Although the filename ends with `.txt`, the content is still parsed by PHP.

---

## 0x01 Two Different Results for the Same TXT File

Replace the configuration table with the formula from the previous post, `3 - 1`, and keep the English hint at the entry point. Then, place a letter at each end of the included file to see which characters are output as-is.

```text
/demo/
├── main.php
└── page.txt
```

`page.txt` contains only one line, with no line break at the end.

```php
A<?php echo 3 - 1; ?>B
```

Each of the sample code snippets below is placed separately in `main.php`. Read the original text first.

```php
<?php
$file = __DIR__ . '/page.txt';
echo file_get_contents($file), PHP_EOL;
```

```text
A<?php echo 3 - 1; ?>B
```

Change it to `include` and restore the English prompt.

```php
<?php
echo 'Pass value to page', PHP_EOL;
include __DIR__ . '/page.txt';
```

```text
Pass value to page
A2B
```

`A` and `B` remain at either end, with only the result of the expression, `2`, in the middle.

```text
A                    → Print literally A
<?php echo 3 - 1; ?> → Evaluate and print 2
B                    → Print literally B
```

When a file is requested directly, the web server determines which processor to assign it to based on configuration settings such as the path. In this example, `main.php` has already been handed off to PHP. When `include` is executed, PHP begins reading the second file as plain text; when it encounters `<?php`, it parses the code; and when it encounters `?>`, it switches back to reading plain text. [PHP documentation on `include`](https://www.php.net/manual/en/function.include.php)

---

## 0x02 The page displays 2, but the return value is 1

Assign the value of the `include` expression to a variable, then print the variable.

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

The first line above is file output; the second line is `$result`.

```text
echo in page.txt    → prints 2
include expression         → returns 1
```

`echo` writes `2` to the output. Since `page.txt` does not have an explicit `return` statement, `include` returns the integer `1` when the inclusion is successful. To store the entire `A2B` segment in a variable, you can use output buffering.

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

For the same `page.txt` file, these three methods return different values.

| Value Retrieval Methods | The retrieved content |
| --- | --- |
| `file_get_contents($file)` | The literal file contents, including the `<?php ... ?>` tags. |
| `ob_get_clean()` | The buffered output from `include`, namely `A2B`. |
| `include $file` | The return value of the expression, `1`. |

> A page uses `show_source()`, `include`, and `file_get_contents()` simultaneously. `show_source()` outputs the source code with syntax highlighting, and the subsequent string comparison uses the raw text returned by `file_get_contents()`. [show_source](https://www.php.net/manual/en/function.show-source.php) and [file_get_contents](https://www.php.net/manual/en/function.file-get-contents.php)

---

## 0x03 include, require, and the two types of `once`

### Including the Same File Twice

Calling `include` twice for the same path.

```php
<?php
$file = __DIR__ . '/page.txt';
include $file;
include $file;
echo PHP_EOL;
```

The file was executed twice, and the output was concatenated.

```text
A2BA2B
```

Replace with `include_once` and retain the two return values.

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

The first time `page.txt` is loaded, it returns the integer `1`. The second time the same file is encountered, PHP skips the file content and returns the Boolean value `true`.

Using `var_dump()`, you can see the integer `1` and the boolean value `true`. When printed with `echo`, both are displayed as the character `1`.

Switch to `require_once`; this time, the output matches the return value.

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

`_once` removes duplicates only during the current execution of the script. If you make another HTTP request, `A2B` will still be output once.

### Missing Files

The directory contains only `main.php` and `page.txt`. Now change the target to the nonexistent `missing.txt` and print one line before and one line after the inclusion statement.

```php
<?php
echo "before\n";
$result = include __DIR__ . '/missing.txt';
var_dump($result);
echo "after\n";
```

The path and line number from the warning have been omitted here.

```text
before
Warning ... No such file or directory
Warning ... Failed opening ...
bool(false)
after
```

`include` issues a warning, returns `false`, and then continues to print `after`. Next, let’s look at `require`.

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

Neither version reached the `after` section. Starting with PHP 8, a failed `require` call throws a catchable `Error`, but this code lacks a `try/catch` block. The older PHP 5 entry script uses `error_reporting(0)`. When encountering such a page, you can determine which step the script reached by examining the output markers before and after the relevant section. [PHP documentation on `require` failure behavior](https://www.php.net/manual/en/function.require.php)

---

## 0x04 Local and Remote File Inclusion

The first entry point passes `page` to the include statement. The other entry point accepts `file`; if not specified, it displays the source code of the entry script.

```text
Entry 1   print Pass value to page
          └─ page set → include the selected file

Entry 2   check file
          ├─ set → include the selected file
          └─ unset → show the entry script
```

![The original page for the local file inclusion experiment. The `file` parameter points to `view.html`, and the page displays the selected content.](https://e5d9f02.webp.fi/studio/v1/84f27a5c-f6cd-4116-ab8c-fff448d72d8c.jpg)

*The original page for the local file inclusion experiment. The `file` attribute points to `view.html`, and the page displays the selected content.*

The `/demo/main.php` demo uses a fixed path. These two entry points allow parameters to influence file selection. If a visitor can select a file that the application was not originally intended to make accessible, a file inclusion vulnerability will occur.

### Local File Inclusion (LFI)

“Local” refers to the server running PHP. Access logs, session files, and uploaded attachments may all reside on this machine, yet their content may originate from different locations.

| File Type | Content Source | Normal Use |
| --- | --- | --- |
| Access Log | HTTP request information logged by the web server | Troubleshooting Request and Response Statuses |
| File-Based Sessions | Session state persisted by the application | Restoring user state across multiple requests |
| Uploaded attachments | Files submitted by users via the business interface | Available for download or online preview |

Access logs are originally text files stored on the server. If a PHP page needs to display logs, simply reading or including them will follow different processing paths.

```text
Text on disk
├─ Read → string → escape for display
└─ Include → PHP parses the contents
```

The upload interface determines whether a file can be saved, while the include statement determines whether the file’s content will be parsed by PHP. These two components can be distributed across different business pages.

### Remote File Inclusion (RFI)

At that time, the PHP configuration file contained two lines related to remote file access.

```text
PHP Version 5.4.31

Directive           Local Value    Master Value
allow_url_fopen     On             On
allow_url_include   On             On
```

`allow_url_fopen` controls whether filesystem functions can read resources via URLs. `allow_url_include` controls whether `include` and `require` can use the corresponding URL wrappers, and it depends on the former being enabled. In that environment, both were enabled; the default value for `allow_url_include` is `Off`. [PHP Filesystem Configuration](https://www.php.net/manual/en/filesystem.configuration.php)

Following the formula from Section 1, we assume here that the remote server first executes the PHP code and then sends the output to the local machine.

```text
Remote file    A<?php echo 3 - 1; ?>B
Remote response    A2B
Local input  A2B
```

What is received locally is the HTTP response body. In this example, the remote server has already evaluated the expression, and the `A2B` value sent back will be output as plain text on the local end. Based solely on the three characters displayed on the page, it is impossible to determine which end executed the expression.

---

## 0x05 Pseudo-protocols in PHP

What is commonly referred to as a PHP “pseudo-protocol” is called a `stream wrapper` in the manual. File system functions use it to read disk files, request bodies, or entries in archives.

| Common Practices | Source of the data being referenced |
| --- | --- |
| `file://` | Local file system |
| `php://input` | Raw body of the current request |
| `php://filter` | Attaching a filter chain to the data when opening a stream |
| `data://` | Data written directly inline in the URI |
| `zip://` | Files inside the ZIP archive |
| `phar://` | Files inside the PHP archive package |

### input and filter

By comparing the six notations in the table with the names returned by `stream_get_wrappers()`, you can identify five corresponding wrappers.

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

`input` and `filter` both belong to the `php` wrapper. `stream_get_wrappers()` lists the wrappers currently registered in the environment. Available operations depend on what each wrapper supports and the corresponding PHP configuration. [Protocols and Wrappers Supported by PHP](https://www.php.net/manual/en/wrappers.php)

### page.txt in the request body

Place the 8 characters `page.txt` as plain text in the HTTP request body, without a line break at the end.

```http
Content-Type: text/plain
Content-Length: 8

page.txt
```

The entry point reads the request body via `php://input`.

```php
<?php
$body = file_get_contents('php://input');
var_dump($body);
```

```text
string(8) "page.txt"
```

In Section 1, `file_get_contents($file)` reads `A<?php echo 3 - 1; ?>B` from the disk. In this instance, `file_get_contents()` reads from `php://input` and returns the 8 characters in the request body. The `page.txt` file on the disk has not yet been opened. [PHP Input Stream](https://www.php.net/manual/en/wrappers.php.php)

---

## 0x06 Automatically appended .txt

Another entry point appends `.txt` to the end of the input name. Refer to the previous section for this step.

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

When passing `page`, the program constructs an actual path. If you pass the full `page.txt`, an extra `.txt` will be appended at the end. To verify what PHP is opening, look at the complete path after the prefix and suffix have been appended.

![Original experiment page with auto-added file extensions. The parameter is "hello," and the page displays "hello.txt."](https://e5d9f02.webp.fi/studio/v1/6d8fd55c-cc49-4a63-90ea-bc998cb62d22.jpg)

*The original experiment page with automatic file extension completion. The parameter is "hello," and the page displays "hello.txt."*

Even if the path always ends with `.txt`, the expression in the first section will still be executed by PHP. This page only needs to allow visitors to select a preset page; the file path can be fixed by the server.

### Separate the page name from the file name

The input field accepts only logical page names `page`. The actual path is determined by server-side whitelist mappings; a `404` response indicates that no match was found.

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

The first group, `'page'`, matched the template. Although `page.txt` exists on disk, it is not listed as a key in `$views`, so a `404` error is returned. `is_string($page)` first filters out non-string inputs, such as arrays.

If the content in `phpinfo.txt` needs to be displayed exactly as it appears in the original file, you can use `file_get_contents()` to read it and then perform HTML escaping.

```php
<?php
$text = file_get_contents(__DIR__ . '/page.txt');
if ($text !== false) {
    echo htmlspecialchars($text, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}
```

The HTML source code received by the browser is as follows.

```text
A&lt;?php echo 3 - 1; ?&gt;B
```

The browser displays `&lt;` and `&gt;` Displayed as angle brackets.`A` and `B` The original text’s `echo 3 - 1;`.
