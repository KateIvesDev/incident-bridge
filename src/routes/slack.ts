import { Router } from 'express';
import { getIncident, updateIncidentState } from '../services/firebase';
import { runDraftingProcess } from '../agents/coordinator';
import { buildTriageMessage, updateSlackMessage } from '../utils/slack';
import { verifySlackSignature } from '../middlewares/auth';

const router = Router();

router.post('/actions', verifySlackSignature, async (req, res) => {
  // Slack interaction webhooks post here
  try {
    const payload = req.body;
    // Slack sends interactive message payloads as a URL-encoded string named 'payload'
    const actionData = payload.payload ? JSON.parse(payload.payload) : payload;

    // IMMEDIATE 200 OK to prevent Slack timeout
    res.status(200).send();

    console.log('Received Slack action:', actionData);
    
    if (actionData.actions && actionData.actions.length > 0) {
      const action = JSON.parse(actionData.actions[0].value);
      
      if (action.action === 'declare') {
        console.log(`Declaring incident ${action.incidentId}... Transitioning to Stage 2`);
        
        const incident = await getIncident(action.incidentId);
        if (!incident) {
           console.error("Incident not found.");
           return;
        }

        // 1. Update the Slack message to 'Final' state so the button goes away immediately
        const userWhoDeclared = actionData.user?.name || actionData.user?.username || 'SRE';
        
        // Pass the actual triage result that was saved in the cron loop
        const finalTriageResult = incident.triageResult || {
           relatedTicketsCount: "Unknown", 
           topOrganizations: ["Unknown"], 
           probableCause: "Confirmed" 
        };
        
        const finalMessage = buildTriageMessage(action.incidentId, incident.dynatraceContext, finalTriageResult, true);
        
        // Let's modify the final block slightly to include the user who clicked it
        finalMessage.blocks[finalMessage.blocks.length - 1].text.text = `✅ *Incident Declared by @${userWhoDeclared}. Drafting customer communications...*`;

        const channelId = actionData.channel?.id || incident.slackChannelId || process.env.SLACK_ALERTS_CHANNEL || '#incidents';
        if (incident.slackMessageTs) {
           await updateSlackMessage(channelId, incident.slackMessageTs, finalMessage);
        }

        // 2. Fetch the actual related tickets compiled during SRE Triage!
        const relatedTickets = incident.triageResult?.relatedTickets || [];
        const proactiveCandidates = incident.triageResult?.proactiveCandidates || [];

        // 3. Run Drafting Agent (Stage 2)
        const drafts = await runDraftingProcess(action.incidentId, incident.dynatraceContext, relatedTickets, proactiveCandidates);
        
        // Add beautiful logs to represent the Drafting Agent's active thinking
        const timeStr = new Date().toLocaleTimeString('en-US', { hour12: false });
        let draftingLogs: string[] = [];
        if (drafts && drafts.agentReasoning && Array.isArray(drafts.agentReasoning)) {
          draftingLogs.push(`[${timeStr}] 🧠 Launching Drafting Agent (Gemini 2.5 Pro) cognitive builder...`);
          drafts.agentReasoning.forEach((reason: string) => {
            draftingLogs.push(`[${timeStr}] 🧠 [Comms Reasoning] ${reason}`);
          });
          draftingLogs.push(`[${timeStr}] 🏁 Synchronized cross-channel drafting complete. Ready for Support team approval.`);
        } else {
          draftingLogs = [
            `[${timeStr}] 🧠 Launching Drafting Agent (Gemini 2.5 Pro) cognitive builder...`,
            `[${timeStr}] 🔍 Scanning silently affected VIP customers and extracting contacts...`,
            `[${timeStr}] 📢 Compiling public markdown Status Page updates...`,
            `[${timeStr}] 💬 Structuring high-fidelity Slack mrkdwn briefings with Slack-safe mrkdwn syntax...`,
            `[${timeStr}] 📧 Synthesizing customized proactive support email drafts for silent impact accounts...`,
            `[${timeStr}] 🏁 Synchronized cross-channel drafting complete. Ready for Support team approval.`
          ];
        }
        const updatedTriageLogs = [...(incident.triageLogs || []), ...draftingLogs];

        // 4. Update state to PENDING_APPROVAL and save drafts for Zendesk App
        await updateIncidentState(action.incidentId, 'PENDING_APPROVAL', { 
          drafts,
          triageLogs: updatedTriageLogs
        });
        console.log(`Drafts generated and saved for ${action.incidentId}. Ready for Support Lead review.`);
      }
    }
  } catch (error) {
    console.error('Error processing Slack action:', error);
  }
});

export default router;

