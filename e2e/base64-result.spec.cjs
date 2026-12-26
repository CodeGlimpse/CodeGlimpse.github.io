const { readFile } = require('node:fs/promises');
const { test, expect } = require('@playwright/test');

const sample = Buffer.from('\uFEFF你好\r\nline 2\rline 3\n', 'utf8');

for (const locale of ['', '/en']) {
    test.describe(locale || 'zh-cn', () => {
        test('hides the previous Base64 result as soon as the input changes', async ({ page }) => {
            await page.goto(`${locale}/tools/base64/`);
            const input = page.locator('#base64-input');
            await input.fill('旧输入');
            await page.locator('#base64-encode').click();
            await expect(page.locator('#base64-output')).not.toHaveValue('');
            await input.fill('新输入');
            await expect(page.locator('#base64-result-group')).toBeHidden();
            await expect(page.locator('#base64-output')).toHaveValue('');
            await expect(page.locator('#base64-status')).toBeEmpty();
            await page.locator('#base64-encode').click();
            await expect(page.locator('#base64-output')).toHaveValue(Buffer.from('新输入').toString('base64'));
            await page.locator('#base64-clear').click();
            await expect(page.locator('#base64-result-group')).toBeHidden();
        });

        test('downloads decoded UTF-8 bytes without normalizing line endings', async ({ page }) => {
            await page.goto(`${locale}/tools/base64/`);
            const input = page.locator('#base64-input');
            await input.fill(sample.toString('base64'));
            await page.locator('#base64-decode').click();
            // A textarea represents CRLF and CR as LF, even for read-only output.
            await expect(page.locator('#base64-output')).toHaveValue(sample.toString('utf8').replace(/\r\n?/g, '\n'));
            const [download] = await Promise.all([
                page.waitForEvent('download'),
                page.locator('#base64-download').click(),
            ]);
            expect(download.suggestedFilename()).toBe('base64-result.txt');
            expect(await readFile(await download.path())).toEqual(sample);
            await input.fill('not valid Base64!');
            await page.locator('#base64-decode').click();
            await expect(page.locator('#base64-download')).toBeHidden();
        });
    });
}
