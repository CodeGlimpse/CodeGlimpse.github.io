---
title: "上游 200、客户端 502：逐次核验响应"
slug: responses-retry-evidence
translationKey: responses-retry-evidence
description: 用三段虚构的 Responses 事件流练习按尝试核验，区分 HTTP 状态、流的结束事件，以及仍无法确认的原因。
comments: false
readingTime: false
toc: false
disableAnalytics: true
---

代理记录了几次上游 HTTP 200，客户端最终却看到 502。先把每次尝试的事件流分开，再检查客户端那一跳。200 是一跳的 HTTP 状态，不能代替这段流的结束事件。502 表示网关报告处理上游响应时出了问题，状态码本身不说明是哪次尝试或什么原因。参见 [HTTP 200](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.3.1) 和 [HTTP 502](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.6.3)。

## 练习：三次尝试，三个结论

以下都是虚构记录。每次上游尝试的 HTTP 状态都是 200；另有一条独立的客户端 502 记录，但没有关联标识。

- **A：[失败证据（.txt）](/examples/responses-retry/attempt-a.txt)。** 捕获到已分发的 `response.failed`，可以记录「这段流报告失败」，但不能凭这个事件解释客户端的 502。
- **B：[结束情况不明（.txt）](/examples/responses-retry/attempt-b.txt)。** 只捕获到 `response.created`。没有确认结束事件，可能是记录没抓全，不能直接记为失败。
- **C：[完成证据（.txt）](/examples/responses-retry/attempt-c.txt)。** 捕获到已分发的 `response.completed`，说明这段上游记录有完成证据，不能据此断定客户端收到了完整内容。

[打开 Responses 响应事件检查器](/tools/responses-events/)，选 SSE。每次只贴一个样本的完整内容，也可以把样本另存为文本，再用「从本机读取脱敏记录」选择它。保留帧末尾空行和最后一行以冒号开头的注释，再点「检查记录」。HTTP 状态和尝试编号单独记，不要把三段事件流拼进同一个框。判断以当前这一段抓取到的内容为限；[Responses 流式事件参考](https://developers.openai.com/api/reference/resources/responses/streaming-events)列出了不同的结束事件。

## 排障交接怎么写

每次检查后，可打开「审阅排障摘要」，核对再复制当前记录的结论。如果交接需要 HTTP 状态或尝试编号，请单独记录；摘要只描述这一次选中的响应记录。

> 上游 A：HTTP 200，看到失败事件；B：HTTP 200，未确认结束事件；C：HTTP 200，看到完成事件。客户端：HTTP 502，目前不能把 502 归到某一次尝试，也未确认原因。

下一步只补关联所需的证据：内部可对照的尝试编号、对应 UTC 时间、记录来自哪一跳，以及已看到的事件类型。无法关联就写「待核验」。对外只分享脱敏结论，不附凭据、原始日志、客户数据或返回正文。

如果需要把类似流程整理成团队能复用的排障手册，可先用[项目合作页](/work-with-me/)的简报写清使用场景和验收方式。
