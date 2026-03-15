const BaseAgent = require('../core/BaseAgent.js');

class ArchitectAgent extends BaseAgent {
    async solve(state) {
        console.log(`\x1b[34m[COUNCIL] Architect is planning: "${state.goal}"\x1b[0m`);
        
        const systemPrompt = `
            You are the "Architect Agent". Break down a high-level user objective into technical tool calls.
            
            TOOLS:
            - browser_navigate(url)
            - browser_click(selector)
            - browser_type(selector, text)
            
            Return ONLY a JSON array of steps: 
            [{"action": "browser_navigate", "url": "...", "intent": "..."},
             {"action": "browser_type", "text": "...", "intent": "..."},
             {"action": "browser_click", "intent": "..."}]
        `;

        const response = await this.ask(systemPrompt, state.goal);
        const plan = JSON.parse(response.replace(/```json|```/g, ''));

        return { plan, status: "planned" };
    }
}

module.exports = new ArchitectAgent();
