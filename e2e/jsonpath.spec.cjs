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

for (const locale of ['en', 'zh-cn']) {
    test('JSONPath result and clipboard retain precise number tokens (' + locale + ')', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(navigator, 'clipboard', {
                value: { writeText: async (value) => { window.copiedJsonPath = value; } }
            });
        });
        await page.goto(locale === 'en' ? '/en/tools/jsonpath/' : '/tools/jsonpath/');
        await page.locator('#jsonpath-input').fill('{"rows":[{"id":9007199254740993,"amount":1.234567890123456789,"literal":"n1","overflow":1e400}]}');
        await page.locator('#jsonpath-expression').fill('$.rows[*]');
        await page.locator('#jsonpath-query').click();
        const result = page.locator('#jsonpath-output');
        await expect(result).toHaveValue(/"id": 9007199254740993/);
        const output = await result.inputValue();
        expect(output).toContain('"amount": 1.234567890123456789');
        expect(output).toContain('"literal": "n1"');
        expect(output).toContain('"overflow": 1e400');
        await page.locator('#jsonpath-copy').click();
        await expect.poll(() => page.evaluate(() => window.copiedJsonPath)).toBe(output);
    });
}
