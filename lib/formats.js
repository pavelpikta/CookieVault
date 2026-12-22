/**
 * Cookie serializers and auto-detecting parsers.
 * Supports: JSON, Cookie Header string, Netscape cookies.txt, and cURL snippet.
 */

import { normalizeSameSite } from './cookies.js';

function cleanCookieForJson(cookie) {
  const obj = {
    name: cookie.name,
    value: cookie.value,
    domain: cookie.domain,
    path: cookie.path || '/',
    secure: Boolean(cookie.secure),
    httpOnly: Boolean(cookie.httpOnly),
    sameSite: normalizeSameSite(cookie.sameSite),
    hostOnly: Boolean(cookie.hostOnly),
    session: Boolean(cookie.session),
  };
  if (typeof cookie.expirationDate === 'number' && !cookie.session) {
    obj.expirationDate = cookie.expirationDate;
  }
  if (cookie.storeId) {
    obj.storeId = cookie.storeId;
  }
  return obj;
}

export function toJson(cookies, pretty = true) {
  const cleaned = cookies.map(cleanCookieForJson);
  return JSON.stringify(cleaned, null, pretty ? 2 : 0);
}

export function toSingleJson(cookie, pretty = true) {
  return JSON.stringify(cleanCookieForJson(cookie), null, pretty ? 2 : 0);
}

export function toHeaderString(cookies) {
  return cookies.map((c) => `${c.name}=${c.value}`).join('; ');
}

export function toSingleHeader(cookie) {
  return `${cookie.name}=${cookie.value}`;
}

export function toNetscape(cookies) {
  const lines = [
    '# Netscape HTTP Cookie File',
    '# Exported by CookieVault',
    '',
  ];
  for (const c of cookies) {
    const domain = c.domain || '';
    const includeSubdomains = domain.startsWith('.') ? 'TRUE' : 'FALSE';
    const path = c.path || '/';
    const secure = c.secure ? 'TRUE' : 'FALSE';
    const expiry = c.session || typeof c.expirationDate !== 'number'
      ? '0'
      : String(Math.floor(c.expirationDate));
    const name = c.name || '';
    const value = c.value ?? '';
    lines.push([domain, includeSubdomains, path, secure, expiry, name, value].join('\t'));
  }
  return lines.join('\n');
}

function escapeSingleQuotes(str) {
  return String(str).replace(/'/g, "'\\''");
}

export function toCurl(url, cookies) {
  const header = toHeaderString(cookies);
  const safeUrl = escapeSingleQuotes(url || 'https://example.com');
  const safeHeader = escapeSingleQuotes(header);
  return `curl '${safeUrl}' \\\n  -H 'Cookie: ${safeHeader}'`;
}

function mapSameSitePlaywright(value) {
  const v = normalizeSameSite(value);
  if (v === 'no_restriction') return 'None';
  if (v === 'strict') return 'Strict';
  return 'Lax';
}

export function toPlaywright(cookies) {
  const state = {
    cookies: cookies.map((c) => ({
      name: c.name,
      value: c.value ?? '',
      domain: c.domain || '',
      path: c.path || '/',
      expires: c.session || typeof c.expirationDate !== 'number' ? -1 : c.expirationDate,
      httpOnly: Boolean(c.httpOnly),
      secure: Boolean(c.secure),
      sameSite: mapSameSitePlaywright(c.sameSite),
    })),
    origins: [],
  };
  return JSON.stringify(state, null, 2);
}

export function toFetch(url, cookies) {
  const header = toHeaderString(cookies);
  return `await fetch(${JSON.stringify(url || 'https://example.com')}, {\n  headers: {\n    Cookie: ${JSON.stringify(header)},\n  },\n});`;
}

export function toPythonRequests(url, cookies) {
  const dictLines = cookies.map(
    (c) => `    ${JSON.stringify(c.name)}: ${JSON.stringify(c.value ?? '')},`
  );
  return `import requests\n\ncookies = {\n${dictLines.join('\n')}\n}\n\nresp = requests.get(${JSON.stringify(url || 'https://example.com')}, cookies=cookies)\nprint(resp.status_code)`;
}

export function toHttpie(url, cookies) {
  const header = toHeaderString(cookies);
  const safeUrl = escapeSingleQuotes(url || 'https://example.com');
  const safeHeader = escapeSingleQuotes(header);
  return `http GET '${safeUrl}' 'Cookie:${safeHeader}'`;
}

export function getHeaderByteSize(cookies) {
  const header = toHeaderString(cookies);
  return new TextEncoder().encode(header).length;
}

export function formatByType(type, cookies, url) {
  switch (type) {
    case 'header':
      return toHeaderString(cookies);
    case 'netscape':
      return toNetscape(cookies);
    case 'curl':
      return toCurl(url, cookies);
    case 'playwright':
      return toPlaywright(cookies);
    case 'fetch':
      return toFetch(url, cookies);
    case 'python':
      return toPythonRequests(url, cookies);
    case 'httpie':
      return toHttpie(url, cookies);
    case 'json':
    default:
      return toJson(cookies, true);
  }
}

export function getExportExtension(type) {
  switch (type) {
    case 'netscape':
    case 'header':
      return 'txt';
    case 'curl':
    case 'httpie':
      return 'sh';
    case 'fetch':
      return 'js';
    case 'python':
      return 'py';
    case 'playwright':
    case 'json':
    default:
      return 'json';
  }
}

/**
 * Normalize a parsed JSON cookie object into Chrome-compatible fields.
 */
function normalizeJsonCookie(raw, fallbackUrl) {
  if (!raw || typeof raw !== 'object' || !raw.name) {
    return null;
  }

  let domain = raw.domain || '';
  if (!domain && fallbackUrl) {
    try {
      domain = new URL(fallbackUrl).hostname;
    } catch {
      domain = '';
    }
  }

  const result = {
    name: String(raw.name),
    value: String(raw.value ?? ''),
    domain: String(domain),
    path: raw.path ? String(raw.path) : '/',
    secure: Boolean(raw.secure),
    httpOnly: Boolean(raw.httpOnly),
    sameSite: normalizeSameSite(raw.sameSite),
    hostOnly: typeof raw.hostOnly === 'boolean' ? raw.hostOnly : !String(domain).startsWith('.'),
  };

  // Support both expirationDate (Chrome/Cookie-Editor) and expires (Playwright/Puppeteer)
  const expRaw = raw.expirationDate ?? raw.expires;
  if (raw.session === true || expRaw === undefined || expRaw === null || expRaw === -1 || expRaw === 0) {
    result.session = true;
  } else if (typeof expRaw === 'number' && Number.isFinite(expRaw)) {
    result.expirationDate = expRaw > 1e12 ? expRaw / 1000 : expRaw;
    result.session = false;
  } else if (typeof expRaw === 'string') {
    const parsedTime = Date.parse(expRaw);
    if (Number.isFinite(parsedTime)) {
      result.expirationDate = parsedTime / 1000;
      result.session = false;
    } else {
      result.session = true;
    }
  } else {
    result.session = true;
  }

  return result;
}

function parseNetscape(text) {
  const cookies = [];
  const errors = [];
  const lines = text.split(/\r?\n/);

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line || (line.startsWith('#') && !line.startsWith('#HttpOnly_'))) return;

    let httpOnly = false;
    let working = line;
    if (working.startsWith('#HttpOnly_')) {
      httpOnly = true;
      working = working.slice('#HttpOnly_'.length);
    }

    const parts = working.split('\t');
    if (parts.length < 7) {
      errors.push(`Line ${idx + 1}: expected 7 tab-separated fields.`);
      return;
    }

    const [domain, , path, secureStr, expiryStr, name, ...rest] = parts;
    const value = rest.join('\t');
    const expiryNum = Number(expiryStr);
    const isSession = !Number.isFinite(expiryNum) || expiryNum <= 0;

    cookies.push({
      name,
      value,
      domain,
      path: path || '/',
      secure: secureStr.toUpperCase() === 'TRUE',
      httpOnly,
      sameSite: 'unspecified',
      hostOnly: !domain.startsWith('.'),
      session: isSession,
      ...(isSession ? {} : { expirationDate: expiryNum }),
    });
  });

  return { format: 'netscape', cookies, errors };
}

function parseHeaderString(text, fallbackUrl) {
  let domain = '';
  let secure = false;
  if (fallbackUrl) {
    try {
      const parsed = new URL(fallbackUrl);
      domain = parsed.hostname;
      secure = parsed.protocol === 'https:';
    } catch {
      domain = '';
    }
  }

  // Allow users to paste a full "Cookie: a=1; b=2" header
  const cleaned = text.replace(/^\s*cookie\s*:\s*/i, '').trim();
  const pairs = cleaned.split(';');
  const cookies = [];
  const errors = [];

  for (const pair of pairs) {
    const trimmed = pair.trim();
    if (!trimmed) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) {
      errors.push(`Skipped invalid pair: "${trimmed.slice(0, 30)}"`);
      continue;
    }
    const name = trimmed.slice(0, eqIdx).trim();
    const value = trimmed.slice(eqIdx + 1).trim();
    cookies.push({
      name,
      value,
      domain,
      path: '/',
      secure,
      httpOnly: false,
      sameSite: 'unspecified',
      hostOnly: true,
      session: true,
    });
  }

  return { format: 'header', cookies, errors };
}

/**
 * Automatically detect input format (JSON, Netscape, or Cookie Header) and parse cookies.
 */
export function detectAndParse(rawText, fallbackUrl = null) {
  const text = (rawText || '').trim();
  if (!text) {
    return { format: 'unknown', cookies: [], errors: [] };
  }

  // 1. JSON array or object
  if (text.startsWith('[') || text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed) ? parsed : [parsed];
      const cookies = [];
      const errors = [];
      list.forEach((item, idx) => {
        const normalized = normalizeJsonCookie(item, fallbackUrl);
        if (normalized) cookies.push(normalized);
        else errors.push(`Entry ${idx + 1}: missing cookie name.`);
      });
      return { format: 'json', cookies, errors };
    } catch (err) {
      return { format: 'json', cookies: [], errors: [`Invalid JSON: ${err.message}`] };
    }
  }

  // 2. Netscape cookies.txt
  if (
    text.includes('# Netscape') ||
    text.includes('#HttpOnly_') ||
    text.split(/\r?\n/).some((line) => line.split('\t').length >= 7)
  ) {
    return parseNetscape(text);
  }

  // 3. Header string fallback
  if (text.includes('=')) {
    return parseHeaderString(text, fallbackUrl);
  }

  return {
    format: 'unknown',
    cookies: [],
    errors: ['Could not detect format. Paste JSON, Netscape cookies.txt, or name=value pairs.'],
  };
}
