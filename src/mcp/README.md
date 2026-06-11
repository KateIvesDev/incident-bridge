# 🔌 Model Context Protocol (MCP) Integration Guide

Welcome to the **Incident Bridge MCP Integration Guide**. This document outlines how our autonomous SRE and Drafting agents interface with external data silos—specifically **Dynatrace Grail** and **Zendesk Tickets**—using the **Model Context Protocol (MCP)**.

---

## 🏛️ Architecture Overview

```mermaid
graph TD
    subgraph Cognitive Layer
        SRETriage[SRE Triage Agent]
        Drafting[Drafting Agent]
    end

    subgraph MCP Transport Layer
        DT_Client[Dynatrace MCP Client]
        ZD_Client[Zendesk MCP Streamable HTTP Client]
    end

    subgraph Datastores
        Grail[(Dynatrace Grail DB)]
        ZD_SaaS[(Zendesk SaaS Platform)]
    end

    SRETriage --> DT_Client
    SRETriage --> ZD_Client

    DT_Client -->|Stateless JSON-RPC POST| Grail
    ZD_Client -->|Streamable HTTP Handshake| ZD_SaaS
```

Incident Bridge utilizes two distinct styles of MCP architectures to optimize system resource footprint, network traffic, and standards compliance.

---

## 🚀 1. Dynatrace MCP (Stateless Client)

The Dynatrace MCP integration is used to query real-time log telemetry, database exceptions, and transactional anomalies directly from **Dynatrace Grail**.

### ⚙️ Technical Details
* **Location**: [`src/mcp/dynatrace.ts`](./dynatrace.ts)
* **Style**: Stateless JSON-RPC HTTP client wrapper.
* **Mechanism**: Acts as a client talking directly to an external, pre-authenticated Dynatrace MCP Gateway (`DYNATRACE_MCP_URL`). Because the remote gateway orchestrates server tool discovery and schema negotiation, our local client connects statelessly using short-lived standard `fetch()` HTTP POST requests. 

### 🛠️ Exposed Tools
#### `execute-dql` (or `execute_dql_query`)
* **Input Parameters**: `dqlQueryString` (string)
* **Description**: Queries live Grail log entries for the `payment-service` to find exact account failures and failing merchant IDs.
* **SRE Query Example**:
  ```sql
  fetch logs, from: -30m 
  | filter service.name == "payment-service" and log.level == "ERROR" 
  | fields timestamp, content, merchant.id, error.type
  ```

### 🟢 Offline Fallback / Failover Mode
If `DYNATRACE_MCP_URL` or `DYNATRACE_MCP_TOKEN` are not configured, the system automatically falls back to generating **high-fidelity simulated Grail telemetry records**. This ensures judges and offline developers can run full, interactive SRE workspace simulations with zero external dependencies.

---

## 📥 2. Zendesk MCP (In-Process Streamable HTTP Server)

The Zendesk MCP integration is used to pull and analyze customer support tickets and map organizational account managers to silent sufferers.

### ⚙️ Technical Details
* **Location**: 
  * Server: `src/mcp/zendeskServer.ts`
  * Client: `src/mcp/zendesk.ts`
* **Style**: In-process fully compliant Streamable HTTP transport.
* **Mechanism**: Leverages the official `@modelcontextprotocol/sdk`'s non-deprecated `StreamableHTTPServerTransport` and `StreamableHTTPClientTransport` to mount an in-process MCP Server (`incident-bridge-zendesk-mcp`). It listens on `/mcp/zendesk` for unified Streamable HTTP GET/SSE and POST requests, completely eliminating deprecated legacy transports.

### 🛠️ Exposed Tools
#### 1. `search_tickets_by_time`
* **Input Parameters**: `start_time` (ISO 8601 string), `end_time` (ISO 8601 string)
* **Description**: Retrieves Zendesk support tickets created within the specified timeframe.

#### 2. `lookup_organization_am`
* **Input Parameters**: `account_id` (string - e.g. `'shopstream'`, `'nexcart'`)
* **Description**: Matches the failing account/merchant ID against Zendesk Organization records to extract contract tiers, ARR values, client contacts, and assigned Account Manager details.

---

## ⚡ Connection Pooling & Performance Tuning

To guarantee enterprise-grade system stability and keep the Node.js event loop free of socket bottlenecks, we implemented **Transport Connection Pooling** for stateful MCPs:

> [!IMPORTANT]
> **Connection Leak Protection**: Streamable HTTP and SSE connections consume socket descriptors and event-listener loops. 
> To prevent memory leaks, we **cache and reuse** the connected Zendesk MCP Client connection globally inside `src/mcp/zendesk.ts`. The application establishes exactly **one** persistent transport socket on the first triage scan, completely eliminating connection churn and keeping local CPU footprint at near-zero.
