const architect = require('../agents/ArchitectAgent.js');
const selector = require('../agents/SelectorAgent.js');
const verifier = require('../agents/VerifierAgent.js');
const chronicler = require('../agents/ChroniclerAgent.js');

/**
 * The Agentic Council (Orchestrator).
 * Manages the state machine and routes tasks between specialized agents.
 */
class Council {
    async plan(goal, mcpAgent, dom) {
        let state = {
            goal,
            plan: [],
            history: [],
            context: { dom },
            status: "start",
            critique: null,
            retry_count: 0
        };

        const config = { configurable: { agent: mcpAgent } };

        while (state.status !== "complete") {
            // 1. Planning
            if (state.status === "start") {
                const update = await architect.solve(state, config);
                state = { ...state, ...update };
            }

            // 2. Technical Resolution (Selector)
            if (state.status === "planned" || state.status === "critiqued" || state.status === "chronicled") {
                const update = await selector.solve(state, config);
                if (update.status === "complete") break;
                state = { ...state, ...update };
            }

            // 3. Execution & Verification
            if (state.status === "selecting") {
                const update = await verifier.solve(state, config);
                state = { ...state, ...update };
                
                // If verified, chronicle it
                if (state.status === "verified") {
                    const chronicleUpdate = await chronicler.solve(state, config);
                    state = { ...state, ...chronicleUpdate };
                }
            }

            // Loop safety
            if (state.retry_count > 3) {
                console.error(`\x1b[31m[COUNCIL] Max retries reached for step. Aborting.\x1b[0m`);
                return { status: "failed", error: state.critique };
            }
        }

        return { status: "success", history: state.history };
    }
}

module.exports = new Council();
