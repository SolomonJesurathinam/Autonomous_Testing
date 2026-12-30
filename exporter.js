#!/usr/bin/env node
/**
 * Converts AI-recorded Council JSON workflows (+ self-healed Atlas selectors)
 * into deterministic, zero-LLM Playwright .spec.js tests ready for CI/CD.
 *
 * Usage:
 *   node exporter.js Google [--out exported-tests/Google.spec.js]
 */
const fs = require('fs');
const path = require('path');

function escapeJs(str) {
    return String(str || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function resolveSelector(step, atlas = {}) {
    if (step.selector) return step.selector;
    const intent = step.intent || step.objective;
    if (intent && atlas[intent] && atlas[intent].selector) {
        return atlas[intent].selector;
    }
    return null;
}

/**
 * Generates deterministic Playwright test source code from recorded Council steps.
 */
function exportToPlaywrightSpec(scenarioName, steps, atlas = {}) {
    const lines = [
        "const { test, expect } = require('@playwright/test');",
        '',
        `test('${escapeJs(scenarioName)} (exported from Autonomous_Testing)', async ({ page }) => {`,
    ];

    for (let i = 0; i < (steps || []).length; i++) {
        const step = steps[i];
        const action = (step.action || '').toLowerCase();
        const intent = step.intent || step.objective || `Step ${i + 1}`;
        const selector = resolveSelector(step, atlas);

        lines.push(`  // Step ${i + 1}: ${intent}`);

        if (action.includes('navigate') || step.url) {
            lines.push(`  await page.goto('${escapeJs(step.url || 'about:blank')}');`);
            if (selector) {
                lines.push(`  await expect(page.locator('${escapeJs(selector)}').first()).toBeVisible();`);
            }
        } else if (action.includes('type') || action.includes('fill')) {
            const val = step.text ?? step.value ?? '';
            if (selector) {
                lines.push(`  await page.locator('${escapeJs(selector)}').first().fill('${escapeJs(val)}');`);
            } else {
                lines.push(`  // TODO: supply selector for fill('${escapeJs(val)}')`);
            }
        } else if (action.includes('click')) {
            if (selector) {
                lines.push(`  await page.locator('${escapeJs(selector)}').first().click();`);
            } else {
                lines.push(`  // TODO: supply selector for click action`);
            }
        } else if (action.includes('press') && step.key) {
            lines.push(`  await page.keyboard.press('${escapeJs(step.key)}');`);
        } else if (selector) {
            lines.push(`  await expect(page.locator('${escapeJs(selector)}').first()).toBeVisible();`);
        } else {
            lines.push(`  // Unmapped action: ${escapeJs(JSON.stringify(step))}`);
        }
        lines.push('');
    }

    lines.push('});', '');
    return lines.join('\n');
}

function main() {
    const scenarioArg = process.argv[2];
    if (!scenarioArg) {
        console.error('Usage: node exporter.js <ScenarioName> [--out path/to/file.spec.js]');
        process.exit(2);
    }

    const scenarioName = scenarioArg.replace(/\.json$/, '');
    const workflowPath = path.join(__dirname, 'tests', `${scenarioName}.json`);
    if (!fs.existsSync(workflowPath)) {
        console.error(`Scenario not found: ${workflowPath}`);
        process.exit(1);
    }

    const atlasPath = path.join(__dirname, 'storage', 'atlas.json');
    const atlas = fs.existsSync(atlasPath) ? JSON.parse(fs.readFileSync(atlasPath, 'utf8')) : {};
    const steps = JSON.parse(fs.readFileSync(workflowPath, 'utf8'));

    const outIdx = process.argv.indexOf('--out');
    const outPath =
        outIdx !== -1 && process.argv[outIdx + 1]
            ? path.resolve(process.argv[outIdx + 1])
            : path.join(__dirname, 'exported-tests', `${scenarioName}.spec.js`);

    const code = exportToPlaywrightSpec(scenarioName, steps, atlas);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, code, 'utf8');
    console.log(`✅ Exported deterministic Playwright test to: ${outPath}`);
}

module.exports = { exportToPlaywrightSpec, resolveSelector };

if (require.main === module) {
    main();
}
