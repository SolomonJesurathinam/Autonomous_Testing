const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
const { StdioClientTransport } = require("@modelcontextprotocol/sdk/client/stdio.js");
const fs = require('fs');
const path = require('path');
const { GoogleGenerativeAI } = require("@google/generative-ai");
const ledger = require('./memory/ledger.js');
const atlas = require('./memory/atlas.js');
require('dotenv').config();

/**
 * The McpAgent acts as the MCP Client.
 * It connects to the production browser-mcp-server and coordinates the NLP recording.
 */
class McpAgent {
    constructor(testName = 'workflow') {
        this.client = new Client(
            { name: "production-mcp-agent", version: "1.0.0" },
            { capabilities: { } }
        );
        this.workflow = [];
        this.testName = testName;
        this.workflowPath = path.join(__dirname, 'tests', `${testName}.json`);

        // Initialize Gemini
        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) {
            console.warn("\x1b[33mWarning: GEMINI_API_KEY not found in .env file. Falling back to manual mode.\x1b[0m");
        } else {
            const genAI = new GoogleGenerativeAI(apiKey);
            this.model = genAI.getGenerativeModel({ model: "gemini-flash-latest" });
        }
    }

    async initialize(rl) {
        this.rl = rl;
        // Use the production-level server via npx
        const transport = new StdioClientTransport({
            command: "npx",
            args: ["-y", "@ricardodeazambuja/browser-mcp-server"],
        });

        await this.client.connect(transport);
        console.log("Connected to Production Browser MCP Server.");

        // Initialize Local RAG Atlas
        await atlas.init();
    }

    /**
     * Record a success in the historical memory.
     */
    recordHeal(originalSelector, healedSelector, action) {
        ledger.recordFix(originalSelector, healedSelector, action);
        console.log(`\x1b[36m[MEMORY] Learned: ${originalSelector} -> ${healedSelector}\x1b[0m`);
    }

    async resolveAndExecute(nlpCommand) {
        const cmd = nlpCommand.toLowerCase();

        // 1. Mandatory Navigation (usually hardcoded or distinct)
        if (cmd.startsWith('open ') || cmd.startsWith('goto ')) {
            const url = nlpCommand.split(' ').slice(1).join(' ').trim();
            const fullUrl = url.startsWith('http') ? url : `https://${url}`;
            return await this.callTool('browser_navigate', { url: fullUrl }, true, nlpCommand);
        }

        // 2. Logic & Assertions
        if (cmd.startsWith('assert ') || cmd.startsWith('ensure ') || cmd.startsWith('if ')) {
            console.log(`\n--- [THINKING REQUEST (LOGIC)] ---`);
            console.log(`Goal: ${nlpCommand}`);
            
            const dom = await this.getInteractiveElements();
            const screenshot = await this.callTool('browser_screenshot', {}, false);

            console.log(JSON.stringify({
                objective: nlpCommand,
                dom_summary: dom.length + " elements",
                requires_reasoning: true
            }, null, 2));

            const decision = await this.getProxyDecision(nlpCommand, { dom: dom.slice(0, 50) });
            
            if (decision.tool) {
                const result = await this.callTool(decision.tool, decision.args);
                
                // If this was an assertion, record it
                if (cmd.startsWith('assert ') || cmd.startsWith('ensure ')) {
                    this.workflow.push({ type: 'assertion', objective: nlpCommand, decision: decision });
                    this.save();
                }

                // If this was a conditional decision, we record the Branch logic
                if (cmd.startsWith('if ')) {
                    this.workflow.push({ 
                        type: 'conditional', 
                        condition: nlpCommand, 
                        decision: decision 
                    });
                    this.save();
                }

                return result;
            }
        }

        // 3. AI Atlas Lookup (Semantic POM)
        const atlasMatch = await atlas.findAlias(nlpCommand);
        if (atlasMatch) {
            console.log(`\x1b[36m[ATLAS] Semantic Hit! "${nlpCommand}" matched alias "${atlasMatch.alias}" (${(atlasMatch.score * 100).toFixed(1)}%)\x1b[0m`);
            return await this.callTool('browser_type', { selector: atlasMatch.selector, text: nlpCommand.split(' ').pop() }, true, nlpCommand, atlasMatch.alias);
        }

        // 4. Thinking Proxy Loop (Fallback to Gemini)
        console.log(`\n--- [THINKING REQUEST] ---`);
        console.log(`Goal: ${nlpCommand}`);
        
        const dom = await this.getInteractiveElements();
        console.log(`DOM Context available (${dom.length} elements).`);
        
        const decision = await this.getProxyDecision(nlpCommand, { dom: dom });
        
        if (decision.tool) {
            console.log(`\x1b[32mAction Approved: ${decision.tool} on ${decision.args?.selector || 'page'}\x1b[0m`);
            
            // AUTO-LEARN: If it's a common interactive element, add to Atlas
            if (decision.tool === 'browser_type' || decision.tool === 'browser_click') {
                // Heuristic: remove "type [value] into", "click", etc to find the semantic target
                let aliasName = nlpCommand.replace(/^(type|click|on|into|enter|fill)\s+/i, '').trim();
                
                // If it's a 'type' action, try to remove the value being typed
                if (decision.tool === 'browser_type' && decision.args?.text) {
                    aliasName = aliasName.replace(new RegExp(`^${decision.args.text}\\s+(into|in|on|to)\\s+`, 'i'), '');
                }

                if (aliasName && decision.args?.selector) {
                    await atlas.learn(aliasName, decision.args.selector);
                }
            }

            return await this.callTool(decision.tool, decision.args, true, nlpCommand);
        }

        return `Thinking Proxy Decision: ${decision.message || 'No action taken.'}`;
    }

    /**
     * Autonomous Thinking Brain using Gemini API.
     * Falls back to manual input if no API key is provided.
     */
    async getProxyDecision(objective, context) {
        if (!this.model) {
            console.log(`\nExpecting Manual Reasoning JSON Response...`);
            return new Promise((resolve) => {
                this.rl.question('DECISION_JSON> ', (input) => {
                    try {
                        resolve(JSON.parse(input));
                    } catch (e) {
                        console.error("Invalid JSON. Retrying...");
                        resolve(this.getProxyDecision(objective, context));
                    }
                });
            });
        }

        console.log(`\n\x1b[35m--- [GEMINI THINKING] --- \x1b[0m`);
        const prompt = `
            You are a QA Automation Expert Agent. Your goal is to achieve the following objective: "${objective}".
            
            CURRENT CONTEXT:
            ${JSON.stringify(context, null, 2)}

            INSTRUCTIONS:
            1. Analyze the objective and the current page elements.
            2. Decide on the next best browser action.
            3. If you have achieved the objective (e.g., reached the page, verified the text), return a decision with a "message" and no "tool".
            4. If more action is needed, return a "tool" and "args" (specifically a CSS selector and any text if typing).
            5. VALID TOOLS: browser_navigate, browser_click, browser_type, browser_evaluate, browser_press_key, browser_hover.
            6. ALWAYS return response in STRICT JSON format.

            EXAMPLE RESPONSE:
            {
                "thought": "I will click the login button to proceed.",
                "tool": "browser_click",
                "args": { "selector": "button.login-btn" }
            }

            RESPONSE:
        `;

        try {
            const result = await this.model.generateContent(prompt);
            const response = await result.response;
            const usage = response.usageMetadata;
            
            if (usage) {
                console.log(`\x1b[34m[TOKEN USAGE] Prompt: ${usage.promptTokenCount}, Candidates: ${usage.candidatesTokenCount}, Total: ${usage.totalTokenCount}\x1b[0m`);
            }

            const responseText = response.text().trim().replace(/```json|```/g, '');
            const decision = JSON.parse(responseText);
            console.log(`\x1b[32mLLM Thought: ${decision.thought}\x1b[0m`);
            return decision;
        } catch (error) {
            console.error("\x1b[31mLLM Error or Invalid JSON. Falling back to manual.\x1b[0m", error.message);
            this.model = null; // Disable for this run
            return this.getProxyDecision(objective, context);
        }
    }

    async getInteractiveElements() {
        const scraperScript = `
            (() => {
                const els = document.querySelectorAll('button, input, a, textarea, [role="button"]');
                return Array.from(els).map(el => {
                    const style = window.getComputedStyle(el);
                    const isVisible = style.display !== 'none' && 
                                    style.visibility !== 'hidden' && 
                                    el.offsetWidth > 0 && 
                                    el.offsetHeight > 0;
                    return {
                        tag: el.tagName,
                        text: (el.innerText || el.value || '').trim(),
                        id: el.id || '',
                        name: el.getAttribute('name') || '',
                        role: el.getAttribute('role') || '',
                        placeholder: el.getAttribute('placeholder') || '',
                        isVisible: isVisible
                    };
                }).filter(el => el.isVisible);
            })()
        `;

        const response = await this.callTool('browser_evaluate', { code: scraperScript }, false);
        return JSON.parse(response);
    }

    async callTool(name, args, record = true, objective = null) {
        try {
            const response = await this.client.callTool({
                name,
                arguments: args
            });

            if (!response || !response.content || response.content.length === 0) {
                throw new Error("Empty response from MCP Server");
            }

            const resultText = response.content[0].text;
            
            if (response.isError) {
                throw new Error(resultText);
            }

            if (record && !response.isError) {
                const step = { 
                    action: name, 
                    params: args,
                    objective: objective || "Recorded Action" 
                };
                
                // If this step matched an Atlas alias, record it in the metadata
                const atlasMatch = await atlas.findAlias(objective || "");
                if (atlasMatch) {
                    step.alias = atlasMatch.alias;
                }

                this.workflow.push(step);
                this.save();
            }

            return resultText;
        } catch (error) {
            console.error(`\x1b[31mError calling tool ${name}:\x1b[0m`, error.message);
            throw error;
        }
    }

    save() {
        fs.writeFileSync(this.workflowPath, JSON.stringify(this.workflow, null, 2));
    }

    async close() {
        // MCP SDK handles transport closure
    }
}

module.exports = McpAgent;
