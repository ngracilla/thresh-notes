import test from 'node:test';
import assert from 'node:assert/strict';
import { oembedText, xSignal, localSignal } from '../src/enrich.mjs';

const bq = (inner) => `<blockquote class="twitter-tweet"><p lang="en" dir="ltr">${inner}</p>&mdash; Jane (@jane) <a href="https://x.com/jane/status/1">May 1, 2026</a></blockquote>`;

test('oembedText removes t.co and pic links and the attribution line', () => {
  const t = oembedText(bq('Five lessons on focus<br>and deep work <a href="https://t.co/abc">https://t.co/abc</a> <a href="https://t.co/zz">pic.twitter.com/zz</a>'));
  assert.equal(t, 'Five lessons on focus and deep work');
});
test('xSignal usable for real text', () => {
  const s = xSignal({ html: bq('A long enough sentence about building habits that last.'), author_name: 'Jane' });
  assert.equal(s.usable, true);
  assert.equal(s.author, 'Jane');
});
test('xSignal unusable for a bare t.co link (X Article)', () => {
  const s = xSignal({ html: bq('<a href="https://t.co/abc">https://t.co/abc</a>'), author_name: 'Jane' });
  assert.equal(s.usable, false);
  assert.match(s.reason, /bare link|no text/);
});
test('xSignal unusable on error', () => {
  const s = xSignal({ error: 'HTTP 404' });
  assert.equal(s.usable, false);
  assert.equal(s.reason, 'HTTP 404');
});
test('localSignal uses a descriptive title and rejects URLs and generic titles', () => {
  assert.equal(localSignal({ title: 'How to rehab calf strains in runners', host: 'a.com' }).usable, true);
  assert.equal(localSignal({ title: 'https://a.com/x', host: 'a.com' }).usable, false);
  assert.equal(localSignal({ title: 'New Note', host: 'a.com' }).usable, false);
  assert.equal(localSignal({ title: 'recipes', host: 'a.com' }).usable, false);
});
