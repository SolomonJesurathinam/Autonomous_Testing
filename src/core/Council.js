const { StateGraph, Annotation, START, END } = require("@langchain/langgraph");
const architect = require('../agents/ArchitectAgent.js');
const selector = require('../agents/SelectorAgent.js');
const verifier = require('../agents/VerifierAgent.js');
const chronicler = require('../agents/ChroniclerAgent.js');

/**
 * Define the Graph State using LangGraph Annotations.
 */
const StateAnnotation = Annotation.Root({
    goal: Annotation({
        value: (x, y) => (y !== undefined ? y : x),
        default: () => "No goal provided"
    }),
    plan: Annotation({
        value: (x, y) => (y !== undefined ? y : x),
        default: () => []
    }),
    history: Annotation({
        value: (x, y) => (y !== undefined ? y : x),
        default: () => []
    }),
    context: Annotation({
        value: (x, y) => (y !== undefined ? y : x),
        default: () => ({ dom: [] })
    }),
    status: Annotation({
        value: (x, y) => (y !== undefined ? y : x),
        default: () => "start"
    }),
    critique: Annotation({
        value: (x, y) => (y !== undefined ? y : x),
        default: () => null
    }),
    retry_count: Annotation({
        value: (x, y) => (y !== undefined ? y : x),
        default: () => 0
    }),
    current_action: Annotation({
        value: (x, y) => (y !== undefined ? y : x),
        default: () => null
    }),
    note: Annotation({
        value: (x, y) => (y !== undefined ? y : x),
        default: () => null
    }),
    active_intent: Annotation({
        value: (x, y) => (y !== undefined ? y : x),
        default: () => "Initializing..."
    })
});

class Council {
    constructor() {
        this.app = this._buildGraph();
    }

    _buildGraph() {
        const workflow = new StateGraph(StateAnnotation)
            .addNode("architect", async (state, config) => {
                const update = await architect.solve(state, config);
                return { ...update, active_intent: `Planning steps for: "${state.goal}"` };
            })
            .addNode("selector", async (state, config) => {
                const history = state.history || [];
                const plan = state.plan || [];
                const currentStep = plan[history.length];
                const stepIntent = currentStep ? (currentStep.intent || currentStep.text || currentStep.url) : "Unknown";
                
                const update = await selector.solve(state, config);
                return { ...update, active_intent: `Resolving selector for: "${stepIntent}"` };
            })
            .addNode("verifier", async (state, config) => {
                const stepIntent = state.current_action ? (state.current_action.intent || state.current_action.text) : "Unknown";
                const update = await verifier.solve(state, config);
                return { ...update, active_intent: `Executing & Verifying: "${stepIntent}"` };
            })
            .addNode("chronicler", async (state, config) => {
                const update = await chronicler.solve(state, config);
                return { ...update, active_intent: "Saving success to memory..." };
            });

        // Define the flow
        workflow.addEdge(START, "architect");
        workflow.addEdge("architect", "selector");
        
        // Selector Decision: Next step or End?
        workflow.addConditionalEdges("selector", (state) => {
            if (state.status === "complete") return "end";
            return "verifier";
        }, {
            "end": END,
            "verifier": "verifier"
        });

        // Verifier Decision: Success (Chronicler) or Failure (Selector)
        workflow.addConditionalEdges("verifier", (state) => {
            if (state.retry_count > 3) return "end";
            if (state.status === "verified") return "chronicler";
            return "selector";
        }, {
            "chronicler": "chronicler",
            "selector": "selector",
            "end": END
        });

        workflow.addEdge("chronicler", "selector");

        return workflow.compile();
    }

    async plan(goal, mcpAgent, dom) {
        console.log(`\x1b[34m[COUNCIL] Summoning the Official LangGraph Council...\x1b[0m`);
        
        const initialState = {
            goal,
            plan: [],
            history: [],
            context: { dom },
            status: "start",
            critique: null,
            retry_count: 0,
            current_action: null
        };

        const config = { configurable: { agent: mcpAgent } };
        const finalState = await this.app.invoke(initialState, config);

        if (finalState.retry_count > 3 && finalState.status !== "verified") {
            return { status: "failed", error: finalState.critique };
        }

        return { status: "success", history: finalState.history };
    }

    /**
     * Diagnostic tool to export the actual graph logic.
     */
    async getVisualGraph() {
        return this.app.getGraph().drawMermaid();
    }
}

const council = new Council();
module.exports = council;
module.exports.graph = council.app;
