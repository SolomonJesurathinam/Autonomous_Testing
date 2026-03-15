const readline = require('readline');
const McpAgent = require('./agent');

async function startInteractiveSession() {
    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
    });

    rl.question('What is the name of this test case? ', async (testName) => {
        const agent = new McpAgent(testName);
        await agent.initialize(rl);

        console.log(`\n--- MCP Browser Recorder Session (${testName}) ---`);
        console.log("Agent is acting as an MCP Client connected to a Browser MCP Server.");
        console.log("Commands: 'open google.com', 'search for playwright', 'press enter'");
        console.log("Type 'end test' to finalize.\n");

    const ask = () => {
        rl.question('> ', async (input) => {
            if (input.toLowerCase().trim() === 'end test') {
                console.log("Finalizing test session...");
                rl.close();
                process.exit(0);
                return;
            }

            try {
                const response = await agent.resolveAndExecute(input);
                console.log(`Agent Result: ${response}`);
            } catch (err) {
                console.error(`Client Error: ${err.message}`);
            }
            ask();
        });
    };

    ask();
    });
}

startInteractiveSession();
