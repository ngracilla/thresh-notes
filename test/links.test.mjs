import test from 'node:test';
import assert from 'node:assert/strict';
import { canonicalUrl, ownTextLength, classifyNote, groupByUrl, buildExclusions, OWN_TEXT_THRESHOLD } from '../src/links.mjs';

test('canonicalUrl strips tracking, www, fragments and trailing slash', () => {
  assert.equal(canonicalUrl('https://www.Example.com/a/b/?utm_source=x&id=7#frag'), 'https://example.com/a/b?id=7');
});
test('canonicalUrl maps twitter.com to x.com and drops query and photo suffix', () => {
  assert.equal(canonicalUrl('https://twitter.com/u/status/123?s=20&t=abc'), 'https://x.com/u/status/123');
  assert.equal(canonicalUrl('https://x.com/u/status/123/photo/1'), 'https://x.com/u/status/123');
});
test('canonicalUrl keeps only v and list for YouTube', () => {
  assert.equal(canonicalUrl('https://www.youtube.com/watch?v=abc&si=zzz&feature=share'), 'https://youtube.com/watch?v=abc');
});
test('canonicalUrl rejects non-http and junk', () => {
  assert.equal(canonicalUrl('mailto:a@b.c'), null);
  assert.equal(canonicalUrl('not a url'), null);
});
test('ownTextLength ignores URLs and tags', () => {
  assert.equal(ownTextLength('<div>read this https://a.com/x</div>'), 'read this'.length);
});

const note = (title, html, links = []) => ({ title, contentData: { content: html, links } });

test('bare URL note is link-primary-other', () => {
  const r = classifyNote(note('New Note', '<div>https://example.com/post</div>'));
  assert.equal(r.kind, 'link-primary-other');
});
test('X card note with hidden link target is link-primary-x', () => {
  const r = classifyNote(note('Jane (@jane): 5 likes', '<div>Jane (@jane)</div><div>5 likes</div>', ['https://x.com/jane/status/9?s=1']));
  assert.equal(r.kind, 'link-primary-x');
  assert.deepEqual(r.urls, ['https://x.com/jane/status/9']);
});
test('link with more than the threshold of own text is excluded', () => {
  const r = classifyNote(note('Trip plan', '<div>' + 'x'.repeat(OWN_TEXT_THRESHOLD + 1) + ' https://example.com</div>'));
  assert.equal(r.kind, 'link-with-text');
});
test('note with no link is not-link; X-looking title without URL is a candidate', () => {
  assert.equal(classifyNote(note('Groceries', '<div>milk</div>')).kind, 'not-link');
  assert.equal(classifyNote(note('Jane (@jane)', '<div>no link</div>')).kind, 'candidate-no-url');
});

test('groupByUrl groups duplicates and ignores non-primary notes', () => {
  const mk = (id, url, kind = 'link-primary-other') => ({ id, kind, urls: [url] });
  const g = groupByUrl([mk('1', 'https://a.com/x'), mk('2', 'https://a.com/x'), mk('3', 'https://b.com/y'), mk('4', 'https://c.com', 'link-with-text')]);
  assert.equal(g.length, 2);
  assert.equal(g.find((x) => x.url === 'https://a.com/x').duplicate, true);
  assert.equal(g.find((x) => x.url === 'https://b.com/y').duplicate, false);
});

test('buildExclusions lists excluded notes with evidence and keeps coverage', () => {
  const notes = [
    { id: '1', kind: 'link-with-text', ownLen: 300, hosts: ['a.com'], title: 't1', folder: 'F' },
    { id: '2', kind: 'candidate-no-url', ownLen: 5, hosts: [], title: 'Jane (@jane)', folder: 'F' },
    { id: '3', kind: 'unreadable', ownLen: 0, hosts: [], title: 't3', folder: 'F' },
    { id: '4', kind: 'link-primary-x', ownLen: 10, hosts: ['x.com'], title: 't4', folder: 'F', truncated: true },
  ];
  const e = buildExclusions(notes, { notEnumerated: 6 });
  assert.equal(e.linkWithText.length, 1);
  assert.equal(e.linkWithText[0].ownLen, 300);
  assert.equal(e.candidatesNoUrl.length, 1);
  assert.equal(e.unreadable.length, 1);
  assert.deepEqual(e.truncated, ['4']);
  assert.equal(e.coverage.notEnumerated, 6);
});

test('a hyperlink counts as its target, not its garbled visible text, in document order with bare URLs', async () => {
  const { extractUrls } = await import('../src/links.mjs');
  const html = '<div><a href="https://www.a.com/s?q=g&amp;state=IL">https://www.a.com/s?q=g&amp;ampstate=IL</a></div><div>https://bare.com/x</div><div><a href="https://b.com/">https://b.com</a></div>';
  assert.deepEqual(extractUrls({ content: html }), ['https://www.a.com/s?q=g&state=IL', 'https://bare.com/x', 'https://b.com/']);
});
