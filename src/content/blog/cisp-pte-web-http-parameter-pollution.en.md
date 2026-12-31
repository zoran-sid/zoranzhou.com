---
slug: cisp-pte-web-http-parameter-pollution-en
format: essay
lang: en
author: Zoran
maturity: growing
draft: false
publication: approved
title: Information Gathering and HTTP Parameter Pollution Analysis
description: A PHP version appears twice in one response. I trace what the headers reveal and show how different parsers handle repeated HTTP parameters.
date: 2022-05-29
tags:
  - CISP-PTE
  - Web Security
  - Information Gathering
  - HTTP
  - HPP
updated: 2026-12-30
translationKey: blog-78dbf955b6f9
translation:
  provider: deepl
  sourceHash: 6cd480e54e9d7d1135092277d52815a0c0616fc5c10423fac735fa14c90df01a
  outputHash: 16be9d0f7daebeb4eacf53b78f534d548041f1aabb1dd5a62570e85c085e4f38
  rulesVersion: deepl-natural-context-export-v3
  translatedAt: 2026-12-31T12:10:01.683Z
---

An HTTP response listed the PHP version twice. Even after removing `X-Powered-By`, the full version number was still visible on the other line.

When reviewing the response, cross-reference the information actually received by the client with the deployment records. The same applies when checking parameters: the values displayed on the page, those logged, and those used by the business logic must all be verified separately.

---

## 0x01 Information Gathering and Asset Attribution

First, let’s expand the headers of this response.

```http
HTTP/1.1 200 OK
Date: Thu, 10 Feb 2022 13:04:45 GMT
Server: Apache/2.4.10 (Win32) OpenSSL/1.0.1h PHP/5.4.31
X-Powered-By: PHP/5.4.31
Content-Type: text/html;charset=utf-8
Content-Length: 35423
```

Another instance appears at the end of `Server`, immediately following the OpenSSL version number. If you only check for `X-Powered-By`, you’ll miss this line.

By comparing the `Date` in the response with [the support lifecycle for historical PHP versions](https://www.php.net/eol.php), it becomes clear that this PHP version had already reached end-of-life by the date indicated in the response. The response headers record the identifiers as read by the client. The actual runtime environment and patch status must be verified by checking deployment records.

### Active Collection vs. Passive Collection

I record **response generation time, actual observation time, and observation location** separately. `Date` is the message generation time provided by the sender. The cache can reuse this response later; the time the client receives it must be cross-referenced with local records. [RFC 9110 §6.6.1](https://www.rfc-editor.org/rfc/rfc9110.html#section-6.6.1)

Consulting retained DNS records, publicly available registration information, and historical indexes constitutes **passive collection**. When the maintainer directly requests its own service and records the response received at that time, this constitutes **active collection**. For historical records, check the collection date. For direct requests, also note the observation location, as the data obtained from the client may be a copy from a caching node.

Each of these sources can answer a portion of the questions in the asset inventory.

| Source of Information | Questions this answers | This still needs to be verified separately. |
| --- | --- | --- |
| RDAP, WHOIS, and Website Registration | Public information such as the registrar, registration date, and the organization responsible for filing. | Which team maintains the specific business functionality? |
| DNS Zone Configuration | Aliases or target addresses pointed to by the domain name | This analysis records whether the service is currently still operational. |
| Search engines, Cyberspace search engines | A page or service profile indexed at a specific point in time | Collection Date, Current Status, and Asset Ownership |
| Certificates and Deployment List | The domain scope covered by the certificate and the list of services actually deployed | Which entry point is using which certificate? |

### Domain Registration Data and RDAP

Effective January 28, 2025, RDAP has become the authoritative source for querying generic top-level domain (gTLD) registration data. WHOIS remains available for some extensions, while country and region top-level domains (ccTLDs) are queried according to the policies of their respective registries. [ICANN’s Explanation of RDAP and WHOIS](https://www.icann.org/en/contracted-parties/registry-operators/resources/registration-data-access-protocol)

RDAP can break down registration events and entity roles into structured fields. Registrars, registrants, and filing sponsors should be recorded separately; filing information should be verified through filing queries. Registrant information missing from public records due to privacy protection can be supplemented using internal ledgers. Business managers should also rely on internal maintenance records.

### The Lifecycle of Subdomains

Sometimes a subdomain remains in the DNS, but the application cannot be found in the service catalog. This could be due to records left over after the service was taken offline, or it could be that the service is still running but the maintainer has not registered it.

Cross-check the DNS configuration, publication records, and the business manager responsible.
- **Disabled subdomains**: Verify that there are no residual client dependencies before proceeding with cleanup.
- **Subdomains with active traffic**: Promptly update the maintenance contact, service purpose, and next review date.

> On mobile devices, be sure to additionally verify older versions of the app. After the server modifies the entry point, clients that haven’t been updated may still be using the old address.

---

## 0x02 CDN, Origin Server, and Shared Addresses

CDN edge nodes can return the complete page directly from the cache. Such requests may only appear in edge logs.

```text
Browser ──→ CDN edge ──→ Reverse proxy ──→ Web app
             │
             └── Return cached response on a hit
```

If the origin server has updated its configuration but the client still sees the old PHP version identifier, first check the cache information in the response.

`Age`, measured in seconds, represents the estimated age of the response as calculated by the cache, starting from the time the response was generated by the origin server or successfully validated. The estimate also includes time spent in transit and in caches at various levels. [RFC 9111 §5.1](https://www.rfc-editor.org/rfc/rfc9111.html#section-5.1)

If the cache layer provides `Cache-Status`, it is possible to further distinguish between direct hits and revalidation. Below are two separate examples. [RFC 9211 Cache Status Examples](https://www.rfc-editor.org/rfc/rfc9211.html#section-3)

```http
Cache-Status: ExampleCache; hit
```

```http
Cache-Status: ExampleCache; fwd=stale; fwd-status=304
```

The first scenario is a direct cache hit; the second involves revalidating with the origin after the cache has expired, resulting in a `304 Not Modified` response. In both scenarios, the browser may receive a `200 OK` response with a body. In the second scenario, the browser can also check the origin’s `304` response to see how the new headers update the fields in the cache. [RFC 9111 §4.3.4](https://www.rfc-editor.org/rfc/rfc9111.html#section-4.3.4)

### DNS Aliases, Certificate Coverage, and Email Relay

A CNAME record defines an alias relationship between domain names. After integrating with a CDN, different regions may resolve to different edge IPs. Historical addresses may also have been reassigned. In the asset table, note the collection date and intended use for each address. [DNS CNAME records](https://www.rfc-editor.org/rfc/rfc1035.html#section-3.3.1)

There are also corresponding verification items for the certificate and email headers.
- **TLS Certificates**: A single certificate can cover multiple domains simultaneously; however, a wildcard certificate cannot verify that a specific subdomain covered by it is actually live.
- **Email Relay**: The [Received field](https://www.rfc-editor.org/rfc/rfc5321.html#section-4.4) in the email header records the relay chain through which the email passed. Even if the email and the official website share the same domain, it is entirely possible that the email service and the web application are hosted by different providers.

The architecture requires that when business traffic passes through the CDN, direct connections be restricted at the source server’s network or proxy layer, and that exception entry points and their purposes be recorded in the log. DNS pointing and source server access control must be accepted separately.

### Shared Hosting and Network Segment Attribution

Multiple sites can share the same IP address. The `Host` field in HTTP/1.1 specifies the destination host and optional port, while HTTP/2 and HTTP/3 use `:authority`. Before merging logs, verify which field the “Destination Host” column is derived from. [RFC 9110 §7.2](https://www.rfc-editor.org/rfc/rfc9110.html#section-7.2)

Sites sharing a common entry point may belong to different services or tenants. Even on the same host, processes, files, and data permissions can be separated. Network segments are denoted using CIDR prefixes, such as `/24` for IPv4. Service ownership can be verified by consulting address allocation records and tenant lists.

---

## 0x03 Ports, Services, and Website Fingerprints

When reading port logs, record the port number, service name, and listening process separately.

| Common TCP Ports | Intended Use | Key Points for Maintenance Personnel to Verify |
| --- | --- | --- |
| 80, 443 | HTTP, HTTPS | Site Binding, TLS Certificates, and Request Forwarding Chains |
| 22, 3389 | SSH, Remote Desktop | Operations Access Whitelist and Login Audit Logs |
| 25, 587 | Email Transmission, Email Submission | Boundaries of Email Service Responsibilities and Sender Authentication Policies |
| 3306, 5432 | MySQL, PostgreSQL | Database Instance Ownership and Scope of Authorized Applications |

External 443 connections may terminate at a load balancer; the application process may not necessarily be listening on port 443. Port conventions only provide clues; the actual service must be identified by cross-referencing the listening process and proxy forwarding configuration. [RFC 7605](https://www.rfc-editor.org/rfc/rfc7605.html)

The local listening list indicates whether a process is listening. Detection records within the authorized scope indicate whether connectivity was possible from that location at the time. External indexes reflect historical observations. When these three do not match, verify the collection time, network location, transmission protocol, and firewall policies.

### Version identifiers for the system, middleware, and CMS

By breaking down the `Server` field in the initial response, you can identify four component identifiers.

```text
Apache/2.4.10   Web server
(Win32)         Build platform
OpenSSL/1.0.1h  TLS component
PHP/5.4.31      Runtime
```

This line contains identifiers for the web server, runtime environment, and language components. The CMS and plugins must be verified separately via deployment records or the application itself.

When verifying historical vulnerabilities, cross-reference the components, version ranges, and trigger conditions in the security advisory against the patch records. A distribution may port the fix to an older branch while keeping the version number unchanged. The display of the response headers should also be verified separately.

### WAF and Error Pages

WAFs, reverse proxies, and applications may all return a `403 Forbidden` response. After each layer forwards the request transparently and logs the same request ID, you can use the edge interception logs and application access logs to pinpoint the location where the response was returned.

`404 Not Found` should also be tested separately. Even after debugging is disabled on normal pages, exception handling may still use the default template to return the version number, internal path, or call stack.

---

## 0x04 Public Information Outside the Website

In addition to the headers of the dynamic API, check these locations in the published output as well.

| Exposure Locations | Key Points to Check | Resolution Approach |
| --- | --- | --- |
| Public Directories and Static Files | Check whether backup packages, logs, or configuration copies were accidentally placed in the release directory. | Exclude them from the build output and move sensitive files out of public paths. |
| HTML and Front-End Scripts | Check whether internal interfaces or test data remain in source code comments or debug output. | The review should be based on the final output actually received by the browser. |
| Code repositories such as GitHub | Have any credentials that remain valid today ever been leaked in historical submission records? | Immediately revoke and rotate credentials, and audit usage logs during the leak period. |
| App installation package | Has the client hard-coded a key or credential that should be managed by the server? | Centralize authentication and keys on the server side, and assess the impact on older versions. |

> Delete the code from the repository and modify only the content checked out subsequently. Revoke or rotate any credentials that have already been compromised. Also include older versions of the app distributed to user devices in the verification process.

### Acceptance Criteria for Version Information

Keep only essential product information in the `Server` header. Returning to the initial response, document the patch status for both information disclosure and running components during acceptance testing. [RFC 9110 §10.2.4](https://www.rfc-editor.org/rfc/rfc9110.html#section-10.2.4)

- **Information Disclosure**: Refer to the complete response actually received by the client to verify whether the `Server` and `X-Powered-By` fields still expose specific version numbers.
- **Component Security**: Verify whether underlying components are actually affected by known vulnerabilities based on deployment records and patch statuses for the corresponding environment.

---

## 0x05 Message View and Protocol Boundaries in Burp Suite

The text displayed in packet capture tools is intended for human reading. When verifying protocol boundaries, you must examine the actual protocol and fields.

Burp Suite can display HTTP/2 requests as text similar to HTTP/1, though binary frames are still used for transmission over the network. I usually check the protocol column in `HTTP history` first, then look at the pseudo-headers in `Inspector`. [Burp Suite’s HTTP/2 message view](https://portswigger.net/burp/documentation/desktop/http2)

### HTTP/1.1 Blank Lines and Body Length

By expanding the invisible characters in the initial response, you can see where the header ends.

```text
Content-Type: text/html;charset=utf-8\r\n
Content-Length: 35423\r\n
\r\n
```

`CR` (`\r`) is a carriage return, and `LF` (`\n`) is a line feed. The `CRLF` at the end of the `Content-Length` line terminates this field, and the following blank line `\r\n` terminates the header. If this `200 OK` response corresponds to a standard `GET` request and no transfer encoding is specified, the body is 35,423 bytes.

If the request is `HEAD`, `Content-Length` may still specify the body size corresponding to `GET`, but a blank line terminates the entire response, and the actual body size is **0** bytes. [RFC 9112 §6.3](https://www.rfc-editor.org/rfc/rfc9112.html#section-6.3)

Pressing Enter or a line break when entering a response field value will break the original header boundaries; this is what CRLF injection checks for. Use the framework’s response header interface to reject invalid control characters; error responses and redirects undergo the same validation.

### Stream Boundaries in HTTP/2 and HTTP/3

The HTTP standard published in June 2022 describes general semantics, caching, and the transmission formats for each version. The methods for determining the end of a message differ across versions.

| Protocol Version | Common Transport Layer | How to Determine the End of a Standard Response |
| --- | --- | --- |
| HTTP/1.1 | TCP | Make a comprehensive judgment based on the request method, status code, and message length rules. |
| HTTP/2 | Multiplexed Streams over TCP | A frame carrying `END_STREAM` ends the response on that stream. |
| HTTP/3 | UDP-based QUIC | The response for the corresponding QUIC stream was closed normally in the outbound direction. |

HTTP/2 and HTTP/3 messages containing body text are terminated based on stream boundaries. If `Content-Length` is also declared, it must match the sum of the body length and the length of the `DATA` frame carrying that body. [RFC 9113 §8.1](https://www.rfc-editor.org/rfc/rfc9113.html#section-8.1) and [RFC 9114 §4.1](https://www.rfc-editor.org/rfc/rfc9114.html#section-4.1)

The same site can serve HTTP/2 on `TCP 443` and HTTP/3 on `UDP 443`. The browser communicates with the edge via HTTP/3, while the edge communicates with the origin via HTTP/1.1; consequently, the logs at both locations will naturally record different protocols.

When investigating HTTP request smuggling risks, first verify the protocol used at each hop, as well as how proxies and backends determine the end of a message. Messages with ambiguous boundaries should be rejected before forwarding.

---

## 0x06 Three Ways to Handle Repeated Parameters

There are two `q`s in the query string of this HTTP/1.1 request.

```http
GET /search?q=usa&q=china HTTP/1.1
Host: google.com
```

In the December 2020 log, the three search boxes returned different responses to the sequentially entered `usa` and `china`.

| Search Engine | Query parameters in the address bar | Value displayed in the search box |
| --- | --- | --- |
| Google | `q=usa&q=china` | `usa china` |
| Baidu | `wd=usa&wd=china` | `usa` |
| Yahoo Hong Kong | `p=usa&p=china` | `china` |

![Screenshot of Google's search history, with "usa china" displayed in the search bar.](https://e5d9f02.webp.fi/studio/v1/8d222191-a3b4-4414-9bfe-a8a9660f020b.jpg)

*Screenshot of Google's search history, with "usa china" displayed in the search bar.*

![Screenshot of Baidu's search history, with "usa" displayed in the search bar.](https://e5d9f02.webp.fi/studio/v1/d47a9cb8-fcc3-4921-9bab-44e978d5d045.jpg)

*Screenshot of Baidu’s search history, with “usa” displayed in the search bar.*

![Screenshot of Yahoo Hong Kong's search history, showing "china" in the search box.](https://e5d9f02.webp.fi/studio/v1/49faccf9-c05a-453a-beb6-48bf8b2f3a08.jpg)

*Screenshot of a historical search on Yahoo Hong Kong, with “china” displayed in the search box.*

The Baidu search box contains only `usa`. It’s possible that the parser retained only the first value, or that it retained both values and selected the first one when repopulating the search box. Both approaches result in the same page.

---

## 0x07 Parsing and Value Retrieval

The path of this request is `/search`, and the query string is `q=usa&q=china`. The query string specification defines the syntax; how duplicate keys are handled is determined by the parsing library and the business logic. [HTTP/1.1 definition of the request target](https://www.rfc-editor.org/rfc/rfc9112.html#section-3.2.1) and [RFC 3986](https://www.rfc-editor.org/rfc/rfc3986.html#section-3.4)

Using the same `URLSearchParams` instance, retrieve the first value, the entire set of values, and the values after they have been converted to an object.

```javascript
const params = new URLSearchParams('q=usa&q=china')

console.log(params.get('q'))
console.log(JSON.stringify(params.getAll('q')))
console.log(Object.fromEntries(params).q)
console.log(params.toString())
```

```text
usa
["usa","china"]
china
q=usa&q=china
```

`get()` retrieves the first matching value, while `getAll()` retains all values in order. The third line converts the values to a regular object, and the later-written `china` overwrites `usa`. The fourth line serializes the original parameter list, and both items remain. [URL Standard](https://url.spec.whatwg.org/#dom-urlsearchparams-get) and [ECMAScript definition of Object.fromEntries](https://tc39.es/ecma262/multipage/fundamental-objects.html#sec-object.fromentries)

> If the audit log uses `params.get('q')` and the business controller uses `Object.fromEntries(params)` to convert it into an object, the log will record `usa`, while the business logic uses `china`. Both use the same list of parameters.

The screenshot above confirms what was displayed in the search box. To determine which term was used for the search, we need to check the server logs.

---

## 0x08 Parameter Scope and Origin

For fields with the same name, you must also consider their scope. For example, consider the following request header line.

```http
Accept-Language: zh-CN,zh;q=0.8,en-US;q=0.5,en;q=0.3
```

The three `q`s here each modify a comma-separated language entry. `zh` has a weight of `0.8`, `en-US` has a weight of `0.5`, and `en` has a weight of `0.3`. `zh-CN` has no explicit weight and defaults to `1`. The two `q`s in the query string are located in the same parameter list. [RFC 9110 §12.4.2](https://www.rfc-editor.org/rfc/rfc9110.html#section-12.4.2)

Form requests must also be analyzed separately into query strings and the body.

```http
POST /do HTTP/1.1
Host: e.firefoxchina.cn
Content-Type: application/x-www-form-urlencoded; charset=UTF-8
Content-Length: 38

checkweatherdata=yes&citycode=CHXX0008
```

The body of the weather query form follows a blank line and totals 38 bytes. `citycode` is taken from the body; the request target `/do` has no query string.

If the interface specifies that `citycode`` is to be read only from the form body, retain the source of both the query parameter and the form field, and reject processing in the event of a source conflict. Once the two sets of data are merged into a single-value dictionary without source information, subsequent validation cannot distinguish where the value originated.

---

## 0x09 Security Implications of HTTP Parameter Pollution

The risk of HTTP parameter corruption arises when the validation and business logic use different values.

Taking object-level access control as an example, systematically record the object IDs from request parsing and authentication through to actual read operations.

| Processing Phase | Key values to verify |
| --- | --- |
| Request Parsing | Source location, frequency of occurrence, and order of the original parameters |
| Permission Check | The actual object ID passed into the authorization logic |
| Data Reading | Actually concatenated into the query string or stored as an object ID in the API |
| Response Generation | Which object does the data ultimately returned to the client belong to? |

For example, suppose the authentication process returns object `A`, and the data layer reads object `B`. The authorization granted earlier applies only to `A`; reading `B` requires its own authorization basis.

The report documents both the observed parsing discrepancies and the actual data returned in the response.

- **Inconsistency in Analysis**: There is clear evidence that different object IDs were used in the authentication and data retrieval sections.
- **Unauthorized Access**: Building on the inconsistency identified earlier, this further confirms that the current user does not have permission to access `B`, and that the response body indeed returned restricted data from `B`.

If the data layer blocks a read operation on `B`, log the parsing discrepancy and the interception result. To determine whether a data leak has occurred, inspect the response body.

---

## 0x0A Fix and Regression Testing

If you check the first value before validating, you’ll miss duplicate fields. Compare this with the following two sets of inputs.

```text
q=usa
q=usa&q=china
```

When `get('q')` is called first, both sets of input will return `usa`. The subsequent non-null check fails to detect the extra value in the second set.

If the interface accepts only one non-empty `q`, first check how many times it appears in the complete list, then retrieve that value.

```javascript
function readSearchTerm(params) {
  const values = params.getAll('q')
  if (values.length !== 1 || values[0].trim() === '') {
    throw new TypeError('Expected one non-empty search term')
  }
  return values[0]
}
```

`q=usa&q=usa` would also be rejected because it appears twice. When the business logic allows multiple selections, retain the array and validate each item individually.

For parameters requiring authentication, after parsing and validation, the same object ID is passed to both the authentication and data retrieval processes. Both processes share this value to avoid each retrieving it anew from the request.

These eight regression test cases cover missing values, empty values, duplicate identical values, duplicate different values, completely blank entries, and valid inputs containing spaces.

```javascript
const cases = [
  ['q=usa', 'usa'],
  ['', null],
  ['q=', null],
  ['q=usa&q=usa', null],
  ['q=usa&q=china', null],
  ['q=china&q=usa', null],
  ['q=+++', null],
  ['q=usa+china', 'usa china']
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

```text
8 cases passed
```

Several sets of easily confused inputs can be reviewed together.
- **Group 4 (`q=usa&q=usa`)**: Specifically designed to intercept erroneous implementations that "remove duplicates first, then count."
- **Groups 5 and 6**: Swap the order of the parameters to verify that the validation results are independent of the order.
- **Group 8 (`q=usa+china`)**: This again echoes the `usa china` from the Google search bar mentioned earlier. According to the [form encoding parsing rules](https://url.spec.whatwg.org/#urlencoded-parsing), the `+` is converted back to a space during parsing, meaning the two words were part of the same valid parameter value from the start.

When combined, two separate parameters can also be displayed as `usa china`. Finally, return to the request to confirm how many times the parameters appear and where they come from.
