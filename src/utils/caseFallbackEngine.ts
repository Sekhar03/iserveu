import {
  ActionStepType,
  EXCEPTION_RULE_MATRIX,
  ExceptionRuleConfig,
  FourWayStatuses,
  resolveExceptionRule,
} from '../../shared/exceptionRules';
import type {
  CaseStepRecord,
  ExecuteActionResult,
  ReconcileStepResult,
  ServerAuditLog,
  ServerExceptionCase,
} from '../../server/caseService';
import type { UserSession } from '../types';

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 3;
const OTP_RESEND_COOLDOWN_SEC = 30;

interface SeedDef {
  caseId: string;
  jobId: string;
  subProductName: string;
  categoryName: string;
  businessDate: string;
  cycle: string;
  txnId: string;
  rrn: string;
  agentId: string;
  amount: number;
  channel: string;
  txnTimestamp: string;
  statuses: FourWayStatuses;
  slaDue: string;
}

const DEFAULT_SEEDS: SeedDef[] = [
  {
    caseId: 'CAS-260728-0001',
    jobId: 'RECON-20260728-001',
    subProductName: 'NSDL PA UPI',
    categoryName: 'UPI',
    businessDate: '2026-07-28',
    cycle: 'Cycle 1 (00:00 - 03:00 Window)',
    txnId: 'TXN2026072815548',
    rrn: '420826072815548',
    agentId: 'AGNT-1024',
    amount: 3500,
    channel: 'NPCI Clearing Node',
    txnTimestamp: '2026-07-28T09:10:00.000Z',
    statuses: { npci: 'Success', switch: 'Success', middleware: 'Inprogress', wallet: 'N/A' },
    slaDue: '2026-07-30',
  },
  {
    caseId: 'CAS-260728-0002',
    jobId: 'RECON-20260728-001',
    subProductName: 'NSDL AEPS',
    categoryName: 'AEPS',
    businessDate: '2026-07-28',
    cycle: 'Cycle 1 (00:00 - 03:00 Window)',
    txnId: 'TXN2026072815549',
    rrn: '420826072815549',
    agentId: 'AGNT-2048',
    amount: 1200,
    channel: 'GCP Switch / CBS',
    txnTimestamp: '2026-07-28T09:15:00.000Z',
    statuses: { npci: 'Success', switch: 'Success', middleware: 'Inprogress', wallet: 'Success' },
    slaDue: '2026-07-31',
  },
  {
    caseId: 'CAS-260728-0003',
    jobId: 'RECON-20260728-001',
    subProductName: 'NSDL AEPS',
    categoryName: 'AEPS',
    businessDate: '2026-07-28',
    cycle: 'Cycle 1 (00:00 - 03:00 Window)',
    txnId: 'TXN2026072815550',
    rrn: '420826072815550',
    agentId: 'AGNT-3096',
    amount: 750,
    channel: 'GCP Switch / CBS',
    txnTimestamp: '2026-07-28T09:20:00.000Z',
    statuses: { npci: 'Success', switch: 'Success', middleware: 'Success', wallet: 'N/A' },
    slaDue: '2026-08-01',
  },
  {
    caseId: 'CAS-260728-0004',
    jobId: 'RECON-20260728-001',
    subProductName: 'NSDL AEPS',
    categoryName: 'AEPS',
    businessDate: '2026-07-28',
    cycle: 'Cycle 1 (00:00 - 03:00 Window)',
    txnId: 'TXN2026072815551',
    rrn: '420826072815551',
    agentId: 'AGNT-4112',
    amount: 2000,
    channel: 'NPCI Clearing Node',
    txnTimestamp: '2026-07-28T09:25:00.000Z',
    statuses: { npci: 'Pending', switch: 'Pending', middleware: 'Inprogress', wallet: 'N/A' },
    slaDue: '2026-07-30',
  },
  {
    caseId: 'CAS-260728-0005',
    jobId: 'RECON-20260728-001',
    subProductName: 'NSDL AEPS',
    categoryName: 'AEPS',
    businessDate: '2026-07-28',
    cycle: 'Cycle 1 (00:00 - 03:00 Window)',
    txnId: 'TXN2026072815552',
    rrn: '420826072815552',
    agentId: 'AGNT-5020',
    amount: 5000,
    channel: 'SFTP Nodal Bank',
    txnTimestamp: '2026-07-28T09:30:00.000Z',
    statuses: { npci: 'Success', switch: 'Failed', middleware: 'Failed', wallet: 'N/A' },
    slaDue: '2026-07-29',
  },
  {
    caseId: 'CAS-260728-0006',
    jobId: 'RECON-20260728-001',
    subProductName: 'NSDL MATM',
    categoryName: 'MATM',
    businessDate: '2026-07-28',
    cycle: 'Cycle 1 (00:00 - 03:00 Window)',
    txnId: 'TXN2026072815553',
    rrn: '420826072815553',
    agentId: 'AGNT-6180',
    amount: 1500,
    channel: 'Partner Gateway',
    txnTimestamp: '2026-07-28T09:35:00.000Z',
    statuses: { npci: 'Pending', switch: 'Success', middleware: 'Success', wallet: 'Success' },
    slaDue: '2026-07-31',
  },
  {
    caseId: 'CAS-260728-0007',
    jobId: 'RECON-20260728-002',
    subProductName: 'Aadharpay',
    categoryName: 'AEPS',
    businessDate: '2026-07-28',
    cycle: 'Cycle 2 (03:00 - 06:00 Window)',
    txnId: 'TXN2026072815554',
    rrn: '420826072815554',
    agentId: 'AGNT-7220',
    amount: 4250,
    channel: 'NPCI Clearing Node',
    txnTimestamp: '2026-07-28T10:05:00.000Z',
    statuses: { npci: 'Success', switch: 'Success', middleware: 'Inprogress', wallet: 'N/A' },
    slaDue: '2026-07-30',
  },
  {
    caseId: 'CAS-260728-0008',
    jobId: 'RECON-20260728-002',
    subProductName: 'NSDL IMPS',
    categoryName: 'IMPS',
    businessDate: '2026-07-28',
    cycle: 'Cycle 2 (03:00 - 06:00 Window)',
    txnId: 'TXN2026072815555',
    rrn: '420826072815555',
    agentId: 'AGNT-8140',
    amount: 9500,
    channel: 'GCP Switch / CBS',
    txnTimestamp: '2026-07-28T10:12:00.000Z',
    statuses: { npci: 'Pending', switch: 'Pending', middleware: 'Inprogress', wallet: 'N/A' },
    slaDue: '2026-07-30',
  },
  {
    caseId: 'CAS-260728-0009',
    jobId: 'RECON-20260728-002',
    subProductName: 'NSDL PA UPI',
    categoryName: 'UPI',
    businessDate: '2026-07-28',
    cycle: 'Cycle 2 (03:00 - 06:00 Window)',
    txnId: 'TXN2026072815556',
    rrn: '420826072815556',
    agentId: 'AGNT-8390',
    amount: 640,
    channel: 'NPCI Clearing Node',
    txnTimestamp: '2026-07-28T10:18:00.000Z',
    statuses: { npci: 'Success', switch: 'Success', middleware: 'Inprogress', wallet: 'Success' },
    slaDue: '2026-07-31',
  },
  {
    caseId: 'CAS-260728-0010',
    jobId: 'RECON-20260728-002',
    subProductName: 'MATM 4-Way Txn Recon',
    categoryName: 'MATM',
    businessDate: '2026-07-28',
    cycle: 'Cycle 2 (03:00 - 06:00 Window)',
    txnId: 'TXN2026072815557',
    rrn: '420826072815557',
    agentId: 'AGNT-8615',
    amount: 3000,
    channel: 'Partner Gateway',
    txnTimestamp: '2026-07-28T10:24:00.000Z',
    statuses: { npci: 'Success', switch: 'Failed', middleware: 'Failed', wallet: 'N/A' },
    slaDue: '2026-07-29',
  },
  {
    caseId: 'CAS-260728-0011',
    jobId: 'RECON-20260728-003',
    subProductName: 'Bharat Connect BOU',
    categoryName: 'BBPS',
    businessDate: '2026-07-28',
    cycle: 'Cycle 3 (04:30 - 06:45 Window)',
    txnId: 'TXN2026072815558',
    rrn: '420826072815558',
    agentId: 'AGNT-9040',
    amount: 1890,
    channel: 'NPCI Clearing Node',
    txnTimestamp: '2026-07-28T10:30:00.000Z',
    statuses: { npci: 'Pending', switch: 'Success', middleware: 'Success', wallet: 'Success' },
    slaDue: '2026-07-31',
  },
  {
    caseId: 'CAS-260728-0012',
    jobId: 'RECON-20260728-003',
    subProductName: 'NSDL DMT',
    categoryName: 'DMT',
    businessDate: '2026-07-28',
    cycle: 'Cycle 3 (04:30 - 06:45 Window)',
    txnId: 'TXN2026072815559',
    rrn: '420826072815559',
    agentId: 'AGNT-9210',
    amount: 2750,
    channel: 'NSDL SFTP Node',
    txnTimestamp: '2026-07-28T10:42:00.000Z',
    statuses: { npci: 'Success', switch: 'Success', middleware: 'Success', wallet: 'N/A' },
    slaDue: '2026-08-01',
  },
  {
    caseId: 'CAS-260728-0013',
    jobId: 'RECON-20260728-003',
    subProductName: 'TA',
    categoryName: 'Prepaid Card',
    businessDate: '2026-07-28',
    cycle: 'Cycle 3 (04:30 - 06:45 Window)',
    txnId: 'TXN2026072815560',
    rrn: '420826072815560',
    agentId: 'AGNT-9450',
    amount: 1100,
    channel: 'GCP Bucket',
    txnTimestamp: '2026-07-28T10:55:00.000Z',
    statuses: { npci: 'Success', switch: 'Success', middleware: 'Success', wallet: 'Success' },
    slaDue: '2026-08-01',
  },
  {
    caseId: 'CAS-260728-0014',
    jobId: 'RECON-20260728-003',
    subProductName: 'TRANSCORP',
    categoryName: 'Prepaid Card',
    businessDate: '2026-07-28',
    cycle: 'Cycle 3 (04:30 - 06:45 Window)',
    txnId: 'TXN2026072815561',
    rrn: '420826072815561',
    agentId: 'AGNT-9680',
    amount: 5800,
    channel: 'GCP Bucket',
    txnTimestamp: '2026-07-28T11:08:00.000Z',
    statuses: { npci: 'Success', switch: 'Success', middleware: 'Success', wallet: 'Success' },
    slaDue: '2026-08-02',
  },
];

interface ChallengeRecord {
  challengeId: string;
  caseId: string;
  code: string;
  expiresAtMs: number;
  attemptsUsed: number;
  consumed: boolean;
}

const randHex = (len = 6) =>
  Math.floor(Math.random() * 16 ** len)
    .toString(16)
    .padStart(len, '0');

const makeSteps = (caseId: string, rule: ExceptionRuleConfig, now: string): CaseStepRecord[] =>
  rule.steps.map((s) => ({
    step: s.step,
    label: s.label,
    endpoint: s.endpoint,
    status: 'pending',
    idempotencyKey: `${caseId}:${s.step}:v1`,
    attempts: 0,
    updatedAt: now,
  }));

class BrowserFallbackCaseStore {
  private cases = new Map<string, ServerExceptionCase>();
  private logs: ServerAuditLog[] = [];
  private challenges = new Map<string, ChallengeRecord>();
  private txnActions = new Set<string>();

  constructor() {
    const now = new Date().toISOString();
    for (const s of DEFAULT_SEEDS) {
      const rule = resolveExceptionRule(s.statuses);
      this.cases.set(s.caseId, {
        ...s,
        statuses: { ...s.statuses },
        ruleCode: rule.code,
        caseStatus: rule.caseStatus,
        allowedAction: rule.actionLabel,
        ruleDescription: rule.description,
        requiresOtp: rule.requiresOtp,
        lastActionBy: '',
        steps: makeSteps(s.caseId, rule, now),
        notes: [
          {
            id: `NOTE-${randHex(6)}`,
            author: 'Recon Engine',
            role: 'System',
            timestamp: now,
            text: `Auto-generated from mismatch output of ${s.jobId}. Rule: ${rule.code} — ${rule.actionLabel}.`,
          },
        ],
        updatedAt: now,
      });
    }
  }

  private pushLog(entry: Omit<ServerAuditLog, 'id' | 'timestamp'>) {
    this.logs.unshift({
      id: `AUD-${randHex(6).toUpperCase()}`,
      timestamp: new Date().toISOString(),
      ...entry,
    });
  }

  listRules(): ExceptionRuleConfig[] {
    return [...EXCEPTION_RULE_MATRIX];
  }

  listCases(): ServerExceptionCase[] {
    return Array.from(this.cases.values()).map((c) => structuredClone(c));
  }

  listLogs(caseId?: string): ServerAuditLog[] {
    const src = caseId ? this.logs.filter((l) => l.caseId === caseId) : this.logs;
    return src.map((l) => structuredClone(l));
  }

  requestOtp(caseId: string, user: UserSession) {
    const rec = this.cases.get(caseId);
    if (!rec) throw new Error(`Case ${caseId} not found.`);
    const rule = resolveExceptionRule(rec.statuses);
    if (rec.caseStatus === 'Closed') throw new Error('Case is already Closed.');
    if (rule.code === 'MANUAL_REVIEW' || rule.steps.length === 0) {
      throw new Error('This case requires manual review; no automated OTP action is allowed.');
    }

    const code = '0000';
    const challengeId = `OTP-${randHex(6).toUpperCase()}`;
    const expiresAtMs = Date.now() + OTP_TTL_MS;
    this.challenges.set(challengeId, {
      challengeId,
      caseId,
      code,
      expiresAtMs,
      attemptsUsed: 0,
      consumed: false,
    });

    this.pushLog({
      user: user.name || 'NSDL Admin',
      userRole: user.role || 'Admin',
      caseId,
      txnId: rec.txnId,
      action: 'OTP_ISSUED',
      oldStatuses: { ...rec.statuses },
      newStatuses: { ...rec.statuses },
      oldCaseStatus: rec.caseStatus,
      newCaseStatus: rec.caseStatus,
      apiRequest: { caseId, otp: '******' },
      apiResponse: { challengeId, maxAttempts: OTP_MAX_ATTEMPTS },
      outcome: 'INFO',
    });

    return {
      ok: true,
      challengeId,
      expiresAt: new Date(expiresAtMs).toISOString(),
      expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
      maxAttempts: OTP_MAX_ATTEMPTS,
      resendCooldownSeconds: OTP_RESEND_COOLDOWN_SEC,
      maskedDestination: '******4821',
    };
  }

  execute(
    caseId: string,
    payload: { challengeId: string; otpCode: string; comment: string },
    user: UserSession
  ): ExecuteActionResult {
    const rec = this.cases.get(caseId);
    if (!rec) throw new Error(`Case ${caseId} not found.`);
    const oldStatuses = { ...rec.statuses };
    const oldCaseStatus = rec.caseStatus;

    const ch = this.challenges.get(payload.challengeId);
    if (!ch || ch.caseId !== caseId) {
      return { ok: false, code: 'OTP_INVALID', message: 'OTP challenge not found. Request a new OTP.', caseRecord: structuredClone(rec) };
    }
    if (ch.consumed) {
      return { ok: false, code: 'OTP_INVALID', message: 'This OTP has already been used.', caseRecord: structuredClone(rec) };
    }
    if (Date.now() > ch.expiresAtMs) {
      return { ok: false, code: 'OTP_INVALID', message: 'OTP expired. Request a new OTP.', caseRecord: structuredClone(rec) };
    }
    if (ch.attemptsUsed >= OTP_MAX_ATTEMPTS) {
      return { ok: false, code: 'OTP_INVALID', message: 'OTP locked due to max failed attempts.', caseRecord: structuredClone(rec) };
    }
    if (ch.code !== payload.otpCode.trim()) {
      ch.attemptsUsed += 1;
      const left = Math.max(0, OTP_MAX_ATTEMPTS - ch.attemptsUsed);
      return {
        ok: false,
        code: 'OTP_INVALID',
        message: left > 0 ? `Invalid OTP. ${left} attempt(s) remaining.` : 'OTP locked due to max failed attempts.',
        caseRecord: structuredClone(rec),
      };
    }

    ch.consumed = true;
    const rule = resolveExceptionRule(rec.statuses);
    const now = new Date().toISOString();

    for (const stepDef of rule.steps) {
      const stepRec = rec.steps.find((s) => s.step === stepDef.step);
      if (!stepRec || stepRec.status === 'succeeded') continue;

      if (stepDef.mutuallyExclusiveWith) {
        for (const conflict of stepDef.mutuallyExclusiveWith) {
          if (this.txnActions.has(`${rec.txnId}:${conflict}`)) {
            return {
              ok: false,
              code: 'MUTUAL_EXCLUSION_BLOCKED',
              message: `Cannot execute ${stepDef.step} because ${conflict} already exists for ${rec.txnId}.`,
              caseRecord: structuredClone(rec),
            };
          }
        }
      }

      if (stepDef.preventDuplicate && this.txnActions.has(`${rec.txnId}:${stepDef.step}`)) {
        return {
          ok: false,
          code: 'DUPLICATE_BLOCKED',
          message: `Duplicate ${stepDef.step} blocked for ${rec.txnId}.`,
          caseRecord: structuredClone(rec),
        };
      }

      const stepOld = { ...rec.statuses };
      stepRec.status = 'succeeded';
      stepRec.attempts += 1;
      stepRec.externalRef = `${stepDef.step.toUpperCase().slice(0, 6)}-${Date.now().toString().slice(-6)}`;
      stepRec.updatedAt = now;

      if (stepDef.updatesLeg) {
        rec.statuses[stepDef.updatesLeg] = stepDef.targetLegValue ?? 'Success';
      }
      if (stepDef.preventDuplicate || stepDef.mutuallyExclusiveWith) {
        this.txnActions.add(`${rec.txnId}:${stepDef.step}`);
      }

      this.pushLog({
        user: user.name || 'NSDL Admin',
        userRole: user.role || 'Admin',
        caseId: rec.caseId,
        txnId: rec.txnId,
        action: `STEP_SUCCEEDED_${stepDef.step.toUpperCase()}`,
        step: stepDef.step,
        idempotencyKey: stepRec.idempotencyKey,
        oldStatuses: stepOld,
        newStatuses: { ...rec.statuses },
        oldCaseStatus,
        newCaseStatus: rec.caseStatus,
        apiRequest: { remark: payload.comment },
        apiResponse: { status: 'SUCCESS', ref: stepRec.externalRef },
        outcome: 'SUCCESS',
      });
    }

    if (rule.successCaseStatus !== null) {
      rec.caseStatus = rule.successCaseStatus;
    } else {
      const next = resolveExceptionRule(rec.statuses);
      rec.ruleCode = next.code;
      rec.caseStatus = next.caseStatus;
      rec.allowedAction = next.actionLabel;
      rec.ruleDescription = next.description;
      rec.requiresOtp = next.requiresOtp;
      if (next.code !== rule.code) {
        rec.steps = makeSteps(rec.caseId, next, now);
      }
    }

    rec.lastActionBy = user.name || 'NSDL Admin';
    rec.updatedAt = now;
    rec.notes.push({
      id: `NOTE-${randHex(6)}`,
      author: user.name || 'NSDL Admin',
      role: user.role || 'Admin',
      timestamp: now,
      text: `${payload.comment.trim()} — Case updated to ${rec.caseStatus}.`,
      otpVerified: true,
      otpRef: payload.challengeId,
    });

    this.pushLog({
      user: user.name || 'NSDL Admin',
      userRole: user.role || 'Admin',
      caseId: rec.caseId,
      txnId: rec.txnId,
      action: 'CASE_ACTION_COMPLETED',
      oldStatuses,
      newStatuses: { ...rec.statuses },
      oldCaseStatus,
      newCaseStatus: rec.caseStatus,
      outcome: 'SUCCESS',
    });

    return {
      ok: true,
      code: 'COMPLETED',
      message: `Verified and completed. Case status is now ${rec.caseStatus}.`,
      caseRecord: structuredClone(rec),
      otpRef: payload.challengeId,
    };
  }

  reconcile(caseId: string, step: ActionStepType): ReconcileStepResult {
    const rec = this.cases.get(caseId);
    if (!rec) throw new Error(`Case ${caseId} not found.`);
    const stepRec = rec.steps.find((s) => s.step === step);
    if (stepRec) {
      stepRec.status = 'succeeded';
      stepRec.updatedAt = new Date().toISOString();
    }
    return {
      ok: true,
      outcome: 'SUCCEEDED',
      message: 'Step outcome verified as Success.',
      caseRecord: structuredClone(rec),
    };
  }
}

export const browserFallbackStore = new BrowserFallbackCaseStore();
