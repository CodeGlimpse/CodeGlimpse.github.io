const { expect, test } = require('@playwright/test');

const frame = payload => 'data: ' + JSON.stringify(payload) + '\n\n';

for (const [prefix, warning] of [
    ['', '请分开检查每次请求'],
    ['/en', 'Inspect each attempt separately'],
]) {
    test('does not attribute prior completion to a later sanitized attempt: ' + (prefix || 'zh-cn'), async ({ page }) => {
        await page.goto(prefix + '/tools/responses-events/');
        const end = frame({
            type: 'response.completed',
            response: { object: 'response', status: 'completed', output: ['private-fixture-not-for-report'],
                usage: { output_tokens_details: { reasoning_tokens: 7319 } } },
        });
        const start = frame({ type: 'response.created', response: { status: 'in_progress' } });
        const input = page.locator('#responses-events-input');
        const inspect = page.locator('[data-response-run]');
        await input.fill(end);
        await inspect.click();
        await expect(page.locator('[data-response-tokens]')).toHaveText('7319');
        for (const mixed of [end + start, 'data: [DONE]\n\n' + end]) {
            await input.fill(mixed);
            await inspect.click();
            await expect(page.locator('[data-response-warnings]')).toContainText(warning);
            await expect(page.locator('[data-response-tokens]')).not.toHaveText('7319');
            await expect(page.locator('[data-response-details]')).not.toContainText('private-fixture-not-for-report');
        }
    });
}

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

for (const [prefix, warning] of [
    ['', '请分开检查每次请求'],
    ['/en', 'Inspect each attempt separately'],
]) {
    test('clipboard report omits imported mixed attempt data: ' + (prefix || 'zh-cn'), async ({ page }) => {
        await page.goto(prefix + '/tools/responses-events/');
        const marker = 'synthetic-private-output-8283';
        const capture = frame({
            type: 'response.completed',
            response: { status: 'completed', output: [marker], id: marker,
                usage: { output_tokens_details: { reasoning_tokens: 82519 } } },
        }) + frame({ type: 'response.created', response: { status: 'in_progress' } });
        await page.locator('[data-response-file]').setInputFiles({
            name: 'synthetic-source-name-8283.sse', mimeType: 'text/plain', buffer: Buffer.from(capture),
        });
        await expect(page.locator('[data-response-input]')).toHaveValue(capture);
        await page.locator('[data-response-run]').click();
        await expect(page.locator('[data-response-warnings]')).toContainText(warning);
        await page.locator('[data-response-summary] summary').click();
        const preview = await page.locator('[data-response-summary-text]').inputValue();
        expect(preview).toContain(warning);
        expect(preview).not.toMatch(/82519|synthetic-private-output-8283|synthetic-source-name-8283/);
        await page.locator('[data-response-summary-copy]').click();
        await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(preview);
    });
}
