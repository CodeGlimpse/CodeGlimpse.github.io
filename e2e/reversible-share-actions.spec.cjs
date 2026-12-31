const { test, expect } = require('@playwright/test');
const share = require('../assets/js/tools/share.js');
const converters = [
    { id: 'base64', input: '5L2g5aW9', decoded: '你好' },
    { id: 'html', input: '&lt;b&gt;Tom &amp; 世界&lt;/b&gt;', decoded: '<b>Tom & 世界</b>', option: 'html-non-ascii' },
    { id: 'url', input: 'a+b%2Fc', decoded: 'a b/c', option: 'url-form-mode' },
];

test.use({ serviceWorkers: 'block' });
test.beforeEach(async ({ context }) => {
    await context.route(/^https:\/\//i, route => route.abort());
});
async function open(page, path) {
    await page.goto(path);
    const dismiss = page.locator('[data-privacy-dismiss]');
    if (await dismiss.isVisible()) await dismiss.click();
}
async function copyLink(page) {
    await page.evaluate(() => {
        window.lastShareLink = null;
        window.CodeGlimpseClipboard.copy = async text => { window.lastShareLink = text; return true; };
    });
    await page.locator('[data-share-copy]').click();
    await expect.poll(() => page.evaluate(() => window.lastShareLink)).toMatch(/^http:\/\/.*#cgshare=/);
    return page.evaluate(() => window.lastShareLink);
}
async function snapshot(page) {
    const event = page.waitForEvent('download');
    await page.locator('[data-share-export]').click();
    const item = await event;
    const stream = await item.createReadStream();
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
async function enter(page, tool) {
    await page.locator('#' + tool.id + '-input').fill(tool.input);
    if (tool.option) await page.locator('#' + tool.option).check();
}
function stateFor(tool, input, action) {
    return {
        version: 1,
        tool: tool.id,
        language: 'en',
        ...(action === undefined ? {} : { action }),
        fields: [{ id: tool.id + '-input', value: input }],
    };
}

for (const language of ['zh-cn', 'en']) {
    const prefix = language === 'en' ? '/en' : '';
    for (const tool of converters) {
        const url = prefix + '/tools/' + tool.id + '/';
        const input = '#' + tool.id + '-input';
        const output = '#' + tool.id + '-output';
        test(`${tool.id} share restores actual decode and encode operations in ${language}`, async ({ page, context }) => {
            await open(page, url);
            await enter(page, tool);
            await page.locator('#' + tool.id + '-decode').click();
            await expect(page.locator(output)).toHaveValue(tool.decoded);
            const link = await copyLink(page);
            const recipient = await context.newPage();
            await open(recipient, link);
            await expect(recipient.locator(input)).toHaveValue(tool.input);
            if (tool.option) await expect(recipient.locator('#' + tool.option)).toBeChecked();
            await expect(recipient.locator(output)).toHaveValue(tool.decoded);
            const decodedState = share.parseShareHash(new URL(link).hash);
            expect(decodedState.action).toBe('decode');
            expect(decodedState.fields.map(field => field.id)).not.toContain(tool.id + '-output');
            expect((await snapshot(page)).action).toBe('decode');

            await page.locator('#' + tool.id + '-encode').click();
            const encoded = await page.locator(output).inputValue();
            expect(encoded).not.toBe(tool.decoded);
            const encodeLink = await copyLink(page);
            expect(share.parseShareHash(new URL(encodeLink).hash).action).toBe('encode');
            expect((await snapshot(page)).action).toBe('encode');
            await open(recipient, encodeLink);
            await expect(recipient.locator(output)).toHaveValue(encoded);
            await recipient.close();
        });
        test(`${tool.id} edited input shares a draft, not the old conversion in ${language}`, async ({ page, context }) => {
            await open(page, url);
            await enter(page, tool);
            await page.locator('#' + tool.id + '-decode').click();
            await expect(page.locator(output)).toHaveValue(tool.decoded);
            await page.locator(input).fill('draft only');
            const link = await copyLink(page);
            const recipient = await context.newPage();
            await open(recipient, link);
            await expect(recipient.locator(input)).toHaveValue('draft only');
            await expect(recipient.locator(output)).toBeHidden();
            await expect(recipient.locator(output)).toHaveValue('');
            await recipient.waitForTimeout(1100);
            await expect(recipient.locator(output)).toBeHidden();
            expect(share.parseShareHash(new URL(link).hash).action).toBe('none');
            expect((await snapshot(page)).action).toBe('none');
            await recipient.close();
        });
    }
    test(`confirmed whitespace-only encodings restore without inventing a draft in ${language}`, async ({ page, context }) => {
        for (const tool of converters) {
            await open(page, prefix + '/tools/' + tool.id + '/');
            await page.locator('#' + tool.id + '-input').fill(' \t ');
            await page.locator('#' + tool.id + '-encode').click();
            const encoded = await page.locator('#' + tool.id + '-output').inputValue();
            const link = await copyLink(page);
            const recipient = await context.newPage();
            await open(recipient, link);
            await expect(recipient.locator('#' + tool.id + '-input')).toHaveValue(' \t ');
            await expect(recipient.locator('#' + tool.id + '-output')).toBeVisible();
            await expect(recipient.locator('#' + tool.id + '-output')).toHaveValue(encoded);
            expect(share.parseShareHash(new URL(link).hash).action).toBe('encode');
            await recipient.close();
        }
    });
    test(`option changes invalidate the completed conversion for sharing in ${language}`, async ({ page, context }) => {
        for (const tool of converters.filter(item => item.option)) {
            await open(page, prefix + '/tools/' + tool.id + '/');
            await enter(page, tool);
            await page.locator('#' + tool.id + '-decode').click();
            await expect(page.locator('#' + tool.id + '-output')).toHaveValue(tool.decoded);
            await page.locator('#' + tool.option).uncheck();
            const link = await copyLink(page);
            const recipient = await context.newPage();
            await open(recipient, link);
            await expect(recipient.locator('#' + tool.id + '-input')).toHaveValue(tool.input);
            await expect(recipient.locator('#' + tool.option)).not.toBeChecked();
            await expect(recipient.locator('#' + tool.id + '-output')).toBeHidden();
            expect(share.parseShareHash(new URL(link).hash).action).toBe('none');
            await recipient.close();
        }
    });
    test(`legacy links still encode; invalid action is rejected before restoring fields in ${language}`, async ({ page }) => {
        for (const tool of converters) {
            const url = prefix + '/tools/' + tool.id + '/';
            const input = '#' + tool.id + '-input';
            const output = '#' + tool.id + '-output';
            await open(page, url);
            await page.locator(input).fill('a & b');
            await page.locator('#' + tool.id + '-encode').click();
            const encoded = await page.locator(output).inputValue();
            await page.locator(input).fill('temporary');
            await page.evaluate(hash => { location.hash = hash; }, share.buildShareHash(stateFor(tool, 'a & b')));
            await expect(page.locator(input)).toHaveValue('a & b');
            await expect(page.locator(output)).toHaveValue(encoded);
            await page.evaluate(hash => { location.hash = hash; }, share.buildShareHash(stateFor(tool, 'must not restore', 'constructor')));
            await expect(page.locator(input)).toHaveValue('a & b');
            await expect(page.locator(output)).toHaveValue(encoded);
            await expect(page.locator('#codeglimpse-toast')).toContainText(language === 'en' ? 'The share link is invalid or corrupted' : '分享链接无效或已损坏');
        }
    });
}
