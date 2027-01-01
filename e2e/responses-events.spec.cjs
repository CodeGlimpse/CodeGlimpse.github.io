const { expect, test } = require('@playwright/test');

const completed = (reasoningTokens = 0) => ({
    type: 'response.completed',
    response: { object: 'response', status: 'completed', reasoning: { effort: 'medium' },
        usage: { output_tokens_details: { reasoning_tokens: reasoningTokens } } },
});
const sse = (event, blankLine = true) => 'data: ' + JSON.stringify(event) + '\n' + (blankLine ? '\n' : '');
const snapshot = (page) => page.evaluate(async () => ({
    local: Object.entries(localStorage).sort(),
    session: Object.entries(sessionStorage).sort(),
    caches: typeof caches === 'undefined' ? [] : await caches.keys(),
    indexedDB: indexedDB.databases ? await indexedDB.databases() : [],
    cookie: document.cookie,
}));
// Load the existing sidebar image before testing whether actions make any requests.
// Focusing a control may otherwise scroll it into range for native image lazy loading.
const settleSidebar = (page) => page.locator('img[src="/signature.svg"]').evaluateAll(images => Promise.all(images.map(image => {
    image.loading = 'eager';
    return image.decode();
})));
const privatePage = '/tools/responses-events/';

for (const [locale, url, result] of [
    ['zh-cn', privatePage, '记录中有明确的完成证据。'],
    ['en', '/en' + privatePage, 'The capture contains explicit completion evidence.'],
]) {
    test('inspector presents only fixed evidence, keeps capture local, and fits 320px in ' + locale, async ({ page }) => {
        const requests = [];
        page.on('request', request => requests.push({ url: request.url(), body: request.postData(), method: request.method() }));
        await page.setViewportSize({ width: 320, height: 760 });
        await page.goto(url, { waitUntil: 'networkidle' });
        const origin = new URL(page.url()).origin;
        const openingUrl = page.url();
        const before = await snapshot(page);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
        await expect(page.locator('html')).toHaveAttribute('lang', locale);
        await expect(page.locator('form, #codeglimpse-privacy-notice, [data-codeglimpse-analytics-config], [data-feedback-issue], [data-feedback-email], .tool-wrapper')).toHaveCount(0);
        const scripts = await page.locator('script[src]').evaluateAll(tags => tags.map(tag => tag.getAttribute('src')));
        expect(scripts.filter(url => /analytics|privacy-notice|workspace|\/(?:clipboard|tool-ui|share)\./.test(url))).toEqual([]);

        const marker = 'synthetic-only-test-sentinel-918';
        await page.locator('#responses-events-input').fill(sse({ ...completed(),
            response: { ...completed().response, id: marker, output: [marker] },
        }));
        await page.locator('summary').filter({ hasText: /separate request JSON|另外检查请求/ }).click();
        await page.locator('#responses-events-request').fill(JSON.stringify({ reasoning: { effort: 'high' }, input: marker }));
        const inspect = page.locator('[data-response-run]');
        await inspect.focus();
        await page.keyboard.press('Enter');
        await expect(page.locator('[data-response-status]')).toHaveText(result);
        await expect(page.locator('[data-request-effort]')).toHaveText('high');
        await expect(page.locator('[data-response-effort]')).toHaveText('medium');
        await expect(page.locator('[data-response-tokens]')).toHaveText('0');
        expect((await page.locator('[data-response-details], [data-response-status], [data-response-warnings]').allTextContents()).join(' ')).not.toContain(marker);
        expect(page.url()).toBe(openingUrl);
        expect(await snapshot(page)).toEqual(before);
        expect(requests.some(request => new URL(request.url).origin !== origin || request.method !== 'GET'
            || request.url.includes(marker) || String(request.body).includes(marker))).toBe(false);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

        await page.locator('[data-response-clear]').focus();
        await page.keyboard.press('Enter');
        await expect(page.locator('#responses-events-input')).toBeFocused();
        await expect(page.locator('#responses-events-input')).toHaveValue('');
        await expect(page.locator('#responses-events-request')).toHaveValue('');
        await expect(page.locator('[data-response-details]')).toBeHidden();
    });

    test('claims no requested effort when response JSON goes into the request editor in ' + locale, async ({ page }) => {
        const requestInput = page.locator('#responses-events-request');
        const responseInput = page.locator('#responses-events-input');
        const inspect = page.locator('[data-response-run]');
        const warnings = page.locator('[data-response-warnings]');
        const shown = locale === 'en' ? 'Not shown' : '未显示';
        const mixup = locale === 'en' ? /response object or event, not a request/ : /响应对象或事件，不是请求/;
        const marker = 'synthetic-response-in-request-204';
        const requests = [];
        page.on('request', req => requests.push({ method: req.method(), url: req.url(), body: req.postData() }));
        await page.setViewportSize({ width: 320, height: 760 });
        await page.goto(url);
        const before = await snapshot(page);
        await page.locator('summary').filter({ hasText: /separate request JSON|另外检查请求/ }).click();
        await responseInput.fill(sse(completed(0)));
        for (const misplaced of [
            { object: 'response', status: 'completed', id: marker, reasoning: { effort: 'high' } },
            { ...completed(99), response: { ...completed(99).response, id: marker } },
        ]) {
            const raw = JSON.stringify(misplaced);
            await requestInput.fill(raw);
            await inspect.focus();
            await page.keyboard.press('Enter');
            await expect(page.locator('[data-request-effort]')).toHaveText(shown);
            await expect(warnings).toContainText(mixup);
            await expect(warnings).not.toContainText(marker);
            await expect(requestInput).toHaveValue(raw);
            await expect(page.locator('[data-response-status]')).toHaveText(result);
            await expect(page.locator('[data-response-effort]')).toHaveText('medium');
            await expect(page.locator('[data-response-tokens]')).toHaveText('0');
        }
        await requestInput.fill('{"reasoning":{"effort":"low"}}');
        await inspect.click();
        await expect(page.locator('[data-request-effort]')).toHaveText('low');
        await expect(warnings).toBeHidden();
        expect(await snapshot(page)).toEqual(before);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
        const origin = new URL(page.url()).origin;
        expect(requests.some(request => new URL(request.url).origin !== origin || request.method !== 'GET'
            || request.url.includes(marker) || String(request.body).includes(marker))).toBe(false);
    });

    test('manual interpretation remains visible without JavaScript in ' + locale, async ({ browser, baseURL }) => {
        const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
        try {
            const page = await context.newPage();
            await page.goto(url);
            await expect(page.locator('#tool-responses-events')).toBeHidden();
            await expect(page.locator('main')).toContainText(/response\.completed/);
            await expect(page.locator('main')).toContainText(/blank line|空行/);
        } finally {
            await context.close();
        }
    });
}

test('truncated SSE never counts a terminal and JSON mode does not fall back', async ({ page }) => {
    await page.goto('/en' + privatePage);
    const input = page.locator('#responses-events-input');
    const inspect = page.locator('[data-response-run]');
    await input.fill(sse(completed(17), false));
    await inspect.click();
    await expect(page.locator('[data-response-status]')).toHaveText(/conflicts, is truncated/);
    await expect(page.locator('[data-response-warnings]')).toContainText(/no terminating blank line/);
    await expect(page.locator('[data-response-count]')).toHaveText('0');
    await expect(page.locator('[data-response-tokens]')).toHaveText('Not shown');

    await page.locator('#responses-events-mode').selectOption('json');
    await expect(page.locator('[data-response-details]')).toBeHidden();
    await inspect.click();
    await expect(page.locator('[data-response-status]')).toHaveText('The response JSON could not be read.');
    await input.fill(JSON.stringify({ object: 'response', status: 'incomplete', error: { message: 'fake raw error' } }));
    await inspect.click();
    await expect(page.locator('[data-response-status]')).toHaveText('The capture explicitly reports an incomplete response.');
    await expect(page.locator('[data-response-details]')).not.toContainText('fake raw error');
});

test('an unsubmitted capture does not return after navigation', async ({ page }) => {
    await page.goto(privatePage);
    const input = page.locator('#responses-events-input');
    await page.locator('[data-response-example]').click();
    await expect(input).toBeFocused();
    await expect(input).toHaveValue(/response\.completed/);
    await page.goto('about:blank');
    await page.goBack();
    await expect(input).toHaveValue('');
    await expect(page.locator('#responses-events-request')).toHaveValue('');
    await expect(page.locator('[data-response-details]')).toBeHidden();
});

for (const [locale, url, heading] of [
    ['zh-cn', privatePage, 'Responses 记录排障摘要'],
    ['en', '/en' + privatePage, 'Responses capture diagnostic summary'],
]) {
    test('reviewable clipboard summary includes evidence but not raw data in ' + locale, async ({ page, context }) => {
        const writes = [];
        const traffic = [];
        page.on('request', r => traffic.push({ url: r.url(), method: r.method(), body: r.postData() }));
        await page.exposeFunction('recordSyntheticSummaryCopy', value => writes.push(value));
        await page.addInitScript(() => {
            Object.defineProperty(navigator.clipboard, 'writeText', {
                value: value => window.recordSyntheticSummaryCopy(value),
            });
        });
        await page.setViewportSize({ width: 320, height: 760 });
        await page.goto(url, { waitUntil: 'networkidle' });
        await settleSidebar(page);
        const before = await snapshot(page);
        const requestsBefore = traffic.slice();
        await expect(page.locator('[data-response-summary]')).toBeHidden();
        const secret = 'synthetic-raw-output-not-for-sharing';
        await page.locator('[data-response-input]').fill(sse({
            ...completed(0),
            response: { ...completed(0).response, id: secret, output: [secret], error: secret, model: secret },
        }) + 'data: [DONE]\n\n');
        await page.locator('summary').filter({ hasText: /separate request JSON|另外检查请求/ }).click();
        await page.locator('[data-request-input]').fill(JSON.stringify({
            reasoning: { effort: 'high' }, input: secret, metadata: { customer: secret },
        }));
        await page.locator('[data-response-run]').click();
        const report = page.locator('[data-response-summary]');
        await expect(report).toBeVisible();
        await expect(report).not.toHaveAttribute('open', '');
        expect(writes).toEqual([]);
        await report.locator('summary').click();
        const preview = page.locator('[data-response-summary-text]');
        await expect(preview).toHaveAttribute('readonly', '');
        const text = await preview.inputValue();
        expect(text).toContain(heading);
        expect(text).toMatch(/SSE/);
        expect(text).toMatch(/完成证据|completion evidence/);
        expect(text).toMatch(/Token 数：0|Reasoning tokens reported on termination: 0/);
        expect(text).toContain('high');
        expect(text).toContain('medium');
        expect(text).toContain('[DONE]');
        expect(text).not.toContain(secret);
        expect(text).not.toContain('response.completed');
        expect(text).not.toContain('"output"');
        expect(writes).toEqual([]);
        await page.locator('[data-response-summary-copy]').focus();
        await page.keyboard.press('Enter');
        await expect.poll(() => writes).toEqual([text]);
        await expect(page.locator('[data-response-copy-status]')).toContainText(/已复制|copied/i);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
        expect(await snapshot(page)).toEqual(before);
        expect(traffic).toEqual(requestsBefore);
        expect(await context.cookies()).toEqual([]);

        await page.locator('[data-request-input]').fill('{"reasoning":{"effort":"low"}}');
        await expect(report).toBeHidden();
        await expect(preview).toHaveValue('');
        await page.locator('[data-response-run]').click();
        await report.locator('summary').click();
        await expect(preview).toHaveValue(/low/);
        await expect(preview).not.toHaveValue(/high/);
        await page.locator('[data-response-mode]').selectOption('json');
        await expect(report).toBeHidden();
        await expect(preview).toHaveValue('');
        expect(writes).toEqual([text]);
    });
}

test('clipboard denial leaves manual selection possible and does not expose exception text', async ({ page }) => {
    await page.addInitScript(() => {
        Object.defineProperty(navigator.clipboard, 'writeText', {
            value: () => Promise.reject(new Error('synthetic-private-error-text')),
        });
    });
    await page.goto('/en' + privatePage);
    const preview = page.locator('[data-response-summary-text]');
    await page.locator('[data-response-mode]').selectOption('json');
    await page.locator('[data-response-input]').fill('{"object":"response","status":"incomplete","id":"private-id-here"}');
    await page.locator('[data-response-run]').click();
    await page.locator('[data-response-summary] summary').click();
    await expect(preview).toHaveValue(/explicitly reports an incomplete response/);
    await page.locator('[data-response-summary-copy]').click();
    await expect(page.locator('[data-response-copy-status]')).toHaveText(/copy the preview manually/i);
    await expect(page.locator('[data-response-copy-status]')).not.toContainText('synthetic-private-error-text');
    await expect(preview).not.toHaveValue(/private-id-here/);
    await preview.focus();
    await page.keyboard.press('ControlOrMeta+a');
    expect(await preview.evaluate(el => [el.selectionStart, el.selectionEnd])).toEqual([0, (await preview.inputValue()).length]);
});

test('a late clipboard confirmation does not survive an edit or navigation', async ({ page }) => {
    await page.addInitScript(() => {
        Object.defineProperty(navigator.clipboard, 'writeText', {
            value: () => new Promise(resolve => { window.resolveSyntheticCopy = resolve; }),
        });
    });
    await page.goto('/en' + privatePage);
    await page.locator('[data-response-example]').click();
    await page.locator('[data-response-run]').click();
    await page.locator('[data-response-summary] summary').click();
    await page.locator('[data-response-summary-copy]').click();
    await expect.poll(() => page.evaluate(() => typeof window.resolveSyntheticCopy)).toBe('function');
    await page.locator('[data-response-input]').fill(sse(completed(21), false));
    await page.evaluate(() => window.resolveSyntheticCopy());
    await expect(page.locator('[data-response-copy-status]')).toBeEmpty();
    await expect(page.locator('[data-response-summary-text]')).toHaveValue('');
    await page.locator('[data-response-run]').click();
    await page.locator('[data-response-summary] summary').click();
    await expect(page.locator('[data-response-summary-text]')).toHaveValue(/conflicts, is truncated/);
    await expect(page.locator('[data-response-summary-text]')).not.toHaveValue(/21/);
    await page.goto('about:blank');
    await page.goBack();
    await expect(page.locator('[data-response-summary]')).toBeHidden();
    await expect(page.locator('[data-response-summary-text]')).toHaveValue('');
});

const sampleFile = (buffer, name = 'redacted.fixture.sse', mimeType = 'text/plain') => ({
    name, mimeType, buffer: Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer),
});

for (const [locale, url, label, loaded, evidence] of [
    ['zh', privatePage, /从本机读取脱敏记录/, /已读入本机文件/, /明确的完成证据/],
    ['en', '/en' + privatePage, /Read a redacted local capture/, /Local file loaded/, /explicit completion evidence/],
]) {
    test('local file import preserves framing without traffic or auto-inspection in ' + locale, async ({ page }) => {
        const traffic = [];
        page.on('request', r => traffic.push({ url: r.url(), method: r.method(), body: r.postData() }));
        await page.setViewportSize({ width: 320, height: 760 });
        await page.goto(url, { waitUntil: 'networkidle' });
        const open = page.getByRole('button', { name: label });
        await expect(open).toHaveCount(1, { timeout: 1000 });
        await settleSidebar(page);
        const before = await snapshot(page);
        const existingTraffic = traffic.slice();
        const file = page.locator('[data-response-file]');
        const marker = 'synthetic-local-id-not-for-sharing';
        const frame = sse({ ...completed(), response: { ...completed().response, id: marker } });
        const request = page.locator('[data-request-input]');
        await page.locator('summary').filter({ hasText: /separate request JSON|另外检查请求/ }).click();
        await request.fill('{"reasoning":{"effort":"high"}}');
        await open.focus();
        const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.keyboard.press('Enter')]);
        await chooser.setFiles(sampleFile('\uFEFF' + frame.replaceAll('\n', '\r\n'), marker + '.sse'));
        const editor = page.locator('[data-response-input]');
        await expect(page.locator('[data-response-file-status]')).toHaveText(loaded);
        await expect(editor).toHaveValue(frame);
        await expect(editor).toBeFocused();
        await expect(file).toHaveValue('');
        await expect(request).toHaveValue('{"reasoning":{"effort":"high"}}');
        await expect(page.locator('[data-response-mode]')).toHaveValue('sse');
        await expect(page.locator('[data-response-details]')).toBeHidden();
        await expect(page.locator('[data-response-summary]')).toBeHidden();
        await page.locator('[data-response-run]').click();
        await expect(page.locator('[data-response-status]')).toHaveText(evidence);
        await expect(page.locator('[data-response-count]')).toHaveText('1');
        await expect(page.locator('[data-response-tokens]')).toHaveText('0');
        await expect(page.locator('[data-response-summary-text]')).not.toHaveValue(new RegExp(marker));

        await file.setInputFiles(sampleFile(sse(completed(), false)));
        await expect(editor).toHaveValue(sse(completed(), false));
        await page.locator('[data-response-run]').click();
        await expect(page.locator('[data-response-count]')).toHaveText('0');
        await expect(page.locator('[data-response-warnings]')).toContainText(/缺少空行|no terminating blank line/);

        await page.locator('[data-response-mode]').selectOption('json');
        const json = JSON.stringify({ object: 'response', status: 'completed' });
        await file.setInputFiles(sampleFile(json, 'redacted.json', 'application/json'));
        await expect(editor).toHaveValue(json);
        await expect(page.locator('[data-response-mode]')).toHaveValue('json');
        await expect(page.locator('[data-response-summary]')).toBeHidden();
        await page.locator('[data-response-run]').click();
        await expect(page.locator('[data-response-status]')).toHaveText(evidence);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
        expect(traffic).toEqual(existingTraffic);
        expect(await snapshot(page)).toEqual(before);
        await page.goto('about:blank');
        await page.goBack();
        await expect(editor).toHaveValue('');
        await expect(file).toHaveValue('');
    });
}

test('local file import rejects unsafe encodings and limits without replacing the previous capture', async ({ page }) => {
    await page.addInitScript(() => {
        const read = Blob.prototype.arrayBuffer;
        window.fixtureFileReads = 0;
        Blob.prototype.arrayBuffer = function () {
            if (this instanceof File) {
                window.fixtureFileReads++;
                if (this.name === 'unreadable.txt') return Promise.reject(new Error('synthetic-private-file-error'));
            }
            return read.call(this);
        };
    });
    await page.goto('/en' + privatePage);
    const file = page.locator('[data-response-file]');
    await expect(file).toHaveCount(1, { timeout: 1000 });
    const message = page.locator('[data-response-file-status]');
    const editor = page.locator('[data-response-input]');
    const original = sse(completed());
    await editor.fill(original);
    await page.locator('[data-response-run]').click();
    const preview = await page.locator('[data-response-summary-text]').inputValue();

    await file.setInputFiles(sampleFile(Buffer.alloc(65_537, 0x61)));
    await expect(message).toHaveText(/exceeds 64 KiB/);
    expect(await page.evaluate(() => window.fixtureFileReads)).toBe(0);
    for (const [sample, hint] of [
        [sampleFile('a\n'.repeat(2048)), /exceeds 2,048 lines/],
        [sampleFile(Buffer.from([0xc3, 0x28])), /valid UTF-8 text/],
        [sampleFile(Buffer.from([0x41, 0, 0x42])), /valid UTF-8 text/],
        [sampleFile(' \n\n'), /has no text/],
        [sampleFile('clear only when read', 'unreadable.txt'), /could not read the local file/i],
    ]) {
        await file.setInputFiles(sample);
        await expect(message).toHaveText(hint);
        await expect(message).not.toContainText('synthetic-private-file-error');
        await expect(editor).toHaveValue(original);
        await expect(page.locator('[data-response-summary-text]')).toHaveValue(preview);
    }

    const boundary = original + ': ' + 'a'.repeat(65_536 - Buffer.byteLength(original) - 2);
    await file.setInputFiles(sampleFile(boundary));
    await expect(message).toHaveText(/Local file loaded/);
    await expect(editor).toHaveValue(boundary);
    await expect(page.locator('[data-response-summary]')).toBeHidden();
});

test('slow local file imports cannot replace a newer file, edit, or cleared editor', async ({ page }) => {
    await page.addInitScript(() => {
        const read = Blob.prototype.arrayBuffer;
        window.fixturePendingFiles = {};
        Blob.prototype.arrayBuffer = function () {
            if (!(this instanceof File)) return read.call(this);
            return read.call(this).then(bytes => new Promise(resolve => {
                window.fixturePendingFiles[this.name] = () => resolve(bytes);
            }));
        };
    });
    await page.goto('/en' + privatePage);
    const editor = page.locator('[data-response-input]');
    const file = page.locator('[data-response-file]');
    const status = page.locator('[data-response-file-status]');
    await expect(file).toHaveCount(1, { timeout: 1000 });
    const queue = async (name, value) => {
        await file.setInputFiles(sampleFile(value, name));
        await expect.poll(() => page.evaluate(name => typeof window.fixturePendingFiles[name], name)).toBe('function');
    };
    const release = (name) => page.evaluate(async name => {
        window.fixturePendingFiles[name]();
        await new Promise(resolve => setTimeout(resolve, 0));
    }, name);

    await queue('older.txt', 'older');
    await queue('newer.txt', 'newer');
    await release('newer.txt');
    await expect(editor).toHaveValue('newer');
    await release('older.txt');
    await expect(editor).toHaveValue('newer');

    await queue('late-edit.txt', 'should not replace the manual edit');
    await editor.fill('manual edit');
    await release('late-edit.txt');
    await expect(editor).toHaveValue('manual edit');
    await expect(status).toBeEmpty();
    await queue('late-clear.txt', 'should not return after clear');
    await page.locator('[data-response-clear]').click();
    await release('late-clear.txt');
    await expect(editor).toHaveValue('');
    await expect(status).toBeEmpty();
});


for (const [locale, url, warning] of [
    ['中文', privatePage, /请分开检查每次请求/],
    ['English', '/en' + privatePage, /Inspect each attempt separately/],
]) {
    test('does not pool anonymous endings in ' + locale, async ({ page }) => {
        await page.goto(url);
        const marker = 'synthetic-unused-output-937';
        const first = completed(23);
        first.response.output = [marker];
        const last = { type: 'response.completed', response: { object: 'response', status: 'completed' } };
        await page.locator('[data-response-input]').fill(sse(first) + sse(last));
        await page.locator('[data-response-run]').click();
        await expect(page.locator('[data-response-status]')).toContainText(/证据有冲突|terminal evidence conflicts/);
        await expect(page.locator('[data-response-warnings]')).toContainText(warning);
        const report = page.locator('[data-response-summary]');
        await report.locator('summary').click();
        const preview = await page.locator('[data-response-summary-text]').inputValue();
        expect(preview).toMatch(warning);
        expect(preview).not.toMatch(/23|medium|synthetic-unused-output/);
    });
}
