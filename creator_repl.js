const readline = require('readline');
const MCPBridge = require('./src/core/MCPBridge.js');
const council = require('./src/core/Council.js');
const fs = require('fs');
const path = require('path');

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

async function main() {
    console.log("\x1b[34m\n--- AI Agentic Browser Recorder (Council Mode) ---\x1b[0m");
    console.log("Commands: 'open google.com', 'type username', 'click login'");
    
    const testName = await new Promise(r => rl.question("Test Name? ", r)) || "NewTest";
    const bridge = new MCPBridge();
    await bridge.initialize();

    const askStep = () => {
        rl.question("\x1b[35m[INTENT]> \x1b[0m", async (intent) => {
            if (intent.toLowerCase() === 'exit' || intent.toLowerCase() === 'end test') {
                console.log("\x1b[32mTest Saved.\x1b[0m");
                process.exit(0);
            }

            try {
                const dom = await bridge.getInteractiveElements();
                const result = await council.plan(intent, bridge, dom);
                
                if (result.status === "success") {
                    // Record history to tests/
                    const testPath = path.join(__dirname, 'tests', `${testName}.json`);
                    let existing = [];
                    if (fs.existsSync(testPath)) existing = JSON.parse(fs.readFileSync(testPath, 'utf8'));
                    
                    // The Council result contains the history of the single intent
                    existing.push(...result.history);
                    fs.writeFileSync(testPath, JSON.stringify(existing, null, 2));
                }
            } catch (err) {
                console.error("\x1b[31m[ERROR]\x1b[0m", err.message);
            }
            askStep();
        });
    };

    askStep();
}

main();
