const { createHash } = require('node:crypto');
const { expect, test } = require('@playwright/test');

const expected = (algorithm, text) => createHash(algorithm).update(text).digest('hex');

test.beforeEach(async ({ page }) => {
    await page.route(/^https:\/\/(?:www\.googletagmanager\.com|www\.clarity\.ms|hm\.baidu\.com)\//i, (route) =>
        route.fulfill({ body: '', contentType: 'application/javascript' }));
});

async function deferDigests(page) {
    await page.evaluate(() => {
        const digest = window.CodeGlimpseSha.digest;
        window.testDigests = [];
        window.CodeGlimpseSha.digest = (value, algorithm) => new Promise((resolve, reject) => {
            window.testDigests.push(() => digest(value, algorithm).then(resolve, reject));
        });
    });
}

async function finishDigest(page, index) {
    await page.evaluate(async (position) => {
        await window.testDigests[position]();
    }, index);
}

test('SHA hides the previous digest while input and algorithm are changing', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/en/tools/sha/');
    const input = page.locator('#sha-input');
    const output = page.locator('#sha-output');
    const copy = page.locator('#sha-copy');
    await input.fill('previous checksum');
    await expect(output).toHaveValue(expected('sha256', 'previous checksum'));
    await deferDigests(page);
    await input.fill('current checksum');
    await expect(output).toHaveValue('');
    await expect(copy).toBeDisabled();
    await expect(page.locator('#sha-result-group')).toBeHidden();
    await page.locator('#sha-algo').selectOption('SHA-512');
    await finishDigest(page, 1);
    await expect(output).toHaveValue(expected('sha512', 'current checksum'));
    await finishDigest(page, 0);
    await expect(output).toHaveValue(expected('sha512', 'current checksum'));
    await copy.click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText()))
        .toBe(expected('sha512', 'current checksum'));
});

test('SHA exits busy state when the text is erased during a digest', async ({ page }) => {
    await page.goto('/tools/sha/');
    const input = page.locator('#sha-input');
    const generate = page.locator('#sha-generate');
    await expect(input).toBeVisible();
    await deferDigests(page);
    await input.fill('will be erased');
    await expect(generate).toBeDisabled();
    await input.fill('');
    await expect(generate).toBeEnabled();
    await expect(page.locator('#tool-sha')).not.toHaveAttribute('aria-busy');
    await finishDigest(page, 0);
    await expect(page.locator('#sha-result-group')).toBeHidden();
    await expect(page.locator('#sha-copy')).toBeDisabled();
});

test('SHA ignores copy completion once the input was erased', async ({ page }) => {
    await page.goto('/en/tools/sha/');
    const input = page.locator('#sha-input');
    await input.fill('checksum to copy');
    await expect(page.locator('#sha-output')).toHaveValue(expected('sha256', 'checksum to copy'));
    await page.evaluate(() => {
        window.CodeGlimpseClipboard.copy = () => new Promise((resolve) => { window.finishTestCopy = resolve; });
    });
    const copy = page.locator('#sha-copy');
    await copy.click();
    await input.fill('');
    await page.evaluate(async () => {
        window.finishTestCopy(true);
        await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await expect(page.locator('#sha-status')).toBeEmpty();
    await expect(copy).toBeDisabled();
});
