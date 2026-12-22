/**
 * Safe offline decoders & formatters for cookie values.
 * Supports: JWT inspection, URL-decode, JSON pretty-print, and short expiry labels.
 */

function base64UrlToUtf8(segment) {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

export function isJwt(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (trimmed.length < 20) return false;
  const parts = trimmed.split('.');
  if (parts.length !== 3) return false;
  return parts.every((p) => p.length > 0 && /^[A-Za-z0-9\-_]+$/.test(p)) && trimmed.startsWith('eyJ');
}

export function formatRelativeTime(unixSeconds) {
  const nowSec = Date.now() / 1000;
  const diff = Math.round(unixSeconds - nowSec);
  const abs = Math.abs(diff);

  let text;
  if (abs < 60) text = `${abs}s`;
  else if (abs < 3600) text = `${Math.floor(abs / 60)}m`;
  else if (abs < 86400) {
    const h = Math.floor(abs / 3600);
    const m = Math.floor((abs % 3600) / 60);
    text = m > 0 ? `${h}h ${m}m` : `${h}h`;
  } else {
    const d = Math.floor(abs / 86400);
    text = `${d}d`;
  }

  return diff < 0 ? `expired ${text} ago` : `in ${text}`;
}

export function decodeJwt(value) {
  if (!isJwt(value)) return null;
  try {
    const [rawHeader, rawPayload] = value.trim().split('.');
    const header = JSON.parse(base64UrlToUtf8(rawHeader));
    const payload = JSON.parse(base64UrlToUtf8(rawPayload));

    let expInfo = null;
    if (typeof payload.exp === 'number' && Number.isFinite(payload.exp)) {
      const remaining = payload.exp - Date.now() / 1000;
      expInfo = {
        unix: payload.exp,
        dateStr: new Date(payload.exp * 1000).toLocaleString(),
        relative: formatRelativeTime(payload.exp),
        state: remaining <= 0 ? 'expired' : remaining < 3600 ? 'expiring' : 'valid',
      };
    }

    let iatStr = null;
    if (typeof payload.iat === 'number' && Number.isFinite(payload.iat)) {
      iatStr = new Date(payload.iat * 1000).toLocaleString();
    }

    return { header, payload, expInfo, iatStr };
  } catch {
    return null;
  }
}

/**
 * Attempt URL-decoding and/or JSON pretty-printing.
 * Returns null if the value is already plain text with nothing useful to decode.
 */
export function trySmartDecode(value) {
  if (typeof value !== 'string' || !value) return null;

  let working = value;
  let urlDecoded = false;

  if (/%[0-9A-Fa-f]{2}/.test(value)) {
    try {
      const decoded = decodeURIComponent(value);
      if (decoded !== value) {
        working = decoded;
        urlDecoded = true;
      }
    } catch {
      // Leave raw value untouched on malformed percent-encoding.
    }
  }

  const trimmed = working.trim();
  if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
    try {
      const parsed = JSON.parse(trimmed);
      return {
        kind: urlDecoded ? 'URL + JSON' : 'JSON',
        text: JSON.stringify(parsed, null, 2),
      };
    } catch {
      // Not valid JSON; fall through if URL-decoded.
    }
  }

  if (urlDecoded) {
    return {
      kind: 'URL Decoded',
      text: working,
    };
  }

  return null;
}

/**
 * Short expiry badge text for cookie cards.
 */
export function formatExpiryShort(cookie) {
  if (cookie.session || typeof cookie.expirationDate !== 'number') {
    return { label: 'Session', state: 'session' };
  }
  const diff = cookie.expirationDate - Date.now() / 1000;
  if (diff <= 0) return { label: 'Expired', state: 'expired' };
  if (diff < 3600) return { label: `${Math.max(1, Math.floor(diff / 60))}m`, state: 'soon' };
  if (diff < 86400) return { label: `${Math.floor(diff / 3600)}h`, state: 'normal' };
  if (diff < 86400 * 365) return { label: `${Math.floor(diff / 86400)}d`, state: 'normal' };
  return { label: `${(diff / (86400 * 365)).toFixed(1)}y`, state: 'normal' };
}
