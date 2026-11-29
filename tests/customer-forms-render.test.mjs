import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createServer} from 'node:http';
import test from 'node:test';
import worker from './helpers/built-worker.mjs';

test('the inquiry route checks public builder availability before showing the form', async () => {
  const listing = {
    id: '8c56a0d2-cf61-4bf1-8f0e-f1abfbb733ef', slug: 'stockroom', title: 'Stockroom',
    category: 'Inventory', builder: 'Leah Morgan', availableForSimilarWork: true, availability: 'AVAILABLE_NOW',
  };
  const server = createServer((request, response) => {
    const status = request.url === '/api/v1/products/stockroom' ? 200 : 404;
    response.writeHead(status, {'Content-Type': 'application/json'});
    response.end(JSON.stringify(status === 200 ? listing : {}));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const env = {APP_ENV: 'test', DEMO_MODE: 'false', BACKEND_URL: 'http://127.0.0.1:' + server.address().port};
  const requestInquiry = () => worker.fetch(new Request('https://marketplace.example.test/inquiry?product=stockroom', {headers: {Accept: 'text/html'}}), env);

  try {
    const available = await requestInquiry();
    const html = (await available.text()).replaceAll('<!-- -->', '');
    assert.equal(available.status, 200);
    assert.match(html, /Tell Leah Morgan about your project/);
    assert.match(html, /Save and verify email/);

    listing.availableForSimilarWork = false;
    const unavailable = await requestInquiry();
    const fallback = (await unavailable.text()).replaceAll('<!-- -->', '');
    assert.equal(unavailable.status, 200);
    assert.match(fallback, /Find available builders/);
    assert.doesNotMatch(fallback, /<textarea\b[^>]*name="description"/);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});
