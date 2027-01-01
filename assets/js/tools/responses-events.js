(function () {
    const root = document.querySelector('[data-responses-inspector]');
    const core = globalThis.CodeGlimpseResponsesEvents;
    if (!root || !core) return;
    const labels = root.dataset.lang === 'zh-cn' ? {
        status: {
            completed: '记录中有明确的完成证据。', failed: '记录中有明确的失败证据。',
            incomplete: '记录中有明确的未完成状态。', cancelled: '记录中有明确的取消状态。',
            pending: '仅看到排队或进行中的响应。', 'missing-terminal': '未看到可确认的结束事件。',
            'error-event': '看到了通用错误事件，但未确认响应的最终状态。',
            ambiguous: '这份记录的结束证据有冲突、不完整或无法解析。',
            'request-not-response': '这是客户端请求事件，不是响应记录。',
            'not-provided': '请先输入响应记录。', 'invalid-json': '无法读取响应 JSON。',
            'invalid-shape': '需要一个 Responses 响应或事件对象。', 'too-large': '响应超过 64 KiB。',
            'too-many-lines': '响应超过 2,048 行。',
        },
        warnings: {
            'invalid-event': '有已分隔的事件不是带类型的 JSON 对象。',
            'invalid-frame': '有已分隔的 SSE 数据不是有效 JSON。',
            'unfinished-frame': '最后一段 SSE 缺少空行，未计为已分发事件。',
            'done-marker': '捕获了 [DONE]，但它本身不能证明 Responses 响应完成。',
            'type-mismatch': 'SSE 事件名与 JSON type 不一致。',
            'invalid-terminal': '结束事件没有包含响应对象。',
            'status-mismatch': '结束事件与所含响应的类型或状态不一致。',
            'invalid-status': '响应快照未给出可识别的状态。',
            'multiple-responses': '记录中混有不同的响应，不能合并判断。',
            'mixed-streams': '记录可能混有不同 WebSocket 流，不能合并判断。请按单条流分开检查。',
            'invalid-stream-id': '有无法识别的 WebSocket 流标记，不能确认属于同一条流。',
            'client-event': '响应框中混有客户端请求事件，请将请求和响应分开检查。',
            'attempt-boundary': '事件跨过了响应的开始或结束边界，请分开检查每次请求。',
            'competing-terminal': '同一份记录有互相冲突的结束证据。',
            'error-event': '通用错误事件不等同于 response.failed。',
            'invalid-token-count': '响应中的推理 Token 数不是可报告范围内的整数。',
            'conflicting-token-count': '响应报告的推理 Token 数不一致。',
            'conflicting-effort': '响应报告的推理强度不一致。',
        },
        request: {
            'response-not-request': '这里填的是响应对象或事件，不是请求。请改填已脱敏的请求 JSON。',
            'client-event-not-create': '这里需要 HTTP 创建响应请求正文或 WebSocket response.create，而不是其他客户端事件。',
            'invalid-json': '请求不是有效 JSON。', 'invalid-shape': '请求需要一个 JSON 对象。',
            'too-large': '请求超过 64 KiB。', 'too-many-lines': '请求超过 2,048 行。',
        },
        summary: {
            heading: 'Responses 记录排障摘要', format: '所选格式', findings: '检查结果', warnings: '注意事项',
            limit: '仅反映这份记录提供的证据，不能验证服务商或服务端实际执行的模式。',
            copied: '已复制排障摘要。', manual: '未能访问剪贴板，请选中预览文字手动复制。',
            separator: '：',
        },
        file: {
            loading: '正在读入本机文件。', loaded: '已读入本机文件，请确认所选格式后检查。',
            'too-large': '文件超过 64 KiB，未读入。', 'too-many-lines': '文件超过 2,048 行，未读入。',
            invalid: '请选择有效的 UTF-8 文本文件。', empty: '文件没有文字，未替换输入。',
            unreadable: '无法读取本机文件，未替换输入。',
        },
        missing: '未显示', unknown: '未识别', conflicting: '相互冲突',
        example: '已载入合成示例，可运行检查。', cleared: '已清空输入和结果。',
    } : {
        status: {
            completed: 'The capture contains explicit completion evidence.', failed: 'The capture contains explicit failure evidence.',
            incomplete: 'The capture explicitly reports an incomplete response.', cancelled: 'The capture explicitly reports a cancelled response.',
            pending: 'The capture only shows a queued or in-progress response.', 'missing-terminal': 'No confirmed terminal event was found.',
            'error-event': 'A general error event was observed, but no terminal response status was confirmed.',
            ambiguous: 'The terminal evidence conflicts, is truncated, or could not be read.',
            'request-not-response': 'This is a client request event, not a response capture.',
            'not-provided': 'Enter a response capture first.', 'invalid-json': 'The response JSON could not be read.',
            'invalid-shape': 'Expected one Responses response or event object.', 'too-large': 'The response exceeds 64 KiB.',
            'too-many-lines': 'The response exceeds 2,048 lines.',
        },
        warnings: {
            'invalid-event': 'A dispatched event was not a typed JSON object.',
            'invalid-frame': 'A dispatched SSE data frame was not valid JSON.',
            'unfinished-frame': 'The final SSE frame had no terminating blank line and was not counted.',
            'done-marker': '[DONE] was observed and does not by itself confirm a Responses completion.',
            'type-mismatch': 'The SSE event name and JSON type disagreed.',
            'invalid-terminal': 'A terminal event lacked a response object.',
            'status-mismatch': 'A terminal event disagreed with the enclosed response type or status.',
            'invalid-status': 'The response snapshot did not show a recognized status.',
            'multiple-responses': 'The capture mixed different responses and cannot be interpreted as one.',
            'mixed-streams': 'The capture may mix different WebSocket streams. Inspect each stream separately.',
            'invalid-stream-id': 'An unrecognized WebSocket stream marker prevents confirming a single stream.',
            'client-event': 'The response editor contains a client request event. Inspect requests and responses separately.',
            'attempt-boundary': 'Events crossed a response start or end boundary. Inspect each attempt separately.',
            'competing-terminal': 'The capture contained conflicting ending evidence.',
            'error-event': 'A general error event is not the same as response.failed.',
            'invalid-token-count': 'The response had a reasoning-token count outside the supported integer range.',
            'conflicting-token-count': 'The response reported conflicting reasoning-token counts.',
            'conflicting-effort': 'The response reported conflicting reasoning-effort values.',
        },
        request: {
            'response-not-request': 'This is a response object or event, not a request. Paste the redacted request JSON here instead.',
            'client-event-not-create': 'Expected an HTTP create body or a WebSocket response.create event, not another client event.',
            'invalid-json': 'The request was not valid JSON.', 'invalid-shape': 'Expected one request JSON object.',
            'too-large': 'The request exceeds 64 KiB.', 'too-many-lines': 'The request exceeds 2,048 lines.',
        },
        summary: {
            heading: 'Responses capture diagnostic summary', format: 'Selected format', findings: 'Findings',
            warnings: 'Notes', limit: 'Capture evidence only. This does not verify the provider or execution mode.',
            copied: 'Diagnostic summary copied.', manual: 'Clipboard unavailable. Select and copy the preview manually.',
            separator: ': ',
        },
        file: {
            loading: 'Reading local file.', loaded: 'Local file loaded. Check the selected format before inspecting.',
            'too-large': 'The file exceeds 64 KiB and was not loaded.', 'too-many-lines': 'The file exceeds 2,048 lines and was not loaded.',
            invalid: 'Select a file containing valid UTF-8 text.', empty: 'The file has no text. The previous input was kept.',
            unreadable: 'Could not read the local file. The previous input was kept.',
        },
        missing: 'Not shown', unknown: 'Unrecognized', conflicting: 'Conflicting',
        example: 'Synthetic example loaded; inspect it when ready.', cleared: 'Inputs and results cleared.',
    };

    const by = (name) => root.querySelector(`[data-${name}]`);
    const mode = by('response-mode');
    const request = by('request-input');
    const input = by('response-input');
    const fileChooser = by('response-file');
    const fileStatus = by('response-file-status');
    const details = by('response-details');
    const warnings = by('response-warnings');
    const status = by('response-status');
    const summary = by('response-summary');
    const summaryText = by('response-summary-text');
    const copyStatus = by('response-copy-status');
    const outputFields = ['response-count', 'request-effort', 'response-effort', 'response-tokens'];
    let revision = 0;
    let fileRevision = 0;
    let copying = false;

    function effortLabel(value) {
        if (value === 'not-shown') return labels.missing;
        if (value === 'unrecognized') return labels.unknown;
        if (value === 'conflicting') return labels.conflicting;
        return value;
    }

    function clearResult() {
        status.textContent = '';
        details.hidden = true;
        warnings.hidden = true;
        warnings.replaceChildren();
        for (const name of outputFields) by(name).textContent = '';
        revision++;
        copying = false;
        summary.hidden = true;
        summary.open = false;
        summaryText.value = '';
        copyStatus.textContent = '';
    }

    function cancelFileRead() {
        fileRevision++;
        fileChooser.value = '';
        fileStatus.textContent = '';
    }

    function reset() {
        cancelFileRead();
        input.value = '';
        request.value = '';
        clearResult();
    }

    by('response-open-file').addEventListener('click', () => fileChooser.click());
    fileChooser.addEventListener('change', async () => {
        const file = fileChooser.files?.[0];
        cancelFileRead();
        if (!file) return;
        if (file.size > core.MAX_BYTES) {
            fileStatus.textContent = labels.file['too-large'];
            return;
        }
        const current = fileRevision;
        fileStatus.textContent = labels.file.loading;
        let bytes;
        try {
            bytes = await file.arrayBuffer();
        } catch {
            if (current === fileRevision) fileStatus.textContent = labels.file.unreadable;
            return;
        }
        if (current !== fileRevision) return;
        if (bytes.byteLength > core.MAX_BYTES) {
            fileStatus.textContent = labels.file['too-large'];
            return;
        }
        let text;
        try {
            text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
        } catch {
            fileStatus.textContent = labels.file.invalid;
            return;
        }
        if (text.includes('\0')) {
            fileStatus.textContent = labels.file.invalid;
            return;
        }
        const limit = core.inputLimitError(text);
        if (limit || !text.trim()) {
            fileStatus.textContent = labels.file[limit || 'empty'];
            return;
        }
        // Replace only the response editor. Keep the selected mode and separate request,
        // and never infer extra SSE separators from the file ending.
        input.value = text;
        clearResult();
        fileStatus.textContent = labels.file.loaded;
        input.focus();
    });

    by('response-run').addEventListener('click', () => {
        cancelFileRead();
        clearResult();
        const result = core.inspectResponse(input.value, mode.value);
        const requestResult = core.readRequest(request.value);
        status.textContent = labels.status[result.status];
        by('response-count').textContent = String(result.events);
        by('request-effort').textContent = effortLabel(requestResult.effort);
        by('response-effort').textContent = effortLabel(result.responseEffort);
        by('response-tokens').textContent = result.reasoningTokens === null ? labels.missing : String(result.reasoningTokens);
        details.hidden = false;
        const notes = result.warnings.map(code => labels.warnings[code]);
        if (labels.request[requestResult.status]) notes.push(labels.request[requestResult.status]);
        warnings.replaceChildren(...notes.map(text => {
            const li = document.createElement('li');
            li.textContent = text;
            return li;
        }));
        warnings.hidden = notes.length === 0;
        if (result.status === 'not-provided') return;

        // Serialize only fixed labels and the parser's bounded, rendered evidence.
        // Never include editor text, IDs, output, raw errors, or arbitrary fields.
        const reportLabels = labels.summary;
        const line = (key, value) => key + reportLabels.separator + value;
        const entries = outputFields.map(name => {
            const field = by(name);
            return line(field.previousElementSibling.textContent, field.textContent);
        });
        summaryText.value = [
            reportLabels.heading,
            line(reportLabels.format, mode.value === 'sse' ? 'SSE' : 'JSON'),
            line(reportLabels.findings, status.textContent),
            ...entries,
            ...(notes.length ? [reportLabels.warnings + reportLabels.separator.trimEnd(), ...notes.map(note => '- ' + note)] : []),
            '',
            reportLabels.limit,
        ].join('\n');
        summary.hidden = false;
    });

    by('response-summary-copy').addEventListener('click', async () => {
        if (summary.hidden || !summary.open || !summaryText.value || copying) return;
        const current = revision;
        copying = true;
        copyStatus.textContent = '';
        let copied = false;
        try {
            if (globalThis.isSecureContext && navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(summaryText.value);
                copied = true;
            }
        } catch {
            // Some browsers disallow clipboard access. The preview is selectable.
        }
        if (current !== revision) return;
        copying = false;
        copyStatus.textContent = copied ? labels.summary.copied : labels.summary.manual;
    });

    by('response-example').addEventListener('click', () => {
        cancelFileRead();
        mode.value = 'sse';
        input.value = 'event: response.completed\ndata: {"type":"response.completed","response":{"object":"response","status":"completed","reasoning":{"effort":"medium"},"usage":{"output_tokens_details":{"reasoning_tokens":0}}}}\n\n';
        request.value = '{"reasoning":{"effort":"medium"}}';
        request.closest('details').open = true;
        clearResult();
        status.textContent = labels.example;
        input.focus();
    });

    by('response-clear').addEventListener('click', () => {
        reset();
        status.textContent = labels.cleared;
        input.focus();
    });
    const invalidate = () => {
        cancelFileRead();
        clearResult();
    };
    for (const element of [request, input]) element.addEventListener('input', invalidate);
    mode.addEventListener('change', invalidate);
    // Reset inputs before a page leaves the tab's active view, including bfcache.
    window.addEventListener('pagehide', reset);
    window.addEventListener('pageshow', event => { if (event.persisted) reset(); });
    reset();
    root.hidden = false;
})();
