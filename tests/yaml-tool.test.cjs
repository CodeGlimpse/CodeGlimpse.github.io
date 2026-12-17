const test = require('node:test');
const assert = require('node:assert/strict');
const yaml = require('../assets/js/tools/yaml-core.js');

test('parses common YAML mappings and arrays', () => {
    const value = yaml.parseYaml('name: CodeGlimpse\nitems:\n  - JSON\n  - YAML\nenabled: true');
    assert.deepEqual(value, { name: 'CodeGlimpse', items: ['JSON', 'YAML'], enabled: true });
});

test('converts JSON to YAML and back', () => {
    const output = yaml.jsonToYaml('{"name":"CodeGlimpse","count":2}');
    assert.match(output, /name: CodeGlimpse/);
    assert.deepEqual(yaml.yamlToJson(output), { name: 'CodeGlimpse', count: 2 });
});

test('reports invalid YAML indentation', () => {
    assert.throws(() => yaml.parseYaml('root:\n  child: 1\n bad: 2'), SyntaxError);
});

test('preserves sibling fields in sequence mappings and nested collections', () => {
    assert.deepEqual(yaml.parseYaml('people:\n  - name: Ada\n    age: 36\n    settings:\n      active: true'), {
        people: [{ name: 'Ada', age: 36, settings: { active: true } }],
    });
});

test('round-trips JSON nulls, empty collections, quoted keys, and escaped text', () => {
    const values = [
        null, [], {}, '', true, 42,
        { value: null, list: [], object: {}, listOfNulls: [null, {}, []] },
        { 'a:b': 'line one\nline two\n\n', quote: 'he said "hello"', numeric: '1e3', flag: 'true' },
        { people: [{ name: 'Ada', age: 36 }, { name: '中文', active: false }] },
        JSON.parse('{"__proto__":{"safe":true},"constructor":"value"}'),
    ];
    for (const value of values) {
        assert.deepEqual(yaml.yamlToJson(yaml.jsonToYaml(JSON.stringify(value))), value);
    }
});

test('rejects ambiguous or unsupported YAML without losing data', () => {
    for (const input of [
        'key: 1\nkey: 2', 'base: &base [1]\ncopy: *base', 'value: !!str 123',
        'one: 1\n---\ntwo: 2', 'value: .inf', 'value: .nan', 'value: 9007199254740993',
        '? [one, two]\n: value',
    ]) assert.throws(() => yaml.parseYaml(input), SyntaxError, input);
    assert.throws(() => yaml.jsonToYaml('{"value":9007199254740993}'), SyntaxError);
});

test('rejects repeated JSON keys before values can be silently overwritten', () => {
    for (const input of [
        '{"name":"first","name":"second"}',
        '{"outside":[{"x":1,"\u0078":2}]}',
        '{"\uD83D\uDE00":1,"😀":2}',
        '{"__proto__":1,"__proto__":2}',
        '{"":1,"":2}',
    ]) assert.throws(() => yaml.jsonToYaml(input), /Duplicate JSON object key/);
});

test('matches key identity only within the same object and not within string contents', () => {
    const raw = String.raw`{"x":{"x":1},"items":[{"key":1},{"key":2}],"notes":"{\"x\":3,\"x\":4}","a\"b":5,"slash\\":6,"name":7,"Name":8}`;
    assert.deepEqual(yaml.yamlToJson(yaml.jsonToYaml(raw)), JSON.parse(raw));
});

test('rejects decimals that change when converted instead of emitting rounded numbers', () => {
    for (const number of ['1.234567890123456789', '1e-400', '4e-324', '0.99999999999999999', '-0', '-0e3']) {
        assert.throws(() => yaml.yamlToJson('value: ' + number), /Conversion would change this number/, number);
        assert.throws(() => yaml.jsonToYaml('{"value":' + number + '}'), /Conversion would change this number/, number);
    }
    assert.throws(() => yaml.yamlToJson('value: -00'), /Conversion would change this number/);
});

test('allows equivalent decimal spellings and keeps high precision strings unchanged', () => {
    assert.deepEqual(yaml.yamlToJson('values: [+.10, 1., 1.2300e-1, 01, 0xFF, 0o77, 1e-300, 0e-400]'),
        { values: [0.1, 1, 0.123, 1, 255, 63, 1e-300, 0] });
    const source = '{"1e-400":{"precise":"1.234567890123456789","amount":1.2300e-1},"zero":0e-400}';
    assert.deepEqual(yaml.yamlToJson(yaml.jsonToYaml(source)), JSON.parse(source));
});
