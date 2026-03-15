const atlas = require('../memory/AtlasEngine.js');

class ChroniclerAgent {
    async solve(state) {
        console.log(`\x1b[32m[COUNCIL] Chronicler is recording the successful journey...\x1b[0m`);
        
        const finalAction = state.current_action;
        
        // Update Global Atlas if it was a new discovery
        if (finalAction && !finalAction.alias) {
            const aliasName = (finalAction.intent || finalAction.objective).replace(/^(type|click|on|into|enter|fill|open|goto|navigate)\s+/i, '').trim();
            if (aliasName && finalAction.selector) {
                await atlas.learn(aliasName, finalAction.selector, finalAction.action);
            }
        }

        return { 
            history: [...state.history, finalAction],
            current_action: null,
            critique: null,
            retry_count: 0,
            status: "chronicled" 
        };
    }
}

module.exports = new ChroniclerAgent();
