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

router.post('/incidents/:id/approve/sre', async (req, res) => {
  try {
    const incidentId = req.params.id;
    const incident = await getIncident(incidentId);
    
    if (!incident) return res.status(404).json({ error: 'Incident not found' });

    const approvals = incident.approvals || {};
    approvals.sre = true;

    // Transition incident status to EXECUTING immediately upon SRE approval,
    // independent of Support team activities!
    await updateIncidentState(incidentId, 'EXECUTING', { approvals });

    // Simulate dispatching for the Hackathon by posting the SRE-approved briefing to Slack
    if (incident.slackChannelId && incident.slackMessageTs && incident.drafts?.slackBriefing) {
      try {
        const finalTriageResult = incident.triageResult || {
           relatedTicketsCount: "Unknown", 
           topOrganizations: ["Unknown"], 
           probableCause: "Confirmed" 
        };
        
        const finalMessage = buildTriageMessage(incidentId, incident.dynatraceContext, finalTriageResult, true);
        
        // Append the SRE dispatched notification
        finalMessage.blocks.push({
          type: "section",
          text: {
            type: "mrkdwn",
            text: `📢 *Incident Status Update:* The Incident Commander has declared the incident as *ACTIVE & EXECUTING* and published the Public Status Page Update.`
          }
        });

        await updateSlackMessage(incident.slackChannelId, incident.slackMessageTs, finalMessage);
      } catch (slackError) {
        console.warn('[Slack Warn] Failed to update Slack message during status page publication, continuing:', slackError);
      }
    }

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

    // Support approval keeps the current incident state (independent of Support activities!)
    await updateIncidentState(incidentId, incident.state, { approvals });

    // Mock Zendesk Master Problem Ticket Creation
    if (incident.drafts?.zendeskMasterTicket) {
       console.log(`[Zendesk Mock] Created Master Problem Ticket: ${incident.drafts.zendeskMasterTicket.subject}`);
       console.log(`[Zendesk Mock] Linked child tickets to Master Problem Ticket.`);
    }

    // Post threaded notifications inside Slack for the Support team activities
    if (incident.slackChannelId) {
      try {
        await postSlackMessage(incident.slackChannelId, {
           text: `✅ *Support Operations Pipeline synced!* Master Problem Ticket created & customer ticket comments posted.`,
           thread_ts: incident.slackMessageTs
        });

        if (approvals.sre && approvals.support) {
          await postSlackMessage(incident.slackChannelId, {
             text: `🎉 *Dual Alignment Secured:* Both SRE and Support activities are fully complete.`,
             thread_ts: incident.slackMessageTs
          });
        }
      } catch (slackError) {
        console.warn('[Slack Warn] Failed to post Support pipeline sync status to Slack, continuing:', slackError);
      }
    }

    res.status(200).json({ success: true, fullyApproved: approvals.sre && approvals.support });
  } catch (error) {
    console.error('Error approving Support comms:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

router.post('/incidents/:id/resolve', async (req, res) => {
  try {
    const incidentId = req.params.id;
    const incident = await getIncident(incidentId);
    
    if (!incident) return res.status(404).json({ error: 'Incident not found' });

    await updateIncidentState(incidentId, 'RESOLVED');

    // Thread Slack notification of resolution if channel exists
    if (incident.slackChannelId) {
      try {
        await postSlackMessage(incident.slackChannelId, {
           text: `✅ *Incident Resolved:* SRE has successfully completed runbook remediation. Traffic has normalized.`,
           thread_ts: incident.slackMessageTs
        });
      } catch (slackError) {
        console.warn('[Slack Warn] Failed to post resolution to Slack:', slackError);
      }
    }

    res.status(200).json({ success: true, state: 'RESOLVED' });
  } catch (error) {
    console.error('Error resolving incident:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

export default router;
