import React from 'react';

interface SupportHubProps {
  activeIncident: any;
  token: string | null;
  zendeskStep: number;
  setZendeskStep: (val: 1 | 2 | 3 | 4) => void;
  isZendeskLoading: boolean;
  setIsZendeskLoading: (val: boolean) => void;
  zendeskLogs: string[];
  setZendeskLogs: React.Dispatch<React.SetStateAction<string[]>>;
  zendeskMasterTicketId: number | null;
  setZendeskMasterTicketId: (val: number | null) => void;
  isNotesSynced: boolean;
  setIsNotesSynced: (val: boolean) => void;
  notifiedMerchants: string[];
  setNotifiedMerchants: React.Dispatch<React.SetStateAction<string[]>>;
  loadingProactiveMerchants: string[];
  setLoadingProactiveMerchants: React.Dispatch<React.SetStateAction<string[]>>;
  zendeskTerminalEndRef: React.RefObject<HTMLDivElement | null>;
  runZendeskPipelineStep: () => Promise<void>;
  handleCreateProactiveTicket: (cand: any, currentIncident?: any) => Promise<void>;
}

export default function SupportHub({
  activeIncident,
  token,
  zendeskStep,
  setZendeskStep,
  isZendeskLoading,
  setIsZendeskLoading,
  zendeskLogs,
  setZendeskLogs,
  zendeskMasterTicketId,
  setZendeskMasterTicketId,
  isNotesSynced,
  setIsNotesSynced,
  notifiedMerchants,
  setNotifiedMerchants,
  loadingProactiveMerchants,
  setLoadingProactiveMerchants,
  zendeskTerminalEndRef,
  runZendeskPipelineStep,
  handleCreateProactiveTicket
}: SupportHubProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
      {/* LEFT COLUMN: Support-Oriented Business Impact & SLA Predictor Sidebar */}
      <section className="lg:col-span-4 space-y-6">
        {/* Support Portfolio Impact Summary */}
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-semibold tracking-wider text-slate-400 uppercase">Customer Impact Summary</h2>
          
          <div className="space-y-4">
            {/* Total Impacted ARR Display */}
            <div className="p-4 bg-rose-950/15 border border-rose-900/25 rounded-xl text-center flex flex-col justify-center space-y-1 relative overflow-hidden group">
              <div className="absolute top-0 right-0 h-20 w-20 bg-rose-500/5 rounded-full blur-xl" />
              <span className="text-xs font-bold text-rose-400 uppercase tracking-wider">Total Impacted ARR</span>
              <span className="text-3xl font-extrabold text-rose-500 font-mono tracking-tight drop-shadow-[0_0_10px_rgba(239,68,68,0.25)]">
                ${(activeIncident.triageResult?.totalImpactedArr || 0).toLocaleString()}
              </span>
              <div className="w-full bg-slate-950 rounded-full h-1.5 mt-2 overflow-hidden">
                <div className="bg-linear-to-r from-rose-600 to-amber-500 h-1.5 rounded-full animate-pulse" style={{ width: activeIncident.triageResult?.totalImpactedArr ? '75%' : '0%' }}></div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {/* Silent Sufferers */}
              <div className="p-3 bg-black/20 border border-slate-900 rounded-xl text-center flex flex-col justify-center space-y-0.5">
                <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider">Silent Impact</span>
                <span className="text-2xl font-extrabold text-slate-100 font-mono">
                  {activeIncident.triageResult?.proactiveCandidates?.length || 0}
                </span>
                <p className="text-xs text-slate-400 font-mono">No tickets filed</p>
              </div>

              {/* Active Complainants */}
              <div className="p-3 bg-black/20 border border-slate-900 rounded-xl text-center flex flex-col justify-center space-y-0.5">
                <span className="text-xs font-bold text-indigo-400 uppercase tracking-wider">Escalated Accounts</span>
                <span className="text-2xl font-extrabold text-slate-100 font-mono">
                  {activeIncident.triageResult?.activeComplainants?.length || 0}
                </span>
                <p className="text-xs text-slate-400 font-mono">Failing in logs + ticket filed</p>
              </div>
            </div>
          </div>
        </div>

      </section>

      {/* RIGHT COLUMN: Active Support Operations Content */}
      <section className="lg:col-span-8 space-y-6">
        {/* Zendesk MCP Control Pipeline */}
        <div className="glass-panel rounded-2xl p-6 space-y-4 border border-violet-500/10">
          <div className="space-y-0.5 pb-3 border-b border-slate-900 text-left">
            <h3 className="text-sm font-bold text-white">Zendesk MCP Operations Pipeline</h3>
            <p className="text-sm text-slate-500">Link child tickets and sync AI Suggested responses directly to Zendesk comments.</p>
          </div>

          {/* Pipeline visual stepper */}
          <div className="grid grid-cols-3 gap-3 text-center text-sm font-semibold tracking-wider">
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
            <div className="space-y-1 text-left">
              <label className="text-xs font-bold text-slate-400 block uppercase">REST API Logs</label>
              <div className="h-32 rounded-lg bg-black/60 border border-slate-900 font-mono text-sm p-3 overflow-y-auto leading-relaxed text-indigo-400">
                {zendeskLogs.map((logStr, i) => (
                  <div key={i} className={i === zendeskLogs.length - 1 ? "cursor-blink" : ""}>{logStr}</div>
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
              className="w-full py-3 px-4 bg-violet-600 hover:bg-violet-500 text-white font-bold text-sm rounded-xl shadow transition-all flex items-center justify-center gap-2 disabled:opacity-40"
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
                <span>Declare SRE Incident first to unlock Support Comms generation</span>
              ) : (
                <>
                  {zendeskStep === 1 && 'Execute Step 1: Create Master Problem Ticket'}
                  {zendeskStep === 2 && 'Execute Step 2: Link Customer Tickets as Incidents'}
                  {zendeskStep === 3 && 'Execute Step 3: Sync Suggested Replies to Tickets'}
                </>
              )}
            </button>
          ) : (
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-sm text-center rounded-xl font-medium">
              <strong>Zendesk Pipeline Successfully Synced!</strong> Master ticket created, child incidents docked, and AI replies posted as private comments.
            </div>
          )}
        </div>

        {/* Proactive Customer Outreach Card */}
        <div className="glass-panel rounded-2xl p-6 space-y-4 border border-emerald-500/10">
          <div className="flex justify-between items-center pb-3 border-b border-slate-900/60 text-left">
            <div className="space-y-0.5">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <span>Proactive Customer Outreach (Radar)</span>
              </h3>
              <p className="text-sm text-slate-400">
                Empathetically engage silent impact accounts before they file support tickets. Uses AI-crafted outreach templates.
              </p>
            </div>
            <span className="text-xs font-mono bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded font-extrabold uppercase tracking-wider shrink-0">
              {activeIncident.triageResult?.proactiveCandidates?.length || 0} Silent Impact
            </span>
          </div>

          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {activeIncident.triageResult?.proactiveCandidates && activeIncident.triageResult.proactiveCandidates.length > 0 ? (
              activeIncident.triageResult.proactiveCandidates.map((cand: any) => {
                const isNotified = notifiedMerchants.includes(cand.id);
                const isLoading = loadingProactiveMerchants.includes(cand.id);
                const draft = activeIncident.drafts?.proactiveTickets?.find(
                  (t: any) => t.merchantId?.toLowerCase() === cand.id?.toLowerCase()
                );
                return (
                  <div key={cand.id} className="p-4 bg-black/25 border border-emerald-950/20 rounded-xl flex flex-col gap-3 hover:border-emerald-900/30 transition-all">
                    <div className="flex justify-between items-center">
                      <div className="space-y-0.5 text-left">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold text-white">{cand.name}</span>
                          <span className="text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 px-1.5 py-0.5 rounded uppercase tracking-wide">
                            {cand.tier}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 font-mono">
                          ${cand.arr.toLocaleString()} ARR • Exception loop logged at {cand.lastErrorLogged}
                        </p>
                      </div>

                      <button
                        onClick={() => handleCreateProactiveTicket(cand, activeIncident)}
                        disabled={isNotified || isLoading}
                        className={`py-1.5 px-3 rounded-lg text-sm font-bold transition-all ${
                          isNotified 
                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 cursor-default' 
                            : isLoading
                            ? 'bg-emerald-600/50 text-emerald-200 cursor-wait'
                            : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow shadow-emerald-700/50'
                        }`}
                      >
                        {isNotified 
                          ? 'Ticket Created' 
                          : isLoading
                          ? 'Creating... '
                          : 'Create Proactive Ticket'}
                      </button>
                    </div>

                    {draft && (
                      <details className="pt-2 border-t border-slate-900 text-left">
                        <summary className="text-xs font-bold text-emerald-400 hover:text-emerald-350 cursor-pointer select-none">
                          View AI-Generated Proactive Ticket Draft
                        </summary>
                        <div className="mt-2 p-3 bg-black/45 text-xs text-slate-300 font-mono rounded-lg border border-slate-900/80 overflow-x-auto whitespace-pre-wrap leading-relaxed space-y-2">
                          <div>
                            <span className="text-emerald-500 font-bold uppercase tracking-wider text-[10px] block mb-0.5">Subject:</span>
                            <span className="text-slate-200 text-xs font-semibold">{draft.subject}</span>
                          </div>
                          <div className="border-t border-slate-900/60 pt-2">
                            <span className="text-emerald-500 font-bold uppercase tracking-wider text-[10px] block mb-1">Body:</span>
                            <div className="text-slate-300 pl-3 border-l border-emerald-500/20 font-sans leading-relaxed text-xs">
                              {draft.body}
                            </div>
                          </div>
                        </div>
                      </details>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="p-4 rounded-xl border border-dashed border-slate-900 text-center text-slate-500 text-sm">
                No silent impact accounts discovered yet.
              </div>
            )}
          </div>
        </div>

        {/* Customer Tickets Found list */}
        <div className="space-y-4">
          <div className="flex justify-between items-center text-left">
            <h3 className="text-sm font-semibold tracking-wider text-slate-400 uppercase">AI-Correlated Customer Tickets ({activeIncident.triageResult?.relatedTicketsCount || 0})</h3>
            <span className="text-sm text-slate-500 font-medium">Triage scan determined strict context correlation</span>
          </div>

          {activeIncident.triageResult?.relatedTickets?.length > 0 ? (
            <div className="grid grid-cols-1 gap-4">
              {activeIncident.triageResult.relatedTickets.map((ticket: any) => (
                <div key={ticket.id} className="p-4 rounded-xl border border-slate-900 bg-slate-900/10 hover:border-slate-800 transition-all text-left space-y-3">
                  <div className="flex justify-between items-start">
                    <div className="space-y-0.5">
                      <h4 className="text-sm font-bold text-white">#{ticket.id}: {ticket.subject}</h4>
                      <span className="inline-flex px-2 py-0.5 text-xs font-bold rounded-full bg-slate-800 text-slate-400">
                        Status: {ticket.status}
                      </span>
                    </div>

                    <div className="flex flex-col items-end gap-1.5">
                      {/* Ticket tag linking status */}
                      {zendeskStep > 2 && zendeskMasterTicketId ? (
                        <span className="inline-flex px-2 py-0.5 text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded">
                          Linked to Problem #{zendeskMasterTicketId}
                        </span>
                      ) : (
                        <span className="inline-flex px-2 py-0.5 text-xs font-bold bg-slate-900 text-slate-500 rounded">
                          Unlinked
                        </span>
                      )}

                      {isNotesSynced && (
                        <span className="inline-flex px-2 py-0.5 text-xs font-bold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 rounded">
                          Internal Comment Drafted
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="text-slate-400 text-sm leading-relaxed line-clamp-3 italic">
                    "{ticket.description}"
                  </p>

                  {activeIncident.drafts?.zendeskReplies && (
                    <details className="pt-2 border-t border-slate-900">
                      <summary className="text-sm font-bold text-violet-400 hover:text-violet-300 cursor-pointer select-none">View Suggested Customer Answer</summary>
                      <div className="mt-2 p-3 bg-black/30 text-sm text-slate-300 rounded font-mono leading-relaxed max-h-36 overflow-y-auto whitespace-pre-wrap">
                        {activeIncident.drafts.zendeskReplies}
                      </div>
                    </details>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-6 text-slate-500 text-sm italic">
              No related customer tickets detected for this incident yet.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
