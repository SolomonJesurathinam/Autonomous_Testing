const BaseAgent = require('../core/BaseAgent.js');

class ExecutorAgent extends BaseAgent {
    async solve(state, config) {
        console.log(`\x1b[34m[COUNCIL] Executor is performing the action...\x1b[0m`);
        
        const action = state.current_action;
        const agent = config.configurable?.agent;

        if (!action) return { status: "failed", note: "No action proposed for Executor." };
        if (!agent) return { status: "failed", note: "No MCP Agent found (No browser)." };

        // Normalize tool name
        if (!action.action.startsWith('browser_')) {
            if (action.action === 'type') action.action = 'browser_type';
            if (action.action === 'click') action.action = 'browser_click';
            if (action.action === 'navigate') action.action = 'browser_navigate';
        }

        try {
            const finalParams = { 
                ...(action.params || {}), 
                selector: action.selector,
                url: action.url || action.value || action.params?.url,
                text: action.text || action.value || action.params?.text,
                timeout: 10000 
            };
            
            console.log(`\x1b[34m[COUNCIL] Executor executing: ${action.action}...\x1b[0m`);
            await agent.callTool(action.action, finalParams, false);

            return { status: "executed" };
        } catch (err) {
            // Navigation destruction is actually success
            if (err.message.includes('Execution context was destroyed')) {
                return { status: "executed", note: "Immediate navigation detected." };
            }
            throw err;
        }
    }
}

module.exports = new ExecutorAgent();
