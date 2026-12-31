const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
    await page.route(/^https:\/\//i, route => route.abort());
});

function token(subject, future = false) {
    const segment = value => Buffer.from(JSON.stringify(value)).toString('base64url');
    return [segment({ alg: 'none', typ: 'JWT' }), segment({
        sub: subject, exp: future ? 4102444800 : 1
    }), ''].join('.');
}

for (const locale of ['', '/en']) {
    test(`JWT ${locale || '/zh'} clears old decoded data after edits and invalid input`, async ({ page, context }) => {
        await context.grantPermissions(['clipboard-read', 'clipboard-write']);
        await page.goto(`${locale}/tools/jwt/`);
        const input = page.locator('#jwt-input');
        const panel = page.locator('#jwt-output');
        const header = page.locator('#jwt-header');
        const payload = page.locator('#jwt-payload');
        const copyHeader = page.locator('#jwt-copy-header');
        const copyPayload = page.locator('#jwt-copy-payload');
        const decode = page.locator('#jwt-decode');

        await input.fill(token('fictional-old'));
        await decode.click();
        await expect(panel).toBeVisible();
        await expect(payload).toHaveValue(/fictional-old/);
        await copyPayload.click();
        expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('fictional-old');

        await input.fill(token('fictional-new', true));
        await expect(panel).toBeHidden();
        await expect(header).toHaveValue('');
        await expect(payload).toHaveValue('');
        await expect(copyHeader).toBeDisabled();
        await expect(copyPayload).toBeDisabled();
        await expect(page.locator('#jwt-exp')).not.toContainText('(1)');
        await decode.click();
        await expect(panel).toBeVisible();
        await expect(payload).toHaveValue(/fictional-new/);
        await expect(copyHeader).toBeEnabled();
        await copyHeader.click();
        expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('"typ": "JWT"');

        await input.fill('not-a-token');
        await decode.click();
        await expect(panel).toBeHidden();
        await expect(payload).toHaveValue('');
        await expect(copyPayload).toBeDisabled();
        await page.locator('#jwt-example').click();
        await expect(panel).toBeVisible();
        await expect(payload).toHaveValue(/CodeGlimpse/);
        await page.locator('#jwt-clear').click();
        await expect(header).toHaveValue('');
        await expect(payload).toHaveValue('');
        await expect(panel).toBeHidden();
        await expect(copyHeader).toBeDisabled();
    });

    test(`JWT ${locale || '/zh'} ignores clipboard completions from old results`, async ({ page }) => {
        await page.goto(`${locale}/tools/jwt/`);
        const input = page.locator('#jwt-input');
        const decode = page.locator('#jwt-decode');
        const status = page.locator('#jwt-status');
        const payload = page.locator('#jwt-payload');
        const copyPayload = page.locator('#jwt-copy-payload');
        const copyHeader = page.locator('#jwt-copy-header');
        await page.evaluate(() => {
            window.CodeGlimpseClipboard.copy = () => new Promise(resolve => {
                window.resolveSyntheticCopy = resolve;
            });
        });

        for (const [button, success] of [[copyPayload, true], [copyHeader, false]]) {
            await input.fill(token('fixture-a', true));
            await decode.click();
            await button.click();
            await expect(button).toBeDisabled();
            await input.fill(token('fixture-b'));
            await decode.click();
            await expect(payload).toHaveValue(/fixture-b/);
            const newStatus = await status.textContent();
            await page.evaluate(async value => {
                window.resolveSyntheticCopy(value);
                await new Promise(resolve => setTimeout(resolve, 20));
            }, success);
            await expect(status).toHaveText(newStatus);
            await expect(copyHeader).toBeEnabled();
            await expect(copyPayload).toBeEnabled();
        }
        await copyPayload.click();
        await page.evaluate(() => window.resolveSyntheticCopy(false));
        await expect(status).toHaveClass(/error/);
        await expect(status).toContainText(locale ? 'Copy failed' : '复制失败');
        await expect(copyPayload).toBeEnabled();
    });
}
