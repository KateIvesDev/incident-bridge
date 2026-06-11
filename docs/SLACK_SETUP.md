# 💬 Slack Environment Integration Guide

This guide provides step-by-step instructions to create and integrate a custom **Slack App** for real-time incident notifications, interactive SRE buttons, and threaded communication updates.

---

## 🛠️ Step 1: Create a Slack App

1. Go to the [Slack App Directory console](https://api.slack.com/apps) and click **Create New App**.
2. Select **From scratch**.
3. Name your app (e.g., `Incident Bridge`) and select the workspace you want to deploy it to. Click **Create App**.

---

## 🔑 Step 2: Configure Bot User Scopes

To allow the SRE Agent to post rich layouts (Block Kit), listen for declaration clicks, and write threaded replies:

1. In the app settings sidebar, click on **OAuth & Permissions**.
2. Scroll down to **Scopes > Bot Token Scopes** and add the following scopes:
   *   `chat:write`: Required to post new alert blocks, SRE summaries, and approved outreach updates.
   *   `chat:write.public`: Allows the app to post in public channels without needing to join them first.
   *   `channels:read`: Required to find and list channels in the workspace.
   *   `groups:read`: Allows listing private channels.

3. Scroll up to the top of the **OAuth & Permissions** page and click **Install to Workspace**.
4. Confirm permissions and authorize the app.
5. **Copy the Bot User OAuth Token** (starts with `xoxb-`).

---

## ⚙️ Step 3: Configure Environment Variables

Create or update the Slack section of your `.env` file:

```ini
SLACK_BOT_TOKEN=xoxb-XXXX-XXXX-XXXX     # The Bot User OAuth Token copied in Step 2
SLACK_ALERTS_CHANNEL=#incidents         # The Slack channel name or ID where alerts are dispatched
```

---

## 📌 Step 4: Add Bot to Channel

In your Slack workspace:
1. Create or open the target alerts channel (e.g., `#incidents`).
2. Type `/invite @Incident Bridge` (or the name of your Slack app) and hit enter.
3. This adds the bot to the channel so it can write rich Block Kit cards and thread updates to SRE alerts!
