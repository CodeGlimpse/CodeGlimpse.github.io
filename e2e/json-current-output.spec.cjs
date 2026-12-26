const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
    await page.route(/^https:\/\/(?:www\.googletagmanager\.com|www\.clarity\.ms|hm\.baidu\.com)\//i, (route) =>
        route.fulfill({ body: '', contentType: 'application/javascript' }));
});

for (const [locale, route] of [['zh-cn', '/tools/json/'], ['en', '/en/tools/json/']]) {
    test(`JSON only copies output from the current document and options (${locale})`, async ({ page, context }) => {
        await context.grantPermissions(['clipboard-read', 'clipboard-write']);
        await page.goto(route);
        const tool = page.locator('#tool-json');
        const input = tool.locator('#json-input');
        const output = tool.locator('#json-output');
        const status = tool.locator('#json-status');
        const action = (name) => tool.locator(`[data-action="${name}"]`);
        const copy = action('copy');
        await input.fill('{"id":9007199254740993}');
        await action('format').click();
        await copy.click();
        await expect.poll(() => page.evaluate(() => navigator.clipboard.readText()))
            .toBe('{\n  "id": 9007199254740993\n}');
        await tool.locator('#json-indent-select').selectOption('4');
        await expect(output).toHaveValue('');
        await expect(copy).toBeDisabled();
        await expect(status).toBeEmpty();
        await action('format').click();
        await expect(output).toHaveValue('{\n    "id": 9007199254740993\n}');
        await input.fill('{"id":2}');
        await expect(output).toHaveValue('');
        await expect(copy).toBeDisabled();
        await action('format').click();
        await expect(copy).toBeEnabled();
        await action('validate').click();
        await expect(output).toHaveValue('');
        await expect(copy).toBeDisabled();
        await action('minify').click();
        await copy.click();
        await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('{"id":2}');
        await input.fill('{"id":}');
        await action('format').click();
        await expect(status).toHaveClass(/error/);
        await expect(copy).toBeDisabled();
    });
}

test('JSON ignores clipboard completion after the input was cleared', async ({ page }) => {
    await page.goto('/en/tools/json/');
    const tool = page.locator('#tool-json');
    await tool.locator('#json-input').fill('{"id":1}');
    await tool.locator('[data-action="format"]').click();
    await page.evaluate(() => {
        window.CodeGlimpseClipboard.copy = () => new Promise((resolve) => {
            window.finishTestCopy = resolve;
        });
    });
    const copy = tool.locator('[data-action="copy"]');
    await copy.click();
    await expect(copy).toBeDisabled();
    await tool.locator('[data-action="clear"]').click();
    await page.evaluate(async () => {
        window.finishTestCopy(true);
        await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await expect(tool.locator('#json-output')).toHaveValue('');
    await expect(tool.locator('#json-status')).toHaveText('Content cleared');
    await expect(copy).toBeDisabled();
});
