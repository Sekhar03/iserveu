import {
  AppUser,
  ExceptionCase,
  ExceptionCasePriority,
  ExceptionCaseStatus,
  ReconJob,
  ReconRecord,
} from '../types';

export interface ExceptionRuleDefinition {
  npci: string;
  switch: string;
  middleware: string;
  wallet: string;
  code: string;
  defaultStatus: ExceptionCaseStatus;
  action: string;
  resolutionHint: string;
}

export const EXCEPTION_RULES: ExceptionRuleDefinition[] = [
  {
    npci: 'Success',
    switch: 'Success',
    middleware: 'Success',
    wallet: 'Success',
    code: 'MATCHED',
    defaultStatus: 'Closed',
    action: 'No Action',
    resolutionHint: 'All 4 legs aligned — eligible to mark Closed.',
  },
  {
    npci: 'Success',
    switch: 'Success',
    middleware: 'Inprogress',
    wallet: 'N/A',
    code: 'CREDIT_ADJ',
    defaultStatus: 'Credit Adj Pending',
    action: 'Set Middleware Status to Success & Raise Credit Adjustment',
    resolutionHint: 'Step 1: Set Middleware Status to Success. Step 2: Set Case Status to Credit Adj Raised (executes 2 APIs after OTP).',
  },
  {
    npci: 'Success',
    switch: 'Success',
    middleware: 'Inprogress',
    wallet: 'Success',
    code: 'MW_SYNC',
    defaultStatus: 'MW Update Pending',
    action: 'Update the middleware status to success',
    resolutionHint: 'Set Middleware status to Success to align with NPCI/Switch/Wallet.',
  },
  {
    npci: 'Success',
    switch: 'Success',
    middleware: 'Success',
    wallet: 'N/A',
    code: 'WALLET_SYNC',
    defaultStatus: 'Wallet Pending',
    action: 'Process wallet operation to success',
    resolutionHint: 'Trigger wallet posting after Switch & Middleware verification.',
  },
  {
    npci: 'Pending',
    switch: 'Pending',
    middleware: 'Inprogress',
    wallet: 'N/A',
    code: 'URCS_RET',
    defaultStatus: 'RET Pending',
    action: 'Raise RET in URCS portal',
    resolutionHint: 'Update Switch/Middleware post bank confirmation or raise RET.',
  },
  {
    npci: 'Success',
    switch: 'Failed',
    middleware: 'Failed',
    wallet: 'N/A',
    code: 'URCS_RET',
    defaultStatus: 'RET Pending',
    action: 'Raise RET in URCS portal',
    resolutionHint: 'Update Switch & Middleware once reconciled or raise RET in URCS.',
  },
  {
    npci: 'Pending',
    switch: 'Success',
    middleware: 'Success',
    wallet: 'Success',
    code: 'URCS_TCC',
    defaultStatus: 'TCC Pending',
    action: 'Raise TCC in URCS portal',
    resolutionHint: 'Raise TCC in URCS portal to settle pending NPCI leg.',
  },
  {
    npci: 'Success',
    switch: 'Pending',
    middleware: 'Success',
    wallet: 'Success',
    code: 'RECHECK_ONLY',
    defaultStatus: 'Recheck Pending',
    action: 'No Action',
    resolutionHint: 'Verify Switch leg completion before closing case.',
  },
];

export const LEG_STATUS_OPTIONS = ['Success', 'Pending', 'Inprogress', 'Failed', 'N/A'] as const;

export function getStatusForExceptionCode(code: string): ExceptionCaseStatus {
  switch (code) {
    case 'MATCHED':
      return 'Closed';
    case 'MW_SYNC':
      return 'MW Update Pending';
    case 'CREDIT_ADJ':
      return 'Credit Adj Pending';
    case 'WALLET_SYNC':
      return 'Wallet Pending';
    case 'URCS_RET':
      return 'RET Pending';
    case 'URCS_TCC':
      return 'TCC Pending';
    case 'RECHECK_ONLY':
      return 'Recheck Pending';
    default:
      return 'Manual Review';
  }
}

export function getAllowedStatusesForCode(code: string): ExceptionCaseStatus[] {
  switch (code) {
    case 'URCS_RET':
      return ['RET Pending', 'RET Raised', 'Closed'];
    case 'URCS_TCC':
      return ['TCC Pending', 'TCC Raised', 'Closed'];
    case 'CREDIT_ADJ':
      return ['Credit Adj Pending', 'Credit Adj Raised', 'Closed'];
    case 'MW_SYNC':
      return ['MW Update Pending', 'MW Updated', 'Closed'];
    case 'WALLET_SYNC':
      return ['Wallet Pending', 'Wallet Updated'];
    case 'RECHECK_ONLY':
      return ['Recheck Pending', 'Verified', 'Closed'];
    case 'MATCHED':
      return ['Closed'];
    default:
      return ['Manual Review', 'Action Completed', 'Closed'];
  }
}

export function getRaisedStatusForCode(code: string): ExceptionCaseStatus | null {
  switch (code) {
    case 'URCS_RET':
      return 'RET Raised';
    case 'URCS_TCC':
      return 'TCC Raised';
    case 'CREDIT_ADJ':
      return 'Credit Adj Raised';
    case 'MW_SYNC':
      return 'MW Updated';
    case 'WALLET_SYNC':
      return 'Wallet Updated';
    case 'RECHECK_ONLY':
      return 'Verified';
    case 'MANUAL_REVIEW':
      return 'Action Completed';
    default:
      return null;
  }
}

export function isCaseClosed(status: ExceptionCaseStatus): boolean {
  return status === 'Closed';
}

export function deriveExceptionCode(action?: string): string {
  const a = (action || '').toLowerCase();
  if (a.includes('credit adjustment')) return 'CREDIT_ADJ';
  if (a.includes('middleware status')) return 'MW_SYNC';
  if (a.includes('wallet operation')) return 'WALLET_SYNC';
  if (a.includes('ret in urcs')) return 'URCS_RET';
  if (a.includes('tcc in urcs')) return 'URCS_TCC';
  if (a.includes('no action')) return 'RECHECK_ONLY';
  return 'MANUAL_REVIEW';
}

export function evaluateExceptionRule(
  npciStatus: string,
  switchStatus: string,
  middlewareStatus: string,
  walletStatus: string
): { code: string; status: ExceptionCaseStatus; action: string; resolutionHint: string } {
  const norm = (s: string) => (s || '').trim().toLowerCase();
  const matched = EXCEPTION_RULES.find(
    (r) =>
      norm(r.npci) === norm(npciStatus) &&
      norm(r.switch) === norm(switchStatus) &&
      norm(r.middleware) === norm(middlewareStatus) &&
      norm(r.wallet) === norm(walletStatus)
  );
  if (matched) {
    return {
      code: matched.code,
      status: matched.defaultStatus,
      action: matched.action,
      resolutionHint: matched.resolutionHint,
    };
  }

  const n = norm(npciStatus);
  const sw = norm(switchStatus);
  const mw = norm(middlewareStatus);

  if (n === 'success' && sw === 'success' && mw === 'success') {
    return {
      code: 'MATCHED',
      status: 'Closed',
      action: 'No Action',
      resolutionHint: 'NPCI, Switch, and Middleware are now aligned — ready to close.',
    };
  }
  if (n === 'success' && sw === 'success' && mw !== 'success') {
    return {
      code: 'MW_SYNC',
      status: 'MW Update Pending',
      action: 'Update the middleware status to success',
      resolutionHint: 'Middleware leg differs from Switch/NPCI. Update Middleware to Success.',
    };
  }
  if (sw === 'failed' && mw === 'failed') {
    return {
      code: 'URCS_RET',
      status: 'RET Pending',
      action: 'Raise RET in URCS portal',
      resolutionHint: 'Both Switch and Middleware failed. Raise RET in URCS portal.',
    };
  }
  if (n === 'pending' && sw === 'success' && mw === 'success') {
    return {
      code: 'URCS_TCC',
      status: 'TCC Pending',
      action: 'Raise TCC in URCS portal',
      resolutionHint: 'Internal legs succeeded while NPCI is pending — raise TCC.',
    };
  }
  return {
    code: 'MANUAL_REVIEW',
    status: 'Manual Review',
    action: 'Manual leg reconciliation required',
    resolutionHint: 'Verify updated Switch/Middleware values before closing the case.',
  };
}

export function derivePriority(amount: number, code: string): ExceptionCasePriority {
  if (code === 'URCS_RET' && amount >= 3000) return 'Critical';
  if (amount >= 3000 || code === 'CREDIT_ADJ') return 'High';
  if (amount >= 1000 || code === 'URCS_RET' || code === 'URCS_TCC') return 'Medium';
  return 'Low';
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

export function buildCasesFromJob(
  job: ReconJob,
  _users?: AppUser[],
  options?: { maxPerJob?: number; seedOffset?: number }
): ExceptionCase[] {
  const maxPerJob = options?.maxPerJob ?? 12;
  const seedOffset = options?.seedOffset ?? 0;

  const records: ReconRecord[] = (job.mismatchedData || []).slice(0, maxPerJob);

  return records.map((rec, idx) => {
    const seq = seedOffset + idx + 1;
    const npci = rec.npciStatus || '—';
    const sw = rec.switchStatus || '—';
    const mw = rec.middlewareStatus || '—';
    const wl = rec.walletStatus || '—';
    const evaluated = evaluateExceptionRule(npci, sw, mw, wl);
    const code = evaluated.code || deriveExceptionCode(rec.actionToBeTaken || rec.discrepancyReason);
    const status: ExceptionCaseStatus = evaluated.status;
    const priority = derivePriority(rec.amount, code);
    const slaDays = priority === 'Critical' ? 1 : priority === 'High' ? 2 : priority === 'Medium' ? 3 : 5;
    const caseDate = job.date.replace(/-/g, '').slice(2);

    return {
      caseId: `CAS-${caseDate}-${String(seq).padStart(4, '0')}`,
      jobId: job.id,
      subProductName: job.subProductName,
      categoryName: job.categoryName,
      businessDate: job.date,
      cycle: job.cycle,
      txnId: rec.txnId,
      rrn: rec.rrn,
      agentId: rec.agentId,
      amount: rec.amount,
      channel: rec.channel,
      txnTimestamp: rec.timestamp,
      npciStatus: npci,
      switchStatus: sw,
      middlewareStatus: mw,
      walletStatus: wl,
      exceptionCode: code,
      recommendedAction: rec.actionToBeTaken || evaluated.action,
      status,
      priority,
      lastActionBy: 'System',
      slaDue: addDays(job.date, slaDays),
      updatedAt: rec.timestamp,
      notes: [
        {
          id: `NOTE-${seq}-1`,
          author: 'Recon Engine',
          role: 'System',
          timestamp: rec.timestamp,
          text: `Flagged from mismatch file of ${job.id}. Assigned status "${status}" (${code}).`,
        },
      ],
    };
  });
}

export function buildInitialCases(jobs: ReconJob[], users: AppUser[]): ExceptionCase[] {
  const cases: ExceptionCase[] = [];
  let offset = 0;
  jobs.forEach((job, jobIdx) => {
    const built = buildCasesFromJob(job, users, {
      maxPerJob: jobIdx < 4 ? 8 : 5,
      seedOffset: offset,
    });
    offset += built.length;
    cases.push(...built);
  });
  return cases;
}
