# 📞 Zendesk Environment Integration Guide

This guide provides instructions to connect, configure, and seed **Zendesk Support** with the **Incident Bridge** workspace.

---

## 🛠️ Step 1: Generate API Credentials

Incident Bridge requires a Zendesk Admin API token to query customer tickets and sync automated communications drafts as internal notes.

1. Log into your **Zendesk Admin Center** (`https://your-subdomain.zendesk.com/admin`).
2. Navigate to **Apps and integrations > APIs > Zendesk API**.
3. Under the **Settings** tab, ensure **Token access** is set to **Enabled**.
4. Click **Add API token**.
5. Give the token a description (e.g., `Incident Bridge Agent`) and click **Save**.
6. **Copy the generated API token** immediately (it will not be shown again).

---

## ⚙️ Step 2: Configure Environment Variables

Add the following Zendesk variables into your `.env` file:

```ini
ZENDESK_SUBDOMAIN=your-subdomain        # The prefix of your Zendesk URL (e.g. 'company' from 'company.zendesk.com')
ZENDESK_EMAIL=sre-admin@company.com     # Your Zendesk admin login email address
ZENDESK_API_TOKEN=XXXX                  # The API Token copied in Step 1
```

---

## 🎪 Step 3: Run Zendesk Mock Ticket Seeding

To properly demonstrate the **SRE Triage Agent**'s risk-exposure matrix during a Sev-1 outage, you need a realistic pool of open Zendesk support tickets.

We provide an automated script to seed realistic, high-fidelity customer support tickets (e.g., complaints about failed checkout errors, double charges, and webhook validation mismatches) tagged for specific simulated merchants.

Run the following command in the root folder of the project to seed tickets:

```bash
node scripts/create_tickets.js
```

This will automatically:
- Connect to your Zendesk environment using the `.env` credentials.
- Create 10-12 realistic customer support tickets with tags matching our merchant list (such as `merchant:shopstream`, `merchant:retailflow`, etc.).
- Mark them as open, ready to be indexed by the SRE Triage Agent's background scan!
