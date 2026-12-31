---
slug: cisp-pte-xss-csrf-en
format: essay
lang: en
author: Zoran
maturity: growing
draft: false
publication: approved
title: XSS and CSRF
description: A search page reflects the same term in two places. A profile form writes a new value. Each calls for a different security check.
date: 2022-06-19
tags:
  - CISP-PTE
  - Web Security
  - XSS
  - CSRF
  - Browser Security
updated: 2026-12-30
translationKey: blog-ccb3a985cd8d
translation:
  provider: deepl
  sourceHash: e785735d4470ccd36bfb74719fb1fcc64ac5e48e67bfd27847dcbede00739093
  outputHash: b9a368628212ae5c2599e5237a709592769e53a3ee8b16f7c215e00fefa1e58d
  rulesVersion: deepl-natural-context-export-v3
  translatedAt: 2026-12-31T12:10:07.367Z
---

The search page contains the same word twice. Open the source code: the word in the title is between two tags, while the word in the search box is enclosed in a pair of double quotes.

Browsers interpret these two types of input at their respective stages. When investigating XSS, determine at which step the data is treated as code. When investigating CSRF, verify on the server how the write operation passed validation.

---

## 0x01 Reflected XSS and Two Output Contexts

![The challenge homepage displays the submitted username, which appears in the welcome message.](https://e5d9f02.webp.fi/studio/v1/336e8068-76f9-47c5-971f-46edd5ab38a8.jpg)

*The challenge homepage displays the username from the request in the welcome message.*

A name is included in the request, and the server inserts it into the response when generating the HTML. The input is sent with the request and returned with the response—this is the data flow in **reflected XSS**.

In the second stage, the same search term appears in two locations.

![The search term "aaaaaa" appears in both the text of an `h2` element and the `value` attribute of an `input` element.](https://e5d9f02.webp.fi/studio/v1/4aa48982-3c28-4dcd-a0c6-a0b3ad0e69e1.jpg)

*The search term `aaaaaa` appears in both the text of the `h2`` and the `value`` attribute of the `input`` element.*

Extract these two lines from the response body.

```html
<h2>No results for aaaaaa</h2>
<input name="keyword" value="aaaaaa">
```

The `aaaaaa` in the first line is the element text. The double quotes in the second line mark the beginning and end of the attribute value. When verifying the two echo locations, read the title node and the search box attribute separately.

In PHP templates, HTML escaping can be applied at both of these locations. Enclose attribute values in quotes, ensuring that both single and double quotes are escaped.

```php
<?php
$keyword = 'A & B "sample"';
$safe = htmlspecialchars($keyword, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
?>
<h2><?= $safe ?></h2>
<input name="keyword" value="<?= $safe ?>">
```

The browser decodes `&amp;` and `&quot;`, so the user sees `A & B "sample"`. For URL attributes such as `href`, validate the scheme and destination separately. HTML escaping only protects the surrounding markup. [OWASP XSS Prevention Guidelines](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html)

---

## 0x02 Message Boards and Stored XSS

A “Page Request Failed” prompt pops up on the message board, and the list of messages is already visible below it.

![Pikachu message board displaying a dialog box. The text in the dialog box is a record of page behavior; based on this alone, it is impossible to determine whether a particular network request succeeded or failed.](https://e5d9f02.webp.fi/studio/v1/6457acc6-c0d4-4578-aa1c-52990bcc13e2.jpg)

*A dialog box on the Pikachu message board. To determine which request failed, you need to check the network logs.*

**Stored XSS** involves an additional save step. When a comment is submitted, the application writes it to the database. When a visitor views the list, the application writes that record into the response. When troubleshooting, you must correlate the two requests—the save and the display.

| Timing of Checks | Key Verification Points |
| --- | --- |
| Submit a comment | What content is actually stored in the database? |
| Open the list from another session | How does the server escape and output saved comments? |
| Open the same record in the admin panel | Does the backend template use a different set of output rules? |

The same comment may also appear in the admin dashboard. In testing, scenarios where the attack is delayed until triggered on a different interface are referred to as “blind attacks.” Since the front-end list and back-end list each have their own templates, the output must be verified separately.

Output regular comments as plain text. When the business requires rich text, first clearly define which tags and attributes are allowed, then process them using a dedicated HTML sanitizer. The server-side allowlist determines which formatting is ultimately retained. [OWASP’s guidance on HTML sanitization](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html#html-sanitization)

---

## 0x03 DOM-based XSS and the Second Parsing in the Browser

When investigating **DOM-based XSS**, continue reviewing the raw response in the Network tab. Even after the page loads, scripts may still write new data to the DOM.

![The initial DOM comes from the server's HTML. Page scripts can then read the data and update the DOM in real time.](https://e5d9f02.webp.fi/studio/v1/a739222c-022c-4e43-a177-a667dbf70594.jpg)

*The initial DOM comes from the HTML served by the server. Page scripts can then read the data and update the DOM in real time.*

Take the URL fragment identifier as an example. The portion following the `#` remains in the browser; the HTTP request does not send it to the server. However, page scripts can read the fragment and write it to the page. In the developer tools, the **Network tab’s Response** logs the content returned by the server, while the **Elements** tab displays the current DOM.

Assuming the page already contains a `#preview` element, use a fixed string to check the result of the text insertion.

```javascript
const output = document.querySelector('#preview');
output.textContent = '<em>sample</em>';
```

The page displays the literal text `<em>sample</em>`, and in the Elements panel, it appears as a text node. If you use `innerHTML` instead, the browser will parse this string as HTML, and `em` will become an element.

> When reviewing front-end code, trace the path from the address bar, through the JSON returned by the API, or via data already stored in the database to locate the write points (sinks). “Reflected” and “Stored” describe how data reaches the page, while “DOM-based” indicates at which stage of browser parsing the attack occurs. [OWASP’s guidance on secure DOM writes](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html#safe-sinks)

---

## 0x04 Same-Origin Policy, CORS, and Cookies

In the figure, the first two lines only changed the path and remain same-origin. The fourth line changed the port, resulting in a different outcome.

*Same-origin checks compare the protocol, host, and port.*

| Reference URL `https://app.example.test/settings` | Is it same-origin? |
| --- | --- |
| `https://app.example.test/profile` | Yes (only the path is different) |
| `https://app.example.test:8443/profile` | No (different ports) |
| `https://api.example.test/profile` | No (different hosts) |

**CORS** determines whether a page’s script can read cross-origin responses. When a request does not require a preflight check, the server may have already received the request before the browser blocks the script from reading the response. If a request requires a preflight check, the actual request will not be sent if the preflight fails.

My lab notes recorded a cross-origin error in the console. During troubleshooting, I cross-referenced the request, server logs, and response. [MDN Same-Origin Policy](https://developer.mozilla.org/en-US/docs/Web/Security/Same-origin_policy)and [CORS Explanation](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS)

- **Was the Request Sent?**
- **Did the server receive it?**
- **Can page scripts read the response?**

`HttpOnly` prevents page scripts from directly reading cookies. When certain sending conditions are met, the browser may still include this cookie in the request. `SameSite`, on the other hand, restricts the conditions under which cookies are sent in cross-site requests. The two subdomains in the table above can belong to the same “site” while being different “origins.” [MDN Set-Cookie](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie)

---

## 0x05 CSRF and Logged-In Sessions

Take saving personal information as an example. After the user logs in, the server identifies the account based on the session and then verifies whether this write operation originated from an action expected by the application.

*When saving data, there is one step each for logging in, verifying the request, and modifying permissions.*

**CSRF** protection must occur before the server writes the response. Even if the cross-origin response is unreadable to the script that initiated the request, the write operation may already have been completed. During validation, check the database or reload the data page to verify the stored values.

### The Boundary Between GET and POST

GET is typically used for reading. If a link with parameters can trigger a save operation, a user clicking the link once could potentially alter settings. In older PHP applications that use `$_REQUEST` to retrieve all values, it is necessary to verify that the router has rejected GET write requests before entering the business logic.

Even after switching to POST, the server must still validate the **session-binding token**. Browsers can also initiate cross-origin form POST requests. Origin validation can be performed by comparing the `Origin` header; when applicable, fall back to the `Referer` header. Expected origins should be derived from the application’s fixed configuration. [OWASP CSRF Protection Guidelines](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)

### Regression testing for data modifications

Use the same test account and set the initial value to “Original Nickname.” Reread the nickname after each request.

| Input Conditions | Server-side Expectations | Reread the nickname |
| --- | --- | --- |
| Logged in; use a GET request to write to the API | Reject this method | Original Nickname |
| Logged in, POST request lacks a token | Reject the write operation | Original Nickname |
| Logged in; use a token from another session for the POST request | Reject the write operation | Original Nickname |
| Logged in, POST request from the application page, token valid, and modification permissions granted | Write successful | New Nickname |

The table lists the expected results after the fix. For each item, verify the final saved value to account for cases where the write has already occurred even if the server returns an error.

---

## 0x06 Checking Two Paths on the Same Page

The “Edit” and “Post Comment” buttons on the profile page may be located very close to each other. When displaying comments, ensure the content isn’t parsed as code by the browser; the profile API must independently validate each write operation. Once a script executes within the application’s origin, relying solely on cross-site request restrictions is insufficient to prevent attacks from this angle.

![The checkpoint for XSS is where the browser processes data; the checkpoint for CSRF is where the server authorizes writes.](https://e5d9f02.webp.fi/studio/v1/11c2a779-8b23-4a51-832d-a826e338ee0e.jpg)

*The checkpoint for XSS is where the browser processes data, while the checkpoint for CSRF is where the server authorizes writes.*

Return to the initial `aaaaaa`. Check the echo output, examining the title text and input field attributes separately. Check the saved data, then read the actual values in the database again.
