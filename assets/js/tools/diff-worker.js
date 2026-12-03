const core = require('./diff-core.js');

self.onmessage = event => {
    const { left, right, options } = event.data;
    try {
        self.postMessage({ result: core.compare(left, right, options) });
    } catch (error) {
        self.postMessage({ error: error.message });
    }
};
