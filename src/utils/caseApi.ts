import { UserSession } from '../types';
import type {
  ExecuteActionResult,
  ReconcileStepResult,
  ServerAuditLog,
  ServerExceptionCase,
} from '../../server/caseService';
import type { ActionStepType, ExceptionRuleConfig } from '../../shared/exceptionRules';
import { browserFallbackStore } from './caseFallbackEngine';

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

let useLocalFallback = false;

async function fetchJsonOrNull<T>(
  url: string,
  init?: RequestInit
): Promise<{ ok: boolean; status: number; data: T } | null> {
  if (useLocalFallback) return null;
  try {
    const res = await fetch(url, init);
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      // Static host (e.g. Vercel/Netlify) returned plain text / HTML instead of API JSON
      useLocalFallback = true;
      return null;
    }
    const data = (await res.json()) as T;
    return { ok: res.ok, status: res.status, data };
  } catch {
    useLocalFallback = true;
    return null;
  }
}

export async function fetchRules(): Promise<ExceptionRuleConfig[]> {
  const result = await fetchJsonOrNull<{ rules: ExceptionRuleConfig[]; message?: string }>(
    '/api/v1/rules'
  );
  if (!result) return browserFallbackStore.listRules();
  if (!result.ok) throw new Error(result.data.message || 'Failed to load exception rules');
  return result.data.rules;
}

export async function fetchCases(): Promise<ServerExceptionCase[]> {
  const result = await fetchJsonOrNull<{ cases: ServerExceptionCase[]; message?: string }>(
    '/api/v1/cases'
  );
  if (!result) return browserFallbackStore.listCases();
  if (!result.ok) throw new Error(result.data.message || 'Failed to load cases');
  return result.data.cases;
}

export async function requestCaseOtp(
  caseId: string,
  userSession: UserSession
): Promise<OtpRequestResponse> {
  const result = await fetchJsonOrNull<OtpRequestResponse>(
    `/api/v1/cases/${encodeURIComponent(caseId)}/otp`,
    {
      method: 'POST',
      headers: authHeaders(userSession),
    }
  );
  if (!result) return browserFallbackStore.requestOtp(caseId, userSession);
  if (!result.ok) throw new Error(result.data.message || 'Failed to send OTP');
  return result.data;
}

export async function executeCaseAction(
  caseId: string,
  payload: { challengeId: string; otpCode: string; comment: string },
  userSession: UserSession
): Promise<ExecuteActionResult> {
  const result = await fetchJsonOrNull<ExecuteActionResult>(
    `/api/v1/cases/${encodeURIComponent(caseId)}/execute`,
    {
      method: 'POST',
      headers: authHeaders(userSession),
      body: JSON.stringify(payload),
    }
  );
  if (!result) return browserFallbackStore.execute(caseId, payload, userSession);
  return result.data;
}

export async function reconcileCaseStep(
  caseId: string,
  step: ActionStepType,
  userSession: UserSession
): Promise<ReconcileStepResult> {
  const result = await fetchJsonOrNull<ReconcileStepResult>(
    `/api/v1/cases/${encodeURIComponent(caseId)}/steps/${encodeURIComponent(step)}/reconcile`,
    {
      method: 'POST',
      headers: authHeaders(userSession),
    }
  );
  if (!result) return browserFallbackStore.reconcile(caseId, step);
  return result.data;
}

export async function fetchCaseAuditLogs(caseId?: string): Promise<ServerAuditLog[]> {
  const qs = caseId ? `?caseId=${encodeURIComponent(caseId)}` : '';
  const result = await fetchJsonOrNull<{ logs: ServerAuditLog[]; message?: string }>(
    `/api/v1/audit-logs${qs}`
  );
  if (!result) return browserFallbackStore.listLogs(caseId);
  if (!result.ok) throw new Error(result.data.message || 'Failed to load audit logs');
  return result.data.logs;
}
