(function () {
    const container = document.getElementById('tool-markdown');
    if (!container) return;
    const lang = container.getAttribute('data-lang') || 'en';
    const t = lang === 'zh-cn' ? {
        input: 'Markdown 输入', preview: '预览', placeholder: '# 标题\n\n输入 **Markdown** 内容...',
        example: '示例', clear: '清空', copyHtml: '复制 HTML', download: '下载 HTML',
        required: '请输入 Markdown', complete: '预览已更新', copied: '已复制', copyFailed: '复制失败，请手动复制'
    } : {
        input: 'Markdown input', preview: 'Preview', placeholder: '# Heading\n\nEnter **Markdown** content...',
        example: 'Example', clear: 'Clear', copyHtml: 'Copy HTML', download: 'Download HTML',
        required: 'Enter Markdown', complete: 'Preview updated', copied: 'Copied', copyFailed: 'Copy failed; please copy manually'
    };
    const example = ['# CodeGlimpse', '', 'A **local-first** Markdown preview.', '', '- Safe HTML', '- Code blocks', '', '```js', 'const ready = true;', '```'].join('\n');

    container.innerHTML = [
        '<div class="tool-container tool-text-tool" data-output-state="empty">',
        '<div class="tool-split">',
        '<div class="tool-field"><label class="tool-label" for="markdown-input">' + t.input + '</label><textarea class="tool-input tool-code-input" id="markdown-input" rows="15" spellcheck="false" placeholder="' + t.placeholder + '"></textarea></div>',
        '<div class="tool-field"><span class="tool-label">' + t.preview + '</span><div class="tool-markdown-preview" id="markdown-preview" aria-live="polite"></div></div>',
        '</div>',
        '<div class="tool-actions"><button type="button" class="tool-btn tool-btn--primary" id="markdown-example">' + t.example + '</button><button type="button" class="tool-btn tool-btn--secondary" id="markdown-clear">' + t.clear + '</button><button type="button" class="tool-btn tool-btn--copy" id="markdown-copy" disabled>' + t.copyHtml + '</button><button type="button" class="tool-btn tool-btn--secondary" id="markdown-download" disabled>' + t.download + '</button></div>',
        '<div class="tool-status" id="markdown-status" role="status" aria-live="polite"></div>',
        '</div>'
    ].join('');

    const input = document.getElementById('markdown-input');
    const preview = document.getElementById('markdown-preview');
    const status = document.getElementById('markdown-status');
    const tool = container.querySelector('.tool-container');
    const ui = window.CodeGlimpseToolUi;
    const copyButton = document.getElementById('markdown-copy');
    const downloadButton = document.getElementById('markdown-download');
    let html = '';
    let revision = 0;

    function render() {
        revision += 1;
        copyButton.disabled = true;
        downloadButton.disabled = true;
        if (!input.value.trim()) {
            preview.replaceChildren();
            html = '';
            ui.setOutputState(tool, 'empty');
            ui.setStatus(status, '', '');
            return;
        }
        html = window.CodeGlimpseMarkdown.render(input.value);
        preview.innerHTML = html;
        ui.setOutputState(tool, 'ready');
        copyButton.disabled = !html;
        downloadButton.disabled = !html;
        ui.setStatus(status, 'success', t.complete);
    }

    document.getElementById('markdown-example').addEventListener('click', () => {
        input.value = example;
        render();
    });
    document.getElementById('markdown-clear').addEventListener('click', () => {
        input.value = '';
        render();
        input.focus();
    });
    input.addEventListener('input', render);
    copyButton.addEventListener('click', async () => {
        if (!html || copyButton.disabled) return;
        const token = revision;
        const value = html;
        copyButton.disabled = true;
        const copied = await ui.copy({
            value, messages: { empty: t.required, copied: t.copied, copyFailed: t.copyFailed }
        });
        if (token !== revision) return;
        copyButton.disabled = false;
        ui.setStatus(status, copied ? 'success' : 'error', copied ? t.copied : t.copyFailed);
    });
    downloadButton.addEventListener('click', () => {
        if (html) ui.download('codeglimpse.html', html, 'text/html;charset=utf-8');
    });
})();
