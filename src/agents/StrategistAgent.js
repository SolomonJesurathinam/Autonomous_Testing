const BaseAgent = require('../core/BaseAgent.js');
const jsonUtils = require('../utils/JSONUtils.js');

class StrategistAgent extends BaseAgent {
    async solve(state) {
        console.log(`\x1b[34m[COUNCIL] Strategist is planning: "${state.goal}"\x1b[0m`);
        
        const systemPrompt = `
            You are the "Strategist Agent". Break down a high-level user objective into technical tool steps.
            
            TOOLS:
            - browser_navigate(url)
            - browser_click(selector)
            - browser_type(selector, text)
            
            Return ONLY a valid JSON array of steps. No conversational filler. 
            Ensure all strings are properly escaped. 
            
            SCHEMA:
            [{"action": "browser_navigate", "url": "...", "intent": "..."},
             {"action": "browser_type", "text": "...", "intent": "..."},
             {"action": "browser_click", "intent": "..."}]
        `;

        const response = await this.ask(systemPrompt, state.goal);
        const plan = jsonUtils.parseLLMResponse(response);

        return { plan: plan || [], status: "planned" };
    }
}

module.exports = new StrategistAgent();
