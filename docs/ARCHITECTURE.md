# 🏗️ Incident Bridge: Engineering Architecture Atlas

This document outlines the technical design patterns, data models, state flows, and import boundaries of the **Incident Bridge** repository. It serves as an authoritative guide for both developers and AI agents to maintain architectural integrity during feature modifications.

---

## 📂 System File Hierarchy & Boundaries

Incident Bridge is a hybrid, full-stack TypeScript project consisting of a **compiled Node.js Express backend** and a **Vite-bundled React single-page application (SPA)**.

```mermaid
graph TD
    subgraph Frontend [React SPA - Vite]
        FE_App[src/frontend/src/App.tsx]
        FE_CSS[src/frontend/src/index.css]
    end

    subgraph Backend [Express - Node.js]
        BE_Entry[src/index.ts]
        BE_Router[src/routes/demo.ts]
        BE_Agents[src/agents/triage.ts]
        BE_Services[src/services/firebase.ts]
    end

    FE_App -->|REST API Requests| BE_Router
    BE_Router -->|State Operations| BE_Services
    BE_Router -->|Agent Scans| BE_Agents
    BE_Services -->|Persistence| Firestore[(Cloud Firestore)]
```

### ⚠️ Critical Compilation & Import Rules (CommonJS vs. Vite Bundler)
The repository is split into two module resolver contexts:
1. **Backend (Node.js CommonJS)**:
   * **Rule**: The backend uses CommonJS (`tsconfig.json` `module: "CommonJS"`). All local file imports *must omit* trailing extensions.
   * *Correct*: `import { runTriageAgent } from './agents/triage';`
   * *Incorrect*: `import { runTriageAgent } from './agents/triage.js';`
2. **Frontend (Vite TypeScript Bundler)**:
   * **Rule**: All local file imports *must omit* trailing extensions.
   * *Correct*: `import App from './App';`
   * *Incorrect*: `import App from './App.tsx';`

---

## 🗄️ Firestore Database & Schema Models

All incident states and agent-generated logs are persisted inside **Cloud Firestore**. AI agents updating state transitions must strictly conform to these exact TypeScript interfaces defined in `src/services/firebase.ts`:

### 1. Incident Document Schema
```typescript
export interface Incident {
  id: string;                         // Standard format: DEMO-XXXX
  state: 'EVALUATING' | 'PENDING_APPROVAL' | 'EXECUTING' | 'RESOLVED';
  createdAt: any;                     // Firestore Timestamp
  slackMessageTs?: string;            // Slack thread identifier
  slackChannelId?: string;            // Slack channel target
  dynatraceContext: {
    ProblemID: string;
    ProblemTitle: string;
    ImpactedEntity: string;
    ImpactLevel: string;
    StartTime: string;
    RootCause: string;
    Tags?: string;
  };
  triageLogs?: string[];              // Raw chronological logs printed on retro SRE terminal
  checkCount?: number;                // Counter for adaptive sweeps (0, 1, 2, 3)
  lastCheckedAt?: number;             // Timestamp of the last passive ticket sweep
  triageResult?: {
    relatedTicketsCount: number;      // Count of strictly related customer complaints
    topOrganizations: string[];       // Impacted organizations
    probableCause: string;            // One-sentence technical summary
    relatedTicketIds: string[];       // Linked Zendesk ticket IDs
    relatedTickets?: any[];           // Serialized JSON of correlated tickets
    totalImpactedArr: number;         // Summarized ARR exposure
    activeComplainants: any[];        // Complainant account details (failing + ticket)
    proactiveCandidates: any[];       // Silent sufferer account details (failing + no ticket)
  };
  drafts?: {
    statusPage?: string;              // Markdown customer notification
    slackBriefing?: any;              // Serialized Slack-safe block layout
    zendeskReply?: string;            // Client reply template
    proactiveDms?: any[];             // AM notification templates with client copy
  };
}
```

---

## 🔄 State Machine & Lifecycles

Incidents transition deterministically through four states:

```mermaid
stateDiagram-v2
    [*] --> EVALUATING : Webhook received / Simulation triggered
    EVALUATING --> PENDING_APPROVAL : SRE Declaraton (Slack / UI) OR 5m Auto-Failsafe Triggered
    PENDING_APPROVAL --> EXECUTING : Support Lead & IC click "Approve"
    EXECUTING --> RESOLVED : Dynatrace Webhook posts RESOLVED
    RESOLVED --> [*]
```

1. **`EVALUATING`**: Triage loops poll Zendesk tickets and run the SRE Triage Agent every 10 seconds. SRE console logs accumulate.
2. **`PENDING_APPROVAL`**: The Drafting Agent compiles mult-channel updates. Communications are locked from dispatching.
3. **`EXECUTING`**: Approved drafts are pushed to Zendesk (creating master tickets, linking child tickets, syncing suggested notes) and Slack.
4. **`RESOLVED`**: Closes the incident, posts resolution briefings to threads, and frees the active dashboard workspace.

---

## 🔒 Security Gate Design & Authentication

To ensure the portal remains secure during public demonstrations, the backend implements a secure multi-layer gate:

1. **Domain Isolation (GSI)**:
   * Authenticated Google Identity Services (GSI) JSON web tokens are parsed and decoded on the backend.
   * Access is restricted strictly to email domains: `@google.com`, `@dynatrace.com`, `@devpost.com`, `@rapid-agent.devpost.com`.
   * Whitelisted individual external accounts are managed via the `ALLOWED_INDIVIDUAL_EMAILS` environment variable.
2. **Brute-Force Protected Bypass Passcode**:
   * Uses an in-memory IP tracker.
   * If a client submits more than **5 incorrect passcode attempts** within a **1-minute window**, the IP address is blocked.
   * Correct passcode matches the `DEMO_BYPASS_PASSCODE` configuration.

---

## ⚡ Guidelines for AI Engineers

When implementing changes or debugging issues:
* **Structured Output Schema**: Always use structured schemas (`GoogleGenAI` model config `responseSchema` and `responseMimeType: "application/json"`) when writing new cognitive agents. Never rely on raw regex text parsing of AI outputs.
* **Testing Changes**:
  * Run `npm run build` to verify clean builds on both layers.
  * Test script execution using `node scripts/clear_incidents.js` to clear environment state if Firestore gets bloated.
