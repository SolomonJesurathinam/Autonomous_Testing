const atlas = require('./memory/atlas.js');

async function test() {
    await atlas.init();
    const tests = ["username", "user field", "login box", "admin input"];
    
    for (const t of tests) {
        const match = await atlas.findAlias(t);
        console.log(`\nIntent: "${t}"`);
        if (match) {
            console.log(`MATCHED: "${match.alias}" (Score: ${match.score.toFixed(4)})`);
        } else {
            console.log("NO MATCH");
        }
    }
    process.exit(0);
}

test();
