const BaseAgent = require('../core/BaseAgent.js');
const jsonUtils = require('../utils/JSONUtils.js');

class AuditorAgent extends BaseAgent {
    async solve(state, config) {
        console.log(`\x1b[35m[COUNCIL] Auditor is judging the result...\x1b[0m`);
        
        const action = state.current_action;
        const agent = config.configurable?.agent;

        if (!agent) return { status: "failed", critique: "Auditor has no browser access." };

        // 1. Refresh DOM with Settling Loop
        let newDom = [];
        for (let i = 0; i < 4; i++) {
            newDom = await agent.getInteractiveElements();
            if (newDom.length > 0) break;
            console.log(`\x1b[33m[COUNCIL] Auditor: DOM is empty. Page loading? Retrying (${i+1}/4)\x1b[0m`);
            await new Promise(r => setTimeout(r, 2000));
        }

        // 2. Judge the result
        const systemPrompt = `
            You are the "Auditor". Analyze if the previous action succeeded.
            Action: ${action.action}
            Intent: ${action.intent}
            
            Ask yourself:
            1. If navigate: Is the DOM not empty?
            2. If click/type: Is there a visual or code change in the new DOM?
            
            Return JSON: { "result": "success | failure", "critique": "..." }
        `;

        const userPrompt = `
            Action Taken: ${JSON.stringify(action)}
            New DOM Context: ${JSON.stringify(newDom.slice(0, 20))}
        `;

        try {
            const response = await this.ask(systemPrompt, userPrompt);
            const feedback = jsonUtils.parseLLMResponse(response);

            if (feedback && feedback.result === 'success') {
                return { status: "verified", context: { ...state.context, dom: newDom }, critique: null };
            } else {
                console.log(`\x1b[31m[COUNCIL] Auditor issued a CRITIQUE: ${feedback ? feedback.critique : "Unknown error"}\x1b[0m`);
                return { 
                    status: "critiqued", 
                    critique: feedback ? feedback.critique : "Auditor failed to verify.",
                    retry_count: (state.retry_count || 0) + 1,
                    context: { ...state.context, dom: newDom }
                };
            }
        } catch (err) {
            return { 
                status: "critiqued", 
                critique: `Audit failed: ${err.message}`,
                retry_count: (state.retry_count || 0) + 1
            };
        }
    }
}

module.exports = new AuditorAgent();
