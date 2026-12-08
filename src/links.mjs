// Pure functions: URL extraction, canonicalization, own-text measurement and link-primary classification.

export const OWN_TEXT_THRESHOLD = 100; // characters; measured break in the spike-link-notes distribution
const X_HOSTS = new Set(['x.com', 'twitter.com', 't.co']);
const TRACKING = /^(utm_.+|fbclid|gclid|igshid|mc_cid|mc_eid|ref|ref_src|ref_url|si|feature|s|t)$/i;
const URL_RE = /https?:\/\/[^\s<>"')\]]+/gi;

export function htmlToText(html) {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;|&quot;/g, "'");
}

export function hostOf(url) {
  try { return new URL(url).hostname.toLowerCase().replace(/^(www|mobile|m)\./, ''); } catch { return null; }
}

// Canonical form used to group notes: lowercase host, no www, twitter.com -> x.com, no fragment, no tracking params.
// X post URLs drop the whole query and /photo/N or /video/N suffixes. YouTube keeps only v and list.
export function canonicalUrl(raw) {
  let u;
  try { u = new URL(raw.trim().replace(/[.,;:!?]+$/, '')); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  let host = hostOf(u.href);
  if (!host) return null;
  if (host === 'twitter.com') host = 'x.com';
  let path = u.pathname.replace(/\/+$/, '');
  let query = '';
  if (host === 'x.com') {
    path = path.replace(/\/(photo|video)\/\d+$/, '');
  } else if (host === 'youtube.com' || host === 'youtu.be') {
    const keep = new URLSearchParams();
    for (const k of ['v', 'list']) if (u.searchParams.has(k)) keep.set(k, u.searchParams.get(k));
    query = keep.toString();
  } else {
    const keep = new URLSearchParams();
    for (const [k, v] of u.searchParams) if (!TRACKING.test(k)) keep.append(k, v);
    query = keep.toString();
  }
  return `https://${host}${path}${query ? '?' + query : ''}`;
}

export function isXHost(host) { return X_HOSTS.has(host); }

const ANCHOR_RE = /<a\b[^>]*?\bhref\s*=\s*(["'])(https?:[^"']*)\1[^>]*>[\s\S]*?<\/a>/gi;

// All URLs in a note, in document order, plus link targets reported by the server. A hyperlink counts as its target:
// its visible text can be garbled or shortened, so it is replaced by the href before the text is searched.
export function extractUrls(contentData) {
  const html = contentData?.content ?? '';
  const targets = (contentData?.links ?? []).map((l) => (typeof l === 'string' ? l : l?.url ?? l?.href)).filter(Boolean);
  const inline = htmlToText(html.replace(ANCHOR_RE, (_, quote, href) => ` ${href} `)).match(URL_RE) ?? [];
  return [...new Set([...targets, ...inline])];
}

export function ownTextLength(html) {
  return htmlToText(html).replace(URL_RE, ' ').replace(/\s+/g, ' ').trim().length;
}

// Classify one note from its title and content data. Returns features only (no body text).
export function classifyNote({ title = '', contentData }) {
  const html = contentData?.content ?? '';
  const urls = extractUrls(contentData);
  const canon = [...new Set(urls.map(canonicalUrl).filter(Boolean))];
  const hosts = [...new Set(canon.map(hostOf).filter(Boolean))];
  const xSignal = /\(@/.test(title) || hosts.some(isXHost);
  const ownLen = ownTextLength(html);
  const hasLink = canon.length > 0;
  let kind;
  if (!hasLink) kind = xSignal ? 'candidate-no-url' : 'not-link';
  else if (ownLen <= OWN_TEXT_THRESHOLD) kind = xSignal ? 'link-primary-x' : 'link-primary-other';
  else kind = 'link-with-text';
  return { kind, ownLen, urls: canon, hosts, xSignal, truncated: !!contentData?.truncated };
}

// Group link-primary notes by canonical URL. A note with several URLs is grouped by its first X URL, else its first URL.
export function groupByUrl(notes) {
  const groups = new Map();
  for (const n of notes) {
    if (!n.kind.startsWith('link-primary')) continue;
    const key = n.urls.find((u) => isXHost(hostOf(u))) ?? n.urls[0];
    if (!groups.has(key)) groups.set(key, { url: key, host: hostOf(key), x: isXHost(hostOf(key)), notes: [] });
    groups.get(key).notes.push(n);
  }
  return [...groups.values()].map((g) => ({ ...g, duplicate: g.notes.length > 1 }));
}

// Everything the plan leaves out, with the evidence for why, so nothing is silently dropped.
export function buildExclusions(notes, coverage) {
  const pick = (n) => ({ id: n.id, folder: n.folder, title: n.title, ownLen: n.ownLen, hosts: n.hosts, modified: n.modified ?? null });
  return {
    coverage,
    linkWithText: notes.filter((n) => n.kind === 'link-with-text').map(pick),
    candidatesNoUrl: notes.filter((n) => n.kind === 'candidate-no-url').map(pick),
    unreadable: notes.filter((n) => n.kind === 'unreadable').map(pick),
    truncated: notes.filter((n) => n.truncated).map((n) => n.id),
  };
}
