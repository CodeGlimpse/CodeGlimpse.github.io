const test = require('node:test');
const assert = require('node:assert/strict');
const jsonpath = require('../assets/js/tools/jsonpath-core.js');

test('queries properties, indexes, and wildcards', () => {
    const input = { users: [{ name: 'Alice' }, { name: 'Bob' }] };
    assert.deepEqual(jsonpath.query(input, '$.users[*].name').map((item) => item.value), ['Alice', 'Bob']);
    assert.equal(jsonpath.query(input, '$.users[1].name')[0].path, '$.users[1].name');
});

test('rejects unsupported or invalid expressions', () => {
    assert.throws(() => jsonpath.parsePath('users.name'), SyntaxError);
    assert.throws(() => jsonpath.parsePath('$..name'), /Recursive descent/);
});

test('quoted selectors distinguish literal stars and closing brackets from path syntax', () => {
    const input = { '*': 'star', 'a]b': 'bracket', "it's": 'quote', 'say "hi"': 'double', '名称': null };
    assert.deepEqual(jsonpath.query(input, "$['*']"), [{ path: '$["*"]', value: 'star' }]);
    assert.deepEqual(jsonpath.query(input, '$["a]b"]'), [{ path: '$["a]b"]', value: 'bracket' }]);
    assert.equal(jsonpath.query(input, "$['it\\'s']")[0].value, 'quote');
    assert.equal(jsonpath.query(input, "$['say \"hi\"']")[0].value, 'double');
    assert.equal(jsonpath.query(input, '$["\\u540d\\u79f0"]')[0].value, null);
    assert.throws(() => jsonpath.parsePath('$["bad\\q"]'), SyntaxError);
    assert.throws(() => jsonpath.parsePath('$["x" trailing]'), SyntaxError);
    assert.throws(() => jsonpath.parsePath('$[9007199254740992]'), SyntaxError);
});

test('wildcard result paths can query the exact same data again', () => {
    const keys = ['', '.', '*', 'a.b', 'a]b', '0', 'a b', '名称', 'quote"slash\\', 'line\nbreak', 'normal'];
    const input = { list: [Object.fromEntries(keys.map((key, index) => [key, index]))] };
    const matches = jsonpath.query(input, '$.list[*].*');
    assert.equal(matches.length, keys.length);
    for (const match of matches) assert.deepEqual(jsonpath.query(input, match.path), [match]);
});

test('array indexes and object keys select different JSON types', () => {
    assert.deepEqual(jsonpath.query({ 0: 'object' }, '$[0]'), []);
    assert.deepEqual(jsonpath.query(['array'], '$["0"]'), []);
    assert.equal(jsonpath.query({ 0: 'object' }, '$["0"]')[0].value, 'object');
    assert.equal(jsonpath.query(['array'], '$[0]')[0].value, 'array');
    assert.deepEqual(jsonpath.query({}, '$.toString'), []);
    assert.deepEqual(jsonpath.query([], '$.length'), []);
    assert.deepEqual(jsonpath.query('"text"', '$.length'), []);
});

test('JSONPath text retains numeric source at root, in wildcard results and in nested objects', () => {
    const source = '{"id":9007199254740993,"values":[1E+400,1e-400,-0,1.2300,1.234567890123456789]}';
    const core = require('../assets/js/tools/jsonpath-core.js');
    assert.deepEqual(core.queryText(source, '$.id'), {
        output: '[\n  {\n    "path": "$.id",\n    "value": 9007199254740993\n  }\n]',
        matchCount: 1
    });
    assert.match(core.queryText(source, '$').output, /"id": 9007199254740993/);
    assert.equal(core.queryText(source, '$.values[*]').output.match(/"value": [^\r\n]+/g).join('|'),
        '"value": 1E+400|"value": 1e-400|"value": -0|"value": 1.2300|"value": 1.234567890123456789');
    assert.match(core.queryText('9007199254740993', '$').output, /"value": 9007199254740993/);
    assert.deepEqual(core.queryText(source, '$.id.length'), { output: '[]', matchCount: 0 });
});

test('JSONPath text distinguishes original strings from preserved numbers without changing keys', () => {
    const core = require('../assets/js/tools/jsonpath-core.js');
    const input = '{"n1":"n1","s":"s","":":","a]b":{"n1":1,"quote":"\\\"n123\\\":9","escape":"\\u006e1"},"dup":1,"dup":"002"}';
    const expected = JSON.parse(input);
    const root = core.queryText(input, '$');
    assert.deepEqual(JSON.parse(root.output), [{ path: '$', value: expected }]);
    const matches = JSON.parse(core.queryText(input, '$[*]').output);
    for (const match of matches) {
        assert.deepEqual(JSON.parse(core.queryText(input, match.path).output), [match]);
    }
    for (const invalid of ['[01]', '[1,]', '1 x', '["abc" 1]', '[1\n2]']) {
        assert.throws(() => core.queryText(invalid, '$'), SyntaxError);
    }
});
