const { test, expect } = require('@playwright/test');
const imageCore = require('../assets/js/tools/image-core.js');

test.beforeEach(async ({ page }) => {
    await page.route(/^https:\/\/(?:www\.googletagmanager\.com|www\.clarity\.ms|hm\.baidu\.com)\//i,
        route => route.fulfill({ body: '', contentType: 'application/javascript' }));
});
async function open(page, path) {
    await page.goto(path);
    const dismiss = page.locator('[data-privacy-dismiss]');
    if (await dismiss.isVisible()) await dismiss.click();
}
async function fixture(page, mime = 'image/png', width = 80, height = 40) {
    const bytes = await page.evaluate(async ({ mime, width, height }) => {
        const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
        const context = canvas.getContext('2d');
        context.fillStyle = '#ff0000'; context.fillRect(width / 4, height / 4, width / 2, height / 2);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, mime, .9));
        return Array.from(new Uint8Array(await blob.arrayBuffer()));
    }, { mime, width, height });
    return Buffer.from(bytes);
}
async function download(page, selector) {
    const event = page.waitForEvent('download');
    await page.locator(selector).click();
    const item = await event;
    const stream = await item.createReadStream();
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    return { buffer: Buffer.concat(chunks), name: item.suggestedFilename() };
}
async function corner(page, buffer, mime) {
    return page.evaluate(async ({ data, mime }) => {
        const image = await createImageBitmap(new Blob([new Uint8Array(data)], { type: mime }));
        const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height;
        const context = canvas.getContext('2d'); context.drawImage(image, 0, 0);
        const pixel = Array.from(context.getImageData(0, 0, 1, 1).data); image.close();
        return pixel;
    }, { data: Array.from(buffer), mime });
}

for (const language of ['zh-cn', 'en']) {
    const prefix = language === 'en' ? '/en' : '';
    test(`QR codes round-trip Unicode through a downloaded PNG in ${language}`, async ({ page }) => {
        await open(page, prefix + '/tools/qrcode/');
        const text = '你好，Fernweh 👋 https://example.com/?a=1&b=2';
        await page.locator('#qr-input').fill(text);
        await page.locator('#qr-level').selectOption('H');
        await page.locator('#qr-generate').click();
        await expect(page.locator('#qr-preview')).toBeVisible();
        const png = await download(page, '#qr-download');
        expect(imageCore.inspect(png.buffer)).toMatchObject({ format: 'png', width: 512, height: 512 });
        await page.locator('#qr-file').setInputFiles({ name: 'code.png', mimeType: 'image/png', buffer: png.buffer });
        await expect(page.locator('#qr-output')).toHaveValue(text);
        await expect(page).toHaveURL(new RegExp(prefix + '/tools/qrcode/$'));
        await expect(page.locator('.tool-share-panel')).toHaveCount(0);
        await expect(page.locator('#tool-qrcode')).toHaveAttribute('data-clarity-mask', 'true');
        await page.locator('#qr-input').fill('changed');
        await expect(page.locator('#qr-download')).toBeDisabled();
        await page.locator('#qr-clear').click();
        await expect(page.locator('#qr-output')).toHaveValue('');
        await expect(page.locator('#qr-preview')).toBeHidden();
    });

    test(`image resizing exports actual JPEG and WebP pixels in ${language}`, async ({ page }) => {
        await open(page, prefix + '/tools/image/');
        const input = await fixture(page);
        await page.locator('#image-file').setInputFiles({ name: 'transparent.png', mimeType: 'image/png', buffer: input });
        await expect(page.locator('#image-width')).toBeEnabled();
        await page.locator('#image-width').fill('40');
        await expect(page.locator('#image-height')).toHaveValue('20');
        await page.locator('#image-background').evaluate(input => { input.value = '#00ff00'; input.dispatchEvent(new Event('input', { bubbles: true })); });
        await page.locator('#image-convert').click();
        await expect(page.locator('#image-download')).toBeEnabled();
        const jpeg = await download(page, '#image-download');
        expect(imageCore.inspect(jpeg.buffer)).toMatchObject({ format: 'jpeg', width: 40, height: 20 });
        expect(jpeg.name).toMatch(/40x20\.jpg$/);
        const rgb = await corner(page, jpeg.buffer, 'image/jpeg');
        expect(rgb[1]).toBeGreaterThan(220); expect(rgb[0]).toBeLessThan(40); expect(rgb[3]).toBe(255);
        await page.locator('#image-format').selectOption('image/webp');
        await expect(page.locator('#image-download')).toBeDisabled();
        await page.locator('#image-convert').click();
        await expect(page.locator('#image-download')).toBeEnabled();
        const webp = await download(page, '#image-download');
        expect(imageCore.inspect(webp.buffer)).toMatchObject({ format: 'webp', width: 40, height: 20 });
        expect((await corner(page, webp.buffer, 'image/webp'))[3]).toBe(0);
        await expect(page.locator('.tool-share-panel')).toHaveCount(0);
        await page.locator('#image-clear').click();
        await expect(page.locator('#image-original')).toBeHidden();
        await expect(page.locator('#image-download')).toBeDisabled();
    });
}

test('image output respects JPEG orientation and drops original EXIF metadata', async ({ page }) => {
    await open(page, '/tools/image/');
    const original = await fixture(page, 'image/jpeg', 40, 20);
    const exif = Buffer.alloc(32); exif.write('Exif\0\0'); exif.write('II', 6); exif.writeUInt16LE(42, 8); exif.writeUInt32LE(8, 10); exif.writeUInt16LE(1, 14);
    exif.writeUInt16LE(0x112, 16); exif.writeUInt16LE(3, 18); exif.writeUInt32LE(1, 20); exif.writeUInt16LE(6, 24);
    const segment = Buffer.alloc(4); segment[0] = 255; segment[1] = 225; segment.writeUInt16BE(exif.length + 2, 2);
    const input = Buffer.concat([original.subarray(0, 2), segment, exif, original.subarray(2)]);
    await page.locator('#image-file').setInputFiles({ name: 'rotated.jpg', mimeType: 'image/jpeg', buffer: input });
    await expect(page.locator('#image-original-info')).toContainText('20 × 40');
    await page.locator('#image-width').fill('10');
    await page.locator('#image-convert').click();
    await expect(page.locator('#image-download')).toBeEnabled();
    const result = await download(page, '#image-download');
    expect(imageCore.inspect(result.buffer)).toMatchObject({ width: 10, height: 20 });
    expect(result.buffer.includes(Buffer.from('Exif\0\0'))).toBe(false);
});

test('media tools report invalid images and stay usable on a narrow dark screen', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 812 });
    await page.emulateMedia({ colorScheme: 'dark' });
    for (const id of ['qrcode', 'image']) {
        await open(page, '/tools/' + id + '/');
        const selector = id === 'qrcode' ? '#qr-file' : '#image-file';
        await page.locator(selector).setInputFiles({ name: 'not-an-image.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg><script>alert(1)</script></svg>') });
        await expect(page.locator(id === 'qrcode' ? '#qr-decode-status' : '#image-status')).toContainText('PNG');
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        await page.locator('[data-tool-focus-toggle]').click();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
});

test('cached QR generation and reading work without a network connection', async ({ page, context }) => {
    await open(page, '/tools/qrcode/');
    await page.locator('#qr-input').fill('cache warmup');
    await page.locator('#qr-generate').click();
    await expect(page.locator('#qr-download')).toBeEnabled();
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    await page.reload();
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
    await page.locator('#qr-input').fill('offline 二维码');
    await page.locator('#qr-generate').click();
    await expect(page.locator('#qr-download')).toBeEnabled();
    await context.setOffline(true);
    await page.reload();
    await page.locator('#qr-input').fill('offline 二维码');
    await page.locator('#qr-generate').click();
    await expect(page.locator('#qr-download')).toBeEnabled();
    const png = await download(page, '#qr-download');
    await page.locator('#qr-file').setInputFiles({ name: 'offline.png', mimeType: 'image/png', buffer: png.buffer });
    await expect(page.locator('#qr-output')).toHaveValue('offline 二维码');
});

test.describe('isolated QR work', () => {
    test.use({ serviceWorkers: 'block' });
    test('an unresponsive QR operation times out and leaves a usable retry button', async ({ page }) => {
        await page.clock.install();
        await page.route('**/qrcode-worker.*.js', route => route.fulfill({ contentType: 'application/javascript', body: 'self.onmessage=()=>{};' }));
        await open(page, '/tools/qrcode/');
        await page.locator('#qr-input').fill('timeout');
        await page.locator('#qr-generate').click();
        await expect(page.locator('#qr-generate')).toBeDisabled();
        await page.clock.runFor(6001);
        await expect(page.locator('#qr-encode-status')).toContainText('超时');
        await expect(page.locator('#qr-generate')).toBeEnabled();
    });
    test('clearing a pending operation prevents a stale QR result', async ({ page }) => {
        await page.route('**/qrcode-worker.*.js', route => route.fulfill({ contentType: 'application/javascript', body: 'self.onmessage=()=>{ setTimeout(()=>self.postMessage({error:"capacity"}),250); };' }));
        await open(page, '/tools/qrcode/');
        await page.locator('#qr-input').fill('cancel');
        await page.locator('#qr-generate').click();
        await page.locator('#qr-clear').click();
        await expect(page.locator('#qr-input')).toBeFocused();
        await expect(page.locator('#qr-download')).toBeDisabled();
        await expect(page.locator('#qr-encode-status')).toBeEmpty();
        await page.waitForTimeout(350);
        await expect(page.locator('#qr-encode-status')).toBeEmpty();
    });
});

for (const language of ['zh-cn', 'en']) {
    const prefix = language === 'en' ? '/en' : '';
    for (const mime of ['image/jpeg', 'image/webp']) {
        test(`compressed-image preview shows exported ${mime} pixels in ${language}`, async ({ page }) => {
            await open(page, prefix + '/tools/image/');
            const bytes = await page.evaluate(async () => {
                const canvas = document.createElement('canvas'); canvas.width = 64; canvas.height = 48;
                const context = canvas.getContext('2d');
                const image = context.createImageData(canvas.width, canvas.height);
                // High-frequency color patterns make low-quality JPEG compression visible.
                for (let i = 0; i < image.data.length; i += 4) {
                    const x = i / 4 % canvas.width, y = Math.floor(i / 4 / canvas.width);
                    image.data[i] = (x * 53 + y * 97) % 256;
                    image.data[i + 1] = (x * 79 + y * 31) % 256;
                    image.data[i + 2] = (x * 17 + y * 61) % 256;
                    image.data[i + 3] = 255;
                }
                context.putImageData(image, 0, 0);
                const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
                return Array.from(new Uint8Array(await blob.arrayBuffer()));
            });
            await page.locator('#image-file').setInputFiles({ name: 'texture.png', mimeType: 'image/png', buffer: Buffer.from(bytes) });
            await expect(page.locator('#image-convert')).toBeEnabled();
            await page.locator('#image-format').selectOption(mime);
            await page.locator('#image-quality').evaluate(input => { input.value = '.1'; input.dispatchEvent(new Event('input', { bubbles: true })); });
            await page.locator('#image-convert').click();
            await expect(page.locator('#image-download')).toBeEnabled();
            const actual = await download(page, '#image-download');
            const comparison = await page.evaluate(async ({ data, mime }) => {
                const preview = document.querySelector('#image-result-preview');
                const original = document.querySelector('#image-original-preview');
                const decoded = await createImageBitmap(new Blob([new Uint8Array(data)], { type: mime }));
                const canvas = document.createElement('canvas'); canvas.width = decoded.width; canvas.height = decoded.height;
                const ctx = canvas.getContext('2d'); ctx.drawImage(decoded, 0, 0); decoded.close();
                const pixels = c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
                const expected = pixels(canvas), shown = pixels(preview), before = pixels(original);
                return {
                    sameSize: preview.width === canvas.width && preview.height === canvas.height,
                    compressionDifferences: expected.filter((value, i) => value !== before[i]).length,
                    previewDifferences: expected.filter((value, i) => value !== shown[i]).length,
                };
            }, { data: Array.from(actual.buffer), mime });
            expect(comparison.sameSize).toBe(true);
            expect(comparison.compressionDifferences).toBeGreaterThan(100);
            expect(comparison.previewDifferences).toBe(0);
        });
    }
}

test('changing compression settings while the output image decodes discards the old preview', async ({ page }) => {
    await page.addInitScript(() => {
        const decode = window.createImageBitmap.bind(window);
        window.createImageBitmap = async (input, ...options) => {
            if (window.holdOutputDecode && input.type === 'image/jpeg') {
                window.outputDecodeStarted = true;
                await new Promise(resolve => { window.releaseOutputDecode = resolve; });
            }
            return decode(input, ...options);
        };
    });
    await open(page, '/tools/image/');
    await page.locator('#image-file').setInputFiles({ name: 'source.png', mimeType: 'image/png', buffer: await fixture(page) });
    await expect(page.locator('#image-convert')).toBeEnabled();
    await page.evaluate(() => { window.holdOutputDecode = true; });
    await page.locator('#image-convert').click();
    await expect.poll(() => page.evaluate(() => Boolean(window.outputDecodeStarted))).toBe(true);
    await page.locator('#image-format').selectOption('image/webp');
    await page.evaluate(() => { window.holdOutputDecode = false; window.releaseOutputDecode(); });
    await expect(page.locator('#image-convert')).toBeEnabled();
    await expect(page.locator('#image-result')).toBeHidden();
    await expect(page.locator('#image-download')).toBeDisabled();
    await page.locator('#image-convert').click();
    await expect(page.locator('#image-download')).toBeEnabled();
    const actual = await download(page, '#image-download');
    expect(imageCore.inspect(actual.buffer).format).toBe('webp');
});

test('image fallback can decode an exported result without createImageBitmap', async ({ page }) => {
    await page.addInitScript(() => { window.createImageBitmap = undefined; });
    await open(page, '/tools/image/');
    await page.locator('#image-file').setInputFiles({ name: 'fallback.png', mimeType: 'image/png', buffer: await fixture(page) });
    await expect(page.locator('#image-convert')).toBeEnabled();
    await page.locator('#image-convert').click();
    await expect(page.locator('#image-download')).toBeEnabled();
    const actual = await download(page, '#image-download');
    expect(imageCore.inspect(actual.buffer)).toMatchObject({ width: 80, height: 40, format: 'jpeg' });
    const matches = await page.evaluate(async data => {
        const url = URL.createObjectURL(new Blob([new Uint8Array(data)], { type: 'image/jpeg' }));
        try {
            const image = new Image();
            await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; image.src = url; });
            const canvas = document.createElement('canvas');
            canvas.width = image.width; canvas.height = image.height;
            canvas.getContext('2d').drawImage(image, 0, 0);
            const preview = document.querySelector('#image-result-preview');
            const pixels = c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
            const shown = pixels(preview);
            return pixels(canvas).every((value, i) => value === shown[i]);
        } finally { URL.revokeObjectURL(url); }
    }, Array.from(actual.buffer));
    expect(matches).toBe(true);
});
