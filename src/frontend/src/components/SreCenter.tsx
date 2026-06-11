import React, { useState, useEffect, useRef } from 'react';

interface SreCenterProps {
  activeIncident: any;
  token: string | null;
  isDeclaring: boolean;
  handleDeclareIncident: () => Promise<void>;
  statusPagePublished: boolean;
  setStatusPagePublished: (val: boolean) => void;
  fetchLatestIncident: (showLoading?: boolean) => Promise<void>;
  
  authorizedRunbookTitle: string | null;
  isAuthorizingRunbook: any;
  setIsAuthorizingRunbook: (val: any) => void;
  runbookPasscode: string;
  setRunbookPasscode: (val: string) => void;
  runbookExecState: 'idle' | 'executing' | 'success' | 'failed';
  setRunbookExecState: (val: 'idle' | 'executing' | 'success' | 'failed') => void;
  runbookExecutionLogs: string[];
  setRunbookExecutionLogs: (val: string[]) => void;
  
  dqlQuery: string;
  setDqlQuery: (val: string) => void;
  isDqlExecuting: boolean;
  setIsDqlExecuting: (val: boolean) => void;
  dqlResults: any;
  setDqlResults: (val: any) => void;
  dqlExplanation: string | null;
  setDqlExplanation: (val: string | null) => void;
  handleDqlSubmit: (e: React.FormEvent) => Promise<void>;
  sreTerminalEndRef: React.RefObject<HTMLDivElement | null>;
  showToast: (message: string, type?: 'success' | 'error') => void;
}

export default function SreCenter({
  activeIncident,
  token,
  isDeclaring,
  handleDeclareIncident,
  statusPagePublished,
  setStatusPagePublished,
  fetchLatestIncident,
  authorizedRunbookTitle,
  isAuthorizingRunbook,
  setIsAuthorizingRunbook,
  runbookPasscode,
  setRunbookPasscode,
  runbookExecState,
  setRunbookExecState,
  runbookExecutionLogs,
  setRunbookExecutionLogs,
  dqlQuery,
  setDqlQuery,
  isDqlExecuting,
  setIsDqlExecuting,
  dqlResults,
  setDqlResults,
  dqlExplanation,
  setDqlExplanation,
  handleDqlSubmit,
  sreTerminalEndRef,
  showToast
}: SreCenterProps) {
  const [visibleLogs, setVisibleLogs] = useState<string[]>([]);
  const terminalContainerRef = useRef<HTMLDivElement | null>(null);
  
  // Synchronize visibleLogs with activeIncident?.triageLogs incrementally
  useEffect(() => {
    const rawLogs = activeIncident?.triageLogs || [];
    
    // 1. If there are no raw logs, clear visible logs immediately
    if (rawLogs.length === 0) {
      if (visibleLogs.length > 0) {
        setVisibleLogs([]);
      }
      return;
    }

    // 2. If visibleLogs has more entries than rawLogs, or if the first log differs (indicating a reset/new incident), clear and reset
    const isNewIncidentOrReset = 
      visibleLogs.length > rawLogs.length || 
      (visibleLogs.length > 0 && visibleLogs[0] !== rawLogs[0]);

    if (isNewIncidentOrReset) {
      setVisibleLogs([]);
      return;
    }

    // 3. If we are caught up, do nothing
    if (visibleLogs.length === rawLogs.length) {
      return;
    }

    // 4. Otherwise, schedule a 150ms timeout to append the next line
    const timer = setTimeout(() => {
      setVisibleLogs(prev => {
        if (prev.length < rawLogs.length) {
          return [...prev, rawLogs[prev.length]];
        }
        return prev;
      });
    }, 150);

    return () => clearTimeout(timer);
  }, [activeIncident?.id, activeIncident?.triageLogs, visibleLogs]);

  // Scroll within terminal container strictly to prevent page-level jumping
  useEffect(() => {
    if (terminalContainerRef.current) {
      terminalContainerRef.current.scrollTop = terminalContainerRef.current.scrollHeight;
    }
  }, [visibleLogs.length]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
      {/* LEFT COLUMN: Technical SRE Sidepanel */}
      <section className="lg:col-span-4 space-y-6">
        {/* Dynatrace Telemetry Summary */}
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-semibold tracking-wider text-slate-400 uppercase">Dynatrace Telemetry</h2>
          
          <div className="space-y-1">
            <label className="text-sm text-slate-500 block uppercase">Incident ID</label>
            <p className="font-mono text-sm font-bold text-white">{activeIncident.id}</p>
          </div>

          <div className="space-y-1">
            <label className="text-sm text-slate-500 block uppercase">Outage Problem</label>
            <p className="text-sm font-bold text-slate-200">{activeIncident.dynatraceContext?.ProblemTitle || 'Payment Gateway Failure'}</p>
          </div>

          <div className="space-y-1">
            <label className="text-sm text-slate-500 block uppercase">Impacted Entity</label>
            <p className="text-sm font-semibold font-mono text-indigo-400">{activeIncident.dynatraceContext?.ImpactedEntity || 'checkout-svc'}</p>
          </div>

          <div className="space-y-1">
            <label className="text-sm text-slate-500 block uppercase">Severity / Impact</label>
            <span className="inline-flex px-2 py-0.5 text-sm font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded">
              {activeIncident.dynatraceContext?.ImpactLevel || 'SEV-1'}
            </span>
          </div>

          <div className="space-y-1">
            <label className="text-sm text-slate-500 block uppercase">Current Phase</label>
            <span className={`inline-flex px-2 py-0.5 text-sm font-bold rounded ${
              activeIncident.state === 'EVALUATING'
                ? 'bg-yellow-500/10 text-yellow-400 border border-yellow-500/20'
                : activeIncident.state === 'PENDING_APPROVAL'
                ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20'
                : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
            }`}>
              {activeIncident.state}
            </span>
          </div>

          <div className="border-t border-slate-900 pt-3 text-xs text-slate-400 flex justify-between items-center">
            <span>Detection Time:</span>
            <span className="font-mono">{new Date(activeIncident.createdAt?._seconds ? activeIncident.createdAt._seconds * 1000 : Date.now()).toLocaleTimeString('en-US', { timeZone: 'UTC', hour12: false })} UTC</span>
          </div>
        </div>

        {/* SLA Breach / Blast Radius Predictor */}
        {activeIncident.triageResult?.predictiveFinancialImpact && (
          <div className="glass-panel p-5 rounded-2xl border border-amber-900/25 space-y-4 text-left">
            <div className="flex justify-between items-center pb-2 border-b border-slate-900/25">
              <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 text-xs font-bold border border-amber-500/25 uppercase font-mono tracking-wider flex items-center gap-1">
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                SLA Predictor
              </span>
              <span className="text-xs font-mono text-amber-500 bg-amber-500/15 border border-amber-500/25 px-1.5 py-0.5 rounded font-extrabold tracking-wider uppercase">
                Predictive Risk
              </span>
            </div>
            
            <p className="text-xs text-slate-400 font-medium italic leading-relaxed bg-black/20 p-3 rounded-lg border border-slate-900 font-mono">
              "{activeIncident.triageResult.predictiveFinancialImpact.executiveSlaSummary}"
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-2.5 bg-black/30 border border-slate-900 rounded-xl flex flex-col justify-center space-y-0.5">
                <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">Penalties (+15m)</span>
                <span className="text-sm font-extrabold text-amber-500 font-mono">
                  +${activeIncident.triageResult.predictiveFinancialImpact.predictedSlaPenalties15m?.toLocaleString()}
                </span>
              </div>
              <div className="p-2.5 bg-black/30 border border-slate-900 rounded-xl flex flex-col justify-center space-y-0.5">
                <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">Penalties (+30m)</span>
                <span className="text-sm font-extrabold text-rose-500 font-mono">
                  +${activeIncident.triageResult.predictiveFinancialImpact.predictedSlaPenalties30m?.toLocaleString()}
                </span>
              </div>
            </div>

            {activeIncident.triageResult.predictiveFinancialImpact.imminentBreaches?.length > 0 && (
              <div className="space-y-2 pt-2">
                <span className="text-xs font-bold text-slate-300 uppercase tracking-wider">Accounts in Breach Window (&lt;30m)</span>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {activeIncident.triageResult.predictiveFinancialImpact.imminentBreaches.map((breach: any) => (
                    <div key={breach.merchantId} className="p-2.5 bg-black/40 border border-rose-950/15 rounded-lg flex flex-col gap-1.5 text-xs">
                      <div className="flex justify-between items-start">
                        <div className="space-y-0.5 text-left">
                          <p className="font-bold text-slate-200 truncate max-w-[140px]">{breach.name}</p>
                          <p className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-400 border border-purple-500/20 font-mono tracking-wide inline-block">{breach.tier}</p>
                        </div>
                        <span className="font-mono font-bold text-rose-400 bg-rose-500/5 px-2 py-0.5 rounded border border-rose-500/10 text-xs flex items-center gap-1">
                          <span className="h-1 w-1 rounded-full bg-rose-500 animate-ping shrink-0" />
                          {breach.minutesRemaining}m left
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 font-mono font-medium text-left border-t border-slate-900/40 pt-1">
                        Limit: {breach.slaThreshold} • Penalty: ${breach.contractualPenalty?.toLocaleString()}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Dynatrace Live DQL Explorer */}
        <div className="glass-panel rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold tracking-wider text-slate-400 uppercase">Dynatrace DQL Explorer</h3>
          <p className="text-slate-400 text-xs sm:text-sm leading-relaxed">
            Run live or simulated Dynatrace Query Language commands directly through the MCP server.
          </p>
          
          <form onSubmit={handleDqlSubmit} className="space-y-3">
            <textarea
              rows={2}
              value={dqlQuery}
              onChange={(e) => setDqlQuery(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg bg-black border border-slate-800 text-white placeholder-slate-700 font-mono focus:outline-none focus:border-indigo-500 transition-all leading-normal"
              placeholder="e.g. fetch logs | filter log.level == 'ERROR'"
            />
            
            <button
              type="submit"
              disabled={isDqlExecuting}
              className="w-full py-1.5 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all disabled:opacity-45"
            >
              {isDqlExecuting ? 'Running Query...' : 'Execute DQL Command'}
            </button>
          </form>

          {dqlResults && (
            <div className="space-y-2 mt-4 pt-3 border-t border-slate-900">
              <label className="text-xs font-bold text-slate-400 block uppercase">Query Result Payload</label>
              <div className="p-3 bg-black rounded-lg border border-slate-900 max-h-40 overflow-y-auto font-mono text-xs text-indigo-300 leading-normal">
                <pre>{JSON.stringify(dqlResults, null, 2)}</pre>
              </div>

              {dqlExplanation && (
                <div className="p-3 bg-slate-950/40 rounded-lg border border-slate-900/50 text-xs sm:text-sm text-slate-300 leading-relaxed text-left">
                  <strong>AI Explanation:</strong> {dqlExplanation}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* RIGHT COLUMN: Active SRE Workspace Content */}
      <section className="lg:col-span-8 space-y-6">
        {activeIncident.state === 'EVALUATING' && !activeIncident.triageResult && (
          <div className="p-5 rounded-2xl bg-[#e01e5a]/5 border border-[#e01e5a]/25 text-left relative overflow-hidden shadow-lg shadow-[#e01e5a]/5 animate-pulse">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 relative z-10">
              <div className="space-y-1.5 flex-1">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-2 w-2 rounded-full bg-[#e01e5a]" />
                  <span className="text-[10px] font-bold text-[#e01e5a] uppercase tracking-wider font-mono">AUTOMATED TELEMETRY SENTRY ACTIVE</span>
                </div>
                <h4 className="text-sm font-bold text-white">🤖 SRE Triage Agent is executing deep cognitive diagnostics...</h4>
                <p className="text-xs text-slate-400">Tracing real-time transaction streams on Dynatrace Grail, fetching active customer feedback from Zendesk, and calculating SLA penalty exposures with Gemini 2.5 Pro. This trace typically takes 4–6 seconds.</p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="text-[11px] font-mono text-slate-400">ANALYZING PORTFOLIO RISK...</span>
                <div className="relative h-9 w-9">
                  <div className="absolute inset-0 rounded-full border-2 border-slate-900" />
                  <div className="absolute inset-0 rounded-full border-2 border-t-[#e01e5a] border-r-[#e01e5a]/40 animate-spin" />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Slack Simulated View */}
        <div className="glass-panel rounded-2xl overflow-hidden border border-slate-900">
          {/* Slack header */}
          <div className="bg-[#121016] border-b border-[#221f28] h-12 px-4 flex items-center gap-2">
            <span className="font-bold text-white text-sm">#incidents</span>
            <span className="text-sm text-slate-500">| Alerts Sandbox</span>
          </div>

          {/* Slack body */}
          <div className="p-5 bg-[#1a1d21] min-h-40 text-slate-300 text-sm space-y-4">
            <div className="flex gap-3">
              <div className="h-9 w-9 rounded bg-indigo-600 text-indigo-100 flex items-center justify-center shrink-0 border border-indigo-500/30">
                <svg className="h-5 w-5 animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 5h10a2 2 0 012 2v10a2 2 0 01-2 2H7a2 2 0 01-2-2V7a2 2 0 012-2z" />
                </svg>
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-white text-sm">Incident Bridge Bot</span>
                  <span className="bg-slate-800 text-slate-400 text-[10px] px-1.5 py-0.5 rounded font-bold">APP</span>
                  <span className="text-slate-500 text-sm">Just Now</span>
                </div>
                
                <div className="text-sm text-slate-200 leading-normal bg-black/25 border border-slate-900 p-3 rounded-lg space-y-2">
                  <p className="font-bold text-amber-400">Observability Outage Triage Alert: {activeIncident.id}</p>
                  <p><strong>Problem Description:</strong> {activeIncident.dynatraceContext?.ProblemTitle || 'Failing payment-service logs'}</p>
                  <p><strong>Probable Cause (AI):</strong> {activeIncident.triageResult?.probableCause || 'Triage Scan Scanning...'}</p>
                  <p><strong>Zendesk Tickets Found:</strong> <span className="bg-indigo-500/25 px-1.5 py-0.5 rounded text-indigo-300 font-bold font-mono">{activeIncident.triageResult?.relatedTicketsCount || 0} customer tickets</span></p>
                  {activeIncident.triageResult?.totalImpactedArr > 0 && (
                    <p className="text-rose-400 font-extrabold flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full bg-rose-500 animate-ping inline-block" />
                      Business Exposure: ${activeIncident.triageResult.totalImpactedArr.toLocaleString()} ARR ({activeIncident.triageResult.proactiveCandidates?.length || 0} silent impact accounts detected)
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
                className="bg-[#e01e5a] hover:bg-[#c91850] text-white font-bold py-2 px-4 rounded text-sm transition-all flex items-center gap-2"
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
            <div className="bg-[#1a1d21] p-4 border-t border-[#221f28] text-sm text-slate-400 italic">
              Incident declared. SRE Alert has finalized and shifted to communication approval phase.
            </div>
          )}
        </div>

        {/* AUTOMATED TELEMETRY SENTRY DIAGNOSTIC TERMINAL */}
        <div className="glass-panel p-5 rounded-2xl border border-slate-900 bg-black/40 space-y-3">
          <div className="flex justify-between items-center pb-2 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <div className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-sm font-mono font-bold text-emerald-400">TELEMETRY SENTRY CONSOLE // SRE_SENTRY_v2.5</span>
            </div>
            <span className="text-sm font-mono text-slate-500">GRID: GRAIL_GRAVITY_SYNC</span>
          </div>
          
          <div 
            ref={terminalContainerRef}
            className="bg-black/90 rounded-xl p-4 font-mono text-sm text-emerald-500 border border-slate-900 h-52 overflow-y-auto space-y-1.5 scrollbar-thin scrollbar-thumb-emerald-900/40"
          >
            {visibleLogs && visibleLogs.length > 0 ? (
              <>
                {visibleLogs.map((log: string, idx: number) => (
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
                <div className="text-slate-500">[00:00] 🛡️ Initializing SRE workspace environments...</div>
                <div className="text-slate-500">[00:01] 📡 Continuous Telemetry Sentry active. Scanning incoming DQL streams...</div>
                <div className="text-emerald-400 animate-pulse">▋ Scanning Grail log streams... invoking Model Context Protocol...</div>
              </div>
            )}
            <div ref={sreTerminalEndRef} />
          </div>
        </div>

        {/* REAL-TIME BUSINESS EXPOSURE RADAR */}
        <div className="glass-panel p-6 rounded-2xl border border-slate-900 space-y-6">
          <div className="flex justify-between items-center pb-3 border-b border-slate-950">
            <div className="space-y-0.5 text-left">
              <h3 className="text-sm font-bold text-white">Real-Time Business Exposure Radar</h3>
              <p className="text-sm text-slate-400">AI-computed business metrics cross-referencing Zendesk SLA tiers with live Grail error exceptions.</p>
            </div>
            <div className="text-right">
              <span className="text-xs font-mono uppercase bg-rose-500/10 text-rose-400 border border-rose-500/20 px-2 py-0.5 rounded font-extrabold tracking-wider">
                CRITICAL OUTAGE IMPACT
              </span>
            </div>
          </div>

          {/* Metrics Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Total Impacted ARR Display */}
            <div className="p-4 bg-rose-950/15 border border-rose-900/25 rounded-xl text-center flex flex-col justify-center space-y-1 relative overflow-hidden group">
              <div className="absolute top-0 right-0 h-20 w-20 bg-rose-500/5 rounded-full blur-xl group-hover:bg-rose-500/10 transition-all duration-300" />
              <span className="text-sm font-bold text-rose-400 uppercase tracking-wider">Total Impacted ARR</span>
              <span className="text-3xl font-extrabold text-rose-500 font-mono tracking-tight drop-shadow-[0_0_10px_rgba(239,68,68,0.25)]">
                ${(activeIncident.triageResult?.totalImpactedArr || 0).toLocaleString()}
              </span>
              <div className="w-full bg-slate-950 rounded-full h-1.5 mt-2 overflow-hidden">
                <div className="bg-linear-to-r from-rose-600 to-amber-500 h-1.5 rounded-full animate-pulse" style={{ width: activeIncident.triageResult?.totalImpactedArr ? '75%' : '0%' }}></div>
              </div>
            </div>

            {/* Silent Sufferers Count */}
            <div className="p-4 bg-black/20 border border-slate-900 rounded-xl text-center flex flex-col justify-center space-y-1 relative overflow-hidden group">
              <div className="absolute top-0 right-0 h-20 w-20 bg-emerald-500/5 rounded-full blur-xl group-hover:bg-emerald-500/10 transition-all duration-300" />
              <span className="text-sm font-bold text-emerald-400 uppercase tracking-wider">Silent Impact</span>
              <span className="text-3xl font-extrabold text-slate-100 font-mono tracking-tight">
                {activeIncident.triageResult?.proactiveCandidates?.length || 0}
              </span>
              <p className="text-xs text-slate-400 font-mono">Failing in logs, 0 support tickets</p>
            </div>

            {/* Active Complainants Count */}
            <div className="p-4 bg-black/20 border border-slate-900 rounded-xl text-center flex flex-col justify-center space-y-1 relative overflow-hidden group">
              <div className="absolute top-0 right-0 h-20 w-20 bg-indigo-500/5 rounded-full blur-xl group-hover:bg-indigo-500/10 transition-all duration-300" />
              <span className="text-sm font-bold text-indigo-400 uppercase tracking-wider">Escalated Accounts</span>
              <span className="text-3xl font-extrabold text-slate-100 font-mono tracking-tight">
                {activeIncident.triageResult?.activeComplainants?.length || 0}
              </span>
              <p className="text-xs text-slate-400 font-mono">Failing in logs + ticket filed</p>
            </div>
          </div>
        </div>

        {/* AI RUNBOOK REMEDIATION PLAYBOOK */}
        {activeIncident.triageResult?.suggestedRunbooks && activeIncident.triageResult.suggestedRunbooks.length > 0 && (
          <div className="glass-panel rounded-2xl p-6 space-y-6">
            <div className="flex justify-between items-center pb-3 border-b border-slate-900">
              <div className="space-y-0.5 text-left">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <span className="p-1 rounded bg-indigo-500/10 text-indigo-400">
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                  </span>
                  AI-Suggested Remediation Playbooks
                </h3>
                <p className="text-sm text-slate-400">Dynatrace DQL exception trace analysis matching diagnostic logs with three mitigation actions.</p>
              </div>
              <span className="text-xs font-mono uppercase bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-2 py-0.5 rounded font-extrabold tracking-wider">
                Automated Runbooks
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {activeIncident.triageResult.suggestedRunbooks.map((rb: any, idx: number) => {
                const isLow = rb.risk.toLowerCase() === 'low';
                const isMed = rb.risk.toLowerCase().startsWith('med');
                const isHigh = rb.risk.toLowerCase() === 'high';
                
                const isThisAuthorized = authorizedRunbookTitle === rb.title;
                const isAnyAuthorized = authorizedRunbookTitle !== null;
 
                let riskBadgeClass = "bg-slate-500/10 text-slate-400 border-slate-500/20";
                if (isLow) riskBadgeClass = "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";
                else if (isMed) riskBadgeClass = "bg-amber-500/10 text-amber-400 border-amber-500/20";
                else if (isHigh) riskBadgeClass = "bg-rose-500/10 text-rose-400 border-rose-500/20";
 
                return (
                  <div key={idx} className={`p-5 rounded-2xl border transition-all flex flex-col justify-between h-full bg-black/20 ${
                    isThisAuthorized 
                      ? 'border-emerald-500/30 ring-1 ring-emerald-500/10 shadow-[0_0_15px_rgba(16,185,129,0.05)]' 
                      : 'border-slate-900/60 hover:border-slate-800'
                  }`}>
                    <div className="space-y-4">
                      <div className="flex flex-col justify-between items-start">
                        <span className={`text-xs font-extrabold px-2 py-0.5 rounded border uppercase tracking-wider ${riskBadgeClass}`}>
                          Risk: {rb.risk}
                        </span>
                        <span className="text-xs text-slate-400 font-medium flex items-center gap-1">
                          Est. Downtime: {rb.estimatedDowntime}
                        </span>
                      </div>

                      <div className="space-y-1.5 text-left">
                        <h4 className="text-sm font-bold text-slate-100">{rb.title}</h4>
                        <p className="text-xs text-slate-400 leading-relaxed">{rb.description}</p>
                      </div>
                    </div>

                    <div className="mt-5 pt-3 border-t border-slate-900/40">
                      {isThisAuthorized ? (
                        <div className="w-full text-center py-1.5 px-3 bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 rounded-lg text-sm font-bold flex items-center justify-center gap-1.5 animate-pulse">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 inline-block" />
                          <span>Remediation Active</span>
                        </div>
                      ) : isAnyAuthorized ? (
                        <button
                          disabled
                          className="w-full py-1.5 px-3 bg-slate-950/45 text-slate-600 border border-slate-900/40 rounded-lg text-sm font-semibold cursor-not-allowed"
                        >
                          Locked (Mitigated)
                        </button>
                      ) : (
                        <button
                          onClick={() => {
                            setIsAuthorizingRunbook(rb);
                            setRunbookPasscode('');
                            setRunbookExecState('idle');
                            setRunbookExecutionLogs([]);
                          }}
                          className="w-full py-1.5 px-3 bg-indigo-600/15 hover:bg-indigo-600/25 border border-indigo-500/20 hover:border-indigo-500/40 text-indigo-300 font-bold rounded-lg text-sm transition-all hover:scale-[1.01] active:scale-[0.99]"
                        >
                          Authorize Runbook
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Status page briefing draft */}
        {activeIncident.drafts && (
          <div className="glass-panel rounded-2xl p-6 space-y-4">
            <div className="flex justify-between items-center pb-3 border-b border-slate-900">
              <div className="space-y-0.5">
                <h3 className="text-sm font-bold text-white">Public Status Page Briefing</h3>
                <p className="text-sm text-slate-500">AI drafted communication ready for status page publication.</p>
              </div>
              
              {!statusPagePublished ? (
                <button
                  onClick={async () => {
                    try {
                      const res = await fetch(`/api/incidents/${activeIncident.id}/approve/sre`, {
                        method: 'POST',
                        headers: {
                          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
                        }
                      });
                      if (res.ok) {
                        setStatusPagePublished(true);
                        await fetchLatestIncident(false);
                        showToast("Public status page successfully published live!", "success");
                      } else {
                        const errText = await res.text();
                        showToast("Failed to publish status page: " + errText, "error");
                      }
                    } catch (e) {
                      console.error(e);
                      showToast("Error publishing status update", "error");
                    }
                  }}
                  className="text-sm py-1.5 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold transition-all"
                >
                  Publish Status Update
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded uppercase tracking-wider">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Published Live
                </span>
              )}
            </div>

            <div className="p-4 rounded-xl bg-black/20 border border-slate-900 max-h-60 overflow-y-auto leading-normal text-sm text-slate-300 whitespace-pre-wrap font-mono">
              {activeIncident.drafts.statusPage}
            </div>

            {statusPagePublished && (
              <div className="mt-4 p-4 rounded-xl bg-emerald-500/5 border border-emerald-500/20 text-emerald-300 text-sm text-left">
                <strong>Live Status Page Updated!</strong> Incident communication is now streaming on the external status board. Customers have been notified.
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
