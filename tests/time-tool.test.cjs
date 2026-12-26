const test = require('node:test');
const assert = require('node:assert/strict');
const timeTool = require('../assets/js/tools/time-core.js');

test('parses seconds, milliseconds, negative timestamps, and rejects trailing text', () => {
    assert.equal(timeTool.parseTimestamp('0').milliseconds, 0);
    assert.equal(timeTool.parseTimestamp('1700000000').milliseconds, 1700000000000);
    assert.equal(timeTool.parseTimestamp('1700000000000').milliseconds, 1700000000000);
    assert.equal(timeTool.parseTimestamp('-1').milliseconds, -1000);
    assert.throws(() => timeTool.parseTimestamp('123abc'), SyntaxError);
});

test('rejects unsafe timestamps and invalid timezone calendar input', () => {
    assert.throws(() => timeTool.parseTimestamp('9007199254740992', 'milliseconds'), RangeError);
    assert.throws(() => timeTool.parseDateTime('2024-13-01 00:00:00'), RangeError);
    assert.throws(() => timeTool.dateTimeToTimestamp('2024-03-10 02:30:00', 'America/New_York'), RangeError);
});

test('converts date time using an explicit timezone and validates calendar dates', () => {
    assert.equal(timeTool.dateTimeToTimestamp('1970-01-01 08:00:00', 'Asia/Shanghai'), 0);
    assert.equal(timeTool.formatDate(new Date(0), 'UTC'), '1970-01-01 00:00:00');
    assert.throws(() => timeTool.parseDateTime('2024-02-30 12:00:00'), RangeError);
});

test('falls back to a usable timezone list when supportedValuesOf is unavailable', () => {
    const original = Intl.supportedValuesOf;
    try {
        Intl.supportedValuesOf = undefined;
        assert.ok(timeTool.getTimezones().includes('UTC'));
    } finally {
        Intl.supportedValuesOf = original;
    }
});

test('uses explicit timestamp units, including early milliseconds and signed microseconds', () => {
    assert.equal(timeTool.parseTimestamp('86400000', 'milliseconds').date.toISOString(), '1970-01-02T00:00:00.000Z');
    assert.equal(timeTool.parseTimestamp('1700000000000000', 'microseconds').date.toISOString(), '2023-11-14T22:13:20.000Z');
    assert.equal(timeTool.parseTimestamp('1700000000000000').unit, 'milliseconds');
    assert.equal(timeTool.parseTimestamp('-1', 'microseconds').milliseconds, -1);
    assert.equal(timeTool.parseTimestamp('1700000000000001', 'microseconds').microseconds, '1700000000000001');
    assert.equal(timeTool.timestampFromSeconds(1793511000, 'microseconds'), '1793511000000000');
    assert.throws(() => timeTool.parseTimestamp('1', 'minutes'), RangeError);
});

test('returns both instants for repeated wall-clock times and requires a choice', () => {
    const options = timeTool.dateTimeCandidates('2026-11-01 01:30:00', 'America/New_York');
    assert.deepEqual(options.map(seconds => new Date(seconds * 1000).toISOString()), [
        '2026-11-01T05:30:00.000Z',
        '2026-11-01T06:30:00.000Z',
    ]);
    assert.throws(() => timeTool.dateTimeToTimestamp('2026-11-01 01:30:00', 'America/New_York'), /occurs more than once/);
    assert.equal(timeTool.dateTimeToTimestamp('2026-11-01 01:30:00', 'America/New_York', 'later'), options[1]);
    const lordHowe = timeTool.dateTimeCandidates('2026-04-05 01:45:00', 'Australia/Lord_Howe');
    assert.equal(lordHowe[1] - lordHowe[0], 1800);
});
