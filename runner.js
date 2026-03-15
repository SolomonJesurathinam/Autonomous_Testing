const fs = require('fs');
const path = require('path');
const readline = require('readline');
const MCPBridge = require('./src/core/MCPBridge.js');
const council = require('./src/core/Council.js');

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

async function runScenario() {
    const testName = process.argv[2] || 'OrangeHRM';
    const testFile = testName.endsWith('.json') ? testName : `${testName}.json`;
    const workflowPath = path.join(__dirname, 'tests', testFile);
    
    if (!fs.existsSync(workflowPath)) {
        console.error(`\x1b[31m[RUNNER] Test not found: ${workflowPath}\x1b[0m`);
        process.exit(1);
    }

    const workflow = JSON.parse(fs.readFileSync(workflowPath, 'utf8'));
    
    // Load data from storage/
    let testData = {};
    const dataPath = path.join(__dirname, 'storage', 'test_data.json');
    if (fs.existsSync(dataPath)) {
        testData = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
    }

    console.log(`\x1b[34m\n--- Replaying Scenario: ${testName} (${workflow.length} steps) ---\x1b[0m`);

    const bridge = new MCPBridge();
    await bridge.initialize();

    const injectData = (obj) => {
        if (!obj) return null;
        const str = JSON.stringify(obj);
        return JSON.parse(str.replace(/\{\{(.*?)\}\}/g, (match, key) => testData[key.trim()] || match));
    };

    try {
        for (const [index, step] of workflow.entries()) {
            console.log(`\n\x1b[1m[Step ${index + 1}/${workflow.length}] ${step.intent || step.objective}\x1b[0m`);
            
            // Replaying means using the Council to ensure selectors are still valid
            const dom = await bridge.getInteractiveElements();
            const result = await council.plan(step.intent || step.objective, bridge, dom);
            
            if (result.status !== "success") {
                throw new Error(`Failed at step ${index + 1}: ${result.error}`);
            }
        }
        console.log("\x1b[32m\n--- Execution Successful ---\x1b[0m");
    } catch (err) {
        console.error(`\x1b[31m\n[FATAL] ${err.message}\x1b[0m`);
    } finally {
        rl.close();
        process.exit(0);
    }
}

runScenario();
