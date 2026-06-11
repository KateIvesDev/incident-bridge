import { Router } from 'express';
import { getEvaluatingIncidents, updateIncidentState } from '../services/firebase';
import { runTriageScan } from '../agents/coordinator';
import { buildTriageMessage, updateSlackMessage } from '../utils/slack';

const router = Router();

router.post('/triage', async (req, res) => {
  // Triggered by Cloud Scheduler every 2 minutes
  try {
    console.log('Running scheduled triage scan...');
    
    const evaluatingIncidents = await getEvaluatingIncidents();
    
    for (const incident of evaluatingIncidents) {
      if (!incident.slackMessageTs) {
        console.warn(`Skipping incident ${incident.id} because it has no Slack message TS`);
        continue;
      }

      // Avoid redundant Gemini triage execution if already triaged
      if (incident.triageResult) {
        continue;
      }

      try {
        const createdAtTime = incident.createdAt ? (incident.createdAt as any).toDate().getTime() : Date.now();
        const ageInMs = Date.now() - createdAtTime;
        const triageResult = await runTriageScan(incident.id, incident.dynatraceContext, ageInMs, undefined, createdAtTime);
        
        // Save the latest triage result to Firestore
        await updateIncidentState(incident.id, incident.state, { triageResult });
        
        const updatedSlackMessage = buildTriageMessage(incident.id, incident.dynatraceContext, triageResult);
        
        const channelId = incident.slackChannelId || process.env.SLACK_ALERTS_CHANNEL || '#incidents';
        await updateSlackMessage(channelId, incident.slackMessageTs, updatedSlackMessage);
        console.log(`Updated Slack message for incident ${incident.id}`);
      } catch (e) {
        console.error(`Error processing triage for incident ${incident.id}:`, e);
      }
    }

    res.status(200).send({ message: `Triage check complete for ${evaluatingIncidents.length} incidents` });
  } catch (error) {
    console.error('Error during triage check:', error);
    res.status(500).send({ error: 'Internal Server Error' });
  }
});

export default router;

