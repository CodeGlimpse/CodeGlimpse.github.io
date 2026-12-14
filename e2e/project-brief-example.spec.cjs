const { expect, test } = require('@playwright/test');

const locales = [
    {
        path: '/work-with-me/',
        summary: '看一个填写示例：比较两份 JSON 配置',
        synthetic: '这是虚构的需求，不是客户案例。',
        terms: ['目标', '现状', '首版验收', '限制'],
        acceptance: '只调整对象键的顺序时，结果应提示没有变化',
    },
    {
        path: '/en/work-with-me/',
        summary: 'See a sample brief: compare two JSON configs',
        synthetic: 'This is a fictional brief, not a client case study.',
        terms: ['Goal', 'Current process', 'First version', 'Constraints'],
        acceptance: 'A change in object key order alone should report no changes',
    },
];

for (const sample of locales) {
    test(`${sample.path} sample is readable with keyboard, without scripts, on a small screen`, async ({ browser, baseURL }) => {
        const context = await browser.newContext({ baseURL, javaScriptEnabled: false, viewport: { width: 320, height: 640 } });
        try {
            const page = await context.newPage();
            await page.goto(sample.path);
            const example = page.locator('[data-project-brief-example]');
            const summary = example.locator('summary');
            await expect(summary).toHaveText(sample.summary);
            await expect(example.getByText(sample.synthetic)).toBeHidden();
            await summary.focus();
            await summary.press('Enter');
            await expect(example.getByText(sample.synthetic)).toBeVisible();
            await expect(example.locator('dt')).toHaveText(sample.terms);
            await expect(example.getByText(sample.acceptance, { exact: false })).toBeVisible();
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
            await expect(example.locator('button, input, textarea, form, a')).toHaveCount(0);
            await summary.press('Space');
            await expect(example.getByText(sample.synthetic)).toBeHidden();
            await expect(page.locator('[data-project-brief]')).toBeHidden();
        } finally {
            await context.close();
        }
    });
}

test('opening the sample does not overwrite a visitor’s draft or send it anywhere', async ({ page }) => {
    const marker = 'SYNTHETIC-UNSENT-BRIEF-0921';
    const requests = [];
    await page.route(/googletagmanager\.com|hm\.baidu\.com|clarity\.ms/, (route) => route.abort());
    page.on('request', (request) => requests.push({ method: request.method(), url: request.url(), body: request.postData() }));
    await page.goto('/en/work-with-me/', { waitUntil: 'networkidle' });
    const builder = page.locator('[data-project-brief]');
    const goal = builder.getByLabel('Goal', { exact: true });
    await goal.fill(marker);
    await builder.getByRole('button', { name: 'Preview brief' }).click();
    const draft = builder.getByLabel('Your draft');
    const before = await draft.inputValue();
    expect(before).toContain(marker);
    const summary = page.locator('[data-project-brief-example] summary');
    await summary.click();
    await expect(page.getByText(locales[1].synthetic)).toBeVisible();
    await expect(goal).toHaveValue(marker);
    await expect(draft).toHaveValue(before);
    await summary.click();
    await expect(draft).toHaveValue(before);
    await expect(page).toHaveURL(/\/en\/work-with-me\/$/);
    await expect(page.locator('[data-codeglimpse-analytics-config], [data-codeglimpse-analytics-provider]')).toHaveCount(0);
    expect(await page.evaluate(() => JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage)]))).not.toContain(marker);
    expect(requests.filter((req) => req.method !== 'GET' || `${req.url} ${req.body}`.includes(marker) || /googletagmanager\.com|hm\.baidu\.com|clarity\.ms/.test(req.url))).toEqual([]);
});
