---
slug: cisp-pte-sql-injection
format: essay
lang: zh-CN
author: Zoran
maturity: growing
draft: false
publication: approved
title: SQL 注入原理与回显分析
description: 同样是截断，一次发生在 XPath 报错里，另一次发生在用户表里。从引号、注释和表达式讲起，分析一次注入与二次注入、联合查询、报错注入、堆叠查询，以及布尔盲注和延时盲注。
date: 2022-05-29
tags:
  - CISP-PTE
  - Web 安全
  - SQL 注入
  - MySQL
  - SQLi-Labs
updated: 2026-12-30
translationKey: blog-793a9c76a568
---

两次碰到截断。一次在 XPath 报错里，另一次在用户表里。

```text
XPath 报错    ~root@localhostroot@localhostroo
注册时提交    admin123456789
写入后读回    admin12345
```

第三个 `root@localhost` 显示到 `roo` 就停了。注册时提交的用户名则少了末尾的 `6789`。前一处要数错误信息里的字符，后一处要重新查表。

---

## 0x01 数字型、字符型与闭合

从一条按用户名查询的 SQL 看起。

```sql
SELECT * FROM users WHERE username = "$target";
```

程序会把 `$target` 替换成用户名，两侧的双引号由程序补上。直接拼接时，输入里的字符也会交给数据库解析，有机会改变整条语句的含义。

区分数字型和字符型，要看值在原语句里处于什么位置。给同一个算式加上引号，求值结果就变了。

```sql
SELECT 3 - 1;      -- 2
SELECT '3 - 1';    -- 3 - 1
```

第一行执行减法。第二行保留了空格与减号，返回原样的 5 个字符。

### 单引号大法和双引号大法

```sql
SELECT 'kobe';              -- kobe
SELECT "kobe";              -- kobe（MySQL 默认模式）
SELECT CHAR_LENGTH('kobe'); -- 4
```

MySQL 默认允许单引号和双引号界定字符串。开启 `ANSI_QUOTES` 后，第二行的 `"kobe"` 会按标识符解析。再看第三行，单引号闭合字符串，右括号结束函数调用。

### AND 大法和 OR 大法

假设用户名是 `kobe`，`uid` 是 `3`。这组比较左边成立，右边不成立。

```sql
SELECT ('kobe' = 'kobe') AND (3 = 2);  -- 0
SELECT ('kobe' = 'kobe') OR  (3 = 2);  -- 1
```

`AND` 要求两边同时成立，`OR` 有一边成立就够了。放进 `WHERE` 后，第一条排除这行记录，第二条保留它。

两个运算符同时出现时，再看括号放在哪里。

```sql
SELECT 1 OR 0 AND 0;      -- 1
SELECT 1 OR (0 AND 0);    -- 1
SELECT (1 OR 0) AND 0;    -- 0
```

MySQL 先算 `AND`，所以第一行和第二行的结果相同。第三行先算 `1 OR 0` 得到 `1`，再和最后的 `0` 做 `AND` 运算。

### 加减乘除大法

```sql
SELECT 3 - 1, 1 + 1, 2 * 1, 4 / 2;
--     2      2      2      2.0000
```

四列的数值都等于 `2`。最后一列按 MySQL 默认设置保留四位小数。把 `4` 换成 `3`，`3 / 2` 会得到 `1.5000`。[MySQL 算术运算符](https://dev.mysql.com/doc/refman/8.4/en/arithmetic-functions.html)

---

## 0x02 数据库方言与注释

报错里的这几种提示，对应着不同的信息。

```text
MySQL server version           MySQL 版本提示
Microsoft JET Database Engine  Jet 数据库引擎
ODBC                           数据库访问接口
```

`ODBC` 只说明访问接口。SQL Server 里常见 `LEN()`，MySQL 里要区分字节数和字符数。

```sql
SELECT LENGTH('admin123456789'),      -- 14
       CHAR_LENGTH('admin123456789'); -- 14
```

开头的用户名全部由 ASCII 字符组成，两个函数返回的数字相同。换一个汉字再看。

```sql
SELECT LENGTH(_utf8mb4'中'),       -- 3
       CHAR_LENGTH(_utf8mb4'中');  -- 1
```

UTF-8 编码下，`中` 占 3 个字节，字符数是 `1`。[MySQL 字符串函数](https://dev.mysql.com/doc/refman/8.4/en/string-functions.html)

### 四种注释

```sql
# 行注释
-- 行注释，第二个短横线后有空格
/* 普通块注释
   可以跨行 */
/*! SELECT 3 - 1 */;
```

前两种注释都到行尾结束。`--` 后要跟空白或控制字符。检查日志时要保留原有换行，因为下一行是否落进注释取决于它的位置。

`/*! ... */` 是 MySQL 的可执行注释。示例里的算式返回 `2`，去掉感叹号后会变成普通块注释。分析语句时，保留这种注释里的内容才能看全实际参与执行的 SQL。[MySQL 注释语法](https://dev.mysql.com/doc/refman/8.4/en/comments.html)

`;` 用来分隔语句。一次调用能执行几条，还取决于数据库驱动和接口配置。

---

## 0x03 注入点的位置与二次注入

按 HTTP 输入来源，可以找到这些位置。

```text
HTTP 请求
├─ URL 查询参数
├─ 请求体里的表单字段
└─ 请求头
   ├─ Cookie
   └─ 其他请求头字段
```

二次注入中，注册时提交的用户名先被保存，直到修改密码时才被取出来拼进另一条语句。

```text
一次注入
输入 → 拼接当前 SQL → 语句含义改变

二次注入
注册 → 用户名写入数据库
              ↓
登录 → 读出账户资料
              ↓
改密 → 再次拼接用户名 → UPDATE 条件改变
```

这个例子里，注册和登录都成功了。改密之后，新密码却写到了另一个账户。只查改密那次请求，容易漏掉注册时保存的用户名。

修复时按当前账户的 ID 更新，两个 `?` 分别绑定各自的值。字段名仅作示意。

```sql
UPDATE users
SET password_hash = ?
WHERE id = ?;
```

第一个占位符绑定新密码哈希，第二个绑定当前会话的账户 ID。验收时按主键检查发生变化的那一行。

---

## 0x04 有回显的 SQL 注入

### 联合查询

SQLi-Labs 的这一关返回三列，页面显示了两个数字。

```text
Welcome Dhakkan
Your Login name:2
Your Password:3
```

把页面上的两个位置和结果列对在一起。

```text
第 1 列    1    页面未显示
第 2 列    2    → Your Login name
第 3 列    3    → Your Password
```

页面实际显示的列，就是常说的「显示位」。`UNION` 把多个查询块合并成一个结果集，各查询块要有相同的列数，对应列的类型也要能合并。

```text
查询一    第 1 列    第 2 列    第 3 列
查询二    第 1 列    第 2 列    第 3 列
            ↓          ↓          ↓
结果集    第 1 列    第 2 列    第 3 列
```

> 表有多少列、`SELECT` 返回多少列、模板画出多少列，要分别看。`ORDER BY` 后面的列序号从 `1` 开始，按 `SELECT` 的结果列数。

### 库名、表名、列名与数据

`INFORMATION_SCHEMA` 中的表名和列名由这些字段标识。

```text
INFORMATION_SCHEMA
├─ TABLES
│  ├─ TABLE_SCHEMA    库名
│  └─ TABLE_NAME      表名
└─ COLUMNS
   ├─ TABLE_SCHEMA    库名
   ├─ TABLE_NAME      表名
   └─ COLUMN_NAME     列名
```

两个数据库都可以有一张叫 `users` 的表。只保留 `TABLE_NAME`，下次看到 `username` 时就分不清它属于哪个库。

`CONCAT()` 把一行里的多个值接起来，`GROUP_CONCAT()` 则将同一组中多行的非空值合到一起。用前面的 `2` 和 `3` 对照。

```sql
SELECT CONCAT(2, 3);  -- 23
```

```sql
SELECT GROUP_CONCAT(n ORDER BY n) AS result
FROM (
    SELECT 2 AS n
    UNION
    SELECT 3 AS n
) AS numbers;
```

```text
result
2,3
```

内层查询返回两行，外层 `GROUP_CONCAT()` 把它们合成一行。中间的逗号是默认分隔符。

### 报错注入

另一张 `Welcome Dhakkan` 页面有一行黄色报错，正好占着原先显示用户名和密码的位置。

```text
XPATH syntax error: '~5.5.39~'
```

XPath 的语法错误里带出了数据库版本号 `5.5.39`。`ExtractValue()` 按 XPath 提取内容，`UpdateXML()` 则替换匹配片段。两者解析 XPath 时出错，诊断文本可能引用一部分原文。

开头第三个用户名只显示到 `roo`，也是同一类诊断。

```text
ERROR 1105 (HY000): XPATH syntax error: '~root@localhostroot@localhostroo'
```

单独数引号里的内容。

```text
~  root@localhost  root@localhost  roo
1       14              14          3

1 + 14 + 14 + 3 = 32
```

再让 MySQL 数一次。

```sql
SELECT CHAR_LENGTH('~root@localhostroot@localhostroo');
-- 32
```

`32` 是引号内部的字符数，错误码、`XPATH syntax error:` 和两侧引号另算。

#### 主键重复报错

这个 `SELECT ... GROUP BY` 例子报了 `Duplicate entry`。重复的是内部临时表里的分组键，用户表里没有插入新数据。

```text
读入一行 → 计算分组键 → 查找临时表
                       ├─ 已存在 → 计数加一
                       └─ 不存在 → 插入新分组
```

当时的分组表达式用了 `RAND()`，查找和插入各求了一次值。

```text
查找时    第一次求值 → 键不存在
插入时    第二次求值 → 键已存在
                       ↓
                 Duplicate entry
```

两次求值可能得到不同的键。查找时键还不存在，插入时却撞上了已有分组。这两次求值都发生在同一条查询中。二次注入则要跨过保存和再次引用的业务操作。[MySQL 对 RAND() 重复求值的说明](https://dev.mysql.com/doc/refman/8.4/en/mathematical-functions.html#function_rand)

#### 数值溢出报错

```sql
SELECT EXP(709);  -- 约 8.2184 × 10^307
SELECT EXP(710);
```

第二条语句报出了数值超出范围。

```text
ERROR 1690 (22003): DOUBLE value is out of range in 'exp(710)'
```

传入的 `709`、`710` 都是整数。超出范围的是 `EXP()` 算出的双精度浮点结果，所以错误里写的是 `DOUBLE`。

![原始 MySQL 终端记录。EXP(709) 有数值结果，EXP(710) 报双精度浮点数超出范围。](https://e5d9f02.webp.fi/studio/v1/15541f8b-9dff-4745-86b8-a66190e9273e.jpg)

*原始 MySQL 终端记录。EXP(709) 有数值结果，EXP(710) 报双精度浮点数超出范围。*

### 堆叠查询

MySQL 客户端先显示六行记录，随后又返回了一条执行状态。

```text
6 rows in set (0.00 sec)

Query OK, 0 rows affected (0.02 sec)
```

前一条查询返回记录，后一条建表成功，显示 `0 rows affected`。把这两个状态和联合查询的一个结果集对起来看。

```text
联合查询    两个查询块 → 合并为一个结果集

堆叠查询    第一条语句 → 六行记录
            第二条语句 → 建表状态
```

命令行客户端依次打印两段结果。如果 Web 程序只读了第一个结果集，页面就只有那六行数据。

---

## 0x05 无回显的 SQL 注入

### 布尔盲注

第 8 关保留了 `Welcome Dhakkan`，用户名和密码两行已经消失。第 9 关则统一返回同一个页面。

![第 8 关的原始页面。画面保留欢迎语，用户名和密码字段没有显示。](https://e5d9f02.webp.fi/studio/v1/a352a2c3-7dc6-41b5-b025-9013fb5de884.jpg)

*第 8 关的原始页面。画面保留欢迎语，用户名和密码字段没有显示。*

```text
                 条件成立          条件不成立
第 8 关          页面 A            页面 B
第 9 关          通用页面          通用页面
```

这里用 `A`、`B` 代表页面状态，借 `IF()` 表示两关的差异。

```sql
SELECT IF(1, 'A', 'B'), IF(0, 'A', 'B'); -- A, B
SELECT IF(1, 'A', 'A'), IF(0, 'A', 'A'); -- A, A
```

两关都没有直接显示数据库字段。第 8 关还能区分 `A`、`B` 两种页面，第 9 关始终显示 `A`。

### 延时盲注

第 9 关的网络时间线记下了一次请求。

```text
类型        格式    传输大小    耗时
document    html    744 字节    5062 ms
```

![第 9 关的原始网络时间线。该次请求记录为 5062 毫秒。](https://e5d9f02.webp.fi/studio/v1/ff3a54bd-afc5-4119-8f56-ce7139240e40.jpg)

*第 9 关的原始网络时间线。该次请求记录为 5062 毫秒。*

MySQL 客户端里另有一组结果。两条语句都返回空集，耗时相差四秒。

```text
Empty set (4.00 sec)
Empty set (0.00 sec)
```

`IF()` 选择分支，`SLEEP()` 正常等待结束后返回 `0`。第一行的等待已经发生，最终的条件仍为假，所以结果为空。

```text
等待结束 → 返回 0 → 条件为假 → 该行被排除
   ↑                              ↑
已花去 4 秒                    结果仍为空
```

浏览器的 `5062 ms` 还包括网络和 Web 应用处理时间。它和客户端里的四秒来自不同记录，无法相减得到网络耗时。

---

## 0x06 不同业务里的 SQL 语句

从注册、资料修改和删除留言里，分别取出接收输入的位置。

```text
注册用户    INSERT ... VALUES (?)     写入新值
修改资料    UPDATE ... SET ... = ?    修改字段
删除留言    DELETE ... WHERE ... = ?  确定范围
```

一条 `UPDATE` 里的 `SET` 决定改成什么，`WHERE` 决定改哪几行。

### LIKE 与 ORDER BY

搜索页显示了这条记录。

```text
username: kobe
uid: 3
```

完整的名字在等值查询和包含匹配里都能返回。搜索词少一个字母时，才会看到不同结果。

```sql
SELECT 'kobe' = 'kobe';      -- 1
SELECT 'kobe' LIKE '%kobe%'; -- 1

SELECT 'kobe' = 'kob';       -- 0
SELECT 'kobe' LIKE '%kob%';  -- 1
```

`%` 可匹配零个或多个字符。后一组里，右侧的 `%` 匹配了末尾的 `e`。

再用这两个字段对照排序。下面两条按当前列序得到同样的结果。

```sql
SELECT username, uid FROM users ORDER BY 2 DESC;
SELECT username, uid FROM users ORDER BY uid DESC;
```

两条都按 `uid` 降序。把 `SELECT` 里的 `username` 和 `uid` 对调，第一条就改按用户名排序，因为 `2` 指的是结果集的第二列。

### 参数分割与宽字节

表单分开提交用户名和密码。应用读取两个参数后，却可能把它们放进同一条 SQL。

```text
用户名 ─┐
        ├─ 应用拼接 → 一条 WHERE 条件
密  码 ─┘
```

数据库在拼好的整条语句上识别块注释。只看表单中的单个字段，会漏掉两个字段之间由应用加上的 SQL。

宽字节的例子涉及应用和数据库如何给字节划分字符边界。还是拿 `中` 来看，换一种编码，字节数也会变。

```text
字符        编码       字节数
中          GBK          2
中          UTF-8        3
```

旧版 PHP 开启 `magic_quotes_gpc` 后，会给输入中的引号等字符加上反斜线 `\`。应用按单字节处理转义，GBK 连接却可能把这个反斜线当作双字节字符的一部分。后续的引号由数据库按实际收到的字节解释。

---

## 0x07 字段长度与截断

`name` 定义为 `VARCHAR(10)`，提交的用户名有十四个字符。前十位正好是查表时留下的部分。

```text
        前 10 位    后 4 位
提交    admin12345  6789
读回    admin12345
```

当时的 MySQL 客户端返回了一条警告。

```text
Query OK, 1 row affected, 1 warning (0.00 sec)
```

![MySQL 原始终端记录。插入后提示 1 warning，重新查表时 name 只剩 admin12345。](https://e5d9f02.webp.fi/studio/v1/a755623d-abf3-41aa-896a-d2c0755ece57.jpg)

*MySQL 原始终端记录。插入后提示 1 warning，重新查表时 name 只剩 admin12345。*

重新查表，只读回 `admin12345`。下面用 `LEFT()` 和 `SUBSTRING()` 分别列出保留和截掉的部分。

```sql
SELECT LEFT('admin123456789', 10) AS kept,
       SUBSTRING('admin123456789', 11) AS cut;
```

```text
kept          cut
admin12345    6789
```

这次截断发生在写入 `VARCHAR(10)` 时。对于普通单行插入，如果超出长度的是非空格字符，SQL 模式不同，写入结果也不同。

| MySQL 模式 | 写入结果 |
| --- | --- |
| 非严格模式 | 截断后写入，并产生警告（warning） |
| 严格模式 | 拒绝写入，直接报错 |

> 超出的字符全是末尾空格时，严格模式下的 `VARCHAR` 也会截掉多余空格并给出警告。[MySQL 对 CHAR 和 VARCHAR 的说明](https://dev.mysql.com/doc/refman/8.4/en/char.html)

如果注册前按完整输入查重，写入时又发生截断，程序前后处理的就是两个名字。

```text
注册前查重    admin123456789
写入后读回    admin12345
```

截断后和现有记录重名时，能否写入还取决于 `name` 上的唯一约束（UNIQUE Constraint）。

XPath 报错停在 `roo`，查表读回的用户名则少了 `6789`。后一处写入的线索就在 `Query OK` 后面两个逗号处，`1 warning`。
