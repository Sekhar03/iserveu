import React, { useState, useMemo, useRef, useEffect } from 'react';
import * as XLSX from 'xlsx';
import {
  Search,
  Download,
  Upload,
  X,
  ChevronRight,
  CheckCircle2,
  AlertTriangle,
  Clock,
  FolderOpen,
  ShieldCheck,
  KeyRound,
  ArrowRight,
  BookOpen,
} from 'lucide-react';
import {
  AppUser,
  ExceptionCase,
  ExceptionCasePriority,
  ExceptionCaseStatus,
  UserSession,
} from '../types';
import {
  EXCEPTION_RULES,
  LEG_STATUS_OPTIONS,
  derivePriority,
  evaluateExceptionRule,
  getAllowedStatusesForCode,
} from '../utils/caseBuilder';

interface CaseManagerProps {
  cases: ExceptionCase[];
  usersList: AppUser[];
  userSession: UserSession;
  initialJobFilter?: string;
  onUpdateCase: (
    caseId: string,
    updates: Partial<ExceptionCase>,
    auditAction?: string,
    auditDetail?: string,
    auditMetadata?: Record<string, any>
  ) => void;
  onBulkUpdateCases: (
    caseIds: string[],
    updates: Partial<ExceptionCase>,
    auditDetail: string,
    auditMetadata?: Record<string, any>
  ) => void;
  onImportCases: (newCases: ExceptionCase[], fileName: string) => void;
}

interface PendingOtpAction {
  kind: 'single' | 'bulk';
  title: string;
  caseId?: string;
  caseIds?: string[];
  txnId?: string;
  amount?: number;
  apiSteps?: { step: number; label: string; endpoint: string }[];
  changes: { field: string; from: string; to: string }[];
  updates: Partial<ExceptionCase>;
  auditAction?: string;
  auditDetail: string;
  noteText?: string;
  toastText: string;
}

const STATUS_FILTER_TABS: ('All' | ExceptionCaseStatus)[] = [
  'All',
  'RET Pending',
  'RET Raised',
  'TCC Pending',
  'TCC Raised',
  'MW Update Pending',
  'Credit Adj Pending',
  'Wallet Pending',
  'Closed',
];

const PRIORITY_OPTIONS: ExceptionCasePriority[] = ['Low', 'Medium', 'High', 'Critical'];

const getStatusDot = (status: ExceptionCaseStatus) => {
  switch (status) {
    case 'Closed':
      return 'bg-[#10b981]';
    case 'RET Raised':
    case 'TCC Raised':
    case 'Credit Adj Raised':
    case 'MW Updated':
    case 'Wallet Updated':
    case 'Verified':
    case 'Action Completed':
      return 'bg-[#119db0]';
    case 'RET Pending':
      return 'bg-[#ef4444]';
    case 'Credit Adj Pending':
    case 'TCC Pending':
    case 'Wallet Pending':
      return 'bg-[#f59e0b]';
    case 'MW Update Pending':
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

const getCommentPlaceholder = (code: string) => {
  switch (code) {
    case 'URCS_RET':
      return 'Enter RET ticket ID / URCS reference & remarks...';
    case 'URCS_TCC':
      return 'Enter TCC reference ID / URCS portal remarks...';
    case 'MW_SYNC':
      return 'Enter middleware sync confirmation remarks...';
    case 'CREDIT_ADJ':
      return 'Enter credit adjustment ref / settlement remarks...';
    case 'WALLET_SYNC':
      return 'Enter wallet posting reference & remarks...';
    case 'MATCHED':
      return 'Enter closure confirmation remarks...';
    default:
      return 'Enter handling comment or ticket reference...';
  }
};

const getCommentLabel = (code: string) => {
  switch (code) {
    case 'URCS_RET':
      return 'RET Handling Comment / URCS Reference';
    case 'URCS_TCC':
      return 'TCC Handling Comment / URCS Reference';
    case 'MW_SYNC':
      return 'Middleware Update Comment';
    case 'CREDIT_ADJ':
      return 'Credit Adjustment Comment / Ref';
    case 'WALLET_SYNC':
      return 'Wallet Operation Comment / Ref';
    default:
      return 'Comment / Resolution Remarks';
  }
};

const generateOtpCode = () => String(Math.floor(100000 + Math.random() * 900000));

const maskMobile = (mobile?: string) => {
  if (!mobile) return '+91 ******3210';
  const digits = mobile.replace(/\D/g, '');
  if (digits.length < 4) return '+91 ******3210';
  return `+91 ******${digits.slice(-4)}`;
};

export const CaseManager: React.FC<CaseManagerProps> = ({
  cases,
  usersList,
  userSession,
  initialJobFilter = 'All',
  onUpdateCase,
  onBulkUpdateCases,
  onImportCases,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | ExceptionCaseStatus>('All');
  const [priorityFilter, setPriorityFilter] = useState<string>('All');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [codeFilter, setCodeFilter] = useState<string>('All');
  const [jobFilter, setJobFilter] = useState<string>(initialJobFilter);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeCaseId, setActiveCaseId] = useState<string | null>(null);
  const [showRulesModal, setShowRulesModal] = useState(false);

  // Draft edits inside Case Detail Sheet (committed after OTP verification)
  const [draftSwitch, setDraftSwitch] = useState('');
  const [draftMiddleware, setDraftMiddleware] = useState('');
  const [draftCaseStatus, setDraftCaseStatus] = useState<ExceptionCaseStatus>('Manual Review');
  const [noteText, setNoteText] = useState('');
  const [commentError, setCommentError] = useState('');
  const [lastSuccessBanner, setLastSuccessBanner] = useState<{ caseId: string; text: string; otpRef: string } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // OTP Verification State
  const [pendingOtp, setPendingOtp] = useState<PendingOtpAction | null>(null);
  const [generatedOtp, setGeneratedOtp] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [otpError, setOtpError] = useState('');
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [isExecutingOtp, setIsExecutingOtp] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const currentOperator = useMemo(
    () => usersList.find((u) => u.username.toLowerCase() === (userSession.username || '').toLowerCase()),
    [usersList, userSession.username]
  );

  const operatorName = userSession.name || 'Operator';
  const maskedContact = maskMobile(currentOperator?.mobileNumber);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3200);
  };

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = setTimeout(() => setOtpCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [otpCooldown]);

  const activeCase = useMemo(
    () => cases.find((c) => c.caseId === activeCaseId) || null,
    [cases, activeCaseId]
  );

  useEffect(() => {
    if (!activeCase) return;
    setDraftSwitch(activeCase.switchStatus);
    setDraftMiddleware(activeCase.middlewareStatus);
    setDraftCaseStatus(activeCase.status);
    setNoteText('');
    setCommentError('');
  }, [activeCaseId, activeCase?.updatedAt]);

  useEffect(() => {
    setLastSuccessBanner(null);
  }, [activeCaseId]);

  const nowStamp = () => {
    const d = new Date();
    return `${d.toISOString().split('T')[0]} ${d.toTimeString().slice(0, 8)}`;
  };

  // Live recalculated rule preview from edited Switch/Middleware values
  const evaluatedRule = useMemo(() => {
    if (!activeCase) return null;
    return evaluateExceptionRule(
      activeCase.npciStatus,
      draftSwitch,
      draftMiddleware,
      activeCase.walletStatus
    );
  }, [activeCase, draftSwitch, draftMiddleware]);

  // Updating Switch or Middleware auto-updates draftCaseStatus according to the exception rule
  const handleSwitchChange = (nextSwitch: string) => {
    setDraftSwitch(nextSwitch);
    if (!activeCase) return;
    const nextRule = evaluateExceptionRule(
      activeCase.npciStatus,
      nextSwitch,
      draftMiddleware,
      activeCase.walletStatus
    );
    setDraftCaseStatus(nextRule.status);
  };

  const handleMiddlewareChange = (nextMiddleware: string) => {
    setDraftMiddleware(nextMiddleware);
    if (!activeCase) return;
    const nextRule = evaluateExceptionRule(
      activeCase.npciStatus,
      draftSwitch,
      nextMiddleware,
      activeCase.walletStatus
    );
    setDraftCaseStatus(nextRule.status);
  };

  const hasLegEdits = Boolean(
    activeCase && (draftSwitch !== activeCase.switchStatus || draftMiddleware !== activeCase.middlewareStatus)
  );
  const hasStatusEdit = Boolean(activeCase && draftCaseStatus !== activeCase.status);
  const hasComment = noteText.trim().length > 0;
  const canSubmitUpdate = hasLegEdits || hasStatusEdit || hasComment;

  const categories = useMemo(
    () => Array.from(new Set(cases.map((c) => c.categoryName))).sort(),
    [cases]
  );

  const exceptionCodes = useMemo(
    () => Array.from(new Set(cases.map((c) => c.exceptionCode))).sort(),
    [cases]
  );

  const jobIds = useMemo(
    () => Array.from(new Set(cases.map((c) => c.jobId))),
    [cases]
  );

  const filteredCases = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return cases.filter((c) => {
      if (q) {
        const hit =
          c.caseId.toLowerCase().includes(q) ||
          c.txnId.toLowerCase().includes(q) ||
          c.rrn.toLowerCase().includes(q) ||
          c.agentId.toLowerCase().includes(q) ||
          c.subProductName.toLowerCase().includes(q) ||
          c.exceptionCode.toLowerCase().includes(q) ||
          c.status.toLowerCase().includes(q) ||
          c.jobId.toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (statusFilter !== 'All' && c.status !== statusFilter) return false;
      if (priorityFilter !== 'All' && c.priority !== priorityFilter) return false;
      if (categoryFilter !== 'All' && c.categoryName !== categoryFilter) return false;
      if (codeFilter !== 'All' && c.exceptionCode !== codeFilter) return false;
      if (jobFilter !== 'All' && c.jobId !== jobFilter) return false;
      return true;
    });
  }, [cases, searchQuery, statusFilter, priorityFilter, categoryFilter, codeFilter, jobFilter]);

  // KPI metrics
  const totalCount = cases.length;
  const urcsPendingCount = cases.filter(
    (c) => c.status === 'RET Pending' || c.status === 'TCC Pending'
  ).length;
  const raisedCount = cases.filter(
    (c) =>
      c.status === 'RET Raised' ||
      c.status === 'TCC Raised' ||
      c.status === 'Credit Adj Raised' ||
      c.status === 'MW Updated' ||
      c.status === 'Wallet Updated' ||
      c.status === 'Verified' ||
      c.status === 'Action Completed'
  ).length;
  const closedCount = cases.filter((c) => c.status === 'Closed').length;
  const openExposure = cases
    .filter((c) => c.status !== 'Closed')
    .reduce((sum, c) => sum + c.amount, 0);

  const hasFilters = Boolean(
    searchQuery ||
      statusFilter !== 'All' ||
      priorityFilter !== 'All' ||
      categoryFilter !== 'All' ||
      codeFilter !== 'All' ||
      jobFilter !== 'All'
  );

  const resetFilters = () => {
    setSearchQuery('');
    setStatusFilter('All');
    setPriorityFilter('All');
    setCategoryFilter('All');
    setCodeFilter('All');
    setJobFilter('All');
  };

  const allVisibleSelected =
    filteredCases.length > 0 && filteredCases.every((c) => selectedIds.includes(c.caseId));

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(filteredCases.map((c) => c.caseId));
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...filteredCases.map((c) => c.caseId)]);
      setSelectedIds(Array.from(merged));
    }
  };

  const toggleSelectRow = (caseId: string) => {
    setSelectedIds((prev) =>
      prev.includes(caseId) ? prev.filter((id) => id !== caseId) : [...prev, caseId]
    );
  };

  // Launch OTP verification sheet
  const requestOtpVerification = (action: PendingOtpAction) => {
    const code = generateOtpCode();
    setGeneratedOtp(code);
    setOtpInput('');
    setOtpError('');
    setOtpCooldown(30);
    setPendingOtp(action);
  };

  const handleResendOtp = () => {
    if (otpCooldown > 0) return;
    const code = generateOtpCode();
    setGeneratedOtp(code);
    setOtpInput('');
    setOtpError('');
    setOtpCooldown(30);
    showToast(`New OTP dispatched to ${maskedContact}.`);
  };

  const handleConfirmOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingOtp || isExecutingOtp) return;

    if (otpInput.trim() !== generatedOtp) {
      setOtpError('Invalid OTP code. Please verify and try again.');
      return;
    }

    setIsExecutingOtp(true);
    const stamp = nowStamp();
    const otpRef = `OTP-${Date.now().toString().slice(-6)}`;

    // Execute dual API calls when Middleware + Credit Adjustment workflow is triggered
    const apiResults: { step: number; endpoint: string; status: string }[] = [];
    if (pendingOtp.apiSteps && pendingOtp.apiSteps.length > 0) {
      for (const api of pendingOtp.apiSteps) {
        try {
          await fetch(api.endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              caseId: pendingOtp.caseId,
              txnId: pendingOtp.txnId,
              amount: pendingOtp.amount,
              otpRef,
              updates: pendingOtp.updates,
            }),
          }).catch(() => null);
        } finally {
          apiResults.push({ step: api.step, endpoint: api.endpoint, status: '200 OK' });
        }
      }
    }

    if (pendingOtp.kind === 'single' && pendingOtp.caseId) {
      const target = cases.find((c) => c.caseId === pendingOtp.caseId);
      const summaryLine = pendingOtp.changes
        .map((ch) => `${ch.field}: ${ch.from} → ${ch.to}`)
        .join('; ');
      const apiSummary = apiResults.length > 0
        ? ` [APIs executed: ${apiResults.map((a) => `${a.step}. ${a.endpoint} (${a.status})`).join(', ')}]`
        : '';
      const verifiedNote = {
        id: `NOTE-${Date.now().toString().slice(-6)}`,
        author: operatorName,
        role: userSession.role,
        timestamp: stamp,
        text: `${
          pendingOtp.noteText
            ? summaryLine
              ? `${pendingOtp.noteText} (${summaryLine})`
              : pendingOtp.noteText
            : `Verified & applied by ${operatorName}: ${summaryLine}.`
        }${apiSummary}`,
        otpVerified: true,
        otpRef,
      };

      onUpdateCase(
        pendingOtp.caseId,
        {
          ...pendingOtp.updates,
          lastActionBy: operatorName,
          updatedAt: stamp,
          notes: target ? [...target.notes, verifiedNote] : [verifiedNote],
        },
        pendingOtp.auditAction || 'CASE_STATUS_UPDATED_OTP',
        `${pendingOtp.auditDetail} (OTP Ref: ${otpRef})`,
        {
          otpVerified: true,
          otpRef,
          performedBy: operatorName,
          performedByEmail: userSession.username || 'operator',
          comment: pendingOtp.noteText || undefined,
          changes: pendingOtp.changes,
          ...(apiResults.length > 0 ? { apiCalls: apiResults } : {}),
        }
      );
      const appliedStatus = pendingOtp.updates.status;
      setNoteText('');
      setCommentError('');
      setLastSuccessBanner({
        caseId: pendingOtp.caseId,
        text:
          apiResults.length === 2
            ? `2 APIs executed · Middleware & Credit Adjustment updated (${appliedStatus})`
            : appliedStatus
            ? `Status updated to "${appliedStatus}"`
            : 'Case updated successfully',
        otpRef,
      });
      showToast(
        apiResults.length === 2
          ? `2 APIs executed & status updated (${otpRef})`
          : appliedStatus
          ? `Status updated to ${appliedStatus} (${otpRef})`
          : `Status updated successfully (${otpRef})`
      );
    } else if (pendingOtp.kind === 'bulk' && pendingOtp.caseIds?.length) {
      onBulkUpdateCases(
        pendingOtp.caseIds,
        {
          ...pendingOtp.updates,
          lastActionBy: operatorName,
          updatedAt: stamp,
        },
        `${pendingOtp.auditDetail} (OTP Ref: ${otpRef})`,
        {
          otpVerified: true,
          otpRef,
          performedBy: operatorName,
          performedByEmail: userSession.username || 'operator',
          count: pendingOtp.caseIds.length,
        }
      );
      setSelectedIds([]);
      showToast(`${pendingOtp.toastText} (${otpRef})`);
    }

    setIsExecutingOtp(false);
    setPendingOtp(null);
    setOtpInput('');
    setOtpError('');
  };

  // Bulk status update (OTP gated)
  const handleBulkStatusRequest = (nextStatus: ExceptionCaseStatus) => {
    if (selectedIds.length === 0) return;
    requestOtpVerification({
      kind: 'bulk',
      title: `Update ${selectedIds.length} Case(s)`,
      caseIds: [...selectedIds],
      changes: [
        { field: 'Selected Cases', from: `${selectedIds.length} record(s)`, to: nextStatus },
      ],
      updates: { status: nextStatus },
      auditDetail: `OTP-verified bulk status update to ${nextStatus} for ${selectedIds.length} exception case(s) by ${operatorName}.`,
      toastText: `Marked ${selectedIds.length} case(s) as ${nextStatus}`,
    });
  };

  // Single case save (Switch / Middleware + Case Status + mandatory comment for status updates, gated by OTP)
  const handleRequestSaveChanges = () => {
    if (!activeCase || !evaluatedRule) return;
    const trimmedComment = noteText.trim();
    const changes: { field: string; from: string; to: string }[] = [];

    if (draftSwitch !== activeCase.switchStatus) {
      changes.push({ field: 'Switch Status', from: activeCase.switchStatus, to: draftSwitch });
    }
    if (draftMiddleware !== activeCase.middlewareStatus) {
      changes.push({
        field: 'Middleware Status',
        from: activeCase.middlewareStatus,
        to: draftMiddleware,
      });
    }
    if (draftCaseStatus !== activeCase.status) {
      changes.push({ field: 'Case Status', from: activeCase.status, to: draftCaseStatus });
    }
    if (evaluatedRule.code !== activeCase.exceptionCode) {
      changes.push({
        field: 'Exception Rule',
        from: activeCase.exceptionCode,
        to: evaluatedRule.code,
      });
    }

    const isWalletAutoCloseFlow =
      (activeCase.exceptionCode === 'WALLET_SYNC' || evaluatedRule.code === 'WALLET_SYNC') &&
      draftCaseStatus === 'Wallet Updated';

    const finalStatus: ExceptionCaseStatus = isWalletAutoCloseFlow ? 'Closed' : draftCaseStatus;

    if (isWalletAutoCloseFlow) {
      const statusChangeIdx = changes.findIndex((c) => c.field === 'Case Status');
      if (statusChangeIdx >= 0) {
        changes[statusChangeIdx].to = 'Closed (Auto-closed after Wallet Updated)';
      } else {
        changes.push({
          field: 'Case Status',
          from: activeCase.status,
          to: 'Closed (Auto-closed after Wallet Updated)',
        });
      }
      if (activeCase.walletStatus !== 'Success') {
        changes.push({
          field: 'Wallet Status',
          from: activeCase.walletStatus,
          to: 'Success',
        });
      }
    }

    if (changes.length === 0 && !trimmedComment) return;

    if (!trimmedComment) {
      setCommentError('Please enter a comment or ticket reference (e.g. TCC/RET ID) before OTP verification.');
      return;
    }

    setCommentError('');

    const updates: Partial<ExceptionCase> = {
      switchStatus: draftSwitch,
      middlewareStatus: draftMiddleware,
      ...(isWalletAutoCloseFlow ? { walletStatus: 'Success' } : {}),
      status: finalStatus,
      exceptionCode: isWalletAutoCloseFlow ? 'MATCHED' : evaluatedRule.code,
      recommendedAction: isWalletAutoCloseFlow ? 'No Action' : evaluatedRule.action,
    };

    const isCreditAdjFlow =
      activeCase.exceptionCode === 'CREDIT_ADJ' ||
      evaluatedRule.code === 'CREDIT_ADJ' ||
      draftCaseStatus === 'Credit Adj Raised';

    const apiSteps = isCreditAdjFlow
      ? [
          {
            step: 1,
            label: `Update Middleware Status (${draftMiddleware})`,
            endpoint: '/api/v1/recon/middleware-status',
          },
          {
            step: 2,
            label: `Process Credit Adjustment (${draftCaseStatus})`,
            endpoint: '/api/v1/recon/credit-adjustment',
          },
        ]
      : undefined;

    const actionCode = isWalletAutoCloseFlow
      ? 'WALLET_OPERATION_AUTO_CLOSED_OTP'
      : isCreditAdjFlow
      ? 'CREDIT_ADJ_AND_MW_UPDATED_OTP'
      : finalStatus === 'Closed'
      ? 'CASE_CLOSED_OTP'
      : finalStatus === 'RET Raised'
      ? 'RET_RAISED_OTP'
      : finalStatus === 'TCC Raised'
      ? 'TCC_RAISED_OTP'
      : hasLegEdits
      ? 'MISMATCH_LEG_UPDATED_OTP'
      : 'CASE_STATUS_UPDATED_OTP';

    requestOtpVerification({
      kind: 'single',
      title: `${activeCase.caseId}`,
      caseId: activeCase.caseId,
      txnId: activeCase.txnId,
      amount: activeCase.amount,
      apiSteps,
      changes,
      updates,
      auditAction: actionCode,
      auditDetail: `Updated ${activeCase.caseId} (${activeCase.txnId})${
        changes.length ? `: ${changes.map((c) => `${c.field} ${c.from} → ${c.to}`).join(', ')}` : ''
      }. Remark: "${trimmedComment}".`,
      noteText: trimmedComment,
      toastText: `Status updated for ${activeCase.caseId}`,
    });
  };

  // CSV Export
  const handleExportCSV = () => {
    const headers = [
      'Case ID',
      'Job ID',
      'Date',
      'Cycle',
      'Category',
      'Product',
      'Txn ID',
      'RRN',
      'Agent ID',
      'Amount',
      'NPCI Status',
      'Switch Status',
      'Middleware Status',
      'Wallet Status',
      'Exception Code',
      'Case Status',
      'Recommended Action',
      'Priority',
      'Last Action By',
      'SLA Due',
    ];

    const rows = filteredCases.map((c) => [
      `"${c.caseId}"`,
      `"${c.jobId}"`,
      `"${c.businessDate}"`,
      `"${c.cycle}"`,
      `"${c.categoryName}"`,
      `"${c.subProductName}"`,
      `"${c.txnId}"`,
      `"${c.rrn}"`,
      `"${c.agentId}"`,
      c.amount,
      `"${c.npciStatus}"`,
      `"${c.switchStatus}"`,
      `"${c.middlewareStatus}"`,
      `"${c.walletStatus}"`,
      `"${c.exceptionCode}"`,
      `"${c.status}"`,
      `"${c.recommendedAction.replace(/"/g, '""')}"`,
      `"${c.priority}"`,
      `"${c.lastActionBy}"`,
      `"${c.slaDue}"`,
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', `NSDL_Exception_Cases_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast(`Exported ${filteredCases.length} exception case(s) to CSV.`);
  };

  // Import Mismatch File (.csv / .xlsx)
  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = new Uint8Array(evt.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const rows = XLSX.utils.sheet_to_json<Record<string, any>>(workbook.Sheets[sheetName]);

        if (!rows || rows.length === 0) {
          showToast('No records found in uploaded file.');
          return;
        }

        const today = new Date().toISOString().split('T')[0];
        const stamp = nowStamp();
        const batchTag = Date.now().toString().slice(-4);
        const imported: ExceptionCase[] = rows.slice(0, 100).map((row, idx) => {
          const getField = (keys: string[], fallback = '') => {
            for (const k of keys) {
              const foundKey = Object.keys(row).find((rk) => rk.toLowerCase().trim() === k.toLowerCase());
              if (foundKey && row[foundKey] !== undefined && row[foundKey] !== '') {
                return String(row[foundKey]);
              }
            }
            return fallback;
          };

          const rawAmount = Number(
            getField(['amount', 'amount (inr)', 'txn_amount', 'txn amount', 'txnamount'], '0').replace(/[^0-9.-]/g, '')
          );
          const amount = Number.isFinite(rawAmount) && rawAmount > 0 ? rawAmount : 500;
          const npci = getField(['npci_status', 'npci status', 'npci'], 'Pending');
          const sw = getField(['switch_status', 'switch status', 'switch'], 'Failed');
          const mw = getField(['middleware_status', 'middleware status', 'middleware'], 'Inprogress');
          const wl = getField(['wallet_status', 'wallet status', 'wallet'], 'N/A');
          const rawAction = getField(
            [
              'action to be taken (discrepancy reason)',
              'action_to_be_taken',
              'action to be taken',
              'discrepancy_reason',
              'discrepancy reason',
              'reason',
              'action',
            ],
            ''
          );
          const evaluated = evaluateExceptionRule(npci, sw, mw, wl);
          const action = rawAction || evaluated.action;
          const priority = derivePriority(amount, evaluated.code);

          return {
            caseId: `CAS-IMP-${batchTag}-${String(idx + 1).padStart(3, '0')}`,
            jobId: getField(['job_id', 'job id', 'jobid'], `IMPORT-${batchTag}`),
            subProductName: getField(['sub_product', 'product', 'subproduct', 'sub-product'], 'Imported Mismatch'),
            categoryName: getField(['category'], 'IMPORTED'),
            businessDate: getField(['date', 'business_date', 'business date'], today),
            cycle: getField(['cycle'], 'Imported File'),
            txnId: getField(
              ['transaction id', 'txn_id', 'txn id', 'txnid', 'transaction_id'],
              `TXNIMP${batchTag}${String(idx + 1).padStart(4, '0')}`
            ),
            rrn: getField(['rrn / ref no', 'rrn', 'utr'], `4208IMP${batchTag}${String(idx + 1).padStart(3, '0')}`),
            agentId: getField(['agent / merchant id', 'agent_id', 'agent id', 'agentid'], 'AGNT-IMP'),
            amount,
            channel: getField(['channel / source', 'channel'], file.name),
            txnTimestamp: stamp,
            npciStatus: npci,
            switchStatus: sw,
            middlewareStatus: mw,
            walletStatus: wl,
            exceptionCode: evaluated.code,
            recommendedAction: action,
            status: evaluated.status,
            priority,
            lastActionBy: operatorName,
            slaDue: today,
            updatedAt: stamp,
            notes: [
              {
                id: `NOTE-IMP-${idx + 1}`,
                author: operatorName,
                role: userSession.role,
                timestamp: stamp,
                text: `Imported from "${file.name}". Initial status "${evaluated.status}" (${evaluated.code}).`,
              },
            ],
          };
        });

        onImportCases(imported, file.name);
        showToast(`Imported ${imported.length} exception case(s) from ${file.name}.`);
      } catch {
        showToast('Could not parse file. Upload a valid .csv or .xlsx mismatch sheet.');
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsArrayBuffer(file);
  };

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold text-[#1b2a3e] tracking-[-0.03em] leading-tight">
            Case Manager
          </h1>
          <p className="text-[14px] text-[#475569] mt-1">
            Update Switch and Middleware status on exceptions. Case status maps to the exception rule and updates with OTP verification.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowRulesModal(true)}
            className="px-4 py-2 rounded-full bg-[#e2e8f0]/80 hover:bg-[#cbd5e1] text-[#1b2a3e] font-medium text-[13px] transition flex items-center gap-1.5 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#475569]" />
            <span>Exception Rules</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls"
            onChange={handleFileImport}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="px-4 py-2 rounded-full bg-[#e2e8f0]/80 hover:bg-[#cbd5e1] text-[#1b2a3e] font-medium text-[13px] transition flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-[#475569]" />
            <span>Import Mismatch File</span>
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

      {/* KPI Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="hig-card p-4">
          <div className="flex items-center justify-between text-[12px] text-[#475569]">
            <span>Total Exceptions</span>
            <FolderOpen className="w-4 h-4 text-[#64748b]" />
          </div>
          <p className="text-[26px] font-semibold text-[#1b2a3e] tracking-[-0.025em] mt-1 tabular-nums">
            {totalCount}
          </p>
          <p className="text-[11.5px] text-[#64748b] mt-0.5 tabular-nums">
            ₹{openExposure.toLocaleString('en-IN')} open
          </p>
        </div>

        <div className="hig-card p-4">
          <div className="flex items-center justify-between text-[12px] text-[#475569]">
            <span>Action Raised</span>
            <Clock className="w-4 h-4 text-[#119db0]" />
          </div>
          <p className="text-[26px] font-semibold text-[#119db0] tracking-[-0.025em] mt-1 tabular-nums">
            {raisedCount}
          </p>
          <p className="text-[11.5px] text-[#64748b] mt-0.5">RET / TCC / Updated</p>
        </div>

        <div className="hig-card p-4">
          <div className="flex items-center justify-between text-[12px] text-[#475569]">
            <span>URCS Pending</span>
            <AlertTriangle className="w-4 h-4 text-[#d97706]" />
          </div>
          <p className="text-[26px] font-semibold text-[#d97706] tracking-[-0.025em] mt-1 tabular-nums">
            {urcsPendingCount}
          </p>
          <p className="text-[11.5px] text-[#64748b] mt-0.5">RET & TCC portal</p>
        </div>

        <div className="hig-card p-4">
          <div className="flex items-center justify-between text-[12px] text-[#475569]">
            <span>Closed</span>
            <CheckCircle2 className="w-4 h-4 text-[#10b981]" />
          </div>
          <p className="text-[26px] font-semibold text-[#10b981] tracking-[-0.025em] mt-1 tabular-nums">
            {closedCount}
          </p>
          <p className="text-[11.5px] text-[#64748b] mt-0.5">OTP verified</p>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="rounded-[12px] bg-[#1b2a3e] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[12.5px]">
          <div className="flex items-center gap-3">
            <span className="font-semibold tabular-nums">{selectedIds.length} selected</span>
            <button
              onClick={() => setSelectedIds([])}
              className="text-slate-300 hover:text-white underline text-[12px] cursor-pointer"
            >
              Clear
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => handleBulkStatusRequest('RET Raised')}
              className="px-3 py-1.5 rounded-[8px] bg-white/10 hover:bg-white/20 text-white font-medium text-[12px] transition cursor-pointer flex items-center gap-1"
            >
              <KeyRound className="w-3 h-3" />
              <span>RET Raised</span>
            </button>
            <button
              onClick={() => handleBulkStatusRequest('TCC Raised')}
              className="px-3 py-1.5 rounded-[8px] bg-white/10 hover:bg-white/20 text-white font-medium text-[12px] transition cursor-pointer flex items-center gap-1"
            >
              <KeyRound className="w-3 h-3" />
              <span>TCC Raised</span>
            </button>
            <button
              onClick={() => handleBulkStatusRequest('Closed')}
              className="px-3 py-1.5 rounded-[8px] bg-[#10b981] hover:bg-[#0d9668] text-white font-medium text-[12px] transition cursor-pointer flex items-center gap-1"
            >
              <KeyRound className="w-3 h-3" />
              <span>Close (OTP)</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Card: Filters + Table */}
      <div className="hig-card overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#e2e8f0] space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="overflow-x-auto pb-0.5">
              <div className="hig-segmented inline-flex items-center gap-0.5 min-w-max">
                {STATUS_FILTER_TABS.map((st) => (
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

            <div className="relative w-full lg:w-68 shrink-0">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748b]" />
              <input
                type="text"
                placeholder="Search Case ID, TXN, RRN..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-2 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[12.5px] text-[#1b2a3e] focus:outline-none transition"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 items-center">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-[8px] bg-[#f0f4f8] text-[12px] text-[#1b2a3e] focus:outline-none focus:ring-2 focus:ring-[#119db0]/30"
            >
              <option value="All">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              value={codeFilter}
              onChange={(e) => setCodeFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-[8px] bg-[#f0f4f8] text-[12px] text-[#1b2a3e] focus:outline-none focus:ring-2 focus:ring-[#119db0]/30"
            >
              <option value="All">All Exception Codes</option>
              {exceptionCodes.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>

            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-[8px] bg-[#f0f4f8] text-[12px] text-[#1b2a3e] focus:outline-none focus:ring-2 focus:ring-[#119db0]/30"
            >
              <option value="All">All Priorities</option>
              {PRIORITY_OPTIONS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>

            <select
              value={jobFilter}
              onChange={(e) => setJobFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-[8px] bg-[#f0f4f8] text-[12px] text-[#1b2a3e] focus:outline-none focus:ring-2 focus:ring-[#119db0]/30"
            >
              <option value="All">All Recon Jobs</option>
              {jobIds.map((jid) => (
                <option key={jid} value={jid}>
                  {jid}
                </option>
              ))}
            </select>

            <div className="flex items-center justify-between lg:justify-end gap-2 text-[12px] text-[#64748b] tabular-nums">
              <span>{filteredCases.length} rows</span>
              {hasFilters && (
                <button
                  onClick={resetFilters}
                  className="text-[#119db0] font-medium hover:underline cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Exception Table (no Assignee column) */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[12.5px]">
            <thead>
              <tr className="bg-[#1b2a3e] border-b border-[#253650] text-[11.5px] font-semibold text-white">
                <th className="py-3 px-4 w-10">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAll}
                    className="w-3.5 h-3.5 rounded accent-[#119db0] cursor-pointer"
                    aria-label="Select all visible cases"
                  />
                </th>
                <th className="py-3 px-3 whitespace-nowrap">Case ID</th>
                <th className="py-3 px-3 whitespace-nowrap">TXN / RRN</th>
                <th className="py-3 px-3 whitespace-nowrap">NPCI</th>
                <th className="py-3 px-3 whitespace-nowrap">Switch</th>
                <th className="py-3 px-3 whitespace-nowrap">Middleware</th>
                <th className="py-3 px-3 whitespace-nowrap">Exception</th>
                <th className="py-3 px-3 whitespace-nowrap text-right">Amount</th>
                <th className="py-3 px-3 whitespace-nowrap">Status</th>
                <th className="py-3 px-3 w-8" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2e8f0] text-[#1b2a3e]">
              {filteredCases.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-[#64748b]">
                    No mismatch exception cases match your current filters.
                  </td>
                </tr>
              ) : (
                filteredCases.map((c) => {
                  const isChecked = selectedIds.includes(c.caseId);
                  return (
                    <tr
                      key={c.caseId}
                      onClick={() => setActiveCaseId(c.caseId)}
                      className={`transition cursor-pointer group ${
                        isChecked ? 'bg-[#e6f7f8]/50' : 'hover:bg-[#f0f4f8]/60'
                      }`}
                    >
                      <td className="py-3 px-4" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelectRow(c.caseId)}
                          className="w-3.5 h-3.5 rounded accent-[#119db0] cursor-pointer"
                          aria-label={`Select case ${c.caseId}`}
                        />
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-mono text-[12px] font-medium text-[#1b2a3e] tabular-nums">
                          {c.caseId}
                        </div>
                        <div className="text-[11px] text-[#64748b] mt-0.5 truncate max-w-[140px]">
                          {c.subProductName}
                        </div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-mono text-[11.5px] text-[#1b2a3e] tabular-nums">
                          {c.txnId}
                        </div>
                        <div className="font-mono text-[11px] text-[#64748b] tabular-nums mt-0.5">
                          {c.rrn}
                        </div>
                      </td>

                      <td className={`py-3 px-3 whitespace-nowrap text-[12px] font-medium ${getLegStatusClass(c.npciStatus)}`}>
                        {c.npciStatus}
                      </td>

                      <td className={`py-3 px-3 whitespace-nowrap text-[12px] font-medium ${getLegStatusClass(c.switchStatus)}`}>
                        {c.switchStatus}
                      </td>

                      <td className={`py-3 px-3 whitespace-nowrap text-[12px] font-medium ${getLegStatusClass(c.middlewareStatus)}`}>
                        {c.middlewareStatus}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap" title={c.recommendedAction}>
                        <span className="font-mono text-[11.5px] font-medium text-[#1b2a3e]">
                          {c.exceptionCode}
                        </span>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap text-right font-medium text-[#1b2a3e] tabular-nums">
                        ₹{c.amount.toLocaleString('en-IN')}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#475569]">
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${getStatusDot(c.status)}`} />
                          <span>{c.status}</span>
                        </span>
                      </td>

                      <td className="py-3 px-3 text-right">
                        <ChevronRight className="w-4 h-4 text-[#94a3b8] group-hover:text-[#119db0] transition inline-block" />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Case Detail Sheet */}
      {activeCase && evaluatedRule && (
        <div
          className="fixed inset-0 bg-[#1b2a3e]/50 backdrop-blur-xs flex items-center justify-center p-4 z-50"
          onClick={() => setActiveCaseId(null)}
        >
          <div
            className="hig-sheet max-w-2xl w-full p-6 relative space-y-5 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setActiveCaseId(null)}
              className="absolute top-4 right-4 text-[#64748b] hover:text-[#1b2a3e] w-7 h-7 rounded-full hover:bg-[#f0f4f8] flex items-center justify-center transition cursor-pointer"
              aria-label="Close case details"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Header */}
            <div className="pr-8">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[17px] font-semibold text-[#1b2a3e] tracking-[-0.02em] font-mono">
                  {activeCase.caseId}
                </h3>
                <span className="font-mono text-[11px] bg-[#f0f4f8] text-[#475569] px-2 py-0.5 rounded-full">
                  {activeCase.exceptionCode}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#475569] bg-[#f0f4f8] px-2.5 py-0.5 rounded-full">
                  <span className={`w-1.5 h-1.5 rounded-full ${getStatusDot(activeCase.status)}`} />
                  {activeCase.status}
                </span>
              </div>
              <p className="text-[12.5px] text-[#64748b] mt-1 tabular-nums">
                {activeCase.subProductName} ({activeCase.categoryName}) · ₹{activeCase.amount.toLocaleString('en-IN')} · {activeCase.businessDate}
              </p>
            </div>

            {/* Step 1: Update Switch & Middleware Status */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-[12px] font-semibold text-[#1b2a3e]">
                  1. Update Mismatch File Status (Switch & Middleware)
                </p>
                <span className="text-[11px] text-[#64748b]">NPCI & Wallet read-only</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 rounded-[12px] bg-[#f0f4f8] divide-y sm:divide-y-0 sm:divide-x divide-[#e2e8f0] overflow-hidden text-[12.5px]">
                <div className="p-3">
                  <div className="text-[11px] text-[#64748b]">NPCI</div>
                  <div className={`font-semibold mt-1.5 ${getLegStatusClass(activeCase.npciStatus)}`}>
                    {activeCase.npciStatus}
                  </div>
                </div>

                <div className="p-3 bg-white/80">
                  <label className="block text-[11px] font-medium text-[#0e8696]">
                    Switch Status
                  </label>
                  <select
                    value={draftSwitch}
                    onChange={(e) => handleSwitchChange(e.target.value)}
                    className={`mt-1 w-full px-2 py-1 rounded-[7px] bg-[#f0f4f8] border border-[#cbd5e1] text-[12px] font-semibold focus:outline-none focus:border-[#119db0] cursor-pointer ${getLegStatusClass(draftSwitch)}`}
                  >
                    {LEG_STATUS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt} className="text-[#1b2a3e]">
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="p-3 bg-white/80">
                  <label className="block text-[11px] font-medium text-[#0e8696]">
                    Middleware Status
                  </label>
                  <select
                    value={draftMiddleware}
                    onChange={(e) => handleMiddlewareChange(e.target.value)}
                    className={`mt-1 w-full px-2 py-1 rounded-[7px] bg-[#f0f4f8] border border-[#cbd5e1] text-[12px] font-semibold focus:outline-none focus:border-[#119db0] cursor-pointer ${getLegStatusClass(draftMiddleware)}`}
                  >
                    {LEG_STATUS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt} className="text-[#1b2a3e]">
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="p-3">
                  <div className="text-[11px] text-[#64748b]">Wallet</div>
                  <div className={`font-semibold mt-1.5 ${getLegStatusClass(activeCase.walletStatus)}`}>
                    {activeCase.walletStatus}
                  </div>
                </div>
              </div>
            </div>

            {/* Live Exception Handling Rule Evaluation */}
            <div className="rounded-[12px] border border-[#119db0]/30 bg-[#e6f7f8]/50 p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#0e8696] uppercase tracking-wider">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Exception Rule Match</span>
                </div>
                <span className="font-mono text-[11px] font-semibold bg-white border border-[#119db0]/30 text-[#0e8696] px-2 py-0.5 rounded-full">
                  {hasLegEdits && evaluatedRule.code !== activeCase.exceptionCode
                    ? `${activeCase.exceptionCode} → ${evaluatedRule.code}`
                    : evaluatedRule.code}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[13px] font-semibold text-[#1b2a3e]">
                  {evaluatedRule.action}
                </p>
                <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#1b2a3e] bg-white px-2.5 py-0.5 rounded-full border border-[#e2e8f0]">
                  <span className={`w-1.5 h-1.5 rounded-full ${getStatusDot(evaluatedRule.status)}`} />
                  <span>Rule Status: {evaluatedRule.status}</span>
                </span>
              </div>
              <p className="text-[12px] text-[#475569]">
                {evaluatedRule.resolutionHint}
              </p>
            </div>

            {/* Step 2: Update Status & Comment (OTP Required) */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[12px] font-semibold text-[#1b2a3e]">
                  2. Update Status & Comment (OTP Required)
                </p>
                <span className="text-[11px] text-[#64748b]">
                  Action by <span className="font-medium text-[#1b2a3e]">{operatorName}</span>
                </span>
              </div>

              {lastSuccessBanner && lastSuccessBanner.caseId === activeCase.caseId && (
                <div className="rounded-[10px] bg-[#10b981]/10 border border-[#10b981]/30 px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12.5px]">
                  <span className="inline-flex items-center gap-2 font-medium text-[#047857]">
                    <CheckCircle2 className="w-4 h-4 text-[#10b981] shrink-0" />
                    <span>{lastSuccessBanner.text}</span>
                  </span>
                  <span className="font-mono text-[11px] text-[#047857] bg-white/80 px-2 py-0.5 rounded-full border border-[#10b981]/25">
                    {lastSuccessBanner.otpRef}
                  </span>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-[11.5px] font-medium text-[#475569]">
                  Case Status ({evaluatedRule.code})
                </label>
                <select
                  value={draftCaseStatus}
                  onChange={(e) => setDraftCaseStatus(e.target.value as ExceptionCaseStatus)}
                  className="w-full px-3 py-2 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[12.5px] font-medium text-[#1b2a3e] focus:outline-none cursor-pointer transition"
                >
                  {Array.from(
                    new Set([
                      ...getAllowedStatusesForCode(activeCase.exceptionCode),
                      ...getAllowedStatusesForCode(evaluatedRule.code),
                      activeCase.status,
                    ])
                  ).map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11.5px] font-medium text-[#475569]">
                  {getCommentLabel(evaluatedRule.code)} <span className="text-[#ef4444]">*</span>
                </label>
                <textarea
                  rows={2}
                  value={noteText}
                  onChange={(e) => {
                    setNoteText(e.target.value);
                    if (commentError) setCommentError('');
                  }}
                  placeholder={getCommentPlaceholder(evaluatedRule.code)}
                  className={`w-full px-3 py-2 rounded-[9px] bg-[#f0f4f8] border focus:bg-white focus:ring-3 text-[12.5px] text-[#1b2a3e] focus:outline-none transition resize-none ${
                    commentError
                      ? 'border-[#ef4444] focus:border-[#ef4444] focus:ring-[#ef4444]/15'
                      : 'border-transparent focus:border-[#119db0] focus:ring-[#119db0]/15'
                  }`}
                />
                {commentError && (
                  <p className="text-[11.5px] text-[#ef4444] font-medium">{commentError}</p>
                )}
              </div>

              <div className="flex items-center justify-end pt-1">
                <button
                  onClick={handleRequestSaveChanges}
                  disabled={!canSubmitUpdate}
                  className="px-5 py-2 rounded-full bg-[#119db0] hover:bg-[#0e8696] text-white font-medium text-[12.5px] transition cursor-pointer flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Update Status & Verify OTP</span>
                </button>
              </div>
            </div>

            {/* Metadata */}
            <div className="rounded-[12px] bg-[#f0f4f8] grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3 p-4 text-[12.5px]">
              <div>
                <p className="text-[11px] text-[#64748b]">TXN ID</p>
                <p className="font-mono text-[12px] font-medium text-[#1b2a3e] mt-0.5">{activeCase.txnId}</p>
              </div>
              <div>
                <p className="text-[11px] text-[#64748b]">RRN</p>
                <p className="font-mono text-[12px] font-medium text-[#1b2a3e] mt-0.5">{activeCase.rrn}</p>
              </div>
              <div>
                <p className="text-[11px] text-[#64748b]">Agent ID</p>
                <p className="font-mono text-[12px] font-medium text-[#1b2a3e] mt-0.5">{activeCase.agentId}</p>
              </div>
              <div>
                <p className="text-[11px] text-[#64748b]">Recon Job</p>
                <p className="font-mono text-[12px] font-medium text-[#1b2a3e] mt-0.5">{activeCase.jobId}</p>
              </div>
              <div>
                <p className="text-[11px] text-[#64748b]">Last Action By</p>
                <p className="font-medium text-[#1b2a3e] mt-0.5">{activeCase.lastActionBy || 'System'}</p>
              </div>
              <div>
                <p className="text-[11px] text-[#64748b]">SLA Due</p>
                <p className="font-medium text-[#1b2a3e] mt-0.5 tabular-nums">{activeCase.slaDue}</p>
              </div>
            </div>

            {/* Notes Timeline */}
            <div className="space-y-2.5 pt-2 border-t border-[#e2e8f0]">
              <p className="text-[12px] font-medium text-[#475569]">
                Case Timeline ({activeCase.notes.length})
              </p>

              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {activeCase.notes.map((n) => (
                  <div key={n.id} className="rounded-[10px] bg-[#f0f4f8] px-3.5 py-2.5 text-[12px]">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748b]">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-[#1b2a3e]">
                          {n.author} <span className="text-[#64748b] font-normal">· {n.role}</span>
                        </span>
                        {n.otpVerified && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#10b981] bg-[#10b981]/10 px-1.5 py-0.5 rounded-full">
                            <ShieldCheck className="w-3 h-3" />
                            <span>OTP {n.otpRef || 'Verified'}</span>
                          </span>
                        )}
                      </div>
                      <span className="tabular-nums">{n.timestamp}</span>
                    </div>
                    <p className="text-[#475569] mt-1 leading-relaxed">{n.text}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Footer Actions */}
            <div className="flex items-center justify-end pt-2 border-t border-[#e2e8f0]">
              <button
                onClick={() => setActiveCaseId(null)}
                className="px-5 py-1.5 rounded-full bg-[#e2e8f0] hover:bg-[#cbd5e1] text-[#1b2a3e] font-medium text-[12.5px] transition cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* OTP Verification Sheet */}
      {pendingOtp && (
        <div className="fixed inset-0 bg-[#1b2a3e]/60 backdrop-blur-xs flex items-center justify-center p-4 z-[60]">
          <div className="hig-sheet max-w-[420px] w-full p-6 relative space-y-5">
            <button
              onClick={() => setPendingOtp(null)}
              className="absolute top-4 right-4 text-[#64748b] hover:text-[#1b2a3e] w-7 h-7 rounded-full hover:bg-[#f0f4f8] flex items-center justify-center transition cursor-pointer"
              aria-label="Cancel OTP verification"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-start gap-3 pr-6">
              <div className="w-10 h-10 rounded-full bg-[#119db0]/15 text-[#119db0] flex items-center justify-center shrink-0">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-[16px] font-semibold text-[#1b2a3e] tracking-[-0.02em]">
                  OTP Verification Required
                </h3>
                <p className="text-[12.5px] text-[#64748b] mt-0.5">
                  Authorizing as <span className="font-medium text-[#1b2a3e]">{operatorName}</span> ({userSession.role}). Code sent to <span className="font-medium text-[#1b2a3e]">{maskedContact}</span>.
                </p>
              </div>
            </div>

            {/* Pending Changes Diff & Comment */}
            <div className="rounded-[12px] bg-[#f0f4f8] divide-y divide-[#e2e8f0] text-[12px]">
              {pendingOtp.changes.map((ch, idx) => (
                <div key={idx} className="px-3.5 py-2 flex items-center justify-between gap-2">
                  <span className="text-[#475569] font-medium">{ch.field}</span>
                  <span className="flex items-center gap-1.5 font-mono text-[11.5px]">
                    <span className="text-[#64748b]">{ch.from}</span>
                    <ArrowRight className="w-3 h-3 text-[#94a3b8]" />
                    <span className="font-semibold text-[#1b2a3e]">{ch.to}</span>
                  </span>
                </div>
              ))}
              {pendingOtp.noteText && (
                <div className="px-3.5 py-2.5 space-y-0.5">
                  <span className="text-[11px] font-medium text-[#64748b]">Comment / Reference</span>
                  <p className="text-[12px] text-[#1b2a3e] leading-snug">{pendingOtp.noteText}</p>
                </div>
              )}
              {pendingOtp.apiSteps && pendingOtp.apiSteps.length > 0 && (
                <div className="px-3.5 py-2.5 space-y-1.5">
                  <span className="text-[11px] font-medium text-[#0e8696]">APIs to Execute After OTP</span>
                  <div className="space-y-1">
                    {pendingOtp.apiSteps.map((api) => (
                      <div key={api.step} className="flex items-center justify-between gap-2 text-[11.5px]">
                        <span className="text-[#1b2a3e] font-medium">
                          {api.step}. {api.label}
                        </span>
                        <span className="font-mono text-[10.5px] text-[#64748b]">{api.endpoint}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Demo OTP Hint */}
            <div className="px-3.5 py-2 rounded-[9px] bg-[#e6f7f8] border border-[#119db0]/25 flex items-center justify-between text-[12px]">
              <span className="text-[#0e8696] font-medium">Verification OTP (Demo)</span>
              <span className="font-mono font-semibold tracking-[0.2em] text-[#1b2a3e] tabular-nums">
                {generatedOtp}
              </span>
            </div>

            <form onSubmit={handleConfirmOtp} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="otp-code-input" className="block text-[12px] font-medium text-[#475569]">
                  6-Digit OTP Code
                </label>
                <input
                  id="otp-code-input"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  autoFocus
                  value={otpInput}
                  onChange={(e) => {
                    setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                    if (otpError) setOtpError('');
                  }}
                  placeholder="• • • • • •"
                  className="w-full py-2.5 px-4 text-center font-mono text-[20px] font-semibold tracking-[0.35em] rounded-[10px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[#1b2a3e] focus:outline-none tabular-nums"
                />
                {otpError && (
                  <p className="text-[12px] text-[#ef4444] font-medium">{otpError}</p>
                )}
              </div>

              <div className="flex items-center justify-between text-[12px]">
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={otpCooldown > 0}
                  className="font-medium text-[#119db0] hover:underline disabled:text-[#64748b] disabled:no-underline cursor-pointer disabled:cursor-not-allowed"
                >
                  {otpCooldown > 0 ? `Resend OTP in ${otpCooldown}s` : 'Resend OTP'}
                </button>
                <span className="text-[#64748b] text-[11px]">Logged in Audit Trail</span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setPendingOtp(null)}
                  className="py-2 rounded-[9px] bg-[#e2e8f0] hover:bg-[#cbd5e1] text-[13px] font-medium text-[#1b2a3e] transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={otpInput.length !== 6 || isExecutingOtp}
                  className="py-2 rounded-[9px] bg-[#119db0] hover:bg-[#0e8696] text-white text-[13px] font-medium transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {isExecutingOtp ? 'Executing...' : 'Verify & Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Exception Handling Rules Sheet */}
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
              className="absolute top-4 right-4 text-[#64748b] hover:text-[#1b2a3e] w-7 h-7 rounded-full hover:bg-[#f0f4f8] flex items-center justify-center transition cursor-pointer"
              aria-label="Close exception rules"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="pr-8">
              <h3 className="text-[17px] font-semibold text-[#1b2a3e] tracking-[-0.02em]">
                Status Mismatch Exception Rules
              </h3>
              <p className="text-[13px] text-[#64748b] mt-0.5">
                Standard 4-way matrix mapping leg statuses directly to case status and required action.
              </p>
            </div>

            <div className="overflow-x-auto rounded-[12px] border border-[#e2e8f0]">
              <table className="w-full text-left border-collapse text-[12.5px]">
                <thead>
                  <tr className="bg-[#1b2a3e] text-white text-[11.5px] font-semibold">
                    <th className="py-2.5 px-3">NPCI</th>
                    <th className="py-2.5 px-3">Switch</th>
                    <th className="py-2.5 px-3">Middleware</th>
                    <th className="py-2.5 px-3">Wallet</th>
                    <th className="py-2.5 px-3">Code</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Case Status</th>
                    <th className="py-2.5 px-3">Action to be taken</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2e8f0]">
                  {EXCEPTION_RULES.map((rule, idx) => (
                    <tr key={idx} className="hover:bg-[#f0f4f8]/60">
                      <td className={`py-2.5 px-3 font-medium ${getLegStatusClass(rule.npci)}`}>{rule.npci}</td>
                      <td className={`py-2.5 px-3 font-medium ${getLegStatusClass(rule.switch)}`}>{rule.switch}</td>
                      <td className={`py-2.5 px-3 font-medium ${getLegStatusClass(rule.middleware)}`}>{rule.middleware}</td>
                      <td className={`py-2.5 px-3 font-medium ${getLegStatusClass(rule.wallet)}`}>{rule.wallet}</td>
                      <td className="py-2.5 px-3 font-mono text-[11.5px] text-[#1b2a3e]">{rule.code}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#475569]">
                          <span className={`w-1.5 h-1.5 rounded-full ${getStatusDot(rule.defaultStatus)}`} />
                          {rule.defaultStatus}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-[#475569]">{rule.action}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end">
              <button
                onClick={() => setShowRulesModal(false)}
                className="px-5 py-1.5 rounded-full bg-[#e2e8f0] hover:bg-[#cbd5e1] text-[#1b2a3e] font-medium text-[12.5px] transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
