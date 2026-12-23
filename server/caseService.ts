import crypto from 'node:crypto';
import {
  ActionStepType,
  ExceptionRuleConfig,
  FourWayStatuses,
  MatrixCaseStatus,
  RuleCode,
  getRuleByCode,
  resolveExceptionRule,
} from '../shared/exceptionRules.ts';
import { maskMobile, maskSensitiveData } from './masking.ts';
import { OtpService } from './otpService.ts';
import { MockUpstreamGateway, UpstreamGateway } from './upstreamGateway.ts';

export type StepExecutionStatus =
  | 'pending'
  | 'in_progress'
  | 'succeeded'
  | 'failed'
  | 'timeout_unknown';

export interface CaseStepRecord {
  step: ActionStepType;
  label: string;
  endpoint: string;
  status: StepExecutionStatus;
  idempotencyKey: string;
  attempts: number;
  externalRef?: string;
  error?: string;
  lastCheckedAt?: string;
  updatedAt: string;
}

export interface ServerCaseNote {
  id: string;
  author: string;
  role: string;
  timestamp: string;
  text: string;
  otpVerified?: boolean;
  otpRef?: string;
}

export interface ServerExceptionCase {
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
  ruleCode: RuleCode;
  caseStatus: MatrixCaseStatus;
  allowedAction: string;
  ruleDescription: string;
  requiresOtp: boolean;
  steps: CaseStepRecord[];
  lastError?: string;
  lastActionBy: string;
  updatedAt: string;
  slaDue: string;
  notes: ServerCaseNote[];
}

export interface ServerAuditLog {
  id: string;
  timestamp: string;
  user: string;
  userRole: string;
  caseId: string;
  txnId: string;
  action: string;
  step?: ActionStepType;
  idempotencyKey?: string;
  oldStatuses: FourWayStatuses;
  newStatuses: FourWayStatuses;
  oldCaseStatus: string;
  newCaseStatus: string;
  apiRequest?: Record<string, unknown>;
  apiResponse?: Record<string, unknown>;
  error?: string;
  outcome: 'SUCCESS' | 'FAILED' | 'TIMEOUT' | 'BLOCKED' | 'INFO';
}

export interface ActorInfo {
  userId: string;
  name: string;
  email: string;
  role: string;
  mobileNumber?: string;
}

export interface ExecuteActionResult {
  ok: boolean;
  code:
    | 'COMPLETED'
    | 'STEP_FAILED'
    | 'STEP_TIMEOUT'
    | 'OUTCOME_CHECK_REQUIRED'
    | 'OTP_INVALID'
    | 'STATUS_DRIFT'
    | 'MANUAL_REVIEW_ONLY'
    | 'ALREADY_CLOSED'
    | 'DUPLICATE_BLOCKED'
    | 'MUTUAL_EXCLUSION_BLOCKED'
    | 'COMMENT_REQUIRED';
  message: string;
  caseRecord: ServerExceptionCase;
  otpRef?: string;
}

export interface ReconcileStepResult {
  ok: boolean;
  outcome: 'SUCCEEDED' | 'NOT_FOUND' | 'STILL_PENDING';
  message: string;
  caseRecord: ServerExceptionCase;
}

export interface SeedCaseInput {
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

function makeStepsFromRule(caseId: string, rule: ExceptionRuleConfig, now: string): CaseStepRecord[] {
  return rule.steps.map((s) => ({
    step: s.step,
    label: s.label,
    endpoint: s.endpoint,
    status: 'pending',
    idempotencyKey: `${caseId}:${s.step}:v1`,
    attempts: 0,
    updatedAt: now,
  }));
}

export class CaseManagerService {
  private readonly cases = new Map<string, ServerExceptionCase>();
  private readonly auditLogs: ServerAuditLog[] = [];
  /** Transaction-level ledger preventing duplicate wallet/TCC/RET/Credit Adj & TCC/RET conflict */
  private readonly txnActionLedger = new Map<
    string,
    Map<ActionStepType, { caseId: string; status: 'in_flight' | 'succeeded' | 'timeout_unknown'; idempotencyKey: string }>
  >();

  public readonly otpService: OtpService;
  public readonly gateway: UpstreamGateway;

  constructor(options?: { otpService?: OtpService; gateway?: UpstreamGateway }) {
    this.otpService = options?.otpService ?? new OtpService();
    this.gateway = options?.gateway ?? new MockUpstreamGateway();
  }

  private nowIso(): string {
    return new Date().toISOString();
  }

  private writeAudit(entry: Omit<ServerAuditLog, 'id' | 'timestamp'>): ServerAuditLog {
    const log: ServerAuditLog = {
      id: `AUD-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      timestamp: this.nowIso(),
      ...entry,
      apiRequest: entry.apiRequest ? maskSensitiveData(entry.apiRequest) : undefined,
      apiResponse: entry.apiResponse ? maskSensitiveData(entry.apiResponse) : undefined,
    };
    this.auditLogs.unshift(log);
    return log;
  }

  private recordTxnAction(
    txnId: string,
    step: ActionStepType,
    caseId: string,
    status: 'in_flight' | 'succeeded' | 'timeout_unknown',
    idempotencyKey: string
  ): void {
    let map = this.txnActionLedger.get(txnId);
    if (!map) {
      map = new Map();
      this.txnActionLedger.set(txnId, map);
    }
    map.set(step, { caseId, status, idempotencyKey });
  }

  private clearTxnActionIfFailed(txnId: string, step: ActionStepType, idempotencyKey: string): void {
    const map = this.txnActionLedger.get(txnId);
    const existing = map?.get(step);
    if (existing && existing.idempotencyKey === idempotencyKey && existing.status === 'in_flight') {
      map!.delete(step);
    }
  }

  private getTxnAction(txnId: string, step: ActionStepType) {
    return this.txnActionLedger.get(txnId)?.get(step);
  }

  seedCase(input: SeedCaseInput): ServerExceptionCase {
    const rule = resolveExceptionRule(input.statuses);
    const now = input.txnTimestamp || this.nowIso();
    const record: ServerExceptionCase = {
      ...input,
      statuses: { ...input.statuses },
      ruleCode: rule.code,
      caseStatus: rule.caseStatus,
      allowedAction: rule.actionLabel,
      ruleDescription: rule.description,
      requiresOtp: rule.requiresOtp,
      steps: makeStepsFromRule(input.caseId, rule, now),
      lastActionBy: 'System',
      updatedAt: now,
      notes: [
        {
          id: `NOTE-${input.caseId}-INIT`,
          author: 'Recon Engine',
          role: 'System',
          timestamp: now,
          text: `Evaluated rule ${rule.code} → status "${rule.caseStatus}". Action: ${rule.actionLabel}.`,
        },
      ],
    };
    this.cases.set(record.caseId, record);
    return structuredClone(record);
  }

  listCases(): ServerExceptionCase[] {
    return Array.from(this.cases.values()).map((c) => structuredClone(c));
  }

  getCase(caseId: string): ServerExceptionCase | null {
    const found = this.cases.get(caseId);
    return found ? structuredClone(found) : null;
  }

  listAuditLogs(caseId?: string): ServerAuditLog[] {
    const source = caseId ? this.auditLogs.filter((l) => l.caseId === caseId) : this.auditLogs;
    return source.map((l) => structuredClone(l));
  }

  requestOtp(caseId: string, actor: ActorInfo) {
    const record = this.cases.get(caseId);
    if (!record) {
      const err = new Error(`Case ${caseId} not found.`);
      (err as any).statusCode = 404;
      throw err;
    }
    const rule = resolveExceptionRule(record.statuses);
    if (record.caseStatus === 'Closed') {
      const err = new Error('Case is already Closed.');
      (err as any).statusCode = 400;
      throw err;
    }
    if (rule.code === 'MANUAL_REVIEW' || rule.steps.length === 0) {
      const err = new Error('This case requires manual review; no automated OTP action is allowed.');
      (err as any).statusCode = 400;
      throw err;
    }

    const issued = this.otpService.issue(caseId, actor.userId);
    this.writeAudit({
      user: actor.name,
      userRole: actor.role,
      caseId,
      txnId: record.txnId,
      action: 'OTP_ISSUED',
      oldStatuses: { ...record.statuses },
      newStatuses: { ...record.statuses },
      oldCaseStatus: record.caseStatus,
      newCaseStatus: record.caseStatus,
      apiRequest: { caseId, mobile: actor.mobileNumber ?? '', otp: issued.devOtpCode },
      apiResponse: { challengeId: issued.challengeId, expiresAt: issued.expiresAt, maxAttempts: issued.maxAttempts },
      outcome: 'INFO',
    });

    return {
      ...issued,
      maskedDestination: maskMobile(actor.mobileNumber),
    };
  }

  private applyRuleMetadata(record: ServerExceptionCase, rule: ExceptionRuleConfig, now: string): void {
    const codeChanged = record.ruleCode !== rule.code;
    record.ruleCode = rule.code;
    record.allowedAction = rule.actionLabel;
    record.ruleDescription = rule.description;
    record.requiresOtp = rule.requiresOtp;
    if (codeChanged) {
      record.caseStatus = rule.caseStatus;
      record.steps = makeStepsFromRule(record.caseId, rule, now);
    }
  }

  private finalizeCaseAfterAllSteps(
    record: ServerExceptionCase,
    rule: ExceptionRuleConfig,
    now: string
  ): void {
    if (rule.successCaseStatus !== null) {
      record.caseStatus = rule.successCaseStatus;
    } else {
      // e.g. SWITCH_SYNC re-evaluates matrix using the updated Switch status
      const nextRule = resolveExceptionRule(record.statuses);
      record.ruleCode = nextRule.code;
      record.caseStatus = nextRule.caseStatus;
      record.allowedAction = nextRule.actionLabel;
      record.ruleDescription = nextRule.description;
      record.requiresOtp = nextRule.requiresOtp;
      if (nextRule.code !== rule.code) {
        record.steps = makeStepsFromRule(record.caseId, nextRule, now);
      }
    }
  }

  async executeAction(params: {
    caseId: string;
    challengeId: string;
    otpCode: string;
    comment: string;
    actor: ActorInfo;
  }): Promise<ExecuteActionResult> {
    const record = this.cases.get(params.caseId);
    if (!record) {
      const err = new Error(`Case ${params.caseId} not found.`);
      (err as any).statusCode = 404;
      throw err;
    }

    const oldStatuses = { ...record.statuses };
    const oldCaseStatus = record.caseStatus;

    if (record.caseStatus === 'Closed') {
      return {
        ok: false,
        code: 'ALREADY_CLOSED',
        message: 'Case is already Closed.',
        caseRecord: structuredClone(record),
      };
    }

    const trimmedComment = (params.comment ?? '').trim();
    if (!trimmedComment) {
      return {
        ok: false,
        code: 'COMMENT_REQUIRED',
        message: 'Please provide a comment or ticket reference before executing.',
        caseRecord: structuredClone(record),
      };
    }

    // 1. Verify OTP on the server (expiry, attempt limits, single-use)
    const otpCheck = this.otpService.verify(
      params.challengeId,
      params.caseId,
      params.actor.userId,
      params.otpCode
    );
    if (!otpCheck.ok) {
      const reasonMessages: Record<string, string> = {
        NOT_FOUND: 'OTP challenge not found. Please request a new OTP.',
        WRONG_USER: 'OTP challenge does not belong to the logged-in user.',
        ALREADY_CONSUMED: 'This OTP has already been used. Please request a new OTP.',
        LOCKED: 'OTP locked due to maximum failed attempts. Request a new OTP.',
        EXPIRED: 'OTP has expired. Please request a new OTP.',
        INVALID_CODE: `Invalid OTP. ${otpCheck.attemptsLeft ?? 0} attempt(s) remaining.`,
      };
      const message = reasonMessages[otpCheck.reason ?? 'INVALID_CODE'] ?? 'OTP verification failed.';
      this.writeAudit({
        user: params.actor.name,
        userRole: params.actor.role,
        caseId: record.caseId,
        txnId: record.txnId,
        action: `OTP_VERIFY_${otpCheck.reason ?? 'FAILED'}`,
        oldStatuses,
        newStatuses: { ...record.statuses },
        oldCaseStatus,
        newCaseStatus: record.caseStatus,
        apiRequest: { challengeId: params.challengeId, otp: params.otpCode },
        apiResponse: { ok: false, reason: otpCheck.reason, attemptsLeft: otpCheck.attemptsLeft },
        error: message,
        outcome: 'BLOCKED',
      });
      return {
        ok: false,
        code: 'OTP_INVALID',
        message,
        caseRecord: structuredClone(record),
      };
    }

    const otpRef = params.challengeId;
    const now = this.nowIso();

    // 2. Re-check the latest statuses from upstream BEFORE executing any step
    const hasPartiallySucceeded = record.steps.some((s) => s.status === 'succeeded');
    const latestStatuses = await this.gateway.fetchLatestStatuses(record.txnId, record.statuses);
    const latestRule = resolveExceptionRule(latestStatuses);

    if (!hasPartiallySucceeded) {
      const statusesChanged =
        latestStatuses.npci !== record.statuses.npci ||
        latestStatuses.switch !== record.statuses.switch ||
        latestStatuses.middleware !== record.statuses.middleware ||
        latestStatuses.wallet !== record.statuses.wallet;

      if (statusesChanged && latestRule.code !== record.ruleCode) {
        record.statuses = { ...latestStatuses };
        this.applyRuleMetadata(record, latestRule, now);
        record.lastActionBy = params.actor.name;
        record.updatedAt = now;
        record.notes.push({
          id: `NOTE-${crypto.randomBytes(3).toString('hex')}`,
          author: 'Recon Engine',
          role: 'System',
          timestamp: now,
          text: `Upstream statuses changed before execution. Re-evaluated to ${latestRule.code} (${latestRule.caseStatus}).`,
          otpVerified: true,
          otpRef,
        });
        this.writeAudit({
          user: params.actor.name,
          userRole: params.actor.role,
          caseId: record.caseId,
          txnId: record.txnId,
          action: 'STATUS_DRIFT_ABORTED',
          oldStatuses,
          newStatuses: { ...record.statuses },
          oldCaseStatus,
          newCaseStatus: record.caseStatus,
          error: 'Upstream statuses changed after OTP was requested.',
          outcome: 'BLOCKED',
        });
        return {
          ok: false,
          code: 'STATUS_DRIFT',
          message: `Latest statuses changed to ${latestRule.code} (${latestRule.caseStatus}). Please review and retry.`,
          caseRecord: structuredClone(record),
          otpRef,
        };
      }
      record.statuses = { ...latestStatuses };
    }

    const activeRule = hasPartiallySucceeded
      ? getRuleByCode(record.ruleCode)
      : resolveExceptionRule(record.statuses);

    if (activeRule.code === 'MANUAL_REVIEW' || activeRule.steps.length === 0) {
      record.caseStatus = activeRule.code === 'MATCHED' ? 'Closed' : 'Manual Review';
      record.ruleCode = activeRule.code;
      record.allowedAction = activeRule.actionLabel;
      record.updatedAt = now;
      return {
        ok: false,
        code: 'MANUAL_REVIEW_ONLY',
        message: 'Combination is not in the rule matrix. Sent to Manual Review.',
        caseRecord: structuredClone(record),
        otpRef,
      };
    }

    // 3. Guard against retrying a timed-out step before checking its outcome
    const timedOutStep = record.steps.find((s) => s.status === 'timeout_unknown');
    if (timedOutStep) {
      const msg = `Step "${timedOutStep.label}" timed out previously. Check its outcome before retrying.`;
      return {
        ok: false,
        code: 'OUTCOME_CHECK_REQUIRED',
        message: msg,
        caseRecord: structuredClone(record),
        otpRef,
      };
    }

    // 4. Execute steps sequentially, resuming from the first non-succeeded step
    for (const stepDef of activeRule.steps) {
      const stepRecord = record.steps.find((s) => s.step === stepDef.step);
      if (!stepRecord) continue;

      if (stepRecord.status === 'succeeded') {
        continue; // Safe resume: skip already-succeeded steps
      }

      // 4a. Mutual exclusion invariant (e.g. TCC vs RET)
      if (stepDef.mutuallyExclusiveWith) {
        for (const conflictStep of stepDef.mutuallyExclusiveWith) {
          const conflictEntry = this.getTxnAction(record.txnId, conflictStep);
          if (conflictEntry) {
            const msg = `Cannot execute ${stepDef.step} because ${conflictStep} is already ${conflictEntry.status} for transaction ${record.txnId}.`;
            record.lastError = msg;
            record.updatedAt = this.nowIso();
            this.writeAudit({
              user: params.actor.name,
              userRole: params.actor.role,
              caseId: record.caseId,
              txnId: record.txnId,
              action: 'MUTUAL_EXCLUSION_BLOCKED',
              step: stepDef.step,
              idempotencyKey: stepRecord.idempotencyKey,
              oldStatuses,
              newStatuses: { ...record.statuses },
              oldCaseStatus,
              newCaseStatus: record.caseStatus,
              error: msg,
              outcome: 'BLOCKED',
            });
            return {
              ok: false,
              code: 'MUTUAL_EXCLUSION_BLOCKED',
              message: msg,
              caseRecord: structuredClone(record),
              otpRef,
            };
          }
        }
      }

      // 4b. Duplicate prevention guard
      if (stepDef.preventDuplicate) {
        const existingEntry = this.getTxnAction(record.txnId, stepDef.step);
        if (existingEntry) {
          const msg = `Duplicate ${stepDef.step} blocked for transaction ${record.txnId} (already ${existingEntry.status}).`;
          record.lastError = msg;
          record.updatedAt = this.nowIso();
          this.writeAudit({
            user: params.actor.name,
            userRole: params.actor.role,
            caseId: record.caseId,
            txnId: record.txnId,
            action: 'DUPLICATE_ACTION_BLOCKED',
            step: stepDef.step,
            idempotencyKey: stepRecord.idempotencyKey,
            oldStatuses,
            newStatuses: { ...record.statuses },
            oldCaseStatus,
            newCaseStatus: record.caseStatus,
            error: msg,
            outcome: 'BLOCKED',
          });
          return {
            ok: false,
            code: 'DUPLICATE_BLOCKED',
            message: msg,
            caseRecord: structuredClone(record),
            otpRef,
          };
        }
      }

      // 4c. Mark in-flight & call upstream API
      stepRecord.status = 'in_progress';
      stepRecord.attempts += 1;
      stepRecord.error = undefined;
      stepRecord.updatedAt = this.nowIso();

      if (stepDef.preventDuplicate || stepDef.mutuallyExclusiveWith) {
        this.recordTxnAction(
          record.txnId,
          stepDef.step,
          record.caseId,
          'in_flight',
          stepRecord.idempotencyKey
        );
      }

      const stepOldStatuses = { ...record.statuses };
      const callResult = await this.gateway.executeStep(stepDef.step, {
        caseId: record.caseId,
        txnId: record.txnId,
        rrn: record.rrn,
        amount: record.amount,
        idempotencyKey: stepRecord.idempotencyKey,
        comment: trimmedComment,
        requestedBy: params.actor.name,
        currentStatuses: { ...record.statuses },
        updatesLeg: stepDef.updatesLeg,
        targetLegValue: stepDef.targetLegValue,
      });

      const stepNow = this.nowIso();
      stepRecord.updatedAt = stepNow;

      if (callResult.outcome === 'TIMEOUT') {
        stepRecord.status = 'timeout_unknown';
        stepRecord.error = callResult.errorMessage ?? 'Upstream call timed out; outcome unknown.';
        record.lastError = stepRecord.error;
        record.lastActionBy = params.actor.name;
        record.updatedAt = stepNow;

        if (stepDef.preventDuplicate || stepDef.mutuallyExclusiveWith) {
          this.recordTxnAction(
            record.txnId,
            stepDef.step,
            record.caseId,
            'timeout_unknown',
            stepRecord.idempotencyKey
          );
        }

        record.notes.push({
          id: `NOTE-${crypto.randomBytes(3).toString('hex')}`,
          author: params.actor.name,
          role: params.actor.role,
          timestamp: stepNow,
          text: `${stepDef.label} timed out. Case kept open — check outcome before retrying.`,
          otpVerified: true,
          otpRef,
        });

        this.writeAudit({
          user: params.actor.name,
          userRole: params.actor.role,
          caseId: record.caseId,
          txnId: record.txnId,
          action: `STEP_TIMEOUT_${stepDef.step.toUpperCase()}`,
          step: stepDef.step,
          idempotencyKey: stepRecord.idempotencyKey,
          oldStatuses: stepOldStatuses,
          newStatuses: { ...record.statuses },
          oldCaseStatus,
          newCaseStatus: record.caseStatus,
          apiRequest: callResult.rawRequest,
          apiResponse: callResult.rawResponse,
          error: stepRecord.error,
          outcome: 'TIMEOUT',
        });

        return {
          ok: false,
          code: 'STEP_TIMEOUT',
          message: stepRecord.error,
          caseRecord: structuredClone(record),
          otpRef,
        };
      }

      if (callResult.outcome === 'FAILED') {
        stepRecord.status = 'failed';
        stepRecord.error = callResult.errorMessage ?? 'Upstream API returned an error.';
        record.lastError = stepRecord.error;
        record.lastActionBy = params.actor.name;
        record.updatedAt = stepNow;

        if (stepDef.preventDuplicate || stepDef.mutuallyExclusiveWith) {
          this.clearTxnActionIfFailed(record.txnId, stepDef.step, stepRecord.idempotencyKey);
        }

        record.notes.push({
          id: `NOTE-${crypto.randomBytes(3).toString('hex')}`,
          author: params.actor.name,
          role: params.actor.role,
          timestamp: stepNow,
          text: `${stepDef.label} failed: ${stepRecord.error}. Case remains open for safe retry.`,
          otpVerified: true,
          otpRef,
        });

        this.writeAudit({
          user: params.actor.name,
          userRole: params.actor.role,
          caseId: record.caseId,
          txnId: record.txnId,
          action: `STEP_FAILED_${stepDef.step.toUpperCase()}`,
          step: stepDef.step,
          idempotencyKey: stepRecord.idempotencyKey,
          oldStatuses: stepOldStatuses,
          newStatuses: { ...record.statuses },
          oldCaseStatus,
          newCaseStatus: record.caseStatus,
          apiRequest: callResult.rawRequest,
          apiResponse: callResult.rawResponse,
          error: stepRecord.error,
          outcome: 'FAILED',
        });

        return {
          ok: false,
          code: 'STEP_FAILED',
          message: stepRecord.error,
          caseRecord: structuredClone(record),
          otpRef,
        };
      }

      // SUCCESS: confirm leg update only if the matrix defines updatesLeg AND API confirmed a status
      stepRecord.status = 'succeeded';
      stepRecord.externalRef = callResult.externalRef;
      stepRecord.error = undefined;

      if (stepDef.updatesLeg && callResult.confirmedStatus) {
        record.statuses[stepDef.updatesLeg] = callResult.confirmedStatus;
      }

      if (stepDef.preventDuplicate || stepDef.mutuallyExclusiveWith) {
        this.recordTxnAction(
          record.txnId,
          stepDef.step,
          record.caseId,
          'succeeded',
          stepRecord.idempotencyKey
        );
      }

      this.writeAudit({
        user: params.actor.name,
        userRole: params.actor.role,
        caseId: record.caseId,
        txnId: record.txnId,
        action: `STEP_SUCCEEDED_${stepDef.step.toUpperCase()}`,
        step: stepDef.step,
        idempotencyKey: stepRecord.idempotencyKey,
        oldStatuses: stepOldStatuses,
        newStatuses: { ...record.statuses },
        oldCaseStatus,
        newCaseStatus: record.caseStatus,
        apiRequest: callResult.rawRequest,
        apiResponse: callResult.rawResponse,
        outcome: 'SUCCESS',
      });
    }

    // All steps succeeded → finalize case status from rule table
    const completedAt = this.nowIso();
    record.lastError = undefined;
    record.lastActionBy = params.actor.name;
    record.updatedAt = completedAt;
    this.finalizeCaseAfterAllSteps(record, activeRule, completedAt);

    record.notes.push({
      id: `NOTE-${crypto.randomBytes(3).toString('hex')}`,
      author: params.actor.name,
      role: params.actor.role,
      timestamp: completedAt,
      text: `${trimmedComment} — Completed ${activeRule.code}. Case status: ${record.caseStatus}.`,
      otpVerified: true,
      otpRef,
    });

    this.writeAudit({
      user: params.actor.name,
      userRole: params.actor.role,
      caseId: record.caseId,
      txnId: record.txnId,
      action: `CASE_ACTION_COMPLETED_${activeRule.code}`,
      oldStatuses,
      newStatuses: { ...record.statuses },
      oldCaseStatus,
      newCaseStatus: record.caseStatus,
      apiRequest: { comment: trimmedComment, otpRef },
      apiResponse: { caseStatus: record.caseStatus, ruleCode: record.ruleCode },
      outcome: 'SUCCESS',
    });

    return {
      ok: true,
      code: 'COMPLETED',
      message: `Action completed. Case status is now "${record.caseStatus}".`,
      caseRecord: structuredClone(record),
      otpRef,
    };
  }

  /**
   * Checks the outcome of a timed-out step before allowing a retry.
   */
  async reconcileTimedOutStep(
    caseId: string,
    stepType: ActionStepType,
    actor: ActorInfo
  ): Promise<ReconcileStepResult> {
    const record = this.cases.get(caseId);
    if (!record) {
      const err = new Error(`Case ${caseId} not found.`);
      (err as any).statusCode = 404;
      throw err;
    }

    const stepRecord = record.steps.find((s) => s.step === stepType);
    if (!stepRecord) {
      const err = new Error(`Step ${stepType} not found on case ${caseId}.`);
      (err as any).statusCode = 404;
      throw err;
    }

    const rule = resolveExceptionRule(record.statuses);
    const stepDef = rule.steps.find((s) => s.step === stepType);
    const oldStatuses = { ...record.statuses };
    const oldCaseStatus = record.caseStatus;

    const check = await this.gateway.checkStepOutcome(
      stepType,
      stepRecord.idempotencyKey,
      record.txnId
    );
    const now = this.nowIso();
    stepRecord.lastCheckedAt = now;
    stepRecord.updatedAt = now;
    record.updatedAt = now;
    record.lastActionBy = actor.name;

    if (check.status === 'SUCCEEDED') {
      stepRecord.status = 'succeeded';
      stepRecord.externalRef = check.externalRef;
      stepRecord.error = undefined;
      record.lastError = undefined;

      if (stepDef?.updatesLeg && check.confirmedStatus) {
        record.statuses[stepDef.updatesLeg] = check.confirmedStatus;
      }
      if (stepDef?.preventDuplicate || stepDef?.mutuallyExclusiveWith) {
        this.recordTxnAction(
          record.txnId,
          stepType,
          record.caseId,
          'succeeded',
          stepRecord.idempotencyKey
        );
      }

      if (record.steps.every((s) => s.status === 'succeeded')) {
        this.finalizeCaseAfterAllSteps(record, rule, now);
      }

      record.notes.push({
        id: `NOTE-${crypto.randomBytes(3).toString('hex')}`,
        author: actor.name,
        role: actor.role,
        timestamp: now,
        text: `Outcome check confirmed ${stepRecord.label} succeeded (${check.externalRef ?? 'confirmed'}).`,
      });

      this.writeAudit({
        user: actor.name,
        userRole: actor.role,
        caseId: record.caseId,
        txnId: record.txnId,
        action: `OUTCOME_CHECK_SUCCEEDED_${stepType.toUpperCase()}`,
        step: stepType,
        idempotencyKey: stepRecord.idempotencyKey,
        oldStatuses,
        newStatuses: { ...record.statuses },
        oldCaseStatus,
        newCaseStatus: record.caseStatus,
        apiRequest: check.rawRequest,
        apiResponse: check.rawResponse,
        outcome: 'SUCCESS',
      });

      return {
        ok: true,
        outcome: 'SUCCEEDED',
        message: `Confirmed ${stepRecord.label} succeeded. Duplicate call avoided.`,
        caseRecord: structuredClone(record),
      };
    }

    if (check.status === 'NOT_FOUND') {
      stepRecord.status = 'failed';
      stepRecord.error = 'Outcome check confirmed call did not complete. Safe to retry.';
      record.lastError = stepRecord.error;
      if (stepDef?.preventDuplicate || stepDef?.mutuallyExclusiveWith) {
        this.txnActionLedger.get(record.txnId)?.delete(stepType);
      }

      record.notes.push({
        id: `NOTE-${crypto.randomBytes(3).toString('hex')}`,
        author: actor.name,
        role: actor.role,
        timestamp: now,
        text: `Outcome check confirmed ${stepRecord.label} was NOT executed upstream. Safe to retry.`,
      });

      this.writeAudit({
        user: actor.name,
        userRole: actor.role,
        caseId: record.caseId,
        txnId: record.txnId,
        action: `OUTCOME_CHECK_NOT_FOUND_${stepType.toUpperCase()}`,
        step: stepType,
        idempotencyKey: stepRecord.idempotencyKey,
        oldStatuses,
        newStatuses: { ...record.statuses },
        oldCaseStatus,
        newCaseStatus: record.caseStatus,
        apiRequest: check.rawRequest,
        apiResponse: check.rawResponse,
        outcome: 'INFO',
      });

      return {
        ok: true,
        outcome: 'NOT_FOUND',
        message: 'Upstream confirmed call did not run. Safe to retry now.',
        caseRecord: structuredClone(record),
      };
    }

    // STILL_PENDING
    this.writeAudit({
      user: actor.name,
      userRole: actor.role,
      caseId: record.caseId,
      txnId: record.txnId,
      action: `OUTCOME_CHECK_PENDING_${stepType.toUpperCase()}`,
      step: stepType,
      idempotencyKey: stepRecord.idempotencyKey,
      oldStatuses,
      newStatuses: { ...record.statuses },
      oldCaseStatus,
      newCaseStatus: record.caseStatus,
      apiRequest: check.rawRequest,
      apiResponse: check.rawResponse,
      outcome: 'TIMEOUT',
    });

    return {
      ok: false,
      outcome: 'STILL_PENDING',
      message: 'Call is still pending upstream. Do not retry yet.',
      caseRecord: structuredClone(record),
    };
  }
}
