class JSONUtils {
    /**
     * Safely parse JSON from an LLM response.
     * Handles markdown blocks, unescaped characters, and common sloppy formatting.
     */
    static parseLLMResponse(text) {
        if (!text) return null;

        // 1. Remove markdown code blocks if present
        let cleanText = text.replace(/```json|```/g, '').trim();

        try {
            return JSON.parse(cleanText);
        } catch (err) {
            // 2. Identify all potential JSON blocks (priority to { } then [ ])
            // This prevents CSS selectors like [name="test"] from being parsed as JSON arrays
            const blocks = [
                ...this.findAllBlocks(cleanText, '{', '}'),
                ...this.findAllBlocks(cleanText, '[', ']')
            ];

            for (const block of blocks) {
                try {
                    return JSON.parse(block);
                } catch (e) {
                    continue; 
                }
            }

            console.error(`\x1b[31m[JSON-UTILS] Critical parsing failure:\x1b[0m`, err.message);
            console.error(`\x1b[31m[JSON-UTILS] Raw text snippet:\x1b[0m`, cleanText.slice(0, 150) + "...");
            throw new Error("Failed to parse AI response as valid JSON.");
        }
    }

    /**
     * Finds all balanced/unbalanced candidates for JSON blocks in text.
     */
    static findAllBlocks(text, openChar, closeChar) {
        const candidates = [];
        let startIdx = text.indexOf(openChar);
        
        while (startIdx !== -1) {
            let endIdx = text.lastIndexOf(closeChar);
            while (endIdx > startIdx) {
                candidates.push(text.substring(startIdx, endIdx + 1));
                // Try smaller sub-blocks too in case of multiple objects
                endIdx = text.lastIndexOf(closeChar, endIdx - 1);
            }
            startIdx = text.indexOf(openChar, startIdx + 1);
        }
        // Return sorted by length (descending) to try most complete structures first
        return candidates.sort((a, b) => b.length - a.length);
    }
}

module.exports = JSONUtils;
