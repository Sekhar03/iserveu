export type LegStatus = 'Success' | 'Pending' | 'Inprogress' | 'Failed' | 'N/A';

export type RuleCode =
  | 'MATCHED'
  | 'CREDIT_ADJ'
  | 'MW_SYNC'
  | 'WALLET_SYNC'
  | 'URCS_RET'
  | 'URCS_TCC'
  | 'SWITCH_SYNC'
  | 'MANUAL_REVIEW';

export type ActionStepType =
  | 'mw_update'
  | 'switch_update'
  | 'credit_adjustment'
  | 'wallet_complete'
  | 'urcs_ret'
  | 'urcs_tcc'
  | 'switch_recheck';

export type MatrixCaseStatus =
  | 'Closed'
  | 'Credit Adj Pending'
  | 'MW Update Pending'
  | 'Wallet Pending'
  | 'RET Pending'
  | 'RET Raised'
  | 'TCC Pending'
  | 'TCC Raised'
  | 'Recheck Pending'
  | 'Manual Review';

export interface FourWayStatuses {
  npci: string;
  switch: string;
  middleware: string;
  wallet: string;
}

export interface RuleStepDefinition {
  step: ActionStepType;
  label: string;
  endpoint: string;
  /** Which leg is updated to Success only after this step's API confirms success */
  updatesLeg?: keyof FourWayStatuses;
  /** Target value for updatesLeg when confirmed by API */
  targetLegValue?: LegStatus;
  /** Whether duplicate execution for the same txnId is strictly forbidden */
  preventDuplicate: boolean;
  /** If set, cannot be raised when any conflicting step is already raised/in-flight/timeout_unknown */
  mutuallyExclusiveWith?: ActionStepType[];
}

export interface ExceptionRuleConfig {
  id: string;
  npci: LegStatus;
  switch: LegStatus;
  middleware: LegStatus;
  wallet: LegStatus;
  code: RuleCode;
  caseStatus: MatrixCaseStatus;
  actionLabel: string;
  description: string;
  manualAllowed: boolean;
  requiresOtp: boolean;
  steps: RuleStepDefinition[];
  /** Case status after all steps confirm success. Null means re-evaluate matrix (SWITCH_SYNC). */
  successCaseStatus: MatrixCaseStatus | null;
}

export const MANUAL_REVIEW_RULE: ExceptionRuleConfig = {
  id: 'RULE_MANUAL_REVIEW',
  npci: 'N/A',
  switch: 'N/A',
  middleware: 'N/A',
  wallet: 'N/A',
  code: 'MANUAL_REVIEW',
  caseStatus: 'Manual Review',
  actionLabel: 'Manual review required',
  description: 'Combination is not in the rule matrix. Automated actions are disabled; do not guess.',
  manualAllowed: false,
  requiresOtp: false,
  steps: [],
  successCaseStatus: null,
};

/**
 * Single authoritative exception handling matrix.
 * All backend and frontend logic reads from this table — no scattered if/else guessing.
 */
export const EXCEPTION_RULE_MATRIX: readonly ExceptionRuleConfig[] = [
  {
    id: 'RULE_MATCHED',
    npci: 'Success',
    switch: 'Success',
    middleware: 'Success',
    wallet: 'Success',
    code: 'MATCHED',
    caseStatus: 'Closed',
    actionLabel: 'None',
    description: 'All four system statuses are Success. Case is closed with no action required.',
    manualAllowed: false,
    requiresOtp: false,
    steps: [],
    successCaseStatus: 'Closed',
  },
  {
    id: 'RULE_CREDIT_ADJ',
    npci: 'Success',
    switch: 'Success',
    middleware: 'Inprogress',
    wallet: 'N/A',
    code: 'CREDIT_ADJ',
    caseStatus: 'Credit Adj Pending',
    actionLabel: 'Set MW to Success and raise Credit Adjustment',
    description: 'Step 1 updates Middleware to Success. Step 2 raises Credit Adjustment after Step 1 confirms.',
    manualAllowed: true,
    requiresOtp: true,
    steps: [
      {
        step: 'mw_update',
        label: 'Set Middleware to Success',
        endpoint: '/api/v1/recon/middleware-status',
        updatesLeg: 'middleware',
        targetLegValue: 'Success',
        preventDuplicate: false,
      },
      {
        step: 'credit_adjustment',
        label: 'Raise Credit Adjustment',
        endpoint: '/api/v1/recon/credit-adjustment',
        preventDuplicate: true,
      },
    ],
    successCaseStatus: 'Closed',
  },
  {
    id: 'RULE_MW_SYNC',
    npci: 'Success',
    switch: 'Success',
    middleware: 'Inprogress',
    wallet: 'Success',
    code: 'MW_SYNC',
    caseStatus: 'MW Update Pending',
    actionLabel: 'Set MW to Success',
    description: 'Updates Middleware status to Success to match NPCI, Switch, and Wallet.',
    manualAllowed: true,
    requiresOtp: true,
    steps: [
      {
        step: 'mw_update',
        label: 'Set Middleware to Success',
        endpoint: '/api/v1/recon/middleware-status',
        updatesLeg: 'middleware',
        targetLegValue: 'Success',
        preventDuplicate: false,
      },
    ],
    successCaseStatus: 'Closed',
  },
  {
    id: 'RULE_WALLET_SYNC',
    npci: 'Success',
    switch: 'Success',
    middleware: 'Success',
    wallet: 'N/A',
    code: 'WALLET_SYNC',
    caseStatus: 'Wallet Pending',
    actionLabel: 'Complete wallet operation',
    description: 'Completes the wallet posting operation and sets Wallet status to Success once confirmed.',
    manualAllowed: true,
    requiresOtp: true,
    steps: [
      {
        step: 'wallet_complete',
        label: 'Complete Wallet Operation',
        endpoint: '/api/v1/recon/wallet-complete',
        updatesLeg: 'wallet',
        targetLegValue: 'Success',
        preventDuplicate: true,
      },
    ],
    successCaseStatus: 'Closed',
  },
  {
    id: 'RULE_URCS_RET_PENDING',
    npci: 'Pending',
    switch: 'Pending',
    middleware: 'Inprogress',
    wallet: 'N/A',
    code: 'URCS_RET',
    caseStatus: 'RET Pending',
    actionLabel: 'Set Switch & MW to Failed and raise RET in URCS',
    description: 'Step 1 sets Switch to Failed. Step 2 sets Middleware to Failed. Step 3 raises RET in URCS and automatically sets NPCI to Failed.',
    manualAllowed: true,
    requiresOtp: true,
    steps: [
      {
        step: 'switch_update',
        label: 'Set Switch to Failed',
        endpoint: '/api/v1/recon/switch-status',
        updatesLeg: 'switch',
        targetLegValue: 'Failed',
        preventDuplicate: false,
      },
      {
        step: 'mw_update',
        label: 'Set Middleware to Failed',
        endpoint: '/api/v1/recon/middleware-status',
        updatesLeg: 'middleware',
        targetLegValue: 'Failed',
        preventDuplicate: false,
      },
      {
        step: 'urcs_ret',
        label: 'Raise RET in URCS (NPCI → Failed)',
        endpoint: '/api/v1/recon/urcs/ret',
        updatesLeg: 'npci',
        targetLegValue: 'Failed',
        preventDuplicate: true,
        mutuallyExclusiveWith: ['urcs_tcc'],
      },
    ],
    successCaseStatus: 'RET Raised',
  },
  {
    id: 'RULE_URCS_RET_FAILED',
    npci: 'Success',
    switch: 'Failed',
    middleware: 'Failed',
    wallet: 'N/A',
    code: 'URCS_RET',
    caseStatus: 'RET Pending',
    actionLabel: 'Raise RET in URCS',
    description: 'Raises RET in URCS portal. Cannot be raised if TCC already exists for this transaction.',
    manualAllowed: true,
    requiresOtp: true,
    steps: [
      {
        step: 'urcs_ret',
        label: 'Raise RET in URCS',
        endpoint: '/api/v1/recon/urcs/ret',
        preventDuplicate: true,
        mutuallyExclusiveWith: ['urcs_tcc'],
      },
    ],
    successCaseStatus: 'RET Raised',
  },
  {
    id: 'RULE_URCS_TCC',
    npci: 'Pending',
    switch: 'Success',
    middleware: 'Success',
    wallet: 'Success',
    code: 'URCS_TCC',
    caseStatus: 'TCC Pending',
    actionLabel: 'Raise TCC in URCS',
    description: 'Raises TCC in URCS portal. Cannot be raised if RET already exists for this transaction.',
    manualAllowed: true,
    requiresOtp: true,
    steps: [
      {
        step: 'urcs_tcc',
        label: 'Raise TCC in URCS',
        endpoint: '/api/v1/recon/urcs/tcc',
        preventDuplicate: true,
        mutuallyExclusiveWith: ['urcs_ret'],
      },
    ],
    successCaseStatus: 'TCC Raised',
  },
  {
    id: 'RULE_SWITCH_SYNC',
    npci: 'Success',
    switch: 'Pending',
    middleware: 'Success',
    wallet: 'Success',
    code: 'SWITCH_SYNC',
    caseStatus: 'Recheck Pending',
    actionLabel: 'Recheck Switch status; no manual action',
    description: 'Queries Switch for the latest transaction status and re-evaluates the matrix. No manual override.',
    manualAllowed: false,
    requiresOtp: true,
    steps: [
      {
        step: 'switch_recheck',
        label: 'Recheck Switch Status',
        endpoint: '/api/v1/recon/switch-recheck',
        updatesLeg: 'switch',
        preventDuplicate: false,
      },
    ],
    successCaseStatus: null,
  },
] as const;

function normalizeLeg(value: string | undefined | null): string {
  return (value ?? '').trim().toLowerCase();
}

/**
 * Exact matrix lookup. Any combination not present returns MANUAL_REVIEW_RULE.
 */
export function resolveExceptionRule(statuses: FourWayStatuses): ExceptionRuleConfig {
  const n = normalizeLeg(statuses.npci);
  const sw = normalizeLeg(statuses.switch);
  const mw = normalizeLeg(statuses.middleware);
  const wl = normalizeLeg(statuses.wallet);

  const match = EXCEPTION_RULE_MATRIX.find(
    (rule) =>
      normalizeLeg(rule.npci) === n &&
      normalizeLeg(rule.switch) === sw &&
      normalizeLeg(rule.middleware) === mw &&
      normalizeLeg(rule.wallet) === wl
  );

  return match ?? MANUAL_REVIEW_RULE;
}

export function getRuleByCode(code: RuleCode): ExceptionRuleConfig {
  return EXCEPTION_RULE_MATRIX.find((r) => r.code === code) ?? MANUAL_REVIEW_RULE;
}
