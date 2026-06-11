"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
const genai_1 = require("@google/genai");
const triage_1 = require("../src/agents/triage");
const ai = new genai_1.GoogleGenAI({});
async function runTest() {
    console.log("🚀 Starting SRE Triage Agent End-to-End Verification...");
    const mockDynatraceContext = {
        ProblemID: "MOCK-PROBLEM-123",
        ProblemTitle: "Surge of connection timeouts in database pools affecting payment confirmations",
        ImpactedEntity: "payment-svc-v2",
        RootCause: "PostgreSQL Database Connection Pool Exhaustion"
    };
    const ageInMs = 3 * 60 * 1000; // 3 minutes elapsed (inside critical SLA window for Shopstream and RetailFlow)
    console.log(`⏱️ Simulated Outage Duration: 3 minutes.`);
    console.log("🧠 Executing refactored SRE Triage Agent (Flash Classifier + Pro SRE Architect)...");
    const startTime = Date.now();
    const result = await (0, triage_1.runTriageAgent)(ai, "MOCK-PROBLEM-123", mockDynatraceContext, ageInMs);
    const duration = Date.now() - startTime;
    console.log(`\n🎉 Verification Completed successfully in ${(duration / 1000).toFixed(2)} seconds!`);
    console.log("--------------------------------------------------------------------------------");
    console.log(`📊 Unified Output Struct Integrity Verification:`);
    console.log(`- Related Tickets Count: ${result.relatedTicketsCount} (expected: 4)`);
    console.log(`- Probable Root Cause: "${result.probableCause}"`);
    console.log(`- Identified Related Ticket IDs: ${JSON.stringify(result.relatedTicketIds)}`);
    console.log(`- Top Affected Organizations: ${JSON.stringify(result.topOrganizations)}`);
    console.log(`\n💲 Deterministic SLA & Financial Impact Analysis:`);
    console.log(`- Total ARR Exposure: $${result.predictiveFinancialImpact.currentExposure.toLocaleString()}`);
    console.log(`- Estimated Penalties if Outage reaches 15m: $${result.predictiveFinancialImpact.predictedSlaPenalties15m.toLocaleString()}`);
    console.log(`- Estimated Penalties if Outage reaches 30m: $${result.predictiveFinancialImpact.predictedSlaPenalties30m.toLocaleString()}`);
    console.log(`- Imminent Breaches detected (<= 30 mins remaining): ${result.predictiveFinancialImpact.imminentBreaches.length}`);
    result.predictiveFinancialImpact.imminentBreaches.forEach((b) => {
        console.log(`   * ${b.name} [${b.tier}]: ${b.minutesRemaining} mins left to SLA breach | Contractual Penalty: $${b.contractualPenalty.toLocaleString()}`);
    });
    console.log(`\n📄 High-Fidelity Executive SLA Summary:`);
    console.log(`"${result.predictiveFinancialImpact.executiveSlaSummary}"`);
    console.log(`\n💼 Remediation Runbooks (Options A, B, C):`);
    result.suggestedRunbooks.forEach((rb, idx) => {
        const letters = ['A', 'B', 'C'];
        console.log(`  Option ${letters[idx]}: ${rb.title}`);
        console.log(`   * Action: ${rb.action}`);
        console.log(`   * Risk Level: ${rb.risk}`);
        console.log(`   * Est. Downtime: ${rb.estimatedDowntime}`);
        console.log(`   * Description: ${rb.description}`);
    });
    console.log(`\n🕸️ Set Intersections Matrix (Outreach Alignments):`);
    console.log(`- Escalated Accounts (${result.activeComplainants.length}): ${result.activeComplainants.map((c) => `${c.name} (Tickets: ${c.ticketsCount})`).join(', ') || 'None'}`);
    console.log(`- Silent Impact (${result.proactiveCandidates.length}): ${result.proactiveCandidates.map((s) => s.name).join(', ') || 'None'}`);
    console.log(`\n📝 Sequential Streaming Agent Logs:`);
    result.triageLogs.forEach((l) => console.log(`  ${l}`));
}
runTest().catch((error) => {
    console.error("❌ End-to-End Verification failed:", error);
});
