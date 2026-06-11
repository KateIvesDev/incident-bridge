import { GoogleGenAI } from '@google/genai';
import { runTriageAgent } from './triage';
import { runDraftingAgent } from './drafting';

const ai = new GoogleGenAI({}); 

export const runTriageScan = async (
  incidentId: string, 
  dynatraceContext: any, 
  ageInMs?: number,
  onLog?: (logLine: string) => Promise<void> | void,
  baseTimestampMs?: number
) => {
  console.log(`Coordinator: Initiating Triage Scan for ${incidentId}`);
  try {
    const triageResult = await runTriageAgent(ai, incidentId, dynatraceContext, ageInMs, onLog, baseTimestampMs);
    return triageResult;
  } catch (error) {
    console.error(`Coordinator: Triage Scan failed for ${incidentId}`, error);
    throw error;
  }
};

export const runDraftingProcess = async (
  incidentId: string, 
  dynatraceContext: any, 
  relatedTickets: any[], 
  proactiveCandidates: any[] = []
) => {
  console.log(`Coordinator: Initiating Drafting Process for ${incidentId}`);
  try {
    const drafts = await runDraftingAgent(ai, incidentId, dynatraceContext, relatedTickets, proactiveCandidates);
    return drafts;
  } catch (error) {
    console.error(`Coordinator: Drafting Process failed for ${incidentId}`, error);
    throw error;
  }
};

