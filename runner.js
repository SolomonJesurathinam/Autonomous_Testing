const fs = require('fs');
const path = require('path');
const readline = require('readline');
const McpAgent = require('./agent');
const ledger = require('./memory/ledger.js');
const atlas = require('./memory/atlas.js');

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

async function runScenario() {
    const testName = process.argv[2] || 'orange_hrm_login';
    const workflowPath = path.join(__dirname, 'tests', `${testName}.json`);
    
    if (!fs.existsSync(workflowPath)) {
        console.error(`No test found at: ${workflowPath}`);
        console.log("Available tests:");
        fs.readdirSync(path.join(__dirname, 'tests')).forEach(file => console.log(` - ${file}`));
        process.exit(1);
    }

    const workflow = JSON.parse(fs.readFileSync(workflowPath, 'utf8'));
    
    let testData = {};
    const dataPath = path.join(__dirname, 'data', 'test_data.json');
    if (fs.existsSync(dataPath)) {
        testData = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
        console.log(`Loaded test data from test_data.json`);
    }

    console.log(`\n--- Replaying Scenario (${workflow.length} steps) ---`);

    const agent = new McpAgent();
    agent.rl = rl; // Give agent access to rl for healing
    await agent.initialize(rl);

    const injectData = (obj) => {
        const str = JSON.stringify(obj);
        return JSON.parse(str.replace(/\{\{(.*?)\}\}/g, (match, key) => testData[key.trim()] || match));
    };

    /**
     * The AI Healing Loop
     */
    async function executeWithHealing(step) {
        const action = step.action || step.type;
        const params = step.params ? injectData(step.params) : null;
        const objective = step.objective || step.condition;
        try {
            // 0. Atlas Resolution (Semantic POM)
            const atlasMatch = await atlas.findAlias(step.alias || objective);
            if (atlasMatch) {
                console.log(`\x1b[36m[ATLAS] Semantic Resolution: "${step.alias || objective}" matched "${atlasMatch.alias}" (${(atlasMatch.score * 100).toFixed(1)}%)\x1b[0m`);
                if (params) params.selector = atlasMatch.selector;
            }

            if (step.type === 'assertion') {
                const result = await agent.callTool(step.decision.tool, step.decision.args, false);
                console.log(`\x1b[36mAssertion [${objective}]: ${result}\x1b[0m`);
            } else if (step.type === 'conditional') {
                console.log(`Condition: ${objective}`);
                await agent.callTool(step.decision.tool, step.decision.args, false);
            } else {
                await agent.callTool(action, params, false);
            }
        } catch (err) {
            console.log(`\n\x1b[31m[FAILURE DETECTED]\x1b[0m: ${err.message}`);
            
            // 1. Try Historical Memory
            if (params && params.selector) {
                const cached = ledger.getFix(params.selector);
                if (cached) {
                    console.log(`\x1b[36m[MEMORY] Memory Hit! Attempting learned fix: ${cached.healedSelector}\x1b[0m`);
                    try {
                        const cachedParams = { ...params, selector: cached.healedSelector };
                        await agent.callTool(action, cachedParams, false);
                        console.log(`\x1b[32m[MEMORY] Successfully healed using historical cache.\x1b[0m`);
                        return;
                    } catch (cacheErr) {
                        console.log(`\x1b[33m[MEMORY] Cached fix failed. Invalidating... ${cacheErr.message}\x1b[0m`);
                        ledger.invalidateFix(params.selector);
                    }
                }
            }

            console.log(`\x1b[33mInitiating AI Healing for Objective: "${objective}"\x1b[0m`);

            // 2. Capture Current State
            const dom = await agent.getInteractiveElements();
            
            // 3. Output Healing Request
            console.log(`\n--- [HEALING REQUEST] ---`);
            console.log(JSON.stringify({
                status: "HEALING_REQUIRED",
                original_objective: objective,
                failed_action: action,
                dom: dom.map(el => ({ tag: el.tag, text: el.text, id: el.id, name: el.name, placeholder: el.placeholder }))
            }, null, 2));

            // 4. Get New Decision
            const decision = await agent.getProxyDecision(objective, { dom: dom });
            
            if (decision.tool) {
                console.log(`\x1b[32mHealing Decision: Executing ${decision.tool} instead.\x1b[0m`);
                await agent.callTool(decision.tool, decision.args, false);
                
                // 5. LEARN: Save to Historical Memory & Global Atlas
                if (params && params.selector && decision.args?.selector) {
                    agent.recordHeal(params.selector, decision.args.selector, decision.tool);
                }
                
                if (step.alias && decision.args?.selector) {
                    atlas.update(step.alias, decision.args.selector);
                }

                console.log(`\x1b[32mStep Healed successfully.\x1b[0m`);
            } else {
                throw new Error("Healing failed: AI provided no corrective action.");
            }
        }
    }

    try {
        for (const [index, step] of workflow.entries()) {
            console.log(`\n[Step ${index + 1}] Processing ${step.action || step.type}...`);
            await executeWithHealing(step);
        }
        console.log("\n--- Scenario Complete ---");
    } catch (err) {
        console.error(`\nFinal Execution Error: ${err.message}`);
    } finally {
        await agent.close();
        rl.close();
        process.exit(0);
    }
}

runScenario();
