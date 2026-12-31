const test = require('node:test');
const assert = require('node:assert/strict');
const clipboard = require('../assets/js/tools/clipboard.js');

test('legacy clipboard declines a value when textarea normalization would alter it', () => {
    const originalDocument = globalThis.document;
    const writes = [];
    let textareaValue = '';
    let appended = 0;
    const textarea = {
        set value(value) { textareaValue = value.replace(/\r\n?/g, '\n'); },
        get value() { return textareaValue; },
        setAttribute() {}, style: {}, focus() {}, select() {}, remove() {}
    };
    globalThis.document = {
        body: { appendChild() { appended++; } },
        createElement: () => textarea,
        execCommand(command) {
            assert.equal(command, 'copy');
            writes.push(textarea.value);
            return true;
        }
    };
    try {
        assert.equal(clipboard.fallbackCopy('first\r\nsecond'), false);
        assert.equal(appended, 0);
        assert.deepEqual(writes, []);
        assert.equal(clipboard.fallbackCopy('first\nsecond'), true);
        assert.equal(clipboard.fallbackCopy(' \t '), true);
        assert.deepEqual(writes, ['first\nsecond', ' \t ']);
    } finally {
        if (originalDocument === undefined) delete globalThis.document;
        else globalThis.document = originalDocument;
    }
});
