const fs = require('fs');
const path = require('path');

const LEDGER_PATH = path.join(__dirname, 'healing_ledger.json');

/**
 * Historical Memory Utility.
 * Manages the persistent cache of successful AI heals.
 */
class HealingLedger {
    constructor() {
        this.cache = {};
        this.load();
    }

    load() {
        if (fs.existsSync(LEDGER_PATH)) {
            try {
                this.cache = JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf8'));
            } catch (e) {
                console.error("Error loading healing ledger:", e.message);
                this.cache = {};
            }
        }
    }

    save() {
        try {
            fs.writeFileSync(LEDGER_PATH, JSON.stringify(this.cache, null, 2));
        } catch (e) {
            console.error("Error saving healing ledger:", e.message);
        }
    }

    /**
     * Retrieves a cached fix for a failed selector.
     * Hits are identified by the original selector that failed.
     */
    getFix(originalSelector) {
        return this.cache[originalSelector] || null;
    }

    /**
     * Records a successful fix.
     */
    recordFix(originalSelector, healedSelector, action) {
        this.cache[originalSelector] = {
            healedSelector,
            action,
            timestamp: new Date().toISOString(),
            successCount: (this.cache[originalSelector]?.successCount || 0) + 1
        };
        this.save();
    }

    /**
     * Removes a fix if it is found to no longer work.
     */
    invalidateFix(originalSelector) {
        if (this.cache[originalSelector]) {
            delete this.cache[originalSelector];
            this.save();
        }
    }
}

module.exports = new HealingLedger();
