const { expect, test } = require('@playwright/test');
const frame = event => 'data: ' + JSON.stringify(event) + '\n\n';
const terminal = stream_id => ({
    type: 'response.completed', stream_id,
    response: { object: 'response', status: 'completed', reasoning: { effort: 'medium' },
        usage: { output_tokens_details: { reasoning_tokens: 71 } } },
});

for (const [prefix, completed, ambiguous, missing, mixed, client, notResponse] of [
    ['', '记录中有明确的完成证据。', '这份记录的结束证据有冲突、不完整或无法解析。', '未显示', /不同 WebSocket 流/, /客户端请求事件/, /这是客户端请求/],
    ['/en', 'The capture contains explicit completion evidence.', 'The terminal evidence conflicts, is truncated, or could not be read.', 'Not shown', /different WebSocket streams/, /client request event/, /This is a client request/],
]) {
    test('accepts redacted WebSocket create request in the separate editor: ' + (prefix || 'zh-cn'), async ({ page }) => {
        const requests = [];
        page.on('request', r => requests.push({ url: r.url(), method: r.method(), body: r.postData() }));
        await page.setViewportSize({ width: 320, height: 760 });
        await page.goto(prefix + '/tools/responses-events/');
        await page.locator('summary').filter({ hasText: /separate request JSON|另外检查请求/ }).click();
        const marker = 'synthetic-ws-request-marker';
        await page.locator('[data-request-input]').fill(JSON.stringify({
            type: 'response.create', stream_id: marker, input: marker, reasoning: { effort: 'high' },
        }));
        await page.locator('[data-response-input]').fill(frame(terminal(marker)));
        await page.locator('[data-response-run]').click();
        await expect(page.locator('[data-response-status]')).toHaveText(completed);
        await expect(page.locator('[data-request-effort]')).toHaveText('high');
        await expect(page.locator('[data-response-effort]')).toHaveText('medium');
        await expect(page.locator('[data-response-tokens]')).toHaveText('71');
        await expect(page.locator('[data-response-warnings]')).toBeHidden();
        await page.locator('[data-response-summary] summary').click();
        const summary = await page.locator('[data-response-summary-text]').inputValue();
        expect(summary).not.toContain(marker);
        expect(summary).toContain('high');
        const origin = new URL(page.url()).origin;
        expect(requests.some(request => new URL(request.url).origin !== origin || request.method !== 'GET'
            || request.url.includes(marker) || String(request.body).includes(marker))).toBe(false);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    });

    test('mixed lanes and misplaced client requests cannot prove a response completed: ' + (prefix || 'zh-cn'), async ({ page }) => {
        await page.goto(prefix + '/tools/responses-events/');
        const input = page.locator('[data-response-input]');
        const run = page.locator('[data-response-run]');
        const mode = page.locator('[data-response-mode]');
        const end = terminal('synthetic-private-lane-a');
        const delta = { type: 'response.output_text.delta', stream_id: 'synthetic-private-lane-b', delta: 'synthetic-private-output' };
        for (const event of [delta, { ...delta, stream_id: undefined }]) {
            await input.fill(frame(event) + frame(end));
            await run.click();
            await expect(page.locator('[data-response-status]')).toHaveText(ambiguous);
            await expect(page.locator('[data-response-warnings]')).toContainText(mixed);
            await expect(page.locator('[data-response-tokens]')).toHaveText(missing);
            await expect(page.locator('[data-response-effort]')).toHaveText(missing);
            await page.locator('[data-response-summary] summary').click();
            const summary = await page.locator('[data-response-summary-text]').inputValue();
            expect(summary).not.toMatch(/synthetic-private|\b71\b|\bmedium\b/);
        }
        const request = { type: 'response.create', stream_id: end.stream_id, reasoning: { effort: 'high' } };
        await input.fill(frame(request) + frame(end));
        await run.click();
        await expect(page.locator('[data-response-status]')).toHaveText(ambiguous);
        await expect(page.locator('[data-response-warnings]')).toContainText(client);
        await expect(page.locator('[data-response-tokens]')).toHaveText(missing);
        await mode.selectOption('json');
        await input.fill(JSON.stringify(request));
        await run.click();
        await expect(page.locator('[data-response-status]')).toContainText(notResponse);
        await expect(page.locator('[data-response-tokens]')).toHaveText(missing);
    });
}
