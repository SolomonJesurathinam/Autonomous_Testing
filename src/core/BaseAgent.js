const { TextBlock, GoogleGenerativeAI } = require('@google/generative-ai');
const dotenv = require('dotenv');

dotenv.config();

class BaseAgent {
    constructor() {
        this.genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
        // Models used by the council
        this.models = [
            "gemini-flash-latest",
            "gemini-2.5-flash",
            "gemini-3.1-flash-lite-preview"
        ];
        this.currentModelIndex = 0;
    }

    async ask(system, user, retryCount = 0) {
        const modelName = this.models[this.currentModelIndex % this.models.length];
        try {
            const model = this.genAI.getGenerativeModel({ model: modelName });
            
            const result = await model.generateContent({
                contents: [{ role: 'user', parts: [{ text: `SYSTEM: ${system}\n\nUSER: ${user}` }] }],
                generationConfig: {
                    temperature: 0.1,
                    topP: 0.95,
                    topK: 40,
                    maxOutputTokens: 2048,
                }
            });

            return result.response.text();
        } catch (err) {
            if (err.message.includes('429') && retryCount < 3) {
                console.log(`\x1b[33m[BASE] Quota hit. Rotating to ${this.models[(this.currentModelIndex + 1) % this.models.length]} and waiting 3s...\x1b[0m`);
                this.currentModelIndex++;
                await new Promise(r => setTimeout(r, 3000));
                return this.ask(system, user, retryCount + 1);
            }
            throw err;
        }
    }
}

module.exports = BaseAgent;
