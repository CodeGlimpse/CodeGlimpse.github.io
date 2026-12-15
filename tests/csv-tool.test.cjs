const test = require('node:test');
const assert = require('node:assert/strict');

const csv = require('../assets/js/tools/csv-core.js');

test('parses quoted CSV fields, escaped quotes, and embedded newlines', () => {
    assert.deepEqual(csv.parse('name,note\r\nAlice,"hello, ""Codex"""\r\nBob,"line 1\r\nline 2"'), [
        ['name', 'note'],
        ['Alice', 'hello, "Codex"'],
        ['Bob', 'line 1\nline 2']
    ]);
});

test('converts header-based CSV to JSON and pads missing fields', () => {
    assert.deepEqual(csv.csvToJson('name,age\nAlice,30\nBob'), [
        { name: 'Alice', age: '30' },
        { name: 'Bob', age: '' }
    ]);
    assert.throws(() => csv.csvToJson('name,name\nA,B'), /must be unique/);
});

test('converts object arrays to escaped CSV with stable column order', () => {
    const result = csv.jsonToCsv([
        { name: 'Alice', note: 'hello, world' },
        { name: 'Bob', active: true }
    ]);
    assert.equal(result, 'name,note,active\nAlice,"hello, world",\nBob,,true');
});

test('supports array rows and rejects mixed JSON arrays', () => {
    assert.equal(csv.jsonToCsv([[1, 2], ['a', 'b']], { delimiter: ';' }), '1;2\na;b');
    assert.throws(() => csv.jsonToCsv('[{"a":1},[2]]'), /all be objects or all be arrays/);
    assert.throws(() => csv.parse('a,"unclosed'), /unclosed quoted field/);
});

test('rejects unsafe delimiters and rows wider than the header', () => {
    assert.throws(() => csv.parse('a|b', '||'), /one character/);
    assert.throws(() => csv.parse('a,b', '"'), /other than quote/);
    assert.throws(() => csv.csvToJson('name\nAlice\nBob,extra'), /more fields/);
});

test('preserves explicit empty records while continuing to skip bare separator lines', () => {
    assert.deepEqual(csv.csvToJson('name,tag\r\nA,x\r\n\r\n,\r\nB,y\r\n'), [
        { name: 'A', tag: 'x' }, { name: '', tag: '' }, { name: 'B', tag: 'y' }
    ]);
    assert.deepEqual(csv.csvToJson('\uFEFF\r\n""\r\n;\r\n\r\n', { delimiter: ';', header: false }), [
        [''], ['', '']
    ]);
    assert.deepEqual(csv.csvToJson('\r\n\n'), []);
    assert.deepEqual(csv.parse('\r\n""\r\n'), [[''], ['']]);
    assert.throws(() => csv.csvToJson('name\n,\n'), /more fields/);
});

test('round-trips a single empty cell instead of writing an ambiguous empty line', () => {
    assert.equal(csv.jsonToCsv([['']]), '""');
    const data = [{ label: '' }, { label: '留存' }, { label: '' }];
    const serialized = csv.jsonToCsv(data);
    assert.equal(serialized, 'label\n""\n留存\n""');
    assert.deepEqual(csv.csvToJson(serialized), data);
    assert.equal(csv.jsonToCsv([]), '');
});
