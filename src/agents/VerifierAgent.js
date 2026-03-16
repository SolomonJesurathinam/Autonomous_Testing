const BaseAgent = require('../core/BaseAgent.js');
const jsonUtils = require('../utils/JSONUtils.js');

class VerifierAgent extends BaseAgent {
    async solve(state, config) {
        console.log(`\x1b[35m[COUNCIL] Verifier is checking action result...\x1b[0m`);
        
        const action = state.current_action;
        const agent = config.configurable?.agent;

        if (!action) return { status: "failed", critique: "No action was proposed." };
        if (!agent) return { status: "failed", critique: "No MCP Agent found in context." };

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
            
            console.log(`\x1b[34m[COUNCIL] Verifier executing: ${action.action} with ${JSON.stringify(finalParams)}...\x1b[0m`);
            await agent.callTool(action.action, finalParams, false);

            // Refresh DOM to see side-effects (with Settling Loop)
            let newDom = [];
            for (let i = 0; i < 4; i++) {
                newDom = await agent.getInteractiveElements();
                if (newDom.length > 0) break;
                
                console.log(`\x1b[33m[COUNCIL] DOM is empty. Page might be loading... Retrying (${i+1}/4)\x1b[0m`);
                await new Promise(r => setTimeout(r, 2000));
            }
            
            // Critically Analyze the result
            const systemPrompt = `
                You are the "Verifier".
                Analyze the action taken and the NEW page state (DOM).
                Action: ${action.action}
                Intent: ${action.intent || action.objective}
                
                Ask yourself:
                1. If navigate: Is the browser on the right site now? (Check if DOM is not empty)
                2. If click/type: Did the element exist? Is there a new state now?
                
                NOTE: If the DOM is empty after a click, it HEAVILY implies a successful navigation to a new page that is still loading. Consider this a SUCCESS.
                
                Return JSON: { "result": "success | failure", "critique": "..." }
            `;

            const userPrompt = `
                Action Params: ${JSON.stringify(action)}
                New DOM Context (Snapshot): ${JSON.stringify(newDom.slice(0, 20))} ...
            `;

            const response = await this.ask(systemPrompt, userPrompt);
            const feedback = jsonUtils.parseLLMResponse(response);

            if (feedback && feedback.result === 'success') {
                return { status: "verified", context: { ...state.context, dom: newDom } };
            } else {
                console.log(`\x1b[31m[COUNCIL] Verifier issued a CRITIQUE: ${feedback.critique}\x1b[0m`);
                return { 
                    status: "critiqued", 
                    critique: feedback.critique,
                    retry_count: (state.retry_count || 0) + 1,
                    context: { ...state.context, dom: newDom }
                };
            }
        } catch (err) {
            // Navigation-Aware Success (Phase 11)
            if (err.message.includes('Execution context was destroyed')) {
                console.log(`\x1b[32m[COUNCIL] Verifier detected immediate navigation! Treating as Probable Success.\x1b[0m`);
                await new Promise(r => setTimeout(r, 2000));
                const postNavDom = await agent.getInteractiveElements();
                return { 
                    status: "verified", 
                    context: { ...state.context, dom: postNavDom },
                    note: "Action triggered immediate navigation"
                };
            }

            console.log(`\x1b[31m[COUNCIL] Verifier Execution Error: ${err.message}\x1b[0m`);
            return { 
                status: "critiqued", 
                critique: `Execution failed: ${err.message}`,
                retry_count: (state.retry_count || 0) + 1
            };
        }
    }
}

module.exports = new VerifierAgent();
