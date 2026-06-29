import speakeasy from 'speakeasy';
import QRCode from 'qrcode';

export interface TOTPEnrollment {
  secret: string;
  qrCodeUrl: string;
}

export async function generateTOTPSecret(email: string): Promise<TOTPEnrollment> {
  const secret = speakeasy.generateSecret({
    name: `QueryCraft AI (${email})`,
    issuer: 'QueryCraft AI'
  });

  const otpauthUrl = secret.otpauth_url || '';
  const qrCodeUrl = await QRCode.toDataURL(otpauthUrl);

  return {
    secret: secret.base32,
    qrCodeUrl
  };
}

export function verifyTOTPToken(secret: string, token: string): boolean {
  return speakeasy.totp.verify({
    secret,
    encoding: 'base32',
    token,
    window: 1 // Allow 30s clock drift
  });
}
