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
