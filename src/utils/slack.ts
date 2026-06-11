import { WebClient } from '@slack/web-api';

const isSlackMocked = () => {
  const token = process.env.SLACK_BOT_TOKEN;
  return !token || token.trim() === '' || token.includes('XXXX') || token.includes('mock') || token.startsWith('your-');
};

export const buildTriageMessage = (incidentId: string, problemContext: any, triageResult: any, isFinal: boolean = false) => {
  const timeChecked = new Date().toLocaleTimeString();
  
  const blocks: any[] = [
    {
      type: "header",
      text: {
        type: "plain_text",
        text: `🚨 Investigating Dynatrace problem ${incidentId} (${problemContext.ImpactedEntity || 'Unknown Service'})`,
        emoji: true
      }
    },
    {
      type: "context",
      elements: [
        {
          type: "mrkdwn",
          text: `*Updating continuously...* (Last checked ${timeChecked})`
        }
      ]
    },
    {
      type: "section",
      text: {
        type: "mrkdwn",
        text: `*Triage Scan Results:*\nScanned Zendesk tickets in last 15min → ${triageResult.relatedTicketsCount} likely related.\n*Top affected organizations:* ${triageResult.topOrganizations.join(', ') || 'None yet'}\n*Probable cause:* ${triageResult.probableCause}`
      }
    }
  ];

  if (triageResult.predictiveFinancialImpact) {
    const pfi = triageResult.predictiveFinancialImpact;
    const imminentBreachesText = pfi.imminentBreaches && pfi.imminentBreaches.length > 0
      ? pfi.imminentBreaches.map((b: any) => `• *${b.name}* (${b.tier}) — SLA: _${b.slaThreshold}_ | *Breaching in ${b.minutesRemaining} mins* (Penalty: _+$${b.contractualPenalty?.toLocaleString()}_)`).join('\n')
      : "• No imminent SLA breaches within the next 30 minutes.";

    blocks.push({
      type: "section",
      text: {
        type: "mrkdwn",
        text: `*🔮 Proactive SLA & Financial Decision Predictor:*\n_${pfi.executiveSlaSummary || 'No prediction summary available.'}_\n\n*Imminent SLA Breaches (<30m):*\n${imminentBreachesText}\n\n*Exposure Metrics:*\n• *Current ARR Exposure:* \`$${pfi.currentExposure?.toLocaleString()}\`\n• *Predicted SLA Penalties (+15m):* \`+$${pfi.predictedSlaPenalties15m?.toLocaleString()}\`\n• *Predicted SLA Penalties (+30m):* \`+$${pfi.predictedSlaPenalties30m?.toLocaleString()}\``
      }
    });
  }

  if (triageResult.suggestedRunbooks && triageResult.suggestedRunbooks.length > 0) {
    const runbooksMarkdown = triageResult.suggestedRunbooks.map((rb: any) => {
      return `• *${rb.title}* (Downtime: _${rb.estimatedDowntime}_ | Risk: _${rb.risk}_)\n  Action: \`${rb.action}\``;
    }).join('\n');
    blocks.push({
      type: "section",
      text: {
        type: "mrkdwn",
        text: `*🛠️ AI-Suggested Remediation Runbooks:*\n${runbooksMarkdown}`
      }
    });
  }

  if (!isFinal) {
    blocks.push({
      type: "actions",
      elements: [
        {
          type: "button",
          text: {
            type: "plain_text",
            text: "Declare Incident",
            emoji: true
          },
          style: "danger",
          value: JSON.stringify({ action: "declare", incidentId })
        }
      ]
    });
  } else {
     blocks.push({
      type: "section",
      text: {
        type: "mrkdwn",
        text: `✅ *Incident Declared by SRE. Drafting customer communications...*`
      }
    });
  }

  return { blocks, text: `Investigating ${incidentId}` };
};

export const postSlackMessage = async (channelId: string, message: any) => {
  if (isSlackMocked()) {
    console.log(`[Slack Mock] Simulated posting message to channel ${channelId}:`, JSON.stringify(message, null, 2));
    return { ts: Date.now().toString(), channel: channelId };
  }
  
  try {
    const token = process.env.SLACK_BOT_TOKEN;
    const client = new WebClient(token);
    const response = await client.chat.postMessage({
      channel: channelId,
      ...message
    });
    return { ts: response.ts as string, channel: response.channel as string };
  } catch (err) {
    console.error(`[Slack Error] Failed to post message to channel ${channelId}:`, err);
    throw err;
  }
};

export const updateSlackMessage = async (channelId: string, ts: string, message: any) => {
  if (isSlackMocked()) {
    console.log(`[Slack Mock] Simulated updating message ts ${ts} in channel ${channelId}:`, JSON.stringify(message, null, 2));
    return;
  }

  try {
    const token = process.env.SLACK_BOT_TOKEN;
    const client = new WebClient(token);
    await client.chat.update({
      channel: channelId,
      ts: ts,
      ...message
    });
  } catch (err) {
    console.error(`[Slack Error] Failed to update message ts ${ts} in channel ${channelId}:`, err);
    throw err;
  }
};

