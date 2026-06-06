import { GoogleGenAI } from '@google/genai';
import { runTriageAgent } from './triage';
import { runDraftingAgent } from './drafting';

const ai = new GoogleGenAI({}); // Assumes GEMINI_API_KEY is in env

export const runTriageScan = async (incidentId: string, dynatraceContext: any) => {
  console.log(`Coordinator: Initiating Triage Scan for ${incidentId}`);
  try {
    const triageResult = await runTriageAgent(ai, incidentId, dynatraceContext);
    return triageResult;
  } catch (error) {
    console.error(`Coordinator: Triage Scan failed for ${incidentId}`, error);
    throw error;
  }
};

export const runDraftingProcess = async (incidentId: string, dynatraceContext: any, relatedTickets: any[]) => {
  console.log(`Coordinator: Initiating Drafting Process for ${incidentId}`);
  try {
    const drafts = await runDraftingAgent(ai, incidentId, dynatraceContext, relatedTickets);
    return drafts;
  } catch (error) {
    console.error(`Coordinator: Drafting Process failed for ${incidentId}`, error);
    throw error;
  }
};

