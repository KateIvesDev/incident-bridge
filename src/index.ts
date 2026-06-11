import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import path from 'path';
import { setupRoutes } from './routes';
import { handleMcpRequest } from './mcp/zendeskServer';

const app = express();
const port = process.env.PORT || 8080;

// Set COOP headers to fix Google GSI warnings in Chrome
app.use((req, res, next) => {
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  next();
});

// MCP Endpoints (Streamable HTTP handles both GET/SSE and POST/messages)
app.all('/mcp/zendesk', async (req, res) => {
  await handleMcpRequest(req, res);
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

import { getActiveIncidents, updateIncidentState, getIncident, createIncident } from './services/firebase';
import { runTriageScan, runDraftingProcess } from './agents/coordinator';
import { buildTriageMessage, updateSlackMessage, postSlackMessage } from './utils/slack';

app.listen(port, () => {
  console.log(`Incident Bridge listening on port ${port}`);
  
  // Optional Pull-Based Dynatrace Problems Sentry
  const pollProblemsEnabled = process.env.DYNATRACE_POLL_PROBLEMS === 'true';
  const dynatraceEndpoint = process.env.DYNATRACE_ENDPOINT;
  const dynatraceApiToken = process.env.DYNATRACE_API_TOKEN;

  if (pollProblemsEnabled && dynatraceEndpoint && dynatraceApiToken) {
    console.log(`[Dynatrace Sentry] Pull-based active problems poller enabled. Scanning Dynatrace Problems API v2 every 30s...`);
    
    let isSentryPolling = false;
    setInterval(async () => {
      if (isSentryPolling) return;
      isSentryPolling = true;
      try {
        let baseUrl = dynatraceEndpoint;
        try {
          const parsedUrl = new URL(dynatraceEndpoint);
          baseUrl = `${parsedUrl.protocol}//${parsedUrl.host}`;
        } catch {}

        const res = await fetch(`${baseUrl}/api/v2/problems?from=now-10m&status=open`, {
          headers: {
            'Authorization': `Api-Token ${dynatraceApiToken}`
          }
        });

        if (res.ok) {
          const data = await res.json() as any;
          const problems = data.problems || [];
          
          for (const prob of problems) {
            const problemId = prob.problemId;
            
            // Check if incident already exists in Firebase
            const existingIncident = await getIncident(problemId);
            if (!existingIncident) {
              console.log(`[Dynatrace Sentry] Detected new open live problem: ${problemId} - "${prob.title}". Creating workspace...`);
              
              const context = {
                ProblemID: problemId,
                State: "OPEN",
                ProblemTitle: prob.title,
                ImpactedEntity: prob.affectedEntities?.[0]?.name || "unknown-svc",
                ImpactLevel: prob.severityLevel || "SEV-2",
                StartTime: new Date(prob.startTime).toISOString(),
                RootCause: prob.rootCauseEntity?.[0]?.name || "Unidentified Exception",
                Tags: prob.entityTags?.map((t: any) => `[${t.key}:${t.value}]`).join(', ') || ""
              };

              // Create Slack alerting if available
              const channelId = process.env.SLACK_ALERTS_CHANNEL || '#incidents';
              let slackMessageTs = undefined;
              let slackChannelId = undefined;
              try {
                const initialTriageResult = {
                  relatedTicketsCount: 0,
                  topOrganizations: ["Scanning..."],
                  probableCause: "Scanning..."
                };
                const slackMessage = buildTriageMessage(problemId, context, initialTriageResult);
                const slackResponse = await postSlackMessage(channelId, slackMessage);
                slackMessageTs = slackResponse.ts;
                slackChannelId = slackResponse.channel;
              } catch (e) {
                console.error("[Dynatrace Sentry] Failed to post Slack notification, continuing...", e);
              }

              await createIncident(problemId, context, { slackMessageTs, slackChannelId });
            }
          }
        } else {
          console.warn(`[Dynatrace Sentry] Problems API returned status ${res.status}: ${res.statusText}`);
        }
      } catch (err: any) {
        console.error(`[Dynatrace Sentry] Error scanning live Problems API:`, err.message);
      } finally {
        isSentryPolling = false;
      }
    }, 30000); // Check every 30s
  }
  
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
             const proactiveCandidates = incident.triageResult?.proactiveCandidates || [];
             console.log(`[Fast Poll] Generating auto-declared communication drafts for ${incident.id}...`);
             const drafts = await runDraftingProcess(incident.id, incident.dynatraceContext, relatedTickets, proactiveCandidates);
             const timeStr = new Date().toLocaleTimeString('en-US', { hour12: false });
             let draftingLogs: string[] = [];
             if (drafts && drafts.agentReasoning && Array.isArray(drafts.agentReasoning)) {
               draftingLogs.push(`[${timeStr}] 🧠 Launching Drafting Agent (Gemini 2.5 Pro) cognitive builder (Auto-Declaration Failsafe)...`);
               drafts.agentReasoning.forEach((reason: string) => {
                 draftingLogs.push(`[${timeStr}] 🧠 [Comms Reasoning] ${reason}`);
               });
               draftingLogs.push(`[${timeStr}] 🏁 Synchronized cross-channel drafting complete. Automatically declared on SRE timeout.`);
             } else {
               draftingLogs = [
                 `[${timeStr}] 🧠 Launching Drafting Agent (Gemini 2.5 Pro) cognitive builder (Auto-Declaration Failsafe)...`,
                 `[${timeStr}] 🔍 Scanning silently affected VIP customers and extracting contacts...`,
                 `[${timeStr}] 📢 Compiling public markdown Status Page updates...`,
                 `[${timeStr}] 💬 Structuring high-fidelity Slack mrkdwn briefings...`,
                 `[${timeStr}] 📧 Synthesizing customized proactive support email drafts for silent impact accounts...`,
                 `[${timeStr}] 🏁 Synchronized cross-channel drafting complete. Automatically declared on SRE timeout.`
               ];
             }
             const updatedTriageLogs = [...(incident.triageLogs || []), ...draftingLogs];

             await updateIncidentState(incident.id, 'PENDING_APPROVAL', { 
               drafts,
               triageLogs: updatedTriageLogs
             });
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
            
            // Incremental log callback to stream logs line-by-line
            const onLog = async (logLine: string) => {
              const currentIncident = await getIncident(incident.id);
              const currentLogs = currentIncident?.triageLogs || [];
              await updateIncidentState(incident.id, incident.state, {
                triageLogs: [...currentLogs, logLine]
              });
            };

            const triageResult = await runTriageScan(incident.id, incident.dynatraceContext, ageInMs, onLog, createdAtTime);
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

        // Scenario 2: Adaptive Decaying Sweeps for already triaged active incidents (EVALUATING, PENDING_APPROVAL)
        // Polling stops once resolution execution has started (EXECUTING state) or marked as RESOLVED!
        if (incident.triageResult && incident.state !== 'EXECUTING' && incident.state !== 'RESOLVED') {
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
              const refreshedResult = await runTriageScan(incident.id, incident.dynatraceContext, ageInMs, undefined, createdAtTime);
              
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
