const { expect, test } = require('@playwright/test');
const fs = require('node:fs/promises');

for (const [path, compareName, statusText] of [
    ['/en/tools/diff/', 'Compare', 'Run Compare again'],
    ['/tools/diff/', '开始对比', '请重新对比'],
]) {
    test(`${path} edits invalidate the old report before copying or saving a new one`, async ({ page, context, baseURL }) => {
        await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(baseURL).origin });
        await page.goto(path);
        const compare = page.getByRole('button', { name: compareName, exact: true });
        const left = page.locator('#diff-left');
        const right = page.locator('#diff-right');
        const panel = page.locator('#diff-output-panel');
        const status = page.locator('#diff-status');

        await left.fill('fixed fixture\noriginal edit');
        await right.fill('fixed fixture\nprevious result');
        await compare.click();
        await expect(panel).toBeVisible();
        await page.locator('#diff-copy').click();
        expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('+ previous result');

        await right.fill('fixed fixture\nupdated report');
        await expect(panel).toBeHidden({ timeout: 1500 });
        await expect(status).toContainText(statusText);
        await expect(page.locator('#diff-output')).toBeEmpty();
        // Stale report text must be gone even if a previously queued action fires.
        await page.evaluate(() => navigator.clipboard.writeText('clipboard sentinel'));
        await page.locator('#diff-copy').evaluate(button => button.click());
        expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('clipboard sentinel');

        await compare.click();
        await expect(panel).toBeVisible();
        await expect(panel).not.toContainText('previous result');
        const [download] = await Promise.all([
            page.waitForEvent('download'),
            page.locator('#diff-download').click(),
        ]);
        const fresh = await fs.readFile(await download.path(), 'utf8');
        expect(fresh).toContain('+ updated report');
        expect(fresh).not.toContain('previous result');

        await page.locator('#diff-ignore-case').check();
        await expect(panel).toBeHidden();
        await left.fill('');
        await compare.click();
        await expect(panel).toBeHidden();
        await expect(page.locator('#diff-output')).toBeEmpty();
    });
}

test('the report disappears when comparison settings change without altering either input', async ({ page }) => {
    await page.goto('/en/tools/diff/');
    const left = page.locator('#diff-left');
    const right = page.locator('#diff-right');
    const compare = page.getByRole('button', { name: 'Compare', exact: true });
    await left.fill('FLAG =  true');
    await right.fill('flag = true');
    await compare.click();
    await expect(page.locator('#diff-summary')).toContainText('Added: 1');

    await page.locator('#diff-ignore-space').check();
    await expect(page.locator('#diff-output-panel')).toBeHidden({ timeout: 1500 });
    await page.locator('#diff-ignore-case').check();
    await expect(left).toHaveValue('FLAG =  true');
    await expect(right).toHaveValue('flag = true');
    await compare.click();
    await expect(page.locator('#diff-summary')).toContainText('Added: 0');
});
