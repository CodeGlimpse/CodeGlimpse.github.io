const { test, expect } = require('@playwright/test');

const labels = {
    'zh-cn': {
        route: '/tools/', heading: '按任务选择工具',
        summaries: ['排查 API 响应', '比较部署前后的配置', '对齐故障日志时间']
    },
    en: {
        route: '/en/tools/', heading: 'Start with a task',
        summaries: ['Check an API response', 'Compare deployment configs', 'Align incident timestamps']
    }
};
const linkPaths = [['json', 'jsonpath', 'diff'], ['yaml', 'json', 'diff'], ['regex', 'time', 'text']];

for (const [language, copy] of Object.entries(labels)) {
    test.describe(`${language} quick guides`, () => {
        test.use({ javaScriptEnabled: false, viewport: { width: 320, height: 780 } });

        test('exposes three localized workflows, keyboard disclosure, and live tool links', async ({ page }) => {
            await page.goto(copy.route);
            const section = page.getByRole('region', { name: copy.heading });
            await expect(section).toBeVisible();
            const guides = section.locator('details');
            await expect(guides).toHaveCount(3);
            for (let index = 0; index < 3; index += 1) {
                const guide = guides.nth(index);
                const summary = guide.locator('summary');
                await expect(summary).toHaveText(copy.summaries[index]);
                await expect(guide).toHaveJSProperty('open', false);
                await summary.focus();
                await page.keyboard.press('Enter');
                await expect(guide).toHaveJSProperty('open', true);
                const steps = guide.getByRole('listitem');
                await expect(steps).toHaveCount(3);
                for (let step = 0; step < 3; step += 1) {
                    await expect(steps.nth(step).getByRole('link')).toHaveAttribute('href', `${copy.route}${linkPaths[index][step]}/`);
                }
            }
            const fit = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
            expect(fit).toBe(true);
            await guides.first().getByRole('link').first().click();
            await expect(page).toHaveURL(new RegExp(`${copy.route}json/$`));
            await expect(page.locator('html')).toHaveAttribute('lang', language);
        });
    });
}

test('guides coexist with searchable tool cards on the built catalog', async ({ page }) => {
    await page.goto('/en/tools/');
    await expect(page.getByRole('heading', { name: 'Start with a task' })).toBeVisible();
    await page.getByRole('searchbox', { name: 'Search tools' }).fill('JSONPath');
    await expect(page.locator('#tool-catalog .tool-card[data-tool-id=jsonpath]')).toBeVisible();
    await expect(page.locator('#tool-catalog .tool-card[data-tool-id=uuid]')).toBeHidden();
});

// Follow the visible guide links rather than opening hard-coded tool routes.
// Values are deliberately transferred by the tester, not stored in a link or browser preference.
for (const [language, copy] of Object.entries(labels)) {
    test(`${language} guide links support the three real local workflows`, async ({ page, baseURL }) => {
        test.setTimeout(90_000);
        const origin = new URL(baseURL).origin;
        // No external service is required for these tasks.
        await page.route('**/*', route => new URL(route.request().url()).origin === origin
            ? route.continue() : route.abort());
        const openStep = async (guideIndex, stepIndex) => {
            await page.goto(copy.route);
            const guide = page.locator('[data-tool-guide]').nth(guideIndex);
            await guide.locator('summary').click();
            const link = guide.getByRole('listitem').nth(stepIndex).getByRole('link');
            const pathname = copy.route + linkPaths[guideIndex][stepIndex] + '/';
            await expect(link).toHaveAttribute('href', pathname);
            await link.click();
            await expect(page).toHaveURL(origin + pathname);
        };

        // Inspect an API response without losing a large exact integer.
        await openStep(0, 0);
        await expect(page.locator('#json-input')).toBeEmpty();
        await page.locator('#json-input').fill('{"status":"ok","id":9007199254740993}');
        await page.locator('[data-action="format"]').click();
        await expect(page.locator('#json-output')).toHaveValue(/9007199254740993/);
        const formatted = await page.locator('#json-output').inputValue();
        await openStep(0, 1);
        await expect(page.locator('#jsonpath-input')).toBeEmpty();
        await page.locator('#jsonpath-input').fill(formatted);
        await page.locator('#jsonpath-expression').fill('$.id');
        await page.locator('#jsonpath-query').click();
        const result = page.locator('#jsonpath-output');
        await expect(result).toHaveValue(/9007199254740993/);
        const oldField = await result.inputValue();
        await page.locator('#jsonpath-input').fill('{"status":"ok","id":9007199254740995}');
        await page.locator('#jsonpath-query').click();
        await expect(result).toHaveValue(/9007199254740995/);
        const newField = await result.inputValue();
        await openStep(0, 2);
        await page.locator('#diff-left').fill(oldField);
        await page.locator('#diff-right').fill(newField);
        await page.getByRole('button', { name: language === 'en' ? 'Compare' : '开始对比', exact: true }).click();
        await expect(page.locator('#diff-output-panel')).toBeVisible();
        await expect(page.locator('#diff-output-panel')).toContainText('9007199254740995');

        // Compare two JSON-compatible YAML mappings using identical indentation.
        await openStep(1, 0);
        await page.locator('#yaml-input').fill('flags:\n  enabled: false');
        await page.locator('#yaml-convert').click();
        await expect(page.locator('#yaml-output-panel')).toBeVisible();
        const oldConfig = await page.locator('#yaml-output').inputValue();
        await page.locator('#yaml-input').fill('flags:\n  enabled: true');
        await page.locator('#yaml-convert').click();
        await expect(page.locator('#yaml-output-panel')).toBeVisible();
        const newConfig = await page.locator('#yaml-output').inputValue();
        await openStep(1, 1);
        await page.locator('#json-input').fill(oldConfig);
        await page.locator('[data-action="format"]').click();
        const oldFormatted = await page.locator('#json-output').inputValue();
        await page.locator('#json-input').fill(newConfig);
        await page.locator('[data-action="format"]').click();
        const newFormatted = await page.locator('#json-output').inputValue();
        await openStep(1, 2);
        await page.locator('#diff-left').fill(oldFormatted);
        await page.locator('#diff-right').fill(newFormatted);
        await page.getByRole('button', { name: language === 'en' ? 'Compare' : '开始对比', exact: true }).click();
        await expect(page.locator('#diff-output-panel')).toBeVisible();
        await expect(page.locator('#diff-output-panel')).toContainText('"enabled": true');

        // Extract a timestamp from a redacted log, convert its explicit unit, and trim one line.
        await openStep(2, 0);
        await page.locator('#regex-pattern').fill('ts=(\\d+)');
        await page.locator('#regex-input').fill('ts=86400000 event=synthetic');
        await page.locator('#regex-run').click();
        await expect(page.locator('#regex-match-output')).toHaveValue(/86400000/);
        await openStep(2, 1);
        await page.locator('#converter-timezone').selectOption('UTC');
        await page.locator('#timestamp-unit').selectOption('milliseconds');
        await page.locator('#input-ts').fill('86400000');
        await page.locator('#btn-to-dt').click();
        await expect(page.locator('#input-dt')).toHaveValue('1970-01-02 00:00:00');
        const timestamp = await page.locator('#input-dt').inputValue();
        await openStep(2, 2);
        await page.locator('#text-input').fill('  ' + timestamp + ' UTC synthetic  ');
        await page.locator('[data-text-mode="trim-lines"]').click();
        await expect(page.locator('#text-output')).toHaveValue('1970-01-02 00:00:00 UTC synthetic');
    });
}
