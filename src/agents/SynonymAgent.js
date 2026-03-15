const BaseAgent = require('../core/BaseAgent.js');

class SynonymAgent extends BaseAgent {
    async generate(alias) {
        const systemPrompt = `
            You are a "Linguistic Specialist" for a QA Automation framework.
            Your goal is to generate 5-10 technical and semantic synonyms for a UI element alias.
            
            ACTION CONTEXT: Ensure the synonyms match the intended action (e.g., if it's a field to type in, focus on naming variants; if it's a link to click, focus on navigation targets).
            
            RULES:
            1. Focus on terms used in HTML, QA, and User Intent.
            2. If it's a field, include logical variants (e.g., "username" -> "login id", "account name").
            3. If it's navigation, focus on destination terms (e.g., "login page" -> "auth endpoint", "sign-in screen").
            4. Return ONLY a comma-separated list of synonyms.
        `;

        const userPrompt = `Element Alias: "${alias}"`;

        try {
            const response = await this.ask(systemPrompt, userPrompt);
            return response.split(',').map(s => s.trim()).filter(s => s.length > 0);
        } catch (err) {
            console.error(`[SYNONYMS] Failed to generate for ${alias}:`, err.message);
            return [];
        }
    }
}

module.exports = new SynonymAgent();
