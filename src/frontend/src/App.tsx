import React, { useState, useEffect, useRef } from 'react';
import SreCenter from './components/SreCenter';
import SupportHub from './components/SupportHub';

// Types
interface WhitelistedUser {
  email: string;
  displayName: string;
  photoURL?: string;
  token?: string;
}

export default function App() {
  // Screen state: 'auth' | 'simulator' | 'dashboard'
  const [screen, setScreen] = useState<'auth' | 'simulator' | 'dashboard'>('auth');
  
  // Auth state
  const [user, setUser] = useState<WhitelistedUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [authConfig, setAuthConfig] = useState<{
    isMockAuth: boolean;
    allowedIndividualEmails: string[];
    googleClientId?: string;
    firebase: any;
    hasBypassPasscode?: boolean;
  } | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [customEmail, setCustomEmail] = useState('');
  const [passcode, setPasscode] = useState('');
  const [isAuthLoading, setIsPasscodeLoading] = useState(false);
  const [selectedMockRole, setSelectedMockRole] = useState<'operator' | 'custom'>('operator');

  // Active Incident & Simulator State
  const [isSimulating, setIsSimulating] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [simulationScenario, setSimulationScenario] = useState<'checkout-outage' | 'gateway-outage'>('checkout-outage');
  const [simulationLogs, setSimulationLogs] = useState<string[]>([]);
  const [activeIncident, setActiveIncident] = useState<any | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);

  // Tabs: 'sre' | 'support'
  const [activeTab, setActiveTab] = useState<'sre' | 'support'>('sre');

  // SRE Dashboard State
  const [isDeclaring, setIsDeclaring] = useState(false);
  const [statusPagePublished, setStatusPagePublished] = useState(false);

  // Runbook Remediation State
  const [authorizedRunbookTitle, setAuthorizedRunbookTitle] = useState<string | null>(null);
  const [isAuthorizingRunbook, setIsAuthorizingRunbook] = useState<any | null>(null);
  const [runbookExecutionLogs, setRunbookExecutionLogs] = useState<string[]>([]);
  const [runbookExecState, setRunbookExecState] = useState<'idle' | 'executing' | 'success' | 'failed'>('idle');
  const [runbookPasscode, setRunbookPasscode] = useState('');
  
  // Dynatrace Live DQL State
  const [dqlQuery, setDqlQuery] = useState('fetch logs | filter log.level == "ERROR" | summarize count()');
  const [isDqlExecuting, setIsDqlExecuting] = useState(false);
  const [dqlResults, setDqlResults] = useState<any | null>(null);
  const [dqlExplanation, setDqlExplanation] = useState<string | null>(null);

  // Zendesk Support Operations State
  const [zendeskStep, setZendeskStep] = useState<1 | 2 | 3 | 4>(1);
  const [isZendeskLoading, setIsZendeskLoading] = useState(false);
  const [zendeskLogs, setZendeskLogs] = useState<string[]>([]);
  const [zendeskMasterTicketId, setZendeskMasterTicketId] = useState<number | null>(null);
  const [isNotesSynced, setIsNotesSynced] = useState(false);
  const [notifiedMerchants, setNotifiedMerchants] = useState<string[]>([]);
  const [loadingProactiveMerchants, setLoadingProactiveMerchants] = useState<string[]>([]);

  // Toast notifications state
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
  };

  // Ref for terminal logs auto-scroll
  const terminalEndRef = useRef<HTMLDivElement>(null);
  const zendeskTerminalEndRef = useRef<HTMLDivElement>(null);
  const sreTerminalEndRef = useRef<HTMLDivElement>(null);

  // Load config on mount and restore authentication state
  useEffect(() => {
    fetch('/api/demo/config')
      .then(res => res.json())
      .then(data => {
        setAuthConfig(data);
        const storedUser = localStorage.getItem('demo-user');
        const storedToken = localStorage.getItem('demo-token') || sessionStorage.getItem('demo-token');
        if (storedUser && storedToken) {
          setUser({ ...JSON.parse(storedUser), token: storedToken });
          setToken(storedToken);
        }
      })
      .catch(err => console.error('Failed to load demo config', err));
  }, []);

  // Check URL for passcode query parameter to auto-fill the login form
  useEffect(() => {
    // Check both standard query parameters (e.g., /?passcode=123#/auth) 
    // and hash-based query parameters (e.g., /#/auth?passcode=123)
    const urlParams = new URLSearchParams(window.location.search);
    let urlPasscode = urlParams.get('passcode');
    
    if (!urlPasscode && window.location.hash.includes('?')) {
      const hashQueryString = window.location.hash.split('?')[1];
      const hashParams = new URLSearchParams(hashQueryString);
      urlPasscode = hashParams.get('passcode');
    }

    if (urlPasscode) {
      setPasscode(urlPasscode);
    }
  }, []);

  // Client-side Hash Router for URL-addressable navigation and refresh resilience
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash;
      const parsedScreen = hash.replace(/^#\/?/, '') as 'auth' | 'simulator' | 'dashboard';
      const isValidScreen = ['auth', 'simulator', 'dashboard'].includes(parsedScreen);
      const targetScreen = isValidScreen ? parsedScreen : 'auth';

      const storedUser = localStorage.getItem('demo-user');
      const storedToken = localStorage.getItem('demo-token') || sessionStorage.getItem('demo-token');
      const isAuthenticated = user || (storedUser && storedToken);

      if (!isAuthenticated) {
        if (window.location.hash !== '#/auth') {
          window.location.hash = '#/auth';
        } else {
          setScreen('auth');
        }
      } else {
        if (window.location.hash === '' || window.location.hash === '#/auth' || window.location.hash === '#/') {
          window.location.hash = '#/simulator';
        } else {
          setScreen(targetScreen);
        }
      }
    };

    window.addEventListener('hashchange', handleHashChange);

    if (authConfig) {
      handleHashChange();
    }

    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [authConfig, user]);

  // Sync scroll
  useEffect(() => {
    if (terminalEndRef.current) {
      terminalEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [simulationLogs]);

  useEffect(() => {
    if (zendeskTerminalEndRef.current) {
      zendeskTerminalEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [zendeskLogs]);

  // Auto-dismiss toast notification after 4 seconds
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => {
        setToast(null);
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  // Handle Poll for latest incident state once in dashboard
  useEffect(() => {
    if (screen !== 'dashboard') return;
    
    // Only poll if there is no active incident loaded yet, or if the active incident is still in EVALUATING state and has no triageResult yet
    const shouldPoll = !activeIncident || (activeIncident.state === 'EVALUATING' && !activeIncident.triageResult);
    if (!shouldPoll) return;
    
    const interval = setInterval(() => {
      fetchLatestIncident(false);
    }, 5000); // Poll every 5s

    return () => clearInterval(interval);
  }, [screen, activeIncident]);

  // Auto-reset completed incident when landing on simulator
  useEffect(() => {
    if (screen === 'simulator' && activeIncident?.state === 'RESOLVED') {
      console.log('Auto-resetting completed incident for a fresh simulation slate...');
      try {
        fetch('/api/demo/reset', {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            ...(token ? { 'Authorization': `Bearer ${token}` } : {})
          }
        }).then(() => {
          setActiveIncident(null);
          setZendeskStep(1);
          setZendeskLogs([]);
          setZendeskMasterTicketId(null);
          setIsNotesSynced(false);
          setStatusPagePublished(false);
          setAuthorizedRunbookTitle(null);
          setIsAuthorizingRunbook(null);
          setRunbookExecutionLogs([]);
          setRunbookExecState('idle');
          setRunbookPasscode('');
        });
      } catch (e) {}
    }
  }, [screen, activeIncident?.state, token]);

  const fetchLatestIncident = async (showLoading = false) => {
    if (showLoading) setDashboardLoading(true);
    try {
      const headers: Record<string, string> = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      const res = await fetch('/api/demo/latest-incident', { headers });
      if (res.ok) {
        const incident = await res.json();
        setActiveIncident(incident);
        
        setStatusPagePublished(incident.approvals?.sre || false);
        
        // Reset Zendesk stepper if a completely new incident is loaded
        if (activeIncident && activeIncident.id !== incident.id) {
          setZendeskStep(1);
          setZendeskMasterTicketId(null);
          setIsNotesSynced(false);
          setZendeskLogs([]);
          setAuthorizedRunbookTitle(null);
          setIsAuthorizingRunbook(null);
          setRunbookExecutionLogs([]);
          setRunbookExecState('idle');
          setRunbookPasscode('');
        }
      } else {
        setActiveIncident(null);
      }
    } catch (e) {
      console.error('Failed to fetch latest incident:', e);
    } finally {
      if (showLoading) setDashboardLoading(false);
    }
  };

  // Helper to securely parse JWT client-side
  function decodeJwt(token: string) {
    try {
      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const jsonPayload = decodeURIComponent(
        window
          .atob(base64)
          .split('')
          .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      );
      return JSON.parse(jsonPayload);
    } catch (err) {
      console.error('Failed to decode JWT:', err);
      return null;
    }
  }

  // Handle Google Identity Services Credential Response
  const handleGoogleCredentialResponse = (response: any) => {
    try {
      const jwt = response.credential;
      if (!jwt) {
        setAuthError("No credential returned from Google.");
        return;
      }

      const decoded = decodeJwt(jwt);
      if (!decoded || !decoded.email) {
        setAuthError("Failed to parse identity from Google token.");
        return;
      }

      const emailToValidate = decoded.email.toLowerCase().trim();
      const domain = emailToValidate.substring(emailToValidate.lastIndexOf('@') + 1);

      // Whitelist check
      const allowedDomains = ['google.com', 'dynatrace.com', 'devpost.com', 'rapid-agent.devpost.com'];
      const whitelistedIndividualEmails = authConfig?.allowedIndividualEmails || [];

      const isDomainAllowed = allowedDomains.includes(domain);
      const isEmailAllowed = whitelistedIndividualEmails.includes(emailToValidate);

      if (!isDomainAllowed && !isEmailAllowed) {
        setAuthError(`Access Blocked: Your email domain (${domain}) is not whitelisted. Access is strictly restricted to judges from Google, Dynatrace, Devpost, and explicitly whitelisted emails.`);
        return;
      }

      const matchedUser: WhitelistedUser = {
        email: emailToValidate,
        displayName: decoded.name || emailToValidate.split('@')[0],
        photoURL: decoded.picture || `https://api.dicebear.com/7.x/bottts/svg?seed=${emailToValidate}`,
        token: jwt
      };

      setUser(matchedUser);
      setToken(jwt);
      sessionStorage.setItem('demo-token', jwt);
      // Strip token before storing in localStorage to prevent credential leakage
      const { token: _, ...userWithoutToken } = matchedUser;
      localStorage.setItem('demo-user', JSON.stringify(userWithoutToken));
      window.location.hash = '#/simulator';
      setAuthError(null);
    } catch (e: any) {
      console.error("Error processing Google login:", e);
      setAuthError(`Sign-In Error: ${e.message || "An unexpected error occurred during Google Sign-In."}`);
    }
  };

  // Render Google Sign-In Button on mount/config load
  useEffect(() => {
    if (!authConfig || !authConfig.googleClientId || screen !== 'auth') return;

    let attempts = 0;
    const initGoogleGsi = () => {
      const g = (window as any).google;
      if (g && g.accounts && g.accounts.id) {
        try {
          g.accounts.id.initialize({
            client_id: authConfig.googleClientId,
            callback: handleGoogleCredentialResponse,
          });
          
          const container = document.getElementById("google-signin-btn-container");
          if (container) {
            g.accounts.id.renderButton(container, {
              theme: "filled_blue",
              size: "large",
              width: 320,
              text: "signin_with",
              shape: "rectangular"
            });
          }
        } catch (e) {
          console.error("Error initializing Google Identity Services:", e);
        }
      } else if (attempts < 50) {
        attempts++;
        setTimeout(initGoogleGsi, 100);
      }
    };

    initGoogleGsi();
  }, [authConfig, screen]);

  // Auth gate validator
  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setIsPasscodeLoading(true);

    const isCustom = selectedMockRole === 'custom' && customEmail.trim().length > 0;
    const emailToValidate = isCustom ? customEmail.trim() : 'sandbox.operator@google.com';

    if (isCustom && !emailToValidate.includes('@')) {
      setAuthError('Please enter a valid email address.');
      setIsPasscodeLoading(false);
      return;
    }

    const randomSuffix = Math.random().toString(36).substring(2, 10);
    let mockToken = '';
    let email = 'sandbox.operator@google.com';
    let displayName = 'Sandbox Operator';

    if (isCustom) {
      email = emailToValidate.toLowerCase();
      const prefix = email.split('@')[0];
      displayName = prefix.charAt(0).toUpperCase() + prefix.slice(1) + ' (Guest)';
      const base64Email = btoa(email);
      mockToken = `mock_session_custom_${base64Email}_${randomSuffix}`;
    } else {
      mockToken = `mock_session_operator_${randomSuffix}`;
    }

    const matchedUser: WhitelistedUser = {
      email,
      displayName,
      photoURL: `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(email)}`,
      token: mockToken
    };

    setUser(matchedUser);
    setToken(mockToken);
    localStorage.setItem('demo-token', mockToken);
    // Strip token before storing in localStorage to prevent credential leakage
    const { token: _, ...userWithoutToken } = matchedUser;
    localStorage.setItem('demo-user', JSON.stringify(userWithoutToken));
    window.location.hash = '#/simulator';
    setIsPasscodeLoading(false);
  };

  // Passcode Bypass Auth
  const handlePasscodeBypass = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setIsPasscodeLoading(true);

    try {
      const res = await fetch('/api/demo/auth/bypass', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode })
      });

      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.message || 'Verification failed.');
      } else {
        setUser(data.user);
        setToken(data.user.token);
        localStorage.setItem('demo-token', data.user.token);
        // Strip token before storing in localStorage to prevent credential leakage
        const { token: _, ...userWithoutToken } = data.user;
        localStorage.setItem('demo-user', JSON.stringify(userWithoutToken));
        window.location.hash = '#/simulator';
      }
    } catch (err: any) {
      setAuthError('Connection failed. Please ensure the backend is running.');
    } finally {
      setIsPasscodeLoading(false);
    }
  };

  // Create Proactive Zendesk Support Ticket for Silent Impact Accounts
  const handleCreateProactiveTicket = async (cand: any, currentIncident?: any) => {
    if (loadingProactiveMerchants.includes(cand.id) || notifiedMerchants.includes(cand.id)) return;

    setLoadingProactiveMerchants(prev => [...prev, cand.id]);

    const incidentToUse = currentIncident || activeIncident;

    // Check if we have an AI-crafted proactive ticket draft for this specific merchant
    let subject = `[Proactive Support] Transaction issues detected for ${cand.name}`;
    let description = `Hello,

This is an automated proactive support ticket created by our SRE Incident Bridge team. 

Our active telemetry systems have detected elevated transaction failure rates or error loops affecting your merchant account (${cand.name}) starting at approximately ${cand.lastErrorLogged}.

Details of detected anomalies:
- Account Tier: ${cand.tier}
- Impact Level: $${cand.arr.toLocaleString()} ARR portfolio value
- Telemetry Indicators: Elevated checkout/payment-service transaction exceptions

We have proactively opened this ticket on your behalf and our SRE team is actively working to resolve the underlying root cause. We will post updates directly to this ticket as soon as we have more information. You do not need to take any action at this time.

Best regards,
SRE Proactive Support Operations`;

    if (incidentToUse?.drafts?.proactiveTickets && Array.isArray(incidentToUse.drafts.proactiveTickets)) {
      const draft = incidentToUse.drafts.proactiveTickets.find(
        (t: any) => t.merchantId?.toLowerCase() === cand.id?.toLowerCase()
      );
      if (draft) {
        console.log(`[Frontend] Using AI-crafted proactive ticket draft for ${cand.name}:`, draft);
        subject = draft.subject;
        description = draft.body;
      }
    }

    try {
      const res = await fetch('/api/demo/zendesk/create-proactive', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          merchantId: cand.id,
          merchantName: cand.name,
          ownerEmail: cand.owner || 'unknown@example.com',
          subject,
          description
        })
      });

      const data = await res.json();
      if (res.ok) {
        setNotifiedMerchants(prev => [...prev, cand.id]);
        
        // Log to Zendesk Operations Terminal for deep immersion
        setZendeskLogs(prev => [
          ...prev, 
          `[${new Date().toLocaleTimeString('en-US', { hour12: false, timeZone: 'UTC' })} UTC] 🟢 Created Proactive Ticket #${data.ticket.id} in Zendesk for ${cand.name} (${data.ticket.isMock ? 'SIMULATED' : 'LIVE'}).`
        ]);

        showToast(`📢 Proactive Support Ticket #${data.ticket.id} created successfully for ${cand.name}! Email notification dispatched to ${cand.owner || 'merchant contact'}.`, 'success');
      } else {
        showToast(`❌ Failed to create proactive ticket: ${data.message || data.error}`, 'error');
      }
    } catch (err: any) {
      console.error('Error creating proactive ticket:', err);
      showToast(`❌ Connection error: Could not contact backend to create proactive ticket.`, 'error');
    } finally {
      setLoadingProactiveMerchants(prev => prev.filter(id => id !== cand.id));
    }
  };

  const handleTriggerSimulation = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSimulating(true);
    setSimulationLogs([]);

    const simulatedStartTimeMs = Date.now();
    const simulatedStartTime = new Date(simulatedStartTimeMs).toISOString();
    let currentLogTimeMs = simulatedStartTimeMs;

    const log = (msg: string) => {
      currentLogTimeMs += 800; // Increment slightly to look organic
      setSimulationLogs(prev => [...prev, `[${new Date(currentLogTimeMs).toLocaleTimeString('en-US', { hour12: false, timeZone: 'UTC' })} UTC] ${msg}`]);
    };

    log(`📡 Auto-detecting seeded Zendesk tickets...`);
    await new Promise(resolve => setTimeout(resolve, 800));

    log(`🏷️ Creating/updating CUSTOM_DEVICE "Demo Server" in Dynatrace...`);
    await new Promise(resolve => setTimeout(resolve, 1000));

    log(`🚨 Ingesting CUSTOM_ALERT failure event into Dynatrace problem queue...`);
    await new Promise(resolve => setTimeout(resolve, 1000));

    log(`🚀 Dispatching mock webhook payload from Dynatrace directly to Incident Bridge...`);
    
    try {
      const res = await fetch('/api/demo/trigger', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ 
          simulationType: simulationScenario,
          simulatedStartTime,
          simulatedStartTimeMs
        })
      });

      const data = await res.json();
      if (res.ok) {
        log(`🎯 Dynatrace problem ingested! Webhook received on local port 8080.`);
        log(`🔬 Triage Coordinator: Triggered AI Scan for incident.`);
        await new Promise(resolve => setTimeout(resolve, 800));
        log(`🎉 Simulation started successfully! Redirecting to Live Dashboard...`);
        await new Promise(resolve => setTimeout(resolve, 1200));
        
        await fetchLatestIncident(true);
        window.location.hash = '#/dashboard';
      } else {
        log(`❌ Error: ${data.error || 'Failed to trigger scenario'}`);
      }
    } catch (err: any) {
      log(`❌ Connection failed. Check that your node backend server is listening.`);
    } finally {
      setIsSimulating(false);
    }
  };

  // SRE Declare Incident Action
  const handleDeclareIncident = async () => {
    if (!activeIncident) return;
    setIsDeclaring(true);
    try {
      const res = await fetch('/api/demo/declare', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ incidentId: activeIncident.id })
      });
      if (res.ok) {
        // Poll for drafts
        await fetchLatestIncident(true);
      }
    } catch (e) {
      console.error('Error declaring incident:', e);
    } finally {
      setIsDeclaring(false);
    }
  };

  // Dynatrace Live DQL Execution
  const handleDqlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsDqlExecuting(true);
    setDqlResults(null);
    setDqlExplanation(null);

    try {
      const res = await fetch('/api/demo/execute-dql', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ query: dqlQuery })
      });
      const data = await res.json();
      if (res.ok) {
        setDqlResults(data.results);
        setDqlExplanation(data.explanation);
      } else {
        setDqlResults({ error: data.error || 'Query failed' });
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsDqlExecuting(false);
    }
  };

  // Zendesk Pipeline Operations (Support)
  const runZendeskPipelineStep = async () => {
    if (!activeIncident) return;
    setIsZendeskLoading(true);
    
    const log = (msg: string) => {
      setZendeskLogs(prev => [...prev, `[${new Date().toLocaleTimeString('en-US', { hour12: false, timeZone: 'UTC' })} UTC] ${msg}`]);
    };

    if (zendeskStep === 1) {
      // Step 1: Create Master Problem Ticket
      log(`POST /api/v2/tickets.json`);
      log(`Payload: { "ticket": { "type": "problem", "subject": "${activeIncident.drafts?.zendeskMasterTicket?.subject || 'Payment Outage'}" } }`);
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      try {
        const res = await fetch('/api/demo/zendesk/create-problem', {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            ...(token ? { 'Authorization': `Bearer ${token}` } : {})
          },
          body: JSON.stringify({
            subject: activeIncident.drafts?.zendeskMasterTicket?.subject || 'Checkout Service Database Outage',
            description: activeIncident.drafts?.zendeskMasterTicket?.description || 'AI Core Problem Ticket'
          })
        });
        const data = await res.json();
        if (res.ok) {
          setZendeskMasterTicketId(data.ticket.id);
          log(`HTTP 201 Created -> Created Problem Ticket #${data.ticket.id} (${data.ticket.isMock ? '(Demo Mode)' : '(Live Zendesk)'}).`);
          setZendeskStep(2);
        } else {
          log(`❌ Error: ${data.error}`);
        }
      } catch (err) {
        log(`❌ HTTP connection error. Fallback failed.`);
      }
    } 
    else if (zendeskStep === 2) {
      // Step 2: Link child tickets
      const relatedIds = activeIncident.triageResult?.relatedTicketIds || [];
      log(`PUT /api/v2/tickets/update_many.json?ids=${relatedIds.join(',')}`);
      log(`Payload: { "ticket": { "problem_id": ${zendeskMasterTicketId} } }`);
      await new Promise(resolve => setTimeout(resolve, 1000));

      try {
        const res = await fetch('/api/demo/zendesk/link-tickets', {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            ...(token ? { 'Authorization': `Bearer ${token}` } : {})
          },
          body: JSON.stringify({
            problemId: zendeskMasterTicketId,
            childTicketIds: relatedIds
          })
        });
        if (res.ok) {
          log(`HTTP 200 OK -> Linked ${relatedIds.length} tickets directly to Problem Ticket #${zendeskMasterTicketId}!`);
          setZendeskStep(3);
        }
      } catch (err) {
        log(`❌ HTTP connection failed.`);
      }
    } 
    else if (zendeskStep === 3) {
      // Step 3: Add Private Comments (Sync Suggested Comms)
      const relatedTickets = activeIncident.triageResult?.relatedTickets || [];
      log(`Syncing custom AI draft responses as Private Internal Comments onto ${relatedTickets.length} tickets...`);
      await new Promise(resolve => setTimeout(resolve, 800));

      const payloadList = relatedTickets.map((t: any) => ({
        ticketId: t.id,
        note: `AI SUGGESTED CUSTOMER BRIEFING:\n\n${activeIncident.drafts?.zendeskReplies || 'We are looking into this.'}`
      }));

      try {
        const res = await fetch('/api/demo/zendesk/add-notes', {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            ...(token ? { 'Authorization': `Bearer ${token}` } : {})
          },
          body: JSON.stringify({ ticketIdNotes: payloadList })
        });
        if (res.ok) {
          log(`HTTP 200 OK -> Custom drafts posted as private notes in background for tickets: ${relatedTickets.map((t: any) => `#${t.id}`).join(', ')}.`);
          log(`🎉 Support Operation fully completed! Customer relations secured.`);
          setIsNotesSynced(true);
          setZendeskStep(4);
          
          // Trigger support approval on backend to fully resolve/complete incident if SRE is also approved!
          await fetch(`/api/incidents/${activeIncident.id}/approve/support`, { 
            method: 'POST',
            headers: {
              ...(token ? { 'Authorization': `Bearer ${token}` } : {})
            }
          });
          await fetchLatestIncident(false);
        }
      } catch (err) {
        log(`❌ Sync failed.`);
      }
    }
    
    setIsZendeskLoading(false);
  };

  const handleSignOut = () => {
    // Fire-and-forget background call to reset endpoint to clean up any leftover tickets in Zendesk
    try {
      fetch('/api/demo/reset', { 
        method: 'POST',
        headers: {
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        }
      }).catch(() => {});
    } catch (e) {}

    setUser(null);
    setToken(null);
    localStorage.removeItem('demo-user');
    localStorage.removeItem('demo-token');
    sessionStorage.removeItem('demo-token');
    setActiveIncident(null);
    setNotifiedMerchants([]);
    setAuthorizedRunbookTitle(null);
    setIsAuthorizingRunbook(null);
    setRunbookExecutionLogs([]);
    setRunbookExecState('idle');
    setRunbookPasscode('');
    window.location.hash = '#/auth';
  };

  const handleResetPortal = async () => {
    if (isResetting) return;
    const confirmReset = window.confirm("Are you sure you want to end the current simulation and clear all tickets? This resets the demo portal to a completely clean slate.");
    if (!confirmReset) return;

    setIsResetting(true);
    setSimulationLogs(prev => [...prev, `[${new Date().toLocaleTimeString('en-US', { hour12: false, timeZone: 'UTC' })} UTC] 🔄 Initiating Demo Reset cleanup protocols...`]);
    try {
      const res = await fetch('/api/demo/reset', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        }
      });
      
      if (res.ok) {
        const result = await res.json();
        setSimulationLogs(prev => [
          ...prev, 
          `[${new Date().toLocaleTimeString('en-US', { hour12: false, timeZone: 'UTC' })} UTC] ✨ Demo Portal successfully reset! Wiped Firebase incidents.`,
          `[${new Date().toLocaleTimeString('en-US', { hour12: false, timeZone: 'UTC' })} UTC] 🧹 Bulk-deleted ${result.zendeskDeletedCount || 0} test tickets from Zendesk.`
        ]);
        
        setActiveIncident(null);
        setNotifiedMerchants([]);
        setZendeskStep(1);
        setZendeskLogs([]);
        setZendeskMasterTicketId(null);
        setIsNotesSynced(false);
        setStatusPagePublished(false);
        setAuthorizedRunbookTitle(null);
        setIsAuthorizingRunbook(null);
        setRunbookExecutionLogs([]);
        setRunbookExecState('idle');
        setRunbookPasscode('');
        window.location.hash = '#/simulator';
      } else {
        showToast(`Failed to reset Demo Portal: ${res.statusText}`, 'error');
      }
    } catch (e: any) {
      showToast(`Error resetting Demo Portal: ${e.message}`, 'error');
    } finally {
      setIsResetting(false);
    }
  };

  const handleTriggerRunbookExecution = async (runbook: any) => {
    setRunbookExecState('executing');
    setRunbookExecutionLogs([]);
    const logs = [
      `[SRE AUTH] 🔐 Human-in-the-loop authorization signature validated. SRE credential matched: ${user?.email || 'sre-operator@google.com'}`,
      `[RUNBOOK EXEC] 🚀 Initiating Remediation Action: "${runbook.title}"`,
      `[RUNBOOK EXEC] 📡 Targeted Entity: ${activeIncident?.dynatraceContext?.ImpactedEntity || 'checkout-svc'}`,
      `[RUNBOOK EXEC] 🔎 DQL Context matched. Extracting log signatures...`,
      `[RUNBOOK EXEC] 🌐 Deploying command footprint...`,
      `[RUNBOOK EXEC] 💻 Command: ${runbook.action}`,
      `[RUNBOOK EXEC] 🔄 Rolling out cluster changes / traffic diversion...`,
      `[RUNBOOK EXEC] ⏳ Estimated settling time: ${runbook.estimatedDowntime || '2 mins'}`,
      `[RUNBOOK EXEC] 📊 Executing post-remediation health check on Grail...`,
      `[RUNBOOK EXEC] 🟢 Health check passed! Error exception loop rate decayed to 0.00%.`,
      `[RUNBOOK EXEC] 🎉 Remediation successfully applied! Incident successfully mitigated via AI Playbook Option.`
    ];

    for (let i = 0; i < logs.length; i++) {
      setRunbookExecutionLogs(prev => [...prev, logs[i]]);
      await new Promise(resolve => setTimeout(resolve, 750));
    }
    setRunbookExecState('success');
    setAuthorizedRunbookTitle(runbook.title);

    if (activeIncident) {
      try {
        await fetch(`/api/incidents/${activeIncident.id}/resolve`, {
          method: 'POST',
          headers: {
            ...(token ? { 'Authorization': `Bearer ${token}` } : {})
          }
        });
      } catch (err) {
        console.error('Failed to trigger incident resolution on backend:', err);
      }
      await fetchLatestIncident(false);
    }
  };

  return (
    <div className="relative min-h-screen pb-12">
            {/* 1. AUTH GATE SCREEN */}
      {screen === 'auth' && (
        <main className="min-h-screen flex items-center justify-center p-4 sm:p-6 lg:p-8 relative overflow-hidden">
          <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-16 flex flex-col justify-center min-h-screen relative z-10 fade-in-up">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
              
              {/* LEFT COLUMN: BRAND STORY & TECHNICAL PRODUCT CAPABILITIES */}
              <div className="lg:col-span-7 space-y-8 text-left">
                {/* Google Cloud Hackathon indicator badge */}
                <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-violet-500/10 border border-violet-500/20 text-violet-300 text-xs font-semibold tracking-wide">
                  <span className="h-1.5 w-1.5 rounded-full bg-violet-400 animate-pulse"></span>
                  <span>Google Cloud Rapid Agent Hackathon 2026</span>
                </div>

                {/* Captivating, Premium Gradient Title */}
                <div className="space-y-4">
                  <h1 className="text-4xl font-extrabold text-white">Incident Bridge</h1>
                  <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-tight">
                    Where Infrastructure Telemetry <br />
                    Meets <span className="bg-linear-to-r from-violet-400 via-indigo-300 to-emerald-400 bg-clip-text text-transparent">Revenue Protection</span>
                  </h2>
                  <p className="text-slate-400 text-base sm:text-lg leading-relaxed max-w-2xl">
                  When a critical outage hits, SREs race through server logs with no idea which enterprise clients are affected. Support gets flooded with angry tickets but has no idea why. The result: SLA breaches, panicked account managers, and clients churning before anyone even picks up the phone.
                  </p>
                  <p className="text-slate-400 text-base sm:text-lg leading-relaxed max-w-2xl">
                    Incident Bridge closes that gap autonomously. The moment an anomaly is detected, a multi-agent AI pipeline cross-references live Dynatrace Grail telemetry - infrastructure error logs enriched with business context events (ARR, SLA thresholds, account ownership) - against your Zendesk support queue — segmenting affected accounts, predicting penalty exposure, and pre-drafting synchronized communications for both teams.
                  </p>
                </div>

                {/* Three Core Integration Pillars */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="glass-panel p-5 rounded-2xl border border-slate-900/60 hover:border-slate-850 transition-all flex flex-col gap-2 space-y-3 group">
                    <div className="space-y-1.5">
                      <span className="text-violet-400 text-xl font-bold block">Autonomous</span>
                      <h3 className="text-white text-xs font-semibold uppercase tracking-wider">Ingestion</h3>
                    </div>
                    <p className="text-slate-400 text-xs sm:text-sm leading-relaxed">
                      Live Dynatrace DQL telemetry ingested the moment an anomaly is detected — no manual alert triage.
                    </p>
                  </div>
                  
                  <div className="glass-panel p-5 rounded-2xl border border-slate-900/60 hover:border-slate-850 transition-all flex flex-col gap-2 space-y-3 group">
                    <div className="space-y-1.5">
                      <span className="text-indigo-400 text-xl font-bold block">Proactive</span>
                      <h3 className="text-white text-xs font-semibold uppercase tracking-wider">Risk Matrix</h3>
                    </div>
                    <p className="text-slate-400 text-xs sm:text-sm leading-relaxed">
                      Cross-references failing merchants against open tickets to surface clients suffering in silence before they escalate.
                    </p>
                  </div>

                  <div className="glass-panel p-5 rounded-2xl border border-slate-900/60 hover:border-slate-850 transition-all flex flex-col gap-2 space-y-3 group">
                    <div className="space-y-1.5">
                      <span className="text-emerald-400 text-xl font-bold block">Closed-Loop</span>
                      <h3 className="text-white text-xs font-semibold uppercase tracking-wider">Response</h3>
                    </div>
                    <p className="text-slate-400 text-xs sm:text-sm leading-relaxed">
                      AI-drafted Slack alerts, status page updates, and Zendesk replies — ready to publish with one click.
                    </p>
                  </div>
                </div>

                {/* Advanced Set-Theory Code Block */}
                <div className="glass-panel p-5 rounded-2xl border border-slate-900/60 bg-slate-950/30 relative overflow-hidden group">
                  <div className="absolute top-0 right-0 p-3 opacity-10 group-hover:opacity-20 transition-all">
                    <svg className="h-20 w-20 text-indigo-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z" />
                    </svg>
                  </div>
                  <div className="flex items-center gap-2 mb-3">
                    <div className="h-2 w-2 rounded-full bg-violet-400"></div>
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400 font-mono">Algorithmic Risk Engine</span>
                  </div>
                  <div className="font-mono text-xs sm:text-sm space-y-2 text-slate-300">
                    <p className="text-slate-500">// Real-time Set-Intersection Mapping</p>
                    <p>
                      <span className="text-violet-400">const</span> <span className="text-indigo-300">EscalatedAccounts</span> = T.<span className="text-emerald-400">intersection</span>(C); <span className="text-slate-500">// T ∩ C (Errors + Ticket)</span>
                    </p>
                    <p>
                      <span className="text-violet-400">const</span> <span className="text-indigo-300">SilentImpact</span> = T.<span className="text-emerald-400">difference</span>(C); <span className="text-slate-500">// T \ C (Errors only, Silent)</span>
                    </p>
                    <p>
                      <span className="text-violet-400">const</span> <span className="text-indigo-300">TotalExposure</span> = T.<span className="text-emerald-400">reduce</span>((acc, m) =&gt; acc + m.ARR, <span className="text-amber-400">0</span>);
                    </p>
                  </div>
                </div>

                {/* "How It Works" Stepper Visualization */}
                <div className="space-y-4 pt-2">
                  <h4 className="text-slate-400 text-md font-bold uppercase tracking-wider">How It Works</h4>
                  <div className="relative border-l border-slate-900 ml-2.5 pl-6 space-y-6 text-sm text-left">
                    <div className="relative">
                      <span className="absolute -left-[30px] top-1 h-3.5 w-3.5 rounded-full bg-indigo-500 ring-4 ring-slate-950"></span>
                      <p className="text-slate-200 text-sm sm:text-base font-bold">1. Ingest Webhook Anomaly</p>
                      <p className="text-slate-400 text-xs sm:text-sm leading-relaxed mt-1">
                        An outage webhook from Dynatrace hits Google Cloud Run, instantly spawning a real-time, shared Firestore incident workspace.
                      </p>
                    </div>
                    <div className="relative">
                      <span className="absolute -left-[30px] top-1 h-3.5 w-3.5 rounded-full bg-violet-500 ring-4 ring-slate-950"></span>
                      <p className="text-slate-200 text-sm sm:text-base font-bold">2. Expose the Silent Impact</p>
                      <p className="text-slate-400 text-xs sm:text-sm leading-relaxed mt-1">
                        The SRE Triage Agent queries Grail logs via DQL, fetches Zendesk tickets, segments affected accounts (Escalated vs. Silent Impact), and predicts real-time SLA ARR penalties.
                      </p>
                    </div>
                    <div className="relative">
                      <span className="absolute -left-[30px] top-1 h-3.5 w-3.5 rounded-full bg-emerald-500 ring-4 ring-slate-950"></span>
                      <p className="text-slate-200 text-sm sm:text-base font-bold">3. Execute Parallel Mitigation Tracks</p>
                      <p className="text-slate-400 text-xs sm:text-sm leading-relaxed mt-1">
                        SREs run validated runbooks and update public status pages. In parallel, Support bulk-links customer tickets in Zendesk and syncs personalized internal suggested responses.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* RIGHT COLUMN: INTERACTIVE OPERATOR GATEWAY TERMINAL */}
              <div className="lg:col-span-5 flex justify-center w-full">
                <div className="glass-panel-glow w-full max-w-lg rounded-3xl p-6 sm:p-8 space-y-6">
                  {/* Header / Logo */}
                  <div className="flex flex-col items-center space-y-3 text-center">
                    <div className="p-3.5 rounded-2xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                      <svg className="h-8 w-8 animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 10V3L4 14H11V21L20 10H13z" />
                      </svg>
                    </div>
                    <div className="space-y-1">
                      <h2 className="text-2xl font-bold tracking-tight text-white">Live Demo Access</h2>
                      <p className="text-slate-500 text-md px-2">Explore the live multi-agent demo</p>
                    </div>
                  </div>

                  {/* Config warning indicator */}
                  {authConfig && authConfig.isMockAuth && (
                    <div className="bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs px-4 py-3 rounded-xl flex items-start gap-2.5 text-left">
                      <svg className="h-4 w-4 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      <span><strong>Demo Mode Active:</strong> Firebase unconfigured. Using strict email whitelist simulated Google Sign-In.</span>
                    </div>
                  )}

                  <div className="space-y-6">

                     {/* JUDGE ACCESS */}
                    <div className="p-5 rounded-2xl bg-slate-950/40 border border-slate-900/60 space-y-4 text-left">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-400 font-mono">Sign-in with Passcode</span>
                        {authConfig?.hasBypassPasscode ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-violet-500/10 border border-violet-500/20 text-violet-300 text-[10px] font-semibold">
                            <span className="h-1 w-1 rounded-full bg-violet-400 animate-pulse"></span>
                            Judge Access
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-[10px] font-semibold">
                            1-Click Sandbox
                          </span>
                        )}
                      </div>
 
                      {authConfig?.hasBypassPasscode ? (
                        /* Case 1: Passcode Required (Production Guest Gate) */
                        <form onSubmit={handlePasscodeBypass} className="space-y-4">
                          <div className="space-y-1.5">
                            <input
                              id="passcode-input"
                              type="password"
                              placeholder="Enter passcode from Devpost submission"
                              value={passcode}
                              onChange={e => setPasscode(e.target.value)}
                              className="w-full px-4 py-3 rounded-xl bg-slate-950/80 border border-violet-800 text-white placeholder-slate-600 focus:outline-none focus:border-violet-500 text-sm transition-all"
                              required
                            />
                          </div>
 
                          <button
                            type="submit"
                            disabled={isAuthLoading}
                            className="w-full flex items-center justify-center gap-3 bg-linear-to-r from-violet-600 to-indigo-600 text-white font-bold py-3 px-4 rounded-xl hover:from-violet-500 hover:to-indigo-500 hover:scale-[1.01] active:scale-[0.99] transition-all shadow-lg shadow-violet-950/30 disabled:opacity-50 text-sm cursor-pointer"
                          >
                            Enter Demo →
                          </button>
                        </form>
                      ) : (
                        /* Case 2: Local Dev (No passcode - 1-Click Launch) */
                        <form onSubmit={handleAuthSubmit} className="space-y-4">
                          <p className="text-xs text-slate-400 leading-relaxed">
                            No passcode configured. Instantly explore the multi-agent incident dashboard in local dev mode.
                          </p>
 
                          {selectedMockRole === 'custom' ? (
                            <div className="space-y-2 pt-1">
                              <label htmlFor="custom-email" className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block font-mono">Custom Email Address</label>
                              <input
                                id="custom-email"
                                type="email"
                                placeholder="e.g. name@company.com"
                                value={customEmail}
                                onChange={e => setCustomEmail(e.target.value)}
                                className="w-full px-4 py-3 rounded-xl bg-slate-950/80 border border-slate-900 text-white placeholder-slate-600 focus:outline-none focus:border-violet-500 text-sm transition-all"
                                required
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedMockRole('operator');
                                  setCustomEmail('');
                                }}
                                className="text-[10px] text-violet-400 hover:text-violet-300 underline cursor-pointer"
                              >
                                Back to Default Sandbox Operator
                              </button>
                            </div>
                          ) : (
                            <div className="text-right">
                              <button
                                type="button"
                                onClick={() => setSelectedMockRole('custom')}
                                className="text-xs text-violet-400 hover:text-violet-300 hover:underline transition-all cursor-pointer font-medium"
                              >
                                Sign In with Custom Email Address
                              </button>
                            </div>
                          )}
 
                          <button
                            type="submit"
                            disabled={isAuthLoading}
                            className="w-full flex items-center justify-center gap-3 bg-linear-to-r from-violet-600 to-indigo-600 text-white font-bold py-3 px-4 rounded-xl hover:from-violet-500 hover:to-indigo-500 hover:scale-[1.01] active:scale-[0.99] transition-all shadow-lg shadow-violet-950/30 disabled:opacity-50 text-sm cursor-pointer"
                          >
                            Launch Sandbox Session →
                          </button>
                        </form>
                      )}
                    </div>
                    
                    {/* GOOGLE SSO */}
                    <div className="p-5 rounded-2xl bg-slate-950/40 border border-slate-900/60 space-y-4 text-left">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-400 font-mono">Sign-in with Google</span>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-[10px] font-semibold">
                          <span className="h-1 w-1 rounded-full bg-emerald-400 animate-pulse"></span>
                          Single Sign On
                        </span>
                      </div>
                   
                      {authConfig && !authConfig.isMockAuth && authConfig.googleClientId ? (
                        <div className="w-full flex justify-center py-2.5 bg-slate-950/50 rounded-xl border border-slate-900 p-4">
                          <div id="google-signin-btn-container" className="w-full flex justify-center min-h-11"></div>
                        </div>
                      ) : (
                        <div className="w-full flex justify-center py-2.5 bg-slate-950/50 rounded-xl border border-slate-900 p-4">
                          <button
                            type="button"
                            disabled
                            className="w-full max-w-[320px] flex items-center justify-center gap-3 bg-slate-900/40 border border-slate-800 text-slate-500 font-bold py-2.5 px-4 rounded-lg opacity-75 cursor-not-allowed text-xs"
                          >
                            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24">
                              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.18 1-.78 1.85-1.63 2.42v2.77h2.64c1.63-1.5 2.56-3.71 2.56-5.2z"/>
                              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-2.64-2.77c-.74.5-1.68.8-2.72.8-2.85 0-5.27-1.92-6.13-4.51H1.05v2.85C2.86 19.8 7.01 23 12 23z"/>
                              <path fill="#FBBC05" d="M5.87 13.86a6.83 6.83 0 0 1 0-2.22V8.79H1.05a11.96 11.96 0 0 0 0 6.42l4.82-1.35z"/>
                              <path fill="#EA4335" d="M12 4.75c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 1.44 14.97 1 12 1 7.01 1 2.86 4.2 1.05 7.94l4.82 2.85c.86-2.59 3.28-4.51 6.13-4.51z"/>
                            </svg>
                            <span>Google SSO Inactive (Optional/Local Dev)</span>
                          </button>
                        </div>
                      )}
                      <p className="text-[12px] text-slate-500 leading-relaxed text-center">
                        Whitelisted domains: <code className="text-slate-400">@google.com</code>, <code className="text-slate-400">@dynatrace.com</code>, <code className="text-slate-400">@devpost.com</code>
                      </p>
                    </div>                   
                  </div>
 
                  {/* Error alerts */}
                  {authError && (
                    <div className="mt-4 bg-red-500/10 border border-red-500/20 text-red-300 text-xs px-4 py-3 rounded-xl leading-relaxed text-left">
                      {authError}
                    </div>
                  )}
 
                  {/* Footer metadata */}
                  <div className="pt-4 border-t border-slate-900/60 flex justify-between items-center text-[11px]">
                    <span className="text-slate-600 font-medium">v1.1.0-secure</span>
                  </div>
                </div>
              </div>

            </div>
          </div>
        </main>
      )}

      {/* 2. INCIDENT SIMULATOR SCREEN */}
      {screen === 'simulator' && (
        <main className="flex min-h-screen items-center justify-center p-4">
          <div className="glass-panel w-full max-w-2xl rounded-2xl p-8 fade-in-up">
            <div className="flex justify-between items-center mb-6">
              <div className="flex items-center gap-3">
                <div className="h-2 w-2 rounded-full bg-green-400 animate-ping"></div>
                <h1 className="text-xl font-bold text-white">Simulation Control Panel</h1>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleResetPortal}
                  disabled={isResetting || isSimulating}
                  className="text-sm text-red-400 hover:text-red-300 flex items-center gap-1 hover:underline disabled:opacity-50"
                  title="Wipe Firebase active incidents and delete test tickets from Zendesk"
                >
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                  Reset Portal
                </button>
                <span className="text-slate-800">|</span>
                <button type="button" onClick={handleSignOut} className="text-sm text-slate-400 hover:text-white hover:underline">
                  Sign Out
                </button>
              </div>
            </div>

            <p className="text-slate-300 text-sm mb-6">
              Trigger a realistic observability failure scenario to test the Incident Bridge. This registers simulated metrics, injects problem timelines in Dynatrace, and dispatches API-level routing.
            </p>

            <form onSubmit={handleTriggerSimulation} className="space-y-6">
              <div className="space-y-3">
                <label className="text-sm font-semibold text-slate-400 uppercase tracking-wider">Select Failure Scenario</label>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Scenario A */}
                  <div
                    onClick={() => !isSimulating && setSimulationScenario('checkout-outage')}
                    className={`p-4 rounded-xl border cursor-pointer transition-all ${
                      simulationScenario === 'checkout-outage'
                        ? 'border-indigo-500 bg-indigo-500/5'
                        : 'border-slate-800 bg-slate-900/20 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1.5">
                      <svg className="h-5 w-5 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
                      </svg>
                      <h3 className="font-semibold text-white text-sm">Checkout Gateway Timeout</h3>
                    </div>
                    <p className="text-slate-400 text-sm leading-relaxed">
                      Simulates a Payment Gateway Database connection pool exhaustion. <strong>Correlates 3-4 checkout customer tickets.</strong>
                    </p>
                  </div>

                  {/* Scenario B */}
                  <div
                    onClick={() => !isSimulating && setSimulationScenario('gateway-outage')}
                    className={`p-4 rounded-xl border cursor-pointer transition-all ${
                      simulationScenario === 'gateway-outage'
                        ? 'border-indigo-500 bg-indigo-500/5'
                        : 'border-slate-800 bg-slate-900/20 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1.5">
                      <svg className="h-5 w-5 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                      </svg>
                      <h3 className="font-semibold text-white text-sm">OAuth Gateway Failure</h3>
                    </div>
                    <p className="text-slate-400 text-sm leading-relaxed">
                      Simulates an invalid API Webhook signature verification error. <strong>Correlates 3 API webhook customer tickets.</strong>
                    </p>
                  </div>
                </div>
              </div>

              {/* Simulation active status logs */}
              {simulationLogs.length > 0 && (
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-slate-400 uppercase tracking-wider">Execution Pipeline Console</label>
                  <div className="h-44 rounded-lg bg-black/60 border border-slate-900 font-mono text-[11px] p-4 overflow-y-auto leading-relaxed text-emerald-400">
                    {simulationLogs.map((logStr, i) => (
                      <div key={i} className={i === simulationLogs.length - 1 ? "cursor-blink" : ""}>{logStr}</div>
                    ))}
                    <div ref={terminalEndRef}></div>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={isSimulating}
                className="w-full flex items-center justify-center gap-2 bg-linear-to-r from-violet-600 to-indigo-600 text-white font-bold py-3.5 px-4 rounded-xl hover:from-violet-500 hover:to-indigo-500 transition-all shadow-lg disabled:opacity-50"
              >
                {isSimulating ? (
                  <>
                    <svg className="animate-spin h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    Simulating Outage Orchestration...
                  </>
                ) : (
                  <>
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14H11V21L20 10H13z" />
                    </svg>
                    Inject Outage Incident & Run AI
                  </>
                )}
              </button>
            </form>
          </div>
        </main>
      )}

      {/* 3. MULTI-TAB DASHBOARD SCREEN */}
      {screen === 'dashboard' && (
        <>
          {/* Main Top Nav Header */}
          <header className="glass-panel sticky top-0 z-50 mb-8 border-b border-slate-900 bg-slate-950/80 backdrop-blur-md">
            <div className="mx-auto max-w-none px-4 sm:px-8 lg:px-12 h-16 flex justify-between items-center">
              {/* Logo / Left */}
              <div className="flex items-center gap-3">
                <span className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400">
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14H11V21L20 10H13z" />
                  </svg>
                </span>
                <div>
                  <h1 className="text-sm font-bold text-white tracking-wide leading-none">Incident Bridge</h1>
                  <span className="text-sm text-slate-500 uppercase tracking-widest">Coordinated Control Center</span>
                </div>
                
                {/* Active alert status badge */}
                {activeIncident ? (
                  <span className="ml-3 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-sm font-semibold bg-red-400/10 text-red-300 border border-red-500/15 animate-pulse">
                    <span className="h-1.5 w-1.5 rounded-full bg-red-400"></span>
                    ACTIVE {activeIncident.id}
                  </span>
                ) : (
                  <span className="ml-3 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-sm font-semibold bg-emerald-400/10 text-emerald-300 border border-emerald-500/15">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400"></span>
                    SYSTEM HEALTHY
                  </span>
                )}
              </div>

              {/* Middle Navigation Tabs */}
              <div className="flex gap-1.5 bg-slate-900/60 p-1 rounded-xl border border-slate-800">
                <button
                  onClick={() => setActiveTab('sre')}
                  className={`px-4 py-1.5 rounded-lg text-sm font-semibold tracking-wide transition-all ${
                    activeTab === 'sre'
                      ? 'bg-indigo-500/15 text-indigo-200 border border-indigo-500/10 shadow-sm'
                      : 'text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  SRE Center
                </button>
                <button
                  onClick={() => setActiveTab('support')}
                  className={`px-4 py-1.5 rounded-lg text-sm font-semibold tracking-wide transition-all ${
                    activeTab === 'support'
                      ? 'bg-indigo-500/15 text-indigo-200 border border-indigo-500/10 shadow-sm'
                      : 'text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  Support Hub
                </button>
              </div>

              {/* Profile / Dropdown */}
              <div className="flex items-center gap-4">
                <button
                  onClick={handleResetPortal}
                  disabled={isResetting}
                  className="hidden md:inline-flex text-sm px-3 py-1.5 rounded-lg border border-red-500/20 bg-red-500/5 text-red-400 hover:border-red-500/40 hover:text-red-300 transition-all gap-1.5 items-center disabled:opacity-50"
                  title="Wipe current incident & Zendesk test tickets"
                >
                  {isResetting ? (
                    <>
                      <svg className="animate-spin h-3.5 w-3.5" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                      </svg>
                      Resetting...
                    </>
                  ) : (
                    <>
                      <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                      Reset Simulation
                    </>
                  )}
                </button>

                <button
                  onClick={() => window.location.hash = '#/simulator'}
                  className="hidden md:inline-flex text-sm px-3 py-1.5 rounded-lg border border-slate-800 bg-slate-900/20 text-slate-400 hover:border-slate-700 hover:text-white transition-all"
                >
                  Change Scenario
                </button>

                {user && (
                  <div className="flex items-center gap-2.5 pl-3 border-l border-slate-900">
                    <img className="h-8 w-8 rounded-full border border-slate-800" src={user.photoURL} alt={user.displayName} />
                    <div className="hidden lg:block text-left">
                      <p className="text-sm font-bold text-white leading-tight">{user.displayName}</p>
                      <p className="text-sm text-slate-500 truncate max-w-32 leading-none">{user.email}</p>
                    </div>
                    <button
                      onClick={handleSignOut}
                      className="p-1 rounded text-slate-400 hover:text-red-400 transition-all hover:bg-slate-900/30"
                      title="Sign Out"
                    >
                      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                      </svg>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </header>

          <main className="mx-auto max-w-none px-4 sm:px-8 lg:px-12 fade-in-up">
            {dashboardLoading && (
              <div className="mb-4 bg-indigo-500/5 border border-indigo-500/10 text-indigo-300 text-sm px-4 py-2.5 rounded-lg flex items-center gap-2 text-left animate-pulse">
                <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                </svg>
                <span>Loading latest dashboard telemetry...</span>
              </div>
            )}

            {!activeIncident ? (
              <div className="glass-panel text-center py-16 px-4 rounded-2xl max-w-lg mx-auto">
                <svg className="mx-auto h-12 w-12 text-slate-500 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <h3 className="text-lg font-bold text-white">No active incidents</h3>
                <p className="text-slate-400 text-sm mt-1 mb-6">Go back to the simulation panel to trigger an incident.</p>
                <button
                  onClick={() => window.location.hash = '#/simulator'}
                  className="bg-indigo-600 text-white text-sm font-semibold py-2.5 px-4 rounded-lg hover:bg-indigo-500 transition-all"
                >
                  Go to Simulator
                </button>
              </div>
            ) : (
              activeTab === 'sre' ? (
                <SreCenter
                  activeIncident={activeIncident}
                  token={token}
                  isDeclaring={isDeclaring}
                  handleDeclareIncident={handleDeclareIncident}
                  statusPagePublished={statusPagePublished}
                  setStatusPagePublished={setStatusPagePublished}
                  fetchLatestIncident={fetchLatestIncident}
                  authorizedRunbookTitle={authorizedRunbookTitle}
                  isAuthorizingRunbook={isAuthorizingRunbook}
                  setIsAuthorizingRunbook={setIsAuthorizingRunbook}
                  runbookPasscode={runbookPasscode}
                  setRunbookPasscode={setRunbookPasscode}
                  runbookExecState={runbookExecState}
                  setRunbookExecState={setRunbookExecState}
                  runbookExecutionLogs={runbookExecutionLogs}
                  setRunbookExecutionLogs={setRunbookExecutionLogs}
                  dqlQuery={dqlQuery}
                  setDqlQuery={setDqlQuery}
                  isDqlExecuting={isDqlExecuting}
                  setIsDqlExecuting={setIsDqlExecuting}
                  dqlResults={dqlResults}
                  setDqlResults={setDqlResults}
                  dqlExplanation={dqlExplanation}
                  setDqlExplanation={setDqlExplanation}
                  handleDqlSubmit={handleDqlSubmit}
                  sreTerminalEndRef={sreTerminalEndRef}
                  showToast={showToast}
                />
              ) : (
                <SupportHub
                  activeIncident={activeIncident}
                  token={token}
                  zendeskStep={zendeskStep}
                  setZendeskStep={setZendeskStep}
                  isZendeskLoading={isZendeskLoading}
                  setIsZendeskLoading={setIsZendeskLoading}
                  zendeskLogs={zendeskLogs}
                  setZendeskLogs={setZendeskLogs}
                  zendeskMasterTicketId={zendeskMasterTicketId}
                  setZendeskMasterTicketId={setZendeskMasterTicketId}
                  isNotesSynced={isNotesSynced}
                  setIsNotesSynced={setIsNotesSynced}
                  notifiedMerchants={notifiedMerchants}
                  setNotifiedMerchants={setNotifiedMerchants}
                  loadingProactiveMerchants={loadingProactiveMerchants}
                  setLoadingProactiveMerchants={setLoadingProactiveMerchants}
                  zendeskTerminalEndRef={zendeskTerminalEndRef}
                  runZendeskPipelineStep={runZendeskPipelineStep}
                  handleCreateProactiveTicket={handleCreateProactiveTicket}
                />
              )
            )}
          </main>
        </>
      )}

      {/* HUMAN-IN-THE-LOOP REMEDIATION MODAL */}
      {isAuthorizingRunbook && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="glass-panel w-full max-w-xl rounded-2xl border border-indigo-500/20 p-6 space-y-6 text-left shadow-2xl animate-fade-in-up">
            <div className="flex justify-between items-start pb-3 border-b border-slate-900">
              <div className="space-y-0.5">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <span className="p-1 rounded bg-rose-500/10 text-rose-400">
                    <svg className="h-4 w-4 animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                    </svg>
                  </span>
                  Human-in-the-Loop SRE Authorization
                </h3>
                <p className="text-sm text-slate-500">Remediation actions require SRE certification before deployment to production environments.</p>
              </div>
              <button
                disabled={runbookExecState === 'executing'}
                onClick={() => setIsAuthorizingRunbook(null)}
                className="text-slate-500 hover:text-white transition-all text-sm p-1"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              <div className="p-4 bg-slate-950/50 rounded-xl border border-slate-900 space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-sm font-bold text-white leading-snug">{isAuthorizingRunbook.title}</span>
                  <span className={`text-[8px] font-extrabold px-1.5 py-0.5 rounded border uppercase tracking-wider ${
                    isAuthorizingRunbook.risk.toLowerCase() === 'low' 
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' 
                      : isAuthorizingRunbook.risk.toLowerCase().startsWith('med') 
                        ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' 
                        : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                  }`}>
                    Risk: {isAuthorizingRunbook.risk}
                  </span>
                </div>
                <p className="text-sm text-slate-400 leading-relaxed">{isAuthorizingRunbook.description}</p>
                
                <div className="space-y-1">
                  <label className="text-[8px] font-bold text-slate-500 uppercase tracking-widest block">Deployment Target</label>
                  <code className="text-sm text-slate-300 font-mono bg-black/40 px-2 py-1 rounded block border border-slate-900/60 select-all overflow-scroll">
                    {isAuthorizingRunbook.action}
                  </code>
                </div>
              </div>

              {runbookExecState === 'idle' ? (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-[9px] font-extrabold text-slate-400 uppercase tracking-wider block">Verify Safe Scope & Authorize</label>
                    <div className="space-y-2.5">
                      <label className="flex items-start gap-2 text-sm text-slate-300 select-none cursor-pointer">
                        <input
                          id="confirm-operator"
                          type="checkbox"
                          className="mt-0.5 rounded accent-indigo-600 cursor-pointer"
                        />
                        <span>I certify that I am a whitelisted operator and have matched Dynatrace log scope metrics.</span>
                      </label>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="confirm-passcode" className="text-[9px] font-extrabold text-slate-400 uppercase tracking-wider block">
                      To deploy, type <span className="text-indigo-400 font-mono">CONFIRM</span> below
                    </label>
                    <input
                      id="confirm-passcode"
                      type="text"
                      placeholder="Type CONFIRM in uppercase"
                      value={runbookPasscode}
                      onChange={(e) => setRunbookPasscode(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg bg-black border border-slate-800 text-white placeholder-slate-700 font-mono focus:outline-none focus:border-indigo-500 transition-all uppercase"
                    />
                  </div>

                  <div className="flex gap-2 justify-end pt-2">
                    <button
                      onClick={() => setIsAuthorizingRunbook(null)}
                      className="px-3 py-1.5 text-sm text-slate-400 hover:text-white transition-all font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      disabled={runbookPasscode.trim() !== 'CONFIRM'}
                      onClick={() => handleTriggerRunbookExecution(isAuthorizingRunbook)}
                      className="px-4 py-1.5 text-sm font-bold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg shadow transition-all disabled:opacity-30 disabled:cursor-not-allowed hover:scale-[1.01] active:scale-[0.99] flex items-center gap-1.5"
                    >
                      <svg className="h-4 w-4 animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14H11V21L20 10H13z" />
                      </svg>
                      Deploy Runbook Option
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <label className="text-[8px] font-bold text-slate-500 uppercase tracking-widest block">Deployment Execution Output</label>
                  <div className="bg-black/95 rounded-xl border border-slate-900 p-4 h-52 font-mono text-sm text-emerald-400 overflow-y-auto space-y-1.5 leading-relaxed">
                    {runbookExecutionLogs.map((logStr, idx) => (
                      <div key={idx} className={idx === runbookExecutionLogs.length - 1 && runbookExecState === 'executing' ? 'cursor-blink' : ''}>
                        {logStr}
                      </div>
                    ))}
                  </div>

                  {runbookExecState === 'success' && (
                    <div className="flex gap-2 justify-end">
                      <button
                        onClick={() => setIsAuthorizingRunbook(null)}
                        className="px-4 py-2 text-sm font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg shadow transition-all flex items-center gap-1"
                      >
                        Close and Sync Workspace
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-6 right-6 z-[100] max-w-md animate-fade-in-up">
          <div className={`glass-panel p-4 rounded-xl border flex items-start gap-3 shadow-2xl ${
            toast.type === 'success' 
              ? 'border-emerald-500/30 bg-emerald-950/40 text-emerald-200' 
              : 'border-rose-500/30 bg-rose-950/40 text-rose-200'
          }`}>
            <span className={`p-1.5 rounded-lg shrink-0 ${
              toast.type === 'success' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
            }`}>
              {toast.type === 'success' ? (
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              ) : (
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              )}
            </span>
            <div className="space-y-1 flex-1 min-w-0">
              <p className="text-sm font-semibold text-white">
                {toast.type === 'success' ? 'Success' : 'Error'}
              </p>
              <p className="text-xs text-slate-300 leading-normal break-words">
                {toast.message}
              </p>
            </div>
            <button 
              onClick={() => setToast(null)}
              className="text-slate-400 hover:text-white transition-colors p-1"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
