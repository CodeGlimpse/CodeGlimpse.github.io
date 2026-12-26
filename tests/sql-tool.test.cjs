const test = require('node:test');
const assert = require('node:assert/strict');
const sql = require('../assets/js/tools/sql-core.js');

test('formats SQL clauses and logical conditions', () => {
    const output = sql.formatSql('select id,name from users where active=true and role=\'admin\' order by id;');
    assert.match(output, /SELECT id, name/);
    assert.match(output, /\nFROM users/);
    assert.match(output, /\nWHERE active = true/);
    assert.match(output, /\nAND role = 'admin'/);
});

test('minifies SQL without changing quoted text', () => {
    assert.equal(sql.minifySql('SELECT  name  FROM users WHERE label = \'hello world\';'), 'SELECT name FROM users WHERE label = \'hello world\';');
});

test('retains placeholders, quoted identifiers, Unicode names, and operators', () => {
    const input = 'select 名称 from [user table] where id = ? and code = :code and tag = $1 and owner = @owner;';
    const formatted = sql.formatSql(input);
    assert.match(formatted, /SELECT 名称/);
    assert.match(formatted, /FROM \[user table\]/);
    for (const condition of ['id = ?', 'code = :code', 'tag = $1', 'owner = @owner']) {
        assert.ok(formatted.includes(condition), condition);
    }
    assert.equal(sql.minifySql('SELECT value::text, 1e-3, data->>\'name\' FROM t;'),
        'SELECT value :: text, 1e-3, data ->> \'name\' FROM t;');
});

test('preserves line-comment boundaries and whitespace inside SQL literals', () => {
    assert.equal(sql.minifySql('SELECT id FROM users -- note\nWHERE id = 1;'),
        'SELECT id FROM users -- note\nWHERE id = 1;');
    assert.equal(sql.minifySql("SELECT 'a , b  .' AS label;"), "SELECT 'a , b  .' AS label;");
    assert.equal(sql.minifySql("SELECT N'a  b', $tag$a\n\n\n b$tag$;"),
        "SELECT N'a  b', $tag$a\n\n\n b$tag$;");
    assert.ok(sql.formatSql("SELECT 'a\n\n\nb';").includes("'a\n\n\nb'"));
    assert.ok(sql.formatSql('SELECT /* outer /* inner */ still comment */ 1;')
        .includes('/* outer /* inner */ still comment */'));
    assert.equal(sql.minifySql('SELECT 1+/*a  b*/2;'), 'SELECT 1 + /*a  b*/ 2;');
});

test('rejects incomplete or unsupported SQL instead of discarding characters', () => {
    for (const input of ["SELECT 'unfinished", 'SELECT /* unfinished', 'SELECT $tag$unfinished', 'SELECT 1 \\ 2']) {
        assert.throws(() => sql.formatSql(input), SyntaxError);
        assert.throws(() => sql.minifySql(input), SyntaxError);
    }
});

test('keeps PostgreSQL dollar-quoted strings with non-ASCII delimiters verbatim', () => {
    const literal = '$说明2$one  two\r\n-- literal, not a comment\n$x$ nested $x$\nend$说明2$';
    const input = 'select ' + literal + ' as note, $1 from demo$archive;';
    assert.equal(sql.tokenize(input)[1], literal);
    assert.equal(sql.minifySql(input), input);
    assert.ok(sql.formatSql(input).includes(literal + ' AS note, $1\nFROM demo$archive;'));
    assert.throws(() => sql.minifySql('select $说明$unfinished$說明$'), /Unclosed SQL dollar quote/);
});

test('keeps the newline that continues adjacent single-quoted strings', () => {
    const query = "select 'first ' \r\n  'second' as label;";
    assert.equal(sql.minifySql(query), "select 'first '\n'second' as label;");
    assert.equal(sql.formatSql(query), "SELECT 'first '\n'second' AS label;");
    assert.equal(sql.minifySql("select 'first '  'second';"), "select 'first ' 'second';");
    assert.ok(sql.formatSql("select E'first '\n'second';").includes("E'first '\n'second'"));
});
