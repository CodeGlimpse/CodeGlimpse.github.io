const { test, expect } = require('@playwright/test');
const { createHash } = require('node:crypto');
const { TOOL_IDS } = require('../scripts/tool-registry.cjs');

const ANALYTICS_URL = /^https:\/\/(?:www\.googletagmanager\.com|www\.clarity\.ms|hm\.baidu\.com)\//i;

test.beforeEach(async ({ page }) => {
    await page.route(ANALYTICS_URL, (route) => route.fulfill({
        body: '/* analytics provider stubbed during local browser tests */',
        contentType: 'application/javascript',
        status: 200,
    }));
});

test.describe('online tools', () => {
    for (const [path, label] of [['/en/tools/md5/', 'Line endings'], ['/tools/md5/', '换行格式']]) {
        test(`MD5 explicitly selects LF or CRLF for ${path}`, async ({ page, context }) => {
            await context.grantPermissions(['clipboard-read', 'clipboard-write']);
            await page.setViewportSize({ width: 320, height: 720 });
            await page.goto(path);
            const input = page.locator('#md5-input');
            const output = page.locator('#md5-output');
            const mode = page.getByLabel(label, { exact: true });
            const digest = (text) => createHash('md5').update(text, 'utf8').digest('hex');
            await input.fill('甲\r\n😀\r\n');
            await expect(input).toHaveValue('甲\n😀\n');
            await expect(output).toHaveValue(digest('甲\n😀\n'));
            await expect(mode).toHaveValue('lf');
            await mode.selectOption('crlf');
            await expect(output).toHaveValue(digest('甲\r\n😀\r\n'));
            await page.locator('#md5-copy').click();
            expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(digest('甲\r\n😀\r\n'));
            await mode.selectOption('lf');
            await expect(output).toHaveValue(digest('甲\n😀\n'));
        });
    }

    for (const path of ['/tools/md5/', '/en/tools/md5/']) {
        test(`MD5 ignores clipboard completion after clear: ${path}`, async ({ page }) => {
            await page.goto(path);
            const input = page.locator('#md5-input');
            const output = page.locator('#md5-output');
            const copy = page.locator('#md5-copy');
            const status = page.locator('#md5-status');
            await page.evaluate(() => {
                window.CodeGlimpseClipboard.copy = () => new Promise(resolve => {
                    window.finishMd5Copy = resolve;
                });
            });
            await input.fill('previous value');
            await copy.click();
            await expect(copy).toBeDisabled();
            await page.locator('#md5-clear').click();
            await expect(output).toHaveValue('');
            await expect(page.locator('#md5-result-group')).toBeHidden();
            await page.evaluate(async () => {
                window.finishMd5Copy(true);
                await new Promise(resolve => setTimeout(resolve, 0));
            });
            await expect(status).toBeEmpty();
            await expect(copy).toBeDisabled();
        });

        test(`MD5 ignores clipboard failure from a replaced digest: ${path}`, async ({ page }) => {
            await page.goto(path);
            const input = page.locator('#md5-input');
            const output = page.locator('#md5-output');
            const copy = page.locator('#md5-copy');
            const status = page.locator('#md5-status');
            await page.evaluate(() => {
                window.CodeGlimpseClipboard.copy = () => new Promise(resolve => {
                    window.finishMd5Copy = resolve;
                });
            });
            await input.fill('previous value');
            await copy.click();
            await expect(copy).toBeDisabled();
            await input.fill('甲\n😀');
            await page.locator('#md5-line-endings').selectOption('crlf');
            await page.locator('#case-upper').check();
            await page.locator('#md5-generate').click();
            const expected = createHash('md5').update('甲\r\n😀', 'utf8').digest('hex').toUpperCase();
            await expect(output).toHaveValue(expected);
            const currentStatus = await status.textContent();
            expect(currentStatus).not.toBe('');
            await page.evaluate(async () => {
                window.finishMd5Copy(false);
                await new Promise(resolve => setTimeout(resolve, 0));
            });
            await expect(status).toHaveText(currentStatus);
            await expect(output).toHaveValue(expected);
            await expect(copy).toBeEnabled();
        });
    }

    for (const path of ['/tools/html/', '/en/tools/html/']) {
        test(`HTML entity output stays current on ${path}`, async ({ page, context }) => {
            await context.grantPermissions(['clipboard-read', 'clipboard-write']);
            await page.goto(path);
            const input = page.locator('#html-input');
            const output = page.locator('#html-output');
            const copy = page.locator('#html-copy');
            const nonAscii = page.locator('#html-non-ascii');
            await input.fill('甲＆<x>');
            await page.locator('#html-encode').click();
            await expect(output).toHaveValue('甲＆&lt;x&gt;');
            await nonAscii.check();
            await expect(copy).toBeDisabled();
            await expect(output).toHaveValue('');
            await page.locator('#html-encode').click();
            await expect(output).toHaveValue('&#x7532;&#xFF06;&lt;x&gt;');
            await input.fill('&constructor; &amp;');
            await expect(copy).toBeDisabled();
            await expect(output).toHaveValue('');
            await page.locator('#html-decode').click();
            await expect(output).toHaveValue('&constructor; &');
            await copy.click();
            expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('&constructor; &');
        });
    }

    test('exposes Google site verification only on homepages', async ({ page }) => {
        await page.goto('/');
        await expect(page.locator('meta[name="google-site-verification"]')).toHaveAttribute(
            'content',
            'wmOney6zJ-t1ceBP1NkI3tCCzftAbPd8ZIsgm_ltYwY',
        );

        await page.goto('/tools/json/');
        await expect(page.locator('meta[name="google-site-verification"]')).toHaveCount(0);
    });

    test('formats JSON on the Chinese page', async ({ page }) => {
        await page.goto('/tools/json/');

        await expect(page.locator('#tool-json')).toBeVisible();
        await page.locator('#json-input').fill('{"name":"Fernweh","items":[1,true]}');
        await page.locator('[data-action="format"]').click();

        await expect(page.locator('#json-output')).toHaveValue(
            '{\n  "name": "Fernweh",\n  "items": [\n    1,\n    true\n  ]\n}',
        );
        await expect(page.locator('#json-status')).toContainText('JSON 格式有效');
    });

    test('formats JSON on the English page', async ({ page }) => {
        await page.goto('/en/tools/json/');

        await expect(page.locator('#tool-json')).toBeVisible();
        await expect(page.locator('label[for="json-input"]')).toHaveText('Input JSON');
        await page.locator('#json-input').fill('{"enabled":true}');
        await page.locator('[data-action="format"]').click();

        await expect(page.locator('#json-output')).toHaveValue('{\n  "enabled": true\n}');
        await expect(page.locator('#json-status')).toContainText('Valid JSON');
    });

    for (let shard = 0; shard < 4; shard += 1) {
        test(`publishes every registered tool in both languages (shard ${shard + 1}/4)`, async ({ page }) => {
            test.setTimeout(60_000);
            const toolIds = TOOL_IDS.filter((toolId, index) => index % 4 === shard);
            for (const toolId of toolIds) {
            for (const route of [`/tools/${toolId}/`, `/en/tools/${toolId}/`]) {
                await page.goto(route, { waitUntil: 'domcontentloaded' });
                await expect(page.locator(`#tool-${toolId}`)).toBeVisible();
                await expect(page.locator('main')).toBeVisible();
                await expect(page.locator('h1')).toHaveCount(1);
            }
            }
        });
    }

    test('localizes complex tool controls in both languages', async ({ page }) => {
        await page.goto('/tools/csv/');
        await expect(page.getByRole('button', { name: 'CSV 转 JSON' })).toBeVisible();
        await expect(page.getByLabel('输入 CSV')).toBeVisible();

        await page.goto('/en/tools/csv/');
        await expect(page.getByRole('button', { name: 'CSV to JSON' })).toBeVisible();
        await expect(page.getByLabel('Input CSV')).toBeVisible();

        await page.goto('/tools/regex/');
        await expect(page.getByRole('button', { name: '测试并替换' })).toBeVisible();
        await page.goto('/en/tools/regex/');
        await expect(page.getByRole('button', { name: 'Test and Replace' })).toBeVisible();
    });

    test('publishes bilingual tool metadata without unused third-party assets', async ({ page }) => {
        await page.goto('/tools/json/');

        await expect(page).toHaveTitle('JSON 格式化工具 | Fernweh的个人博客');
        await expect(page.locator('h1')).toHaveCount(1);
        await expect(page.locator('h1')).toHaveText('JSON 格式化工具');
        await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'website');
        await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /og-default\.png$/);
        await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', /og-default\.png$/);

        const alternates = await page.locator('link[rel="alternate"][hreflang]').evaluateAll((links) => (
            links.map((link) => link.getAttribute('hreflang')).sort()
        ));
        expect(alternates).toEqual(['en', 'x-default', 'zh-cn']);

        const structuredData = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
        expect(structuredData['@type']).toBe('WebApplication');
        expect(structuredData.inLanguage).toBe('zh-cn');
        expect(structuredData.isAccessibleForFree).toBe(true);

        await expect(page.locator('script[src*="photoswipe" i]')).toHaveCount(0);
        await expect(page.locator('script[src*="vibrant" i]')).toHaveCount(0);
        await expect(page.locator('link[href*="fonts.googleapis.com" i]')).toHaveCount(0);
        await expect(page.locator('script[src*="/js/tools/json."]')).toHaveCount(1);
        await expect(page.locator('.tool-share-panel')).toBeVisible();
    });

    test('discloses analytics and masks tool data without leaking share state', async ({ page }) => {
        const analyticsRequests = [];
        page.on('request', (request) => {
            if (ANALYTICS_URL.test(request.url())) {
                analyticsRequests.push(`${request.url()}\n${request.postData() || ''}`);
            }
        });

        await page.goto('/tools/json/');
        await expect(page.locator('script[data-codeglimpse-analytics-provider]')).toHaveCount(3);
        await expect(page.locator('#codeglimpse-privacy-notice')).toBeVisible();
        await expect(page.locator('#codeglimpse-privacy-notice')).toContainText('Microsoft Clarity');
        await expect(page.locator('#codeglimpse-privacy-notice a')).toHaveAttribute('href', '/privacy/');

        const sentinel = 'PRIVACY_SENTINEL_TOOL_INPUT_123';
        await page.locator('#json-input').fill(sentinel);
        const hash = await page.evaluate(() => window.CodeGlimpseToolShare.buildShareHash(
            window.CodeGlimpseToolShare.collectShareState(document.querySelector('#tool-json')),
        ));
        analyticsRequests.length = 0;

        await page.goto(`/tools/json/${hash}`);
        await expect(page.locator('#json-input')).toHaveValue(sentinel);
        await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('');
        await expect(page.locator('#json-input')).toHaveAttribute('data-clarity-mask', 'true');
        await expect(page.locator('#json-output')).toHaveAttribute('data-clarity-mask', 'true');
        await expect(page.locator('.json-output-wrapper')).toHaveAttribute('data-clarity-mask', 'true');
        await expect(page.locator('.tool-share-panel')).toHaveAttribute('data-clarity-mask', 'true');

        await page.goto('/tools/text/');
        await expect(page.locator('.tool-metrics')).toHaveAttribute('data-clarity-mask', 'true');

        await page.goto('/tools/binary/');
        await expect(page.locator('.result-item')).toHaveCount(5);
        await expect(page.locator('.result-item').first()).toHaveAttribute('data-clarity-mask', 'true');

        const analyticsPayload = analyticsRequests.join('\n');
        expect(analyticsPayload).not.toContain(sentinel);
        expect(analyticsPayload).not.toContain('cgshare');

        await page.goto('/tools/password/');
        await expect(page.locator('#tool-password')).toHaveClass(/clarity-mask/);
        await expect(page.locator('#tool-password')).toHaveAttribute('data-clarity-mask', 'true');

        await page.goto('/en/privacy/');
        await expect(page.locator('#privacy')).toBeVisible();
        await expect(page.locator('section.article-content [data-analytics-optout]')).toBeVisible();
    });

    test('honors analytics opt-out before loading providers on the next page', async ({ page }) => {
        await page.goto('/tools/json/');
        await expect(page.locator('script[data-codeglimpse-analytics-provider]')).toHaveCount(3);

        await Promise.all([
            page.waitForNavigation({ waitUntil: 'domcontentloaded' }),
            page.locator('[data-privacy-optout]').click(),
        ]);
        await expect(page.locator('script[data-codeglimpse-analytics-provider]')).toHaveCount(0);
        await expect.poll(() => page.evaluate(() => window.CodeGlimpseAnalytics?.enabled)).toBe(false);
        await expect.poll(() => page.evaluate(() => localStorage.getItem('codeglimpse:analytics-optout:v1'))).toBe('true');

        await page.goto('/privacy/');
        await Promise.all([
            page.waitForNavigation({ waitUntil: 'domcontentloaded' }),
            page.getByRole('button', { name: '重新启用统计' }).click(),
        ]);
        await expect(page.locator('script[data-codeglimpse-analytics-provider]')).toHaveCount(3);
        await expect.poll(() => page.evaluate(() => window.CodeGlimpseAnalytics?.enabled)).toBe(true);
    });

    test('uses session storage for analytics opt-out when local storage access is blocked', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', {
                get() { throw new DOMException('Storage access denied', 'SecurityError'); },
            });
        });
        await page.goto('/en/tools/json/');
        await expect(page.locator('script[data-codeglimpse-analytics-provider]')).toHaveCount(3);
        await Promise.all([
            page.waitForNavigation({ waitUntil: 'domcontentloaded' }),
            page.locator('[data-privacy-optout]').click(),
        ]);
        await expect(page.locator('script[data-codeglimpse-analytics-provider]')).toHaveCount(0);
        await expect(page.locator('#codeglimpse-privacy-notice')).toBeHidden();
        expect(await page.evaluate(() => sessionStorage.getItem('codeglimpse:analytics-optout:v1'))).toBe('true');
        await page.goto('/en/privacy/');
        await expect(page.locator('script[data-codeglimpse-analytics-provider]')).toHaveCount(0);
        await Promise.all([
            page.waitForNavigation({ waitUntil: 'domcontentloaded' }),
            page.getByRole('button', { name: 'Re-enable analytics' }).click(),
        ]);
        await expect(page.locator('script[data-codeglimpse-analytics-provider]')).toHaveCount(3);
    });

    test('keeps privacy controls usable when both browser storage getters are blocked', async ({ page }) => {
        await page.addInitScript(() => {
            for (const name of ['localStorage', 'sessionStorage']) {
                Object.defineProperty(window, name, {
                    get() { throw new DOMException('Storage access denied', 'SecurityError'); },
                });
            }
        });
        await page.goto('/tools/json/');
        await page.locator('[data-privacy-dismiss]').click();
        await expect(page.locator('#codeglimpse-privacy-notice')).toBeHidden();
        await page.goto('/tools/json/');
        await page.evaluate(() => { window.__privacyNoReload = true; });
        await page.locator('[data-privacy-optout]').click();
        await expect(page.locator('#codeglimpse-privacy-notice')).toBeHidden();
        expect(await page.evaluate(() => ({
            retained: window.__privacyNoReload,
            optedOut: window.__codeglimpseAnalyticsHardOptOut,
            storage: window.CodeGlimpseAnalytics.storageAvailable,
        }))).toEqual({ retained: true, optedOut: true, storage: false });
    });

    test('does not expose the tools as an installable browser app', async ({ page }) => {
        await page.goto('/tools/json/');

        await expect(page.locator('link[rel="manifest"]')).toHaveCount(0);
        await expect(page.locator('script[src*="/js/pwa."]')).toHaveCount(0);
        await expect(page.locator('#codeglimpse-install')).toHaveCount(0);
    });

    test('restores shared JSON input and exports a local snapshot', async ({ page }) => {
        await page.goto('/tools/json/');
        await page.locator('#json-input').fill('{"name":"shared"}');
        const hash = await page.evaluate(() => window.CodeGlimpseToolShare.buildShareHash(
            window.CodeGlimpseToolShare.collectShareState(document.querySelector('#tool-json')),
        ));

        await page.goto(`/tools/json/${hash}`);
        await expect(page.locator('#json-input')).toHaveValue('{"name":"shared"}');
        await expect(page.locator('#json-output')).toHaveValue('{\n  "name": "shared"\n}');
        await expect(page.locator('#codeglimpse-toast')).toContainText('已从分享链接恢复输入');

        const downloadPromise = page.waitForEvent('download');
        await page.locator('[data-share-export]').click();
        const download = await downloadPromise;
        expect(download.suggestedFilename()).toBe('codeglimpse-json-snapshot.json');
        await expect(page.locator('#codeglimpse-toast')).toContainText('快照已下载');
    });

    for (const conversion of [
        { tool: 'csv', input: '[{"name":"Ada","note":"one,two"}]', output: 'name;note\nAda;one,two' },
        { tool: 'yaml', input: '{"value":null,"list":[],"object":{}}', output: 'value: null\nlist: []\nobject: {}\n' },
    ]) {
        test(`restores JSON-to-${conversion.tool.toUpperCase()} direction and exports it`, async ({ page }) => {
            const { tool, input, output } = conversion;
            await page.goto(`/en/tools/${tool}/`);
            await page.locator(`[data-${tool}-mode="json-to-${tool}"]`).click();
            if (tool === 'csv') await page.locator('#csv-delimiter').selectOption('semicolon');
            await page.locator(`#${tool}-input`).fill(input);
            const hash = await page.evaluate((toolId) => window.CodeGlimpseToolShare.buildShareHash(
                window.CodeGlimpseToolShare.collectShareState(document.getElementById(`tool-${toolId}`)),
            ), tool);

            await page.goto(`/en/tools/${tool}/${hash}`);
            await expect(page.locator(`[data-${tool}-mode="json-to-${tool}"]`)).toHaveAttribute('aria-pressed', 'true');
            await expect(page.locator(`#${tool}-output`)).toHaveValue(output);
            if (tool === 'csv') await expect(page.locator('#csv-delimiter')).toHaveValue('semicolon');

            const downloadPromise = page.waitForEvent('download');
            await page.locator('[data-share-export]').click();
            const download = await downloadPromise;
            const stream = await download.createReadStream();
            const chunks = [];
            for await (const chunk of stream) chunks.push(chunk);
            const snapshot = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            expect(snapshot.mode).toBe(`json-to-${tool}`);
            expect(snapshot.fields.find((field) => field.id === `${tool}-input`).value).toBe(input);
            expect(snapshot.fields.find((field) => field.id === `${tool}-output`).value).toBe(output);
        });
    }

    test('restores a legacy CSV link after changing conversion direction', async ({ page }) => {
        await page.goto('/en/tools/csv/');
        await page.locator('[data-csv-mode="json-to-csv"]').click();
        await page.evaluate(() => {
            location.hash = window.CodeGlimpseToolShare.buildShareHash({
                version: 1, tool: 'csv', language: 'en',
                fields: [{ id: 'csv-input', value: 'name\nAda' }],
            });
        });
        await expect(page.locator('[data-csv-mode="csv-to-json"]')).toHaveAttribute('aria-pressed', 'true');
        await expect(page.locator('#csv-output')).toHaveValue('[\n  {\n    "name": "Ada"\n  }\n]');
    });

    test('shows online and offline status feedback', async ({ page, context }) => {
        await page.goto('/tools/json/');
        await expect(page.locator('#codeglimpse-toast')).toBeHidden();
        await context.setOffline(true);
        await expect(page.locator('#codeglimpse-toast')).toHaveAttribute('data-type', 'warning');
        await expect(page.locator('#codeglimpse-toast')).toContainText('当前离线');
        await context.setOffline(false);
        await expect(page.locator('#codeglimpse-toast')).toHaveAttribute('data-type', 'success');
        await expect(page.locator('#codeglimpse-toast')).toContainText('网络已恢复');
    });

    test('protects sensitive sharing and keeps local export available', async ({ page }) => {
        await page.goto('/tools/password/');
        await expect(page.locator('[data-share-native]')).toBeDisabled();
        await expect(page.locator('[data-share-copy]')).toBeDisabled();
        await expect(page.locator('.tool-share-hint--protected')).toContainText('默认禁用分享');
        const downloadPromise = page.waitForEvent('download');
        await page.locator('[data-share-export]').click();
        const download = await downloadPromise;
        expect(download.suggestedFilename()).toBe('codeglimpse-password-snapshot.json');

        await page.goto('/en/tools/jwt/');
        await expect(page.locator('[data-share-native]')).toBeDisabled();
        await expect(page.locator('[data-share-copy]')).toBeDisabled();
        await expect(page.locator('.tool-share-hint--protected')).toContainText('Sharing is disabled');
    });

    test('serves the offline fallback through the service worker', async ({ page, context }) => {
        await page.goto('/tools/json/');
        await page.evaluate(async () => {
            await navigator.serviceWorker.ready;
        });
        await page.reload();
        await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
        await context.setOffline(true);
        await page.goto('/offline-regression-route/', { waitUntil: 'domcontentloaded' });
        await expect(page).toHaveTitle('当前离线 | CodeGlimpse');
        await expect(page.getByRole('heading', { name: '当前处于离线状态' })).toBeVisible();
    });

    test('keeps a successful cached page when the service worker receives HTTP 503', async ({ page, context }) => {
        await page.goto('/tools/json/');
        await page.evaluate(async () => { await navigator.serviceWorker.ready; });
        await page.reload();
        await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
        await expect(page.locator('#json-input')).toBeVisible();
        let failures = 0;
        const unavailable = (route) => {
            failures += 1;
            return route.fulfill({ status: 503, contentType: 'text/html', body: 'UPSTREAM_FAILURE_SENTINEL' });
        };
        await context.route('**/tools/json/', unavailable);
        await page.reload();
        await expect(page.locator('#json-input')).toBeVisible();
        expect(failures).toBeGreaterThan(0);
        await expect(page.locator('body')).not.toContainText('UPSTREAM_FAILURE_SENTINEL');
        await context.unroute('**/tools/json/', unavailable);
        await context.setOffline(true);
        await page.reload();
        await page.locator('#json-input').fill('{"offline":true}');
        await page.locator('[data-action="format"]').click();
        await expect(page.locator('#json-output')).toHaveValue('{\n  "offline": true\n}');
    });

    test('runs the locally bundled YAML parser from cached assets while offline', async ({ page, context }) => {
        await page.goto('/tools/yaml/');
        await page.evaluate(async () => { await navigator.serviceWorker.ready; });
        await page.reload();
        await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
        await expect(page.locator('#yaml-input')).toBeVisible();
        await context.setOffline(true);
        await page.reload();
        await page.locator('#yaml-input').fill('name: Offline\nvalue: null\nitems: []');
        await page.locator('#yaml-convert').click();
        await expect(page.locator('#yaml-output')).toHaveValue('{\n  "name": "Offline",\n  "value": null,\n  "items": []\n}');
    });

    test('refreshes search results from the fixed index URL after a content update', async ({ page, context }) => {
        let title = 'Index revision one';
        await context.route('**/archives/index.json', (route) => route.fulfill({
            contentType: 'application/json',
            body: JSON.stringify([{
                title, content: 'cache-refresh-sentinel', permalink: '/',
                date: '2026-09-06T00:00:00Z', image: '',
            }]),
        }));
        await page.goto('/archives/');
        await page.evaluate(async () => { await navigator.serviceWorker.ready; });
        await page.reload();
        await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
        await page.locator('input[name="keyword"]').fill('cache-refresh-sentinel');
        await expect(page.locator('.search-result--list')).toContainText('Index revision one');
        title = 'Index revision two';
        await page.reload();
        await expect(page.locator('.search-result--list')).toContainText('Index revision two');
        await expect(page.locator('.search-result--list')).not.toContainText('Index revision one');
    });

    test('supports keyboard navigation and exposes theme state', async ({ page }) => {
        await page.goto('/tools/json/');

        const skipLink = page.locator('.skip-link');
        await page.keyboard.press('Tab');
        await expect(skipLink).toBeFocused();
        await expect(skipLink).toBeVisible();
        await skipLink.press('Enter');
        await expect(page.locator('#main-content')).toBeFocused();

        const themeToggle = page.getByRole('button', { name: '暗色模式' });
        const initialState = await themeToggle.getAttribute('aria-pressed');
        expect(['true', 'false']).toContain(initialState);
        await themeToggle.press('Enter');
        await expect(themeToggle).toHaveAttribute('aria-pressed', initialState === 'true' ? 'false' : 'true');

        await expect(page.getByLabel('选择语言')).toBeVisible();
        await expect(page.getByRole('link', { name: '工具', exact: true })).toHaveAttribute('aria-current', 'location');
        await expect(page.locator('svg:not([aria-hidden="true"])')).toHaveCount(0);
    });

    test('encodes and clears Unicode Base64 content', async ({ page }) => {
        await page.goto('/tools/base64/');

        await page.locator('#base64-input').fill('你好, Web');
        await page.locator('#base64-encode').click();
        await expect(page.locator('#base64-output')).toHaveValue('5L2g5aW9LCBXZWI=');

        await page.locator('#base64-clear').click();
        await expect(page.locator('#base64-input')).toHaveValue('');
        await expect(page.locator('#base64-result-group')).toBeHidden();
    });

    test('shows inline Base64 errors without a browser dialog', async ({ page }) => {
        await page.goto('/en/tools/base64/');

        await page.locator('#base64-input').fill('not base64!');
        await page.locator('#base64-decode').click();

        await expect(page.locator('#base64-status')).toContainText('Invalid Base64');
        await expect(page.locator('#base64-result-group')).toBeHidden();
    });

    test('converts binary values and exposes invalid input inline', async ({ page }) => {
        await page.goto('/tools/binary/');

        await page.locator('#binary-input').fill('255');
        await expect(page.locator('#res-2')).toHaveValue('11111111');
        await expect(page.locator('#res-16')).toHaveValue('FF');
        await expect(page.getByRole('button', { name: '复制: 二进制 (2)' })).toBeEnabled();

        await page.locator('#binary-input').fill('12z');
        await expect(page.locator('#binary-status')).toContainText('无效输入');
        await expect(page.getByRole('button', { name: '复制: 二进制 (2)' })).toBeDisabled();
    });

    for (const [route, invalid] of [['/tools/binary/', '无效输入'], ['/en/tools/binary/', 'Invalid Input']]) {
        test(`uses exact custom integer bases without truncation: ${route}`, async ({ page }) => {
            await page.goto(route);
            await page.locator('#source-base').selectOption('custom');
            const source = page.locator('#custom-source-base');
            const target = page.locator('#target-custom-base');
            const input = page.locator('#binary-input');
            const outputs = page.locator('#tool-binary .result-row input');
            const copies = page.locator('#tool-binary .copy-btn');
            async function expectInvalid() {
                await expect(page.locator('#binary-status')).toContainText(invalid);
                for (const output of await outputs.all()) await expect(output).toHaveValue('');
                for (const copy of await copies.all()) await expect(copy).toBeDisabled();
            }
            await source.fill('2');
            await input.fill('10');
            await expect(page.locator('#res-10')).toHaveValue('2');
            await source.fill('2.5');
            await expectInvalid();
            await source.fill('2e1');
            await expect(page.locator('#res-10')).toHaveValue('20');
            await target.fill('2.9');
            await expectInvalid();
            await target.fill('2e1');
            await expect(page.locator('#res-custom')).toHaveValue('10');
            await target.fill('36');
            await expect(page.locator('#res-custom')).toHaveValue('K');
            await target.fill('');
            await expectInvalid();
            await target.fill('2');
            await expect(page.locator('#res-custom')).toHaveValue('10100');
            for (const copy of await copies.all()) await expect(copy).toBeEnabled();
        });
    }

    test('calculates and clears BMI with keyboard-friendly fields', async ({ page }) => {
        await page.goto('/tools/bmi/');

        await page.getByLabel('身高 (cm)').fill('175');
        await page.getByLabel('体重 (kg)').fill('70');
        await page.getByLabel('体重 (kg)').press('Enter');

        await expect(page.locator('#bmi-result')).toContainText('BMI: 22.9');
        await expect(page.locator('#bmi-result')).toContainText('正常');

        await page.locator('#bmi-clear').click();
        await expect(page.locator('#bmi-result')).toBeHidden();
    });

    for (const route of ['/tools/bmi/', '/en/tools/bmi/']) {
        test(`BMI only shows a result and error for current measurements: ${route}`, async ({ page }) => {
            await page.goto(route);
            const height = page.locator('#bmi-height');
            const weight = page.locator('#bmi-weight');
            const result = page.locator('#bmi-result');
            const error = page.locator('#bmi-error');
            const calc = page.locator('#bmi-calc');

            await height.fill('175');
            await weight.fill('70');
            await calc.click();
            await expect(result).toBeVisible();
            await expect(result.locator('.bmi-value')).toHaveText('BMI: 22.9');

            await weight.fill('80');
            await expect(result).toBeHidden();
            await expect(result.locator('.bmi-value')).toBeEmpty();
            await expect(result.locator('.bmi-status')).toBeEmpty();
            await weight.press('Enter');
            await expect(result.locator('.bmi-value')).toHaveText('BMI: 26.1');
            await height.focus();
            await expect(result).toBeVisible();

            await height.fill('200');
            await expect(result).toBeHidden();
            await calc.click();
            await expect(result.locator('.bmi-value')).toHaveText('BMI: 20.0');

            await height.fill('');
            await expect(result).toBeHidden();
            await calc.click();
            await expect(error).not.toBeEmpty();
            await height.fill('165');
            await expect(error).toBeEmpty();
            await expect(result).toBeHidden();
            await calc.click();
            await expect(result.locator('.bmi-value')).toHaveText('BMI: 29.4');
        });
    }

    test('converts and resets colors with validation feedback', async ({ page }) => {
        await page.goto('/en/tools/color/');

        await page.locator('#hex-input').fill('#FF0000');
        await expect(page.locator('#rgb-string')).toHaveValue('rgb(255, 0, 0)');

        await page.locator('#hex-input').fill('#XYZ');
        await expect(page.locator('#color-status')).toContainText('valid 3- or 6-digit HEX');

        await page.locator('#color-reset').click();
        await expect(page.locator('#hex-input')).toHaveValue('#3B82F6');
        await expect(page.locator('#color-status')).toContainText('Default color restored');
    });

    for (const route of ['/tools/color/', '/en/tools/color/']) {
        test(`supports shorthand and blocks stale copies on ${route}`, async ({ page }) => {
            await page.goto(route);
            await page.evaluate(() => {
                window.testCopies = [];
                window.CodeGlimpseClipboard.copy = async (value) => {
                    window.testCopies.push(value);
                    return true;
                };
            });
            const hex = page.locator('#hex-input');
            const hexCopy = page.locator('[data-target="hex-input"]');
            const rgbCopy = page.locator('[data-target="rgb-string"]');
            const hslCopy = page.locator('[data-target="hsl-string"]');
            await hex.fill('');
            await hex.pressSequentially('#0f8');
            await expect(hex).toHaveValue('#0f8');
            await expect(page.locator('#rgb-string')).toHaveValue('rgb(0, 255, 136)');
            await hexCopy.click();
            expect(await page.evaluate(() => window.testCopies)).toEqual(['#00FF88']);
            await hex.press('End');
            await hex.pressSequentially('b');
            await expect(hex).toHaveAttribute('aria-invalid', 'true');
            await expect(page.locator('#rgb-string')).toHaveValue('');
            await expect(page.locator('#hsl-string')).toHaveValue('');
            for (const button of [hexCopy, rgbCopy, hslCopy]) await expect(button).toBeDisabled();
            await hex.pressSequentially('cd');
            await expect(hex).toHaveValue('#0f8bcd');
            await expect(hex).toHaveAttribute('aria-invalid', 'false');
            await expect(page.locator('#rgb-string')).toHaveValue('rgb(15, 139, 205)');
            await rgbCopy.click();
            expect(await page.evaluate(() => window.testCopies)).toEqual(['#00FF88', 'rgb(15, 139, 205)']);

            await page.evaluate(() => {
                window.CodeGlimpseClipboard.copy = () => new Promise(resolve => {
                    window.resolveColorCopy = resolve;
                });
            });
            await hexCopy.click();
            await hex.fill('#xyz');
            await page.evaluate(() => { window.resolveColorCopy(true); });
            for (const button of [hexCopy, rgbCopy, hslCopy]) await expect(button).toBeDisabled();
            await expect(page.locator('#color-status')).toContainText(
                route.startsWith('/en/') ? 'valid 3- or 6-digit HEX' : '3 位或 6 位 HEX',
            );
        });
    }

    test('generates MD5 and SHA hashes', async ({ page }) => {
        await page.goto('/en/tools/md5/');
        await page.getByLabel('Input Content').fill('hello');
        await expect(page.locator('#md5-output')).toHaveValue('5d41402abc4b2a76b9719d911017c592');

        await page.goto('/en/tools/sha/');
        await page.getByLabel('Input Content').fill('hello');
        await expect(page.locator('#sha-output')).toHaveValue(
            '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824',
        );
    });

    test('converts timestamps and reports invalid values inline', async ({ page }) => {
        await page.goto('/tools/time/');

        await page.getByLabel('时间戳 (Timestamp)').fill('0');
        await page.locator('#btn-to-dt').click();
        await expect(page.locator('#time-status')).toContainText('转换完成');

        await page.getByLabel('时间戳 (Timestamp)').fill('invalid');
        await page.locator('#btn-to-dt').click();
        await expect(page.locator('#time-status')).toContainText('无效的输入格式');
    });

    test('converts explicit timestamp units and lets users disambiguate DST', async ({ page }) => {
        await page.goto('/en/tools/time/');
        await page.locator('#converter-timezone').selectOption('UTC');
        await page.locator('#timestamp-unit').selectOption('milliseconds');
        await page.locator('#input-ts').fill('86400000');
        await page.locator('#btn-to-dt').click();
        await expect(page.locator('#input-dt')).toHaveValue('1970-01-02 00:00:00');
        await page.locator('#timestamp-unit').selectOption('microseconds');
        await page.locator('#converter-timezone').selectOption('America/New_York');
        await page.locator('#input-dt').fill('2026-11-01 01:30:00');
        await page.locator('#btn-to-ts').click();
        await expect(page.locator('#input-ts')).toHaveValue('');
        await expect(page.getByRole('button', { name: /Earlier: .*05:30:00 UTC/ })).toBeVisible();
        await page.getByRole('button', { name: /Later: .*06:30:00 UTC/ }).click();
        await expect(page.locator('#input-ts')).toHaveValue('1793514600000000');
        await expect(page.locator('#time-choices')).toBeHidden();
        await page.locator('#input-dt').fill('2026-03-08 02:30:00');
        await page.locator('#btn-to-ts').click();
        await expect(page.locator('#time-status')).toContainText('Invalid input format');
    });

    test('shows the inferred unit and preserves both choices on the Chinese time page', async ({ page }) => {
        await page.goto('/tools/time/');
        await page.locator('#converter-timezone').selectOption('UTC');
        await page.locator('#input-ts').fill('1700000000');
        await page.locator('#btn-to-dt').click();
        await expect(page.locator('#time-status')).toContainText('按 秒 (s) 解释');
        await page.locator('#converter-timezone').selectOption('America/New_York');
        await page.locator('#input-dt').fill('2026-11-01 01:30:00');
        await page.locator('#btn-to-ts').click();
        const choices = page.locator('#time-choices button');
        await expect(choices).toHaveCount(2);
        await page.locator('#input-dt').fill('2026-11-01 01:31:00');
        await expect(page.locator('#time-choices')).toBeHidden();
        await expect(choices).toHaveCount(0);
    });

    test('encodes and decodes URL components in form mode', async ({ page }) => {
        await page.goto('/en/tools/url/');

        await page.locator('#url-input').fill('hello world+code');
        await page.locator('#url-form-mode').check();
        await page.locator('#url-encode').click();
        await expect(page.locator('#url-output')).toHaveValue('hello+world%2Bcode');

        await page.locator('#url-input').fill('hello+world%2Bcode');
        await page.locator('#url-decode').click();
        await expect(page.locator('#url-output')).toHaveValue('hello world+code');
    });

    for (const { route, decodeError } of [
        { route: '/tools/url/', decodeError: '无法解码' },
        { route: '/en/tools/url/', decodeError: 'Unable to decode' },
    ]) {
        test('URL result requires current input and form mode on ' + route, async ({ page, context }) => {
            await context.grantPermissions(['clipboard-read', 'clipboard-write']);
            await page.goto(route);
            const input = page.locator('#url-input');
            const output = page.locator('#url-output');
            const panel = page.locator('#url-output-panel');
            const copy = page.locator('#url-copy');
            const decode = page.locator('#url-decode');
            const encode = page.locator('#url-encode');
            const form = page.locator('#url-form-mode');

            await input.fill('cat+dog');
            await decode.click();
            await expect(output).toHaveValue('cat+dog');
            await form.check();
            await expect(panel).toBeHidden();
            await expect(output).toHaveValue('');
            await decode.click();
            await expect(output).toHaveValue('cat dog');
            await copy.click();
            expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('cat dog');

            await input.fill('%GG');
            await expect(panel).toHaveAttribute('aria-hidden', 'true');
            await expect(output).toHaveValue('');
            await expect(copy).toBeHidden();
            await encode.click();
            await expect(output).toHaveValue('%25GG');

            await decode.click();
            await expect(page.locator('#url-status')).toContainText(decodeError);
            await expect(panel).toBeHidden();
            await expect(output).toHaveValue('');
            expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('cat dog');
        });
    }

    test('decodes JWT content while keeping the signature warning visible', async ({ page }) => {
        await page.goto('/en/tools/jwt/');

        await expect(page.getByText('does not verify the signature')).toBeVisible();
        await page.locator('#jwt-example').click();
        await expect(page.locator('#jwt-header')).toHaveValue(/"alg": "none"/);
        await expect(page.locator('#jwt-payload')).toHaveValue(/"name": "CodeGlimpse"/);
        await expect(page.locator('#jwt-status')).toContainText('signature not verified');
    });

    for (const { path, pending, decoded, expired } of [
        { path: '/tools/jwt/', pending: '尚未生效', decoded: 'JWT 已解析', expired: '已过期' },
        { path: '/en/tools/jwt/', pending: 'not active yet', decoded: 'JWT decoded', expired: 'is expired' },
    ]) {
        test(`JWT viewer uses fractional claim boundaries on ${path}`, async ({ page }) => {
            const start = Date.UTC(2026, 0, 1);
            const time = start / 1000;
            const encode = (value) => Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
            const sample = [encode({ typ: 'JWT' }), encode({ nbf: time + 0.25, exp: time + 0.75 }), ''].join('.');
            await page.clock.setFixedTime(start + 249);
            await page.goto(path);
            await page.locator('#jwt-input').fill(sample);
            const decode = page.locator('#jwt-decode');
            const status = page.locator('#jwt-status');
            await decode.click();
            await expect(status).toContainText(pending);
            await page.clock.setFixedTime(start + 250);
            await decode.click();
            await expect(status).toContainText(decoded);
            await page.clock.setFixedTime(start + 750);
            await decode.click();
            await expect(status).toContainText(expired);
            await expect(status).toContainText(path.startsWith('/en/') ? 'signature not verified' : '签名仍未验证');
        });
    }

    test('generates and validates version 4 UUIDs', async ({ page }) => {
        await page.goto('/tools/uuid/');

        await page.locator('#uuid-count').selectOption('1');
        await page.locator('#uuid-generate').click();
        const generated = await page.locator('#uuid-output').inputValue();
        expect(generated).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);

        await page.locator('#uuid-validate-input').fill(generated);
        await page.locator('#uuid-validate').click();
        await expect(page.locator('#uuid-validation-status')).toContainText('版本 4');
    });

    for (const [route, valid, invalid] of [
        ['/tools/uuid/', '版本 4', 'UUID 格式无效'],
        ['/en/tools/uuid/', 'Version 4', 'Invalid UUID format'],
    ]) {
        test(`clears UUID validation status when the input changes (${route})`, async ({ page }) => {
            await page.route('**/*', (request) => (
                new URL(request.request().url()).hostname === '127.0.0.1'
                    ? request.fallback()
                    : request.abort()
            ));
            await page.goto(route);
            const input = page.locator('#uuid-validate-input');
            const status = page.locator('#uuid-validation-status');
            const uuid = '00000000-0000-4000-8000-000000000000';

            await input.fill(uuid);
            await input.press('Enter');
            await expect(status).toContainText(valid);
            await input.press('Backspace');
            await expect(status).toBeEmpty({ timeout: 1000 });
            await page.locator('#uuid-validate').click();
            await expect(status).toHaveText(invalid);
            await input.fill(uuid);
            await expect(status).toBeEmpty({ timeout: 1000 });
            await page.locator('#uuid-validate').click();
            await expect(status).toContainText(valid);
        });
    }

    test('tests regular expressions in a worker and previews replacement', async ({ page }) => {
        await page.goto('/en/tools/regex/');

        await page.locator('#regex-pattern').fill('(\\w+)=(\\d+)');
        await page.locator('#regex-input').fill('a=1 b=22');
        await page.locator('#regex-replacement').fill('$1:[$2]');
        await page.locator('#regex-run').click();

        await expect(page.locator('#regex-status')).toContainText('2 matches');
        await expect(page.locator('#regex-match-output')).toHaveValue(/#2 @ 4: "b=22"/);
        await expect(page.locator('#regex-replacement-output')).toHaveValue('a:[1] b:[22]');
    });

    for (const route of ['/tools/regex/', '/en/tools/regex/']) {
        test(`invalidates regex results on every input edit: ${route}`, async ({ page }) => {
            await page.goto(route);
            const pattern = page.locator('#regex-pattern');
            const input = page.locator('#regex-input');
            const replacement = page.locator('#regex-replacement');
            const run = page.locator('#regex-run');
            const copy = page.locator('#regex-copy');
            const panel = page.locator('#regex-output');
            const output = page.locator('#regex-replacement-output');
            const matches = page.locator('#regex-match-output');
            await pattern.fill('a');
            await input.fill('aba');
            await replacement.fill('x');
            async function expectInvalidated() {
                await expect(panel).toBeHidden();
                await expect(output).toHaveValue('');
                await expect(matches).toHaveValue('');
                await expect(copy).toBeDisabled();
                await expect(page.locator('#regex-status')).toHaveText('');
            }
            await run.click();
            await expect(output).toHaveValue('xbx');
            await input.fill('aaa');
            await expectInvalidated();
            await run.click();
            await expect(output).toHaveValue('xxx');
            await replacement.fill('y');
            await expectInvalidated();
            await run.click();
            await expect(output).toHaveValue('yyy');
            await pattern.fill('b');
            await expectInvalidated();
            await run.click();
            await expect(output).toHaveValue('aaa');
            await page.locator('[data-regex-flag="i"]').check();
            await expectInvalidated();
            await pattern.fill('[');
            await run.click();
            await expect(page.locator('#regex-status')).toHaveClass(/error/);
            await expect(panel).toBeHidden();
            await expect(copy).toBeDisabled();
        });
    }

    test('drops a completed but delayed regex worker reply after clear or replacement run', async ({ page }) => {
        // Hold actual worker messages at the UI boundary instead of fabricating a result.
        await page.addInitScript(() => {
            window.regexHold = true;
            window.regexReplies = [];
            window.regexTerminations = 0;
            const NativeWorker = window.Worker;
            window.Worker = class extends NativeWorker {
                set onmessage(handler) {
                    super.onmessage = handler && ((event) => {
                        if (window.regexHold) window.regexReplies.push(() => handler.call(this, event));
                        else handler.call(this, event);
                    });
                }
                terminate() {
                    window.regexTerminations += 1;
                    super.terminate();
                }
            };
        });
        await page.goto('/en/tools/regex/');
        const pattern = page.locator('#regex-pattern');
        const input = page.locator('#regex-input');
        const replacement = page.locator('#regex-replacement');
        const run = page.locator('#regex-run');
        const panel = page.locator('#regex-output');
        const output = page.locator('#regex-replacement-output');
        const status = page.locator('#regex-status');
        await pattern.fill('a');
        await input.fill('a');
        await replacement.fill('old');
        await run.click();
        await page.waitForFunction(() => window.regexReplies.length === 1);
        await page.locator('#regex-clear').click();
        await page.evaluate(() => window.regexReplies.shift()());
        await expect(panel).toBeHidden();
        await expect(output).toHaveValue('');
        await expect(status).toHaveText('');
        await expect(run).toBeEnabled();
        await pattern.fill('[');
        await input.fill('a');
        await run.click();
        await page.waitForFunction(() => window.regexReplies.length === 1);
        await pattern.fill('a');
        await replacement.fill('new');
        await expect(run).toBeEnabled();
        await expect.poll(() => page.evaluate(() => window.regexTerminations)).toBeGreaterThanOrEqual(2);
        await page.evaluate(() => { window.regexHold = false; });
        await input.press('Control+Enter');
        await expect(output).toHaveValue('new');
        await page.evaluate(() => window.regexReplies.shift()());
        await expect(output).toHaveValue('new');
        await expect(status).toContainText('Completed with 1 matches');
        await expect(run).toBeEnabled();
        // The original bounded execution remains intact and permits a retry.
        await page.evaluate(() => { window.regexHold = true; });
        await run.click();
        await page.waitForFunction(() => window.regexReplies.length === 1);
        await expect(status).toContainText('Execution exceeded 800 ms');
        await expect(panel).toBeHidden();
        await expect(run).toBeEnabled();
        await page.evaluate(() => { window.regexReplies.shift()(); window.regexHold = false; });
        await run.click();
        await expect(output).toHaveValue('new');
    });

    test('ignores late regex clipboard feedback after the input changes', async ({ page }) => {
        await page.goto('/en/tools/regex/');
        await page.locator('#regex-pattern').fill('a');
        await page.locator('#regex-input').fill('a');
        await page.locator('#regex-replacement').fill('old');
        await page.locator('#regex-run').click();
        await expect(page.locator('#regex-replacement-output')).toHaveValue('old');
        await page.evaluate(() => {
            window.CodeGlimpseClipboard.copy = (value) => new Promise((resolve) => {
                window.regexCopied = value;
                window.regexFinishCopy = resolve;
            });
        });
        await page.locator('#regex-copy').click();
        await page.locator('#regex-input').fill('aa');
        await page.evaluate(() => window.regexFinishCopy(true));
        await expect(page.locator('#regex-status')).toHaveText('');
        await expect(page.locator('#regex-copy')).toBeDisabled();
        await expect(page.locator('#regex-output')).toBeHidden();
        await expect.poll(() => page.evaluate(() => window.regexCopied)).toBe('old');
        await page.locator('#regex-run').click();
        await expect(page.locator('#regex-replacement-output')).toHaveValue('oldold');
        await expect(page.locator('#regex-copy')).toBeEnabled();
        await page.locator('#regex-copy').click();
        await expect.poll(() => page.evaluate(() => window.regexCopied)).toBe('oldold');
        await page.evaluate(() => window.regexFinishCopy(false));
        await expect(page.locator('#regex-status')).toContainText('Copy failed');
        await expect(page.locator('#regex-copy')).toBeEnabled();
        await page.locator('#regex-copy').click();
        await page.evaluate(() => window.regexFinishCopy(true));
        await expect(page.locator('#regex-status')).toHaveText('Copied');
        await expect(page.locator('#regex-copy')).toHaveText('Copied');
        await expect(page.locator('#regex-copy')).toBeEnabled();
    });

    test('analyzes and transforms text', async ({ page }) => {
        await page.goto('/tools/text/');

        await page.locator('#text-input').fill('hello world\n\u4f60\u597d');
        await expect(page.locator('#text-characters')).toHaveText('14');
        await expect(page.locator('#text-lines')).toHaveText('2');
        await expect(page.locator('#text-words')).toHaveText('3');

        await page.getByRole('button', { name: '标题格式' }).click();
        await expect(page.locator('#text-output')).toHaveValue('Hello World\n\u4f60\u597d');
    });

    test('converts quoted CSV rows to JSON', async ({ page }) => {
        await page.goto('/en/tools/csv/');

        await page.locator('#csv-input').fill('name,note\nAlice,"hello, world"');
        await page.locator('#csv-convert').click();
        await expect(page.locator('#csv-output')).toHaveValue(
            '[\n  {\n    "name": "Alice",\n    "note": "hello, world"\n  }\n]',
        );
        await expect(page.locator('#csv-status')).toContainText('Conversion complete');
    });

    for (const route of ['/tools/csv/', '/en/tools/csv/']) {
        test('round-trips explicitly empty CSV records on ' + route, async ({ page }) => {
            await page.goto(route);
            const input = page.locator('#csv-input');
            const output = page.locator('#csv-output');
            const convert = page.locator('#csv-convert');
            await input.fill('name,note\nAda,keep\n\n,\nBo,keep\n');
            await convert.click();
            await expect(output).toBeVisible();
            expect(JSON.parse(await output.inputValue())).toEqual([
                { name: 'Ada', note: 'keep' }, { name: '', note: '' }, { name: 'Bo', note: 'keep' },
            ]);

            await page.locator('#csv-mode-json').click();
            const original = [{ name: '' }, { name: 'Ada' }, { name: '' }];
            await input.fill(JSON.stringify(original));
            await convert.click();
            const csvResult = 'name\n""\nAda\n""';
            await expect(output).toHaveValue(csvResult);

            await page.locator('#csv-mode-csv').click();
            await input.fill(csvResult);
            await convert.click();
            expect(JSON.parse(await output.inputValue())).toEqual(original);
        });
    }

    test('encodes and decodes HTML entities as text', async ({ page }) => {
        await page.goto('/en/tools/html/');

        await page.locator('#html-input').fill('<strong>Tom & Jerry</strong>');
        await page.locator('#html-encode').click();
        await expect(page.locator('#html-output')).toHaveValue('&lt;strong&gt;Tom &amp; Jerry&lt;/strong&gt;');

        await page.locator('#html-input').fill('&lt;strong&gt;safe&lt;/strong&gt;');
        await page.locator('#html-decode').click();
        await expect(page.locator('#html-output')).toHaveValue('<strong>safe</strong>');
    });

    test('generates password batches with the selected secure options', async ({ page }) => {
        await page.goto('/en/tools/password/');

        await page.locator('#password-length-number').fill('24');
        await page.locator('#password-count').selectOption('5');
        await page.locator('#password-generate').click();

        const generated = (await page.locator('#password-output').inputValue()).split('\n');
        expect(generated).toHaveLength(5);
        expect(generated.every((value) => value.length === 24)).toBe(true);
        expect(generated.every((value) => /[a-z]/.test(value) && /[A-Z]/.test(value) && /\d/.test(value))).toBe(true);
        await expect(page.locator('#password-status')).toContainText('generated locally');
    });

    test('localizes tool search and shows its empty state', async ({ page }) => {
        await page.goto('/en/tools/');

        const search = page.getByLabel('Search tools');
        await expect(search).toHaveAttribute('placeholder', 'Search tools...');
        await search.fill('definitely-not-a-tool');
        await expect(page.locator('#tool-search-empty')).toBeVisible();
        await expect(page.locator('#tool-search-empty')).toContainText('No matching tools found');
    });

    test('filters the catalog by category and persists favorites locally', async ({ page }) => {
        await page.goto('/tools/');
        await page.evaluate(() => localStorage.clear());

        await page.locator('#tool-category').selectOption('data');
        await expect(page.locator('.tool-card:not([hidden])')).not.toHaveCount(0);
        await expect(page.locator('.tool-card:not([hidden])[data-category="data"]')).toHaveCount(5);

        await page.locator('[data-tool-id="json"] [data-tool-favorite]').click();
        await expect(page.locator('[data-tool-id="json"] [data-tool-favorite]')).toHaveAttribute('aria-pressed', 'true');
        await page.locator('#tool-favorites-only').click();
        await expect(page.locator('.tool-card:not([hidden])')).toHaveCount(1);
        await expect(page.locator('.tool-card:not([hidden])')).toHaveAttribute('data-tool-id', 'json');

        await page.locator('[data-tool-id="json"] [data-tool-link]').first().click();
        await page.goto('/tools/');
        await expect(page.locator('#tool-recent')).toBeVisible();
        await expect(page.locator('#tool-recent-list')).toContainText('JSON');

        await page.reload();
        await expect(page.locator('[data-tool-id="json"] [data-tool-favorite]')).toHaveAttribute('aria-pressed', 'true');
    });

    test('preserves SQL parameters, quoted spaces, and line comments in the browser', async ({ page }) => {
        await page.goto('/tools/sql/');
        const input = "select 'a  , b' as note from users -- keep newline\nwhere id = ?;";
        await page.locator('#sql-input').fill(input);
        await page.locator('#sql-minify').click();
        await expect(page.locator('#sql-output')).toHaveValue(input);
        await page.locator('#sql-format').click();
        await expect(page.locator('#sql-output')).toHaveValue(/WHERE id = \?;/);
        expect(await page.locator('#sql-output').inputValue()).toContain("'a  , b'");
        await page.locator('#sql-input').fill("SELECT 'unfinished");
        await page.locator('#sql-format').click();
        await expect(page.locator('#sql-output-panel')).toBeHidden();
        await expect(page.locator('#sql-status')).toContainText('Unclosed SQL quote');
    });

    test('preserves YAML mapping fields, nulls, and empty collections in the browser', async ({ page }) => {
        await page.goto('/tools/yaml/');
        await page.locator('#yaml-input').fill('people:\n  - name: Ada\n    age: 36\nempty: []\nvalue: null');
        await page.locator('#yaml-convert').click();
        await expect(page.locator('#yaml-output-panel')).toBeVisible();
        expect(JSON.parse(await page.locator('#yaml-output').inputValue())).toEqual({
            people: [{ name: 'Ada', age: 36 }], empty: [], value: null,
        });
        const original = { value: null, list: [], object: {}, message: 'a  b\nline two' };
        await page.locator('[data-yaml-mode="json-to-yaml"]').click();
        await page.locator('#yaml-input').fill(JSON.stringify(original));
        await page.locator('#yaml-convert').click();
        await expect(page.locator('#yaml-output-panel')).toBeVisible();
        const converted = await page.locator('#yaml-output').inputValue();
        await page.locator('[data-yaml-mode="yaml-to-json"]').click();
        await page.locator('#yaml-input').fill(converted);
        await page.locator('#yaml-convert').click();
        await expect(page.locator('#yaml-output-panel')).toBeVisible();
        expect(JSON.parse(await page.locator('#yaml-output').inputValue())).toEqual(original);
        await page.locator('#yaml-input').fill('key: 1\nkey: 2');
        await page.locator('#yaml-convert').click();
        await expect(page.locator('#yaml-output-panel')).toBeHidden();
        await expect(page.locator('#yaml-status')).toContainText('转换失败');
    });

    test('preserves XML text and CDATA and rejects malformed attributes in the browser', async ({ page }) => {
        await page.goto('/en/tools/xml/');
        const input = '<root label="a  b"><p>Hello <b>world</b> !</p><raw><![CDATA[a  b]]></raw><v xml:space="preserve"> a  <x/> b </v></root>';
        await page.locator('#xml-input').fill(input);
        for (const action of ['#xml-format', '#xml-minify']) {
            await page.locator(action).click();
            await expect(page.locator('#xml-output-panel')).toBeVisible();
            const values = await page.locator('#xml-output').evaluate((output) => {
                const doc = new DOMParser().parseFromString(output.value, 'application/xml');
                return {
                    label: doc.documentElement.getAttribute('label'),
                    text: doc.querySelector('p').textContent,
                    cdata: doc.querySelector('raw').textContent,
                    nodeType: doc.querySelector('raw').firstChild.nodeType,
                    preserved: doc.querySelector('v').textContent,
                };
            });
            expect(values).toEqual({ label: 'a  b', text: 'Hello world !', cdata: 'a  b', nodeType: 4, preserved: ' a   b ' });
        }
        await page.locator('#xml-input').fill('<root id=1/>');
        await page.locator('#xml-validate').click();
        await expect(page.locator('#xml-output-panel')).toBeHidden();
        await expect(page.locator('#xml-status')).toContainText('Invalid XML');
    });

    for (const path of ['/tools/xml/', '/en/tools/xml/']) {
        test(`XML output belongs to the current input: ${path}`, async ({ page }) => {
            await page.goto(path);
            const input = page.locator('#xml-input');
            const output = page.locator('#xml-output');
            const panel = page.locator('#xml-output-panel');
            await input.fill('<root><old/></root>');
            await page.locator('#xml-format').click();
            await expect(panel).toBeVisible();
            await input.fill('<root><new/></root>');
            await expect(panel).toBeHidden();
            await expect(output).toHaveValue('');
            await expect(page.locator('#xml-copy')).toBeDisabled();
            await expect(page.locator('#xml-download')).toBeDisabled();
            await expect(page.locator('#xml-status')).toBeEmpty();
            await page.locator('#xml-validate').click();
            await expect(panel).toBeHidden();
            await expect(page.locator('#xml-status')).toHaveClass(/success/);
            await page.locator('#xml-minify').click();
            await expect(output).toHaveValue('<root><new/></root>');
            const [download] = await Promise.all([
                page.waitForEvent('download'),
                page.locator('#xml-download').click(),
            ]);
            const stream = await download.createReadStream();
            const chunks = [];
            for await (const chunk of stream) chunks.push(chunk);
            expect(Buffer.concat(chunks).toString('utf8')).toBe('<root><new/></root>');
            await page.locator('#xml-validate').click();
            await expect(panel).toBeHidden();
            await expect(output).toHaveValue('');
            await input.fill('');
            await page.locator('#xml-format').click();
            await expect(page.locator('#xml-status')).toHaveClass(/error/);
            await expect(panel).toBeHidden();
        });

        test(`XML late clipboard completion cannot replace current status: ${path}`, async ({ page }) => {
            await page.goto(path);
            await page.evaluate(() => {
                window.CodeGlimpseClipboard.copy = () => new Promise(resolve => {
                    window.finishXmlCopy = resolve;
                });
            });
            await page.locator('#xml-input').fill('<old/>');
            await page.locator('#xml-format').click();
            await page.locator('#xml-copy').click();
            await expect.poll(() => page.evaluate(() => typeof window.finishXmlCopy)).toBe('function');
            await page.locator('#xml-input').fill('<broken>');
            await page.locator('#xml-format').click();
            await expect(page.locator('#xml-status')).toHaveClass(/error/);
            const before = await page.locator('#xml-status').textContent();
            await page.evaluate(async () => {
                window.finishXmlCopy(true);
                await new Promise(resolve => setTimeout(resolve, 50));
            });
            await expect(page.locator('#xml-status')).toHaveText(before);
            await expect(page.locator('#xml-output-panel')).toBeHidden();
        });
    }

    test('runs the first bilingual product expansion tools', async ({ page }) => {
        await page.goto('/tools/diff/');
        await page.locator('#diff-left').fill('one\ntwo');
        await page.locator('#diff-right').fill('one\nthree');
        await page.locator('#diff-compare').click();
        await expect(page.locator('.tool-diff-line--added')).toHaveCount(1);

        await page.goto('/en/tools/xml/');
        await page.locator('#xml-input').fill('<root><item>Text</item></root>');
        await page.locator('#xml-format').click();
        await expect(page.locator('#xml-output')).toHaveValue('<root>\n  <item>Text</item>\n</root>');

        await page.goto('/tools/yaml/');
        await page.locator('#yaml-input').fill('name: CodeGlimpse\nenabled: true');
        await page.locator('#yaml-convert').click();
        await expect(page.locator('#yaml-output')).toHaveValue('{\n  "name": "CodeGlimpse",\n  "enabled": true\n}');

        await page.goto('/en/tools/markdown/');
        await page.locator('#markdown-example').click();
        await expect(page.locator('#markdown-preview')).toContainText('CodeGlimpse');
        await expect(page.locator('#markdown-preview strong')).toContainText('local-first');

        await page.goto('/tools/sql/');
        await page.locator('#sql-input').fill('select id,name from users where active=true;');
        await page.locator('#sql-format').click();
        await expect(page.locator('#sql-output')).toHaveValue(/SELECT id, name/);

        await page.goto('/en/tools/jsonpath/');
        await page.locator('#jsonpath-input').fill('{"users":[{"name":"Alice"},{"name":"Bob"}]}');
        await page.locator('#jsonpath-expression').fill('$.users[*].name');
        await page.locator('#jsonpath-query').click();
        await expect(page.locator('#jsonpath-output')).toHaveValue(/Alice/);
        await expect(page.locator('#jsonpath-output')).toHaveValue(/Bob/);
    });

    test('shows a visible focus indicator on tool cards', async ({ page }) => {
        await page.goto('/tools/');

        const firstCard = page.locator('.tool-card').first();
        await firstCard.focus();
        const focusStyle = await firstCard.evaluate((card) => {
            const style = window.getComputedStyle(card);
            return { outlineStyle: style.outlineStyle, outlineWidth: style.outlineWidth };
        });

        expect(focusStyle.outlineStyle).not.toBe('none');
        expect(Number.parseFloat(focusStyle.outlineWidth)).toBeGreaterThanOrEqual(3);
    });

    test('searches published content', async ({ page }) => {
        await page.goto('/archives/');

        const input = page.locator('input[name="keyword"]');
        await input.fill('OpenClaw');
        await expect(page.locator('.search-result--list')).toContainText('OpenClaw');
        await expect(page).toHaveURL(/keyword=OpenClaw/);
    });

    test('renders untrusted search metadata as text', async ({ page }) => {
        await page.route('**/archives/index.json', async (route) => {
            await route.fulfill({
                contentType: 'application/json',
                body: JSON.stringify([{
                    content: 'OpenClaw content match',
                    date: '2026-08-26T00:00:00Z',
                    image: 'javascript:alert(2)',
                    permalink: 'javascript:alert(3)',
                    title: '<img src=x onerror="window.__searchXss=1">Unsafe title'
                }])
            });
        });
        await page.goto('/archives/');
        await page.locator('input[name="keyword"]').fill('OpenClaw');

        const result = page.locator('.search-result--list article');
        await expect(result.locator('.article-title')).toContainText('<img src=x onerror=');
        await expect(result.locator('.article-title img')).toHaveCount(0);
        await expect(result.locator('.article-image img')).toHaveCount(0);
        await expect(result.locator('a')).toHaveAttribute('href', '#');
        await expect.poll(() => page.evaluate(() => window.__searchXss)).toBeUndefined();
    });

    test('keeps executable Markdown payloads inert', async ({ page }) => {
        await page.goto('/en/tools/markdown/');
        await page.locator('#markdown-input').fill([
            '<img src=x onerror="window.__markdownXss=1">',
            '<svg onload="window.__markdownXss=2"></svg>',
            '[bad](javascript:alert(1))'
        ].join('\n\n'));

        const preview = page.locator('#markdown-preview');
        await expect(preview).toContainText('<img src=x onerror=');
        await expect(preview.locator('img, svg, script, [onerror], [onload]')).toHaveCount(0);
        await expect(preview.locator('a')).toHaveAttribute('href', '#');
        await expect.poll(() => page.evaluate(() => window.__markdownXss)).toBeUndefined();
    });
});

test.describe('mobile tool layout', () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test('keeps JSON controls usable without horizontal overflow', async ({ page }) => {
        await page.goto('/tools/json/');

        const metrics = await page.evaluate(() => {
            const wrapper = document.querySelector('.tool-wrapper').getBoundingClientRect();
            const input = document.querySelector('#json-input').getBoundingClientRect();
            return {
                viewportWidth: window.innerWidth,
                documentWidth: document.documentElement.scrollWidth,
                wrapperWidth: wrapper.width,
                inputWidth: input.width
            };
        });

        expect(metrics.documentWidth).toBeLessThanOrEqual(metrics.viewportWidth);
        expect(metrics.wrapperWidth).toBeGreaterThan(300);
        expect(metrics.inputWidth).toBeGreaterThan(260);
    });

    test('keeps long-form tools within the mobile viewport', async ({ page }) => {
        for (const route of ['/tools/csv/', '/en/tools/regex/', '/tools/password/', '/en/tools/time/']) {
            await page.goto(route);
            const metrics = await page.evaluate(() => {
                const selectors = [
                    '.tool-wrapper',
                    '.tool-wrapper input',
                    '.tool-wrapper textarea',
                    '.tool-wrapper select',
                    '.tool-wrapper .tool-output-panel',
                ];
                const widths = selectors.flatMap((selector) => (
                    [...document.querySelectorAll(selector)].map((element) => element.getBoundingClientRect().right)
                ));
                return {
                    viewportWidth: window.innerWidth,
                    documentWidth: document.documentElement.scrollWidth,
                    maxRight: Math.max(0, ...widths),
                };
            });

            expect(metrics.documentWidth).toBeLessThanOrEqual(metrics.viewportWidth + 1);
            expect(metrics.maxRight).toBeLessThanOrEqual(metrics.viewportWidth + 1);
        }
    });

    test('stacks CSV output and actions without overflow', async ({ page }) => {
        await page.goto('/tools/csv/');
        await page.locator('#csv-input').fill('name,age\nAlice,30');
        await page.locator('#csv-convert').click();
        await expect(page.locator('#csv-output')).toBeVisible();

        const metrics = await page.evaluate(() => ({
            viewportWidth: window.innerWidth,
            documentWidth: document.documentElement.scrollWidth,
            outputRight: document.querySelector('#csv-output').getBoundingClientRect().right,
        }));
        expect(metrics.documentWidth).toBeLessThanOrEqual(metrics.viewportWidth + 1);
        expect(metrics.outputRight).toBeLessThanOrEqual(metrics.viewportWidth + 1);
    });

    test('keeps share actions usable and honors reduced motion', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto('/tools/json/');
        const metrics = await page.evaluate(() => ({
            viewportWidth: window.innerWidth,
            documentWidth: document.documentElement.scrollWidth,
            shareRight: document.querySelector('.tool-share-panel').getBoundingClientRect().right,
            transition: getComputedStyle(document.querySelector('.tool-share-actions .tool-btn')).transitionDuration,
        }));
        expect(metrics.documentWidth).toBeLessThanOrEqual(metrics.viewportWidth + 1);
        expect(metrics.shareRight).toBeLessThanOrEqual(metrics.viewportWidth + 1);
        expect(metrics.transition).toBe('0s');
    });
});
