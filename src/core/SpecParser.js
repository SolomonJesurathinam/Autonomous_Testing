/**
 * Natural-Language Markdown Agent Spec Parser (*.agent.md)
 *
 * Lets QA engineers write autonomous browser tests in clean Markdown:
 *   # Scenario Title
 *   ## Data
 *   - key: value
 *   ## Steps
 *   1. Navigate to https://example.com
 *   2. Click Login
 *   ## Assertions
 *   - Dashboard heading is visible
 */
const fs = require('fs');

function parseAgentSpec(markdown) {
    const lines = String(markdown || '').split(/\r?\n/);
    const spec = {
        name: 'Untitled Scenario',
        data: {},
        steps: [],
        assertions: [],
    };

    let section = null;

    for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;

        if (line.startsWith('# ') && spec.name === 'Untitled Scenario') {
            spec.name = line.slice(2).trim();
            continue;
        }

        if (line.startsWith('## ')) {
            const heading = line.slice(3).trim().toLowerCase();
            if (heading.includes('data') || heading.includes('var')) section = 'data';
            else if (heading.includes('step') || heading.includes('flow')) section = 'steps';
            else if (heading.includes('assert') || heading.includes('expect') || heading.includes('verify')) section = 'assertions';
            else section = null;
            continue;
        }

        if (section === 'data') {
            const m = line.match(/^[-*]\s*([^:]+):\s*(.+)$/);
            if (m) spec.data[m[1].trim()] = m[2].trim();
        } else if (section === 'steps') {
            const m = line.match(/^(?:\d+[\.\)]|[-*])\s+(.+)$/);
            if (m) {
                const intent = m[1].trim();
                const urlMatch = intent.match(/https?:\/\/[^\s"'<>]+/i);
                const lower = intent.toLowerCase();
                let action = 'browser_action';
                if (urlMatch || lower.startsWith('open ') || lower.startsWith('navigate ') || lower.startsWith('go to ')) {
                    action = 'browser_navigate';
                } else if (lower.startsWith('type ') || lower.startsWith('enter ') || lower.startsWith('fill ')) {
                    action = 'browser_type';
                } else if (lower.startsWith('click ') || lower.startsWith('press ') || lower.startsWith('tap ')) {
                    action = 'browser_click';
                }
                const step = { action, intent };
                if (urlMatch) step.url = urlMatch[0];
                spec.steps.push(step);
            }
        } else if (section === 'assertions') {
            const m = line.match(/^(?:\d+[\.\)]|[-*])\s+(.+)$/);
            if (m) spec.assertions.push(m[1].trim());
        }
    }

    return spec;
}

function parseAgentSpecFile(filePath) {
    return parseAgentSpec(fs.readFileSync(filePath, 'utf8'));
}

module.exports = { parseAgentSpec, parseAgentSpecFile };
