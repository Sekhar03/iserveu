const SENSITIVE_KEY_PATTERN = /(otp|pin|password|passwd|secret|token|authorization|cookie|mobile|phone|account|aadhaar|aadhar|pan|vpa|card|cvv)/i;

function maskStringValue(key: string, value: string): string {
  if (/otp|pin|password|passwd|secret|token|authorization|cookie|cvv/i.test(key)) {
    return '***REDACTED***';
  }
  if (/mobile|phone/i.test(key)) {
    const digits = value.replace(/\D/g, '');
    if (digits.length <= 4) return '****';
    return `${'*'.repeat(Math.max(0, digits.length - 4))}${digits.slice(-4)}`;
  }
  if (/account|aadhaar|aadhar|pan|card/i.test(key)) {
    if (value.length <= 4) return '****';
    return `${'*'.repeat(Math.max(0, value.length - 4))}${value.slice(-4)}`;
  }
  if (/vpa/i.test(key) && value.includes('@')) {
    const [local, domain] = value.split('@');
    const prefix = local.slice(0, 2);
    return `${prefix}***@${domain}`;
  }
  return '***REDACTED***';
}

export function maskSensitiveData<T>(input: T): T {
  if (input === null || input === undefined) return input;
  if (Array.isArray(input)) {
    return input.map((item) => maskSensitiveData(item)) as unknown as T;
  }
  if (typeof input === 'object') {
    const output: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        output[key] =
          typeof val === 'string'
            ? maskStringValue(key, val)
            : val === null || val === undefined
            ? val
            : '***REDACTED***';
      } else {
        output[key] = maskSensitiveData(val);
      }
    }
    return output as T;
  }
  return input;
}

export function maskMobile(mobile?: string): string {
  if (!mobile) return '+91 ******3210';
  const digits = mobile.replace(/\D/g, '');
  if (digits.length < 4) return '+91 ******3210';
  return `+91 ******${digits.slice(-4)}`;
}
