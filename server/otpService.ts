import crypto from 'node:crypto';

export interface OtpChallengeRecord {
  challengeId: string;
  caseId: string;
  userId: string;
  otpHash: string;
  expiresAt: number;
  attemptsUsed: number;
  maxAttempts: number;
  consumedAt: number | null;
  locked: boolean;
  createdAt: number;
  resendAvailableAt: number;
}

export interface OtpIssueResult {
  challengeId: string;
  expiresAt: string;
  expiresInSeconds: number;
  maxAttempts: number;
  resendCooldownSeconds: number;
  /** Only populated for server-side logging / unit tests. Never expose in production HTTP responses. */
  devOtpCode?: string;
}

export interface OtpVerifyResult {
  ok: boolean;
  reason?: 'NOT_FOUND' | 'WRONG_USER' | 'ALREADY_CONSUMED' | 'LOCKED' | 'EXPIRED' | 'INVALID_CODE';
  attemptsLeft?: number;
}

export interface OtpServiceOptions {
  ttlMs?: number;
  maxAttempts?: number;
  resendCooldownMs?: number;
  clock?: () => number;
  codeGenerator?: () => string;
}

export class OtpService {
  private readonly challenges = new Map<string, OtpChallengeRecord>();
  private readonly lastIssuedByCaseUser = new Map<string, number>();
  private readonly ttlMs: number;
  private readonly maxAttempts: number;
  private readonly resendCooldownMs: number;
  private readonly clock: () => number;
  private readonly codeGenerator: () => string;

  constructor(options: OtpServiceOptions = {}) {
    this.ttlMs = options.ttlMs ?? 5 * 60 * 1000; // 5 minutes
    this.maxAttempts = options.maxAttempts ?? 3;
    this.resendCooldownMs = options.resendCooldownMs ?? 30 * 1000; // 30 seconds
    this.clock = options.clock ?? (() => Date.now());
    this.codeGenerator =
      options.codeGenerator ?? (() => String(crypto.randomInt(100000, 1000000)));
  }

  private hashCode(challengeId: string, code: string): string {
    return crypto.createHash('sha256').update(`${challengeId}:${code}`).digest('hex');
  }

  issue(caseId: string, userId: string): OtpIssueResult {
    const now = this.clock();
    const key = `${caseId}:${userId}`;
    const lastIssued = this.lastIssuedByCaseUser.get(key) ?? 0;

    if (now - lastIssued < this.resendCooldownMs) {
      const waitSeconds = Math.ceil((this.resendCooldownMs - (now - lastIssued)) / 1000);
      const err = new Error(`OTP recently sent. Please wait ${waitSeconds}s before requesting again.`);
      (err as any).statusCode = 429;
      (err as any).code = 'OTP_COOLDOWN';
      throw err;
    }

    const challengeId = `OTPC-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    const code = this.codeGenerator();
    const expiresAt = now + this.ttlMs;

    const record: OtpChallengeRecord = {
      challengeId,
      caseId,
      userId,
      otpHash: this.hashCode(challengeId, code),
      expiresAt,
      attemptsUsed: 0,
      maxAttempts: this.maxAttempts,
      consumedAt: null,
      locked: false,
      createdAt: now,
      resendAvailableAt: now + this.resendCooldownMs,
    };

    this.challenges.set(challengeId, record);
    this.lastIssuedByCaseUser.set(key, now);

    return {
      challengeId,
      expiresAt: new Date(expiresAt).toISOString(),
      expiresInSeconds: Math.floor(this.ttlMs / 1000),
      maxAttempts: this.maxAttempts,
      resendCooldownSeconds: Math.floor(this.resendCooldownMs / 1000),
      devOtpCode: code,
    };
  }

  verify(challengeId: string, caseId: string, userId: string, submittedCode: string): OtpVerifyResult {
    const record = this.challenges.get(challengeId);
    if (!record || record.caseId !== caseId) {
      return { ok: false, reason: 'NOT_FOUND' };
    }
    if (record.userId !== userId) {
      return { ok: false, reason: 'WRONG_USER' };
    }
    if (record.consumedAt !== null) {
      return { ok: false, reason: 'ALREADY_CONSUMED' };
    }
    if (record.locked) {
      return { ok: false, reason: 'LOCKED', attemptsLeft: 0 };
    }

    const now = this.clock();
    if (now > record.expiresAt) {
      record.locked = true;
      return { ok: false, reason: 'EXPIRED', attemptsLeft: 0 };
    }

    const candidateHash = this.hashCode(challengeId, submittedCode.trim());
    const hashesMatch =
      candidateHash.length === record.otpHash.length &&
      crypto.timingSafeEqual(Buffer.from(candidateHash, 'hex'), Buffer.from(record.otpHash, 'hex'));

    if (!hashesMatch) {
      record.attemptsUsed += 1;
      const attemptsLeft = Math.max(0, record.maxAttempts - record.attemptsUsed);
      if (attemptsLeft === 0) {
        record.locked = true;
        return { ok: false, reason: 'LOCKED', attemptsLeft: 0 };
      }
      return { ok: false, reason: 'INVALID_CODE', attemptsLeft };
    }

    record.consumedAt = now;
    return { ok: true, attemptsLeft: record.maxAttempts - record.attemptsUsed };
  }
}
