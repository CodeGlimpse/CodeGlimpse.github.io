const { expect, test } = require('@playwright/test');

for (const prefix of ['', '/en']) {
    test((prefix || 'zh-cn') + ' refuses to export JSON with duplicate object keys as YAML', async ({ page }) => {
        await page.goto(prefix + '/tools/yaml/');
        await page.locator('[data-yaml-mode="json-to-yaml"]').click();
        const input = page.locator('#yaml-input');
        const output = page.locator('#yaml-output');
        await input.fill('{"service":{"port":8080},"other":{"port":8081}}');
        await page.locator('#yaml-convert').click();
        await expect(output).toHaveValue(/8080/);
        await expect(page.locator('#yaml-download')).toBeVisible();
        await input.fill('{"service":{"port":8080,"\u005cu0070ort":9090}}');
        await page.locator('#yaml-convert').click();
        await expect(page.locator('#yaml-output-panel')).toBeHidden();
        await expect(output).toHaveValue('');
        await expect(page.locator('#yaml-status')).toContainText(/Duplicate JSON object key|JSON 对象含重复键/);
        await expect(page.locator('#yaml-copy')).toBeHidden();
        await expect(page.locator('#yaml-download')).toBeHidden();
        await input.fill('{"service":{"port":9090}}');
        await page.locator('#yaml-convert').click();
        await expect(output).toHaveValue(/9090/);
    });
}
