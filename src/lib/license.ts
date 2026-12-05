import { ed25519 } from '@noble/curves/ed25519';
import { LICENSE_PUBLIC_KEY_HEX } from './publicKey';

export interface LicensePayload {
  id: string;
  plan: string;
  buyer: string;
  iat: string;
}

export interface LicenseStatus {
  active: boolean;
  preset: boolean;
  key?: string;
  payload?: LicensePayload;
}

export const FREE_LIMITS = {
  maxSlides: 3,
  freeThemeIds: ['swiss-blue', 'editorial-white', 'finance-green'] as const
} as const;

const STORAGE_KEY = 'snapcard_studio_license_v1';
const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  if (clean.length === 0 || clean.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(clean)) {
    throw new Error('Invalid hex public key');
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function base64UrlToBytes(input: string): Uint8Array | null {
  if (!input || !/^[A-Za-z0-9\-_]+$/.test(input)) return null;
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  if (padLen === 3) return null;
  const padded = normalized + '='.repeat(padLen);
  const out: number[] = [];

  for (let i = 0; i < padded.length; i += 4) {
    const c1 = BASE64_CHARS.indexOf(padded[i]);
    const c2 = BASE64_CHARS.indexOf(padded[i + 1]);
    const c3 = padded[i + 2] === '=' ? -1 : BASE64_CHARS.indexOf(padded[i + 2]);
    const c4 = padded[i + 3] === '=' ? -1 : BASE64_CHARS.indexOf(padded[i + 3]);
    if (c1 < 0 || c2 < 0 || (padded[i + 2] !== '=' && c3 < 0) || (padded[i + 3] !== '=' && c4 < 0)) {
      return null;
    }
    out.push((c1 << 2) | (c2 >> 4));
    if (c3 >= 0) out.push(((c2 & 0x0f) << 4) | (c3 >> 2));
    if (c4 >= 0) out.push(((c3 & 0x03) << 6) | c4);
  }
  return new Uint8Array(out);
}

export function verifyLicenseKey(
  rawKey: string,
  publicKeyHex: string = LICENSE_PUBLIC_KEY_HEX
): { valid: boolean; payload?: LicensePayload; error?: string } {
  const trimmed = rawKey.trim();
  if (!trimmed.startsWith('SCARD-')) {
    return { valid: false, error: 'License key must start with SCARD-' };
  }

  const body = trimmed.slice(6);
  const dotIdx = body.indexOf('.');
  if (dotIdx <= 0 || dotIdx !== body.lastIndexOf('.')) {
    return { valid: false, error: 'Malformed license key structure' };
  }

  const payloadBytes = base64UrlToBytes(body.slice(0, dotIdx));
  const sigBytes = base64UrlToBytes(body.slice(dotIdx + 1));
  if (!payloadBytes || !sigBytes || sigBytes.length !== 64) {
    return { valid: false, error: 'Invalid license encoding or signature length' };
  }

  try {
    const pubBytes = hexToBytes(publicKeyHex);
    if (!ed25519.verify(sigBytes, payloadBytes, pubBytes)) {
      return { valid: false, error: 'Invalid license signature' };
    }
    const parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(payloadBytes)) as Partial<LicensePayload>;
    if (
      !parsed ||
      typeof parsed.id !== 'string' ||
      typeof parsed.plan !== 'string' ||
      typeof parsed.buyer !== 'string' ||
      typeof parsed.iat !== 'string'
    ) {
      return { valid: false, error: 'Incomplete license payload' };
    }
    return {
      valid: true,
      payload: { id: parsed.id, plan: parsed.plan, buyer: parsed.buyer, iat: parsed.iat }
    };
  } catch {
    return { valid: false, error: 'Failed to verify license key' };
  }
}

export function isPresetProBuild(): boolean {
  try {
    return import.meta.env?.VITE_PRESET_PRO === 'true';
  } catch {
    return false;
  }
}

export function loadStoredLicense(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function saveStoredLicense(key: string): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, key.trim());
    return true;
  } catch {
    return false;
  }
}

export function clearStoredLicense(): boolean {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function getLicenseStatus(publicKeyHex: string = LICENSE_PUBLIC_KEY_HEX): LicenseStatus {
  if (isPresetProBuild()) {
    return {
      active: true,
      preset: true,
      payload: {
        id: 'OFFLINE-PRO',
        plan: 'PRO',
        buyer: 'Offline Pro Edition',
        iat: '2026'
      }
    };
  }

  const stored = loadStoredLicense();
  if (!stored) return { active: false, preset: false };

  const res = verifyLicenseKey(stored, publicKeyHex);
  if (!res.valid || !res.payload) return { active: false, preset: false };

  return { active: true, preset: false, key: stored, payload: res.payload };
}
