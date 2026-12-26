const { test, expect } = require('@playwright/test');

for (const route of ['/en/tools/xml/', '/tools/xml/']) {
    test('preserves XML Unicode text spaces in ' + route, async ({ page }) => {
        await page.goto(route);
        await page.locator('#xml-input').fill('<r><a/>\u00a0<b/>&#x3000;<c/></r>');
        for (const action of ['#xml-format', '#xml-minify']) {
            await page.locator(action).click();
            await expect(page.locator('#xml-output-panel')).toBeVisible();
            const chars = await page.locator('#xml-output').evaluate((field) => {
                const doc = new DOMParser().parseFromString(field.value, 'application/xml');
                return Array.from(doc.documentElement.textContent, (char) => char.codePointAt(0));
            });
            expect(chars).toEqual([0x00a0, 0x3000]);
        }
    });
}
