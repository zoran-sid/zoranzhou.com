---
slug: cisp-pte-sql-injection
format: essay
lang: zh-CN
author: Zoran
maturity: growing
draft: false
publication: approved
title: Web 安全基础（二）｜SQL 注入原理与回显分析
description: 同样是截断，一次发生在 XPath 报错里，另一次发生在用户表里。从引号、注释和表达式讲起，分析一次注入与二次注入、联合查询、报错注入、堆叠查询，以及布尔盲注和延时盲注。
date: 2022-05-29
tags:
  - CISP-PTE
  - Web 安全
  - SQL 注入
  - MySQL
  - SQLi-Labs
updated: 2026-12-30
---

> 2022 年 5 月归档。页面回显和报错摘自当时的 MySQL 环境。文中的短查询用来拆解表达式，行尾的注释标出计算结果。

两次碰到截断，一次是在报错信息里，另一次是在用户表里。

```text
XPath 报错    ~root@localhostroot@localhostroo
注册时提交    admin123456789
写入后读回    admin12345
```

第一行里，第三个 `root@localhost` 只显示到 `roo`。下面两行，用户名末尾的 `6789` 也不见了。一个要回头看报错，一个得重新查表。

## 0x01 数字型、字符型与闭合

用户查询里有这样一行 SQL。

```sql
SELECT * FROM users WHERE username = "$target";
```

`$target` 是程序准备替换的变量。用户名两边的双引号由程序补上。如果直接拼接，输入中的字符也有机会参与 SQL 的语法解析，改变原来那条语句的含义。

**数字型和字符型，看的是值在原语句里怎么写。** 给同一个算式加上引号，结果就变了。

```sql
SELECT 3 - 1;      -- 2
SELECT '3 - 1';    -- 3 - 1
```

第一行做减法。第二行连同中间的空格和减号一起，返回五个字符。

### 单引号大法和双引号大法

```sql
SELECT 'kobe';             -- kobe
SELECT "kobe";             -- kobe（MySQL 默认模式）
SELECT CHAR_LENGTH('kobe'); -- 4
```

启用 `ANSI_QUOTES` 后，第二行的 `"kobe"` 会被当作标识符解析。再看第三行，右边的单引号结束字符串，紧跟着的右括号结束函数调用。说到「闭合」，这两处要分开看。

### AND 大法和 OR 大法

搜索页里有一条记录，用户名是 `kobe`，`uid` 是 3。拿这两个值做比较，先让左边成立，右边不成立。

```sql
SELECT ('kobe' = 'kobe') AND (3 = 2);  -- 0
SELECT ('kobe' = 'kobe') OR  (3 = 2);  -- 1
```

`AND` 要求两个条件同时成立，`OR` 有一个成立就够了。如果这两个表达式用在 `WHERE` 里，第一条会排除这行记录，第二条会留下它。

两个运算符一起出现时，挪一下括号，结果也会变。

```sql
SELECT 1 OR 0 AND 0;      -- 1
SELECT 1 OR (0 AND 0);    -- 1
SELECT (1 OR 0) AND 0;    -- 0
```

MySQL 里 `AND` 的优先级高于 `OR`。第一行按第二行的顺序算。第三行先算出 `1 OR 0`，再拿这个 1 和最后的 0 做 `AND`，结果就变成了 0。

### 加减乘除大法

```sql
SELECT 3 - 1, 1 + 1, 2 * 1, 4 / 2;
--     2      2      2      2.0000
```

四列的数值都等于 2。最后一列按 MySQL 默认设置保留了四位小数。把 4 换成 3，`3 / 2` 的结果就是 `1.5000`。[MySQL 算术运算符](https://dev.mysql.com/doc/refman/8.4/en/arithmetic-functions.html)

## 0x02 数据库方言与注释

报错页面上常见的几段文字，能说明的事情各不相同。

```text
MySQL server version           MySQL 版本提示
Microsoft JET Database Engine  Jet 数据库引擎
ODBC                           数据库访问接口
```

单凭 `ODBC` 几个字还定不下来后端是哪种数据库。函数名也容易混淆，SQL Server 里常见 `LEN()`，MySQL 里则要分清字节数和字符数。

```sql
SELECT LENGTH('admin123456789'),      -- 14
       CHAR_LENGTH('admin123456789'); -- 14
```

开头的用户名全是 ASCII 字符，两个数字碰巧相同。换一个字试试。

```sql
SELECT LENGTH(_utf8mb4'中'),       -- 3
       CHAR_LENGTH(_utf8mb4'中');  -- 1
```

这里按 UTF-8 编码保存 SQL 文本。`中` 占三个字节，字符数仍然是 1。[MySQL 字符串函数](https://dev.mysql.com/doc/refman/8.4/en/string-functions.html)

### 四种注释

```sql
# 行注释
-- 行注释，第二个短横线后有空格
/* 普通块注释
   可以跨行 */
/*! SELECT 3 - 1 */;
```

前两种都到行尾结束。`--` 后面要求有空白或控制字符。把日志里的多行 SQL 压成一行，下一行的内容就可能落进行注释里。

最后一行多了一个感叹号，MySQL 会执行里面的算式并返回 2。去掉感叹号，算式就成了普通注释的一部分。分析原语句时，直接删掉所有块注释就可能丢掉实际参与执行的部分。[MySQL 注释语法](https://dev.mysql.com/doc/refman/8.4/en/comments.html)

分号用来分隔语句。一次能否提交多条语句，还和数据库接口有关。

## 0x03 注入点的位置与二次注入

按输入来源看，常见的位置有这几处。

```text
HTTP 请求
├─ URL 查询参数
├─ 请求体里的表单字段
└─ 请求头
   ├─ Cookie
   └─ 其他请求头字段
```

同一个用户名，可能在注册时提交，到了修改密码时才出问题。把一次注入和二次注入的过程并排记下来，差别就在中间那次存取。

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

注册和登录都成功了。修改密码以后，能用新密码登录的却是另一个账户。只翻修改密码那次请求，很容易漏掉早在注册时就提交的用户名。

如果改成按账户 ID 更新，语句可以写成下面这样。字段名仅作示意，两个 `?` 分别绑定不同的值。

```sql
UPDATE users
SET password_hash = ?
WHERE id = ?;
```

第一项是新密码的哈希值，第二项是当前登录账户的 ID。即使数据库返回「影响一行」，也得把实际更新的那行和当前账户对上。

## 0x04 有回显的 SQL 注入

### 联合查询

SQLi-Labs 里有一张页面，查询结果有三列，页面上只找得到两个数字。

```text
Welcome Dhakkan
Your Login name:2
Your Password:3
```

把结果列和页面上的位置对起来看。

```text
第 1 列    1    页面未显示
第 2 列    2    → Your Login name
第 3 列    3    → Your Password
```

这就是联合查询里说的「显示位」。`UNION` 把几个查询的结果合成一个结果集。参与合并的查询要有相同的列数，对应列的值也要能归入共同的结果类型。

```text
查询一    第 1 列    第 2 列    第 3 列
查询二    第 1 列    第 2 列    第 3 列
            ↓          ↓          ↓
结果集    第 1 列    第 2 列    第 3 列
```

用户表有几列、`SELECT` 返回几列、模板显示几列，三个数字可以各不相同。`ORDER BY` 里写列序号，数的是中间这一项，从 1 开始。

### 库名、表名、列名与数据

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

两个库里都可以有一张叫 `users` 的表。只记下 `TABLE_NAME`，下次再看到 `username` 这一列，仍然分不清它属于哪个库。

再看 `CONCAT()` 和 `GROUP_CONCAT()`。前者把几个值拼在一起，后者把同一组中多行的非空值合到一起。用刚才的 2 和 3 做个对照。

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

里层查询返回两行，外层聚合以后只剩一行。中间那个逗号是 `GROUP_CONCAT()` 默认加上的分隔符。

### 报错注入

同样是 `Welcome Dhakkan`，另一张页面在用户名和密码的位置上显示了一行黄色的报错。

```text
XPATH syntax error: '~5.5.39~'
```

`5.5.39` 出现在 XPath 的诊断文本里。`ExtractValue()` 根据 XPath 表达式提取内容，`UpdateXML()` 替换匹配到的部分。两者都要解析 XPath，解析出错时，错误信息里可能带出一部分原文。

开头第三个用户名只显示到 `roo`，也是在这里发生的。

```text
ERROR 1105 (HY000): XPATH syntax error: '~root@localhostroot@localhostroo'
```

把引号里的内容单独拿出来数。

```text
~  root@localhost  root@localhost  roo
1       14              14          3

1 + 14 + 14 + 3 = 32
```

也可以让 MySQL 直接数一遍。

```sql
SELECT CHAR_LENGTH('~root@localhostroot@localhostroo');
-- 32
```

这里的 32 只对应这次报错中引号里的内容。错误码、`XPATH syntax error` 和两边的引号都没算进去。

#### 主键重复报错

有一条带 `GROUP BY` 的 `SELECT` 报了 `Duplicate entry`。用户表里连一行数据都没插入，重复的键出在分组计数用的临时表里。

```text
读入一行 → 计算分组键 → 查找临时表
                       ├─ 已存在 → 计数加一
                       └─ 不存在 → 插入新分组
```

这里的分组表达式用到了 `RAND()`。在当时的执行过程中，查找和插入各求了一次值。

```text
查找时    第一次求值 → 键不存在
插入时    第二次求值 → 键已存在
                       ↓
                 Duplicate entry
```

同一行上的随机表达式可能被多次求值，第一次查找用的键和第二次插入用的键就可能不同。前面讲的二次注入跨过了注册和改密，这里的两次运算都在同一条查询里。[MySQL 对 RAND() 重复求值的说明](https://dev.mysql.com/doc/refman/8.4/en/mathematical-functions.html#function_rand)

#### 数值溢出报错

```sql
SELECT EXP(709);  -- 约 8.2184 × 10^307
SELECT EXP(710);
```

第二条语句的结果如下。

```text
ERROR 1690 (22003): DOUBLE value is out of range in 'exp(710)'
```

传入的 709、710 都是整数。报错里写的却是 `DOUBLE`，超出范围的是指数运算得到的双精度浮点结果。

### 堆叠查询

MySQL 客户端里，六行查询结果后面紧跟着另一条执行状态。

```text
6 rows in set (0.00 sec)

Query OK, 0 rows affected (0.02 sec)
```

前一条是查询，后一条是建表。建表成功，影响的数据行数为 0。两段输出和前面的联合查询放在一起看，就容易区分了。

```text
联合查询    两个查询块 → 一个结果集

堆叠查询    第一条语句 → 六行记录
            第二条语句 → 建表状态
```

客户端把两段都打印了出来。Web 程序如果只读了第一段，页面上就只看得见查询结果。

## 0x05 无回显的 SQL 注入

### 布尔盲注

第 8 关还能看见 `Welcome Dhakkan`，用户名和密码两行已经消失了。第 9 关又少了一处差别。

```text
                 条件成立          条件不成立
第 8 关          页面 A            页面 B
第 9 关          通用页面          通用页面
```

用 A、B 代表两种页面，借 `IF()` 把这个差别写成两行。

```sql
SELECT IF(1, 'A', 'B'), IF(0, 'A', 'B'); -- A, B
SELECT IF(1, 'A', 'A'), IF(0, 'A', 'A'); -- A, A
```

「无回显」指页面没有直接输出查询到的字段值。第一行还能从 A、B 分辨条件的真假。第二行的条件也变了，看到的却始终是 A。

### 延时盲注

第 9 关的浏览器时间线里留着这样一条记录。

```text
类型        格式    传输大小    耗时
document    html    744 字节    5062 ms
```

再看 MySQL 客户端里的另一组结果。两条语句都返回空集，耗时却差了 4 秒。

```text
Empty set (4.00 sec)
Empty set (0.00 sec)
```

`IF()` 根据条件选择分支，`SLEEP()` 在正常等待结束后返回 0。把等待时间和最后参与判断的值分开记，就能解释第一行。

```text
等待结束 → 返回 0 → 条件为假 → 该行被排除
   ↑                              ↑
已花去 4 秒                    结果仍为空
```

浏览器记录的 5062 毫秒还包括网络和 Web 程序处理请求的时间。两组数据来自不同的记录，不能直接相减来算网络耗时。

## 0x06 不同业务里的 SQL 语句

注册页、会员中心、留言板都有输入框。把表名和字段名省去，只看语句里接收数据的位置。

```text
注册用户    INSERT ... VALUES (?)     写入新值
修改资料    UPDATE ... SET ... = ?    修改字段
删除留言    DELETE ... WHERE ... = ?  确定范围
```

同一条 `UPDATE` 里还可以同时出现 `SET` 和 `WHERE`。前者决定改成什么，后者决定改哪几行。

### LIKE 与 ORDER BY

搜索页显示了这样一条结果。

```text
username: kobe
uid: 3
```

只看这条记录，等值查询和包含匹配都说得通。把搜索词缩短一个字母，差别才出来。

```sql
SELECT 'kobe' = 'kobe';      -- 1
SELECT 'kobe' LIKE '%kobe%'; -- 1

SELECT 'kobe' = 'kob';       -- 0
SELECT 'kobe' LIKE '%kob%';  -- 1
```

`%` 可以匹配零个或多个字符。后一组里，右边的 `%` 正好匹配了末尾那个 `e`。

排序用到的列序号又是另一回事。按上面两个字段的顺序，把排序语句简写成下面两种形式。

```sql
SELECT username, uid FROM users ORDER BY 2 DESC;
SELECT username, uid FROM users ORDER BY uid DESC;
```

两条都按 `uid` 降序排列。假如把查询里的 `username` 和 `uid` 对调，第一条就改成按用户名排序了。这里的 2 指结果集里的第二列。

### 参数分割和宽字节

登录表单把用户名和密码分开提交。两个字段在应用里各有一个名字，到了数据库却可能出现在同一条语句里。

```text
用户名 ─┐
        ├─ 应用拼接 → 一条 WHERE 条件
密  码 ─┘
```

前面提到的块注释，起止位置都由数据库在完整语句上识别。分析 HTTP 分割注入时，只看表单里的某一个字段，会丢掉它和另一个字段之间的那段 SQL。

宽字节注入则涉及应用和数据库如何划分字符。拿前面的 `中` 来看，同一个字在不同编码里占的字节数也不同。

```text
字符        编码       字节数
中          GBK          2
中          UTF-8        3
```

旧版 PHP 开启 `magic_quotes_gpc` 后，会在输入的引号等字符前加上反斜线。程序按单个字节加上的反斜线，在 GBK 里可能被当作双字节字符的一部分。后面的引号究竟落在字符串里还是字符串外，取决于数据库怎样解析这串字节。

## 0x07 字段长度与截断

最后回到注册时少掉的四位。`name` 的定义是 `VARCHAR(10)`，提交的名字却有 14 个字符。把第十位标出来，刚好能从这里分成两段。

```text
        前 10 位    后 4 位
提交    admin12345  6789
读回    admin12345
```

当时 MySQL 返回了这样一行。

```text
Query OK, 1 row affected, 1 warning (0.00 sec)
```

再查表，`name` 一列只剩下 `admin12345`。用两个字符串函数把保留和截掉的部分分别取出来看。

```sql
SELECT LEFT('admin123456789', 10) AS kept,
       SUBSTRING('admin123456789', 11) AS cut;
```

```text
kept          cut
admin12345    6789
```

`LEFT()`、`SUBSTRING()` 在这里用来对照前后两个值。原来那次截断发生在写入 `VARCHAR(10)` 时。

以普通单行插入、超出部分为非空格字符为例，SQL 模式不同，处理结果也不同。

| MySQL 模式 | 写入结果 |
| --- | --- |
| 非严格模式 | 截短后写入，产生警告 |
| 严格模式 | 写入报错 |

如果超出的部分全是末尾空格，`VARCHAR` 在严格模式下也会截掉多余的空格并给出警告。[MySQL 对 CHAR 和 VARCHAR 的说明](https://dev.mysql.com/doc/refman/8.4/en/char.html)

再把注册前的查重放进来。假如查重用的是完整输入，写入时发生了截断，程序前后处理的就是两个名字。

```text
注册前查重    admin123456789
写入后读回    admin12345
```

这时还得看 `name` 上有没有唯一约束，才能判断截短后重名的记录能否写进去。

开头的 XPath 报错只显示到 `roo`，少的是诊断文本里的一截。这里重新查表也找不到 `6789`。那行看起来已经成功的 `Query OK`，再往右看两个逗号，还有一句 `1 warning`。
