import * as admin from 'firebase-admin';

// Mock Timestamp class to keep type compatibility with Firestore Timestamp
export class MockTimestamp {
  private date: Date;
  constructor(date = new Date()) {
    this.date = date;
  }
  toDate() {
    return this.date;
  }
  toMillis() {
    return this.date.getTime();
  }
  toJSON() {
    return {
      _seconds: Math.floor(this.date.getTime() / 1000),
      _nanoseconds: (this.date.getTime() % 1000) * 1000000
    };
  }
  static now() {
    return new MockTimestamp();
  }
}

let isMockDb = false;
let db: any = null;

// Determine if we should use mock in-memory DB or live Firestore
const creds = process.env.GOOGLE_APPLICATION_CREDENTIALS;
const hasCreds = creds && creds.trim().length > 0;

if (!hasCreds) {
  console.log('[Firebase Service] No GOOGLE_APPLICATION_CREDENTIALS found. Running in safe, lightning-fast in-memory fallback database mode.');
  isMockDb = true;
} else {
  try {
    if (!admin.apps.length) {
      admin.initializeApp();
    }
    db = admin.firestore();
    console.log('[Firebase Service] Firebase Admin initialized successfully.');
  } catch (err: any) {
    console.warn('[Firebase Service] Failed to initialize Firebase Admin. Falling back to in-memory mock database.', err.message);
    isMockDb = true;
  }
}

const mockIncidentsStore = new Map<string, any>();

export type IncidentState = 'EVALUATING' | 'PENDING_APPROVAL' | 'EXECUTING' | 'RESOLVED';

export interface Incident {
  id: string; // Map to Dynatrace problem ID
  state: IncidentState;
  dynatraceContext?: any;
  slackMessageTs?: string; // TS of the updating triage message in Slack
  slackChannelId?: string; // Resolved ID of the Slack channel
  triageResult?: any; // To persist the result of the triage scan
  triageLogs?: string[]; // SRE diagnostics logs displayed in monospaced console
  lastCheckedAt?: any; // For decay-based adaptive background ticketing scans
  checkCount?: number; // Tracks number of adaptive decay sweeps run
  drafts?: {
    statusPage?: string;
    slackBriefing?: string;
    zendeskReplies?: string;
    proactiveDms?: any[];
    proactiveTickets?: {
      merchantId: string;
      subject: string;
      body: string;
    }[];
    zendeskMasterTicket?: {
      subject: string;
      description: string;
    };
  };
  approvals?: {
    sre?: boolean;
    support?: boolean;
  };
  createdAt: any;
  updatedAt: any;
}

const INCIDENTS_COLLECTION = 'incidents';

export const createIncident = async (id: string, context: any, additionalData: Partial<Incident> & { createdAtOverrideMs?: number } = {}) => {
  const { createdAtOverrideMs, ...restAdditionalData } = additionalData;
  if (isMockDb) {
    const data: any = {
      id,
      state: 'EVALUATING',
      dynatraceContext: context,
      createdAt: createdAtOverrideMs ? new MockTimestamp(new Date(createdAtOverrideMs)) : MockTimestamp.now(),
      updatedAt: MockTimestamp.now(),
      ...restAdditionalData
    };
    mockIncidentsStore.set(id, data);
    return data;
  }

  const incidentRef = db.collection(INCIDENTS_COLLECTION).doc(id);
  const data: Incident = {
    id,
    state: 'EVALUATING',
    dynatraceContext: context,
    createdAt: createdAtOverrideMs ? admin.firestore.Timestamp.fromMillis(createdAtOverrideMs) : admin.firestore.Timestamp.now(),
    updatedAt: admin.firestore.Timestamp.now(),
    ...(restAdditionalData as any)
  };
  await incidentRef.set(data);
  return data;
};

export const updateIncidentState = async (id: string, state: IncidentState, additionalData: Partial<Incident> = {}) => {
  if (isMockDb) {
    const existing = mockIncidentsStore.get(id) || {};
    const updated = {
      ...existing,
      state,
      ...additionalData,
      updatedAt: MockTimestamp.now(),
    };
    mockIncidentsStore.set(id, updated);
    return;
  }

  const incidentRef = db.collection(INCIDENTS_COLLECTION).doc(id);
  await incidentRef.update({
    state,
    ...additionalData,
    updatedAt: admin.firestore.Timestamp.now(),
  });
};

export const getIncident = async (id: string): Promise<Incident | null> => {
  if (isMockDb) {
    return (mockIncidentsStore.get(id) as Incident) || null;
  }

  const doc = await db.collection(INCIDENTS_COLLECTION).doc(id).get();
  if (!doc.exists) return null;
  return doc.data() as Incident;
};

export const getEvaluatingIncidents = async (): Promise<Incident[]> => {
  if (isMockDb) {
    return Array.from(mockIncidentsStore.values()).filter(inc => inc.state === 'EVALUATING') as Incident[];
  }

  const snapshot = await db.collection(INCIDENTS_COLLECTION)
    .where('state', '==', 'EVALUATING')
    .get();
  return snapshot.docs.map((doc: any) => doc.data() as Incident);
};

export const getActiveIncidents = async (): Promise<Incident[]> => {
  if (isMockDb) {
    const activeStates = ['EVALUATING', 'PENDING_APPROVAL', 'EXECUTING'];
    return Array.from(mockIncidentsStore.values()).filter(inc => activeStates.includes(inc.state)) as Incident[];
  }

  const snapshot = await db.collection(INCIDENTS_COLLECTION)
    .where('state', 'in', ['EVALUATING', 'PENDING_APPROVAL', 'EXECUTING'])
    .get();
  return snapshot.docs.map((doc: any) => doc.data() as Incident);
};

export const getLatestIncident = async (): Promise<Incident | null> => {
  if (isMockDb) {
    if (mockIncidentsStore.size === 0) return null;
    const sorted = Array.from(mockIncidentsStore.values()).sort((a, b) => b.createdAt.toDate().getTime() - a.createdAt.toDate().getTime());
    return sorted[0] as Incident;
  }

  const snapshot = await db.collection(INCIDENTS_COLLECTION)
    .orderBy('createdAt', 'desc')
    .limit(1)
    .get();
  if (snapshot.empty) return null;
  return snapshot.docs[0].data() as Incident;
};

export const clearAllIncidents = async () => {
  if (isMockDb) {
    mockIncidentsStore.clear();
    console.log('[Firebase Service] Cleared mock in-memory database.');
    return;
  }

  try {
    const snapshot = await db.collection(INCIDENTS_COLLECTION).get();
    if (snapshot.empty) {
      console.log('[Firebase Service] No incidents to delete in Firestore.');
      return;
    }
    const batch = db.batch();
    snapshot.docs.forEach((doc: any) => {
      batch.delete(doc.ref);
    });
    await batch.commit();
    console.log(`[Firebase Service] Cleared ${snapshot.size} incidents from Firestore.`);
  } catch (err: any) {
    console.error('[Firebase Service] Error clearing incidents:', err.message);
    throw err;
  }
};
