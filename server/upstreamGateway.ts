import {
  ActionStepType,
  FourWayStatuses,
  LegStatus,
} from '../shared/exceptionRules.ts';

export interface GatewayCallContext {
  caseId: string;
  txnId: string;
  rrn: string;
  amount: number;
  idempotencyKey: string;
  comment: string;
  requestedBy: string;
  currentStatuses: FourWayStatuses;
  updatesLeg?: keyof FourWayStatuses;
  targetLegValue?: LegStatus;
}

export interface GatewayCallResult {
  outcome: 'SUCCESS' | 'FAILED' | 'TIMEOUT';
  httpStatus: number;
  externalRef?: string;
  /** Confirmed status returned by upstream system (only applied when outcome === 'SUCCESS') */
  confirmedStatus?: LegStatus;
  errorMessage?: string;
  rawRequest: Record<string, unknown>;
  rawResponse: Record<string, unknown>;
}

export interface OutcomeCheckResult {
  status: 'SUCCEEDED' | 'NOT_FOUND' | 'STILL_PENDING';
  externalRef?: string;
  confirmedStatus?: LegStatus;
  rawRequest: Record<string, unknown>;
  rawResponse: Record<string, unknown>;
}

export interface UpstreamGateway {
  fetchLatestStatuses(txnId: string, fallback: FourWayStatuses): Promise<FourWayStatuses>;
  executeStep(step: ActionStepType, ctx: GatewayCallContext): Promise<GatewayCallResult>;
  checkStepOutcome(
    step: ActionStepType,
    idempotencyKey: string,
    txnId: string
  ): Promise<OutcomeCheckResult>;
}

/**
 * Default in-memory simulated upstream gateway for local development.
 * Tracks executed idempotency keys so outcome checks return deterministic results.
 */
export class MockUpstreamGateway implements UpstreamGateway {
  private readonly executed = new Map<string, { externalRef: string; confirmedStatus?: LegStatus }>();
  private readonly liveStatuses = new Map<string, FourWayStatuses>();

  setLiveStatuses(txnId: string, statuses: FourWayStatuses): void {
    this.liveStatuses.set(txnId, { ...statuses });
  }

  async fetchLatestStatuses(txnId: string, fallback: FourWayStatuses): Promise<FourWayStatuses> {
    const live = this.liveStatuses.get(txnId);
    if (live) return { ...live };
    return { ...fallback };
  }

  async executeStep(step: ActionStepType, ctx: GatewayCallContext): Promise<GatewayCallResult> {
    const rawRequest: Record<string, unknown> = {
      idempotencyKey: ctx.idempotencyKey,
      txnId: ctx.txnId,
      rrn: ctx.rrn,
      amount: ctx.amount,
      requestedBy: ctx.requestedBy,
      remark: ctx.comment,
    };

    const existing = this.executed.get(ctx.idempotencyKey);
    if (existing) {
      return {
        outcome: 'SUCCESS',
        httpStatus: 200,
        externalRef: existing.externalRef,
        confirmedStatus: existing.confirmedStatus,
        rawRequest,
        rawResponse: { status: 'ALREADY_PROCESSED', ref: existing.externalRef, legStatus: existing.confirmedStatus },
      };
    }

    const prefix = step.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6);
    const externalRef = `${prefix}-${Date.now().toString().slice(-6)}`;

    let confirmedStatus: LegStatus | undefined;
    if (ctx.targetLegValue) {
      confirmedStatus = ctx.targetLegValue;
    } else if (step === 'mw_update' || step === 'wallet_complete' || step === 'switch_recheck') {
      confirmedStatus = 'Success';
    }

    this.executed.set(ctx.idempotencyKey, { externalRef, confirmedStatus });

    // Reflect confirmed leg update in mock upstream status store
    const current = { ...(this.liveStatuses.get(ctx.txnId) ?? ctx.currentStatuses) };
    if (ctx.updatesLeg && confirmedStatus) {
      current[ctx.updatesLeg] = confirmedStatus;
    } else {
      if (step === 'mw_update' && confirmedStatus) current.middleware = confirmedStatus;
      if (step === 'wallet_complete' && confirmedStatus) current.wallet = confirmedStatus;
      if (step === 'switch_recheck' && confirmedStatus) current.switch = confirmedStatus;
    }
    this.liveStatuses.set(ctx.txnId, current);

    return {
      outcome: 'SUCCESS',
      httpStatus: 200,
      externalRef,
      confirmedStatus,
      rawRequest,
      rawResponse: {
        status: 'SUCCESS',
        ref: externalRef,
        legStatus: confirmedStatus ?? null,
        processedAt: new Date().toISOString(),
      },
    };
  }

  async checkStepOutcome(
    step: ActionStepType,
    idempotencyKey: string,
    txnId: string
  ): Promise<OutcomeCheckResult> {
    const rawRequest = { step, idempotencyKey, txnId };
    const found = this.executed.get(idempotencyKey);
    if (found) {
      return {
        status: 'SUCCEEDED',
        externalRef: found.externalRef,
        confirmedStatus: found.confirmedStatus,
        rawRequest,
        rawResponse: { status: 'FOUND_SUCCEEDED', ref: found.externalRef, legStatus: found.confirmedStatus },
      };
    }
    return {
      status: 'NOT_FOUND',
      rawRequest,
      rawResponse: { status: 'NOT_FOUND' },
    };
  }
}
