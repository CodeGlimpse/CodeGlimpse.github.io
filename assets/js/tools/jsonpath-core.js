(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.CodeGlimpseJsonPath = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    const wildcard = Symbol('wildcard');
    const dotProperty = /^[A-Za-z_$][\w$-]*/;
    const bracketSelector = /^\[\s*(\*|\d+|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*')\s*\]/;

    function parsePath(path) {
        const input = String(path).trim();
        if (!input.startsWith('$')) throw new SyntaxError('JSONPath must start with $');
        const tokens = [];
        let index = 1;
        while (index < input.length) {
            if (input[index] === '.') {
                if (input[index + 1] === '.') throw new SyntaxError('Recursive descent is not supported');
                index += 1;
                const selector = input[index] === '*' ? '*' : input.slice(index).match(dotProperty)?.[0];
                if (!selector) throw new SyntaxError('Invalid dot property');
                tokens.push(selector === '*' ? wildcard : selector);
                index += selector.length;
            } else if (input[index] === '[') {
                const match = input.slice(index).match(bracketSelector);
                if (!match) throw new SyntaxError('Invalid bracket expression');
                const selector = match[1];
                if (selector === '*') tokens.push(wildcard);
                else if (selector[0] === '"') tokens.push(JSON.parse(selector));
                else if (selector[0] === "'") {
                    const escaped = selector.slice(1, -1).replace(/\\[\s\S]|"/g, (part) => {
                        if (part === "\\'") return "'";
                        return part === '"' ? '\\"' : part;
                    });
                    tokens.push(JSON.parse('"' + escaped + '"'));
                } else {
                    const position = Number(selector);
                    if (!Number.isSafeInteger(position)) throw new SyntaxError('Array index is too large');
                    tokens.push(position);
                }
                index += match[0].length;
            } else {
                throw new SyntaxError('Unexpected character: ' + input[index]);
            }
        }
        return tokens;
    }

    function propertyPath(parent, key) {
        return dotProperty.exec(key)?.[0] === key ? parent + '.' + key : parent + '[' + JSON.stringify(key) + ']';
    }

    function query(input, path) {
        const value = typeof input === 'string' ? JSON.parse(input) : input;
        const tokens = parsePath(path);
        let nodes = [{ path: '$', value }];
        for (const token of tokens) {
            const next = [];
            for (const node of nodes) {
                const value = node.value;
                if (!value || typeof value !== 'object') continue;
                if (token === wildcard) {
                    if (Array.isArray(value)) {
                        value.forEach((item, index) => next.push({ path: node.path + '[' + index + ']', value: item }));
                    } else {
                        Object.entries(value).forEach(([key, item]) => next.push({ path: propertyPath(node.path, key), value: item }));
                    }
                } else if (Array.isArray(value) === (typeof token === 'number') && Object.hasOwn(value, token)) {
                    const path = typeof token === 'number' ? node.path + '[' + token + ']' : propertyPath(node.path, token);
                    next.push({ path, value: value[token] });
                }
            }
            nodes = next;
        }
        return nodes;
    }

    return { parsePath, query };
});
