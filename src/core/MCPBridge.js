const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
const { StdioClientTransport } = require("@modelcontextprotocol/sdk/client/stdio.js");
const fs = require('fs');
const path = require('path');
const atlas = require('../memory/AtlasEngine.js');

/**
 * MCPBridge coordinates the connection to the browser-mcp-server.
 */
class MCPBridge {
    constructor() {
        this.client = new Client(
            { name: "autonomous-testing-bridge", version: "1.0.0" },
            { capabilities: { } }
        );
    }

    async initialize() {
        const transport = new StdioClientTransport({
            command: "npx",
            args: ["-y", "@ricardodeazambuja/browser-mcp-server"],
        });

        await this.client.connect(transport);
        console.log("\x1b[32m[MCP] Successfully connected to Browser Server.\x1b[0m");

        // Initialize Local RAG Atlas
        await atlas.init();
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

    async callTool(name, args) {
        try {
            const response = await this.client.callTool({
                name,
                arguments: args
            });

            if (!response || !response.content || response.content.length === 0) {
                throw new Error("Empty response from MCP Server");
            }

            const resultText = response.content[0].text;
            if (response.isError) throw new Error(resultText);

            return resultText;
        } catch (error) {
            console.error(`\x1b[31m[MCP] Error calling tool ${name}:\x1b[0m`, error.message);
            throw error;
        }
    }

    async close() {
        // Implementation for closing if needed
    }
}

module.exports = MCPBridge;
