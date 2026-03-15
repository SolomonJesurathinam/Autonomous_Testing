const fs = require('fs');
const path = require('path');

// Dynamically import transformers since it's an ESM package
let pipeline;
let embeddingPipeline = null;

const ATLAS_PATH = path.join(__dirname, 'atlas.json');
const VECTORS_PATH = path.join(__dirname, 'atlas.vectors.json');

class AIAtlas {
    constructor() {
        this.selectors = {};
        this.vectors = {};
        this.load();
    }

    async init() {
        if (!embeddingPipeline) {
            const { pipeline } = await import('@xenova/transformers');
            console.log("\x1b[34m[ATLAS] Initializing Local Embedding Model (all-MiniLM-L6-v2)...\x1b[0m");
            embeddingPipeline = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2');
            console.log("\x1b[32m[ATLAS] Local RAG Engine Ready.\x1b[0m");
        }
    }

    load() {
        if (fs.existsSync(ATLAS_PATH)) {
            this.selectors = JSON.parse(fs.readFileSync(ATLAS_PATH, 'utf8'));
        }
        if (fs.existsSync(VECTORS_PATH)) {
            this.vectors = JSON.parse(fs.readFileSync(VECTORS_PATH, 'utf8'));
        }
    }

    save() {
        fs.writeFileSync(ATLAS_PATH, JSON.stringify(this.selectors, null, 2));
        fs.writeFileSync(VECTORS_PATH, JSON.stringify(this.vectors, null, 2));
    }

    /**
     * Converts a string intent into a vector.
     */
    async vectorize(text) {
        await this.init();
        const output = await embeddingPipeline(text, { pooling: 'mean', normalize: true });
        return Array.from(output.data);
    }

    /**
     * Calculates cosine similarity between two vectors.
     */
    cosineSimilarity(v1, v2) {
        let dotProduct = 0;
        for (let i = 0; i < v1.length; i++) {
            dotProduct += v1[i] * v2[i];
        }
        return dotProduct; // Vectors are normalized, so dot product is cosine similarity
    }

    /**
     * Normalizes an intent string to its semantic core.
     */
    normalizeIntent(text) {
        // Remove common action verbs
        let normalized = text.toLowerCase().replace(/^(type|click|on|into|enter|fill|open|goto)\s+/i, '').trim();
        // Remove common prepositions
        normalized = normalized.replace(/\s+(into|in|on|to|at)\s+/i, ' ').trim();
        return normalized;
    }

    /**
     * Finds the best matching alias for a given intent.
     */
    async findAlias(intent, threshold = 0.2) {
        const normalizedIntent = this.normalizeIntent(intent);
        const queryVector = await this.vectorize(normalizedIntent);
        let bestMatch = null;
        let highestScore = -1;

        for (const [alias, vector] of Object.entries(this.vectors)) {
            let score = this.cosineSimilarity(queryVector, vector);
            
            // Keyword Boost: If there's exact word overlap, boost the score
            const intentWords = new Set(normalizedIntent.split(' '));
            const aliasWords = new Set(alias.toLowerCase().split(' '));
            const intersection = new Set([...intentWords].filter(x => aliasWords.has(x)));
            
            if (intersection.size > 0) {
                score += 0.2 * intersection.size; // Boost by 0.2 per shared word
            }

            if (score > highestScore) {
                highestScore = score;
                bestMatch = alias;
            }
        }

        if (highestScore >= threshold) {
            return { alias: bestMatch, selector: this.selectors[bestMatch], score: Math.min(highestScore, 1.0) };
        }
        return null;
    }

    /**
     * Learns a new mapping and generates its vector.
     */
    async learn(alias, selector) {
        this.selectors[alias] = selector;
        this.vectors[alias] = await this.vectorize(alias);
        this.save();
        console.log(`\x1b[36m[ATLAS] Learned Alias: "${alias}" -> ${selector}\x1b[0m`);
    }

    /**
     * Updates an existing alias (Self-Healing).
     */
    update(alias, newSelector) {
        if (this.selectors[alias]) {
            this.selectors[alias] = newSelector;
            this.save();
            console.log(`\x1b[32m[ATLAS] Globally Updated Alias: "${alias}" -> ${newSelector}\x1b[0m`);
        }
    }
}

module.exports = new AIAtlas();
