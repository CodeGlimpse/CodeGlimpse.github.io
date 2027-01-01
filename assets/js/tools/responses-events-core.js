(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.CodeGlimpseResponsesEvents = api;
})(globalThis, function () {
    const MAX_BYTES = 64 * 1024;
    const MAX_LINES = 2048;
    const MAX_TOKENS = 1_000_000_000;
    const EFFORTS = new Set(['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']);
    const TERMINALS = new Map([
        ['response.completed', 'completed'],
        ['response.failed', 'failed'],
        ['response.incomplete', 'incomplete'],
    ]);
    const CLIENT_EVENTS = new Set(['response.create', 'response.steer']);
    const SNAPSHOT_STATUSES = new Set(['completed', 'failed', 'incomplete', 'cancelled', 'queued', 'in_progress']);
    const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
    const own = (value, key) => object(value) && Object.hasOwn(value, key) ? value[key] : undefined;

    function responseId(value) {
        const id = own(value, 'id');
        return typeof id === 'string' && id.trim() ? id : null;
    }

    function isClientEvent(value) { return CLIENT_EVENTS.has(own(value, 'type')); }

    function isResponseEvent(value) {
        const type = own(value, 'type');
        return typeof type === 'string' && (type.startsWith('response.') || type === 'error');
    }

    function bound(input) {
        if (typeof input !== 'string') return 'invalid-shape';
        if (input.length > MAX_BYTES || new TextEncoder().encode(input).length > MAX_BYTES) return 'too-large';
        if ((input.match(/\r\n|\r|\n/g)?.length ?? 0) + 1 > MAX_LINES) return 'too-many-lines';
        return null;
    }

    function effort(value) {
        if (value === undefined || value === null) return 'not-shown';
        return EFFORTS.has(value) ? value : 'unrecognized';
    }

    function readRequest(input) {
        const error = bound(input);
        if (error) return { status: error, effort: 'not-shown' };
        if (!input.trim()) return { status: 'not-provided', effort: 'not-shown' };
        let value;
        try { value = JSON.parse(input.replace(/^\uFEFF/, '')); } catch {
            return { status: 'invalid-json', effort: 'not-shown' };
        }
        if (!object(value)) return { status: 'invalid-shape', effort: 'not-shown' };
        if (own(value, 'object') === 'response') {
            return { status: 'response-not-request', effort: 'not-shown' };
        }
        // Responses WebSocket response.create is a client event with the
        // ordinary create body at the top level, not a server response event
        // or the nested response object used by a different protocol.
        if (own(value, 'type') === 'response.create') {
            if (own(value, 'response') !== undefined) return { status: 'invalid-shape', effort: 'not-shown' };
        } else if (isClientEvent(value)) {
            return { status: 'client-event-not-create', effort: 'not-shown' };
        } else if (isResponseEvent(value)) {
            return { status: 'response-not-request', effort: 'not-shown' };
        }
        return { status: 'observed', effort: effort(own(own(value, 'reasoning'), 'effort')) };
    }

    function report(status, warnings = [], events = 0, responseEffort = 'not-shown', reasoningTokens = null) {
        return { status, warnings, events, responseEffort, reasoningTokens };
    }

    function collect() {
        const ids = new Set();
        const terminalKinds = new Set();
        const streamIds = new Set();
        let seenUnnamedStream = false;
        const returnedEfforts = new Set();
        const terminalTokens = new Set();
        const warnings = new Set();
        let severe = false;
        let genericError = false;
        let seenStart = false;
        let seenDone = false;
        let dispatched = 0;
        let previousTerminalId;

        function warn(reason, blocksConclusion = false) {
            warnings.add(reason);
            if (blocksConclusion) severe = true;
        }

        function noteStream(payload) {
            const stream = own(payload, 'stream_id');
            if (stream === undefined) seenUnnamedStream = true;
            else if (typeof stream === 'string' && /^[A-Za-z0-9._-]{1,256}$/.test(stream)) streamIds.add(stream);
            else {
                warn('invalid-stream-id', true);
                return;
            }
            // Named WebSocket streams can run independently; a server event
            // without a lane marker cannot safely be tied to a named stream
            // in a sanitized or mixed capture. Never merge their evidence.
            if (streamIds.size > 1 || (streamIds.size && seenUnnamedStream)) warn('mixed-streams', true);
        }

        function noteResponse(value, terminal) {
            const id = responseId(value);
            if (id !== null) ids.add(id);
            const foundEffort = effort(own(own(value, 'reasoning'), 'effort'));
            if (foundEffort !== 'not-shown') returnedEfforts.add(foundEffort);
            if (!terminal) return;

            const count = own(own(own(value, 'usage'), 'output_tokens_details'), 'reasoning_tokens');
            if (count === undefined || count === null) return;
            if (Number.isSafeInteger(count) && count >= 0 && count <= MAX_TOKENS) terminalTokens.add(count);
            else warn('invalid-token-count');
        }

        function noteEvent(payload, eventName = '') {
            dispatched++;
            if (!object(payload) || typeof own(payload, 'type') !== 'string' || !payload.type) {
                warn('invalid-event', true);
                return;
            }
            const { type } = payload;
            if (eventName && eventName !== 'message' && eventName !== type) {
                warn('type-mismatch', true);
                return;
            }

            if (isClientEvent(payload)) {
                warn('client-event', true);
                return;
            }
            if (type.startsWith('response.') || type === 'error') noteStream(payload);
            if (seenDone && (type.startsWith('response.') || type === 'error')) warn('attempt-boundary', true);
            if (type === 'response.created') {
                // IDs may be absent in a sanitized capture. Do not combine
                // a new lifecycle with an earlier start or terminal.
                if (seenStart || terminalKinds.size || genericError) warn('attempt-boundary', true);
                seenStart = true;
            }

            if (type === 'error') {
                genericError = true;
                warn('error-event');
                return;
            }

            if (!type.startsWith('response.')) return;
            const value = own(payload, 'response');
            const terminal = TERMINALS.get(type);
            // A later nonterminal event may be an out-of-order or partial capture.
            // Do not attach the earlier terminal's evidence to the whole record.
            if (terminalKinds.size && !terminal) warn('attempt-boundary', true);
            if (terminal) {
                if (!object(value)) {
                    warn('invalid-terminal', true);
                    return;
                }
                const objectType = own(value, 'object');
                const status = own(value, 'status');
                if ((objectType !== undefined && objectType !== 'response')
                    || (status !== undefined && status !== terminal)) {
                    warn('status-mismatch', true);
                    return;
                }
                const terminalId = responseId(value);
                // Same-kind endings without IDs could be separate redacted attempts.
                // Keep known same-ID duplicates, but do not pool unknown endings.
                if (previousTerminalId !== undefined && (previousTerminalId === null || terminalId === null)) {
                    warn('attempt-boundary', true);
                }
                previousTerminalId = terminalId;
                terminalKinds.add(terminal);
            }
            if (object(value)) noteResponse(value, Boolean(terminal));
        }

        function noteDone() {
            seenDone = true;
            warn('done-marker');
        }

        function noteSnapshot(value) {
            const status = own(value, 'status');
            if (!SNAPSHOT_STATUSES.has(status)) {
                warn('invalid-status', true);
                return 'ambiguous';
            }
            const terminal = status !== 'queued' && status !== 'in_progress';
            if (terminal) terminalKinds.add(status);
            noteResponse(value, terminal);
            return terminal ? status : 'pending';
        }

        function finish(snapshotStatus = null) {
            if (ids.size > 1) warn('multiple-responses', true);
            if (terminalKinds.size > 1 || (genericError && terminalKinds.has('completed'))) warn('competing-terminal', true);
            if (returnedEfforts.size > 1) warn('conflicting-effort');
            if (terminalTokens.size > 1) warn('conflicting-token-count');
            if (severe) return report('ambiguous', [...warnings], dispatched);
            return report(
                snapshotStatus ?? terminalKinds.values().next().value ?? (genericError ? 'error-event' : 'missing-terminal'),
                [...warnings],
                dispatched,
                returnedEfforts.size > 1 ? 'conflicting' : returnedEfforts.values().next().value ?? 'not-shown',
                terminalTokens.size === 1 && !warnings.has('invalid-token-count') ? terminalTokens.values().next().value : null,
            );
        }

        return { noteEvent, noteSnapshot, noteDone, warn, finish };
    }

    function inspectSSE(text) {
        const captured = collect();
        // The final split item is not a complete line. A terminal JSON inside
        // data does not count unless an actual blank line dispatched its frame.
        const lines = text.split(/\r\n|\r|\n/);
        let data = [];
        let eventName = '';

        for (let index = 0; index < lines.length - 1; index++) {
            const line = lines[index];
            if (!line) {
                if (data.length) {
                    const joined = data.join('\n');
                    if (joined === '[DONE]') captured.noteDone();
                    else {
                        let payload;
                        try { payload = JSON.parse(joined); } catch { captured.warn('invalid-frame', true); }
                        if (payload !== undefined) captured.noteEvent(payload, eventName);
                    }
                }
                data = [];
                eventName = '';
                continue;
            }
            if (line.startsWith(':')) continue;
            const colon = line.indexOf(':');
            const field = colon === -1 ? line : line.slice(0, colon);
            let value = colon === -1 ? '' : line.slice(colon + 1);
            if (value.startsWith(' ')) value = value.slice(1);
            if (field === 'data') data.push(value);
            if (field === 'event') eventName = value;
        }
        if (data.length || eventName || /^(?:data|event)(?::|$)/.test(lines.at(-1))) {
            captured.warn('unfinished-frame', true);
        }
        return captured.finish();
    }

    function inspectResponse(input, mode) {
        const error = bound(input);
        if (error) return report(error);
        const text = input.replace(/^\uFEFF/, '');
        if (!text.trim()) return report('not-provided');
        if (mode === 'sse') return inspectSSE(text);
        if (mode !== 'json') return report('invalid-shape');

        let value;
        try { value = JSON.parse(text); } catch { return report('invalid-json'); }
        if (!object(value)) return report('invalid-shape');
        if (isClientEvent(value)) return report('request-not-response');

        const captured = collect();
        if (own(value, 'object') === 'response') return captured.finish(captured.noteSnapshot(value));
        if (isResponseEvent(value)) {
            captured.noteEvent(value);
            return captured.finish();
        }
        return report('invalid-shape');
    }

    return Object.freeze({ inspectResponse, readRequest, inputLimitError: bound, MAX_BYTES, MAX_LINES, MAX_TOKENS });
});
