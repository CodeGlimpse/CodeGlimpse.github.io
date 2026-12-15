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
