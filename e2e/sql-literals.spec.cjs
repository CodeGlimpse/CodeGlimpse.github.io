const { test, expect } = require('@playwright/test');

for (const locale of ['', '/en']) {
    test(`keeps SQL multiline literals on ${locale || 'zh-cn'}`, async ({ page }) => {
        await page.goto(`${locale}/tools/sql/`);
        const literal = '$说明$alpha  beta\n-- text in literal\n$说明$';
        const query = "select 'a '\n 'b', " + literal + ' from fixture;';
        await page.locator('#sql-input').fill(query);
        await page.locator('#sql-minify').click();
        await expect(page.locator('#sql-output')).toHaveValue("select 'a '\n'b', " + literal + ' from fixture;');
        await page.locator('#sql-format').click();
        await expect(page.locator('#sql-output')).toHaveValue("SELECT 'a '\n'b', " + literal + '\nFROM fixture;');
    });
}
