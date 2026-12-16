---
title: "Upstream 200, client 502: check each attempt"
slug: responses-retry-evidence
translationKey: responses-retry-evidence
description: Practice checking three synthetic Responses streams separately from the HTTP status recorded at each hop.
comments: false
readingTime: false
toc: false
disableAnalytics: true
---

A proxy logs several upstream HTTP 200 responses, but the client sees a 502. Separate the event stream for each attempt before comparing it with what the client received. A 200 records the HTTP status at one hop; check the stream separately for a terminal event. A 502 reports a gateway problem with an upstream response but does not name the attempt or explain the cause. See [HTTP 200](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.3.1) and [HTTP 502](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.6.3).

## Exercise: three attempts, three findings

All records below are fictional. Each upstream attempt received an HTTP 200; a separate client record shows 502 with no identifier that links it to an attempt.

- **A: [failure evidence (.txt)](/examples/responses-retry/attempt-a.txt).** A dispatched `response.failed` reports failure in this capture. That event does not explain the client's 502.
- **B: [ending unknown (.txt)](/examples/responses-retry/attempt-b.txt).** The capture shows only `response.created`. There is no confirmed terminal event. The capture might have cut off, so don't mark the attempt as failed.
- **C: [completion evidence (.txt)](/examples/responses-retry/attempt-c.txt).** A dispatched `response.completed` records upstream completion for this attempt. It does not show what reached the client.

[Open the Responses Event Inspector](/en/tools/responses-events/) and select SSE. Paste one entire text file into the response box, or save the sample and choose it with **Read a redacted local capture**. Keep the blank lines that end each frame and the final colon-prefixed comment. Click Inspect capture, then try the next file. Keep HTTP statuses and attempt labels out of the response box. Each reading applies only to the capture you selected; see the [Responses streaming event reference](https://developers.openai.com/api/reference/resources/responses/streaming-events) for the event types.

## What to hand off

After each inspection, open **Review diagnostic summary** and copy only the findings you have reviewed. The summary describes the selected capture; record the HTTP status and attempt label separately if you need them in your handoff.

> Upstream A: HTTP 200, failure event observed. B: HTTP 200, no terminal event confirmed. C: HTTP 200, completion event observed. Client: HTTP 502. The evidence does not tie the 502 to any one attempt or establish a cause.

If you need to match the records, check only the relevant internal attempt label, UTC time, hop, and event type. Leave unmatched records marked unverified. Share the redacted findings rather than credentials, original logs, customer data, or response content.

To turn a workflow like this into a repeatable team runbook, start with the scope and acceptance prompts on the [project collaboration page](/en/work-with-me/).
