# 👑 Dynatrace Environment Integration Guide

This guide provides step-by-step instructions to configure and integrate Dynatrace with the **Incident Bridge** platform.

Incident Bridge uses Dynatrace for two primary purposes:
1. **Sending Mock Telemetry In (Classic APIs)**: Creating mock devices, ingesting alert events, and pushing transaction logs into Grail.
2. **Querying Telemetry Out (Platform MCP & Grail)**: Using the Model Context Protocol (MCP) and Dynatrace Query Language (DQL) to run automated SRE triage sweeps.

---

## 🛠️ Step 1: Endpoint & Ingestion Setup

To enable mock alert ingestion, configure the following values in your `.env` file:

```ini
DYNATRACE_ENDPOINT=https://your-tenant.live.dynatrace.com # Your Dynatrace Tenant URL
DYNATRACE_API_TOKEN=dt0c01.XXXX.XXXX                    # Classic API token
```

### Required Classic API Token Scopes (`dt0c01.`)
Create a **Classic Access Token** under **Settings > Integration > Dynatrace API** with the following specific scopes:
*   `entities.write`: Required to register custom mock servers/devices in the entity directory.
*   `events.ingest`: Required to push custom Sev-1 alert problem events into your Dynatrace problem feed.
*   `logs.ingest`: Required to ingest structured transaction logs containing merchant failure fields into the Grail database.
*   `bizevents.ingest`: Required to ingents bizevents containing merchant context into the Grail database.
---

## ⚡ Step 2: Platform MCP & Grail Setup

To enable the SRE Agent to run live DQL queries via the MCP Server, configure these values in your `.env` file:

```ini
DYNATRACE_MCP_URL=https://your-tenant.apps.dynatrace.com/platform-reserved/mcp-gateway/v0.1/servers/dynatrace-mcp/mcp
DYNATRACE_MCP_TOKEN=dt0s16.XXXX.XXXX                     # Platform Token
```

### Required Platform Token Scopes (`dt0s16.`)
Create a **Platform Token** (OAuth Client/Service User token) with the following **7 scoped permissions** to run DQL securely under the Principle of Least Privilege:

#### 1. MCP Gateway Connection Scopes
*   `mcp-gateway:servers:invoke`: Required to execute tools and actions via the Dynatrace MCP Gateway.
*   `mcp-gateway:servers:read`: Required to discover and query the list of active MCP tools on the server.

#### 2. Grail Data Lakehouse Read Scopes
*   `storage:logs:read`: Required to query error logs in Grail via DQL to find specific merchant failure counts.
*   `storage:events:read`: Required to query active problem event details from the Davis AI event bus.
*   `storage:bizevents:read`: Highly recommended. Enables the Drafting Agent to query Business Events (Bizevents) for financial loss calculations.
*   `storage:metrics:read`: Enabled for querying performance telemetry (like connection/CPU rate trends) inside the explorer.
*   `storage:entities:read`: Enabled for matching database hosts with custom device topology records.

---

## 🎯 Verification Query
Once configured, you can verify your platform token's DQL access by running the following query in the **DQL Explorer** on your Incident Bridge dashboard:

```sql
fetch logs, from: -30m 
| filter service.name == "payment-service" and log.level == "ERROR" 
| fields timestamp, content, merchant.id, error.type
```
If you encounter a `403 Forbidden` error, verify that the `storage:logs:read` scope has been correctly assigned to your platform token.

---

## 🔒 Step 3: Production Webhook Security Setup

To enable Dynatrace to proactively trigger Incident Bridge on live production incidents, you must configure a secured **Problem Notification Webhook** in your Dynatrace tenant.

### 1. Set the Webhook Secret Env Variable
Generate a strong random token and set it in your production server environment variables:
```ini
DYNATRACE_WEBHOOK_SECRET=your-secure-webhook-secret-token
```
*(If unset, the application will log a warning and run in a convenient "offline bypass" mode for local development.)*

### 2. Add Webhook Notification in Dynatrace
1. Go to your **Dynatrace Tenant**.
2. Navigate to **Manage > Settings > Integration > Problem notifications**.
3. Click **Add notification**.
4. Set **Notification type** to `Custom Integration`.

### 3. Configure URL & Security Headers
*   **Display name**: `SRE Incident Bridge Webhook`
*   **Webhook URL**: Enter your deployed production alert URL:
    `https://your-incident-bridge-domain.com/dynatrace/problem`
*   **Additional HTTP headers**: Click **Add header** to enforce authentication:
    *   **Header name**: `Authorization`
    *   **Header value**: `Bearer your-secure-webhook-secret-token` *(Must match your environment's `DYNATRACE_WEBHOOK_SECRET`)*

### 4. Custom Payload JSON Template
Under the **Custom Payload** block, paste the following JSON schema. This matches the exact structure required by our SRE Triage Agent:

```json
{
  "ProblemID": "{ProblemID}",
  "State": "{State}",
  "ProblemTitle": "{ProblemTitle}",
  "ImpactedEntity": "{ImpactedEntity}",
  "ImpactLevel": "{ImpactLevel}",
  "StartTime": "{StartTime}",
  "RootCause": "{RootCause}",
  "Tags": "{Tags}"
}
```

### 5. Link Alerting Profile & Test
1. Set the **Alerting profile** to filter which incidents (e.g., `Production-Sev-1`) should trigger the bridge.
2. Click **Test integration** to verify the handshake and HTTP bearer authorization headers.
3. Click **Save**. Your bridge is now securely integrated with Dynatrace under a Zero-Trust architecture!

