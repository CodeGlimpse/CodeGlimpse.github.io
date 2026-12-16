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
