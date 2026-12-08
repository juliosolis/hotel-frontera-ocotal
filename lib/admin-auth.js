const cookieName = '__Host-hotel-admin';
const duration = 8 * 60 * 60;
const hex64 = /^[a-f0-9]{64}$/;
const encoder = new TextEncoder();

function bytes(value) {
  return Uint8Array.from(value.match(/../g), (pair) => Number.parseInt(pair, 16));
}

function hex(value) {
  return Array.from(new Uint8Array(value), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function seconds() {
  return Math.floor(Date.now() / 1000);
}

export function adminConfig(env) {
  try {
    const { key, proof } = JSON.parse(env.ADMIN_AUTH);
    if (typeof key === 'string' && hex64.test(key) && typeof proof === 'string' && hex64.test(proof)) {
      return { key, proof };
    }
  } catch {
    // An absent or malformed secret keeps the panel unavailable.
  }
  return null;
}

function signingKey(config) {
  return crypto.subtle.importKey('raw', bytes(config.key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function passwordMatches(config, password) {
  if (typeof password !== 'string' || !/^[a-zA-Z0-9_-]{43}$/.test(password)) return false;
  return crypto.subtle.verify('HMAC', await signingKey(config), bytes(config.proof), encoder.encode('password:' + password));
}

function cookie(value, maxAge) {
  return cookieName + '=' + value + '; Path=/; Max-Age=' + maxAge + '; Secure; HttpOnly; SameSite=Strict';
}

export async function newSession(config) {
  const payload = (seconds() + duration) + '.' + hex(crypto.getRandomValues(new Uint8Array(16)));
  const signature = await crypto.subtle.sign('HMAC', await signingKey(config), encoder.encode('session:' + payload));
  return cookie(payload + '.' + hex(signature), duration);
}

export function clearSession() {
  return cookie('', 0);
}

export async function validSession(config, request) {
  const value = (request.headers.get('Cookie') || '').split(/;\s*/)
    .find((part) => part.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
  const token = /^(\d{1,12}\.[a-f0-9]{32})\.([a-f0-9]{64})$/.exec(value || '');
  if (!token || Number(token[1].split('.')[0]) <= seconds()) return false;
  return crypto.subtle.verify('HMAC', await signingKey(config), bytes(token[2]), encoder.encode('session:' + token[1]));
}
