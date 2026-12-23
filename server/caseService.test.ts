import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ActionStepType,
  EXCEPTION_RULE_MATRIX,
  FourWayStatuses,
  LegStatus,
  resolveExceptionRule,
} from '../shared/exceptionRules.ts';
import { CaseManagerService } from './caseService.ts';
import { OtpService } from './otpService.ts';
import {
  GatewayCallContext,
  GatewayCallResult,
  OutcomeCheckResult,
  UpstreamGateway,
} from './upstreamGateway.ts';

class ControllableGateway implements UpstreamGateway {
  public calls: { step: ActionStepType; ctx: GatewayCallContext }[] = [];
  public outcomeChecks: { step: ActionStepType; idempotencyKey: string; txnId: string }[] = [];
  public liveStatuses = new Map<string, FourWayStatuses>();
  public stepHandlers = new Map<ActionStepType, (ctx: GatewayCallContext) => GatewayCallResult>();
  public outcomeHandlers = new Map<ActionStepType, (key: string) => OutcomeCheckResult>();

  async fetchLatestStatuses(txnId: string, fallback: FourWayStatuses): Promise<FourWayStatuses> {
    return { ...(this.liveStatuses.get(txnId) ?? fallback) };
  }

  async executeStep(step: ActionStepType, ctx: GatewayCallContext): Promise<GatewayCallResult> {
    this.calls.push({ step, ctx });
    const handler = this.stepHandlers.get(step);
    if (handler) return handler(ctx);

    let confirmedStatus: LegStatus | undefined;
    if (step === 'mw_update' || step === 'wallet_complete' || step === 'switch_recheck') {
      confirmedStatus = 'Success';
    }
    return {
      outcome: 'SUCCESS',
      httpStatus: 200,
      externalRef: `REF-${step.toUpperCase()}-1`,
      confirmedStatus,
      rawRequest: {
        txnId: ctx.txnId,
        idempotencyKey: ctx.idempotencyKey,
        token: 'secret-bearer-token',
        mobile: '9876543210',
        vpa: 'rahul.sharma@okaxis',
      },
      rawResponse: {
        status: 'SUCCESS',
        confirmedStatus,
        accountNo: '123456789012',
      },
    };
  }

  async checkStepOutcome(
    step: ActionStepType,
    idempotencyKey: string,
    txnId: string
  ): Promise<OutcomeCheckResult> {
    this.outcomeChecks.push({ step, idempotencyKey, txnId });
    const handler = this.outcomeHandlers.get(step);
    if (handler) return handler(idempotencyKey);
    return {
      status: 'NOT_FOUND',
      rawRequest: { step, idempotencyKey, txnId },
      rawResponse: { status: 'NOT_FOUND' },
    };
  }
}

const actor = {
  userId: 'u-001',
  name: 'NSDL Admin',
  email: 'admin@iserveu.in',
  role: 'Admin',
  mobileNumber: '+91 98765 43210',
};

function makeHarness(clockRef?: { now: number }) {
  const gateway = new ControllableGateway();
  const otpService = new OtpService({
    ttlMs: 60_000,
    maxAttempts: 3,
    resendCooldownMs: 10_000,
    clock: () => (clockRef ? clockRef.now : Date.now()),
    codeGenerator: () => '123456',
  });
  const service = new CaseManagerService({ gateway, otpService });
  return { service, gateway, otpService };
}

function seed(
  service: CaseManagerService,
  caseId: string,
  txnId: string,
  statuses: FourWayStatuses
) {
  return service.seedCase({
    caseId,
    jobId: 'RECON-TEST-001',
    subProductName: 'NSDL AEPS',
    categoryName: 'AEPS',
    businessDate: '2026-07-28',
    cycle: 'Cycle 1',
    txnId,
    rrn: `RRN-${txnId}`,
    agentId: 'AGNT-1001',
    amount: 1500,
    channel: 'NPCI Clearing Node',
    txnTimestamp: '2026-07-28T09:00:00.000Z',
    statuses,
    slaDue: '2026-07-30',
  });
}

test('Matrix: all 8 rows resolve to exact code and case status', () => {
  assert.equal(EXCEPTION_RULE_MATRIX.length, 8);

  const expected: [FourWayStatuses, string, string][] = [
    [{ npci: 'Success', switch: 'Success', middleware: 'Success', wallet: 'Success' }, 'MATCHED', 'Closed'],
    [{ npci: 'Success', switch: 'Success', middleware: 'Inprogress', wallet: 'N/A' }, 'CREDIT_ADJ', 'Credit Adj Pending'],
    [{ npci: 'Success', switch: 'Success', middleware: 'Inprogress', wallet: 'Success' }, 'MW_SYNC', 'MW Update Pending'],
    [{ npci: 'Success', switch: 'Success', middleware: 'Success', wallet: 'N/A' }, 'WALLET_SYNC', 'Wallet Pending'],
    [{ npci: 'Pending', switch: 'Pending', middleware: 'Inprogress', wallet: 'N/A' }, 'URCS_RET', 'RET Pending'],
    [{ npci: 'Success', switch: 'Failed', middleware: 'Failed', wallet: 'N/A' }, 'URCS_RET', 'RET Pending'],
    [{ npci: 'Pending', switch: 'Success', middleware: 'Success', wallet: 'Success' }, 'URCS_TCC', 'TCC Pending'],
    [{ npci: 'Success', switch: 'Pending', middleware: 'Success', wallet: 'Success' }, 'SWITCH_SYNC', 'Recheck Pending'],
  ];

  for (const [statuses, code, caseStatus] of expected) {
    const rule = resolveExceptionRule(statuses);
    assert.equal(rule.code, code);
    assert.equal(rule.caseStatus, caseStatus);
  }
});

test('Matrix: unknown combinations (including Wallet=Success with Switch/MW=Failed) go to MANUAL_REVIEW', () => {
  const unknown = [
    { npci: 'Success', switch: 'Failed', middleware: 'Success', wallet: 'Success' },
    { npci: 'Success', switch: 'Success', middleware: 'Failed', wallet: 'Success' },
    { npci: 'Failed', switch: 'Failed', middleware: 'Failed', wallet: 'Failed' },
    { npci: 'Pending', switch: 'Failed', middleware: 'Success', wallet: 'N/A' },
  ];

  for (const statuses of unknown) {
    const rule = resolveExceptionRule(statuses);
    assert.equal(rule.code, 'MANUAL_REVIEW');
    assert.equal(rule.caseStatus, 'Manual Review');
    assert.equal(rule.steps.length, 0);
  }
});

test('MANUAL_REVIEW blocks OTP issuance and never guesses an action', () => {
  const { service } = makeHarness();
  seed(service, 'CAS-M-1', 'TXN-M-1', {
    npci: 'Success',
    switch: 'Failed',
    middleware: 'Success',
    wallet: 'Success',
  });

  assert.throws(() => service.requestOtp('CAS-M-1', actor), /manual review/i);
});

test('CREDIT_ADJ executes MW update then Credit Adj, and resumes from failed step without re-calling MW', async () => {
  const clock = { now: 1_000_000 };
  const { service, gateway } = makeHarness(clock);
  seed(service, 'CAS-CA-1', 'TXN-CA-1', {
    npci: 'Success',
    switch: 'Success',
    middleware: 'Inprogress',
    wallet: 'N/A',
  });

  // First attempt: MW succeeds, Credit Adj fails
  gateway.stepHandlers.set('credit_adjustment', (ctx) => ({
    outcome: 'FAILED',
    httpStatus: 500,
    errorMessage: 'Credit Adj service unavailable',
    rawRequest: { txnId: ctx.txnId },
    rawResponse: { error: '500' },
  }));

  const otp1 = service.requestOtp('CAS-CA-1', actor);
  const res1 = await service.executeAction({
    caseId: 'CAS-CA-1',
    challengeId: otp1.challengeId,
    otpCode: otp1.devOtpCode!,
    comment: 'CA attempt 1',
    actor,
  });

  assert.equal(res1.ok, false);
  assert.equal(res1.code, 'STEP_FAILED');
  assert.equal(res1.caseRecord.statuses.middleware, 'Success'); // confirmed by step 1
  assert.equal(res1.caseRecord.caseStatus, 'Credit Adj Pending'); // kept open
  assert.equal(res1.caseRecord.steps[0].status, 'succeeded');
  assert.equal(res1.caseRecord.steps[1].status, 'failed');
  assert.deepEqual(gateway.calls.map((c) => c.step), ['mw_update', 'credit_adjustment']);

  // Second attempt: Credit Adj now succeeds → must resume at credit_adjustment ONLY
  gateway.stepHandlers.delete('credit_adjustment');
  clock.now += 15_000;
  const otp2 = service.requestOtp('CAS-CA-1', actor);
  const res2 = await service.executeAction({
    caseId: 'CAS-CA-1',
    challengeId: otp2.challengeId,
    otpCode: otp2.devOtpCode!,
    comment: 'CA resume',
    actor,
  });

  assert.equal(res2.ok, true);
  assert.equal(res2.code, 'COMPLETED');
  assert.equal(res2.caseRecord.caseStatus, 'Closed');
  assert.equal(res2.caseRecord.steps[0].status, 'succeeded');
  assert.equal(res2.caseRecord.steps[1].status, 'succeeded');
  assert.deepEqual(gateway.calls.map((c) => c.step), ['mw_update', 'credit_adjustment', 'credit_adjustment']);
});

test('Timeout keeps case open, blocks blind retry, and outcome check prevents duplicate call', async () => {
  const clock = { now: 2_000_000 };
  const { service, gateway } = makeHarness(clock);
  seed(service, 'CAS-TO-1', 'TXN-TO-1', {
    npci: 'Success',
    switch: 'Success',
    middleware: 'Success',
    wallet: 'N/A',
  });

  gateway.stepHandlers.set('wallet_complete', (ctx) => ({
    outcome: 'TIMEOUT',
    httpStatus: 504,
    errorMessage: 'Gateway read timeout',
    rawRequest: { txnId: ctx.txnId },
    rawResponse: { timeout: true },
  }));

  const otp1 = service.requestOtp('CAS-TO-1', actor);
  const res1 = await service.executeAction({
    caseId: 'CAS-TO-1',
    challengeId: otp1.challengeId,
    otpCode: otp1.devOtpCode!,
    comment: 'Wallet timeout test',
    actor,
  });

  assert.equal(res1.ok, false);
  assert.equal(res1.code, 'STEP_TIMEOUT');
  assert.equal(res1.caseRecord.statuses.wallet, 'N/A'); // NOT updated on timeout
  assert.equal(res1.caseRecord.steps[0].status, 'timeout_unknown');

  // Blind retry must be blocked before outcome check
  clock.now += 15_000;
  const otp2 = service.requestOtp('CAS-TO-1', actor);
  const res2 = await service.executeAction({
    caseId: 'CAS-TO-1',
    challengeId: otp2.challengeId,
    otpCode: otp2.devOtpCode!,
    comment: 'Blind retry',
    actor,
  });
  assert.equal(res2.ok, false);
  assert.equal(res2.code, 'OUTCOME_CHECK_REQUIRED');
  assert.equal(gateway.calls.length, 1);

  // Outcome check discovers upstream actually succeeded → updates status & closes without re-calling
  gateway.outcomeHandlers.set('wallet_complete', () => ({
    status: 'SUCCEEDED',
    externalRef: 'WAL-999111',
    confirmedStatus: 'Success',
    rawRequest: {},
    rawResponse: { status: 'SUCCEEDED' },
  }));

  const recon = await service.reconcileTimedOutStep('CAS-TO-1', 'wallet_complete', actor);
  assert.equal(recon.ok, true);
  assert.equal(recon.outcome, 'SUCCEEDED');
  assert.equal(recon.caseRecord.statuses.wallet, 'Success');
  assert.equal(recon.caseRecord.caseStatus, 'Closed');
  assert.equal(gateway.calls.length, 1); // no duplicate call!
});

test('Timeout outcome NOT_FOUND allows a safe retry', async () => {
  const clock = { now: 3_000_000 };
  const { service, gateway } = makeHarness(clock);
  seed(service, 'CAS-TO-2', 'TXN-TO-2', {
    npci: 'Success',
    switch: 'Success',
    middleware: 'Success',
    wallet: 'N/A',
  });

  gateway.stepHandlers.set('wallet_complete', (ctx) => ({
    outcome: 'TIMEOUT',
    httpStatus: 504,
    errorMessage: 'Timeout',
    rawRequest: { txnId: ctx.txnId },
    rawResponse: {},
  }));

  const otp1 = service.requestOtp('CAS-TO-2', actor);
  await service.executeAction({
    caseId: 'CAS-TO-2',
    challengeId: otp1.challengeId,
    otpCode: otp1.devOtpCode!,
    comment: 'Initial timeout',
    actor,
  });

  // Outcome check says call never landed upstream
  const recon = await service.reconcileTimedOutStep('CAS-TO-2', 'wallet_complete', actor);
  assert.equal(recon.outcome, 'NOT_FOUND');
  assert.equal(recon.caseRecord.steps[0].status, 'failed');

  // Now safe retry succeeds
  gateway.stepHandlers.delete('wallet_complete');
  clock.now += 15_000;
  const otp2 = service.requestOtp('CAS-TO-2', actor);
  const res2 = await service.executeAction({
    caseId: 'CAS-TO-2',
    challengeId: otp2.challengeId,
    otpCode: otp2.devOtpCode!,
    comment: 'Safe retry after NOT_FOUND',
    actor,
  });
  assert.equal(res2.ok, true);
  assert.equal(res2.caseRecord.statuses.wallet, 'Success');
  assert.equal(res2.caseRecord.caseStatus, 'Closed');
  assert.equal(gateway.calls.length, 2);
});

test('Duplicate wallet operation and TCC/RET mutual exclusion are strictly enforced', async () => {
  const clock = { now: 4_000_000 };
  const { service } = makeHarness(clock);

  // Duplicate wallet check across two cases on same txnId
  seed(service, 'CAS-WAL-A', 'TXN-DUP-WAL', {
    npci: 'Success',
    switch: 'Success',
    middleware: 'Success',
    wallet: 'N/A',
  });
  seed(service, 'CAS-WAL-B', 'TXN-DUP-WAL', {
    npci: 'Success',
    switch: 'Success',
    middleware: 'Success',
    wallet: 'N/A',
  });

  const otpA = service.requestOtp('CAS-WAL-A', actor);
  const resA = await service.executeAction({
    caseId: 'CAS-WAL-A',
    challengeId: otpA.challengeId,
    otpCode: otpA.devOtpCode!,
    comment: 'First wallet post',
    actor,
  });
  assert.equal(resA.ok, true);

  const otpB = service.requestOtp('CAS-WAL-B', actor);
  const resB = await service.executeAction({
    caseId: 'CAS-WAL-B',
    challengeId: otpB.challengeId,
    otpCode: otpB.devOtpCode!,
    comment: 'Duplicate wallet post',
    actor,
  });
  assert.equal(resB.ok, false);
  assert.equal(resB.code, 'DUPLICATE_BLOCKED');

  // Mutual exclusion: TCC raised → RET must be blocked on same txnId
  seed(service, 'CAS-TCC-1', 'TXN-URCS-1', {
    npci: 'Pending',
    switch: 'Success',
    middleware: 'Success',
    wallet: 'Success',
  });
  seed(service, 'CAS-RET-1', 'TXN-URCS-1', {
    npci: 'Success',
    switch: 'Failed',
    middleware: 'Failed',
    wallet: 'N/A',
  });

  const otpTcc = service.requestOtp('CAS-TCC-1', actor);
  const resTcc = await service.executeAction({
    caseId: 'CAS-TCC-1',
    challengeId: otpTcc.challengeId,
    otpCode: otpTcc.devOtpCode!,
    comment: 'TCC ticket #101',
    actor,
  });
  assert.equal(resTcc.ok, true);
  assert.equal(resTcc.caseRecord.caseStatus, 'TCC Raised');

  const otpRet = service.requestOtp('CAS-RET-1', actor);
  const resRet = await service.executeAction({
    caseId: 'CAS-RET-1',
    challengeId: otpRet.challengeId,
    otpCode: otpRet.devOtpCode!,
    comment: 'Attempt conflicting RET',
    actor,
  });
  assert.equal(resRet.ok, false);
  assert.equal(resRet.code, 'MUTUAL_EXCLUSION_BLOCKED');
});

test('OTP enforces expiry, max attempts lockout, and single-use consumption', async () => {
  const clock = { now: 5_000_000 };
  const { service } = makeHarness(clock);
  seed(service, 'CAS-OTP-1', 'TXN-OTP-1', {
    npci: 'Success',
    switch: 'Success',
    middleware: 'Inprogress',
    wallet: 'Success',
  });

  // 1. Max 3 wrong attempts locks challenge
  const otp1 = service.requestOtp('CAS-OTP-1', actor);
  for (let i = 0; i < 3; i++) {
    const bad = await service.executeAction({
      caseId: 'CAS-OTP-1',
      challengeId: otp1.challengeId,
      otpCode: '000000',
      comment: 'Bad otp',
      actor,
    });
    assert.equal(bad.ok, false);
    assert.equal(bad.code, 'OTP_INVALID');
  }
  const lockedTry = await service.executeAction({
    caseId: 'CAS-OTP-1',
    challengeId: otp1.challengeId,
    otpCode: otp1.devOtpCode!,
    comment: 'Correct otp after lock',
    actor,
  });
  assert.equal(lockedTry.ok, false);
  assert.match(lockedTry.message, /locked/i);

  // 2. Expiry
  clock.now += 15_000;
  const otp2 = service.requestOtp('CAS-OTP-1', actor);
  clock.now += 65_000; // past 60s TTL
  const expiredTry = await service.executeAction({
    caseId: 'CAS-OTP-1',
    challengeId: otp2.challengeId,
    otpCode: otp2.devOtpCode!,
    comment: 'Expired otp',
    actor,
  });
  assert.equal(expiredTry.ok, false);
  assert.match(expiredTry.message, /expired/i);

  // 3. Valid single-use consumption
  const otp3 = service.requestOtp('CAS-OTP-1', actor);
  const okTry = await service.executeAction({
    caseId: 'CAS-OTP-1',
    challengeId: otp3.challengeId,
    otpCode: otp3.devOtpCode!,
    comment: 'Valid otp',
    actor,
  });
  assert.equal(okTry.ok, true);
  assert.equal(okTry.caseRecord.caseStatus, 'Closed');
});

test('SWITCH_SYNC rechecks Switch and re-evaluates matrix to MATCHED → Closed', async () => {
  const { service } = makeHarness();
  seed(service, 'CAS-SW-1', 'TXN-SW-1', {
    npci: 'Success',
    switch: 'Pending',
    middleware: 'Success',
    wallet: 'Success',
  });

  const otp = service.requestOtp('CAS-SW-1', actor);
  const res = await service.executeAction({
    caseId: 'CAS-SW-1',
    challengeId: otp.challengeId,
    otpCode: otp.devOtpCode!,
    comment: 'Recheck switch status',
    actor,
  });

  assert.equal(res.ok, true);
  assert.equal(res.caseRecord.statuses.switch, 'Success');
  assert.equal(res.caseRecord.ruleCode, 'MATCHED');
  assert.equal(res.caseRecord.caseStatus, 'Closed');
});

test('Status drift after OTP request aborts execution safely', async () => {
  const { service, gateway } = makeHarness();
  seed(service, 'CAS-DRIFT-1', 'TXN-DRIFT-1', {
    npci: 'Success',
    switch: 'Success',
    middleware: 'Inprogress',
    wallet: 'Success',
  });

  const otp = service.requestOtp('CAS-DRIFT-1', actor);

  // Upstream changes before user submits OTP
  gateway.liveStatuses.set('TXN-DRIFT-1', {
    npci: 'Success',
    switch: 'Failed',
    middleware: 'Failed',
    wallet: 'N/A',
  });

  const res = await service.executeAction({
    caseId: 'CAS-DRIFT-1',
    challengeId: otp.challengeId,
    otpCode: otp.devOtpCode!,
    comment: 'Stale view submit',
    actor,
  });

  assert.equal(res.ok, false);
  assert.equal(res.code, 'STATUS_DRIFT');
  assert.equal(res.caseRecord.ruleCode, 'URCS_RET');
  assert.equal(res.caseRecord.caseStatus, 'RET Pending');
  assert.equal(gateway.calls.length, 0);
});

test('Audit logs mask sensitive data in requests and responses', async () => {
  const { service } = makeHarness();
  seed(service, 'CAS-AUD-1', 'TXN-AUD-1', {
    npci: 'Success',
    switch: 'Success',
    middleware: 'Inprogress',
    wallet: 'Success',
  });

  const otp = service.requestOtp('CAS-AUD-1', actor);
  await service.executeAction({
    caseId: 'CAS-AUD-1',
    challengeId: otp.challengeId,
    otpCode: otp.devOtpCode!,
    comment: 'Mask check',
    actor,
  });

  const logs = service.listAuditLogs('CAS-AUD-1');
  const serialized = JSON.stringify(logs);
  assert.equal(serialized.includes('123456'), false);
  assert.equal(serialized.includes('secret-bearer-token'), false);
  assert.equal(serialized.includes('9876543210'), false);
  assert.equal(serialized.includes('123456789012'), false);
  assert.equal(serialized.includes('rahul.sharma@okaxis'), false);
  assert.equal(serialized.includes('***REDACTED***'), true);
});
