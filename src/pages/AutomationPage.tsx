import React, { useState, useEffect, useCallback } from "react";
import {
  Zap,
  Clock,
  CheckCircle,
  Search,
  RefreshCw,
  AlertOctagon,
  ShieldCheck,
  Check,
  X,
  PlayCircle,
  Workflow as WorkflowIcon,
  AlertTriangle,
} from "lucide-react";
import axios from "axios";
import { useToast } from "../components/Toast";
import LoadingSpinner from "../components/LoadingSpinner";
import StatusBadge from "../components/StatusBadge";
import AgentLinkPanel from "../components/automation/AgentLinkPanel";
import {
  getWorkflows,
  toggleWorkflow,
  updateTrustLevel,
  getAutomationRuns,
  getPendingApprovals,
  approvePendingAction,
  rejectPendingAction,
  type Workflow,
  type AutomationRun,
  type PendingApproval,
} from "../api/automationApi";
import ConfirmationModal from "../components/ConfirmationModal";
import { useRole } from "../context/RoleContext";
import { getApiErrorMessage } from "../utils/apiUtils";
import { tr, locale } from "../i18n/tr";

export const AutomationPage: React.FC = () => {
  const { showSuccess, showError } = useToast();
  const { hasPermission } = useRole();
  // P2d-9: the backend enforces automation.edit; the controls are disabled/hidden for anyone who would only get a 403.
  const canEdit = hasPermission("automation.edit");
  const [confirmAction, setConfirmAction] = useState<
    { kind: "auto_execute"; workflow: Workflow } | { kind: "approve"; item: PendingApproval } | null
  >(null);

  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [runs, setRuns] = useState<AutomationRun[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<PendingApproval[]>([]);

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [accessDenied, setAccessDenied] = useState<boolean>(false);

  const [searchQuery, setSearchQuery] = useState<string>("");
  const [actionLoadingIds, setActionLoadingIds] = useState<Record<string, boolean>>({});

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    setAccessDenied(false);

    try {
      const [workflowsData, runsData, pendingData] = await Promise.all([
        getWorkflows(),
        getAutomationRuns(),
        getPendingApprovals(),
      ]);

      setWorkflows(Array.isArray(workflowsData) ? workflowsData : []);
      setRuns(Array.isArray(runsData) ? runsData : []);
      setPendingApprovals(Array.isArray(pendingData) ? pendingData : []);
    } catch (err: unknown) {
      if (axios.isAxiosError(err) && err.response?.status === 403) {
        setAccessDenied(true);
        setError(tr("auto.dec3823c"));
      } else {
        const apiMsg = getApiErrorMessage(err, tr("auto.e8a63242"));
        setError(apiMsg);
        showError(apiMsg);
      }
    } finally {
      setLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Handle Workflow On/Off Toggle
  const handleToggleWorkflow = async (workflow: Workflow) => {
    const currentStatus = workflow.enabled ?? workflow.isActive ?? workflow.active ?? false;
    const nextStatus = !currentStatus;
    const wfId = workflow.id;

    // Optimistic Update
    setWorkflows((prev) =>
      prev.map((item) =>
        item.id === wfId ? { ...item, enabled: nextStatus, isActive: nextStatus, active: nextStatus } : item,
      ),
    );

    try {
      await toggleWorkflow(wfId, nextStatus);
      showSuccess(
        tr("auto.bee4e690", {
          v0: nextStatus ? tr("auto.c08b684f") : tr("auto.0a390cb7"),
          v1: workflow.name,
        }),
      );
    } catch (err: unknown) {
      // Revert Optimistic Update
      setWorkflows((prev) =>
        prev.map((item) =>
          item.id === wfId ? { ...item, enabled: currentStatus, isActive: currentStatus, active: currentStatus } : item,
        ),
      );
      const apiMsg = getApiErrorMessage(err, tr("auto.7de06282"));
      showError(apiMsg);
    }
  };

  // Backend values: suggestion_only | requires_approval | auto_execute (legacy UI values are mapped)
  const normalizeTrust = (value?: string): string => {
    if (value === "full_auto") return "auto_execute";
    if (value === "approval_required") return "requires_approval";
    if (value === "manual") return "suggestion_only";
    return value || "requires_approval";
  };

  // Handle Workflow Trust Level Update
  const handleTrustLevelChange = async (workflow: Workflow, newTrustLevel: string) => {
    const oldTrustLevel = normalizeTrust(workflow.trustLevel || workflow.trust_level);
    const wfId = workflow.id;

    if (oldTrustLevel === newTrustLevel) return;

    // Optimistic Update
    setWorkflows((prev) =>
      prev.map((item) =>
        item.id === wfId ? { ...item, trustLevel: newTrustLevel, trust_level: newTrustLevel } : item,
      ),
    );

    try {
      await updateTrustLevel(wfId, newTrustLevel);
      showSuccess(tr("auto.10bc1e61", { v0: workflow.name }));
    } catch (err: unknown) {
      // Revert
      setWorkflows((prev) =>
        prev.map((item) =>
          item.id === wfId ? { ...item, trustLevel: oldTrustLevel, trust_level: oldTrustLevel } : item,
        ),
      );
      const apiMsg = getApiErrorMessage(err, tr("auto.21dce94b"));
      showError(apiMsg);
    }
  };

  // Handle Approve Pending Action
  const handleApprovePending = async (item: PendingApproval) => {
    const id = item.id;
    setActionLoadingIds((prev) => ({ ...prev, [id]: true }));

    try {
      await approvePendingAction(id);
      showSuccess(tr("auto.b5170914"));
      setPendingApprovals((prev) => prev.filter((p) => p.id !== id));
    } catch (err: unknown) {
      const apiMsg = getApiErrorMessage(err, tr("auto.02fc2a45"));
      showError(apiMsg);
    } finally {
      setActionLoadingIds((prev) => ({ ...prev, [id]: false }));
    }
  };

  // Handle Reject Pending Action
  const handleRejectPending = async (item: PendingApproval) => {
    const id = item.id;
    setActionLoadingIds((prev) => ({ ...prev, [id]: true }));

    try {
      await rejectPendingAction(id);
      showSuccess(tr("auto.ec7c66d2"));
      setPendingApprovals((prev) => prev.filter((p) => p.id !== id));
    } catch (err: unknown) {
      const apiMsg = getApiErrorMessage(err, tr("auto.2c252d3f"));
      showError(apiMsg);
    } finally {
      setActionLoadingIds((prev) => ({ ...prev, [id]: false }));
    }
  };

  // Filter Workflows
  const filteredWorkflows = workflows.filter((wf) => {
    const query = searchQuery.toLowerCase().trim();
    if (!query) return true;
    const nameStr = (wf.name || "").toLowerCase();
    const descStr = (wf.description || "").toLowerCase();
    const triggerStr = (wf.trigger || "").toLowerCase();
    const actionStr = (wf.action || "").toLowerCase();

    return (
      nameStr.includes(query) || descStr.includes(query) || triggerStr.includes(query) || actionStr.includes(query)
    );
  });

  // Calculate Metrics for KPI Cards
  const activeWorkflowsCount = workflows.filter((wf) => wf.enabled ?? wf.isActive ?? wf.active).length;

  const todayStr = new Date().toISOString().split("T")[0];
  const runsTodayCount = runs.filter((r) => {
    const timestamp = r.executedAt || r.createdAt || r.created_at;
    if (!timestamp) return false;
    return timestamp.startsWith(todayStr);
  }).length;

  const pendingApprovalsCount = pendingApprovals.length;

  if (accessDenied) {
    return (
      <div className="min-h-[400px] flex flex-col items-center justify-center text-center p-8 bg-surface dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 space-y-4">
        <div className="w-16 h-16 rounded-full bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 flex items-center justify-center">
          <AlertOctagon className="w-8 h-8" />
        </div>
        <div>
          <h2 className="text-xl font-bold font-heading text-charcoal dark:text-white">{tr("auto.ec854b2d")}</h2>
          <p className="text-xs text-warm-gray dark:text-slate-400 mt-2 max-w-md">
            {tr("auto.d4f2747e")}
            <code className="font-mono bg-ivory dark:bg-slate-800 px-1.5 py-0.5 rounded text-charcoal dark:text-slate-200">
              automation.view
            </code>
            ).
          </p>
        </div>
        <button onClick={fetchData} className="btn-secondary text-xs flex items-center gap-2 mt-4">
          <RefreshCw className="w-4 h-4" />
          <span>{tr("auto.2e47b5f2")}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-surface dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
        <div>
          <h1 className="font-heading text-2xl font-bold text-charcoal dark:text-white flex items-center gap-2">
            <WorkflowIcon className="w-7 h-7 text-charcoal dark:text-gold" />
            {tr("auto.2873a2e4")}
          </h1>
          <p className="text-xs text-warm-gray dark:text-slate-400 mt-1">{tr("auto.ba5b2e30")}</p>
        </div>

        <button
          onClick={fetchData}
          disabled={loading}
          className="btn-secondary text-xs flex items-center justify-center gap-2"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          <span>{tr("auto.0c93c701")}</span>
        </button>
      </div>

      {/* RIV-REV-008: these controls are records, not live n8n control */}
      <div
        role="note"
        data-testid="automation-metadata-only-notice"
        className="flex items-start gap-2 rounded-xl border border-amber-300/60 bg-amber-50 dark:bg-amber-900/20 p-3 text-xs text-amber-900 dark:text-amber-200"
      >
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
        <span>{tr("automationNotice.metadataOnly")}</span>
      </div>

      {/* Error state alert */}
      {error && !accessDenied && (
        <div className="p-4 bg-red-500/15 border border-red-500/40 rounded-2xl text-xs text-red-700 dark:text-red-300 flex items-center justify-between">
          <span>{error}</span>
          <button onClick={fetchData} className="underline font-bold hover:text-red-900 dark:hover:text-red-100">
            {tr("auto.2e47b5f2")}
          </button>
        </div>
      )}

      {/* AI agent link (backend → n8n events) */}
      <AgentLinkPanel />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-surface dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-warm-gray dark:text-slate-400">{tr("auto.bc404204")}</p>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-bold font-heading text-charcoal dark:text-white">
                {activeWorkflowsCount}
              </span>
              <span className="text-xs text-warm-gray">
                {tr("auto.f115efb0")} {workflows.length} {tr("auto.4dcc1a07")}
              </span>
            </div>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-sage/10 text-sage flex items-center justify-center">
            <Zap className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-surface dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-warm-gray dark:text-slate-400">{tr("auto.f6a40263")}</p>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-bold font-heading text-charcoal dark:text-white">
                {runsTodayCount > 0 ? runsTodayCount : runs.length}
              </span>
              <span className="text-xs text-warm-gray">
                {runsTodayCount > 0 ? tr("auto.9fc41a2d") : tr("auto.8f7129e4")}
              </span>
            </div>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-gold/10 text-gold flex items-center justify-center">
            <PlayCircle className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-surface dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-warm-gray dark:text-slate-400">{tr("auto.966e6431")}</p>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-bold font-heading text-charcoal dark:text-white">
                {pendingApprovalsCount}
              </span>
              <span className="text-xs text-warm-gray">{tr("auto.4b60a701")}</span>
            </div>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-burgundy/10 text-burgundy flex items-center justify-center">
            <Clock className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Loading state indicator */}
      {loading ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3 bg-surface dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800">
          <LoadingSpinner />
          <p className="text-xs text-warm-gray">{tr("auto.13b6dc1c")}</p>
        </div>
      ) : (
        <>
          {/* Pending Approvals Section ("بانتظار الموافقة") */}
          <div className="bg-surface dark:bg-slate-900 rounded-2xl shadow-xs border border-slate-200/80 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h2 className="font-heading font-bold text-lg text-charcoal dark:text-white flex items-center gap-2">
                <Clock className="w-5 h-5 text-gold" />
                {tr("auto.a30f45d7")}
                {pendingApprovals.length})
              </h2>
            </div>

            {pendingApprovals.length === 0 ? (
              <div className="py-8 text-center text-warm-gray dark:text-slate-400 text-xs flex flex-col items-center gap-2">
                <CheckCircle className="w-8 h-8 text-sage/60" />
                <span>{tr("auto.4d38bbe3")}</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {pendingApprovals.map((item) => {
                  const isProcessing = actionLoadingIds[item.id] || false;
                  const name = item.workflowName || item.workflow_name || tr("auto.918c82e3");
                  const reqBy = item.requestedBy || item.requested_by;

                  return (
                    <div
                      key={item.id}
                      className="p-4 bg-ivory dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <h3 className="font-bold text-xs text-charcoal dark:text-white">{name}</h3>
                          <span className="text-[10px] text-warm-gray font-mono">
                            {item.createdAt || item.created_at
                              ? new Date(item.createdAt || item.created_at!).toLocaleTimeString(locale(), {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })
                              : "—"}
                          </span>
                        </div>
                        <p className="text-xs text-warm-gray dark:text-slate-300">
                          {item.action || item.details || tr("auto.72fa43ed")}
                        </p>
                        {reqBy && (
                          <div className="mt-2 text-[10px] text-warm-gray">
                            {tr("auto.2ac2a707")}{" "}
                            <span className="font-medium text-charcoal dark:text-slate-200">{reqBy}</span>
                          </div>
                        )}
                      </div>

                      {canEdit && (
                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-700/60">
                          <button
                            onClick={() => handleRejectPending(item)}
                            disabled={isProcessing}
                            className="px-3 py-1.5 rounded-lg border border-burgundy/40 text-burgundy dark:text-red-400 hover:bg-burgundy/10 text-xs font-semibold flex items-center gap-1 transition-colors"
                          >
                            {isProcessing ? (
                              <LoadingSpinner />
                            ) : (
                              <>
                                <X className="w-3.5 h-3.5" />
                                <span>{tr("auto.5574893f")}</span>
                              </>
                            )}
                          </button>
                          <button
                            onClick={() => setConfirmAction({ kind: "approve", item })}
                            disabled={isProcessing}
                            className="px-3 py-1.5 rounded-lg bg-sage text-white hover:bg-sage/90 text-xs font-semibold flex items-center gap-1 transition-colors"
                          >
                            {isProcessing ? (
                              <LoadingSpinner />
                            ) : (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>{tr("auto.c05fd18b")}</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Workflows Table Section ("سيناريوهات الأتمتة") */}
          <div className="bg-surface dark:bg-slate-900 rounded-2xl shadow-xs border border-slate-200/80 dark:border-slate-800 p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="font-heading font-bold text-lg text-charcoal dark:text-white flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-charcoal dark:text-gold" />
                  {tr("auto.f93fd17e")}
                  {workflows.length})
                </h2>
                <p className="text-xs text-warm-gray dark:text-slate-400 mt-0.5">{tr("auto.1a7d6d2b")}</p>
              </div>

              <div className="relative max-w-xs w-full">
                <Search className="w-4 h-4 text-warm-gray absolute right-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={tr("auto.231cd6db")}
                  className="w-full pr-10 pl-4 py-2 bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-charcoal dark:text-slate-200 focus:outline-none focus:border-gold"
                />
              </div>
            </div>

            <div className="overflow-x-auto" tabIndex={0}>
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-warm-gray font-medium bg-ivory dark:bg-slate-800/50">
                    <th className="py-3.5 px-4">{tr("auto.e7b47ca9")}</th>
                    <th className="py-3.5 px-4">{tr("auto.0f1f1111")}</th>
                    <th className="py-3.5 px-4">{tr("auto.82ebeb61")}</th>
                    <th className="py-3.5 px-4 text-center">{tr("auto.9c68527c")}</th>
                    <th className="py-3.5 px-4 text-center">{tr("auto.75e4cbc4")}</th>
                    <th className="py-3.5 px-4 text-center">{tr("auto.40809909")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-charcoal dark:text-slate-200">
                  {filteredWorkflows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-warm-gray">
                        {tr("auto.6bc83b44")}
                      </td>
                    </tr>
                  ) : (
                    filteredWorkflows.map((wf) => {
                      const isEnabled = wf.enabled ?? wf.isActive ?? wf.active ?? false;
                      const currentTrust = normalizeTrust(wf.trustLevel || wf.trust_level);
                      const lastRun = wf.lastRun || wf.lastExecutedAt;

                      return (
                        <tr key={wf.id} className="hover:bg-ivory/60 dark:hover:bg-slate-800/30 transition-colors">
                          <td className="py-3.5 px-4 font-bold text-charcoal dark:text-white max-w-xs">
                            <div>{wf.name}</div>
                            {wf.description && (
                              <div className="text-[11px] font-normal text-warm-gray dark:text-slate-400 mt-0.5 line-clamp-2">
                                {wf.description}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-mono text-[11px] text-warm-gray">{wf.trigger || "—"}</td>
                          <td className="py-3.5 px-4 font-mono text-[11px] text-warm-gray">{wf.action || "—"}</td>
                          <td className="py-3.5 px-4 text-center">
                            <select
                              value={currentTrust}
                              disabled={!canEdit}
                              onChange={(e) => {
                                // P2d-9: one stray change must not switch a workflow to full auto-execution.
                                if (e.target.value === "auto_execute")
                                  setConfirmAction({ kind: "auto_execute", workflow: wf });
                                else void handleTrustLevelChange(wf, e.target.value);
                              }}
                              className="px-2.5 py-1 bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold text-charcoal dark:text-slate-200 focus:outline-none focus:border-gold"
                            >
                              <option value="auto_execute">{tr("auto.684f1acb")}</option>
                              <option value="requires_approval">{tr("auto.89654435")}</option>
                              <option value="suggestion_only">{tr("auto.f743d43d")}</option>
                            </select>
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <button
                              onClick={() => handleToggleWorkflow(wf)}
                              disabled={!canEdit}
                              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${
                                isEnabled ? "bg-sage" : "bg-slate-300 dark:bg-slate-700"
                              }`}
                              title={isEnabled ? tr("auto.365adee0") : tr("auto.be1bf0a9")}
                            >
                              <span
                                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                                  isEnabled ? "-translate-x-6" : "-translate-x-1"
                                }`}
                              />
                            </button>
                          </td>
                          <td className="py-3.5 px-4 text-center text-warm-gray text-[11px]">
                            {lastRun ? new Date(lastRun).toLocaleString(locale()) : "—"}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Execution Log Table Section ("سجل التشغيل الأخير") */}
          <div className="bg-surface dark:bg-slate-900 rounded-2xl shadow-xs border border-slate-200/80 dark:border-slate-800 p-6 space-y-4">
            <h2 className="font-heading font-bold text-lg text-charcoal dark:text-white flex items-center gap-2">
              <PlayCircle className="w-5 h-5 text-charcoal dark:text-gold" />
              {tr("auto.18a87db6")}
            </h2>

            <div className="overflow-x-auto" tabIndex={0}>
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-warm-gray font-medium bg-ivory dark:bg-slate-800/50">
                    <th className="py-3.5 px-4">{tr("auto.3fcec387")}</th>
                    <th className="py-3.5 px-4">{tr("auto.32da8940")}</th>
                    <th className="py-3.5 px-4">{tr("auto.b2959a33")}</th>
                    <th className="py-3.5 px-4 text-center">{tr("auto.d6370401")}</th>
                    <th className="py-3.5 px-4 text-center">{tr("auto.eca55570")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-charcoal dark:text-slate-200">
                  {runs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-warm-gray">
                        {tr("auto.a220a1dd")}
                      </td>
                    </tr>
                  ) : (
                    runs.map((run) => {
                      const wfName = run.workflowName || run.workflow_name || run.workflowId || tr("auto.4d2a5368");
                      const status = run.status || "completed";
                      const isSuccess = status === "success" || status === "completed";
                      const isFailed = status === "failed";
                      const time = run.executedAt || run.createdAt || run.created_at;

                      return (
                        <tr key={run.id} className="hover:bg-ivory/60 dark:hover:bg-slate-800/30 transition-colors">
                          <td className="py-3.5 px-4 font-bold text-charcoal dark:text-white">{wfName}</td>
                          <td className="py-3.5 px-4 font-mono text-[11px] text-warm-gray">{run.trigger || "—"}</td>
                          <td className="py-3.5 px-4 text-warm-gray max-w-sm">{run.details || tr("auto.51c1fde4")}</td>
                          <td className="py-3.5 px-4 text-center">
                            <StatusBadge
                              status={isSuccess ? "delivered" : isFailed ? "cancelled" : "pending"}
                              label={
                                isSuccess ? tr("auto.4908585e") : isFailed ? tr("auto.9fa00bdb") : tr("auto.fec837f4")
                              }
                            />
                          </td>
                          <td className="py-3.5 px-4 text-center text-warm-gray text-[11px]">
                            {time ? new Date(time).toLocaleString(locale()) : "—"}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
      <ConfirmationModal
        isOpen={confirmAction !== null}
        title={
          confirmAction?.kind === "auto_execute"
            ? tr("automationConfirm.autoTitle")
            : tr("automationConfirm.approveTitle")
        }
        message={
          confirmAction?.kind === "auto_execute"
            ? tr("automationConfirm.autoMessage", { v0: confirmAction.workflow.name })
            : tr("automationConfirm.approveMessage")
        }
        onClose={() => setConfirmAction(null)}
        onConfirm={() => {
          const action = confirmAction;
          setConfirmAction(null);
          if (!action) return;
          if (action.kind === "auto_execute") void handleTrustLevelChange(action.workflow, "auto_execute");
          else void handleApprovePending(action.item);
        }}
      />
    </div>
  );
};

export default AutomationPage;
