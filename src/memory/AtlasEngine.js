const fs = require('fs');
const path = require('path');

// Point to new storage directory
const STORAGE_DIR = path.join(__dirname, '../../storage');
const ATLAS_PATH = path.join(STORAGE_DIR, 'atlas.json');
const VECTORS_PATH = path.join(STORAGE_DIR, 'vectors.json');
const SYNONYMS_PATH = path.join(STORAGE_DIR, 'synonyms.json');

let embeddingPipeline = null;

class AtlasEngine {
    constructor() {
        this.selectors = {};
        this.synonymToAlias = {};
        this.vectors = {};
        this.load();
    }

    async init() {
        if (!embeddingPipeline) {
            const { pipeline } = await import('@xenova/transformers');
            console.log("\x1b[34m[ATLAS] Initializing Local Embedding Model (bge-small-en-v1.5)...\x1b[0m");
            embeddingPipeline = await pipeline('feature-extraction', 'Xenova/bge-small-en-v1.5');
            console.log("\x1b[32m[ATLAS] Local RAG Engine Ready (High-Precision).\x1b[0m");
        }
    }

    load() {
        if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });
        if (fs.existsSync(ATLAS_PATH)) {
            this.selectors = JSON.parse(fs.readFileSync(ATLAS_PATH, 'utf8'));
        }
        if (fs.existsSync(VECTORS_PATH)) {
            this.vectors = JSON.parse(fs.readFileSync(VECTORS_PATH, 'utf8'));
        }
        if (fs.existsSync(SYNONYMS_PATH)) {
            this.synonymToAlias = JSON.parse(fs.readFileSync(SYNONYMS_PATH, 'utf8'));
        }
    }

    save() {
        fs.writeFileSync(ATLAS_PATH, JSON.stringify(this.selectors, null, 2));
        fs.writeFileSync(VECTORS_PATH, JSON.stringify(this.vectors, null, 2));
        fs.writeFileSync(SYNONYMS_PATH, JSON.stringify(this.synonymToAlias, null, 2));
    }

    async vectorize(text) {
        await this.init();
        const output = await embeddingPipeline(text, { pooling: 'mean', normalize: true });
        return Array.from(output.data);
    }

    cosineSimilarity(v1, v2) {
        let dotProduct = 0;
        for (let i = 0; i < v1.length; i++) {
            dotProduct += v1[i] * v2[i];
        }
        return dotProduct;
    }

    normalizeIntent(text) {
        if (!text) return "";
        let normalized = text.toLowerCase().replace(/^(type|click|on|into|enter|fill|open|goto|navigate|select|press|check|uncheck)\s+/i, '').trim();
        normalized = normalized.replace(/\s+(into|in|on|to|at|with|for)\s+/i, ' ').trim();
        normalized = normalized.replace(/^(the|a|an)\s+/i, '').trim();
        return normalized;
    }

    async findAlias(intent, actionType = null, threshold = 0.8) {
        const normalizedIntent = this.normalizeIntent(intent);
        const queryVector = await this.vectorize(normalizedIntent);
        let bestSynonym = null;
        let highestScore = -1;

        const isNavigationQuery = actionType === 'browser_navigate' || /navigate|open|goto/i.test(intent);

        for (const [synonym, vector] of Object.entries(this.vectors)) {
            const rootAlias = this.synonymToAlias[synonym];
            const aliasData = this.selectors[rootAlias];

            if (aliasData && aliasData.actionType) {
                const isNavigationAlias = aliasData.actionType === 'browser_navigate';
                if (isNavigationQuery !== isNavigationAlias) continue;
            }

            let score = this.cosineSimilarity(queryVector, vector);
            const intentWords = normalizedIntent.split(' ');
            const synonymWords = synonym.toLowerCase().split(' ');
            
            if (normalizedIntent === synonym.toLowerCase()) score += 0.3;

            const isPasswordIntent = intentWords.includes('password');
            const isUsernameIntent = intentWords.includes('username') || intentWords.includes('user');
            const isPasswordSynonym = synonymWords.includes('password');
            const isUsernameSynonym = synonymWords.includes('username') || synonymWords.includes('user');

            if ((isPasswordIntent && isUsernameSynonym) || (isUsernameIntent && isPasswordSynonym)) {
                score -= 0.6;
            }

            if (score > highestScore) {
                highestScore = score;
                bestSynonym = synonym;
            }
        }

        if (highestScore >= threshold) {
            const rootAlias = this.synonymToAlias[bestSynonym] || bestSynonym;
            const data = this.selectors[rootAlias];
            return { 
                alias: rootAlias, 
                synonym: bestSynonym,
                selector: typeof data === 'string' ? data : data.selector, 
                score: Math.min(highestScore, 1.0) 
            };
        }
        return null;
    }

    async learn(alias, selector, actionType = null) {
        console.log(`\x1b[36m[ATLAS] Local Learning: Generating synonyms for "${alias}"...\x1b[0m`);
        
        const synonymAgent = require('../agents/SynonymAgent.js');
        const synonyms = await synonymAgent.generate(alias);
        synonyms.push(alias);

        this.selectors[alias] = { selector, actionType };

        for (const sym of synonyms) {
            const normalizedSym = sym.toLowerCase();
            this.synonymToAlias[normalizedSym] = alias;
            this.vectors[normalizedSym] = await this.vectorize(normalizedSym);
        }

        this.save();
        console.log(`\x1b[32m[ATLAS] Learned Alias "${alias}" with ${synonyms.length} synonyms.\x1b[0m`);
    }

    update(alias, newSelector) {
        if (this.selectors[alias]) {
            this.selectors[alias] = { ...this.selectors[alias], selector: newSelector };
            this.save();
            console.log(`\x1b[32m[ATLAS] Globally Updated Alias: "${alias}" -> ${newSelector}\x1b[0m`);
        }
    }
}

module.exports = new AtlasEngine();
