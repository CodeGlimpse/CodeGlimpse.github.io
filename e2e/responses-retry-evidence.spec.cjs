const { expect, test } = require('@playwright/test');

const fixturePaths = ['a', 'b', 'c'].map(letter => '/examples/responses-retry/attempt-' + letter + '.txt');
for (const [prefix, title, guideLink, toolLink, guideBoundary, expected, ambiguous] of [
    ['', '上游 200、客户端 502：逐次核验响应', '按尝试分别核验响应证据', '打开 Responses 响应事件检查器',
        /不能把 502 归到某一次尝试/, [/明确的失败证据/, /未看到可确认的结束事件/, /明确的完成证据/], /有冲突/],
    ['/en', 'Upstream 200, client 502: check each attempt', 'Check response evidence one attempt at a time', 'Open the Responses Event Inspector',
        /does not tie the 502 to any one attempt/i, [/explicit failure evidence/, /No confirmed terminal event/, /explicit completion evidence/], /evidence conflicts/],
]) {
    test(title + ' keeps the linked guide readable and private without JavaScript at 320px', async ({ browser, baseURL }) => {
        const context = await browser.newContext({ baseURL, javaScriptEnabled: false, viewport: { width: 320, height: 700 } });
        try {
            const page = await context.newPage();
            await page.goto(prefix + '/tools/responses-events/');
            const example = page.getByRole('link', { name: guideLink, exact: true });
            await expect(example).toBeVisible();
            await example.click();
            await expect(page).toHaveURL(new URL(prefix + '/responses-retry-evidence/', baseURL).href);
            await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
            await expect(page.locator('main')).toContainText(guideBoundary);
            await expect(page.locator('main form, [data-codeglimpse-analytics-config], #codeglimpse-privacy-notice')).toHaveCount(0);
            for (const path of fixturePaths) await expect(page.locator('main a[href="' + path + '"]')).toBeVisible();
            await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute('href', /\/en\/responses-retry-evidence\/$/);
            await expect(page.locator('link[rel="alternate"][hreflang="zh-cn"]')).toHaveAttribute('href', /^https?:\/\/[^/]+\/responses-retry-evidence\/$/);
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
            await page.getByRole('link', { name: toolLink, exact: true }).click();
            await expect(page).toHaveURL(new URL(prefix + '/tools/responses-events/', baseURL).href);
        } finally {
            await context.close();
        }
    });

    test(title + ' real fixtures produce three distinct local results', async ({ page, baseURL }) => {
        const origin = new URL(baseURL).origin;
        const requests = [];
        await page.route('**/*', route => {
            const req = route.request();
            const url = new URL(req.url());
            requests.push({ method: req.method(), origin: url.origin, query: url.search, body: req.postData() });
            return url.origin === origin && req.method() === 'GET' ? route.fallback() : route.abort();
        });
        const guide = await page.goto(prefix + '/responses-retry-evidence/');
        expect(guide.status()).toBe(200);
        const fixtures = [];
        for (const path of fixturePaths) {
            const href = await page.locator('main a[href="' + path + '"]').getAttribute('href');
            const result = await page.request.get(new URL(href, origin).href);
            expect(result.status()).toBe(200);
            expect(result.headers()['content-type']).toMatch(/^text\/plain\b/i);
            const content = await result.text();
            expect(content).toMatch(/\n\n: end of fixture\n$/);
            fixtures.push(content);
        }
        await page.getByRole('link', { name: toolLink, exact: true }).click();
        await expect(page.locator('[data-responses-inspector]')).toBeVisible();
        const input = page.locator('#responses-events-input');
        const inspect = page.locator('[data-response-run]');
        const status = page.locator('[data-response-status]');
        const count = page.locator('[data-response-count]');
        const before = await page.evaluate(() => JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), document.cookie]));
        for (const [index, content] of fixtures.entries()) {
            await input.fill(content.trimEnd());
            await inspect.click();
            await expect(status).toHaveText(expected[index]);
            await expect(count).toHaveText(index === 1 ? '1' : '2');
        }
        await input.fill(fixtures.join(''));
        await inspect.click();
        await expect(status).toHaveText(ambiguous);
        expect(await page.evaluate(() => JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), document.cookie]))).toBe(before);
        expect(requests.every(record => record.origin === origin && record.method === 'GET' && !record.query && record.body === null)).toBe(true);
    });
}
