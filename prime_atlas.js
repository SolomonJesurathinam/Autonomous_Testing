const atlas = require('./memory/atlas.js');

async function prime() {
    console.log("Priming AI Atlas model...");
    try {
        await atlas.init();
        console.log("\nSuccess! The local brain is now downloaded and ready.");
        process.exit(0);
    } catch (e) {
        console.error("Priming failed:", e);
        process.exit(1);
    }
}

prime();
