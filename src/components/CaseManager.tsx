import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Search,
  Download,
  X,
  ChevronRight,
  CheckCircle2,
  AlertTriangle,
  Clock,
  FolderOpen,
  ShieldCheck,
  KeyRound,
  BookOpen,
  RefreshCw,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { EXCEPTION_RULE_MATRIX } from '../../shared/exceptionRules';
import type { ActionStepType, MatrixCaseStatus } from '../../shared/exceptionRules';
import type { ServerAuditLog, ServerExceptionCase } from '../../server/caseService';
import { AppUser, ExceptionCase, UserSession } from '../types';
import {
  executeCaseAction,
  fetchCaseAuditLogs,
  fetchCases,
  reconcileCaseStep,
  requestCaseOtp,
} from '../utils/caseApi';

interface CaseManagerProps {
  cases: ExceptionCase[];
  usersList: AppUser[];
  userSession: UserSession;
  initialJobFilter?: string;
  onUpdateCase: (...args: any[]) => void;
  onBulkUpdateCases: (...args: any[]) => void;
  onImportCases: (...args: any[]) => void;
}

const STATUS_TABS: ('All' | MatrixCaseStatus)[] = [
  'All',
  'Credit Adj Pending',
  'MW Update Pending',
  'Wallet Pending',
  'RET Pending',
  'RET Raised',
  'TCC Pending',
  'TCC Raised',
  'Recheck Pending',
  'Manual Review',
  'Closed',
];

const getStatusDot = (status: string) => {
  switch (status) {
    case 'Closed':
      return 'bg-[#10b981]';
    case 'RET Raised':
    case 'TCC Raised':
      return 'bg-[#119db0]';
    case 'RET Pending':
      return 'bg-[#ef4444]';
    case 'Credit Adj Pending':
    case 'TCC Pending':
    case 'Wallet Pending':
      return 'bg-[#f59e0b]';
    case 'MW Update Pending':
    case 'Recheck Pending':
      return 'bg-[#0e8696]';
    default:
      return 'bg-[#64748b]';
  }
};

const getLegStatusClass = (value: string) => {
  const v = (value || '').toLowerCase();
  if (v === 'success') return 'text-[#10b981]';
  if (v === 'failed') return 'text-[#ef4444]';
  if (v === 'inprogress' || v === 'pending') return 'text-[#d97706]';
  return 'text-[#64748b]';
};

const getStepBadgeClass = (status: string) => {
  switch (status) {
    case 'succeeded':
      return 'bg-[#10b981]/10 text-[#047857]';
    case 'failed':
      return 'bg-red-50 text-[#ef4444]';
    case 'timeout_unknown':
      return 'bg-amber-50 text-[#d97706]';
    case 'in_progress':
      return 'bg-[#e6f7f8] text-[#0e8696]';
    default:
      return 'bg-[#f0f4f8] text-[#64748b]';
  }
};

const formatStepLabel = (status: string) => {
  switch (status) {
    case 'succeeded':
      return 'Success';
    case 'failed':
      return 'Failed';
    case 'timeout_unknown':
      return 'Timeout (Check Outcome)';
    case 'in_progress':
      return 'In Progress';
    default:
      return 'Pending';
  }
};

const getActionOptionLabel = (ruleCode: string): string => {
  switch (ruleCode) {
    case 'CREDIT_ADJ':
      return 'Credit Adjustment Raised';
    case 'MW_SYNC':
      return 'Middleware Updated to Success';
    case 'WALLET_SYNC':
      return 'Wallet Operation Completed';
    case 'URCS_RET':
      return 'RET Raised';
    case 'URCS_TCC':
      return 'TCC Raised';
    case 'SWITCH_SYNC':
      return 'Recheck Switch Status';
    default:
      return '';
  }
};

export const CaseManager: React.FC<CaseManagerProps> = ({
  userSession,
  initialJobFilter = 'All',
}) => {
  const [cases, setCases] = useState<ServerExceptionCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | MatrixCaseStatus>('All');
  const [codeFilter, setCodeFilter] = useState<string>('All');
  const [jobFilter, setJobFilter] = useState<string>(initialJobFilter);

  const [activeCaseId, setActiveCaseId] = useState<string | null>(null);
  const [showRulesModal, setShowRulesModal] = useState(false);

  // Action & OTP state (server-verified)
  const [pendingSwitchStatus, setPendingSwitchStatus] = useState<string>('');
  const [pendingMwStatus, setPendingMwStatus] = useState<string>('');
  const [selectedActionOption, setSelectedActionOption] = useState<string>('');
  const [comment, setComment] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const [otpChallenge, setOtpChallenge] = useState<{
    challengeId: string;
    expiresInSeconds: number;
    maxAttempts: number;
    resendCooldownSeconds: number;
    maskedDestination: string;
    devOtpHint?: string;
  } | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [otpError, setOtpError] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  const [caseAuditLogs, setCaseAuditLogs] = useState<ServerAuditLog[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const loadCases = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await fetchCases();
      setCases(data);
    } catch (err: any) {
      setLoadError(
        err?.message || 'Unable to reach Case Manager API. Start it with: npm run server'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCases();
  }, [loadCases]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((v) => v - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const activeCase = useMemo(
    () => cases.find((c) => c.caseId === activeCaseId) || null,
    [cases, activeCaseId]
  );

  useEffect(() => {
    if (!activeCaseId) {
      setCaseAuditLogs([]);
      return;
    }
    const target = cases.find((c) => c.caseId === activeCaseId);
    setPendingSwitchStatus(target?.statuses.switch || '');
    setPendingMwStatus(target?.statuses.middleware || '');
    setSelectedActionOption(target ? getActionOptionLabel(target.ruleCode) : '');
    setComment('');
    setActionError('');
    setActionSuccess('');
    setOtpChallenge(null);
    setOtpCode('');
    setOtpError('');
    fetchCaseAuditLogs(activeCaseId)
      .then(setCaseAuditLogs)
      .catch(() => setCaseAuditLogs([]));
  }, [activeCaseId]);

  const replaceCase = (updated: ServerExceptionCase) => {
    setCases((prev) => prev.map((c) => (c.caseId === updated.caseId ? updated : c)));
  };

  const refreshAudit = async (caseId: string) => {
    try {
      const logs = await fetchCaseAuditLogs(caseId);
      setCaseAuditLogs(logs);
    } catch {
      // ignore transient log fetch error
    }
  };

  // Start Action → Request OTP from backend
  const handleStartAction = async () => {
    if (!activeCase) return;
    setActionError('');
    setActionSuccess('');
    setOtpError('');

    if (needsSwitchUpdateSelection && pendingSwitchStatus !== targetSwitchStatus) {
      setActionError(`Set Switch status to ${targetSwitchStatus} before requesting OTP.`);
      return;
    }

    if (needsMwUpdateSelection && pendingMwStatus !== targetMwStatus) {
      setActionError(`Set Middleware (MW) status to ${targetMwStatus} before requesting OTP.`);
      return;
    }

    if (actionOptionLabel && !selectedActionOption) {
      setActionError('Select the required case action option before requesting OTP.');
      return;
    }

    if (!comment.trim()) {
      setActionError('Enter a comment or ticket reference before starting the action.');
      return;
    }

    setIsBusy(true);
    try {
      const challenge = await requestCaseOtp(activeCase.caseId, userSession);
      setOtpChallenge(challenge);
      setOtpCode('');
      setResendCooldown(challenge.resendCooldownSeconds);
      await refreshAudit(activeCase.caseId);
    } catch (err: any) {
      setActionError(err?.message || 'Could not issue OTP.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleResendOtp = async () => {
    if (!activeCase || resendCooldown > 0) return;
    setOtpError('');
    try {
      const challenge = await requestCaseOtp(activeCase.caseId, userSession);
      setOtpChallenge(challenge);
      setOtpCode('');
      setResendCooldown(challenge.resendCooldownSeconds);
      showToast(`New OTP sent to ${challenge.maskedDestination}`);
      await refreshAudit(activeCase.caseId);
    } catch (err: any) {
      setOtpError(err?.message || 'Could not resend OTP.');
    }
  };

  const handleSubmitOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCase || !otpChallenge) return;
    setOtpError('');
    setActionError('');
    setActionSuccess('');
    setIsBusy(true);

    try {
      const result = await executeCaseAction(
        activeCase.caseId,
        {
          challengeId: otpChallenge.challengeId,
          otpCode: otpCode.trim(),
          comment: comment.trim(),
        },
        userSession
      );

      if (result.caseRecord) {
        replaceCase(result.caseRecord);
        setPendingSwitchStatus(result.caseRecord.statuses.switch);
        setPendingMwStatus(result.caseRecord.statuses.middleware);
        setSelectedActionOption(getActionOptionLabel(result.caseRecord.ruleCode));
      }
      await refreshAudit(activeCase.caseId);

      if (result.ok) {
        setOtpChallenge(null);
        setOtpCode('');
        setComment('');
        setActionSuccess(result.message);
        showToast(result.message);
      } else {
        if (result.code === 'OTP_INVALID') {
          setOtpError(result.message);
        } else {
          setOtpChallenge(null);
          setOtpCode('');
          setActionError(result.message);
        }
      }
    } catch (err: any) {
      setOtpError(err?.message || 'Execution failed.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCheckOutcome = async (step: ActionStepType) => {
    if (!activeCase) return;
    setIsBusy(true);
    setActionError('');
    setActionSuccess('');
    try {
      const result = await reconcileCaseStep(activeCase.caseId, step, userSession);
      replaceCase(result.caseRecord);
      await refreshAudit(activeCase.caseId);
      if (result.ok) {
        setActionSuccess(result.message);
        showToast(result.message);
      } else {
        setActionError(result.message);
      }
    } catch (err: any) {
      setActionError(err?.message || 'Failed to check outcome.');
    } finally {
      setIsBusy(false);
    }
  };

  // Filtered list
  const codes = useMemo(
    () => Array.from(new Set(cases.map((c) => c.ruleCode))).sort(),
    [cases]
  );
  const jobIds = useMemo(() => Array.from(new Set(cases.map((c) => c.jobId))), [cases]);

  const filteredCases = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return cases.filter((c) => {
      if (q) {
        const hit =
          c.caseId.toLowerCase().includes(q) ||
          c.txnId.toLowerCase().includes(q) ||
          c.rrn.toLowerCase().includes(q) ||
          c.subProductName.toLowerCase().includes(q) ||
          c.ruleCode.toLowerCase().includes(q) ||
          c.caseStatus.toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (statusFilter !== 'All' && c.caseStatus !== statusFilter) return false;
      if (codeFilter !== 'All' && c.ruleCode !== codeFilter) return false;
      if (jobFilter !== 'All' && c.jobId !== jobFilter) return false;
      return true;
    });
  }, [cases, searchQuery, statusFilter, codeFilter, jobFilter]);

  const totalCount = cases.length;
  const pendingCount = cases.filter(
    (c) =>
      c.caseStatus.endsWith('Pending') && c.caseStatus !== 'Manual Review'
  ).length;
  const manualCount = cases.filter((c) => c.caseStatus === 'Manual Review').length;
  const closedCount = cases.filter((c) => c.caseStatus === 'Closed').length;

  const handleExportCSV = () => {
    const headers = [
      'Case ID',
      'Job ID',
      'Txn ID',
      'RRN',
      'NPCI',
      'Switch',
      'Middleware',
      'Wallet',
      'Rule Code',
      'Case Status',
      'Allowed Action',
      'Amount',
    ];
    const rows = filteredCases.map((c) => [
      `"${c.caseId}"`,
      `"${c.jobId}"`,
      `"${c.txnId}"`,
      `"${c.rrn}"`,
      `"${c.statuses.npci}"`,
      `"${c.statuses.switch}"`,
      `"${c.statuses.middleware}"`,
      `"${c.statuses.wallet}"`,
      `"${c.ruleCode}"`,
      `"${c.caseStatus}"`,
      `"${c.allowedAction.replace(/"/g, '""')}"`,
      c.amount,
    ]);
    const csv =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const a = document.createElement('a');
    a.href = encodeURI(csv);
    a.download = `Case_Manager_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
  };

  const hasTimedOutStep = Boolean(activeCase?.steps.some((s) => s.status === 'timeout_unknown'));
  const hasFailedStep = Boolean(activeCase?.steps.some((s) => s.status === 'failed'));
  const canStartAction = Boolean(
    activeCase &&
      activeCase.caseStatus !== 'Closed' &&
      activeCase.ruleCode !== 'MANUAL_REVIEW' &&
      activeCase.steps.length > 0 &&
      !hasTimedOutStep
  );
  const switchStep = activeCase?.steps.find((s) => s.step === 'switch_update' && s.status !== 'succeeded');
  const mwStep = activeCase?.steps.find((s) => s.step === 'mw_update' && s.status !== 'succeeded');
  const targetSwitchStatus = switchStep?.label.toLowerCase().includes('failed') ? 'Failed' : 'Success';
  const targetMwStatus = mwStep?.label.toLowerCase().includes('failed') ? 'Failed' : 'Success';
  const needsSwitchUpdateSelection = Boolean(canStartAction && switchStep);
  const needsMwUpdateSelection = Boolean(canStartAction && mwStep);
  const actionOptionLabel = activeCase ? getActionOptionLabel(activeCase.ruleCode) : '';

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold text-[#1b2a3e] tracking-[-0.03em] leading-tight">
            Case Manager
          </h1>
          <p className="text-[14px] text-[#475569] mt-1">
            Rule-driven exception handling backed by server-verified OTP, step resumption, and masked audit logs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={loadCases}
            className="px-4 py-2 rounded-full bg-[#e2e8f0]/80 hover:bg-[#cbd5e1] text-[#1b2a3e] font-medium text-[13px] transition flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            onClick={() => setShowRulesModal(true)}
            className="px-4 py-2 rounded-full bg-[#e2e8f0]/80 hover:bg-[#cbd5e1] text-[#1b2a3e] font-medium text-[13px] transition flex items-center gap-1.5 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#475569]" />
            <span>Rule Matrix</span>
          </button>

          <button
            onClick={handleExportCSV}
            className="px-4 py-2 rounded-full bg-[#119db0] hover:bg-[#0e8696] text-white font-medium text-[13px] transition flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Toast */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[70] bg-[#1b2a3e]/95 backdrop-blur-xl text-white px-4 py-2.5 rounded-full shadow-[0_12px_32px_rgba(0,0,0,0.2)] flex items-center gap-2 text-[13px] font-medium">
          <CheckCircle2 className="w-4 h-4 text-[#23c5da]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Backend Error */}
      {loadError && (
        <div className="rounded-[12px] bg-red-50 border border-red-200 px-4 py-3 text-[13px] text-[#ef4444] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="hig-card p-4">
          <div className="flex items-center justify-between text-[12px] text-[#475569]">
            <span>Total Cases</span>
            <FolderOpen className="w-4 h-4 text-[#64748b]" />
          </div>
          <p className="text-[26px] font-semibold text-[#1b2a3e] tracking-[-0.025em] mt-1 tabular-nums">
            {totalCount}
          </p>
        </div>
        <div className="hig-card p-4">
          <div className="flex items-center justify-between text-[12px] text-[#475569]">
            <span>Action Pending</span>
            <Clock className="w-4 h-4 text-[#119db0]" />
          </div>
          <p className="text-[26px] font-semibold text-[#119db0] tracking-[-0.025em] mt-1 tabular-nums">
            {pendingCount}
          </p>
        </div>
        <div className="hig-card p-4">
          <div className="flex items-center justify-between text-[12px] text-[#475569]">
            <span>Manual Review</span>
            <AlertTriangle className="w-4 h-4 text-[#d97706]" />
          </div>
          <p className="text-[26px] font-semibold text-[#d97706] tracking-[-0.025em] mt-1 tabular-nums">
            {manualCount}
          </p>
        </div>
        <div className="hig-card p-4">
          <div className="flex items-center justify-between text-[12px] text-[#475569]">
            <span>Closed</span>
            <CheckCircle2 className="w-4 h-4 text-[#10b981]" />
          </div>
          <p className="text-[26px] font-semibold text-[#10b981] tracking-[-0.025em] mt-1 tabular-nums">
            {closedCount}
          </p>
        </div>
      </div>

      {/* Filters & Table */}
      <div className="hig-card overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#e2e8f0] space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="overflow-x-auto pb-0.5">
              <div className="hig-segmented inline-flex items-center gap-0.5 min-w-max">
                {STATUS_TABS.map((st) => (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-[7px] text-[11.5px] font-medium whitespace-nowrap transition cursor-pointer ${
                      statusFilter === st
                        ? 'hig-segmented-active'
                        : 'text-[#475569] hover:text-[#1b2a3e]'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative w-full lg:w-64 shrink-0">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748b]" />
              <input
                type="text"
                placeholder="Search Case ID, TXN, RRN..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-2 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] text-[12.5px] text-[#1b2a3e] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-[12px]">
            <select
              value={codeFilter}
              onChange={(e) => setCodeFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-[8px] bg-[#f0f4f8] text-[#1b2a3e] focus:outline-none"
            >
              <option value="All">All Codes</option>
              {codes.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={jobFilter}
              onChange={(e) => setJobFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-[8px] bg-[#f0f4f8] text-[#1b2a3e] focus:outline-none"
            >
              <option value="All">All Recon Jobs</option>
              {jobIds.map((j) => (
                <option key={j} value={j}>
                  {j}
                </option>
              ))}
            </select>

            <span className="ml-auto text-[#64748b] tabular-nums">{filteredCases.length} rows</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[12.5px]">
            <thead>
              <tr className="bg-[#1b2a3e] border-b border-[#253650] text-[11.5px] font-semibold text-white">
                <th className="py-3 px-4 whitespace-nowrap">Case ID</th>
                <th className="py-3 px-3 whitespace-nowrap">TXN / RRN</th>
                <th className="py-3 px-3 whitespace-nowrap">NPCI</th>
                <th className="py-3 px-3 whitespace-nowrap">Switch</th>
                <th className="py-3 px-3 whitespace-nowrap">MW</th>
                <th className="py-3 px-3 whitespace-nowrap">Wallet</th>
                <th className="py-3 px-3 whitespace-nowrap">Code</th>
                <th className="py-3 px-3 whitespace-nowrap text-right">Amount</th>
                <th className="py-3 px-3 whitespace-nowrap">Status</th>
                <th className="py-3 px-3 w-8" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2e8f0] text-[#1b2a3e]">
              {loading ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-[#64748b]">
                    <Loader2 className="w-5 h-5 animate-spin inline-block mr-2" />
                    Loading cases from API...
                  </td>
                </tr>
              ) : filteredCases.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-[#64748b]">
                    No exception cases match your filters.
                  </td>
                </tr>
              ) : (
                filteredCases.map((c) => (
                  <tr
                    key={c.caseId}
                    onClick={() => setActiveCaseId(c.caseId)}
                    className="hover:bg-[#f0f4f8]/60 transition cursor-pointer group"
                  >
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-mono text-[12px] font-medium tabular-nums">{c.caseId}</div>
                      <div className="text-[11px] text-[#64748b] mt-0.5">{c.subProductName}</div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-mono text-[11.5px] tabular-nums">{c.txnId}</div>
                      <div className="font-mono text-[11px] text-[#64748b] tabular-nums mt-0.5">{c.rrn}</div>
                    </td>
                    <td className={`py-3 px-3 whitespace-nowrap font-medium ${getLegStatusClass(c.statuses.npci)}`}>
                      {c.statuses.npci}
                    </td>
                    <td className={`py-3 px-3 whitespace-nowrap font-medium ${getLegStatusClass(c.statuses.switch)}`}>
                      {c.statuses.switch}
                    </td>
                    <td className={`py-3 px-3 whitespace-nowrap font-medium ${getLegStatusClass(c.statuses.middleware)}`}>
                      {c.statuses.middleware}
                    </td>
                    <td className={`py-3 px-3 whitespace-nowrap font-medium ${getLegStatusClass(c.statuses.wallet)}`}>
                      {c.statuses.wallet}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap font-mono text-[11.5px] font-medium">
                      {c.ruleCode}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-right font-medium tabular-nums">
                      ₹{c.amount.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#475569]">
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${getStatusDot(c.caseStatus)}`} />
                        <span>{c.caseStatus}</span>
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <ChevronRight className="w-4 h-4 text-[#94a3b8] group-hover:text-[#119db0] transition inline-block" />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Case Detail Sheet */}
      {activeCase && (
        <div
          className="fixed inset-0 bg-[#1b2a3e]/50 backdrop-blur-xs flex items-center justify-center p-4 z-50"
          onClick={() => setActiveCaseId(null)}
        >
          <div
            className="hig-sheet max-w-2xl w-full p-6 relative space-y-5 max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setActiveCaseId(null)}
              className="absolute top-4 right-4 text-[#64748b] hover:text-[#1b2a3e] w-7 h-7 rounded-full hover:bg-[#f0f4f8] flex items-center justify-center cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Header */}
            <div className="pr-8">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[17px] font-semibold font-mono text-[#1b2a3e]">
                  {activeCase.caseId}
                </h3>
                <span className="font-mono text-[11px] bg-[#f0f4f8] text-[#475569] px-2 py-0.5 rounded-full">
                  {activeCase.ruleCode}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#475569] bg-[#f0f4f8] px-2.5 py-0.5 rounded-full">
                  <span className={`w-1.5 h-1.5 rounded-full ${getStatusDot(activeCase.caseStatus)}`} />
                  {activeCase.caseStatus}
                </span>
              </div>
              <p className="text-[12.5px] text-[#64748b] mt-1 tabular-nums">
                {activeCase.subProductName} · {activeCase.txnId} · ₹{activeCase.amount.toLocaleString('en-IN')}
              </p>
            </div>

            {/* All 4 Statuses */}
            <div className="grid grid-cols-2 sm:grid-cols-4 rounded-[12px] bg-[#f0f4f8] divide-y sm:divide-y-0 sm:divide-x divide-[#e2e8f0] overflow-hidden text-[12.5px]">
              {[
                { key: 'npci', label: 'NPCI', value: activeCase.statuses.npci },
                { key: 'switch', label: 'Switch', value: activeCase.statuses.switch },
                { key: 'middleware', label: 'Middleware (MW)', value: activeCase.statuses.middleware },
                { key: 'wallet', label: 'Wallet', value: activeCase.statuses.wallet },
              ].map((leg) => {
                const isSwitchEditable = leg.key === 'switch' && needsSwitchUpdateSelection && !otpChallenge;
                const isMwEditable = leg.key === 'middleware' && needsMwUpdateSelection && !otpChallenge;
                const isEditable = isSwitchEditable || isMwEditable;
                const stagedValue = isSwitchEditable ? pendingSwitchStatus || leg.value : pendingMwStatus || leg.value;
                const targetValue = isSwitchEditable ? targetSwitchStatus : targetMwStatus;
                return (
                  <div key={leg.label} className="p-3">
                    <div className="text-[11px] text-[#64748b]">{leg.label}</div>
                    {isEditable ? (
                      <select
                        value={stagedValue}
                        onChange={(e) => {
                          if (isSwitchEditable) setPendingSwitchStatus(e.target.value);
                          else setPendingMwStatus(e.target.value);
                          setActionError('');
                        }}
                        aria-label={`${leg.label} Status`}
                        className={`mt-1 w-full rounded-[7px] bg-white border border-[#cbd5e1] px-2 py-1 text-[12px] font-semibold focus:border-[#119db0] focus:outline-none cursor-pointer ${getLegStatusClass(
                          stagedValue
                        )}`}
                      >
                        <option value={leg.value}>{leg.value}</option>
                        {leg.value !== targetValue && <option value={targetValue}>{targetValue}</option>}
                      </select>
                    ) : (
                      <div className={`font-semibold mt-1 ${getLegStatusClass(leg.value)}`}>
                        {leg.value}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Rule & Allowed Action */}
            <div className="rounded-[12px] border border-[#119db0]/30 bg-[#e6f7f8]/50 p-4 space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#0e8696] uppercase tracking-wider">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Allowed Action ({activeCase.ruleCode})</span>
              </div>
              <p className="text-[13.5px] font-semibold text-[#1b2a3e]">
                {activeCase.allowedAction}
              </p>
              <p className="text-[12px] text-[#475569]">{activeCase.ruleDescription}</p>
            </div>

            {/* Step-by-step Execution Tracker */}
            {activeCase.steps.length > 0 && (
              <div className="space-y-2">
                <p className="text-[12px] font-semibold text-[#1b2a3e]">Execution Steps</p>
                <div className="space-y-2">
                  {activeCase.steps.map((s, idx) => (
                    <div
                      key={s.step}
                      className="rounded-[10px] border border-[#e2e8f0] bg-white px-3.5 py-2.5 space-y-1.5 text-[12px]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-[#64748b] font-mono text-[11px]">{idx + 1}.</span>
                          <span className="font-medium text-[#1b2a3e]">{s.label}</span>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${getStepBadgeClass(s.status)}`}>
                          {formatStepLabel(s.status)}
                        </span>
                      </div>

                      {s.externalRef && (
                        <p className="text-[11px] text-[#047857] font-mono">Ref: {s.externalRef}</p>
                      )}
                      {s.error && (
                        <p className="text-[11.5px] text-[#ef4444]">{s.error}</p>
                      )}

                      {s.status === 'timeout_unknown' && (
                        <div className="pt-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleCheckOutcome(s.step)}
                            className="px-3 py-1 rounded-full bg-amber-50 hover:bg-amber-100 text-[#d97706] border border-amber-200 text-[11.5px] font-medium cursor-pointer disabled:opacity-50"
                          >
                            Check Outcome Before Retry
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Status Feedback */}
            {actionSuccess && (
              <div className="rounded-[10px] bg-[#10b981]/10 border border-[#10b981]/30 px-3.5 py-2.5 text-[12.5px] text-[#047857] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{actionSuccess}</span>
              </div>
            )}
            {actionError && (
              <div className="rounded-[10px] bg-red-50 border border-red-200 px-3.5 py-2.5 text-[12.5px] text-[#ef4444] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{actionError}</span>
              </div>
            )}

            {/* Action / OTP Form */}
            {canStartAction && !otpChallenge && (
              <div className="space-y-3 pt-1">
                {actionOptionLabel && (
                  <div className="space-y-1.5">
                    <label className="block text-[11.5px] font-medium text-[#475569]">
                      Action Option <span className="text-[#ef4444]">*</span>
                    </label>
                    <select
                      value={selectedActionOption}
                      onChange={(e) => {
                        setSelectedActionOption(e.target.value);
                        setActionError('');
                      }}
                      className="w-full px-3 py-2 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] text-[12.5px] font-medium text-[#1b2a3e] focus:outline-none cursor-pointer"
                    >
                      <option value="">Select action...</option>
                      <option value={actionOptionLabel}>{actionOptionLabel}</option>
                    </select>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="block text-[11.5px] font-medium text-[#475569]">
                    Comment / Ticket Reference <span className="text-[#ef4444]">*</span>
                  </label>
                  <textarea
                    rows={2}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Enter handling remark, URCS ticket ID, or adjustment reference..."
                    className="w-full px-3 py-2 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] text-[12.5px] text-[#1b2a3e] focus:outline-none resize-none"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    onClick={handleStartAction}
                    disabled={isBusy}
                    className="px-5 py-2 rounded-full bg-[#119db0] hover:bg-[#0e8696] text-white font-medium text-[12.5px] transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>{hasFailedStep ? 'Resume Action (Send OTP)' : 'Start Action (Send OTP)'}</span>
                  </button>
                </div>
              </div>
            )}

            {otpChallenge && (
              <form onSubmit={handleSubmitOtp} className="rounded-[12px] border border-[#119db0]/30 bg-[#f8fafc] p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[13px] font-semibold text-[#1b2a3e]">
                      Enter Server OTP
                    </p>
                    <p className="text-[11.5px] text-[#64748b] mt-0.5">
                      Sent to {otpChallenge.maskedDestination} · Max {otpChallenge.maxAttempts} attempts · Expires in {Math.floor(otpChallenge.expiresInSeconds / 60)} min
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOtpChallenge(null)}
                    className="text-[11.5px] text-[#64748b] hover:text-[#1b2a3e] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>

                {otpChallenge.devOtpHint && (
                  <div className="px-3 py-1.5 rounded-[8px] bg-[#e6f7f8] text-[11.5px] flex items-center justify-between">
                    <span className="text-[#0e8696] font-medium">Dev OTP (non-production only)</span>
                    <span className="font-mono font-semibold tracking-[0.2em] text-[#1b2a3e]">
                      {otpChallenge.devOtpHint}
                    </span>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="6-digit OTP"
                    className="flex-1 px-3 py-2 font-mono text-[16px] tracking-[0.3em] text-center rounded-[9px] bg-white border border-[#cbd5e1] focus:border-[#119db0] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={otpCode.length !== 6 || isBusy}
                    className="px-5 py-2 rounded-[9px] bg-[#119db0] hover:bg-[#0e8696] text-white text-[12.5px] font-medium cursor-pointer disabled:opacity-45"
                  >
                    {isBusy ? 'Verifying...' : 'Verify & Execute'}
                  </button>
                </div>

                {otpError && <p className="text-[12px] text-[#ef4444] font-medium">{otpError}</p>}

                <div className="flex items-center justify-between text-[11.5px]">
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={resendCooldown > 0}
                    className="text-[#119db0] font-medium hover:underline disabled:text-[#64748b] cursor-pointer disabled:cursor-not-allowed"
                  >
                    {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend OTP'}
                  </button>
                  <span className="text-[#64748b] font-mono">{otpChallenge.challengeId}</span>
                </div>
              </form>
            )}

            {/* Case Audit Log (Masked) */}
            <div className="space-y-2 pt-2 border-t border-[#e2e8f0]">
              <p className="text-[12px] font-semibold text-[#1b2a3e]">
                Masked Audit Log ({caseAuditLogs.length})
              </p>
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {caseAuditLogs.length === 0 ? (
                  <p className="text-[12px] text-[#64748b]">No actions logged yet for this case.</p>
                ) : (
                  caseAuditLogs.map((log) => (
                    <div key={log.id} className="rounded-[9px] bg-[#f0f4f8] px-3 py-2 text-[11.5px] space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-medium text-[#1b2a3e]">{log.action}</span>
                        <span className="text-[#64748b] tabular-nums">
                          {new Date(log.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                      <p className="text-[#475569]">
                        {log.user} ({log.userRole}) · {log.outcome}
                      </p>
                      {log.error && <p className="text-[#ef4444]">{log.error}</p>}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Rule Matrix Sheet */}
      {showRulesModal && (
        <div
          className="fixed inset-0 bg-[#1b2a3e]/50 backdrop-blur-xs flex items-center justify-center p-4 z-50"
          onClick={() => setShowRulesModal(false)}
        >
          <div
            className="hig-sheet max-w-4xl w-full p-6 relative space-y-4 max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setShowRulesModal(false)}
              className="absolute top-4 right-4 text-[#64748b] hover:text-[#1b2a3e] w-7 h-7 rounded-full hover:bg-[#f0f4f8] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <h3 className="text-[17px] font-semibold text-[#1b2a3e]">
              Exception Rule Matrix (Single Source of Truth)
            </h3>
            <div className="overflow-x-auto rounded-[12px] border border-[#e2e8f0]">
              <table className="w-full text-left border-collapse text-[12px]">
                <thead>
                  <tr className="bg-[#1b2a3e] text-white text-[11.5px] font-semibold">
                    <th className="py-2.5 px-3">NPCI</th>
                    <th className="py-2.5 px-3">Switch</th>
                    <th className="py-2.5 px-3">MW</th>
                    <th className="py-2.5 px-3">Wallet</th>
                    <th className="py-2.5 px-3">Code</th>
                    <th className="py-2.5 px-3">Case Status</th>
                    <th className="py-2.5 px-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2e8f0]">
                  {EXCEPTION_RULE_MATRIX.map((r) => (
                    <tr key={r.id} className="hover:bg-[#f0f4f8]/60">
                      <td className={`py-2 px-3 font-medium ${getLegStatusClass(r.npci)}`}>{r.npci}</td>
                      <td className={`py-2 px-3 font-medium ${getLegStatusClass(r.switch)}`}>{r.switch}</td>
                      <td className={`py-2 px-3 font-medium ${getLegStatusClass(r.middleware)}`}>{r.middleware}</td>
                      <td className={`py-2 px-3 font-medium ${getLegStatusClass(r.wallet)}`}>{r.wallet}</td>
                      <td className="py-2 px-3 font-mono font-medium">{r.code}</td>
                      <td className="py-2 px-3 whitespace-nowrap">{r.caseStatus}</td>
                      <td className="py-2 px-3 text-[#475569]">{r.actionLabel}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
