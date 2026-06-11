import { Router } from 'express';
import { createIncident, getIncident, updateIncidentState } from '../services/firebase';
import { buildTriageMessage, postSlackMessage } from '../utils/slack';
import { verifyDynatraceWebhook } from '../middlewares/auth';

const router = Router();

router.post('/problem', verifyDynatraceWebhook, async (req, res) => {
  // Dynatrace sends problem webhooks here
  try {
    const payload = req.body;
    console.log('Received Dynatrace problem webhook:', payload);
    
    // Fallback ID if not provided in payload
    const incidentId = payload.ProblemID || `PROB-${Math.floor(Math.random() * 10000)}`;

    if (payload.State === 'RESOLVED') {
       console.log(`Incident ${incidentId} marked as RESOLVED by Dynatrace.`);
       
       const incident = await getIncident(incidentId);
       if (incident) {
         await updateIncidentState(incidentId, 'RESOLVED');
         
         if (incident.slackChannelId) {
            await postSlackMessage(incident.slackChannelId, {
               text: `Incident ${incidentId} resolved`,
               thread_ts: incident.slackMessageTs, // Post as a threaded reply!
               blocks: [
                 {
                   type: "header",
                   text: {
                     type: "plain_text",
                     text: "✅ All Clear: Incident Resolved",
                     emoji: true
                   }
                 },
                 {
                   type: "section",
                   text: {
                     type: "mrkdwn",
                     text: `Dynatrace has reported that the issue is now fully resolved. \n\n*Action Required:* SREs, please finalize the post-mortem. Support Leads, please draft the final "All Clear" Zendesk replies.`
                   }
                 }
               ]
            });
         }
       }
       return res.status(200).send({ message: 'Incident resolved' });
    }

    // 1. Post initial evaluating message to Slack
    const initialTriageResult = {
      relatedTicketsCount: 0,
      topOrganizations: ["Scanning..."],
      probableCause: "Scanning..."
    };
    
    const slackMessage = buildTriageMessage(incidentId, payload, initialTriageResult);
    
    // Default channel to post alerts
    const channelId = process.env.SLACK_ALERTS_CHANNEL || '#incidents';
    
    let slackMessageTs = undefined;
    let slackChannelId = undefined;
    try {
      const slackResponse = await postSlackMessage(channelId, slackMessage);
      slackMessageTs = slackResponse.ts;
      slackChannelId = slackResponse.channel;
    } catch (e) {
      console.error("Failed to post initial Slack message, verify SLACK_BOT_TOKEN and channel:", e);
    }

    // 2. Initialize State in Firestore as EVALUATING
    // Synchronize the Firestore createdAt time explicitly with the frontend's timeline
    const createdAtOverrideMs = payload.StartTimeMs || undefined;
    await createIncident(incidentId, payload, { slackMessageTs, slackChannelId, createdAtOverrideMs });
    
    res.status(200).send({ message: 'Webhook received, incident now EVALUATING' });
  } catch (error) {
    console.error('Error processing Dynatrace webhook:', error);
    res.status(500).send({ error: 'Internal Server Error' });
  }
});

export default router;
