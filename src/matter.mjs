// Matter API client: token loading, paced saves, polling until extraction completes. The token is never printed or logged.
import { existsSync, readFileSync } from 'node:fs';

const BASE = 'https://api.getmatter.com/public/v1';
export const SAVE_INTERVAL_MS = 6500; // Matter allows 10 saves per minute

export class MatterError extends Error {
  constructor(message, { status, code } = {}) { super(redact(message)); this.status = status; this.code = code; }
}
export const redact = (s) => String(s).replace(/mat_[A-Za-z0-9_-]+/g, 'mat_***');

// Token from MATTER_API_TOKEN in the environment, else from a gitignored .env file. Throws without revealing any value.
export function loadToken({ envPath = '.env', env = process.env } = {}) {
  let token = env.MATTER_API_TOKEN;
  if (!token && existsSync(envPath)) {
    const m = /^MATTER_API_TOKEN\s*=\s*(\S+)\s*$/m.exec(readFileSync(envPath, 'utf8'));
    token = m?.[1]?.replace(/^["']|["']$/g, '');
  }
  if (!token) throw new MatterError(`No Matter API token. Put MATTER_API_TOKEN=mat_... in ${envPath} (gitignored) or the environment.`);
  if (!token.startsWith('mat_')) throw new MatterError('MATTER_API_TOKEN does not look like a Matter token (expected the mat_ prefix).');
  return token;
}

export function createClient({ token, fetchImpl = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = () => Date.now(), maxRetries = 3 }) {
  let lastSave = -Infinity;

  async function request(method, path, body) {
    for (let attempt = 0; ; attempt++) {
      let res;
      try {
        res = await fetchImpl(`${BASE}${path}`, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(30000) });
      } catch (e) { throw new MatterError(`Matter request failed: ${e.name}`); }
      if (res.status === 429 && attempt < maxRetries) { await sleep(Number(res.headers.get('retry-after') ?? 10) * 1000); continue; }
      if (res.status >= 500 && attempt < maxRetries) { await sleep(2 ** attempt * 1000); continue; }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new MatterError(data?.error?.message ?? `HTTP ${res.status}`, { status: res.status, code: data?.error?.code });
      return data;
    }
  }

  const me = () => request('GET', '/me');

  // Save a URL to the queue and wait until extraction is confirmed. Returns {status: 'completed'|'failed'|'timeout', ...}; never throws for per-item problems.
  async function saveAndConfirm(url, { pollMs = 5000, maxWaitMs = 180000 } = {}) {
    const wait = SAVE_INTERVAL_MS - (now() - lastSave);
    if (wait > 0) await sleep(wait);
    lastSave = now();
    let item;
    try { item = await request('POST', '/items', { url, status: 'queue' }); }
    catch (e) { return { status: 'failed', reason: e.message, code: e.code }; }
    const started = now();
    while (item.processing_status === 'processing') {
      if (now() - started >= maxWaitMs) return { status: 'timeout', reason: 'extraction not confirmed in time', itemId: item.id };
      await sleep(pollMs);
      try { item = await request('GET', `/items/${item.id}`); }
      catch (e) { if (e.status === 404 || e.status === 401 || e.status === 403) return { status: 'failed', reason: e.message, code: e.code }; }
    }
    if (item.processing_status === 'completed') return { status: 'completed', itemId: item.id, title: item.title ?? null, contentType: item.content_type ?? null };
    return { status: 'failed', reason: `extraction ${item.processing_status ?? 'unknown'}`, itemId: item.id };
  }

  return { me, saveAndConfirm };
}

if (import.meta.url === `file://${process.argv[1]}` && process.argv[2] === 'check') {
  try {
    const c = createClient({ token: loadToken() });
    const m = await c.me();
    console.log(JSON.stringify({ ok: true, account: m.object, rateLimit: m.rate_limit }));
  } catch (e) { console.error(redact(e.message)); process.exit(1); }
}
