const McpAgent = require('./agent.js');
const readline = require('readline');

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

async function learn() {
    const agent = new McpAgent('atlas_learning_run');
    await agent.initialize(rl);
    
    console.log("\n--- LEARNING: username ---");
    await agent.resolveAndExecute("open https://opensource-demo.orangehrmlive.com/web/index.php/auth/login");
    console.log("Waiting for page load...");
    await new Promise(r => setTimeout(r, 5000));
    await agent.resolveAndExecute("type Admin into username");
    
    console.log("\n--- Learning Complete. Check memory/atlas.json ---");
    process.exit(0);
}

learn();
