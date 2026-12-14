---
title: "Responses Event Inspector"
description: "Read a redacted Responses SSE capture or JSON object locally and separate observed status from requested reasoning effort."
date: 2026-12-14
layout: "page"
comments: false
category: "development"
keywords: ["Responses API", "SSE", "event stream", "reasoning effort", "终止事件"]
tool_related: ["json", "diff"]
---

Use this local inspector to check what a redacted Responses API capture actually contains. The page does not send, save or export raw captures, and it does not load analytics. After inspecting a capture, you can review and copy a findings-only summary to share without pasting the whole log.

{{< tool id="responses-events" >}}

### Examples and limits

- **SSE mode:** paste event-stream lines or read a small, already redacted UTF-8 capture from your device. Choose the format yourself and click Inspect capture. Look for a dispatched `response.completed`, `response.failed`, or `response.incomplete` event with a response object. An SSE frame needs a blank line at its end. A final event visible in a capture without that separator does not count, even if its JSON is valid. `[DONE]` alone is not completion evidence. A standalone `error` event is not the same as `response.failed`.
- **JSON mode:** read one Responses response object or one typed Responses event, not a request, JSON array, or JSON Lines file. For example, `{"object":"response","status":"incomplete"}` shows an explicit incomplete status but does not explain why it happened. An absent terminal event does not prove the connection or backend failed: the capture itself may be incomplete.
- **Reasoning:** an optional separate request object such as `{"reasoning":{"effort":"medium"}}` shows what was requested. Use the redacted request body in that field, not a response or event. A field in the response shows only what was reported. An absent effort, or a reported reasoning-token count of zero, does not establish which mode the backend used.

Options and event definitions: [Responses streaming events](https://developers.openai.com/api/reference/resources/responses/streaming-events), [Responses request and response fields](https://developers.openai.com/api/reference/resources/responses/methods/create), and the [HTML Standard for server-sent events](https://html.spec.whatwg.org/dev/server-sent-events.html). The inspector does not authenticate captures, identify a provider, or replay requests.

[Check response evidence one attempt at a time](/en/responses-retry-evidence/).
