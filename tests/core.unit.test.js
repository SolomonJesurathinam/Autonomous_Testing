const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { injectData, listAvailableScenarios } = require('../runner.js');
const { exportToPlaywrightSpec } = require('../exporter.js');
const { parseAgentSpec, parseAgentSpecFile } = require('../src/core/SpecParser.js');
const { generateHtmlTraceReport } = require('../src/utils/ReportHtml.js');
const JSONUtils = require('../src/utils/JSONUtils.js');

test('injectData replaces {{key}} variables recursively without mutating unknown keys', () => {
    const template = [
        { intent: 'Login as {{username}}', url: '{{baseUrl}}/login', nested: { pass: '{{password}}' } },
        { intent: 'Keep {{unknown}} intact' },
    ];
    const resolved = injectData(template, { username: 'qa_bot', baseUrl: 'https://app.test', password: 'secret' });
    assert.equal(resolved[0].intent, 'Login as qa_bot');
    assert.equal(resolved[0].url, 'https://app.test/login');
    assert.equal(resolved[0].nested.pass, 'secret');
    assert.equal(resolved[1].intent, 'Keep {{unknown}} intact');
});

test('exportToPlaywrightSpec emits deterministic Playwright code using step & atlas selectors', () => {
    const steps = [
        { action: 'browser_navigate', url: 'https://www.google.com', intent: 'Open Google', selector: 'a#logo' },
        { action: 'browser_type', intent: 'Search query', text: 'Playwright MCP' },
        { action: 'browser_click', intent: 'Submit search', selector: 'button[type="submit"]' },
    ];
    const atlas = {
        'Search query': { selector: '#APjFqb', actionType: 'browser_type' },
    };
    const code = exportToPlaywrightSpec('GoogleSearch', steps, atlas);
    assert.ok(code.includes("await page.goto('https://www.google.com');"));
    assert.ok(code.includes("await page.locator('#APjFqb').first().fill('Playwright MCP');"));
    assert.ok(code.includes("await page.locator('button[type=\"submit\"]').first().click();"));
});

test('parseAgentSpec compiles plain-English *.agent.md specs into executable steps + data', () => {
    const spec = parseAgentSpecFile(path.join(__dirname, 'specs', 'google-search.agent.md'));
    assert.equal(spec.name, 'Google Search Flow');
    assert.equal(spec.data.query, 'Playwright MCP automation');
    assert.equal(spec.steps.length, 3);
    assert.equal(spec.steps[0].action, 'browser_navigate');
    assert.equal(spec.steps[0].url, 'https://www.google.com');
    assert.equal(spec.steps[1].action, 'browser_type');
    assert.equal(spec.assertions.length, 1);

    const injected = injectData(spec.steps, spec.data);
    assert.equal(injected[1].intent, 'Enter Playwright MCP automation into the search bar');
});

test('generateHtmlTraceReport renders self-contained HTML trace dashboard with healing metrics', () => {
    const html = generateHtmlTraceReport({
        scenario: 'CheckoutFlow',
        status: 'passed',
        startedAt: '2026-12-30T12:00:00Z',
        steps: [
            { index: 1, objective: 'Open checkout', status: 'success', durationMs: 420, healed: false },
            { index: 2, objective: 'Click Pay Now', status: 'success', durationMs: 880, healed: true },
        ],
    });
    assert.ok(html.includes('Prime Council Trace'));
    assert.ok(html.includes('SELF-HEALED'));
    assert.ok(html.includes('Click Pay Now'));
});

test('listAvailableScenarios discovers recorded JSON workflows', () => {
    const scenarios = listAvailableScenarios();
    assert.ok(scenarios.includes('Google'));
});

test('JSONUtils safely parses fenced LLM JSON responses', () => {
    const parsed = JSONUtils.parseLLMResponse('Here is your plan:\n```json\n{"action":"click","selector":"#go"}\n```');
    assert.equal(parsed.action, 'click');
    assert.equal(parsed.selector, '#go');
});
