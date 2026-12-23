import { UserSession } from '../types';
import type {
  ExecuteActionResult,
  ReconcileStepResult,
  ServerAuditLog,
  ServerExceptionCase,
} from '../../server/caseService';
import type { ActionStepType, ExceptionRuleConfig } from '../../shared/exceptionRules';

export interface OtpRequestResponse {
  ok: boolean;
  challengeId: string;
  expiresAt: string;
  expiresInSeconds: number;
  maxAttempts: number;
  resendCooldownSeconds: number;
  maskedDestination: string;
  devOtpHint?: string;
  message?: string;
}

function authHeaders(userSession: UserSession): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'x-user-id': userSession.id || 'user-admin',
    'x-user-name': userSession.name || 'NSDL Admin',
    'x-user-email': userSession.username || 'admin@iserveu.in',
    'x-user-role': userSession.role || 'Admin',
  };
}

export async function fetchRules(): Promise<ExceptionRuleConfig[]> {
  const res = await fetch('/api/v1/rules');
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to load exception rules');
  return data.rules;
}

export async function fetchCases(): Promise<ServerExceptionCase[]> {
  const res = await fetch('/api/v1/cases');
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to load cases');
  return data.cases;
}

export async function requestCaseOtp(
  caseId: string,
  userSession: UserSession
): Promise<OtpRequestResponse> {
  const res = await fetch(`/api/v1/cases/${encodeURIComponent(caseId)}/otp`, {
    method: 'POST',
    headers: authHeaders(userSession),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Failed to send OTP');
  }
  return data;
}

export async function executeCaseAction(
  caseId: string,
  payload: { challengeId: string; otpCode: string; comment: string },
  userSession: UserSession
): Promise<ExecuteActionResult> {
  const res = await fetch(`/api/v1/cases/${encodeURIComponent(caseId)}/execute`, {
    method: 'POST',
    headers: authHeaders(userSession),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  return data as ExecuteActionResult;
}

export async function reconcileCaseStep(
  caseId: string,
  step: ActionStepType,
  userSession: UserSession
): Promise<ReconcileStepResult> {
  const res = await fetch(
    `/api/v1/cases/${encodeURIComponent(caseId)}/steps/${encodeURIComponent(step)}/reconcile`,
    {
      method: 'POST',
      headers: authHeaders(userSession),
    }
  );
  const data = await res.json();
  return data as ReconcileStepResult;
}

export async function fetchCaseAuditLogs(caseId?: string): Promise<ServerAuditLog[]> {
  const qs = caseId ? `?caseId=${encodeURIComponent(caseId)}` : '';
  const res = await fetch(`/api/v1/audit-logs${qs}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to load audit logs');
  return data.logs;
}
