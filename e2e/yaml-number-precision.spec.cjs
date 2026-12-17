const { test, expect } = require('@playwright/test');

for (const locale of ['en', 'zh-cn']) {
    test('YAML converter refuses lossy numbers in both directions (' + locale + ')', async ({ page }) => {
        await page.goto(locale === 'en' ? '/en/tools/yaml/' : '/tools/yaml/');
        const input = page.locator('#yaml-input');
        const output = page.locator('#yaml-output');
        const convert = page.locator('#yaml-convert');
        const message = page.locator('#yaml-status');
        const error = locale === 'en' ? /Conversion would change this number/ : /转换会改变这个数字/;
        await input.fill('value: 0.125');
        await convert.click();
        await expect(output).toHaveValue(/0\.125/);
        await input.fill('value: 1e-400');
        await convert.click();
        await expect(message).toContainText(error);
        await expect(output).toHaveValue('');
        await expect(page.locator('#yaml-download')).toBeHidden();
        await page.locator('[data-yaml-mode="json-to-yaml"]').click();
        await input.fill('{"value":1.234567890123456789}');
        await convert.click();
        await expect(message).toContainText(error);
        await expect(page.locator('#yaml-copy')).toBeHidden();
        await input.fill('{"value":"1.234567890123456789"}');
        await convert.click();
        await expect(output).toHaveValue(/1\.234567890123456789/);
    });
}
