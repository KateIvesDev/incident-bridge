import { GoogleGenAI, Type, Schema } from '@google/genai';
import { lookupOrganizationAm } from '../services/zendesk.js';
import { executeDqlQuery } from '../mcp/dynatrace.js';

const DraftSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    statusPage: { type: Type.STRING, description: "Markdown for the public status page" },
    slackBriefing: { type: Type.STRING, description: "Slack message for internal AMs/Support" },
    zendeskReplies: { type: Type.STRING, description: "Template reply for Zendesk tickets" },
    proactiveDms: { 
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          amEmail: { type: Type.STRING },
          message: { type: Type.STRING }
        }
      }
    },
    zendeskMasterTicket: {
      type: Type.OBJECT,
      properties: {
        subject: { type: Type.STRING },
        description: { type: Type.STRING }
      }
    }
  },
  required: ["statusPage", "slackBriefing", "zendeskReplies", "proactiveDms", "zendeskMasterTicket"]
};

export const runDraftingAgent = async (ai: GoogleGenAI, incidentId: string, dynatraceContext: any, relatedTickets: any[]) => {
  console.log(`Running Drafting Agent for ${incidentId}...`);
  const model = 'gemini-2.5-pro';

  // 1. Fetch live problem context from Dynatrace MCP
  let liveDynatraceContext = null;
  try {
    const query = `fetch events | filter event.kind == "PROBLEM" | sort timestamp desc | limit 5`;
    liveDynatraceContext = await executeDqlQuery(query);
    console.log(`[Drafting] Fetched live context from Dynatrace MCP`);
  } catch (e) {
    console.log(`[Drafting] Dynatrace MCP not ready or failed. Using webhook context.`);
  }

  // In a real implementation, we would query Dynatrace MCP for bizevents here
  const mockBizeventsImpact = [
    { accountId: "Acme Corp", failedTransactions: 3 }
  ];

  // Lookup AMs for silently affected accounts using our Zendesk service
  const silentlyAffectedWithAms = await Promise.all(
    mockBizeventsImpact.map(async (event) => {
      try {
        const orgInfo = await lookupOrganizationAm(event.accountId);
        return {
          ...event,
          accountManagerEmail: orgInfo ? orgInfo.account_manager_email : "unknown"
        };
      } catch (e) {
        return { ...event, accountManagerEmail: "unknown" };
      }
    })
  );

  const prompt = `
    You are an Incident Communications Expert.
    
    Incident Context (from Webhook):
    ${JSON.stringify(dynatraceContext)}

    Dynatrace Live MCP Context (Recent Problems):
    ${JSON.stringify(liveDynatraceContext || "N/A")}
    
    Correlated Support Tickets:
    ${JSON.stringify(relatedTickets)}
    
    Silently Impacted Customers (with AM info):
    ${JSON.stringify(silentlyAffectedWithAms)}
    
    Draft five communications/items:
    1. A public status page update (Markdown).
    2. An internal Slack briefing for Support teams. IMPORTANT: You must use Slack's \`mrkdwn\` format for bolding (e.g., *bold text*, not **bold text**) and italics (e.g., _italic text_) in this Slack briefing! Standard markdown will not render correctly in Slack.
    3. A template response to send to the users who filed the correlated Zendesk tickets.
    4. Proactive Slack DMs to each Account Manager (from the Silently Impacted Customers list), giving them a draft email they can send to their specific customer.
    5. A Zendesk "Master Problem Ticket" (subject and description) that will be created to track this incident and to which all the correlated Zendesk tickets will be linked.
  `;

  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: DraftSchema,
    }
  });

  if (response.text) {
      return JSON.parse(response.text);
  }
  return {};
};
