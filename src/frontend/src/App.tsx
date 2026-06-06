import React, { useState, useEffect, useRef } from 'react';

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
  } | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [customEmail, setCustomEmail] = useState('');
  const [passcode, setPasscode] = useState('');
  const [isPasscodeFieldOpen, setIsPasscodeFieldOpen] = useState(false);
  const [isAuthLoading, setIsPasscodeLoading] = useState(false);
  const [selectedMockRole, setSelectedMockRole] = useState<'sre' | 'support' | 'custom'>('sre');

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

  // Ref for terminal logs auto-scroll
  const terminalEndRef = useRef<HTMLDivElement>(null);
  const zendeskTerminalEndRef = useRef<HTMLDivElement>(null);
  const sreTerminalEndRef = useRef<HTMLDivElement>(null);

  // Load config on mount
  useEffect(() => {
    fetch('/api/demo/config')
      .then(res => res.json())
      .then(data => {
        setAuthConfig(data);
        // Since token is memory-only and is lost on refresh, we clear local storage and prompt for fresh login.
        const storedUser = localStorage.getItem('demo-user');
        if (storedUser) {
          localStorage.removeItem('demo-user');
          setUser(null);
          setScreen('auth');
        }
      })
      .catch(err => console.error('Failed to load demo config', err));
  }, []);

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

  useEffect(() => {
    if (sreTerminalEndRef.current) {
      sreTerminalEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeIncident?.triageLogs]);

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
        
        // Reset Zendesk stepper if a completely new incident is loaded
        if (activeIncident && activeIncident.id !== incident.id) {
          setZendeskStep(1);
          setZendeskMasterTicketId(null);
          setIsNotesSynced(false);
          setZendeskLogs([]);
          setStatusPagePublished(false);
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
      // Strip token before storing in localStorage to prevent credential leakage
      const { token: _, ...userWithoutToken } = matchedUser;
      localStorage.setItem('demo-user', JSON.stringify(userWithoutToken));
      setScreen('simulator');
      setAuthError(null);
    } catch (e: any) {
      console.error("Error processing Google login:", e);
      setAuthError(`Sign-In Error: ${e.message || "An unexpected error occurred during Google Sign-In."}`);
    }
  };

  // Render Google Sign-In Button on mount/config load
  useEffect(() => {
    if (!authConfig || !authConfig.googleClientId || screen !== 'auth' || isPasscodeFieldOpen) return;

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
  }, [authConfig, screen, isPasscodeFieldOpen]);

  // Auth gate validator
  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setIsPasscodeLoading(true);

    const emailToValidate = selectedMockRole === 'sre' 
      ? 'alex.sre@google.com' 
      : selectedMockRole === 'support' 
      ? 'katie.support@google.com' 
      : customEmail.trim();

    if (!emailToValidate || !emailToValidate.includes('@')) {
      setAuthError('Please enter a valid email address.');
      setIsPasscodeLoading(false);
      return;
    }

    const lowerEmail = emailToValidate.toLowerCase();
    const domain = lowerEmail.substring(lowerEmail.lastIndexOf('@') + 1);

    // Whitelist check
    const allowedDomains = ['google.com', 'dynatrace.com', 'devpost.com', 'rapid-agent.devpost.com'];
    const whitelistedIndividualEmails = authConfig?.allowedIndividualEmails || [];

    const isDomainAllowed = allowedDomains.includes(domain);
    const isEmailAllowed = whitelistedIndividualEmails.includes(lowerEmail);

    if (!isDomainAllowed && !isEmailAllowed) {
      setAuthError(`Access Blocked: Your email domain (${domain}) is not whitelisted. Access is strictly restricted to judges from Google, Dynatrace, Devpost and explicitly whitelisted emails.`);
      setIsPasscodeLoading(false);
      return;
    }

    const matchedUser: WhitelistedUser = {
      email: emailToValidate,
      displayName: selectedMockRole === 'sre' 
        ? 'Alex (SRE Lead)' 
        : selectedMockRole === 'support' 
        ? 'Katie (Support Lead)' 
        : emailToValidate.split('@')[0],
      photoURL: `https://api.dicebear.com/7.x/bottts/svg?seed=${emailToValidate}`,
      token: "Fake-token" // Default fallback for local mock auth simulation
    };

    setUser(matchedUser);
    setToken("Fake-token");
    // Strip token before storing in localStorage to prevent credential leakage
    const { token: _, ...userWithoutToken } = matchedUser;
    localStorage.setItem('demo-user', JSON.stringify(userWithoutToken));
    setScreen('simulator');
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
        // Strip token before storing in localStorage to prevent credential leakage
        const { token: _, ...userWithoutToken } = data.user;
        localStorage.setItem('demo-user', JSON.stringify(userWithoutToken));
        setScreen('simulator');
      }
    } catch (err: any) {
      setAuthError('Connection failed. Please ensure the backend is running.');
    } finally {
      setIsPasscodeLoading(false);
    }
  };

  // Trigger Simulation Outage
  const handleTriggerSimulation = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSimulating(true);
    setSimulationLogs([]);

    const log = (msg: string) => {
      setSimulationLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] ${msg}`]);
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
        body: JSON.stringify({ simulationType: simulationScenario })
      });

      const data = await res.json();
      if (res.ok) {
        log(`🎯 Dynatrace problem ingested! Webhook received on local port 8080.`);
        log(`🔬 Triage Coordinator: Triggered AI Scan for incident.`);
        await new Promise(resolve => setTimeout(resolve, 800));
        log(`🎉 Simulation started successfully! Redirecting to Live Dashboard...`);
        await new Promise(resolve => setTimeout(resolve, 1200));
        
        await fetchLatestIncident(true);
        setScreen('dashboard');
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
      setZendeskLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] ${msg}`]);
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
          log(`HTTP 201 Created -> Created Problem Ticket #${data.ticket.id} (${data.ticket.isMock ? 'SIMULATED MOCK' : 'LIVE ZENDESK'}).`);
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
    setActiveIncident(null);
    setNotifiedMerchants([]);
    setScreen('auth');
  };

  const handleResetPortal = async () => {
    if (isResetting) return;
    const confirmReset = window.confirm("Are you sure you want to end the current simulation and clear all tickets? This resets the demo portal to a completely clean slate.");
    if (!confirmReset) return;

    setIsResetting(true);
    setSimulationLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] 🔄 Initiating Demo Reset cleanup protocols...`]);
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
          `[${new Date().toLocaleTimeString()}] ✨ Demo Portal successfully reset! Wiped Firebase incidents.`,
          `[${new Date().toLocaleTimeString()}] 🧹 Bulk-deleted ${result.zendeskDeletedCount || 0} test tickets from Zendesk.`
        ]);
        
        setActiveIncident(null);
        setNotifiedMerchants([]);
        setZendeskStep(1);
        setZendeskLogs([]);
        setZendeskMasterTicketId(null);
        setIsNotesSynced(false);
        setStatusPagePublished(false);
        setScreen('simulator');
      } else {
        alert(`Failed to reset Demo Portal: ${res.statusText}`);
      }
    } catch (e: any) {
      alert(`Error resetting Demo Portal: ${e.message}`);
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="relative min-h-screen pb-12">
      {/* Background Mesh animated element */}
      <div className="background-mesh"></div>

      {/* 1. AUTH GATE SCREEN */}
      {screen === 'auth' && (
        <main className="flex min-h-screen items-center justify-center p-4">
          <div className="glass-panel-glow w-full max-w-lg rounded-2xl p-8 fade-in-up text-center">
            {/* Header / Logo */}
            <div className="mb-6 flex justify-center text-violet-400">
              <svg className="h-12 w-12 animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 10V3L4 14H11V21L20 10H13z" />
              </svg>
            </div>
            
            <h1 className="text-3xl font-extrabold tracking-tight text-white mb-2">Incident Bridge</h1>
            <p className="text-slate-400 text-sm mb-6 leading-relaxed">
              AI-Driven Observability & Support Ticket Orchestration Gateway. Secure, seamless cross-tool automated bridge.
            </p>

            {/* Config warning indicator */}
            {authConfig && authConfig.isMockAuth && (
              <div className="mb-6 bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs px-4 py-2.5 rounded-lg flex items-center gap-2.5 text-left">
                <svg className="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span><strong>Demo Mode Active:</strong> Firebase is unconfigured, using strict email whitelisting simulated Google Sign-In.</span>
              </div>
            )}

            {/* Auth forms */}
            {!isPasscodeFieldOpen ? (
              authConfig && !authConfig.isMockAuth && authConfig.googleClientId ? (
                <div className="space-y-4 py-2 flex flex-col items-center">
                  <div className="text-center w-full">
                    <p className="text-slate-400 text-xs font-semibold uppercase tracking-wider mb-4">Secure Google Sign-In Required</p>
                    <div className="w-full flex justify-center py-2 bg-slate-950/40 rounded-xl border border-slate-900/80 p-6">
                      <div id="google-signin-btn-container" className="w-full flex justify-center min-h-[44px]"></div>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed text-center px-4">
                    Authorized domains: <code className="text-slate-400">@google.com</code>, <code className="text-slate-400">@dynatrace.com</code>, <code className="text-slate-400">@devpost.com</code>, <code className="text-slate-400">@rapid-agent.devpost.com</code>, or whitelisted personal emails.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleAuthSubmit} className="space-y-4">
                  <div className="text-left space-y-1.5">
                    <label className="text-xs font-semibold text-slate-400">SELECT YOUR ROLE / PROFILE</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedMockRole('sre')}
                        className={`px-4 py-2.5 rounded-lg border text-sm font-medium transition-all ${
                          selectedMockRole === 'sre'
                            ? 'border-violet-500 bg-violet-500/10 text-violet-300'
                            : 'border-slate-800 bg-slate-900/40 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        🚀 SRE Lead
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedMockRole('support')}
                        className={`px-4 py-2.5 rounded-lg border text-sm font-medium transition-all ${
                          selectedMockRole === 'support'
                            ? 'border-violet-500 bg-violet-500/10 text-violet-300'
                            : 'border-slate-800 bg-slate-900/40 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        🛡️ Support Lead
                      </button>
                    </div>
                  </div>

                  {selectedMockRole === 'custom' ? (
                    <div className="text-left space-y-1">
                      <label htmlFor="custom-email" className="text-xs font-medium text-slate-400">Or enter Whitelisted Email</label>
                      <input
                        id="custom-email"
                        type="email"
                        placeholder="e.g. name@google.com"
                        value={customEmail}
                        onChange={e => setCustomEmail(e.target.value)}
                        className="w-full px-4 py-2.5 rounded-lg bg-slate-950/80 border border-slate-800 text-white placeholder-slate-600 focus:outline-none focus:border-violet-500 text-sm transition-all"
                      />
                    </div>
                  ) : (
                    <div className="text-center">
                      <button
                        type="button"
                        onClick={() => setSelectedMockRole('custom')}
                        className="text-xs text-violet-400 hover:text-violet-300 hover:underline"
                      >
                        Sign In with Custom Email Whitelist instead
                      </button>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isAuthLoading}
                    className="w-full flex items-center justify-center gap-3 bg-white text-slate-950 font-semibold py-3 px-4 rounded-xl hover:bg-slate-100 transition-all shadow-lg hover:scale-[1.01] active:scale-[0.99]"
                  >
                    <svg className="h-5 w-5" viewBox="0 0 24 24">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.18 1-.78 1.85-1.63 2.42v2.77h2.64c1.63-1.5 2.56-3.71 2.56-5.2z"/>
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-2.64-2.77c-.74.5-1.68.8-2.72.8-2.85 0-5.27-1.92-6.13-4.51H1.05v2.85C2.86 19.8 7.01 23 12 23z"/>
                      <path fill="#FBBC05" d="M5.87 13.86a6.83 6.83 0 0 1 0-2.22V8.79H1.05a11.96 11.96 0 0 0 0 6.42l4.82-1.35z"/>
                      <path fill="#EA4335" d="M12 4.75c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 1.44 14.97 1 12 1 7.01 1 2.86 4.2 1.05 7.94l4.82 2.85c.86-2.59 3.28-4.51 6.13-4.51z"/>
                    </svg>
                    Sign In with Google
                  </button>
                </form>
              )
            ) : (
              <form onSubmit={handlePasscodeBypass} className="space-y-4">
                <div className="text-left space-y-1">
                  <label htmlFor="passcode-input" className="text-xs font-semibold text-slate-400">ENTER REVIEWER BYPASS PASSCODE</label>
                  <input
                    id="passcode-input"
                    type="password"
                    placeholder="Enter Devpost Passcode"
                    value={passcode}
                    onChange={e => setPasscode(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-lg bg-slate-950/80 border border-slate-800 text-white placeholder-slate-600 focus:outline-none focus:border-violet-500 text-sm transition-all"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={isAuthLoading}
                  className="w-full bg-violet-600 text-white font-semibold py-2.5 px-4 rounded-xl hover:bg-violet-500 transition-all shadow-lg text-sm"
                >
                  Verify Bypass Passcode
                </button>
              </form>
            )}

            {/* Error alerts */}
            {authError && (
              <div className="mt-4 bg-red-500/10 border border-red-500/20 text-red-300 text-xs px-4 py-3 rounded-lg leading-relaxed text-left">
                {authError}
              </div>
            )}

            {/* Toggle passcode bypass links */}
            <div className="mt-6 border-t border-slate-900 pt-4 flex justify-between items-center text-xs">
              <button
                type="button"
                onClick={() => {
                  setIsPasscodeFieldOpen(!isPasscodeFieldOpen);
                  setAuthError(null);
                }}
                className="text-slate-400 hover:text-white transition-all underline"
              >
                {isPasscodeFieldOpen ? 'Back to Google Login' : '🔑 Enter Judge Passcode Bypass'}
              </button>
              
              <span className="text-slate-600 text-[10px]">v1.0.4-hackathon</span>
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
                  className="text-xs text-red-400 hover:text-red-300 flex items-center gap-1 hover:underline disabled:opacity-50"
                  title="Wipe Firebase active incidents and delete test tickets from Zendesk"
                >
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                  Reset Portal
                </button>
                <span className="text-slate-800">|</span>
                <button type="button" onClick={handleSignOut} className="text-xs text-slate-400 hover:text-white hover:underline">
                  Sign Out
                </button>
              </div>
            </div>

            <p className="text-slate-300 text-sm mb-6">
              Trigger a realistic observability failure scenario to test the Incident Bridge. This registers simulated metrics, injects problem timelines in Dynatrace, and dispatches API-level routing.
            </p>

            <form onSubmit={handleTriggerSimulation} className="space-y-6">
              <div className="space-y-3">
                <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Select Failure Scenario</label>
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
                      <span className="text-lg">🛒</span>
                      <h3 className="font-semibold text-white text-sm">Checkout Gateway Timeout</h3>
                    </div>
                    <p className="text-slate-400 text-xs leading-relaxed">
                      Simulates a Payment Gateway Database connection pool exhaustion. <strong>Correlates 3 checkout customer tickets.</strong>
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
                      <span className="text-lg">🛡️</span>
                      <h3 className="font-semibold text-white text-sm">OAuth Gateway Failure</h3>
                    </div>
                    <p className="text-slate-400 text-xs leading-relaxed">
                      Simulates an invalid API Webhook signature verification error. <strong>Correlates 1 API webhook customer ticket.</strong>
                    </p>
                  </div>
                </div>
              </div>

              {/* Simulation active status logs */}
              {simulationLogs.length > 0 && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Execution Pipeline Console</label>
                  <div className="h-44 rounded-lg bg-black/60 border border-slate-900 font-mono text-[11px] p-4 overflow-y-auto leading-relaxed text-emerald-400">
                    {simulationLogs.map((logStr, i) => (
                      <div key={i} className="cursor-blink">{logStr}</div>
                    ))}
                    <div ref={terminalEndRef}></div>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={isSimulating}
                className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-violet-600 to-indigo-600 text-white font-bold py-3.5 px-4 rounded-xl hover:from-violet-500 hover:to-indigo-500 transition-all shadow-lg disabled:opacity-50"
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
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 flex justify-between items-center">
              {/* Logo / Left */}
              <div className="flex items-center gap-3">
                <span className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400">
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14H11V21L20 10H13z" />
                  </svg>
                </span>
                <div>
                  <h1 className="text-sm font-bold text-white tracking-wide leading-none">Incident Bridge</h1>
                  <span className="text-[10px] text-slate-500 uppercase tracking-widest">Coordinated Control Center</span>
                </div>
                
                {/* Active alert status badge */}
                {activeIncident ? (
                  <span className="ml-3 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-400/10 text-red-300 border border-red-500/15 animate-pulse">
                    <span className="h-1.5 w-1.5 rounded-full bg-red-400"></span>
                    ACTIVE {activeIncident.id}
                  </span>
                ) : (
                  <span className="ml-3 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-400/10 text-emerald-300 border border-emerald-500/15">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400"></span>
                    SYSTEM HEALTHY
                  </span>
                )}
              </div>

              {/* Middle Navigation Tabs */}
              <div className="flex gap-1.5 bg-slate-900/60 p-1 rounded-xl border border-slate-800">
                <button
                  onClick={() => setActiveTab('sre')}
                  className={`px-4 py-1.5 rounded-lg text-xs font-semibold tracking-wide transition-all ${
                    activeTab === 'sre'
                      ? 'bg-indigo-500/15 text-indigo-200 border border-indigo-500/10 shadow-sm'
                      : 'text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  🚀 SRE Center
                </button>
                <button
                  onClick={() => setActiveTab('support')}
                  className={`px-4 py-1.5 rounded-lg text-xs font-semibold tracking-wide transition-all ${
                    activeTab === 'support'
                      ? 'bg-indigo-500/15 text-indigo-200 border border-indigo-500/10 shadow-sm'
                      : 'text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  🛡️ Support Hub
                </button>
              </div>

              {/* Profile / Dropdown */}
              <div className="flex items-center gap-4">
                <button
                  onClick={handleResetPortal}
                  disabled={isResetting}
                  className="hidden md:inline-flex text-xs px-3 py-1.5 rounded-lg border border-red-500/20 bg-red-500/5 text-red-400 hover:border-red-500/40 hover:text-red-300 transition-all gap-1.5 items-center disabled:opacity-50"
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
                  onClick={() => setScreen('simulator')}
                  className="hidden md:inline-flex text-xs px-3 py-1.5 rounded-lg border border-slate-800 bg-slate-900/20 text-slate-400 hover:border-slate-700 hover:text-white transition-all"
                >
                  Change Scenario
                </button>

                {user && (
                  <div className="flex items-center gap-2.5 pl-3 border-l border-slate-900">
                    <img className="h-8 w-8 rounded-full border border-slate-800" src={user.photoURL} alt={user.displayName} />
                    <div className="hidden lg:block text-left">
                      <p className="text-xs font-bold text-white leading-tight">{user.displayName}</p>
                      <p className="text-[10px] text-slate-500 truncate max-w-32 leading-none">{user.email}</p>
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

          <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 fade-in-up">
            {dashboardLoading && (
              <div className="mb-4 bg-indigo-500/5 border border-indigo-500/10 text-indigo-300 text-xs px-4 py-2.5 rounded-lg flex items-center gap-2 text-left animate-pulse">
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
                  onClick={() => setScreen('simulator')}
                  className="bg-indigo-600 text-white text-xs font-semibold py-2.5 px-4 rounded-lg hover:bg-indigo-500 transition-all"
                >
                  Go to Simulator
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                {/* Left side details sidebar (4 cols) */}
                <section className="lg:col-span-4 space-y-6">
                  <div className="glass-panel rounded-2xl p-5 space-y-4">
                    <h2 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">Dynatrace Telemetry</h2>
                    
                    <div className="space-y-1">
                      <label className="text-[10px] text-slate-500 block uppercase">Incident ID</label>
                      <p className="font-mono text-sm font-bold text-white">{activeIncident.id}</p>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] text-slate-500 block uppercase">Outage Problem</label>
                      <p className="text-sm font-bold text-slate-200">{activeIncident.dynatraceContext?.ProblemTitle || 'Payment Gateway Failure'}</p>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] text-slate-500 block uppercase">Impacted Entity</label>
                      <p className="text-sm font-semibold font-mono text-indigo-400">{activeIncident.dynatraceContext?.ImpactedEntity || 'checkout-svc'}</p>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] text-slate-500 block uppercase">Severity / Impact</label>
                      <span className="inline-flex px-2 py-0.5 text-[10px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded">
                        {activeIncident.dynatraceContext?.ImpactLevel || 'SEV-1'}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] text-slate-500 block uppercase">Current Phase</label>
                      <span className={`inline-flex px-2 py-0.5 text-[10px] font-bold rounded ${
                        activeIncident.state === 'EVALUATING'
                          ? 'bg-yellow-500/10 text-yellow-400 border border-yellow-500/20'
                          : activeIncident.state === 'PENDING_APPROVAL'
                          ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20'
                          : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                      }`}>
                        {activeIncident.state}
                      </span>
                    </div>

                    <div className="border-t border-slate-900 pt-3 text-[11px] text-slate-500 flex justify-between items-center">
                      <span>Detection Time:</span>
                      <span className="font-mono">{new Date(activeIncident.createdAt?._seconds ? activeIncident.createdAt._seconds * 1000 : Date.now()).toLocaleTimeString()}</span>
                    </div>
                  </div>

                  {/* Dynatrace Live DQL Panel */}
                  <div className="glass-panel rounded-2xl p-5 space-y-3">
                    <h3 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">Dynatrace DQL Explorer</h3>
                    <p className="text-slate-400 text-[11px] leading-relaxed">
                      Run live or simulated Dynatrace Query Language commands directly through the MCP server.
                    </p>
                    
                    <form onSubmit={handleDqlSubmit} className="space-y-3">
                      <textarea
                        rows={2}
                        value={dqlQuery}
                        onChange={e => setDqlQuery(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-black/40 border border-slate-800 text-[11px] font-mono text-emerald-400 placeholder-slate-700 focus:outline-none focus:border-indigo-500 transition-all leading-normal"
                      />
                      <button
                        type="submit"
                        disabled={isDqlExecuting}
                        className="w-full bg-slate-900 border border-slate-800 hover:border-slate-700 text-white font-semibold py-1.5 px-3 rounded-lg text-xs transition-all disabled:opacity-50"
                      >
                        {isDqlExecuting ? 'Executing Query...' : 'Execute DQL via MCP'}
                      </button>
                    </form>

                    {dqlResults && (
                      <div className="mt-3 bg-black/40 border border-slate-900 rounded-lg p-3 space-y-2 text-[10px] leading-relaxed text-left text-slate-300">
                        <h4 className="font-semibold text-emerald-400">Gemini SRE Insight</h4>
                        <p className="italic text-slate-400">{dqlExplanation || 'Analyzing...'}</p>
                        <details>
                          <summary className="cursor-pointer text-slate-500 text-[9px] hover:text-slate-300 select-none">View Raw DQL Payload</summary>
                          <pre className="mt-1 bg-black/60 p-2 rounded text-[8px] font-mono overflow-auto max-h-32 text-emerald-500">{JSON.stringify(dqlResults, null, 2)}</pre>
                        </details>
                      </div>
                    )}
                  </div>
                </section>

                {/* Right side tab-specific panel (8 cols) */}
                <section className="lg:col-span-8 space-y-6">
                  
                  {/* TAB 1: SRE CHANNEL & STATUS DISPATCH */}
                  {activeTab === 'sre' && (
                    <div className="space-y-6">
                      
                      {/* Slack simulated view */}
                      <div className="glass-panel rounded-2xl overflow-hidden border border-slate-900">
                        {/* Slack header */}
                        <div className="bg-[#121016] border-b border-[#221f28] h-12 px-4 flex items-center gap-2">
                          <span className="font-bold text-white text-sm">#incidents</span>
                          <span className="text-[10px] text-slate-500">| Alerts Sandbox</span>
                        </div>

                        {/* Slack body */}
                        <div className="p-5 bg-[#1a1d21] min-h-[160px] text-slate-300 text-sm space-y-4">
                          <div className="flex gap-3">
                            <div className="h-9 w-9 rounded bg-[#e01e5a] text-white flex items-center justify-center font-bold text-xs shrink-0">
                              🤖
                            </div>
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <span className="font-extrabold text-white text-xs">Incident Bridge Bot</span>
                                <span className="bg-slate-800 text-slate-400 text-[9px] px-1 rounded font-bold">APP</span>
                                <span className="text-slate-500 text-[10px]">Just Now</span>
                              </div>
                              
                              <div className="text-xs text-slate-200 leading-normal bg-black/25 border border-slate-900 p-3 rounded-lg space-y-2">
                                <p className="font-bold text-amber-400">⚠️ Observability Outage Triage Alert: {activeIncident.id}</p>
                                <p><strong>Problem Description:</strong> {activeIncident.dynatraceContext?.ProblemTitle || 'Failing payment-service logs'}</p>
                                <p><strong>Probable Cause (AI):</strong> {activeIncident.triageResult?.probableCause || 'Triage Scan Scanning...'}</p>
                                <p><strong>Zendesk Tickets Found:</strong> <span className="bg-indigo-500/25 px-1.5 py-0.5 rounded text-indigo-300 font-bold font-mono">{activeIncident.triageResult?.relatedTicketsCount || 0} customer tickets</span></p>
                                {activeIncident.triageResult?.totalImpactedArr > 0 && (
                                  <p className="text-rose-400 font-extrabold flex items-center gap-1">
                                    <span className="h-2 w-2 rounded-full bg-rose-500 animate-ping inline-block" />
                                    🚨 Business Exposure: ${activeIncident.triageResult.totalImpactedArr.toLocaleString()} ARR ({activeIncident.triageResult.proactiveCandidates?.length || 0} silent sufferers detected)
                                  </p>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Slack bottom action */}
                        {activeIncident.state === 'EVALUATING' ? (
                          <div className="bg-[#1a1d21] p-4 border-t border-[#221f28] flex justify-end">
                            <button
                              onClick={handleDeclareIncident}
                              disabled={isDeclaring}
                              className="bg-[#e01e5a] hover:bg-[#c91850] text-white font-bold py-2 px-4 rounded text-xs transition-all flex items-center gap-2"
                            >
                              {isDeclaring ? (
                                <>
                                  <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                                  </svg>
                                  Declaring & Generating Comms...
                                </>
                              ) : (
                                <>
                                  Declare Incident & Draft Comms
                                </>
                              )}
                            </button>
                          </div>
                        ) : (
                          <div className="bg-[#1a1d21] p-4 border-t border-[#221f28] text-xs text-slate-400 italic">
                            ✅ Incident declared. SRE Alert has finalized and shifted to communication approval phase.
                          </div>
                        )}
                      </div>

                      {/* COGNITIVE TRIAGE DIAGNOSTIC TERMINAL */}
                      <div className="glass-panel p-5 rounded-2xl border border-slate-900 bg-black/40 space-y-3">
                        <div className="flex justify-between items-center pb-2 border-b border-slate-800">
                          <div className="flex items-center gap-2">
                            <div className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
                            <span className="text-xs font-mono font-bold text-emerald-400">COGNITIVE TRIAGE CONSOLE // SRE_AGENT_v2.5</span>
                          </div>
                          <span className="text-[10px] font-mono text-slate-500">GRID: GRAIL_GRAVITY_SYNC</span>
                        </div>
                        
                        <div className="bg-black/90 rounded-xl p-4 font-mono text-xs text-emerald-500 border border-slate-900 h-52 overflow-y-auto space-y-1.5 scrollbar-thin scrollbar-thumb-emerald-900/40">
                          {activeIncident.triageLogs && activeIncident.triageLogs.length > 0 ? (
                            <>
                              {activeIncident.triageLogs.map((log: string, idx: number) => (
                                <div key={idx} className="leading-relaxed whitespace-pre-wrap">
                                  {log}
                                </div>
                              ))}
                              {activeIncident.state === 'EVALUATING' && (
                                <div className="text-emerald-400 animate-pulse inline-block">▋</div>
                              )}
                            </>
                          ) : (
                            <div className="space-y-1">
                              <div className="text-slate-500">[00:00] ⚙️ Initializing SRE workspace environments...</div>
                              <div className="text-slate-500">[00:01] 📡 Syncing with Dynatrace Problem API hooks...</div>
                              <div className="text-emerald-400 animate-pulse">▋ Scanning Grail log streams... invoking Model Context Protocol...</div>
                            </div>
                          )}
                          <div ref={sreTerminalEndRef} />
                        </div>
                      </div>

                      {/* REAL-TIME BUSINESS EXPOSURE RADAR */}
                      <div className="glass-panel p-6 rounded-2xl border border-slate-900 space-y-6">
                        <div className="flex justify-between items-center pb-3 border-b border-slate-950">
                          <div className="space-y-0.5">
                            <h3 className="text-sm font-bold text-white">💼 Real-Time Business Exposure Radar</h3>
                            <p className="text-[10px] text-slate-500">AI-computed business metrics cross-referencing Zendesk SLA tiers with live Grail error exceptions.</p>
                          </div>
                          <div className="text-right">
                            <span className="text-[9px] font-mono uppercase bg-rose-500/10 text-rose-400 border border-rose-500/20 px-2 py-0.5 rounded font-extrabold tracking-wider">
                              CRITICAL OUTAGE IMPACT
                            </span>
                          </div>
                        </div>

                        {/* Metrics Grid */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                          {/* Total Impacted ARR Display */}
                          <div className="p-4 bg-rose-950/15 border border-rose-900/25 rounded-xl text-center flex flex-col justify-center space-y-1 relative overflow-hidden group">
                            <div className="absolute top-0 right-0 h-20 w-20 bg-rose-500/5 rounded-full blur-xl group-hover:bg-rose-500/10 transition-all duration-300" />
                            <span className="text-[10px] font-bold text-rose-400 uppercase tracking-wider">Total Impacted ARR</span>
                            <span className="text-3xl font-extrabold text-rose-500 font-mono tracking-tight drop-shadow-[0_0_10px_rgba(239,68,68,0.25)]">
                              ${(activeIncident.triageResult?.totalImpactedArr || 0).toLocaleString()}
                            </span>
                            <div className="w-full bg-slate-950 rounded-full h-1.5 mt-2 overflow-hidden">
                              <div className="bg-gradient-to-r from-rose-600 to-amber-500 h-1.5 rounded-full animate-pulse" style={{ width: activeIncident.triageResult?.totalImpactedArr ? '75%' : '0%' }}></div>
                            </div>
                            <span className="text-[9px] text-slate-500 mt-1">Contract value currently under technical error conditions</span>
                          </div>

                          {/* Complainants Display */}
                          <div className="p-4 bg-black/20 border border-slate-900 rounded-xl text-center flex flex-col justify-center space-y-1">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Active Complaints (Zendesk)</span>
                            <span className="text-3xl font-extrabold text-amber-500 font-mono tracking-tight">
                              {activeIncident.triageResult?.activeComplainants?.length || 0}
                            </span>
                            <span className="text-[9px] text-slate-500 mt-2">Accounts filing tickets for this specific incident</span>
                          </div>

                          {/* Proactive Candidates Display */}
                          <div className="p-4 bg-emerald-950/10 border border-emerald-900/15 rounded-xl text-center flex flex-col justify-center space-y-1 relative overflow-hidden group">
                            <div className="absolute top-0 right-0 h-20 w-20 bg-emerald-500/5 rounded-full blur-xl group-hover:bg-emerald-500/10 transition-all duration-300" />
                            <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider">Silent Sufferers (Proactive)</span>
                            <span className="text-3xl font-extrabold text-emerald-500 font-mono tracking-tight drop-shadow-[0_0_10px_rgba(16,185,129,0.25)]">
                              {activeIncident.triageResult?.proactiveCandidates?.length || 0}
                            </span>
                            <span className="text-[9px] text-slate-500 mt-2">Active exceptions logged, zero support tickets opened</span>
                          </div>
                        </div>

                        {/* Dual Directory List Views */}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
                          
                          {/* Active Complainants */}
                          <div className="space-y-3">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-slate-300 uppercase tracking-wider">🔴 ACTIVE COMPLAINANTS ({activeIncident.triageResult?.activeComplainants?.length || 0})</span>
                            </div>
                            <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                              {activeIncident.triageResult?.activeComplainants && activeIncident.triageResult.activeComplainants.length > 0 ? (
                                activeIncident.triageResult.activeComplainants.map((comp: any) => (
                                  <div key={comp.id} className="p-3 bg-black/20 border border-slate-900 rounded-xl flex justify-between items-center hover:border-slate-800 transition-all">
                                    <div className="space-y-0.5">
                                      <div className="flex items-center gap-1.5">
                                        <span className="text-xs font-bold text-white">{comp.name}</span>
                                        <span className={`text-[8px] font-extrabold px-1.5 py-0.5 rounded uppercase tracking-wide ${
                                          comp.tier.includes('VIP') ? 'bg-purple-500/10 text-purple-400 border border-purple-500/25' : 'bg-blue-500/10 text-blue-400 border border-blue-500/25'
                                        }`}>
                                          {comp.tier}
                                        </span>
                                      </div>
                                      <p className="text-[9px] text-slate-500 font-mono">${comp.arr.toLocaleString()} ARR • {comp.ticketsCount} open incident ticket(s)</p>
                                    </div>
                                    <span className="text-slate-500 text-xs">💬 File Linked</span>
                                  </div>
                                ))
                              ) : (
                                <div className="p-4 rounded-xl border border-dashed border-slate-900 text-center text-slate-500 text-xs">
                                  No active complainants resolved yet.
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Proactive Candidates */}
                          <div className="space-y-3">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider">🟢 PROACTIVE CANDIDATES ({activeIncident.triageResult?.proactiveCandidates?.length || 0})</span>
                            </div>
                            <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                              {activeIncident.triageResult?.proactiveCandidates && activeIncident.triageResult.proactiveCandidates.length > 0 ? (
                                activeIncident.triageResult.proactiveCandidates.map((cand: any) => {
                                  const isNotified = notifiedMerchants.includes(cand.id);
                                  return (
                                    <div key={cand.id} className="p-3 bg-black/25 border border-emerald-950/20 rounded-xl flex justify-between items-center hover:border-emerald-900/30 transition-all">
                                      <div className="space-y-0.5">
                                        <div className="flex items-center gap-1.5">
                                          <span className="text-xs font-bold text-white">{cand.name}</span>
                                          <span className="text-[8px] font-extrabold bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 px-1.5 py-0.5 rounded uppercase tracking-wide">
                                            {cand.tier}
                                          </span>
                                        </div>
                                        <p className="text-[9px] text-slate-500 font-mono">${cand.arr.toLocaleString()} ARR • Exception loop logged at {cand.lastErrorLogged}</p>
                                      </div>
                                      
                                      <button
                                        onClick={() => {
                                          setNotifiedMerchants(prev => [...prev, cand.id]);
                                          alert(`📢 Alert dispatched to Account Owner for ${cand.name} (${cand.owner})! Owner will proactively sync with customer.`);
                                        }}
                                        disabled={isNotified}
                                        className={`py-1.5 px-3 rounded-lg text-[10px] font-bold transition-all ${
                                          isNotified 
                                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 cursor-default' 
                                            : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow shadow-emerald-700/50'
                                        }`}
                                      >
                                        {isNotified ? '✅ Alert Sent' : '📢 Notify Account Owner'}
                                      </button>
                                    </div>
                                  );
                                })
                              ) : (
                                <div className="p-4 rounded-xl border border-dashed border-slate-900 text-center text-slate-500 text-xs">
                                  No silent sufferers discovered yet.
                                </div>
                              )}
                            </div>
                          </div>

                        </div>
                      </div>

                      {/* Status page briefing draft */}
                      {activeIncident.drafts && (
                        <div className="glass-panel rounded-2xl p-6 space-y-4">
                          <div className="flex justify-between items-center pb-3 border-b border-slate-900">
                            <div className="space-y-0.5">
                              <h3 className="text-sm font-bold text-white">Public Status Page Briefing</h3>
                              <p className="text-[10px] text-slate-500">AI drafted communication ready for status page publication.</p>
                            </div>
                            
                            {!statusPagePublished ? (
                              <button
                                onClick={() => setStatusPagePublished(true)}
                                className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-1.5 px-3 rounded-lg text-xs transition-all flex items-center gap-1.5 shadow"
                              >
                                🌐 Publish Status Update
                              </button>
                            ) : (
                              <span className="inline-flex px-2 py-0.5 text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded">
                                Published Live 🌐
                              </span>
                            )}
                          </div>

                          <div className="p-4 rounded-xl bg-black/20 border border-slate-900 max-h-60 overflow-y-auto leading-normal text-xs text-slate-300 whitespace-pre-wrap font-mono">
                            {activeIncident.drafts.statusPage}
                          </div>

                          {statusPagePublished && (
                            <div className="mt-4 p-4 rounded-xl bg-emerald-500/5 border border-emerald-500/20 text-emerald-300 text-xs text-left">
                              🎉 <strong>Live Status Page Updated!</strong> Incident communication is now streaming on the external status board. Customers have been notified.
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 2: SUPPORT TICKETS & ZENDESK PIPELINE */}
                  {activeTab === 'support' && (
                    <div className="space-y-6">
                      
                      {/* Zendesk MCP Control Pipeline */}
                      <div className="glass-panel rounded-2xl p-6 space-y-4 border border-violet-500/10">
                        <div className="space-y-0.5 pb-3 border-b border-slate-900">
                          <h3 className="text-sm font-bold text-white">Zendesk MCP Operations Pipeline</h3>
                          <p className="text-[10px] text-slate-500">Link child tickets and sync AI Suggested responses directly to Zendesk comments.</p>
                        </div>

                        {/* Pipeline visual stepper */}
                        <div className="grid grid-cols-3 gap-3 text-center text-[10px] font-semibold tracking-wider">
                          <div className={`p-2.5 rounded-lg border ${
                            zendeskStep === 1 
                              ? 'border-violet-500 bg-violet-500/5 text-violet-300 font-bold' 
                              : zendeskStep > 1 
                              ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-400' 
                              : 'border-slate-900 bg-slate-950/20 text-slate-500'
                          }`}>
                            1. Create Problem Ticket
                          </div>
                          <div className={`p-2.5 rounded-lg border ${
                            zendeskStep === 2 
                              ? 'border-violet-500 bg-violet-500/5 text-violet-300 font-bold' 
                              : zendeskStep > 2 
                              ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-400' 
                              : 'border-slate-900 bg-slate-950/20 text-slate-500'
                          }`}>
                            2. Link Child Tickets
                          </div>
                          <div className={`p-2.5 rounded-lg border ${
                            zendeskStep === 3 
                              ? 'border-violet-500 bg-violet-500/5 text-violet-300 font-bold' 
                              : zendeskStep > 3 
                              ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-400' 
                              : 'border-slate-900 bg-slate-950/20 text-slate-500'
                          }`}>
                            3. Sync suggested replies
                          </div>
                        </div>

                        {/* Pipeline console logs */}
                        {zendeskLogs.length > 0 && (
                          <div className="space-y-1">
                            <label className="text-[9px] font-bold text-slate-500 block uppercase">REST API Logs</label>
                            <div className="h-32 rounded-lg bg-black/60 border border-slate-900 font-mono text-[10px] p-3 overflow-y-auto leading-relaxed text-indigo-400">
                              {zendeskLogs.map((logStr, i) => (
                                <div key={i} className="cursor-blink">{logStr}</div>
                              ))}
                              <div ref={zendeskTerminalEndRef}></div>
                            </div>
                          </div>
                        )}

                        {/* Interactive trigger button */}
                        {zendeskStep < 4 ? (
                          <button
                            onClick={runZendeskPipelineStep}
                            disabled={isZendeskLoading || !activeIncident.drafts}
                            className="w-full py-3 px-4 bg-violet-600 hover:bg-violet-500 text-white font-bold text-xs rounded-xl shadow transition-all flex items-center justify-center gap-2 disabled:opacity-40"
                          >
                            {isZendeskLoading ? (
                              <>
                                <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                                </svg>
                                Executing API payload...
                              </>
                            ) : !activeIncident.drafts ? (
                              <span>⚠️ Declare SRE Incident first to unlock Support Comms generation</span>
                            ) : (
                              <>
                                {zendeskStep === 1 && '🚀 Execute Step 1: Create Master Problem Ticket'}
                                {zendeskStep === 2 && '🔗 Execute Step 2: Link Customer Tickets as Incidents'}
                                {zendeskStep === 3 && '💬 Execute Step 3: Sync Suggested Replies to Tickets'}
                              </>
                            )}
                          </button>
                        ) : (
                          <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs text-center rounded-xl font-medium">
                            🎉 <strong>Zendesk Pipeline Successfully Synced!</strong> Master ticket created, child incidents docked, and AI replies posted as private comments.
                          </div>
                        )}
                      </div>

                      {/* Customer Tickets Found list */}
                      <div className="space-y-4">
                        <div className="flex justify-between items-center">
                          <h3 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">AI-Correlated Customer Tickets ({activeIncident.triageResult?.relatedTicketsCount || 0})</h3>
                          <span className="text-[10px] text-slate-500 font-medium">Triage scan determined strict context correlation</span>
                        </div>

                        {activeIncident.triageResult?.relatedTickets?.length > 0 ? (
                          <div className="grid grid-cols-1 gap-4">
                            {activeIncident.triageResult.relatedTickets.map((ticket: any) => (
                              <div key={ticket.id} className="p-4 rounded-xl border border-slate-900 bg-slate-900/10 hover:border-slate-800 transition-all text-left space-y-3">
                                <div className="flex justify-between items-start">
                                  <div className="space-y-0.5">
                                    <h4 className="text-xs font-bold text-white">#{ticket.id}: {ticket.subject}</h4>
                                    <span className="inline-flex px-2 py-0.5 text-[9px] font-bold rounded-full bg-slate-800 text-slate-400">
                                      Status: {ticket.status}
                                    </span>
                                  </div>

                                  <div className="flex flex-col items-end gap-1.5">
                                    {/* Ticket tag linking status */}
                                    {zendeskStep > 2 && zendeskMasterTicketId ? (
                                      <span className="inline-flex px-2 py-0.5 text-[9px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded">
                                        Linked to Problem #{zendeskMasterTicketId}
                                      </span>
                                    ) : (
                                      <span className="inline-flex px-2 py-0.5 text-[9px] font-bold bg-slate-900 text-slate-500 rounded">
                                        Unlinked
                                      </span>
                                    )}

                                    {isNotesSynced && (
                                      <span className="inline-flex px-2 py-0.5 text-[9px] font-bold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 rounded">
                                        Internal Comment Drafted 💬
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <p className="text-slate-400 text-xs leading-relaxed line-clamp-3 italic">
                                  "{ticket.description}"
                                </p>

                                {activeIncident.drafts?.zendeskReplies && (
                                  <details className="pt-2 border-t border-slate-900">
                                    <summary className="text-[10px] font-bold text-violet-400 hover:text-violet-300 cursor-pointer select-none">🔍 View Suggested Customer Answer</summary>
                                    <div className="mt-2 p-3 bg-black/30 text-[10px] text-slate-300 rounded font-mono leading-relaxed max-h-36 overflow-y-auto whitespace-pre-wrap">
                                      {activeIncident.drafts.zendeskReplies}
                                    </div>
                                  </details>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="text-center py-6 text-slate-500 text-xs italic">
                            No related customer tickets detected for this incident yet.
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                </section>
              </div>
            )}
          </main>
        </>
      )}
    </div>
  );
}
