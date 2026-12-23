import express from 'express';
import { ActionStepType } from '../shared/exceptionRules.ts';
import { CaseManagerService, SeedCaseInput } from './caseService.ts';
import { EXCEPTION_RULE_MATRIX } from '../shared/exceptionRules.ts';

const PORT = Number(process.env.API_PORT || 3001);
const IS_PROD = process.env.NODE_ENV === 'production';

export const caseService = new CaseManagerService();

function seedDefaultCases() {
  const seeds: SeedCaseInput[] = [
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

  for (const s of seeds) {
    caseService.seedCase(s);
  }
}

seedDefaultCases();

export const app = express();
app.use(express.json());

function extractActor(req: express.Request) {
  return {
    userId: String(req.header('x-user-id') || req.body?.userId || 'user-admin'),
    name: String(req.header('x-user-name') || req.body?.userName || 'NSDL Admin'),
    email: String(req.header('x-user-email') || req.body?.userEmail || 'admin@iserveu.in'),
    role: String(req.header('x-user-role') || req.body?.userRole || 'Admin'),
    mobileNumber: req.header('x-user-mobile') || req.body?.mobileNumber || undefined,
  };
}

app.get('/api/v1/health', (_req, res) => {
  res.json({ ok: true, service: 'case-manager-api' });
});

app.get('/api/v1/rules', (_req, res) => {
  res.json({ rules: EXCEPTION_RULE_MATRIX });
});

app.get('/api/v1/cases', (_req, res) => {
  res.json({ cases: caseService.listCases() });
});

app.get('/api/v1/cases/:caseId', (req, res) => {
  const record = caseService.getCase(req.params.caseId);
  if (!record) {
    res.status(404).json({ ok: false, message: 'Case not found' });
    return;
  }
  res.json({ caseRecord: record });
});

app.post('/api/v1/cases/:caseId/otp', (req, res) => {
  try {
    const actor = extractActor(req);
    const result = caseService.requestOtp(req.params.caseId, actor);

    if (!IS_PROD) {
      console.log(`[CaseManager OTP] case=${req.params.caseId} user=${actor.userId} otp=${result.devOtpCode}`);
    }

    const { devOtpCode: _devOtpCode, ...safePayload } = result;
    res.json({
      ok: true,
      ...safePayload,
    });
  } catch (err: any) {
    const status = err?.statusCode || 500;
    res.status(status).json({
      ok: false,
      code: err?.code || 'OTP_REQUEST_FAILED',
      message: err?.message || 'Failed to issue OTP.',
    });
  }
});

app.post('/api/v1/cases/:caseId/execute', async (req, res) => {
  try {
    const actor = extractActor(req);
    const { challengeId, otpCode, comment } = req.body ?? {};
    const result = await caseService.executeAction({
      caseId: req.params.caseId,
      challengeId: String(challengeId || ''),
      otpCode: String(otpCode || ''),
      comment: String(comment || ''),
      actor,
    });
    const httpStatus = result.ok
      ? 200
      : result.code === 'OTP_INVALID'
      ? 401
      : result.code === 'STATUS_DRIFT' ||
        result.code === 'DUPLICATE_BLOCKED' ||
        result.code === 'MUTUAL_EXCLUSION_BLOCKED' ||
        result.code === 'OUTCOME_CHECK_REQUIRED'
      ? 409
      : result.code === 'STEP_TIMEOUT'
      ? 504
      : result.code === 'STEP_FAILED'
      ? 502
      : 400;
    res.status(httpStatus).json(result);
  } catch (err: any) {
    res.status(err?.statusCode || 500).json({
      ok: false,
      message: err?.message || 'Execution failed.',
    });
  }
});

app.post('/api/v1/cases/:caseId/steps/:step/reconcile', async (req, res) => {
  try {
    const actor = extractActor(req);
    const result = await caseService.reconcileTimedOutStep(
      req.params.caseId,
      req.params.step as ActionStepType,
      actor
    );
    res.status(result.ok ? 200 : 202).json(result);
  } catch (err: any) {
    res.status(err?.statusCode || 500).json({
      ok: false,
      message: err?.message || 'Outcome check failed.',
    });
  }
});

app.get('/api/v1/audit-logs', (req, res) => {
  const caseId = typeof req.query.caseId === 'string' ? req.query.caseId : undefined;
  res.json({ logs: caseService.listAuditLogs(caseId) });
});

if (process.argv[1]?.endsWith('index.ts')) {
  app.listen(PORT, () => {
    console.log(`Case Manager API server listening on http://localhost:${PORT}`);
  });
}
