import { WebClient } from '@slack/web-api';

const getSlackClient = () => {
  const token = process.env.SLACK_BOT_TOKEN;
  if (!token) {
    throw new Error('SLACK_BOT_TOKEN is missing');
  }
  return new WebClient(token);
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
  const client = getSlackClient();
  const response = await client.chat.postMessage({
    channel: channelId,
    ...message
  });
  return { ts: response.ts as string, channel: response.channel as string };
};

export const updateSlackMessage = async (channelId: string, ts: string, message: any) => {
  const client = getSlackClient();
  await client.chat.update({
    channel: channelId,
    ts: ts,
    ...message
  });
};

