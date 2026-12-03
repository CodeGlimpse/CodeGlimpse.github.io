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
