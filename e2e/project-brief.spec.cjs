const { expect, test } = require('@playwright/test');

for (const [prefix, link, headline, checklist, contact] of [
    ['', /了解项目合作与需求简报/, '项目合作', '先写下四件事', '查看站内联系方式'],
    ['/en', /See collaboration options and prepare a brief/, 'Work with me', 'Write down four things', 'See contact options'],
]) {
    test(`${headline}: discover and use contact path without JavaScript`, async ({ browser, baseURL }) => {
        const context = await browser.newContext({ baseURL, javaScriptEnabled: false, viewport: { width: 320, height: 640 } });
        try {
            const page = await context.newPage();
            await page.goto(`${prefix}/demos/`);
            await page.getByRole('link', { name: link }).click();
            await expect(page).toHaveURL(new RegExp(`${prefix}/work-with-me/$`));
            await expect(page.getByRole('heading', { name: headline, exact: true })).toBeVisible();
            await expect(page.getByRole('heading', { name: checklist })).toBeVisible();
            await expect(page.locator('[data-project-brief]')).toBeHidden();
            await expect(page.locator('[data-codeglimpse-analytics-config], #codeglimpse-privacy-notice')).toHaveCount(0);
            await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute('href', /\/en\/work-with-me\/$/);
            await expect(page.locator('link[rel="alternate"][hreflang="zh-cn"]')).toHaveAttribute('href', /^https?:\/\/[^/]+\/work-with-me\/$/);
            const directMail = page.getByRole('link', { name: 'libochen@codeglimpse.top', exact: true });
            await expect(directMail).toBeVisible();
            await expect(directMail).toHaveAttribute('href', 'mailto:libochen@codeglimpse.top');
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
            await page.getByRole('link', { name: contact }).click();
            await expect(page).toHaveURL(new RegExp(`${prefix}/links/$`));
            await expect(page.locator('main a[href="mailto:libochen@codeglimpse.top"]').first()).toBeVisible();
            await expect(page.locator('[data-codeglimpse-analytics-config]')).toHaveCount(1);
        } finally {
            await context.close();
        }
    });
}

test('review, edit and clear leave entered text out of URL, storage and network', async ({ page }) => {
    const requests = [];
    const marker = 'SYNTHETIC-BRIEF-COBALT-472';
    await page.route(/googletagmanager\.com|hm\.baidu\.com|clarity\.ms/, (route) => route.abort());
    page.on('request', (request) => requests.push({ url: request.url(), method: request.method(), body: request.postData() }));
    await page.goto('/en/work-with-me/', { waitUntil: 'networkidle' });
    await expect(page.locator('[data-codeglimpse-analytics-config], [data-codeglimpse-analytics-provider]')).toHaveCount(0);
    const box = page.locator('[data-project-brief]');
    await expect(box).toBeVisible();
    await expect(box.locator('form, a')).toHaveCount(0);
    const initialURL = page.url();
    const goal = box.getByLabel('Goal', { exact: true });
    const output = box.getByLabel('Your draft');
    await box.getByLabel('Project type').selectOption({ label: 'Browser utility' });
    await goal.fill(`${marker}\nFollow-up <b>not markup</b>`);
    await goal.press('Enter');
    await expect(output).toBeHidden();
    await box.getByRole('button', { name: 'Preview brief' }).click();
    await expect(output).toHaveValue(new RegExp(`Project type: Browser utility\\nGoal: ${marker}\\n  Follow-up <b>not markup</b>`));
    await expect(box.locator('b')).toHaveCount(0);
    await box.getByLabel('Current process').fill('Compare fake records manually');
    await expect(output).toHaveValue(/Current process: Compare fake records manually/);
    await expect(page).toHaveURL(initialURL);
    const directMail = page.getByRole('link', { name: 'libochen@codeglimpse.top', exact: true });
    await expect(directMail).toHaveAttribute('href', 'mailto:libochen@codeglimpse.top');
    const storage = await page.evaluate(() => JSON.stringify([Object.entries(window.localStorage), Object.entries(window.sessionStorage)]));
    expect(storage).not.toContain(marker);
    expect(requests.filter((r) => r.method !== 'GET' || `${r.url} ${r.body}`.includes(marker) || /googletagmanager\.com|hm\.baidu\.com|clarity\.ms/.test(r.url))).toEqual([]);
    await box.getByRole('button', { name: 'Clear brief' }).click();
    await expect(goal).toHaveValue('');
    await expect(output).toBeHidden();
    await expect(box.getByRole('button', { name: 'Copy brief' })).toBeHidden();
    await expect(box.getByLabel('Project type')).toBeFocused();
    await expect(box.getByRole('status')).toHaveText('Draft cleared.');
});

test('copy is deliberate and a rejected clipboard falls back to selecting plain text', async ({ page }) => {
    await page.addInitScript(() => {
        window.copiedProjectBriefs = [];
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
            writeText: async (value) => {
                if (window.failProjectClipboard) throw new Error('clipboard blocked');
                window.copiedProjectBriefs.push(value);
            },
        } });
    });
    await page.goto('/work-with-me/');
    await page.getByLabel('目标', { exact: true }).fill('测试目标');
    await page.getByRole('button', { name: '预览简报' }).click();
    const output = page.getByLabel('简报草稿');
    const copy = page.getByRole('button', { name: '复制简报' });
    expect(await page.evaluate(() => window.copiedProjectBriefs)).toEqual([]);
    await copy.click();
    expect(await page.evaluate(() => window.copiedProjectBriefs)).toEqual([await output.inputValue()]);
    await expect(page.getByRole('status')).toHaveText('已复制简报，尚未发送。');
    await page.evaluate(() => { window.failProjectClipboard = true; });
    await copy.click();
    await expect(output).toBeFocused();
    await expect(page.getByRole('status')).toContainText('可手动复制');
    expect(await output.evaluate((node) => [node.selectionStart, node.selectionEnd])).toEqual([0, (await output.inputValue()).length]);
});

test('mobile brief controls stay in bounds and the real clipboard works', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.setViewportSize({ width: 320, height: 600 });
    await page.goto('/work-with-me/');
    await page.getByLabel('目标', { exact: true }).fill('小屏幕验证');
    await page.getByRole('button', { name: '预览简报' }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    for (const control of await page.locator('[data-project-brief] :is(button, textarea, select):visible').all()) {
        const box = await control.boundingBox();
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(320);
    }
    await page.getByRole('button', { name: '复制简报' }).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('目标: 小屏幕验证');
});

for (const [path, status] of [
    ['/work-with-me/', /无法访问剪贴板/],
    ['/en/work-with-me/', /Clipboard unavailable/i],
]) {
    test(`late clipboard rejection preserves keyboard focus at ${path}`, async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
                writeText: () => new Promise((_, reject) => {
                    window.rejectBriefWrite = () => reject(new Error('clipboard blocked'));
                }),
            } });
        });
        await page.goto(path);
        const brief = page.locator('[data-project-brief]');
        await brief.locator('textarea[data-brief-field]').first().fill('Synthetic requirement');
        await brief.locator('[data-brief-preview]').click();
        const copy = brief.locator('[data-brief-copy]');
        const clear = brief.locator('[data-brief-clear]');
        await copy.focus();
        await page.keyboard.press('Enter');
        await expect.poll(() => page.evaluate(() => typeof window.rejectBriefWrite)).toBe('function');
        await page.keyboard.press('Tab');
        await expect(clear).toBeFocused();
        await page.evaluate(() => window.rejectBriefWrite());
        await expect(brief.getByRole('status')).toHaveText(status);
        await expect(clear).toBeFocused({ timeout: 1000 });
        await expect(brief.getByRole('status')).not.toHaveText(/The text is selected|已选中文字/);
        await expect(brief.locator('[data-brief-output]')).toHaveValue(/Synthetic requirement/);
    });
}
