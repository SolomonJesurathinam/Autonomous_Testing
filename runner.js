const fs = require('fs');
const path = require('path');
const { parseAgentSpecFile } = require('./src/core/SpecParser.js');
const { generateHtmlTraceReport } = require('./src/utils/ReportHtml.js');

/**
 * Replaces {{variable}} placeholders recursively across strings, arrays, and objects.
 */
function injectData(obj, testData = {}) {
    if (obj === null || obj === undefined) return obj;
    if (typeof obj === 'string') {
        return obj.replace(/\{\{(.*?)\}\}/g, (match, key) => {
            const k = key.trim();
            return Object.prototype.hasOwnProperty.call(testData, k) ? String(testData[k]) : match;
        });
    }
    if (Array.isArray(obj)) {
        return obj.map((item) => injectData(item, testData));
    }
    if (typeof obj === 'object') {
        const out = {};
        for (const [k, v] of Object.entries(obj)) {
            out[k] = injectData(v, testData);
        }
        return out;
    }
    return obj;
}

function loadTestData(rootDir = __dirname) {
    const candidates = [
        path.join(rootDir, 'data', 'test_data.json'),
        path.join(rootDir, 'storage', 'test_data.json'),
    ];
    let merged = {};
    for (const file of candidates) {
        if (fs.existsSync(file)) {
            try {
                const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
                if (parsed && typeof parsed === 'object') {
                    merged = { ...merged, ...parsed };
                }
            } catch {
                // Ignore empty/malformed optional data file
            }
        }
    }
    return merged;
}

function listAvailableScenarios(rootDir = __dirname) {
    const scenarios = [];
    const testsDir = path.join(rootDir, 'tests');
    if (fs.existsSync(testsDir)) {
        for (const f of fs.readdirSync(testsDir)) {
            if (f.endsWith('.json')) scenarios.push(f.replace(/\.json$/, ''));
        }
    }
    const specsDir = path.join(rootDir, 'tests', 'specs');
    if (fs.existsSync(specsDir)) {
        for (const f of fs.readdirSync(specsDir)) {
            if (f.endsWith('.agent.md')) scenarios.push(`specs/${f}`);
        }
    }
    return scenarios;
}

async function runScenario() {
    const arg = process.argv[2];
    const scenarios = listAvailableScenarios(__dirname);

    if (arg === '--list' || arg === '-l') {
        console.log('Available scenarios:', scenarios.length ? scenarios.join(', ') : '(none)');
        process.exit(0);
    }

    const testName = arg || scenarios[0];
    if (!testName) {
        console.error('\x1b[31m[RUNNER] No scenario JSON files found in tests/\x1b[0m');
        process.exit(1);
    }

    const isMdSpec = testName.endsWith('.agent.md');
    const testFile = isMdSpec ? testName : (testName.endsWith('.json') ? testName : `${testName}.json`);
    const workflowPath = path.isAbsolute(testFile) ? testFile : path.join(__dirname, 'tests', testFile);

    if (!fs.existsSync(workflowPath)) {
        console.error(`\x1b[31m[RUNNER] Test not found: ${workflowPath}\x1b[0m`);
        if (scenarios.length) console.error(`Available scenarios: ${scenarios.join(', ')}`);
        process.exit(1);
    }

    const MCPBridge = require('./src/core/MCPBridge.js');
    const council = require('./src/core/Council.js');

    let rawWorkflow;
    let specData = {};
    if (isMdSpec) {
        const parsedSpec = parseAgentSpecFile(workflowPath);
        rawWorkflow = parsedSpec.steps;
        specData = parsedSpec.data || {};
    } else {
        rawWorkflow = JSON.parse(fs.readFileSync(workflowPath, 'utf8'));
    }
    const testData = { ...loadTestData(__dirname), ...specData };
    const workflow = injectData(rawWorkflow, testData);

    console.log(`\x1b[34m\n--- Replaying Scenario: ${testName} (${workflow.length} steps) ---\x1b[0m`);

    const bridge = new MCPBridge();
    await bridge.initialize();

    const report = {
        scenario: testName,
        startedAt: new Date().toISOString(),
        status: 'passed',
        steps: [],
    };

    let exitCode = 0;

    try {
        for (const [index, step] of workflow.entries()) {
            const objective = step.intent || step.objective || `${step.action || 'step'} ${step.url || ''}`.trim();
            console.log(`\n\x1b[1m[Step ${index + 1}/${workflow.length}] ${objective}\x1b[0m`);
            const t0 = Date.now();

            const dom = await bridge.getInteractiveElements();
            const result = await council.plan(objective, bridge, dom);
            const durationMs = Date.now() - t0;

            report.steps.push({
                index: index + 1,
                objective,
                status: result.status,
                durationMs,
                error: result.error || null,
            });

            if (result.status !== 'success') {
                throw new Error(`Failed at step ${index + 1}: ${result.error}`);
            }
        }
        console.log('\x1b[32m\n--- Execution Successful ---\x1b[0m');
    } catch (err) {
        report.status = 'failed';
        report.error = err.message;
        exitCode = 1;
        console.error(`\x1b[31m\n[FATAL] ${err.message}\x1b[0m`);
    } finally {
        report.finishedAt = new Date().toISOString();
        const reportsDir = path.join(__dirname, 'reports');
        fs.mkdirSync(reportsDir, { recursive: true });
        const safeName = testName.replace(/\.json$/, '').replace(/[^a-zA-Z0-9_-]/g, '_');
        const reportPath = path.join(reportsDir, `${safeName}-report.json`);
        const htmlPath = path.join(reportsDir, `${safeName}-report.html`);
        fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8');
        generateHtmlTraceReport(report, htmlPath);
        console.log(`[RUNNER] Saved execution reports:\n  JSON: ${reportPath}\n  HTML: ${htmlPath}`);
        process.exit(exitCode);
    }
}

module.exports = { injectData, loadTestData, listAvailableScenarios };

if (require.main === module) {
    runScenario();
}
