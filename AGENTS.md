# 🧠 Multi-Agent Cognitive Architecture & MCP Integrations

Incident Bridge utilizes a **Multi-Agent Cognitive System** coordinated by **Google Gemini** models and integrated via the **Model Context Protocol (MCP)**. This document outlines how these agents interact, query telemetry databases, process support tickets, and automate complex SRE resolution flows.

---

## 🏛️ Cognitive Agent Layout

```mermaid
graph TD
    subgraph Cognitive Layer
        Coordinator[Triage Coordinator Agent]
        SRETriage[SRE Triage Agent]
        Drafting[Drafting Agent]
    end

    subgraph MCP Gateway Layer
        DT_MCP[Dynatrace MCP Server]
        ZD_MCP[Zendesk MCP Server]
    end

    subgraph Data & Telemetry Lakehouses
        Grail[(Dynatrace Grail DB)]
        ZD_API[(Zendesk Tickets DB)]
    end

    Coordinator -->|Invokes| SRETriage
    Coordinator -->|Invokes| Drafting

    SRETriage -->|DQL Queries| DT_MCP
    SRETriage -->|Search Tickets| ZD_MCP

    DT_MCP -->|Logs API| Grail
    ZD_MCP -->|Tickets API| ZD_API
```

---

## 👥 Core Agent Roles & Responsibilities

### 1. Triage Coordinator Agent
* **Purpose**: Orchestrates the state lifecycle of an active incident in Firestore.
* **Key Tasks**:
  * Receives incoming webhooks from Dynatrace alerting of live system failures.
  * Initiates the background fast-polling loops and registers the SRE Triage Agent.
  * Manages the transition from `EVALUATING` to `PENDING_APPROVAL` and registers communication drafts.
  * Handles the **5-minute auto-declaration failsafe** if real SREs are delayed or away from Slack.

### 2. SRE Triage Agent
* **Purpose**: Computes business impact exposure and aligns infrastructure logs with active customer feedback.
* **Key Tasks**:
  * Formulates a specialized **Dynatrace Query Language (DQL)** query and executes it against Grail via the **Dynatrace MCP Server** (`execute-dql` tool) to find exact accounts failing.
  * Downloads support tickets filed within the last 36 hours using the **Zendesk MCP Server** (`search_tickets_by_time` tool).
  * Executes a semantic evaluation of support tickets via **Gemini 2.5 Flash** to isolate tickets strictly related to the payment/checkout or gateway domain, filtering out irrelevant noise.
  * Matches the log-ingested failing merchant IDs with ticket submitter tags:
    * **🔴 Active Complainants**: Accounts showing errors in Grail telemetry *and* who have opened a Zendesk support ticket.
    * **🟢 Silent Sufferers**: Accounts showing errors in Grail telemetry *but* who have not complained in Zendesk yet.
  * Maps business details (tiers, ARR values, client contacts) to calculate total portfolio exposure (impacted ARR).
  * Continuously publishes step-by-step logic events directly to `triageLogs` to render on the monospaced terminal.

### 3. Drafting Agent
* **Purpose**: Generates high-fidelity, synchronized communications across multiple notification channels.
* **Key Tasks**:
  * Utilizes **Gemini 2.5 Pro** to guarantee deep analytical reasoning, maintaining standard brand tones and formatting requirements.
  * Compiles:
    * **Public Status Page Update**: Clear, user-friendly markdown logs.
    * **Internal Slack Briefing**: Formatted strictly with Slack-safe `mrkdwn` blocks.
    * **Zendesk Reassurance Templates**: Pre-structured emails designed to update affected clients.
    * **Proactive AM DMs**: Direct Slack notifications to Account Managers of high-value silent sufferers, equipped with pre-staged email copy.
    * **Master Parent Ticket**: Outlines parent-child ticket configurations.

---

## ⚡ Model-to-Task Mapping Strategy

Different models are mapped to specific agent pipelines to guarantee optimal performance, speed, and intelligence ratios:

| Model | Assigned Agent | Justification |
| :--- | :--- | :--- |
| **`gemini-2.5-flash`** | **SRE Triage Agent** | **Low latency, high throughput**. Perfect for parsing large arrays of log JSON-RPC structures, running rapid ticket classifications, and generating 10-second polling console logs without causing UI lag. |
| **`gemini-2.5-pro`** | **Drafting Agent** | **High reasoning, strict structure**. Ideal for drafting long-form synchronized text across diverse platforms, maintaining tone constraints, and rendering complex Slack block layout templates correctly. |

---

## 🌉 Model Context Protocol (MCP) Tool Mapping

Our agents utilize raw MCP tools to query external datastores safely and securely:

### 1. Dynatrace MCP Server
Exposes capabilities to read and query the active telemetry database:
* **Tool**: `execute-dql`
  * **Input Parameters**: `dqlQueryString` (string)
  * **Behavior**: Hits Dynatrace Grail and returns raw log records, system events, and metrics.
  * **Example SRE Query**:
    ```sql
    fetch logs, from: -30m 
    | filter service.name == "payment-service" and log.level == "ERROR" 
    | fields timestamp, content, merchant.id, error.type
    ```

### 2. Zendesk MCP Server
Exposes operations to search and manipulate active support tickets:
* **Tool**: `search_tickets_by_time`
  * **Input Parameters**: `start_time` (ISO string), `end_time` (ISO string)
  * **Behavior**: Fetches Zendesk support tickets created within the specified timeframe.
* **Tool**: `update_ticket_notes`
  * **Input Parameters**: `ticket_id` (integer), `note` (string)
  * **Behavior**: Appends private comments (suggested replies) directly inside Zendesk.

---

## 📈 Algorithmic Logic: Proactive Risk Matrix

The SRE Triage Agent performs the following set intersection logic on every polling cycle:

$$\text{Failing Telemetry Accounts } (T) = \text{Set of Merchant IDs extracted from Grail log errors}$$
$$\text{Complainant Accounts } (C) = \text{Set of Merchant IDs extracted from Zendesk ticket tags}$$

$$\text{Active Complainants} = T \cap C$$
$$\text{Silent Sufferers} = T \setminus C$$

$$\text{Total Business Exposure} = \sum_{m \in T} \text{ARR}(m)$$

---

## 🔄 Passive Decay Polling Design

Support tickets arrive progressively over time. Continuously hitting external APIs is highly resource-intensive. To resolve this, we engineered an **Adaptive Decaying Scheduler**:

1. **Cycle 1 (2-Minute Mark)**: Silent, passive ticket check. If a late complaint arrives, recalculate risk matrix, write a telemetry log, and update Slack blocks.
2. **Cycle 2 (5-Minute Mark)**: Checks again. Decays frequency.
3. **Cycle 3 (10-Minute Mark)**: Final checks. Decays frequency, then goes idle.

This ensures late tickets are captured dynamically with minimal API overhead.
