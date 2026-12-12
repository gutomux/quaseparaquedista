import { test } from 'node:test';
import assert from 'node:assert/strict';
import { embedUrl, pageFromHash } from '../js/pdf-embed.js';
import { parseRich } from '../js/view.js';

const PDF = 'https://old.cbpq.org.br/site/download/i/ged/documentos/2023/05/668.pdf';

test('pdf: a link can ask for a page in the address (apostila-aff#page=37)', () => {
  assert.equal(pageFromHash('#page=37'), 37);
  assert.equal(pageFromHash('#page=0'), null);
  assert.equal(pageFromHash('#page=abc'), null);
  assert.equal(pageFromHash('#uspa'), null);
  assert.equal(pageFromHash(''), null);
  assert.deepEqual(parseRich('a [CBPq](apostila-aff#page=37) b').filter((p) => p.type === 'link'), [{ type: 'link', text: 'CBPq', href: 'apostila-aff#page=37' }]);
});

test('pdf: built-in readers open at the page; Google\'s viewer can\'t, so its address stays the same', () => {
  assert.equal(embedUrl(PDF, true), `${PDF}#navpanes=0&view=FitH`);
  assert.equal(embedUrl(PDF, true, 37), `${PDF}#page=37&navpanes=0&view=FitH`);
  assert.equal(embedUrl(PDF, false, 37), embedUrl(PDF, false));
  assert.match(embedUrl(PDF, false), /^https:\/\/docs\.google\.com\/viewer\?url=/);
});
