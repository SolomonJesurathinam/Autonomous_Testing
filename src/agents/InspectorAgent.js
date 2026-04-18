const BaseAgent = require('../core/BaseAgent.js');
const atlas = require('../memory/AtlasEngine.js');
const jsonUtils = require('../utils/JSONUtils.js');

class InspectorAgent extends BaseAgent {
    async solve(state) {
        console.log(`\x1b[36m[COUNCIL] Inspector is discovering elements...\x1b[0m`);
        
        const history = state.history || [];
        const plan = state.plan || [];
        const currentStep = plan[history.length];
        if (!currentStep) return { status: "complete" };

        const intent = currentStep.intent || currentStep.text || currentStep.url || currentStep.value;
        console.log(`\x1b[36m[COUNCIL] Inspector is resolving: ${intent}\x1b[0m`);

        // 1. Try Atlas/RAG ONLY if no critique (first attempt)
        if (!state.critique) {
            const atlasMatch = intent ? await atlas.findAlias(intent, currentStep.action) : null;
            if (atlasMatch) {
                console.log(`\x1b[32m[COUNCIL] Inspector found Atlas match for "${intent}": ${atlasMatch.alias}\x1b[0m`);
                return { 
                    current_action: { ...currentStep, selector: atlasMatch.selector, alias: atlasMatch.alias },
                    status: "inspecting" 
                };
            }
        } else {
            console.log(`\x1b[33m[COUNCIL] Critique received. Inspector performing dynamic discovery...\x1b[0m`);
        }

        // 2. Fallback to Gemini reasoning for selector
        const systemPrompt = `
            You are the "Inspector Specialist". Find the best CSS selector for the intent.
            
            CRITICAL RULES:
            1. Use ONLY standard CSS selectors compatible with document.querySelectorAll.
            2. NEVER use :contains(), :has(), or other non-standard pseudo-classes.
            3. Prefer IDs (#id), Names ([name="name"]), or meaningful classes (.btn-primary).
            
            Return a JSON object: { "selector": "...", "thought": "..." }
        `;

        const userPrompt = `
            Action Intent: ${currentStep.intent}
            Critique of Previous Attempt: ${state.critique || "None"}
            DOM Context: ${JSON.stringify(state.context.dom)}
        `;

        const response = await this.ask(systemPrompt, userPrompt);
        const result = jsonUtils.parseLLMResponse(response);

        return { 
            current_action: { ...currentStep, selector: result ? result.selector : null },
            status: "inspecting"
        };
    }
}

module.exports = new InspectorAgent();
