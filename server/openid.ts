import type { ApiRequest } from './http';

const encoder = new TextEncoder();

function secret(): string {
  const value = process.env.STEAM_OPENID_SECRET;
  if (!value || value.length < 32) throw new Error('Configure STEAM_OPENID_SECRET (32 caractères minimum).');
  return value;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function fromBase64Url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4);
  const binary = atob(base64);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function sign(value: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(value));
  return toBase64Url(new Uint8Array(signature));
}

export async function createSignedState(returnTo: string): Promise<string> {
  const payload = toBase64Url(encoder.encode(JSON.stringify({
    returnTo,
    nonce: toBase64Url(crypto.getRandomValues(new Uint8Array(24))),
    exp: Date.now() + 10 * 60 * 1000,
  })));
  return `${payload}.${await sign(payload)}`;
}

export async function verifySignedState(token: string): Promise<{ returnTo: string; exp: number } | null> {
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;
  let valid = false;
  try {
    const key = await crypto.subtle.importKey('raw', encoder.encode(secret()), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    const signatureBytes = fromBase64Url(signature);
    const signatureBuffer = new ArrayBuffer(signatureBytes.byteLength);
    new Uint8Array(signatureBuffer).set(signatureBytes);
    valid = await crypto.subtle.verify('HMAC', key, signatureBuffer, encoder.encode(payload));
  } catch {
    return null;
  }
  if (!valid) return null;
  try {
    const decoded = JSON.parse(new TextDecoder().decode(fromBase64Url(payload))) as { returnTo: string; exp: number };
    if (!decoded.returnTo || decoded.exp < Date.now()) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function cookieValue(req: ApiRequest, name: string): string {
  const cookieHeader = typeof req.headers.cookie === 'string' ? req.headers.cookie : '';
  const part = cookieHeader.split(';').map((item) => item.trim()).find((item) => item.startsWith(`${name}=`));
  return part ? decodeURIComponent(part.slice(name.length + 1)) : '';
}

export function allowedReturnTo(value: string): boolean {
  const allowed = (process.env.STEAM_AUTH_REDIRECT_URLS || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return allowed.includes(value);
}
