import { GoogleGenAI, Type, Schema } from '@google/genai';
import { lookupOrganization } from '../services/zendesk.js';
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
    proactiveTickets: {
      type: Type.ARRAY,
      description: "Custom proactive support tickets to open in Zendesk for each of the silent impact accounts who are affected but haven't complained yet.",
      items: {
        type: Type.OBJECT,
        properties: {
          merchantId: { type: Type.STRING, description: "The lower-case merchant id matching one of the silent impact accounts (e.g. 'shopstream', 'retailflow', 'nexcart', 'bloom')" },
          subject: { type: Type.STRING, description: "A high-fidelity, customized professional subject line for this specific customer" },
          body: { type: Type.STRING, description: "A comprehensive, empathetic, customized professional support email body explaining what issues we detected from telemetry, their current impact, and stating that our SRE team is actively working on it. Address them by name and keep the tone professional and reassuring." }
        },
        required: ["merchantId", "subject", "body"]
      }
    },
    zendeskMasterTicket: {
      type: Type.OBJECT,
      properties: {
        subject: { type: Type.STRING },
        description: { type: Type.STRING }
      }
    },
    agentReasoning: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "A list of 4-6 detailed cognitive steps explaining the Drafting Agent's reasoning, tone selection, and specific customization logic for the drafts."
    }
  },
  required: ["statusPage", "slackBriefing", "zendeskReplies", "proactiveDms", "proactiveTickets", "zendeskMasterTicket", "agentReasoning"]
};

export const runDraftingAgent = async (
  ai: GoogleGenAI, 
  incidentId: string, 
  dynatraceContext: any, 
  relatedTickets: any[], 
  proactiveCandidates: any[] = []
) => {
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

  const prompt = `
    You are an Incident Communications Expert.
    
    Incident Context (from Webhook):
    ${JSON.stringify(dynatraceContext)}

    Dynatrace Live MCP Context (Recent Problems):
    ${JSON.stringify(liveDynatraceContext || "N/A")}
    
    Correlated Support Tickets:
    ${JSON.stringify(relatedTickets)}

    Silent Impact (Proactive Ticket Candidates):
    ${JSON.stringify(proactiveCandidates)}
    
    Draft six communications/items:
    1. A public status page update (Markdown).
    2. An internal Slack briefing for Support teams. IMPORTANT: You must use Slack's \`mrkdwn\` format for bolding (e.g., *bold text*, not **bold text**) and italics (e.g., _italic text_) in this Slack briefing! Standard markdown will not render correctly in Slack.
    3. A template response to send to the users who filed the correlated Zendesk tickets.
    4. Proactive Slack DMs to each Account Manager (from the Silently Impacted Customers list), giving them a draft email they can send to their specific customer.
    5. Customized proactive Zendesk support tickets (subject and body) for each merchant in the "Silent Impact (Proactive Ticket Candidates)" list.
       - Each entry in 'proactiveTickets' MUST have 'merchantId' set to their lower-case 'id' (e.g., 'shopstream' or 'retailflow').
       - Craft a professional, empathetic, and tailored notification explaining that our active monitoring systems flagged anomalies with checkout/gateway errors, and our SRE teams are proactively troubleshooting on their behalf. Reassure them that we are on it.
    6. A Zendesk "Master Problem Ticket" (subject and description) that will be created to track this incident and to which all the correlated Zendesk tickets will be linked.
    7. An "agentReasoning" list containing 4-6 step-by-step cognitive steps explaining your exact reasoning, tone selection, and specific customization/personalization logic for these cross-channel communications.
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
    try {
      return JSON.parse(response.text);
    } catch (parseErr) {
      console.error("[Drafting] Failed to parse Gemini response:", parseErr);
    }
  }

  // Robust fallback
  return {
    statusPage: "Investigation active. Checkout/Payment infrastructure is experiencing localized errors.",
    slackBriefing: "⚠️ *Alert:* Drafting process failed. Using default template communication.",
    zendeskReplies: "Thank you for contacting support. Our team is actively investigating this.",
    proactiveDms: [],
    proactiveTickets: proactiveCandidates.map(cand => ({
      merchantId: cand.id,
      subject: `[Proactive Support] Transaction issues detected for ${cand.name}`,
      body: `Our active telemetry systems have detected elevated transaction failure rates or error loops affecting your merchant account (${cand.name}).`
    })),
    zendeskMasterTicket: {
      subject: `Master Ticket: Multi-merchant telemetry error exceptions under investigation`,
      description: "Automated tracking for ongoing checkout service failures."
    },
    agentReasoning: [
      "Detected outage declaration trigger. Bypassed live Gemini draft synthesis due to parse error.",
      "Initialized cross-channel drafting templates with fail-safe values.",
      "Synchronized public status page updates and structured SRE alert briefs.",
      "Synthesized proactive notification bodies for silent impact accounts."
    ]
  };
};
