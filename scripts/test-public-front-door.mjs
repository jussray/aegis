import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import worker from '../public-front-door/worker.mjs';

const url = 'https://aegis.jussco.company';
const request = (path, method = 'GET') => worker.fetch(new Request(url + path, {method}));

test('candidate preserves both serving public modules and targets no private Worker or domain changes', () => {
  const expected = {
    'entrance.mjs': '21b84f69bd0266cc075a74d5d58c61a722c7791215a71bd82c2b124e260007e4',
    'worker.mjs': 'aae7622aa0cd200f262664fbc65cf228237973e8ddca72e060722561f9b7b721',
  };
  for (const [file, hash] of Object.entries(expected)) {
    assert.equal(createHash('sha256').update(readFileSync(new URL('../public-front-door/' + file, import.meta.url))).digest('hex'), hash);
  }
  const config = JSON.parse(readFileSync(new URL('../public-front-door/wrangler.json', import.meta.url), 'utf8'));
  assert.deepEqual(config,{name:'aegis-public',main:'worker.mjs',compatibility_date:'2026-11-01',workers_dev:false,preview_urls:false});
});

test('public and invitation flows preserve their production HTTP contract', async () => {
  for (const path of ['/', '/welcome', '/signup', '/login']) {
    const response = await request(path);
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get('content-type'), /text\/html/);
    assert.match(response.headers.get('content-security-policy'), /default-src 'none'/);
  }
  const invitation = await request('/signup/invitation-request');
  assert.equal(invitation.status, 200);
  assert.match(invitation.headers.get('content-disposition'), /attachment/);
  const head = await request('/welcome','HEAD');
  assert.equal(head.status,200);
  assert.equal(await head.text(),'');
});

test('assets, unknown paths and method boundaries are preserved', async () => {
  const img = await request('/assets/citadel.webp');
  assert.equal(img.status, 200);
  assert.equal(img.headers.get('content-type'),'image/webp');
  assert.ok((await img.arrayBuffer()).byteLength > 100);
  assert.equal((await request('/nonexistent')).status, 404);
  for (const method of ['POST','PUT','OPTIONS']) {
    const response = await request('/workspace',method);
    assert.equal(response.status,405);
    assert.equal(response.headers.get('allow'),'GET, HEAD');
  }
});

test('health and workspace never present the private security runtime as connected', async () => {
  const health = await (await request('/health')).json();
  assert.equal(health.scope,'public-web-worker-only');
  assert.equal(health.privateSecurityRuntime,'not-connected');
  assert.equal((await request('/workspace')).status,503);
  const preview = await request('/design-preview');
  assert.match(preview.headers.get('x-robots-tag'), /noindex/);
});
