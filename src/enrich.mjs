// Enrichment: X post text through oEmbed; other sites from local signals only (title, domain). Never fetches other sites.
// Usage: node src/enrich.mjs [--out DIR]
import { existsSync, readFileSync, appendFileSync, writeFileSync } from 'node:fs';
import { htmlToText } from './links.mjs';

export const MIN_TEXT = 30; // characters of post text that count as usable

// Post text from an oEmbed blockquote: the first paragraph, minus t.co and pic.twitter.com links.
export function oembedText(html = '') {
  const p = /<p[^>]*>([\s\S]*?)<\/p>/i.exec(html);
  if (!p) return '';
  return htmlToText(p[1].replace(/<br\s*\/?>/gi, ' '))
    .replace(/https?:\/\/t\.co\/\S+/gi, ' ').replace(/pic\.(twitter|x)\.com\/\S+/gi, ' ')
    .replace(/\s+/g, ' ').trim();
}

export function xSignal(oembed) {
  if (!oembed || oembed.error) return { usable: false, reason: oembed?.error ?? 'no response', text: '', author: null };
  const text = oembedText(oembed.html);
  const author = oembed.author_name ?? null;
  return text.length >= MIN_TEXT ? { usable: true, text, author } : { usable: false, reason: text.length ? 'only a bare link or very short text' : 'no text', text, author };
}

const GENERIC_TITLE = /^(new note|untitled|note)$/i;
// Other sites: the note title is the signal when it is descriptive (not a URL, not generic, at least 2 words).
export function localSignal({ title = '', host = '' }) {
  const t = title.trim();
  const words = t.split(/\s+/).filter(Boolean).length;
  if (!t || /^(https?:|www\.)/i.test(t)) return { usable: false, reason: 'title is a URL or empty', text: '', domain: host };
  if (GENERIC_TITLE.test(t) || words < 2) return { usable: false, reason: 'title too short or generic', text: '', domain: host };
  return { usable: true, text: t, domain: host };
}

async function fetchOembed(url) {
  const api = `https://publish.x.com/oembed?omit_script=1&url=${encodeURIComponent(url)}`;
  try {
    const r = await fetch(api, { redirect: 'follow', headers: { 'User-Agent': 'thresh/0' }, signal: AbortSignal.timeout(20000) });
    if (r.status === 429) { const wait = Number(r.headers.get('retry-after') ?? 30); return { error: `rate limited (retry after ${wait}s)`, retryAfter: wait }; }
    if (!r.ok) return { error: `HTTP ${r.status}` };
    return await r.json();
  } catch (e) { return { error: `request failed: ${e.name}` }; }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const OUT = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : '.thresh';
  const { groups } = JSON.parse(readFileSync(`${OUT}/groups.json`, 'utf8'));
  const path = `${OUT}/enrich.jsonl`;
  const cache = new Map((existsSync(path) ? readFileSync(path, 'utf8').split('\n').filter(Boolean) : []).map((l) => JSON.parse(l)).map((r) => [r.url, r]));
  let fetched = 0;
  for (const g of groups) {
    if (cache.has(g.url)) continue;
    let sig;
    if (g.x) {
      let o = await fetchOembed(g.url);
      if (o.retryAfter) { await new Promise((r) => setTimeout(r, o.retryAfter * 1000)); o = await fetchOembed(g.url); }
      sig = { ...xSignal(o), source: 'oembed' };
      fetched++;
      await new Promise((r) => setTimeout(r, 1000));
    } else {
      sig = { ...localSignal({ title: g.notes[0].title, host: g.host }), source: 'local' };
    }
    const row = { url: g.url, ...sig };
    appendFileSync(path, JSON.stringify(row) + '\n');
    cache.set(g.url, row);
  }
  // Groups with no usable signal are marked for the "couldn't get additional information" category, with the reason.
  const rows = groups.map((g) => ({ ...cache.get(g.url), fallback: !cache.get(g.url).usable }));
  writeFileSync(`${OUT}/enrich.json`, JSON.stringify(rows, null, 1));
  const by = (src, ok) => rows.filter((r) => r.source === src && r.usable === ok).length;
  const reasons = {};
  for (const r of rows.filter((r) => !r.usable)) reasons[`${r.source}: ${r.reason}`] = (reasons[`${r.source}: ${r.reason}`] ?? 0) + 1;
  console.log(JSON.stringify({ groups: groups.length, requestsToX: fetched, x: { usable: by('oembed', true), unusable: by('oembed', false) }, other: { usable: by('local', true), unusable: by('local', false) }, unusableReasons: reasons }, null, 1));
}
