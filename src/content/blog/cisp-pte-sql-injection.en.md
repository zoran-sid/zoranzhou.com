---
slug: cisp-pte-sql-injection-en
format: essay
lang: en
author: Zoran
maturity: growing
draft: false
publication: approved
title: SQL Injection and Response Analysis
description: An XPath error cuts off a message. A database column cuts off a username. The two cases illustrate how to tell what a query returned from what the application stored.
date: 2022-05-29
tags:
  - CISP-PTE
  - Web Security
  - SQL Injection
  - MySQL
  - SQLi-Labs
updated: 2026-12-30
translationKey: blog-793a9c76a568
translation:
  provider: deepl
  sourceHash: 44a6806d8cfec11792e7ec6959887094ba860bb493e24a66f43632b1d2a743e8
  outputHash: 13ff463a37f9414c9e857ce94768bdf9bb26d1b8207a5628fbb393cc1358599e
  rulesVersion: deepl-natural-context-export-v3
  translatedAt: 2026-12-31T12:09:49.819Z
---

Truncation occurred twice: once in the XPath error and once in the user table.

```text
XPath error    ~root@localhostroot@localhostroo
Submitted    admin123456789
Stored    admin12345
```

The third instance, `root@localhost`, stopped after displaying `roo`. The username submitted during registration was missing the trailing `6789`. In the first case, count the characters in the error message; in the second, look up the value in the table again.

---

## 0x01 Numeric Types, Character Types, and Closure

Let’s start by examining an SQL query that retrieves a record by username.

```sql
SELECT * FROM users WHERE username = "$target";
```

The program replaces `$target` with the username and automatically adds double quotes on either side. When concatenating directly, characters from the input are also passed to the database for parsing, which could alter the meaning of the entire statement.

To distinguish between numeric and character types, you need to consider the position of the value within the original statement. Enclosing the same expression in quotes changes the evaluation result.

```sql
SELECT 3 - 1;      -- 2
SELECT '3 - 1';    -- 3 - 1
```

The first line performs subtraction. The second line preserves the spaces and the minus sign, returning the original 5 characters.

### Single and Double Quotes

```sql
SELECT 'kobe';              -- kobe
SELECT "kobe";              -- kobe (default MySQL mode)
SELECT CHAR_LENGTH('kobe'); -- 4
```

By default, MySQL allows both single and double quotes to delimit strings. When `ANSI_QUOTES` is enabled, the `"kobe"` in the second line will be interpreted as an identifier. Looking at the third line, the single quote closes the string, and the right parenthesis ends the function call.

### AND, OR, and Operator Precedence

Suppose the username is `kobe` and the `uid` is `3`. The left side of this comparison holds true, but the right side does not.

```sql
SELECT ('kobe' = 'kobe') AND (3 = 2);  -- 0
SELECT ('kobe' = 'kobe') OR  (3 = 2);  -- 1
```

`AND` requires both conditions to be true, while `OR` requires only one condition to be true. When placed in the `WHERE` clause, the first condition excludes this record, while the second condition keeps it.

When two operators appear simultaneously, check where the parentheses are placed.

```sql
SELECT 1 OR 0 AND 0;      -- 1
SELECT 1 OR (0 AND 0);    -- 1
SELECT (1 OR 0) AND 0;    -- 0
```

MySQL evaluates the `AND` operator first, so the results of the first and second lines are the same. For the third line, it first evaluates `1 OR 0`, which yields `1`, and then performs an `AND` operation on that result and the final `0`.

### Arithmetic Expressions

```sql
SELECT 3 - 1, 1 + 1, 2 * 1, 4 / 2;
--     2      2      2      2.0000
```

The values in all four columns are equal to `2`. The last column retains four decimal places according to the MySQL default setting. Replace `4` with `3`; `3 / 2` yields `1.5000`. [MySQL arithmetic operator](https://dev.mysql.com/doc/refman/8.4/en/arithmetic-functions.html)

---

## 0x02 Database Dialects and Comments

These different types of prompts in the error message correspond to different pieces of information.

```text
MySQL server version           MySQL version banner
Microsoft JET Database Engine  Jet database engine
ODBC                           Database access interface
```

`ODBC` should only describe the access interface. `LEN()` is commonly used in SQL Server, while in MySQL, a distinction must be made between the number of bytes and the number of characters.

```sql
SELECT LENGTH('admin123456789'),      -- 14
       CHAR_LENGTH('admin123456789'); -- 14
```

The usernames at the beginning consist entirely of ASCII characters, and the numbers returned by the two functions are identical. Let’s try substituting a different Chinese character and see what happens.

```sql
SELECT LENGTH(_utf8mb4'中'),       -- 3
       CHAR_LENGTH(_utf8mb4'中');  -- 1
```

In UTF-8 encoding, `中` occupies 3 bytes, and the character count is `1`. [MySQL string functions](https://dev.mysql.com/doc/refman/8.4/en/string-functions.html)

### Four types of comments

```sql
# Line comment
-- Line comment with a space after the second dash
/* Block comments
   can span lines */
/*! SELECT 3 - 1 */;
```

The first two types of comments end at the end of the line. A `--` must be followed by a space or a control character. When reviewing logs, preserve the original line breaks, as whether the next line falls within a comment depends on its position.

`/*! ... */` is an executable comment in MySQL. The expression in the example returns `2`; removing the exclamation mark turns it into a regular block comment. When analyzing statements, the content within this type of comment must be retained to see the full SQL that is actually executed. [MySQL Comment Syntax](https://dev.mysql.com/doc/refman/8.4/en/comments.html)

`;` is used to delimit statements. The number of statements that can be executed in a single call depends on the database driver and interface configuration.

---

## 0x03 Location of the Injection Point and Second-Order Injection

Based on the HTTP input source, these locations can be identified.

```text
HTTP request
├─ URL query parameters
├─ Form fields in the body
└─ Headers
   ├─ Cookie
   └─ Other headers
```

In the second injection, the username submitted during registration is first saved and is not retrieved until the password is changed, at which point it is concatenated into another SQL statement.

```text
First-order injection
Input → concatenate into SQL → query semantics change

Second-order injection
Registration → store username
              ↓
Login → read account
              ↓
Password change → reuse username in SQL → UPDATE condition changes
```

In this example, both registration and login were successful. However, after changing the password, the new password was written to a different account. If you only examine the password-change request, it’s easy to overlook the username saved during registration.

When fixing the issue, update based on the current account’s ID, with the two `?`s bound to their respective values. Field names are for illustrative purposes only.

```sql
UPDATE users
SET password_hash = ?
WHERE id = ?;
```

The first placeholder binds the new password hash, and the second binds the account ID for the current session. During acceptance testing, check the row where the change occurred using the primary key.

---

## 0x04 SQL Injection with Visible Output

### UNION Queries

This level of SQLi-Labs returns three columns, but the page displays only two numbers.

```text
Welcome Dhakkan
Your Login name:2
Your Password:3
```

Align the two locations on the page with the corresponding result columns.

```text
Column 1    1    Hidden
Column 2    2    → Your Login name
Column 3    3    → Your Password
```

The columns actually displayed on the page are commonly referred to as “display columns.” `UNION` merges multiple query blocks into a single result set; each query block must have the same number of columns, and the data types of the corresponding columns must be compatible.

```text
Query 1    Column 1    Column 2    Column 3
Query 2    Column 1    Column 2    Column 3
            ↓          ↓          ↓
Result    Column 1    Column 2    Column 3
```

> The number of columns in a table, the number of columns returned by a `SELECT` query, and the number of columns displayed in a template must be considered separately. The column indices following `ORDER BY` start at `1` and correspond to the number of columns in the `SELECT` result.

### Database name, table name, column name, and data

Table and column names in `INFORMATION_SCHEMA` are identified by these fields.

```text
INFORMATION_SCHEMA
├─ TABLES
│  ├─ TABLE_SCHEMA    Schema
│  └─ TABLE_NAME      Table
└─ COLUMNS
   ├─ TABLE_SCHEMA    Schema
   ├─ TABLE_NAME      Table
   └─ COLUMN_NAME     Column
```

Both databases could have a table named `users`. If you only keep `TABLE_NAME`, you won’t be able to tell which database `username` belongs to the next time you see it.

`CONCAT()` concatenates multiple values within a single row, while `GROUP_CONCAT()` combines non-empty values from multiple rows within the same group. Compare this with `2` and `3` above.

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

The inner query returns two rows, and the outer `GROUP_CONCAT()` function combines them into a single row. The comma in the middle is the default delimiter.

### Error injection

Another `Welcome Dhakkan` page displays a yellow error message that occupies the exact space where the username and password were originally displayed.

```text
XPATH syntax error: '~5.5.39~'
```

A syntax error in the XPath revealed the database version number `5.5.39`. `ExtractValue()` extracts content based on XPath, while `UpdateXML()` replaces matching fragments. Both functions encountered errors while parsing the XPath; the diagnostic text may quote a portion of the original text.

The third username at the beginning is truncated to `roo`—this is also a similar type of diagnosis.

```text
ERROR 1105 (HY000): XPATH syntax error: '~root@localhostroot@localhostroo'
```

Count the contents inside the quotation marks separately.

```text
~  root@localhost  root@localhost  roo
1       14              14          3

1 + 14 + 14 + 3 = 32
```

Let MySQL count again.

```sql
SELECT CHAR_LENGTH('~root@localhostroot@localhostroo');
-- 32
```

`32` refers to the number of characters inside the quotation marks; error codes, `XPATH syntax error:`, and the quotation marks on either side are not included in this count.

#### Primary key duplication error

This `SELECT ... GROUP BY` example returned a `Duplicate entry` error. The duplicate was in the group key of the internal temporary table; no new data was inserted into the user table.

```text
Read row → compute group key → check temporary table
                       ├─ Found → increment count
                       └─ Missing → insert group
```

The grouping expression at that time used `RAND()`, and the value was retrieved and inserted once each.

```text
Lookup    First evaluation → key absent
Insert    Second evaluation → key present
                       ↓
                 Duplicate entry
```

Two evaluations may yield different keys. During the lookup, the key does not yet exist, but during the insertion, it collides with an existing group. Both evaluations occur within the same query. A secondary injection, however, must span the business operations of saving and subsequent reference. [MySQL’s explanation of repeated evaluations of RAND()](https://dev.mysql.com/doc/refman/8.4/en/mathematical-functions.html#function_rand)

#### Numeric overflow error

```sql
SELECT EXP(709);  -- about 8.2184 × 10^307
SELECT EXP(710);
```

The second statement reported a value out of range.

```text
ERROR 1690 (22003): DOUBLE value is out of range in 'exp(710)'
```

The input values `709` and `710` are both integers. The value that exceeds the range is the double-precision floating-point result calculated by `EXP()`, which is why the error message specifies `DOUBLE`.

![Original MySQL terminal log. EXP(709) returns a numerical result, while EXP(710) reports a double-precision floating-point out-of-range error.](https://e5d9f02.webp.fi/studio/v1/15541f8b-9dff-4745-86b8-a66190e9273e.jpg)

*Original MySQL terminal logs. EXP(709) returns a numerical result, while EXP(710) reports a double-precision floating-point value out of range.*

### Stacked Queries

The MySQL client first displayed six rows of records, then returned an execution status.

```text
6 rows in set (0.00 sec)

Query OK, 0 rows affected (0.02 sec)
```

The first query returns records, while the second indicates that the table creation was successful, displaying `0 rows affected`. Compare these two statuses with the result set from a join query.

```text
UNION      Two query blocks → one result set

Stacked    First statement → six rows
            Second statement → table creation status
```

The command-line client prints two result sets in sequence. If the web application only reads the first result set, the page will display only those six rows of data.

---

## 0x05 SQL Injection Without Output

### Boolean blind injection

Level 8 retains `Welcome Dhakkan`, but the two lines for the username and password have disappeared. Level 9 consistently returns the same page.

![The original page for Level 8. The welcome message is shown, but the username and password fields are not displayed.](https://e5d9f02.webp.fi/studio/v1/a352a2c3-7dc6-41b5-b025-9013fb5de884.jpg)

*The original page for Level 8. The welcome message remains on the screen, but the username and password fields are not displayed.*

```text
                 True          False
Level 8          Page A            Page B
Level 9          Same page          Same page
```

Here, `A` and `B` represent page states, and `IF()` is used to indicate the differences between the two levels.

```sql
SELECT IF(1, 'A', 'B'), IF(0, 'A', 'B'); -- A, B
SELECT IF(1, 'A', 'A'), IF(0, 'A', 'A'); -- A, A
```

Neither Level 8 nor Level 9 directly displays database fields. Level 8 distinguishes between two types of pages—`A` and `B`—while Level 9 always displays `A`.

### Time-Based Blind SQL Injection

The network timeline for Level 9 recorded a single request.

```text
Type        Format    Size        Time
document    html    744 bytes    5062 ms
```

![Original network timeline for Challenge 9. This request was recorded at 5,062 milliseconds.](https://e5d9f02.webp.fi/studio/v1/ff3a54bd-afc5-4119-8f56-ce7139240e40.jpg)

*The original network timeline for Level 9. This request was recorded at 5,062 milliseconds.*

There is another set of results in the MySQL client. Both statements returned an empty set, with a four-second difference in execution time.

```text
Empty set (4.00 sec)
Empty set (0.00 sec)
```

`IF()` selects a branch; `SLEEP()` returns `0` after the normal wait period ends. Since the wait in the first line has already occurred and the final condition remains false, the result is null.

```text
Delay ends → returns 0 → false → row excluded
   ↑                              ↑
4 seconds elapsed             Empty result
```

The browser's `5062 ms` figure also includes network and web application processing time. Since this figure and the four seconds from the client come from different logs, they cannot be subtracted to determine the network latency.

---

## 0x06 SQL Statements Across Different Business Functions

Extract the input reception points from the registration, profile modification, and message deletion processes, respectively.

```text
Register    INSERT ... VALUES (?)     New value
Edit profile    UPDATE ... SET ... = ?    Update field
Delete post    DELETE ... WHERE ... = ?  Select rows
```

The `SET` clause in an `UPDATE` statement determines what is changed, while the `WHERE` clause determines which rows are affected.

### LIKE and ORDER BY

The search page displayed this record.

```text
username: kobe
uid: 3
```

The full name is returned in both exact and contains queries. Different results are only seen when the search term is missing a single letter.

```sql
SELECT 'kobe' = 'kobe';      -- 1
SELECT 'kobe' LIKE '%kobe%'; -- 1

SELECT 'kobe' = 'kob';       -- 0
SELECT 'kobe' LIKE '%kob%';  -- 1
```

`%` matches zero or more characters. In the group on the right, the `%` matches the trailing `e`.

Next, sort the data by comparing these two fields. The following two entries yield the same result based on the current column order.

```sql
SELECT username, uid FROM users ORDER BY 2 DESC;
SELECT username, uid FROM users ORDER BY uid DESC;
```

Sort both rows in descending order by `uid`. Swap `username` and `uid` in the `SELECT` clause, and the first row will be sorted by username, since `2` refers to the second column in the result set.

### Parameter Segmentation and Wide Bytes

The form submits the username and password separately. However, after the application reads both parameters, it may place them into the same SQL statement.

```text
Username ─┐
        ├─ Concatenate → one WHERE condition
Password ─┘
```

The database recognizes block comments within the fully constructed SQL statement. If you only examine individual fields in the form, you’ll miss the SQL added by the application between two fields.

Examples of wide bytes involve how applications and databases define character boundaries based on byte counts. Take the character `中`, for example: changing the encoding will also change the number of bytes.

```text
Character   Encoding       Bytes
中          GBK          2
中          UTF-8        3
```

In older versions of PHP, enabling `magic_quotes_gpc` adds a backslash `` to characters such as quotes in user input. Applications process this escape sequence as a single-byte character, but GBK connections may interpret this backslash as part of a double-byte character. Subsequent quotes are interpreted by the database based on the actual bytes received.

---

## 0x07 Field Length and Truncation

`name` is defined as `VARCHAR(10)`, and the submitted username is 14 characters long. The first 10 characters are exactly the portion reserved for the lookup table.

```text
        First 10    Last 4
Sent    admin12345  6789
Read    admin12345
```

The MySQL client returned a warning at that time.

```text
Query OK, 1 row affected, 1 warning (0.00 sec)
```

![MySQL source and destination logs. After insertion, 1 warning was displayed; when the table was queried again, only "admin12345" remained in the "name" column.](https://e5d9f02.webp.fi/studio/v1/a755623d-abf3-41aa-896a-d2c0755ece57.jpg)

*MySQL source-to-end log. After insertion, 1 warning was displayed; when the table was queried again, only "admin12345" remained in the "name" column.*

After re-querying the table, the only value retrieved was `admin12345`. Below, use `LEFT()` and `SUBSTRING()` to list the retained and truncated portions, respectively.

```sql
SELECT LEFT('admin123456789', 10) AS kept,
       SUBSTRING('admin123456789', 11) AS cut;
```

```text
kept          cut
admin12345    6789
```

This truncation occurs when writing to `VARCHAR(10)`. For a typical single-row insert, if the characters exceeding the length are non-space characters, the result of the write operation varies depending on the SQL mode.

| MySQL Mode | Write result |
| --- | --- |
| Non-strict mode | The data was written after truncation, and a warning was generated. |
| Strict mode | The write operation was rejected, and an error was reported immediately. |

> When the excess characters consist entirely of trailing spaces, `VARCHAR` in strict mode will also truncate the excess spaces and issue a warning. [MySQL documentation on CHAR and VARCHAR](https://dev.mysql.com/doc/refman/8.4/en/char.html)

If a full-text search is performed before registration and truncation occurs during the write operation, the program is effectively processing two different names.

```text
Duplicate check    admin123456789
Stored    admin12345
```

If the truncated value has the same name as an existing record, whether it can be written depends on the UNIQUE constraint on the `name`` column.

The XPath error stops at `roo`, and the username retrieved from the table is missing `6789`. The clue for the latter write operation lies at the two commas following `Query OK`: `1 warning`.
