import { Router } from 'express';
import { getActiveIncidents, updateIncidentState, getIncident } from '../services/firebase';
import { postSlackMessage, updateSlackMessage, buildTriageMessage } from '../utils/slack';

const router = Router();

router.get('/status', async (req, res) => {
  try {
    const incidents = await getActiveIncidents();
    res.status(200).json({ incidents });
  } catch (error) {
    console.error('Error fetching incident status:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

router.get('/incidents', async (req, res) => {
  try {
    const incidents = await getActiveIncidents();
    const pending = incidents.filter(i => i.state === 'PENDING_APPROVAL');
    res.status(200).json({ incidents: pending });
  } catch (error) {
    console.error('Error fetching incidents:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

const checkAndDispatch = async (incidentId: string, incident: any) => {
  const approvals = incident.approvals || {};
  if (approvals.sre && approvals.support) {
    await updateIncidentState(incidentId, 'EXECUTING');

    // Simulate dispatching for the Hackathon by posting the approved briefing to Slack
    if (incident.slackChannelId && incident.drafts?.slackBriefing) {
      const finalTriageResult = incident.triageResult || {
         relatedTicketsCount: "Unknown", 
         topOrganizations: ["Unknown"], 
         probableCause: "Confirmed" 
      };
      
      const finalMessage = buildTriageMessage(incidentId, incident.dynatraceContext, finalTriageResult, true);
      
      // Append the dispatched notification
      finalMessage.blocks.push({
        type: "section",
        text: {
          type: "mrkdwn",
          text: `✅ *All Incident Communications successfully dispatched by the IC and Support Teams!*`
        }
      });

      await updateSlackMessage(incident.slackChannelId, incident.slackMessageTs, finalMessage);
    }
  }
};

router.post('/incidents/:id/approve/sre', async (req, res) => {
  try {
    const incidentId = req.params.id;
    const incident = await getIncident(incidentId);
    
    if (!incident) return res.status(404).json({ error: 'Incident not found' });

    const approvals = incident.approvals || {};
    approvals.sre = true;
    await updateIncidentState(incidentId, incident.state, { approvals });

    await checkAndDispatch(incidentId, { ...incident, approvals });

    res.status(200).json({ success: true, fullyApproved: approvals.sre && approvals.support });
  } catch (error) {
    console.error('Error approving SRE comms:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

router.post('/incidents/:id/approve/support', async (req, res) => {
  try {
    const incidentId = req.params.id;
    const incident = await getIncident(incidentId);
    
    if (!incident) return res.status(404).json({ error: 'Incident not found' });

    const approvals = incident.approvals || {};
    approvals.support = true;
    await updateIncidentState(incidentId, incident.state, { approvals });

    // Mock Zendesk Master Problem Ticket Creation
    if (incident.drafts?.zendeskMasterTicket) {
       console.log(`[Zendesk Mock] Created Master Problem Ticket: ${incident.drafts.zendeskMasterTicket.subject}`);
       console.log(`[Zendesk Mock] Linked child tickets to Master Problem Ticket.`);
    }

    await checkAndDispatch(incidentId, { ...incident, approvals });

    res.status(200).json({ success: true, fullyApproved: approvals.sre && approvals.support });
  } catch (error) {
    console.error('Error approving Support comms:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

export default router;
