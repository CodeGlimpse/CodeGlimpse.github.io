const test = require('node:test');
const assert = require('node:assert/strict');

const { inspectResponse, readRequest, MAX_BYTES, MAX_LINES, MAX_TOKENS } = require('../assets/js/tools/responses-events-core.js');

const capture = (kind, response = {}) => ({
    type: 'response.' + kind,
    response: { object: 'response', status: kind, ...response },
});
const frame = (value, eol = '\n') => 'data: ' + JSON.stringify(value) + eol + eol;
const sse = (value) => inspectResponse(value, 'sse');
const json = (value) => inspectResponse(JSON.stringify(value), 'json');

test('recognizes each terminal type as an observation, not an inferred cause', () => {
    for (const status of ['completed', 'failed', 'incomplete']) {
        assert.equal(sse(frame(capture(status))).status, status);
        assert.equal(json(capture(status)).status, status);
    }
    assert.equal(sse(frame({ type: 'response.output_text.done' })).status, 'missing-terminal');
});

test('a final event at EOF without a real blank line is not dispatched', () => {
    for (const terminator of ['', '\n', '\r\n', '\r']) {
        const result = sse('data:' + JSON.stringify(capture('completed')) + terminator);
        assert.equal(result.status, 'ambiguous');
        assert.equal(result.events, 0);
        assert.deepEqual(result.warnings, ['unfinished-frame']);
    }
    for (const eol of ['\n', '\r\n', '\r']) assert.equal(sse(frame(capture('completed'), eol)).status, 'completed');
});

test('SSE accepts BOM, comments, one optional field space, multiline data, and CRLF', () => {
    const text = '\uFEFF:heartbeat\r\nid: a\r\nevent: response.completed\r\n' +
        'data: {"type":"response.completed",\r\n' +
        'data:  "response":{"status":"completed","object":"response"}}\r\n\r\n:trailing comment';
    const result = sse(text);
    assert.equal(result.status, 'completed');
    assert.equal(result.events, 1);
    assert.deepEqual(result.warnings, []);
});

test('a dangling data frame after an explicit terminal is kept uncertain', () => {
    assert.equal(sse(frame(capture('completed')) + 'data: {"type":"response.failed"}\n').status, 'ambiguous');
    assert.equal(sse(frame(capture('completed')) + ': heartbeat').status, 'completed');
});

test('data/field updates are case-sensitive and generic message envelope can carry JSON type', () => {
    assert.equal(sse('Data: ' + JSON.stringify(capture('completed')) + '\n\n').status, 'missing-terminal');
    assert.equal(sse('event: message\n' + frame(capture('completed'))).status, 'completed');
    assert.equal(sse('event: response.failed\n' + frame(capture('completed'))).status, 'ambiguous');
});

test('DONE marker and generic error do not establish a Responses terminal status', () => {
    assert.deepEqual(sse('data: [DONE]\n\n'), {
        status: 'missing-terminal', warnings: ['done-marker'], events: 0,
        responseEffort: 'not-shown', reasoningTokens: null,
    });
    const error = { type: 'error', message: 'capture-private-marker' };
    for (const result of [json(error), sse(frame(error))]) {
        assert.equal(result.status, 'error-event');
        assert.deepEqual(result.warnings, ['error-event']);
        assert.doesNotMatch(JSON.stringify(result), /capture-private-marker/);
    }
    assert.equal(sse(frame(capture('completed')) + frame(error)).status, 'ambiguous');
});

test('reports contradictory status, incorrect object type, and missing response container', () => {
    for (const value of [
        capture('completed', { status: 'failed' }), capture('completed', { status: null }),
        capture('completed', { object: 'other' }),
    ]) assert.deepEqual(json(value).warnings, ['status-mismatch']);
    assert.deepEqual(json({ type: 'response.completed' }).warnings, ['invalid-terminal']);
    assert.deepEqual(json(capture('completed', { status: undefined, object: undefined })).warnings, []);
});

test('same-kind duplicates do not turn a valid ending into a separate ending', () => {
    const done = frame(capture('completed', { id: 'redacted-one' }));
    const result = sse(done + done);
    assert.equal(result.events, 2);
    assert.equal(result.status, 'completed');
    assert.deepEqual(result.warnings, []);
});

test('same-kind endings need IDs before their evidence can be pooled', () => {
    const usage = { output_tokens_details: { reasoning_tokens: 23 } };
    for (const [first, second] of [[undefined, undefined], ['one', undefined], [null, 'one'], [' ', 'one']]) {
        const result = sse(frame(capture('completed', { id: first, reasoning: { effort: 'high' }, usage }))
            + frame(capture('completed', { id: second })));
        assert.deepEqual(result, {
            status: 'ambiguous', warnings: ['attempt-boundary'], events: 2,
            responseEffort: 'not-shown', reasoningTokens: null,
        });
    }
});

test('mixed response IDs or different terminal states suppress interpretation and metadata', () => {
    for (const input of [
        frame({ type: 'response.created', response: { id: 'private-A' } }) + frame(capture('completed', { id: 'private-B', reasoning: { effort: 'high' } })),
        frame(capture('completed', { id: 'private-A' })) + frame(capture('failed', { id: 'private-A' })),
    ]) {
        const result = sse(input);
        assert.equal(result.status, 'ambiguous');
        assert.equal(result.responseEffort, 'not-shown');
        assert.doesNotMatch(JSON.stringify(result), /private-[AB]/);
    }
});

test('malformed SSE data cannot be upgraded by a later coherent record', () => {
    const result = sse('data: {synthetic-prefix-secret}\n\n' + frame(capture('completed')));
    assert.equal(result.status, 'ambiguous');
    assert.equal(result.events, 1);
    assert.deepEqual(result.warnings, ['invalid-frame']);
    assert.doesNotMatch(JSON.stringify(result), /synthetic-prefix-secret/);
});

test('explicit JSON mode recognizes single response snapshots, including queued/cancelled', () => {
    for (const status of ['completed', 'failed', 'incomplete', 'cancelled', 'queued', 'in_progress']) {
        const result = json({ object: 'response', status });
        assert.equal(result.status, ['queued', 'in_progress'].includes(status) ? 'pending' : status);
        assert.equal(result.events, 0);
    }
    assert.deepEqual(json({ object: 'response', status: 'unknown-private' }).warnings, ['invalid-status']);
    assert.equal(json({ status: 'completed' }).status, 'invalid-shape');
});

test('mode choice does not silently reinterpret JSON as SSE or stream text as JSON', () => {
    assert.equal(sse(JSON.stringify(capture('completed'))).status, 'missing-terminal');
    assert.equal(inspectResponse(frame(capture('completed')), 'json').status, 'invalid-json');
    assert.equal(json([capture('completed')]).status, 'invalid-shape');
    assert.equal(inspectResponse(JSON.stringify(capture('completed')), 'other').status, 'invalid-shape');
});

test('the request reader does not infer requested effort from an obvious response', () => {
    const marker = 'synthetic-request-mixup';
    for (const value of [
        { object: 'response', status: 'completed', id: marker, reasoning: { effort: 'high' } },
        { object: 'response', status: 'queued' },
        capture('completed', { reasoning: { effort: 'high' } }),
        { type: 'response.created', response: { reasoning: { effort: 'low' } } },
        { type: 'error', message: marker },
    ]) {
        assert.deepEqual(readRequest(JSON.stringify(value)), { status: 'response-not-request', effort: 'not-shown' });
    }
    assert.deepEqual(readRequest('{"input":[{"type":"message","role":"user"}],"reasoning":{"effort":"low"}}'),
        { status: 'observed', effort: 'low' });
    assert.equal(json({ object: 'response', status: 'completed', reasoning: { effort: 'high' } }).responseEffort, 'high');
    assert.equal(json(capture('completed')).status, 'completed');
    assert.equal(json({ type: 'error' }).status, 'error-event');
});

test('request effort, response effort and observed zero tokens are independent fields', () => {
    assert.deepEqual(readRequest('{"reasoning":{"effort":"high"}}'), { status: 'observed', effort: 'high' });
    const result = json(capture('incomplete', { reasoning: { effort: 'low' }, usage: { output_tokens_details: { reasoning_tokens: 0 } } }));
    assert.equal(result.status, 'incomplete');
    assert.equal(result.responseEffort, 'low');
    assert.equal(result.reasoningTokens, 0);
    assert.equal(json(capture('completed')).reasoningTokens, null);
    assert.equal(json({ object: 'response', status: 'in_progress', usage: { output_tokens_details: { reasoning_tokens: 11 } } }).reasoningTokens, null);
});

test('alternates or unknown effort labels are not echoed or interpreted', () => {
    for (const value of ['some-private-label', 5, '', {}]) {
        assert.deepEqual(readRequest(JSON.stringify({ reasoning: { effort: value } })), { status: 'observed', effort: 'unrecognized' });
        assert.equal(json(capture('completed', { reasoning: { effort: value } })).responseEffort, 'unrecognized');
    }
    assert.equal(readRequest('{"reasoning_effort":"medium","headers":{"reasoning.effort":"high"}}').effort, 'not-shown');
    assert.equal(json(capture('completed', { reasoning_effort: 'high' })).responseEffort, 'not-shown');
});

test('bounds token counts to safe observed integers, allowing zero and the fixed maximum', () => {
    for (const count of [-1, 0.1, MAX_TOKENS + 1, Number.MAX_SAFE_INTEGER + 1, '0']) {
        const result = json(capture('completed', { usage: { output_tokens_details: { reasoning_tokens: count } } }));
        assert.equal(result.reasoningTokens, null);
        assert.deepEqual(result.warnings, ['invalid-token-count']);
    }
    assert.equal(json(capture('completed', { usage: { output_tokens_details: { reasoning_tokens: MAX_TOKENS } } })).reasoningTokens, MAX_TOKENS);
});

test('separately signals conflicting captured effort or usage without inventing a value', () => {
    const end = (effort, tokens) => frame(capture('completed', {
        id: 'demo', reasoning: { effort }, usage: { output_tokens_details: { reasoning_tokens: tokens } },
    }));
    const result = sse(end('high', 0) + end('medium', 2));
    assert.equal(result.status, 'completed');
    assert.equal(result.responseEffort, 'conflicting');
    assert.equal(result.reasoningTokens, null);
    assert.ok(result.warnings.includes('conflicting-token-count'));
});

test('input is bounded by UTF-8 bytes and lines before parsing in either field', () => {
    for (const [value, status] of [
        ['A'.repeat(MAX_BYTES + 1), 'too-large'],
        ['界'.repeat(MAX_BYTES >> 1), 'too-large'],
        ['\r\n'.repeat(MAX_LINES), 'too-many-lines'],
    ]) {
        assert.equal(sse(value).status, status);
        assert.equal(readRequest(value).status, status);
    }
    assert.equal(readRequest('{bad}').status, 'invalid-json');
    assert.equal(readRequest('[{}]').status, 'invalid-shape');
});

test('report shape never reflects IDs, headers, text, raw reasoning, or error payloads', () => {
    const marker = 'secret-demo-marker';
    const captureRecord = capture('failed', {
        id: marker, output: [marker], error: { message: marker }, metadata: { marker },
        reasoning: { summary: [{ text: marker }], effort: 'low' },
    });
    const report = sse(frame(captureRecord));
    assert.deepEqual(Object.keys(report).sort(), ['events', 'reasoningTokens', 'responseEffort', 'status', 'warnings']);
    assert.doesNotMatch(JSON.stringify(report), /secret-demo-marker/);
    assert.doesNotMatch(JSON.stringify(readRequest(JSON.stringify({ model: marker, input: marker, reasoning: { effort: 'max' } }))), /secret-demo-marker/);
});

test('capture boundaries suppress completion and metadata without relying on IDs', () => {
    const created = frame({ type: 'response.created', response: { status: 'in_progress' } });
    const completed = frame(capture('completed', {
        reasoning: { effort: 'medium' },
        usage: { output_tokens_details: { reasoning_tokens: 5 } },
    }));
    const marker = 'data: [DONE]\n\n';
    for (const text of [completed + created, created + created + completed, marker + completed, completed + marker + completed]) {
        const result = sse(text);
        assert.equal(result.status, 'ambiguous');
        assert.ok(result.warnings.includes('attempt-boundary'));
        assert.equal(result.responseEffort, 'not-shown');
        assert.equal(result.reasoningTokens, null);
    }
    const valid = sse(created + completed + marker + ': heartbeat');
    assert.equal(valid.status, 'completed');
    assert.equal(valid.reasoningTokens, 5);
    assert.deepEqual(valid.warnings, ['done-marker']);
});

test('later nonterminal Responses events make a terminal capture ambiguous without a second start', () => {
    const progress = frame({ type: 'response.output_text.delta', sequence_number: 2,
        item_id: 'fixture-item-only', delta: 'fixture-output-only' });
    for (const kind of ['completed', 'failed', 'incomplete']) {
        const end = frame({ ...capture(kind, {
            id: 'synthetic-same-attempt',
            reasoning: { effort: 'high' },
            usage: { output_tokens_details: { reasoning_tokens: 321 } },
        }), sequence_number: 40 });
        assert.deepEqual(sse(end + progress), {
            status: 'ambiguous', warnings: ['attempt-boundary'], events: 2,
            responseEffort: 'not-shown', reasoningTokens: null,
        });
        for (const isolated of [progress + end, end + ': heartbeat\n\n', end + end]) {
            const result = sse(isolated);
            assert.equal(result.status, kind);
            assert.equal(result.responseEffort, 'high');
            assert.equal(result.reasoningTokens, 321);
            assert.deepEqual(result.warnings, []);
        }
    }
});

test('accepts a flat Responses WebSocket create request, not client steering or server responses', () => {
    const marker = 'private-lane-and-input-fixture';
    assert.deepEqual(readRequest(JSON.stringify({
        type: 'response.create', stream_id: marker, input: marker,
        reasoning: { effort: 'high' },
    })), { status: 'observed', effort: 'high' });
    assert.deepEqual(readRequest(JSON.stringify({ type: 'response.create', reasoning: { effort: 'persistent' } })),
        { status: 'observed', effort: 'unrecognized' });
    assert.deepEqual(readRequest(JSON.stringify({ type: 'response.create', response: { reasoning: { effort: 'high' } } })),
        { status: 'invalid-shape', effort: 'not-shown' });
    assert.deepEqual(readRequest(JSON.stringify({ type: 'response.create', object: 'response', reasoning: { effort: 'high' } })),
        { status: 'response-not-request', effort: 'not-shown' });
    assert.deepEqual(readRequest(JSON.stringify({ type: 'response.steer', reasoning: { effort: 'high' } })),
        { status: 'client-event-not-create', effort: 'not-shown' });
});

test('never treats outbound WebSocket client events as response evidence', () => {
    for (const kind of ['response.create', 'response.steer']) {
        const outbound = { type: kind, stream_id: 'private-client-lane', reasoning: { effort: 'high' } };
        assert.deepEqual(json(outbound), {
            status: 'request-not-response', warnings: [], events: 0,
            responseEffort: 'not-shown', reasoningTokens: null,
        });
        const result = sse(frame(outbound) + frame(capture('completed', {
            reasoning: { effort: 'medium' }, usage: { output_tokens_details: { reasoning_tokens: 19 } },
        })));
        assert.equal(result.status, 'ambiguous');
        assert.ok(result.warnings.includes('client-event'));
        assert.equal(result.responseEffort, 'not-shown');
        assert.equal(result.reasoningTokens, null);
        assert.doesNotMatch(JSON.stringify(result), /private-client-lane/);
    }
});

test('uses explicit named WebSocket stream boundaries even when IDs were redacted', () => {
    const terminal = { ...capture('completed', { reasoning: { effort: 'medium' },
        usage: { output_tokens_details: { reasoning_tokens: 19 } } }), stream_id: 'private-stream-a' };
    const delta = { type: 'response.output_text.delta', stream_id: 'private-stream-a', delta: 'private-output' };
    const one = sse(frame(delta) + frame(terminal));
    assert.equal(one.status, 'completed');
    assert.equal(one.reasoningTokens, 19);
    assert.deepEqual(one.warnings, []);
    for (const mixed of [
        { ...delta, stream_id: 'private-stream-b' },
        { ...delta, stream_id: undefined },
        { ...delta, stream_id: null },
        { ...delta, stream_id: '' },
        { ...delta, stream_id: 'x'.repeat(257) },
    ]) {
        const result = sse(frame(mixed) + frame(terminal));
        assert.equal(result.status, 'ambiguous');
        assert.ok(result.warnings.includes('mixed-streams') || result.warnings.includes('invalid-stream-id'));
        assert.equal(result.events, 2);
        assert.equal(result.reasoningTokens, null);
        assert.equal(result.responseEffort, 'not-shown');
        assert.doesNotMatch(JSON.stringify(result), /private-stream|private-output/);
    }
    assert.equal(json(terminal).status, 'completed');
    assert.deepEqual(json({ ...terminal, stream_id: ['private-stream'] }).warnings, ['invalid-stream-id']);
});
