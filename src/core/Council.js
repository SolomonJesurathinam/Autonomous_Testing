const { StateGraph, Annotation, START, END } = require("@langchain/langgraph");
const strategist = require('../agents/StrategistAgent.js');
const inspector = require('../agents/InspectorAgent.js');
const executor = require('../agents/ExecutorAgent.js');
const auditor = require('../agents/AuditorAgent.js');
const memoirist = require('../agents/MemoiristAgent.js');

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
            .addNode("strategist", async (state, config) => {
                const update = await strategist.solve(state, config);
                return { ...update, active_intent: `Strategizing for: "${state.goal}"` };
            })
            .addNode("inspector", async (state, config) => {
                const history = state.history || [];
                const plan = state.plan || [];
                const currentStep = plan[history.length];
                const stepIntent = currentStep ? (currentStep.intent || currentStep.text || currentStep.url) : "Unknown";
                
                const update = await inspector.solve(state, config);
                return { ...update, active_intent: `Inspecting for: "${stepIntent}"` };
            })
            .addNode("executor", async (state, config) => {
                const stepIntent = state.current_action ? (state.current_action.intent || state.current_action.text) : "Unknown";
                const update = await executor.solve(state, config);
                return { ...update, active_intent: `Executing: "${stepIntent}"` };
            })
            .addNode("auditor", async (state, config) => {
                const stepIntent = state.current_action ? (state.current_action.intent || state.current_action.text) : "Unknown";
                const update = await auditor.solve(state, config);
                return { ...update, active_intent: `Auditing: "${stepIntent}"` };
            })
            .addNode("memoirist", async (state, config) => {
                const update = await memoirist.solve(state, config);
                return { ...update, active_intent: "Memorizing success..." };
            });

        // Define the flow
        workflow.addEdge(START, "strategist");
        workflow.addEdge("strategist", "inspector");
        
        // Inspector Decision: Next step or End?
        workflow.addConditionalEdges("inspector", (state) => {
            if (state.status === "complete") return "end";
            return "executor";
        }, {
            "end": END,
            "executor": "executor"
        });

        // Executor proceeds directly to Auditor
        workflow.addEdge("executor", "auditor");

        // Auditor Decision: Success (Memoirist) or Failure (Inspector)
        workflow.addConditionalEdges("auditor", (state) => {
            if (state.retry_count > 3) return "end";
            if (state.status === "verified") return "memoirist";
            return "inspector";
        }, {
            "memoirist": "memoirist",
            "inspector": "inspector",
            "end": END
        });

        // Memoirist goes back to Inspector for the next step
        workflow.addEdge("memoirist", "inspector");

        return workflow.compile();
    }

    async plan(goal, mcpAgent, dom) {
        console.log(`\x1b[34m[COUNCIL] Summoning the Prime Council...\x1b[0m`);
        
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
