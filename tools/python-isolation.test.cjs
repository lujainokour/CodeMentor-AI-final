const { test } = require('node:test');
const assert = require('node:assert/strict');
test('Python sandbox denies application-origin capabilities and restricts runtime network paths', () => {
    const sandbox = require('../src/CodeMentorAI.Mvc/wwwroot/js/python-runner.js');
    const html = sandbox.sandboxDocument('http://localhost:5183/vendor/pyodide/', 'test-channel');
    assert.match(html, /default-src 'none'/);
    assert.match(html, /connect-src http:\/\/localhost:5183\/vendor\/pyodide\//);
    assert.match(html, /worker-src blob:/);
    assert.doesNotMatch(html, /allow-same-origin/);
    assert.match(html, /event.source !== parent/);
    assert.match(html, /frame-ready/);
});
