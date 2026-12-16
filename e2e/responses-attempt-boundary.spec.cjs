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

for (const [prefix, warning, ambiguous, missing] of [
    ['', '请分开检查每次请求', '这份记录的结束证据有冲突、不完整或无法解析。', '未显示'],
    ['/en', 'Inspect each attempt separately', 'The terminal evidence conflicts, is truncated, or could not be read.', 'Not shown'],
]) {
    test('late partial Responses output cannot inherit completion in the clipboard: ' + (prefix || 'zh-cn'), async ({ page }) => {
        await page.goto(prefix + '/tools/responses-events/');
        const end = frame({ type: 'response.completed', sequence_number: 40, response: {
            object: 'response', status: 'completed', reasoning: { effort: 'high' },
            usage: { output_tokens_details: { reasoning_tokens: 321 } },
        } });
        const delta = frame({ type: 'response.output_text.delta', sequence_number: 2,
            item_id: 'synthetic-late-item', delta: 'synthetic-late-text' });
        const run = page.locator('[data-response-run]');
        const input = page.locator('[data-response-input]');
        await input.fill(end);
        await run.click();
        await expect(page.locator('[data-response-effort]')).toHaveText('high');
        await expect(page.locator('[data-response-tokens]')).toHaveText('321');

        await page.locator('[data-response-file]').setInputFiles({
            name: 'synthetic-late-file.sse', mimeType: 'text/plain', buffer: Buffer.from(end + delta),
        });
        await expect(input).toHaveValue(end + delta);
        await page.locator('summary').filter({ hasText: /separate request JSON|另外检查请求/ }).click();
        await page.locator('[data-request-input]').fill('{"reasoning":{"effort":"low"}}');
        await run.click();
        await expect(page.locator('[data-response-status]')).toHaveText(ambiguous);
        await expect(page.locator('[data-response-warnings]')).toContainText(warning);
        await expect(page.locator('[data-request-effort]')).toHaveText('low');
        await expect(page.locator('[data-response-effort]')).toHaveText(missing);
        await expect(page.locator('[data-response-tokens]')).toHaveText(missing);
        await page.locator('[data-response-summary] summary').click();
        const preview = await page.locator('[data-response-summary-text]').inputValue();
        expect(preview).toContain(ambiguous);
        expect(preview).toContain(warning);
        expect(preview).not.toMatch(/321|\bhigh\b|synthetic-late|explicit completion evidence|明确的完成证据/);
        await page.locator('[data-response-summary-copy]').click();
        await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(preview);
    });
}
