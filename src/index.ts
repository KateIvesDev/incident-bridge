import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import path from 'path';
import { setupRoutes } from './routes';
import { setupZendeskMcpServer, handleMcpSse, handleMcpMessage } from './mcp/zendeskServer';

const app = express();
const port = process.env.PORT || 8080;

// Set COOP headers to fix Google GSI warnings in Chrome
app.use((req, res, next) => {
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  next();
});

// MCP Endpoints (Must be before express.json so the SDK can read the raw stream)
app.get('/mcp/zendesk/sse', async (req, res) => {
  await handleMcpSse(req, res);
});

app.post('/mcp/zendesk/messages', async (req, res) => {
  await handleMcpMessage(req, res);
});

app.use(express.json({
  verify: (req: any, res, buf) => {
    req.rawBody = buf;
  }
}));
app.use(express.urlencoded({
  extended: true,
  verify: (req: any, res, buf) => {
    req.rawBody = buf;
  }
}));
app.use(express.static(path.join(__dirname, '../public')));

setupRoutes(app);

// Basic health check
app.get('/health', (req, res) => {
  res.status(200).send('OK');
});

import { getActiveIncidents, updateIncidentState } from './services/firebase';
import { runTriageScan, runDraftingProcess } from './agents/coordinator';
import { buildTriageMessage, updateSlackMessage } from './utils/slack';

app.listen(port, () => {
  console.log(`Incident Bridge listening on port ${port}`);
  
  // Fast-polling loop for Hackathon Demo Mode
  const pollingIntervalMs = Number(process.env.POLLING_INTERVAL_MS) || 10000;
  console.log(`Starting fast-polling loop for Triage Agent every ${pollingIntervalMs}ms (with overlapping protection)...`);
  
  let isPolling = false;
  setInterval(async () => {
    if (isPolling) {
      return; // Skip cycle if previous polling execution is still running
    }
    isPolling = true;
    try {
      // Fetch all ACTIVE incidents so we can do initial triage for EVALUATING,
      // and progressive decaying checks for open incidents!
      const activeIncidents = await getActiveIncidents();
      if (activeIncidents.length > 0) {
        console.log(`[Fast Poll] Active incidents list: ${activeIncidents.map(i => `${i.id} (${i.state})`).join(', ')}`);
      }
      
      for (const incident of activeIncidents) {
        if (!incident.slackMessageTs) continue;
        
        const createdAtTime = incident.createdAt ? (incident.createdAt as any).toDate().getTime() : Date.now();
        const ageInMs = Date.now() - createdAtTime;
        
        // Failsafe: if the incident is older than 5 minutes and still in EVALUATING state, auto-declare it
        if (incident.state === 'EVALUATING' && ageInMs > 300000) {
           console.log(`[Fast Poll] Incident ${incident.id} exceeded 5-minute declaration window. Auto-declaring...`);
           
           try {
             const relatedTickets = incident.triageResult?.relatedTickets || [];
             console.log(`[Fast Poll] Generating auto-declared communication drafts for ${incident.id}...`);
             const drafts = await runDraftingProcess(incident.id, incident.dynatraceContext, relatedTickets);
             
             await updateIncidentState(incident.id, 'PENDING_APPROVAL', { drafts });
             console.log(`[Fast Poll] Auto-declared incident ${incident.id} and generated drafts.`);
             
             const triageResult = incident.triageResult || {
                relatedTicketsCount: 0,
                topOrganizations: [],
                probableCause: "Auto-Declared (SRE declaration timeout)",
                relatedTicketIds: [],
                relatedTickets: [],
                totalImpactedArr: 0,
                activeComplainants: [],
                proactiveCandidates: []
             };
             
             // Update Slack message to show auto-declared state
             const autoDeclaredMessage = buildTriageMessage(incident.id, incident.dynatraceContext, triageResult);
             if (autoDeclaredMessage.blocks.length > 0) {
               autoDeclaredMessage.blocks[autoDeclaredMessage.blocks.length - 1] = {
                 type: "section",
                 text: {
                   type: "mrkdwn",
                   text: `⚠️ *Incident triage timeout. System automatically declared incident and generated communication drafts.*`
                 }
               };
             }
             
             const channelId = incident.slackChannelId || process.env.SLACK_ALERTS_CHANNEL || '#incidents';
             await updateSlackMessage(channelId, incident.slackMessageTs, autoDeclaredMessage);
           } catch (draftError) {
             console.error(`[Fast Poll] Error auto-declaring incident ${incident.id}:`, draftError);
             await updateIncidentState(incident.id, 'PENDING_APPROVAL');
           }
           continue;
        }
        
        // Scenario 1: Initial Triage Execution (Evaluating and has no triage result yet)
        if (incident.state === 'EVALUATING' && !incident.triageResult) {
          try {
            console.log(`[Fast Poll] Triggering SRE agent triage scan for ${incident.id}...`);
            const triageResult = await runTriageScan(incident.id, incident.dynatraceContext);
            await updateIncidentState(incident.id, incident.state, { 
              triageResult,
              triageLogs: triageResult.triageLogs
            });
            const updatedSlackMessage = buildTriageMessage(incident.id, incident.dynatraceContext, triageResult);
            const channelId = incident.slackChannelId || process.env.SLACK_ALERTS_CHANNEL || '#incidents';
            await updateSlackMessage(channelId, incident.slackMessageTs, updatedSlackMessage);
            console.log(`[Fast Poll] Saved initial SRE triage result for ${incident.id}.`);
          } catch (e) {
            console.error(`[Fast Poll] Error processing triage for ${incident.id}:`, e);
          }
          continue;
        }

        // Scenario 2: Adaptive Decaying Sweeps for already triaged active incidents (EVALUATING, PENDING_APPROVAL, EXECUTING)
        if (incident.triageResult) {
          const checkCount = incident.checkCount || 0;
          let shouldCheck = false;
          let currentSweep = 0;

          // Decaying intervals: 2m (120,000ms), 5m (300,000ms), 10m (600,000ms)
          if (checkCount === 0 && ageInMs >= 120000) {
            shouldCheck = true;
            currentSweep = 1;
          } else if (checkCount === 1 && ageInMs >= 300000) {
            shouldCheck = true;
            currentSweep = 2;
          } else if (checkCount === 2 && ageInMs >= 600000) {
            shouldCheck = true;
            currentSweep = 3;
          }

          if (shouldCheck) {
            try {
              console.log(`[Fast Poll] [Adaptive Sweep #${currentSweep}] Running silent check for late tickets on ${incident.id}...`);
              
              // Run a triage refresh by invoking the triage agent scan
              const refreshedResult = await runTriageScan(incident.id, incident.dynatraceContext);
              
              const oldIds = incident.triageResult.relatedTicketIds || [];
              const newIds = refreshedResult.relatedTicketIds || [];
              const hasNewTickets = newIds.some((id: string) => !oldIds.includes(id));

              let updatedLogs = [...(incident.triageLogs || [])];
              const timeStr = new Date().toLocaleTimeString('en-US', { hour12: false });

              if (hasNewTickets) {
                const addedCount = newIds.length - oldIds.length;
                updatedLogs.push(`[${timeStr}] 🔄 [Adaptive Scan Sweep #${currentSweep}] Detected ${addedCount} late-arriving Zendesk support ticket(s). Recalculating business exposure metrics.`);
                refreshedResult.triageLogs = [...refreshedResult.triageLogs, ...updatedLogs];

                console.log(`[Fast Poll] [Adaptive Sweep #${currentSweep}] Late tickets detected for ${incident.id}. Refreshing state and Slack notifications.`);
                await updateIncidentState(incident.id, incident.state, {
                  triageResult: refreshedResult,
                  triageLogs: refreshedResult.triageLogs,
                  checkCount: checkCount + 1,
                  lastCheckedAt: Date.now()
                });

                // Update the main Slack alert block
                const updatedSlackMessage = buildTriageMessage(incident.id, incident.dynatraceContext, refreshedResult);
                const channelId = incident.slackChannelId || process.env.SLACK_ALERTS_CHANNEL || '#incidents';
                await updateSlackMessage(channelId, incident.slackMessageTs, updatedSlackMessage);
              } else {
                updatedLogs.push(`[${timeStr}] 🔄 [Adaptive Scan Sweep #${currentSweep}] Completed silent sweep. No late-arriving tickets detected.`);
                console.log(`[Fast Poll] [Adaptive Sweep #${currentSweep}] No new tickets found for ${incident.id}.`);
                
                await updateIncidentState(incident.id, incident.state, {
                  triageLogs: updatedLogs,
                  checkCount: checkCount + 1,
                  lastCheckedAt: Date.now()
                });
              }
            } catch (sweepError) {
              console.error(`[Fast Poll] Adaptive sweep failed for incident ${incident.id}:`, sweepError);
            }
          }
        }
      }
    } catch (error) {
      console.error('[Fast Poll] Error polling incidents:', error);
    } finally {
      isPolling = false;
    }
  }, pollingIntervalMs);
});
