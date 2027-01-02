const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
    await page.route(/^https:\/\/(?:www\.googletagmanager\.com|www\.clarity\.ms|hm\.baidu\.com)\//i, route =>
        route.fulfill({ body: '/* local test stub */', contentType: 'application/javascript' }));
});

for (const locale of [
    { path: '/tools/csv/', complete: '转换完成', changed: '输入或转换选项已更改，请重新转换。', copied: '已复制' },
    { path: '/en/tools/csv/', complete: 'Conversion complete', changed: 'Input or conversion options changed. Convert again.', copied: 'Copied' }
]) {
    test(`CSV conversion invalidates old output for each input or option change (${locale.path})`, async ({ page }) => {
        await page.goto(locale.path);
        const input = page.locator('#csv-input');
        const output = page.locator('#csv-output');
        const panel = page.locator('#csv-output-panel');
        const copy = page.locator('#csv-copy');
        const convert = page.locator('#csv-convert');
        const status = page.locator('#csv-status');
        async function assertInvalidated() {
            await expect(panel).toBeHidden({ timeout: 2500 });
            await expect(panel).toHaveAttribute('aria-hidden', 'true');
            await expect(output).toHaveValue('');
            await expect(copy).toBeDisabled();
            await expect(page.locator('#tool-csv .tool-text-tool')).toHaveAttribute('data-output-state','empty');
            await expect(status).toHaveText(locale.changed);
        }
        await input.fill('name,age\nAlice,30');
        await convert.click();
        await expect(status).toHaveText(locale.complete);
        await input.fill('name,age\nBob,40');
        await assertInvalidated();
        await convert.click();
        await expect(output).toHaveValue('[\n  {\n    "name": "Bob",\n    "age": "40"\n  }\n]');
        await page.locator('#csv-delimiter').selectOption('semicolon');
        await assertInvalidated();
        await convert.click();
        await page.locator('#csv-header').uncheck();
        await assertInvalidated();
        await convert.click();
        await expect(output).toHaveValue('[\n  [\n    "name,age"\n  ],\n  [\n    "Bob,40"\n  ]\n]');
        await page.locator('#csv-mode-json').click();
        await expect(panel).toBeHidden();
        await expect(output).toHaveValue('');
        await expect(copy).toBeDisabled();
        await input.fill('');
        await convert.click();
        await expect(panel).toBeHidden();
        await expect(copy).toBeDisabled();
    });

    test(`CSV late clipboard completion cannot change current conversion status (${locale.path})`, async ({ page }) => {
        await page.goto(locale.path);
        const input = page.locator('#csv-input');
        const output = page.locator('#csv-output');
        const copy = page.locator('#csv-copy');
        const status = page.locator('#csv-status');
        await input.fill('name\nold');
        await page.locator('#csv-convert').click();
        await page.evaluate(() => {
            window.CodeGlimpseClipboard.copy = () => new Promise(resolve => { window.resolveCsvCopy = resolve; });
        });
        await copy.click();
        await expect.poll(() => page.evaluate(() => typeof window.resolveCsvCopy)).toBe('function');
        await input.fill('name\nnew');
        await page.locator('#csv-convert').click();
        await expect(output).toHaveValue('[\n  {\n    "name": "new"\n  }\n]');
        await expect(status).toHaveText(locale.complete);
        await page.evaluate(async () => { window.resolveCsvCopy(true); await new Promise(resolve => setTimeout(resolve, 0)); });
        await expect(status).toHaveText(locale.complete);
        await expect(copy).toBeEnabled();

        await page.evaluate(() => {
            delete window.resolveCsvCopy;
            window.CodeGlimpseClipboard.copy = () => new Promise(resolve => { window.resolveCsvCopy = resolve; });
        });
        await copy.click();
        await expect.poll(() => page.evaluate(() => typeof window.resolveCsvCopy)).toBe('function');
        await page.locator('#csv-clear').click();
        await page.evaluate(async () => { window.resolveCsvCopy(false); await new Promise(resolve => setTimeout(resolve, 0)); });
        await expect(status).toHaveText('');
        await expect(copy).toBeDisabled();
        await expect(output).toHaveValue('');
    });

    test(`CSV preserves number tokens and rejects duplicate keys before offering a copy (${locale.path})`, async ({ page, context }) => {
        await context.grantPermissions(['clipboard-read', 'clipboard-write']);
        await page.goto(locale.path);
        await page.locator('#csv-mode-json').click();
        const input = page.locator('#csv-input');
        const output = page.locator('#csv-output');
        const copy = page.locator('#csv-copy');
        const status = page.locator('#csv-status');
        await input.fill('[{"id":9007199254740993,"n":1e400,"constructor":"own"},{"id":-0}]');
        await page.locator('#csv-convert').click();
        const expected = 'id,n,constructor\n9007199254740993,1e400,own\n-0,,';
        await expect(output).toHaveValue(expected, { timeout: 2500 });
        await copy.click();
        await expect(status).toHaveText(locale.copied);
        expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(expected);
        await input.fill('[{"id":1,"id":2}]');
        await page.locator('#csv-convert').click();
        await expect(status).toContainText('Duplicate JSON object key');
        await expect(page.locator('#csv-output-panel')).toBeHidden();
        await expect(output).toHaveValue('');
        await expect(copy).toBeDisabled();
    });
}
