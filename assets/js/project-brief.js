(function () {
    const box = document.querySelector('[data-project-brief]');
    if (!box) return;

    const fields = [...box.querySelectorAll('[data-brief-field]')];
    const result = box.querySelector('[data-brief-result]');
    const output = box.querySelector('[data-brief-output]');
    const copy = box.querySelector('[data-brief-copy]');
    const status = box.querySelector('[data-brief-status]');
    let revision = 0;

    function render() {
        const lines = fields.map((field) => {
            const value = field.value.trim().replace(/\r\n?|\n/g, '\n  ');
            return `${field.dataset.label}: ${value || '—'}`;
        });
        output.value = [box.dataset.title, '', ...lines].join('\n');
    }

    function onEdit() {
        revision++;
        status.textContent = '';
        if (!result.hidden) render();
    }

    fields.forEach((field) => {
        field.addEventListener('input', onEdit);
        field.addEventListener('change', onEdit);
    });

    box.querySelector('[data-brief-preview]').addEventListener('click', () => {
        revision++;
        render();
        copy.hidden = false;
        result.hidden = false;
        status.textContent = box.dataset.previewMessage;
    });

    copy.addEventListener('click', async () => {
        const attempt = ++revision;
        const focusAtStart = document.activeElement;
        render();
        try {
            await navigator.clipboard.writeText(output.value);
            if (revision === attempt) status.textContent = box.dataset.copyMessage;
        } catch {
            if (revision !== attempt) return;
            if (document.activeElement !== focusAtStart) {
                status.textContent = box.dataset.copyFailedUnselected;
                return;
            }
            status.textContent = box.dataset.copyFailed;
            output.focus();
            output.select();
        }
    });

    box.querySelector('[data-brief-clear]').addEventListener('click', () => {
        revision++;
        fields.forEach((field) => {
            if (field.tagName === 'SELECT') field.selectedIndex = 0;
            else field.value = '';
        });
        output.value = '';
        result.hidden = true;
        copy.hidden = true;
        status.textContent = box.dataset.clearMessage;
        fields[0].focus();
    });

    box.hidden = false;
})();
