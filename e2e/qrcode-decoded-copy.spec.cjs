const { test, expect } = require('@playwright/test');
const qr = require('../assets/js/tools/qrcode-core.js');

test.use({ serviceWorkers: 'block' });
test.beforeEach(async ({ page }) => {
    await page.route(/^https:\/\//i, route => route.abort());
});
async function open(page, prefix) {
    await page.goto(prefix + '/tools/qrcode/');
    const dismiss = page.locator('[data-privacy-dismiss]');
    if (await dismiss.isVisible()) await dismiss.click();
}
async function loadCode(page, text) {
    const matrix = qr.encode(text);
    const data = await page.evaluate(async ({ size, cells }) => {
        const canvas = document.createElement('canvas');
        const scale = 6;
        canvas.width = canvas.height = (size + 8) * scale;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#000';
        for (let row = 0; row < size; row++) for (let col = 0; col < size; col++) {
            if (cells[row * size + col]) ctx.fillRect((col + 4) * scale, (row + 4) * scale, scale, scale);
        }
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
        return Array.from(new Uint8Array(await blob.arrayBuffer()));
    }, { size: matrix.size, cells: Array.from(matrix.cells) });
    await page.locator('#qr-file').setInputFiles({ name: 'local-code.png', mimeType: 'image/png', buffer: Buffer.from(data) });
    await expect(page.locator('#qr-output')).toHaveValue(text.replace(/\r\n?/g, '\n'));
    await expect(page.locator('#qr-copy')).toBeEnabled();
}

for (const language of ['zh-cn', 'en']) {
    const prefix = language === 'en' ? '/en' : '';
    const copied = language === 'en' ? 'Copied' : '已复制';
    const decoded = language === 'en' ? 'QR content decoded.' : '识别完成';
    test(`QR copy preserves whitespace-only decoded text in ${language}`, async ({ page }) => {
        await open(page, prefix);
        await page.evaluate(() => {
            window.written = [];
            Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
                writeText: async value => { window.written.push(value); }
            } });
        });
        const value = '  \t ';
        await loadCode(page, value);
        await page.locator('#qr-copy').click();
        await expect(page.locator('#qr-decode-status')).toHaveText(copied);
        expect(await page.evaluate(() => window.written)).toEqual([value]);
    });
    test(`QR clipboard API receives original CRLF and CR in ${language}`, async ({ page }) => {
        await open(page, prefix);
        await page.evaluate(() => {
            window.written = [];
            Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
                writeText: async value => { window.written.push(value); }
            } });
        });
        const value = '一\r\nsecond\rthird\n ';
        await loadCode(page, value);
        await page.locator('#qr-copy').click();
        await expect(page.locator('#qr-decode-status')).toHaveText(copied);
        expect(await page.evaluate(() => window.written)).toEqual([value]);
    });
    test(`late QR copy cannot overwrite cleared or newer decode state in ${language}`, async ({ page }) => {
        await open(page, prefix);
        await page.evaluate(() => {
            window.pendingCopies = [];
            window.CodeGlimpseClipboard.copy = value => new Promise(resolve => {
                window.pendingCopies.push({ value, resolve });
            });
        });
        await loadCode(page, 'old');
        await page.locator('#qr-copy').click();
        await expect(page.locator('#qr-copy')).toBeDisabled();
        await page.locator('#qr-clear').click();
        await page.evaluate(() => window.pendingCopies[0].resolve(true));
        await expect(page.locator('#qr-decode-status')).toBeEmpty();
        await expect(page.locator('#qr-output')).toHaveValue('');
        await expect(page.locator('#qr-copy')).toBeDisabled();
        await loadCode(page, 'first');
        await page.locator('#qr-copy').click();
        await loadCode(page, 'second');
        await page.locator('#qr-copy').click();
        await page.evaluate(() => window.pendingCopies[1].resolve(false));
        await expect(page.locator('#qr-copy')).toBeDisabled();
        await expect(page.locator('#qr-decode-status')).toContainText(decoded);
        await page.evaluate(() => window.pendingCopies[2].resolve(true));
        await expect(page.locator('#qr-decode-status')).toHaveText(copied);
        await expect(page.locator('#qr-copy')).toBeEnabled();
    });
    test(`legacy clipboard fallback does not silently normalize QR line endings in ${language}`, async ({ page }) => {
        await open(page, prefix);
        await page.evaluate(() => {
            window.fallbackWrites = [];
            Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
                writeText: async () => { throw new Error('unavailable'); }
            } });
            document.execCommand = command => {
                if (command !== 'copy') return false;
                window.fallbackWrites.push(document.activeElement.value);
                return true;
            };
        });
        await loadCode(page, 'first\r\nsecond');
        await page.locator('#qr-copy').click();
        await expect(page.locator('#qr-decode-status')).toContainText(language === 'en' ? 'Copy failed' : '复制失败');
        expect(await page.evaluate(() => window.fallbackWrites)).toEqual([]);
        await loadCode(page, ' \t ');
        await page.locator('#qr-copy').click();
        await expect(page.locator('#qr-decode-status')).toHaveText(copied);
        expect(await page.evaluate(() => window.fallbackWrites)).toEqual([' \t ']);
    });
}
