---
title: "Responses 响应事件检查器"
description: "在浏览器本地检查脱敏后的 Responses SSE 记录或 JSON，区分结束证据、请求强度和响应报告。"
date: 2026-12-14
layout: "page"
comments: false
category: "development"
keywords: ["Responses API", "SSE", "事件流", "推理强度", "终止事件"]
tool_related: ["json", "diff"]
---

用这个小工具检查脱敏后的 Responses API 记录中实际有什么。输入只在浏览器本地处理，页面不会发送、保存或导出原始记录，也不加载访问统计。检查后可审阅并复制排障摘要，方便和别人确认问题，不必粘贴整份日志。

{{< tool id="responses-events" >}}

### 示例与限制

- **SSE 模式：** 可粘贴事件流，也可从本机读取一小段已脱敏的 UTF-8 记录。手动确认格式，再点「检查记录」。检查是否有已分发的 `response.completed`、`response.failed` 或 `response.incomplete`，以及事件中是否含有响应对象。SSE 帧末尾必须有空行；即使最后一帧的 JSON 有效，没有空行也不计入。单独的 `[DONE]` 不能证明完成；通用 `error` 也不等同于 `response.failed`。
- **JSON 模式：** 只读取单个 Responses 响应对象或带类型的服务端事件，不读取请求、JSON 数组或 JSON Lines 文件。例如，`{"object":"response","status":"incomplete"}` 可说明响应明确未完成，但不能解释原因。缺少结束事件也不能证明网络或上游出错，可能只是抓取记录不全。
- **推理强度：** 可在独立请求框填写 `{"reasoning":{"effort":"medium"}}`，这只代表请求里写了什么。请求框可填写脱敏后的 HTTP 创建响应正文，或单个 WebSocket 请求，例如 `{"type":"response.create","reasoning":{"effort":"medium"}}`。不要填写服务端响应或其他客户端事件。响应字段只代表报告了什么。字段缺失或推理 Token 数为 0，都不能证明上游实际使用了哪种模式。
- **WebSocket 流：** 每次仅检查一条流中的一个响应。JSON 模式可读取单个服务端事件，SSE 模式不会解析原始 WebSocket 日志。若记录混有不同流标记，或同时包含有标记和无标记的服务端事件，将不确认结束状态，也不采用响应推理字段。客户端请求需与响应分开。

字段和分隔规则见 [Responses 流式事件参考](https://developers.openai.com/api/reference/resources/responses/streaming-events)、[Responses 请求与响应字段](https://developers.openai.com/api/reference/resources/responses/methods/create)、[Responses WebSocket 模式](https://developers.openai.com/api/docs/guides/websocket-mode) 和 [HTML Standard 的 SSE 规范](https://html.spec.whatwg.org/dev/server-sent-events.html)。本工具不验证记录真伪，不识别服务商，也不重放请求。

[按尝试分别核验响应证据](/responses-retry-evidence/)。
