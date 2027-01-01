const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page, baseURL }) => {
    await page.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin === new URL(baseURL).origin) return route.continue();
        return route.abort();
    });
});

for (const [route, label] of [
    ['/tools/password/', '当前设置估算熵'],
    ['/en/tools/password/', 'Estimated Entropy for Current Settings'],
]) {
    test(`password entropy matches the selected classes on ${route}`, async ({ page }) => {
        await page.goto(route);
        await page.locator('#password-length-number').fill('8');
        await page.locator('#password-upper').uncheck();
        await page.locator('#password-symbols').uncheck();
        await expect(page.locator('.tool-inline-summary')).toContainText(label);
        const count = 36n ** 8n - 26n ** 8n - 10n ** 8n;
        await expect(page.locator('#password-entropy')).toHaveText(Math.log2(Number(count)).toFixed(1));
        await page.locator('#password-count').selectOption('20');
        await page.locator('#password-generate').click();
        const hasValidBatch = await page.locator('#password-output').evaluate(element => {
            const batch = element.value.split('\n');
            return batch.length === 20 && batch.every(value =>
                value.length === 8 && /^[a-z0-9]+$/.test(value) && /[a-z]/.test(value) && /[0-9]/.test(value));
        });
        expect(hasValidBatch).toBe(true);
        await page.locator('#password-numbers').uncheck();
        await expect(page.locator('#password-entropy')).toHaveText((8 * Math.log2(26)).toFixed(1));
    });
}

test('password generation stops without showing a result for an unusable random source', async ({ page }) => {
    // Synthetic failure only, no real password or browser-generated secret recorded.
    await page.addInitScript(() => {
        Object.defineProperty(window.crypto, 'getRandomValues', {
            value: array => { array.fill(0); return array; }
        });
    });
    await page.goto('/en/tools/password/');
    await page.locator('#password-length-number').fill('8');
    await page.locator('#password-count').selectOption('1');
    await page.locator('#password-generate').click();
    await expect(page.locator('#password-output-panel')).toBeHidden();
    await expect(page.locator('#password-output')).toHaveValue('');
    await expect(page.locator('#password-status')).toContainText('Unable to generate passwords');
});
