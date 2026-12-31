---
slug: cisp-pte-file-upload
format: essay
lang: zh-CN
author: Zoran
maturity: growing
draft: false
publication: approved
title: 文件上传、二次渲染与远程代码执行
description: 从文件上传实验中的两种拒绝提示出发，沿着文件名校验、图片重编码、临时文件、Web 服务器解析和下载验收，分析上传为什么可能与文件包含或代码执行连在一起。
date: 2022-07-03
tags:
  - CISP-PTE
  - Web 安全
  - 文件上传
  - PHP
  - Web 服务器
translationKey: blog-843cc4006698
---

同样是上传失败，第一关弹出对话框，第二关在表单下面写了一行红字。

![Pass-01 的弹窗列出了允许的图片后缀，并直接显示当前文件的类型。](https://e5d9f02.webp.fi/studio/v1/b4dfef79-9f99-458e-a051-71fc64dd4374.jpg)

*Pass-01 的弹窗列出允许的图片后缀，也标出了当前文件的后缀。*

![Pass-02 在表单下方返回「文件类型不正确，请重新上传」。](https://e5d9f02.webp.fi/studio/v1/321a9f75-f2b4-45a7-87f2-7024ceda545d.jpg)

*Pass-02 的表单下方显示「文件类型不正确，请重新上传」。*

要知道是谁拒绝了文件，先去 Network 看点击之后有没有发出请求。有了请求，再沿着服务端的验收、文件保存和访问地址继续查。

## 0x01 浏览器提示和服务器拒绝

第一关选完文件就弹窗。表单源码里的检查发生在浏览器脚本中，方便用户立即更正。服务端收到上传请求时，仍要独立校验。

第二关已经走到了服务端。正常上传时，一个文件字段会带上这些报头。

```http
Content-Disposition: form-data; name="file"; filename="avatar.png"
Content-Type: image/png
```

`filename` 是客户端给的原文件名。文件字段里的 `Content-Type` 也由客户端声明，对应 PHP 收到的 `$_FILES['file']['type']`。两项都标为 PNG，服务端仍要读取临时文件确认内容。整个请求的 `Content-Type: multipart/form-data` 说明的是表单怎么封装。[PHP 文件上传手册](https://www.php.net/manual/en/features.file-upload.post-method.php)

| 观察到的现象 | 接下来核对 |
| --- | --- |
| 选择文件以后立刻弹窗 | Network 里有没有对应的上传请求 |
| 上传请求完成，页面提示类型错误 | 响应内容和服务端记录里是哪项校验失败 |
| 页面出现缩略图 | 缩略图来自浏览器本地预览，还是服务器已保存的对象 |

验证修复时，可以分别上传一张正常 PNG 和一份普通文本文件，再核对服务端是否按实际内容验收。

## 0x02 原文件名、保存名称和存储键

第三到第十二关的红色提示反复出现。查完文件类型，还要看应用从哪里取得保存路径。后面的关卡甚至把「保存名称」单列在表单上。

![Pass-04 的页面用红字提示文件类型受限。画面能确认页面拒绝了这次提交，具体判断规则要和服务端代码对照。](https://e5d9f02.webp.fi/studio/v1/558e38b9-7562-445c-a72d-b6d1d4961437.jpg)

*Pass-04 在表单下方提示文件类型受限。具体拒绝规则要对照服务端代码。*

![Pass-19 把「保存名称」放在文件选择框下面。这个字段和文件选择框里的原名是两份输入。](https://e5d9f02.webp.fi/studio/v1/18377013-d50f-4abd-93c8-6a8f84c57910.jpg)

*Pass-19 的「保存名称」位于文件选择框下方，由用户另行填写。*

| 名称 | 应该用在哪里 |
| --- | --- |
| 原文件名 | 供用户识别，作为显示用的元数据 |
| 保存名称或目录字段 | 如果业务必须接受，只映射到服务端预先定义的类别或位置 |
| 存储键 | 由服务端生成，用来查找实际对象 |

旧环境中，大小写、尾部字符、截断和文件系统特殊命名都会影响最终路径。应用检查的是提交时的字符串，文件系统处理的是落盘时的路径。扩展名白名单只约束它检查的那部分。用户如果还能指定目录，保存位置就要单独限制。

以头像上传为例。服务端固定目录和最终格式 PNG，再生成 ID 作为存储键，原名只留作显示。两个人都上传 `avatar.png`，也会得到两个不同的对象。[OWASP 文件上传指南](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)

## 0x03 图片能显示，文件里还有什么

第十三关保存后，页面底下出现了一张鹰的照片。浏览器读到了足以显示这张图的数据。

![Pass-13 的页面能显示上传后的图片。预览说明浏览器读出了图像，画面没有记录完整的文件字节。](https://e5d9f02.webp.fi/studio/v1/8a53913e-edfa-49a5-90d8-0304193cf790.jpg)

*Pass-13 的上传结果。鹰的照片出现在表单下方。*

后缀来自文件名，文件头只能识别开头的字节特征。完整解码可以确认图像是否可读，也可以取得宽、高和帧数。元数据、色彩配置和帧信息仍要查看实际文件，缩略图通常看不到它们。

第十六关涉及「二次渲染」。当时那张 GIF 经过处理，实验里追踪的那段数据仍未变化。验收时要检查处理后实际保存的文件。

![Pass-16 的 GIF 预览。截图只能看到显示结果，是否重新编码、有哪些字节被保留，需要另外核对输出文件。](https://e5d9f02.webp.fi/studio/v1/d856b386-7ec9-4c04-a172-8a833beb0714.jpg)

*Pass-16 的 GIF 预览。要确认处理保留了哪些字节，需要比对输出文件。*

用一张 2 × 2 像素的 PNG 做个对照。给它加一条 XMP 描述，再用 `sharp` 解码并生成新的 PNG。

```javascript
import sharp from 'sharp';

const xmp = [
  '<x:xmpmeta xmlns:x="adobe:ns:meta/">',
  '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
  '<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/">',
  '<dc:description>Sample note</dc:description>',
  '</rdf:Description></rdf:RDF></x:xmpmeta>'
].join('');

const original = await sharp({
  create: { width: 2, height: 2, channels: 3, background: '#27645e' }
}).withXmp(xmp).png().toBuffer();

const output = await sharp(original).png().toBuffer();
const before = await sharp(original).metadata();
const after = await sharp(output).metadata();
const originalPixels = await sharp(original).raw().toBuffer();
const outputPixels = await sharp(output).raw().toBuffer();

console.log('原图含 XMP', Boolean(before.xmp));
console.log('新图含 XMP', Boolean(after.xmp));
console.log('文件字节相同', original.equals(output));
console.log('像素相同', originalPixels.equals(outputPixels));
```

```text
原图含 XMP true
新图含 XMP false
文件字节相同 false
像素相同 true
```

这组设置用的是 `sharp 0.34.5`。重编码保留了像素，移除了原来的 XMP 描述。图像库、格式和元数据选项会影响结果。上传功能还要限制尺寸、帧数和解码资源，对外提供重新生成的对象。业务需要留原件时，另存到受控位置。

## 0x04 先检查，再让文件可见

第十七、十八关都涉及条件竞争。排查时要核对服务端的顺序，看文件是在检查前还是检查后变得可读。

![Pass-18 的上传界面。临时文件何时落盘、何时对外可读，表单本身看不出来。](https://e5d9f02.webp.fi/studio/v1/aec7db34-40a9-46fb-a799-06d5b2d5906c.jpg)

*Pass-18 的上传界面。表单只显示提交入口。*

应用如果先把文件放到可访问的位置，从写入到检查完成之间就可能有人读到它。校验失败后立刻删除，只能结束这个窗口。

关键是下载地址何时生效。

```text
先公开的流程
接收 → 写入可访问路径 → 检查 → 保留或删除

通过后再公开的流程
接收 → 写入私有暂存区 → 检查并生成结果 → 提交可读记录
```

图片排队处理时，读取接口可以按记录状态决定是否返回文件。处理中和失败的对象保持私有，「已就绪」才允许下载。验证进程意外退出时，暂存区只留下待清理的私有文件。

## 0x05 Web 服务器怎样处理已上传的文件

应用决定文件存在哪里，Web 服务器决定读取请求交给哪个处理器。排查时要从图片的访问地址查到实际生效的服务器配置。

### Apache 的目录配置与匹配规则

实验环境通过 XAMPP 面板打开 Apache 配置。这个菜单同时列出了主配置和环境专用的配置文件。

![XAMPP 面板里的 Apache 配置入口。排查上传目录时，需要确认实际加载的配置。](https://e5d9f02.webp.fi/studio/v1/71bfcebb-f4dc-4ebc-bc9c-792321415454.jpg)

*XAMPP 面板里的 Apache 配置入口。*

`.htaccess` 是目录级配置文件。允许目录覆盖时，它可能改变上传目录的处理规则。检查时要对照主配置、虚拟主机和目录级覆盖。上传位置应禁用这类覆盖，并与 PHP、SSI 等解释器隔离。[Apache 关于 .htaccess 的说明](https://httpd.apache.org/docs/2.4/howto/htaccess.html)

早期 Apache 的 `CVE-2017-15715` 涉及 `<FilesMatch>` 对文件名边界的判断。要核对应用检查的后缀和服务器实际匹配的文件名。旧版本按上游公告升级，上传位置继续与脚本执行隔离。[Apache 安全公告](https://httpd.apache.org/security/vulnerabilities_24.html)

### Nginx 和 PHP-FPM 的分工

另一套环境用 Nginx 提交了一张 GIF。文件能否按静态图片读取，要看后续请求进了哪个 `location`。

![Nginx 实验中的 GIF 上传表单。选中文件时，尚无法判断后续读取请求由静态处理器还是 FastCGI 处理。](https://e5d9f02.webp.fi/studio/v1/c9347df3-7957-4723-bb7d-75c7aac81ac4.jpg)

*Nginx 实验的提交页，上传框已选中 GIF 文件。*

顺着下载地址找到匹配的 `location`，确认请求是否进入 `fastcgi_pass`，以及该分支怎样确定脚本路径。上传后的静态对象和应用脚本应走不同的配置。经过多层代理时，也要核对转发前后的路径。[Nginx FastCGI 模块文档](https://nginx.org/en/docs/http/ngx_http_fastcgi_module.html)

## 0x06 从上传成功到代码执行

远端输入被服务端当作代码执行时，才涉及 RCE。上传只负责把文件送到服务器，后续怎样读取，取决于哪段程序接手它。

```text
上传成功
└─ 文件保存了下来
   ├─ 下载端按数据返回 → 浏览器收到文件
   └─ 某处交给解释器   → 服务端可能执行其中的代码
```

最后两关把上传和文件包含放在同一套环境。第三篇的 `.txt` 例子里，PHP 的 `include` 会解析文件中的 PHP 代码，后缀对此不起作用。除了隔离静态目录，还要检查外部输入能否把上传文件选为模板。

审计记录要区分文件存在、页面展示、脚本执行和操作系统命令执行。每向后一步，都需要各自的证据。

## 0x07 用普通文件验收上传流程

准备一个有效 PNG、一份普通文本和两个会话。每项验证都检查提交结果和随后的读取结果。

| 验收项 | 预期结果 |
| --- | --- |
| 提交有效 PNG | 返回生成的对象 ID，读取端返回对应图片 |
| 提交内容与图片类型不符的文件 | 服务端拒绝，原文件没有可访问地址 |
| 两个会话上传同名图片 | 生成两个对象 ID，各自读回自己的图片 |
| 图片还在检查或重编码 | 即使有对象 ID，读取端也不返回文件 |
| 没有权限的会话请求私有对象 | 拒绝访问 |
| 检查静态图片的请求日志 | 读取没有进入 PHP、FastCGI 或 SSI 处理分支 |

第一关的弹窗可以保留。回归测试要确认的是，被拒绝的文件在校验前后都拿不到可用的下载地址。
