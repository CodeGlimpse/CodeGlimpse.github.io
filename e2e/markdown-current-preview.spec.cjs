const { test, expect } = require('@playwright/test');

for (const [locale, route] of [['zh', '/tools/markdown/'], ['en', '/en/tools/markdown/']]) {
    test(`${locale}: example, exact preview and downloadable HTML`, async ({ page }) => {
        await page.goto(route);
        const input = page.locator('#markdown-input'), preview = page.locator('#markdown-preview');
        await expect(page.locator('#markdown-copy')).toBeDisabled();
        await expect(page.locator('#markdown-download')).toBeDisabled();
        await page.locator('#markdown-example').click();
        await expect(preview.locator('h1')).toHaveText('CodeGlimpse');
        await expect(preview.locator('ul li')).toHaveCount(2);
        await expect(preview.locator('pre code')).toHaveText('const ready = true;');
        await input.fill('**Run `a_b_c & <tag>` now**\n\n[Open](https://example.test/a_b_c?x=1&y=2)');
        await expect(preview.locator('strong code')).toHaveText('a_b_c & <tag>');
        await expect(preview.locator('a')).toHaveAttribute('href', 'https://example.test/a_b_c?x=1&y=2');
        const downloadPromise = page.waitForEvent('download');
        await page.locator('#markdown-download').click();
        const download = await downloadPromise;
        const html = require('node:fs').readFileSync(await download.path(), 'utf8');
        expect(html).toContain('<code>a_b_c &amp; &lt;tag&gt;</code>');
        expect(html).toContain('href="https://example.test/a_b_c?x=1&amp;y=2"');
        await page.locator('#markdown-clear').click();
        await expect(preview).toBeEmpty();
        await expect(page.locator('#markdown-download')).toBeDisabled();
        await expect(page.locator('#markdown-copy')).toBeDisabled();
    });

    test(`${locale}: old clipboard completion cannot relabel current preview`, async ({ page }) => {
        await page.goto(route);
        await page.evaluate(() => {
            window.copyRequests = [];
            window.CodeGlimpseClipboard.copy = value => new Promise(resolve => window.copyRequests.push({ value, resolve }));
        });
        const input = page.locator('#markdown-input'), status = page.locator('#markdown-status'), copy = page.locator('#markdown-copy');
        await input.fill('# Old');
        await copy.click();
        await expect.poll(() => page.evaluate(() => window.copyRequests.length)).toBe(1);
        await input.fill('# New');
        const currentStatus = await status.innerText();
        await page.evaluate(async () => { window.copyRequests[0].resolve(true); await new Promise(requestAnimationFrame); });
        await expect(status).toHaveText(currentStatus);
        await copy.click();
        await expect.poll(() => page.evaluate(() => window.copyRequests.length)).toBe(2);
        await expect.poll(() => page.evaluate(() => window.copyRequests[1].value)).toBe('<h1>New</h1>');
        await page.locator('#markdown-clear').click();
        await page.evaluate(async () => { window.copyRequests[1].resolve(false); await new Promise(requestAnimationFrame); });
        await expect(status).toBeEmpty();
        await expect(copy).toBeDisabled();
    });
}
