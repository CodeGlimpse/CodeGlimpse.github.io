const { test, expect } = require('@playwright/test');

for (const locale of [
    { path: '/tools/text/', complete: '文本转换完成', changed: '文本已更改，请重新转换。', copied: '已复制', failed: '复制失败，请手动复制' },
    { path: '/en/tools/text/', complete: 'Text transformation complete', changed: 'Text changed. Run a transformation again.', copied: 'Copied', failed: 'Copy failed; please copy manually' }
]) {
    test(`text conversion invalidates edited output before copying (${locale.path})`, async ({ page, context }) => {
        await context.grantPermissions(['clipboard-read', 'clipboard-write']);
        await page.goto(locale.path);
        const input = page.locator('#text-input');
        const output = page.locator('#text-output');
        const panel = page.locator('#text-output-panel');
        const copy = page.locator('#text-copy');
        const status = page.locator('#text-status');
        await input.fill('first');
        await page.locator('[data-text-mode="upper"]').click();
        await expect(output).toHaveValue('FIRST');
        await expect(status).toHaveText(locale.complete);
        await copy.click();
        await expect(status).toHaveText(locale.copied);
        expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('FIRST');

        await input.fill('new words');
        await expect(page.locator('#text-characters')).toHaveText('9');
        await expect(panel).toBeHidden();
        await expect(panel).toHaveAttribute('aria-hidden', 'true');
        await expect(page.locator('#tool-text .tool-text-tool')).toHaveAttribute('data-output-state', 'empty');
        await expect(output).toHaveValue('');
        await expect(copy).toBeDisabled();
        await expect(status).toHaveText(locale.changed);

        await page.locator('[data-text-mode="title"]').click();
        await expect(output).toHaveValue('New Words');
        await expect(copy).toBeEnabled();
        await copy.click();
        await expect(status).toHaveText(locale.copied);
        expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('New Words');

        await input.fill('');
        await expect(panel).toBeHidden();
        await expect(output).toHaveValue('');
        await page.locator('[data-text-mode="upper"]').click();
        await expect(panel).toBeHidden();
        await expect(copy).toBeDisabled();
    });

    test(`late clipboard completion cannot restore old result status (${locale.path})`, async ({ page }) => {
        await page.goto(locale.path);
        const input = page.locator('#text-input');
        const status = page.locator('#text-status');
        await input.fill('old');
        await page.locator('[data-text-mode="upper"]').click();
        await page.evaluate(() => {
            window.CodeGlimpseClipboard.copy = () => new Promise(resolve => { window.resolveTextCopy = resolve; });
        });
        await page.locator('#text-copy').click();
        await expect.poll(() => page.evaluate(() => typeof window.resolveTextCopy)).toBe('function');
        await input.fill('new');
        await page.locator('[data-text-mode="upper"]').click();
        await expect(page.locator('#text-output')).toHaveValue('NEW');
        await expect(status).toHaveText(locale.complete);
        await page.evaluate(async () => {
            window.resolveTextCopy(true);
            await new Promise(resolve => setTimeout(resolve, 0));
        });
        await expect(status).toHaveText(locale.complete);
        await expect(page.locator('#text-copy')).toBeEnabled();

        // A failure for an active result should still be reported.
        await page.evaluate(() => { window.CodeGlimpseClipboard.copy = async () => false; });
        await page.locator('#text-copy').click();
        await expect(status).toHaveText(locale.failed);
        await expect(page.locator('#text-copy')).toBeEnabled();

        // A late failure after clearing must not resurrect an error or result.
        await page.evaluate(() => {
            window.CodeGlimpseClipboard.copy = () => new Promise(resolve => { window.resolveTextCopy = resolve; });
            delete window.resolveTextCopy;
        });
        await page.locator('#text-copy').click();
        await expect.poll(() => page.evaluate(() => typeof window.resolveTextCopy)).toBe('function');
        await page.locator('#text-clear').click();
        await page.evaluate(async () => {
            window.resolveTextCopy(false);
            await new Promise(resolve => setTimeout(resolve, 0));
        });
        await expect(status).toHaveText('');
        await expect(page.locator('#text-output-panel')).toBeHidden();
        await expect(page.locator('#text-output')).toHaveValue('');
        await expect(page.locator('#text-copy')).toBeDisabled();
    });
}
