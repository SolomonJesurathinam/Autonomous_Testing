const fs = require('fs');
const path = require('path');

// Point to the new storage directory
const STORAGE_DIR = path.join(__dirname, '../../storage');
const LEDGER_PATH = path.join(STORAGE_DIR, 'healing.json');

/**
 * Ledger Engine.
 * Manages the persistent cache of successful AI heals.
 */
class LedgerEngine {
    constructor() {
        this.cache = {};
        this.load();
    }

    load() {
        if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });
        if (fs.existsSync(LEDGER_PATH)) {
            try {
                this.cache = JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf8'));
            } catch (e) {
                console.error("[LEDGER] Error loading healing ledger:", e.message);
                this.cache = {};
            }
        }
    }

    save() {
        try {
            fs.writeFileSync(LEDGER_PATH, JSON.stringify(this.cache, null, 2));
        } catch (e) {
            console.error("[LEDGER] Error saving healing ledger:", e.message);
        }
    }

    getFix(originalSelector) {
        return this.cache[originalSelector] || null;
    }

    recordFix(originalSelector, healedSelector, action) {
        this.cache[originalSelector] = {
            healedSelector,
            action,
            timestamp: new Date().toISOString(),
            successCount: (this.cache[originalSelector]?.successCount || 0) + 1
        };
        this.save();
    }

    invalidateFix(originalSelector) {
        if (this.cache[originalSelector]) {
            delete this.cache[originalSelector];
            this.save();
        }
    }

    append(action) {
        // For now, we'll just log successful actions to a generic list 
        // Or we can treat them as "known good" selectors
        if (action.selector) {
            this.cache[action.selector] = {
                action: action.action,
                status: "verified",
                timestamp: new Date().toISOString()
            };
            this.save();
        }
    }
}

module.exports = new LedgerEngine();
