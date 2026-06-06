# ♊ Google Gemini & Cloud Integration Architecture

Welcome to the **Incident Bridge** developer and judge guide. This project is built from the ground up to showcase the deep synergy, speed, and safety of the **Google Cloud and Gemini Ecosystem**. 

This document serves as a guide for both **Hackathon Judges** and **AI Coding Agents** to understand the integration layers, configuration keys, and model deployments.

---

## 🏛️ The Google Technology Stack

We leverage a fully integrated, multi-layered Google technology stack to power our secure, real-time SRE Incident Workspace:

```mermaid
graph TD
    subgraph Identity & Access
        GSI[Google Identity Services / GSI OAuth] -->|ID Token JWT| AuthGateway[Express requireAuth Middleware]
    end

    subgraph Cognitive Intelligence Layer
        AgentSDK[Antigravity Agentic SDK] -->|Low-Latency Diagnostics| Flash[Gemini 2.5 Flash]
        AgentSDK -->|Strict Reasoning & Complex Briefs| Pro[Gemini 2.5 Pro]
    end

    subgraph Data & Telemetry Lakehouse
        Firestore[(Google Cloud Firestore)] -->|Real-Time Sync| UI[Vite React SRE Dashboard]
    end

    subgraph Production Cloud Runtime
        GCR[Google Cloud Run / App Hosting] -->|Serves Backend & Client| Browser[Judge Web Browser]
    end

    AuthGateway --> AgentSDK
    Flash --> Firestore
    Pro --> Firestore
```

---

## ⚡ 1. Cognitive Layer: Gemini Model-to-Task Mapping

We map different Gemini models to specific agent tasks to maximize the **latency-to-intelligence ratio**, optimizing both operational speed and cloud costs:

| Google Model | Assigned Role | Justification & Strengths |
| :--- | :--- | :--- |
| 🚀 **`gemini-2.5-flash`** | **SRE Triage Agent** | **Low-latency, high throughput, and native multimodality**. Perfect for parsing large streams of transactional logs, executing rapid semantic classifications on Zendesk support tickets, and generating real-time logs for our monospaced diagnostic console. |
| 🧠 **`gemini-2.5-pro`** | **Drafting Agent** | **High-reasoning, deep structural accuracy**. Ideal for drafting complex, synchronized markdown communications across different platforms (Slack `mrkdwn` blocks, public Status Page alerts, and Zendesk template emails) while maintaining strict brand tone guidelines. |

---

## 🛡️ 2. Identity Layer: Google Sign-In & JWT Auth

We utilize **Google Identity Services (GSI)** to establish enterprise-grade, zero-trust access:
*   **Secure Client Initialization**: Google GSI is loaded natively in the client browser using the `googleClientId` bootstrapping config.
*   **Cryptographic ID Token Verification**: The Google OAuth ID Token (JWT) is transmitted securely via the `Authorization: Bearer <JWT>` header on every backend API request.
*   **Domain & Email Whitelisting**: Our backend Express middleware decodes the JWT signature and enforces strict whitelist validation:
    *   **Approved Domains**: `@google.com`, `@dynatrace.com`, `@devpost.com`, `@rapid-agent.devpost.com`
    *   **Individual Whitelisting**: Managed securely via the `ALLOWED_INDIVIDUAL_EMAILS` environment variable.

---

## 🗄️ 3. Data Layer: Google Cloud Firestore

**Cloud Firestore** provides the real-time synchronization backbone of our distributed workspace:
*   **Live Triage Feed**: Triage steps, Dynatrace log analyses, and cognitive evaluations are streamed instantly to Firestore's `triageLogs` collection.
*   **State Machine Synchronization**: The UI automatically updates as the incident state transitions from `EVALUATING` to `PENDING_APPROVAL`, `EXECUTING`, and `RESOLVED`, synchronizing SRE leads and Customer Support leads concurrently.
*   **Cost-Optimized Reads/Writes**: All queries are strictly indexed and capped with limits (`limit(10)`) to maintain nominal read metrics and zero idle operational expenses.

---

## ☁️ 4. Hosting Layer: Google Cloud Run & App Hosting

The application is prepared for seamless, containerized deployment:
*   **Docker Containerization**: The standard `Dockerfile` compiles the Vite React frontend and mounts the Node.js Express server inside a secure, lightweight container.
*   **Cloud Run Scalability**: Deploys in seconds to Google Cloud Run, scaling down to absolute zero instances when inactive to eliminate hosting costs completely.

---

## 📋 Hackathon Reviewer & Agent Quickstart

### Environment Variable Checklist
To run the live Google-connected integration, configure the following keys inside your `.env` file:

```env
# 1. Google Gemini API Configuration
GEMINI_API_KEY=AIzaSy...

# 2. Google Identity OAuth
GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
ALLOWED_INDIVIDUAL_EMAILS=judge@google.com,reviewer@devpost.com

# 3. Google Cloud Firestore Credentials
FIREBASE_PROJECT_ID=your-gcp-project-id
# (Firebase Admin SDK automatically resolves credentials locally via ADC or service-account.json)
```

### Verification & Testing Commands
Validate the compilation and run the local verification suite:

```bash
# 1. Compile Client and Backend
npm run build

# 2. Run the Security & Auth Middleware Tests
npx ts-node tests/test_middlewares.ts

# 3. Spin up local development server
npm run dev
```
