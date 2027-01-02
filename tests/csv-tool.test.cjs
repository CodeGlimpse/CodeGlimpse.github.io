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

test('JSON-to-CSV preserves exact numeric tokens including nested JSON cells', () => {
    const raw = '[{"id":9007199254740993,"raw":1e400,"zero":-0,"nested":{"n":0.1234567890123456789,"text":"n123"},"quoted":"9007199254740993"}]';
    const output = csv.jsonToCsv(raw);
    assert.deepEqual(csv.parse(output), [
        ['id', 'raw', 'zero', 'nested', 'quoted'],
        ['9007199254740993', '1e400', '-0', '{"n":0.1234567890123456789,"text":"n123"}', '9007199254740993']
    ]);
    assert.deepEqual(csv.parse(csv.jsonToCsv('[[1.00,-1e-500,"s1"],[0,1E+2,{"str":"s\\n"}]]')), [
        ['1.00','-1e-500','s1'], ['0','1E+2','{"str":"s\\n"}']
    ]);
});

test('JSON-to-CSV never fills missing columns using inherited properties', () => {
    const raw = '[{"constructor":"provided","toString":"literal","__proto__":"own","hasOwnProperty":"value"},{"label":"second"}]';
    assert.deepEqual(csv.parse(csv.jsonToCsv(raw)), [
        ['constructor','toString','__proto__','hasOwnProperty','label'],
        ['provided','literal','own','value',''],
        ['','','','','second']
    ]);
    assert.deepEqual(csv.parse(csv.jsonToCsv([{ constructor: 'mine' }, {}])), [['constructor'],['mine'],['']]);
});

test('JSON-to-CSV rejects duplicate object keys rather than silently overwriting cells', () => {
    for (const source of ['[{"id":1,"id":2}]','[{"a":{"n":1,"\\u006e":2}}]','[[{"x":1,"x":2}]]']) {
        assert.throws(() => csv.jsonToCsv(source), /Duplicate JSON object key/);
    }
    assert.deepEqual(csv.parse(csv.jsonToCsv('[{"a":{"x":1},"b":{"x":2},"text":"{\\"x\\":5}"}]')),
        [['a','b','text'],['{"x":1}','{"x":2}','{"x":5}']]);
});
