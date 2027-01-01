const { test, expect } = require('@playwright/test');
const { TOOL_IDS } = require('../scripts/tool-registry.cjs');

test.use({ serviceWorkers: 'block' });

const storageKey = 'codeglimpse.tool-preferences';
const favorite = (page, id) => page.locator(`[data-tool-id="${id}"] [data-tool-favorite]`);
const visibleCards = page => page.locator('.tool-card:not([hidden])');

test.beforeEach(async ({ context, baseURL }) => {
    const origin = new URL(baseURL).origin;
    await context.route(/^https?:\/\//, route => new URL(route.request().url()).origin === origin
        ? route.continue()
        : route.abort());
});

async function open(page, prefix) {
    await page.goto(prefix + '/tools/');
    const dismiss = page.locator('[data-privacy-dismiss]');
    if (await dismiss.isVisible()) await dismiss.click();
    await expect(page.locator('[data-tool-finder]')).toBeVisible();
}

for (const language of ['zh-cn', 'en']) {
    const prefix = language === 'en' ? '/en' : '';
    for (const failure of ['read-and-write', 'write-only']) {
        test(`keeps current-document favorites consistent with rejected storage (${language}, ${failure})`, async ({ page }) => {
            await page.addInitScript(({ key, failure }) => {
                const get = Storage.prototype.getItem;
                const set = Storage.prototype.setItem;
                if (failure === 'write-only') {
                    set.call(localStorage, key, JSON.stringify({ favorites: ['base64'], recent: [] }));
                }
                Storage.prototype.getItem = function (name) {
                    if (name === key && failure === 'read-and-write') throw new DOMException('Fixture denied read', 'SecurityError');
                    return get.call(this, name);
                };
                Storage.prototype.setItem = function (name, value) {
                    if (name === key) throw new DOMException('Fixture denied write', 'QuotaExceededError');
                    return set.call(this, name, value);
                };
            }, { key: storageKey, failure });

            await open(page, prefix);
            const seedCount = failure === 'write-only' ? 1 : 0;
            await favorite(page, 'json').click();
            await expect(favorite(page, 'json')).toHaveAttribute('aria-pressed', 'true');
            await page.locator('#tool-favorites-only').click();
            await expect(visibleCards(page)).toHaveCount(seedCount + 1);
            await expect(page.locator('[data-tool-id="json"]')).toBeVisible();
            await page.locator('#tool-search').fill('JSON');
            await expect(visibleCards(page)).toHaveCount(1);
            await expect(page.locator('[data-tool-id="json"]')).toBeVisible();
            await page.locator('[data-tool-search-clear]').click();
            await favorite(page, 'json').click();
            await expect(favorite(page, 'json')).toHaveAttribute('aria-pressed', 'false');
            await expect(visibleCards(page)).toHaveCount(seedCount);
            await page.locator('#tool-favorites-only').click();
            await expect(visibleCards(page)).toHaveCount(TOOL_IDS.length);
            await favorite(page, 'xml').click();
            await expect(favorite(page, 'xml')).toHaveAttribute('aria-pressed', 'true');
            await page.locator('#tool-favorites-only').click();
            await expect(visibleCards(page)).toHaveCount(seedCount + 1);
            await expect(page.locator('[data-tool-id="xml"]')).toBeVisible();
        });
    }
}

test('synchronizes favorites and recent tools across bilingual tabs', async ({ context, page }) => {
    const other = await context.newPage();
    await open(page, '');
    await open(other, '/en');
    await other.locator('#tool-favorites-only').click();
    await expect(visibleCards(other)).toHaveCount(0);
    await favorite(page, 'json').click();
    await expect(favorite(other, 'json')).toHaveAttribute('aria-pressed', 'true');
    await expect(visibleCards(other)).toHaveCount(1);
    await expect(page.locator('[data-tool-id="json"]')).toBeVisible();
    await page.locator('[data-tool-id="json"] [data-tool-link]').first().click();
    await expect(other.locator('#tool-recent')).toBeVisible();
    await expect(other.locator('#tool-recent-list')).toContainText('JSON');
    await expect(other.locator('#tool-recent-list a')).toHaveAttribute('href', /\/en\/tools\/json\/$/);
    await page.goto('/tools/');
    await expect(favorite(page, 'json')).toHaveAttribute('aria-pressed', 'true');
    await favorite(other, 'json').click();
    await expect(favorite(page, 'json')).toHaveAttribute('aria-pressed', 'false');
    await expect(visibleCards(other)).toHaveCount(0);
    await favorite(page, 'base64').click();
    await expect(favorite(other, 'base64')).toHaveAttribute('aria-pressed', 'true');
    await page.evaluate(() => localStorage.removeItem('codeglimpse.tool-preferences'));
    await expect(favorite(other, 'base64')).toHaveAttribute('aria-pressed', 'false');
    await expect(visibleCards(other)).toHaveCount(0);
    await expect(other.locator('#tool-recent')).toBeHidden();
});
