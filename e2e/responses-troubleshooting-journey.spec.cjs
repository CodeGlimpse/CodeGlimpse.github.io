const { expect, test } = require('@playwright/test');

for (const [prefix, guideName, toolName, inquiryName, status, warning] of [
    ['', '按尝试分别核验响应证据', '打开 Responses 响应事件检查器', '项目合作页', /明确的完成证据/, /响应对象或事件，不是请求/],
    ['/en', 'Check response evidence one attempt at a time', 'Open the Responses Event Inspector', 'project collaboration page', /explicit completion evidence/, /response.*request|request.*response/i],
]) {
    test((prefix || 'zh-cn') + ' synthetic retry exercise supports local review and a voluntary inquiry', async ({ page, context, baseURL }) => {
        const origin = new URL(baseURL).origin;
        await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
        const observed = [];
        await page.route('**/*', route => {
            const request = route.request();
            const url = new URL(request.url());
            observed.push({ origin: url.origin, query: url.search, method: request.method(), body: request.postData() });
            return url.origin === origin && !url.search && request.method() === 'GET' ? route.fallback() : route.abort();
        });

        await page.goto(prefix + '/tools/responses-events/');
        await page.getByRole('link', { name: guideName, exact: true }).click();
        await expect(page.getByRole('main')).toContainText(prefix ? 'Review diagnostic summary' : '审阅排障摘要');
        const sample = page.locator('main a[href="/examples/responses-retry/attempt-c.txt"]');
        const stored = await page.request.get(new URL(await sample.getAttribute('href'), origin).href);
        expect(stored.ok()).toBe(true);
        const buffer = await stored.body();
        await page.getByRole('link', { name: toolName, exact: true }).click();

        const localState = () => page.evaluate(() => JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), document.cookie]));
        const before = await localState();
        const picker = page.locator('[data-response-open-file]');
        await picker.focus();
        const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.keyboard.press('Enter')]);
        await chooser.setFiles({ name: 'private-fixture-label.txt', mimeType: 'text/plain', buffer });
        await expect(page.locator('#responses-events-input')).toHaveValue(buffer.toString('utf8'));
        await expect(page.locator('[data-response-summary]')).toBeHidden();

        await page.locator('details').filter({ has: page.locator('#responses-events-request') }).locator('summary').click();
        await page.locator('#responses-events-request').fill(JSON.stringify({
            object: 'response', id: 'private-request-marker', status: 'completed', reasoning: { effort: 'high' },
        }));
        await page.locator('[data-response-run]').click();
        await expect(page.locator('[data-response-status]')).toHaveText(status);
        await expect(page.locator('[data-response-warnings]')).toContainText(warning);
        await expect(page.locator('[data-request-effort]')).toHaveText(prefix ? 'Not shown' : '未显示');
        await page.locator('[data-response-summary] summary').click();
        const findings = await page.locator('[data-response-summary-text]').inputValue();
        expect(findings).toMatch(status);
        expect(findings).toMatch(warning);
        expect(findings).not.toMatch(/resp_synthetic_c|private-request-marker|private-fixture-label|reasoning.*high/i);
        await page.locator('[data-response-summary-copy]').click();
        await expect(page.locator('[data-response-copy-status]')).toContainText(/已复制|copied/i);
        expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(findings);
        expect(await localState()).toBe(before);

        await page.getByRole('link', { name: guideName, exact: true }).click();
        await page.getByRole('link', { name: inquiryName, exact: true }).click();
        await expect(page).toHaveURL(new URL(prefix + '/work-with-me/', origin).href);
        const email = page.locator('main a[href^="mailto:"]');
        await expect(email).toBeVisible();
        expect(await email.getAttribute('href')).toBe('mailto:' + await email.innerText());
        await expect(page.locator('main form[action], [data-codeglimpse-analytics-config]')).toHaveCount(0);
        expect(observed.every(r => r.origin === origin && !r.query && r.method === 'GET' && r.body === null)).toBe(true);
    });
}
