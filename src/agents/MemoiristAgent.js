const BaseAgent = require('../core/BaseAgent.js');
const atlas = require('../memory/AtlasEngine.js');
const ledger = require('../memory/LedgerEngine.js');

class MemoiristAgent extends BaseAgent {
    async solve(state) {
        console.log(`\x1b[32m[COUNCIL] Memoirist is recording success...\x1b[0m`);
        
        const action = state.current_action;
        if (!action) return {};

        // 1. Record in History Ledger
        await ledger.append(action);

        // 2. Teach Atlas (RAG)
        if (action.selector && action.intent) {
            await atlas.learn(action.intent, action.selector, action.action);
        }

        return { 
            history: [...state.history, action],
            current_action: null,
            critique: null,
            retry_count: 0 // Reset retries for the next task
        };
    }
}

module.exports = new MemoiristAgent();
