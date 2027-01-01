const test = require('node:test');
const assert = require('node:assert/strict');
const markdown = require('../assets/js/tools/markdown-core.js');

test('renders common Markdown safely', () => {
    const html = markdown.render('# Title\n\n**bold** and [link](https://example.com)\n\n- item');
    assert.match(html, /<h1>Title<\/h1>/);
    assert.match(html, /<strong>bold<\/strong>/);
    assert.match(html, /<ul>/);
    assert.doesNotMatch(markdown.render('<script>alert(1)</script>'), /<script>/);
});

test('rejects unsafe link protocols', () => {
    assert.match(markdown.render('[bad](javascript:alert(1))'), /href="#"/);
});

test('escapes executable HTML and event attributes', () => {
    const payloads = [
        '<script>alert(1)</script>',
        '<img src=x onerror=alert(1)>',
        '<svg onload=alert(1)>x</svg>',
        '[bad](data:text/html,<script>alert(1)</script>)'
    ];

    for (const payload of payloads) {
        const html = markdown.render(payload);
        assert.doesNotMatch(html, /<(?:script|img|svg)\b|<[a-z][^>]*\son(?:error|load)\s*=|href="(?:javascript|data):/i);
    }
});

test('keeps inline code literal even within emphasis', () => {
    assert.equal(markdown.render('**Run `a_b_c & <tag>` now**'), '<p><strong>Run <code>a_b_c &amp; &lt;tag&gt;</code> now</strong></p>');
    assert.equal(markdown.render('`**not bold** [not a link](https://example.test)`'), '<p><code>**not bold** [not a link](https://example.test)</code></p>');
});

test('preserves links with query separators and Markdown punctuation', () => {
    assert.equal(markdown.render('[**Open**](https://example.test/a_b_c?x=1&y=2)'), '<p><a href="https://example.test/a_b_c?x=1&amp;y=2" rel="noreferrer noopener"><strong>Open</strong></a></p>');
    assert.match(markdown.render('[x](https://example.test/?q=&#34;)'), /href="https:\/\/example.test\/\?q=&amp;#34;"/);
    assert.equal(markdown.render('[x](https://example.test/ "ignored title")'), '<p><a href="https://example.test/" rel="noreferrer noopener">x</a></p>');
});

test('keeps literal token-like input and safely escapes generated link attributes', () => {
    const literal = '\x01CGMD0\x02';
    assert.equal(markdown.render(literal + ' `x`'), '<p>' + literal + ' <code>x</code></p>');
    assert.equal(markdown.render('[`x_y_z`](https://example.test/)'), '<p><a href="https://example.test/" rel="noreferrer noopener"><code>x_y_z</code></a></p>');
    assert.match(markdown.render('[x](https://example.test/"x)'), /href="https:\/\/example.test\/&quot;x"/);
});
