(function() {
    const container = document.getElementById('tool-md5');
    if (!container) return;

    const lang = container.getAttribute('data-lang') || 'zh-cn';
    
    const i18n = {
        'zh-cn': {
            labelInput: '输入内容',
            labelOutput: 'MD5 哈希值',
            placeholderInput: '在此输入需要计算摘要的文本...',
            btnHash: '生成 (Generate)',
            btnClear: '清空内容',
            copyBtn: '复制结果',
            copied: '已复制',
            copyFailed: '复制失败，请手动复制',
            required: '请输入需要处理的内容',
            generated: 'MD5 已生成',
            caseLabel: '输出格式',
            lineEndings: '换行格式',
            caseLower: '小写',
            caseUpper: '大写'
        },
        'en': {
            labelInput: 'Input Content',
            labelOutput: 'MD5 Hash',
            placeholderInput: 'Enter text to hash...',
            btnHash: 'Generate',
            btnClear: 'Clear',
            copyBtn: 'Copy Result',
            copied: 'Copied',
            copyFailed: 'Copy failed; please copy manually',
            required: 'Enter content to process',
            generated: 'MD5 generated',
            caseLabel: 'Output Case',
            lineEndings: 'Line endings',
            caseLower: 'Lowercase',
            caseUpper: 'Uppercase'
        }
    };

    const t = i18n[lang] || i18n['en'];

    // MD5 Implementation (Joseph Myers)
    function md5(string) {
        function rotateLeft(lValue, iShiftBits) {
            return (lValue << iShiftBits) | (lValue >>> (32 - iShiftBits));
        }

        function addUnsigned(lX, lY) {
            var lX4, lY4, lX8, lY8, lResult;
            lX8 = (lX & 0x80000000);
            lY8 = (lY & 0x80000000);
            lX4 = (lX & 0x40000000);
            lY4 = (lY & 0x40000000);
            lResult = (lX & 0x3FFFFFFF) + (lY & 0x3FFFFFFF);
            if (lX4 & lY4) return (lResult ^ 0x80000000 ^ lX8 ^ lY8);
            if (lX4 | lY4) {
                if (lResult & 0x40000000) return (lResult ^ 0xC0000000 ^ lX8 ^ lY8);
                else return (lResult ^ 0x40000000 ^ lX8 ^ lY8);
            } else return (lResult ^ lX8 ^ lY8);
        }

        function F(x, y, z) { return (x & y) | ((~x) & z); }
        function G(x, y, z) { return (x & z) | (y & (~z)); }
        function H(x, y, z) { return (x ^ y ^ z); }
        function I(x, y, z) { return (y ^ (x | (~z))); }

        function FF(a, b, c, d, x, s, ac) {
            a = addUnsigned(a, addUnsigned(addUnsigned(F(b, c, d), x), ac));
            return addUnsigned(rotateLeft(a, s), b);
        }

        function GG(a, b, c, d, x, s, ac) {
            a = addUnsigned(a, addUnsigned(addUnsigned(G(b, c, d), x), ac));
            return addUnsigned(rotateLeft(a, s), b);
        }

        function HH(a, b, c, d, x, s, ac) {
            a = addUnsigned(a, addUnsigned(addUnsigned(H(b, c, d), x), ac));
            return addUnsigned(rotateLeft(a, s), b);
        }

        function II(a, b, c, d, x, s, ac) {
            a = addUnsigned(a, addUnsigned(addUnsigned(I(b, c, d), x), ac));
            return addUnsigned(rotateLeft(a, s), b);
        }

        function convertToWordArray(string) {
            var lWordCount;
            var lMessageLength = string.length;
            var lNumberOfWords_temp1 = lMessageLength + 8;
            var lNumberOfWords_temp2 = (lNumberOfWords_temp1 - (lNumberOfWords_temp1 % 64)) / 64;
            var lNumberOfWords = (lNumberOfWords_temp2 + 1) * 16;
            var lWordArray = Array(lNumberOfWords - 1);
            var lBytePosition = 0;
            var lByteCount = 0;
            while (lByteCount < lMessageLength) {
                lWordCount = (lByteCount - (lByteCount % 4)) / 4;
                lBytePosition = (lByteCount % 4) * 8;
                lWordArray[lWordCount] = (lWordArray[lWordCount] | (string.charCodeAt(lByteCount) << lBytePosition));
                lByteCount++;
            }
            lWordCount = (lByteCount - (lByteCount % 4)) / 4;
            lBytePosition = (lByteCount % 4) * 8;
            lWordArray[lWordCount] = lWordArray[lWordCount] | (0x80 << lBytePosition);
            lWordArray[lNumberOfWords - 2] = lMessageLength << 3;
            lWordArray[lNumberOfWords - 1] = lMessageLength >>> 29;
            return lWordArray;
        }

        function wordToHex(lValue) {
            var WordToHexValue = "", WordToHexValue_temp = "", lByte, lCount;
            for (lCount = 0; lCount <= 3; lCount++) {
                lByte = (lValue >>> (lCount * 8)) & 255;
                WordToHexValue_temp = "0" + lByte.toString(16);
                WordToHexValue = WordToHexValue + WordToHexValue_temp.substr(WordToHexValue_temp.length - 2, 2);
            }
            return WordToHexValue;
        }

        function utf8Encode(string) {
            string = string.replace(/\r\n/g, "\n");
            var utftext = "";
            for (var n = 0; n < string.length; n++) {
                var c = string.charCodeAt(n);
                if (c < 128) {
                    utftext += String.fromCharCode(c);
                } else if ((c > 127) && (c < 2048)) {
                    utftext += String.fromCharCode((c >> 6) | 192);
                    utftext += String.fromCharCode((c & 63) | 128);
                } else {
                    utftext += String.fromCharCode((c >> 12) | 224);
                    utftext += String.fromCharCode(((c >> 6) & 63) | 128);
                    utftext += String.fromCharCode((c & 63) | 128);
                }
            }
            return utftext;
        }

        var x = Array();
        var k, AA, BB, CC, DD, a, b, c, d;
        var S11 = 7, S12 = 12, S13 = 17, S14 = 22;
        var S21 = 5, S22 = 9, S23 = 14, S24 = 20;
        var S31 = 4, S32 = 11, S33 = 16, S34 = 23;
        var S41 = 6, S42 = 10, S43 = 15, S44 = 21;

        string = utf8Encode(string);
        x = convertToWordArray(string);
        a = 0x67452301; b = 0xEFCDAB89; c = 0x98BADCFE; d = 0x10325476;

        for (k = 0; k < x.length; k += 16) {
            AA = a; BB = b; CC = c; DD = d;
            a = FF(a, b, c, d, x[k + 0], S11, 0xD76AA478); d = FF(d, a, b, c, x[k + 1], S12, 0xE8C7B756); c = FF(c, d, a, b, x[k + 2], S13, 0x242070DB); b = FF(b, c, d, a, x[k + 3], S14, 0xC1BDCEEE);
            a = FF(a, b, c, d, x[k + 4], S11, 0xF57C0FAF); d = FF(d, a, b, c, x[k + 5], S12, 0x4787C62A); c = FF(c, d, a, b, x[k + 6], S13, 0xA8304613); b = FF(b, c, d, a, x[k + 7], S14, 0xFD469501);
            a = FF(a, b, c, d, x[k + 8], S11, 0x698098D8); d = FF(d, a, b, c, x[k + 9], S12, 0x8B44F7AF); c = FF(c, d, a, b, x[k + 10], S13, 0xFFFF5BB1); b = FF(b, c, d, a, x[k + 11], S14, 0x895CD7BE);
            a = FF(a, b, c, d, x[k + 12], S11, 0x6B901122); d = FF(d, a, b, c, x[k + 13], S12, 0xFD987193); c = FF(c, d, a, b, x[k + 14], S13, 0xA679438E); b = FF(b, c, d, a, x[k + 15], S14, 0x49B40821);
            a = GG(a, b, c, d, x[k + 1], S21, 0xF61E2562); d = GG(d, a, b, c, x[k + 6], S22, 0xC040B340); c = GG(c, d, a, b, x[k + 11], S23, 0x265E5A51); b = GG(b, c, d, a, x[k + 0], S24, 0xE9B6C7AA);
            a = GG(a, b, c, d, x[k + 5], S21, 0xD62F105D); d = GG(d, a, b, c, x[k + 10], S22, 0x02441453); c = GG(c, d, a, b, x[k + 15], S23, 0xD8A1E681); b = GG(b, c, d, a, x[k + 4], S24, 0xE7D3FBC8);
            a = GG(a, b, c, d, x[k + 9], S21, 0x21E1CDE6); d = GG(d, a, b, c, x[k + 14], S22, 0xC33707D6); c = GG(c, d, a, b, x[k + 3], S23, 0xF4D50D87); b = GG(b, c, d, a, x[k + 8], S24, 0x455A14ED);
            a = GG(a, b, c, d, x[k + 13], S21, 0xA9E3E905); d = GG(d, a, b, c, x[k + 2], S22, 0xFCEFA3F8); c = GG(c, d, a, b, x[k + 7], S23, 0x676F02D9); b = GG(b, c, d, a, x[k + 12], S24, 0x8D2A4C8A);
            a = HH(a, b, c, d, x[k + 5], S31, 0xFFFA3942); d = HH(d, a, b, c, x[k + 8], S32, 0x8771F681); c = HH(c, d, a, b, x[k + 11], S33, 0x6D9D6122); b = HH(b, c, d, a, x[k + 14], S34, 0xFDE5380C);
            a = HH(a, b, c, d, x[k + 1], S31, 0xA4BEEA44); d = HH(d, a, b, c, x[k + 4], S32, 0x4BDECFA9); c = HH(c, d, a, b, x[k + 7], S33, 0xF6BB4B60); b = HH(b, c, d, a, x[k + 10], S34, 0xBEBFBC70);
            a = HH(a, b, c, d, x[k + 13], S31, 0x289B7EC6); d = HH(d, a, b, c, x[k + 0], S32, 0xEAA127FA); c = HH(c, d, a, b, x[k + 3], S33, 0xD4EF3085); b = HH(b, c, d, a, x[k + 6], S34, 0x04881D05);
            a = HH(a, b, c, d, x[k + 9], S31, 0xD9D4D039); d = HH(d, a, b, c, x[k + 12], S32, 0xE6DB99E5); c = HH(c, d, a, b, x[k + 15], S33, 0x1FA27CF8); b = HH(b, c, d, a, x[k + 2], S34, 0xC4AC5665);
            a = II(a, b, c, d, x[k + 0], S41, 0xF4292244); d = II(d, a, b, c, x[k + 7], S42, 0x432AFF97); c = II(c, d, a, b, x[k + 14], S43, 0xAB9423A7); b = II(b, c, d, a, x[k + 5], S44, 0xFC93A039);
            a = II(a, b, c, d, x[k + 12], S41, 0x655B59C3); d = II(d, a, b, c, x[k + 3], S42, 0x8F0CCC92); c = II(c, d, a, b, x[k + 10], S43, 0xFFEFF47D); b = II(b, c, d, a, x[k + 1], S44, 0x85845DD1);
            a = II(a, b, c, d, x[k + 8], S41, 0x6FA87E4F); d = II(d, a, b, c, x[k + 15], S42, 0xFE2CE6E0); c = II(c, d, a, b, x[k + 6], S43, 0xA3014314); b = II(b, c, d, a, x[k + 13], S44, 0x4E0811A1);
            a = II(a, b, c, d, x[k + 4], S41, 0xF7537E82); d = II(d, a, b, c, x[k + 11], S42, 0xBD3AF235); c = II(c, d, a, b, x[k + 2], S43, 0x2AD7D2BB); b = II(b, c, d, a, x[k + 9], S44, 0xEB86D391);
            a = addUnsigned(a, AA); b = addUnsigned(b, BB); c = addUnsigned(c, CC); d = addUnsigned(d, DD);
        }

        var temp = wordToHex(a) + wordToHex(b) + wordToHex(c) + wordToHex(d);
        return temp.toLowerCase();
    }

    container.innerHTML = `
        <style>
            #tool-md5 .tool-container { max-width: 100%; }
            #tool-md5 .input-group { margin-bottom: 1.5rem; }
            #tool-md5 label { font-weight: bold; font-size: 1.8rem; color: var(--card-text-color-main); display: block; margin-bottom: 0.5rem; }
            #tool-md5 textarea {
                width: 100%;
                padding: 1.2rem;
                border: 1px solid var(--border-color);
                border-radius: 8px;
                background: var(--body-background);
                color: var(--card-text-color-main);
                font-family: 'Fira Code', monospace;
                font-size: 1.4rem;
                line-height: 1.6;
                resize: vertical;
                outline: none;
                transition: border-color 0.2s;
            }
            #tool-md5 textarea:focus { border-color: var(--accent-color); }
            #tool-md5 .button-group { display: flex; gap: 1rem; flex-wrap: wrap; align-items: center; margin: 1.5rem 0 2rem 0; }
            #tool-md5 .btn {
                padding: 1rem 2rem;
                border: none;
                border-radius: 6px;
                cursor: pointer;
                font-weight: bold;
                font-size: 1.4rem;
                transition: all 0.2s;
            }
            #tool-md5 .btn-primary { background: var(--accent-color); color: #fff; }
            #tool-md5 .btn-primary:hover { opacity: 0.9; transform: translateY(-1px); }
            #tool-md5 .btn-secondary { background: var(--body-background); border: 1px solid var(--border-color); color: var(--card-text-color-main); }
            #tool-md5 .btn-secondary:hover { border-color: var(--accent-color); color: var(--accent-color); }
            
            #tool-md5 .options-group { display: flex; gap: 1rem; align-items: center; font-size: 1.4rem; color: var(--card-text-color-main); }
            #tool-md5 .options-group label { display: inline; font-size: 1.4rem; margin-right: 0.5rem; font-weight: normal; }
            
            #tool-md5 .result-group { position: relative; margin-top: 2rem; }
            #tool-md5 .btn-copy {
                position: absolute;
                right: 1rem;
                top: 3.5rem;
                padding: 0.4rem 1rem;
                font-size: 1.2rem;
                background: var(--accent-color);
                color: #fff;
                border-radius: 4px;
                border: none;
                cursor: pointer;
            }
        </style>
        <div class="tool-container tool-text-tool" data-output-state="empty">
            <div class="input-group tool-field tool-input-panel">
                <label class="tool-label" for="md5-input">${t.labelInput}</label>
                <textarea id="md5-input" rows="8" placeholder="${t.placeholderInput}"></textarea>
            </div>
            <div class="tool-field">
                <label class="tool-label" for="md5-line-endings">${t.lineEndings}</label>
                <select id="md5-line-endings" class="tool-input">
                    <option value="lf">LF</option>
                    <option value="crlf">CRLF (Windows)</option>
                </select>
            </div>
            <div class="button-group tool-actions tool-action-panel">
                <button type="button" class="btn btn-primary tool-btn tool-btn--primary" id="md5-generate">${t.btnHash}</button>
                <button type="button" class="btn btn-secondary tool-btn tool-btn--secondary" id="md5-clear">${t.btnClear}</button>
                <div class="options-group" role="group" aria-label="${t.caseLabel}">
                    <span>${t.caseLabel}:</span>
                    <input type="radio" id="case-lower" name="md5-case" value="lower" checked>
                    <label for="case-lower">${t.caseLower}</label>
                    <input type="radio" id="case-upper" name="md5-case" value="upper">
                    <label for="case-upper">${t.caseUpper}</label>
                </div>
            </div>
            <div class="tool-status" id="md5-status" role="status" aria-live="polite"></div>
            <div class="input-group result-group tool-field tool-output-panel" id="md5-result-group" hidden aria-hidden="true">
                <label class="tool-label" for="md5-output">${t.labelOutput}</label>
                <textarea id="md5-output" rows="2" readonly></textarea>
                <button type="button" class="btn-copy tool-btn tool-btn--copy" id="md5-copy" aria-label="${t.copyBtn}" disabled>${t.copyBtn}</button>
            </div>
        </div>
    `;

    const input = document.getElementById('md5-input');
    const output = document.getElementById('md5-output');
    const resultGroup = document.getElementById('md5-result-group');
    const btnGenerate = document.getElementById('md5-generate');
    const btnClear = document.getElementById('md5-clear');
    const btnCopy = document.getElementById('md5-copy');
    const lineEndings = document.getElementById('md5-line-endings');
    const caseRadios = document.getElementsByName('md5-case');
    const status = document.getElementById('md5-status');
    const toolLayout = container.querySelector('.tool-text-tool');
    const ui = window.CodeGlimpseToolUi;
    let revision = 0;

    const updateResult = (announce = false) => {
        revision += 1;
        const str = input.value;
        if (!str) {
            output.value = '';
            resultGroup.hidden = true;
            resultGroup.setAttribute('aria-hidden', 'true');
            btnCopy.disabled = true;
            ui.setOutputState(toolLayout, 'empty');
            ui.setStatus(status, announce ? 'error' : '', announce ? t.required : '');
            return;
        }
        // Textarea values use LF, including when CRLF is pasted.
        const hashInput = lineEndings.value === 'crlf' ? str.replace(/\n/g, '\r\n') : str;
        let hash = window.CodeGlimpseMd5.hash(hashInput);
        const isUpper = document.getElementById('case-upper').checked;
        if (isUpper) {
            hash = hash.toUpperCase();
        }
        output.value = hash;
        resultGroup.hidden = false;
        resultGroup.setAttribute('aria-hidden', 'false');
        btnCopy.disabled = false;
        ui.setOutputState(toolLayout, 'ready');
        ui.setStatus(status, announce ? 'success' : '', announce ? t.generated : '');
    };

    btnGenerate.onclick = () => updateResult(true);
    input.oninput = () => updateResult(false);
    lineEndings.onchange = () => updateResult(Boolean(input.value));

    caseRadios.forEach(radio => {
        radio.onchange = () => updateResult(false);
    });

    btnClear.onclick = () => {
        revision += 1;
        input.value = '';
        output.value = '';
        resultGroup.hidden = true;
        resultGroup.setAttribute('aria-hidden', 'true');
        btnCopy.disabled = true;
        ui.setOutputState(toolLayout, 'empty');
        ui.setStatus(status, '', '');
        input.focus();
    };

    btnCopy.onclick = async () => {
        if (btnCopy.disabled || resultGroup.hidden || !output.value) return;
        const token = revision;
        const value = output.value;
        btnCopy.disabled = true;
        const copied = await ui.copy({
            value,
            messages: { empty: t.required, copied: t.copied, copyFailed: t.copyFailed }
        });
        // A late clipboard completion belongs to the old digest, not the
        // current input, line-ending selection, output case or cleared state.
        if (token !== revision) return;
        btnCopy.disabled = false;
        ui.setStatus(status, copied ? 'success' : 'error', copied ? t.copied : t.copyFailed);
    };

    ui.bindShortcut(input, () => updateResult(true));
})();
