const { test, expect } = require('@playwright/test');

for (const locale of ['en', 'zh-cn']) {
    test('JSONPath reuses literal special-key paths (' + locale + ')', async ({ page }) => {
        await page.goto(locale === 'en' ? '/en/tools/jsonpath/' : '/tools/jsonpath/');
        const source = { '*': 'literal', 'x]y': { 'a.b': 7 }, '名称': null };
        const expression = page.locator('#jsonpath-expression');
        const result = page.locator('#jsonpath-output');
        const runQuery = page.locator('#jsonpath-query');
        await page.locator('#jsonpath-input').fill(JSON.stringify(source));
        await expression.fill('$[*]');
        await runQuery.click();
        const wildcardMatches = JSON.parse(await result.inputValue());
        expect(wildcardMatches).toHaveLength(3);
        for (const match of wildcardMatches) {
            await expression.fill(match.path);
            await runQuery.click();
            expect(JSON.parse(await result.inputValue())).toEqual([match]);
        }
        await expression.fill("$['x]y']['a.b']");
        await runQuery.click();
        expect(JSON.parse(await result.inputValue())).toEqual([{ path: '$["x]y"]["a.b"]', value: 7 }]);
    });
}
