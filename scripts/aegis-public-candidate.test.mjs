import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assertExactMain, publicReceipt, assertPublicBundle, PUBLIC_FILES } from './aegis-public-candidate.mjs';

const sha = 'a'.repeat(40);
const ctx = {expected:sha, head:sha, liveMain:sha, ref:'refs/heads/main'};
const files = Object.fromEntries(PUBLIC_FILES.map(path => [path, Buffer.from(path === 'wrangler.toml' ?
  'name = "aegis-public"\nmain = "web/worker.mjs"\ncompatibility_date = "2026-11-01"\n' : 'public fixture')]));

test('preparation rejects stale, non-main, invalid and moved source', () => {
  assert.doesNotThrow(() => assertExactMain(ctx));
  for (const changed of [{expected:'main'}, {head:'b'.repeat(40)}, {liveMain:'c'.repeat(40)}, {ref:'refs/heads/staging'}])
    assert.throws(() => assertExactMain({...ctx,...changed}), /MAIN_MISMATCH/);
});
test('receipt hashes only exact public inputs; no upload or runtime authority', () => {
  const receipt = publicReceipt({...ctx,files});
  assert.deepEqual(receipt.files.map(x=>x.path),PUBLIC_FILES);
  assert.ok(receipt.files.every(x=>/^[a-f0-9]{64}$/.test(x.sha256)));
  assert.equal(receipt.uploaded,false);
  assert.equal(receipt.deployed,false);
  assert.equal(receipt.runtimeVerified,false);
  assert.equal(receipt.preparedOnly,true);
  assert.throws(() => publicReceipt({...ctx,files:{...files,'remediation/private.mjs':Buffer.from('private fixture')}}), /SCOPE_MISMATCH/);
  assert.throws(() => publicReceipt({...ctx,files:{...files,'web/artwork.mjs':Buffer.alloc(0)}}), /SCOPE_MISMATCH/);
  for (const config of [String(files['wrangler.toml']).replace('aegis-public','aegis-private'),
    String(files['wrangler.toml'])+'\n[[routes]]\npattern = "example.invalid/*"\n',
    String(files['wrangler.toml'])+'\n[vars]\nTOKEN = "fixture"\n'])
    assert.throws(() => publicReceipt({...ctx,files:{...files,'wrangler.toml':Buffer.from(config)}}), /SCOPE_MISMATCH/);
});
test('bundle must contain only public files and exact public module source-map bytes', () => {
  const names = ['README.md','worker.js','worker.js.map'];
  const paths = PUBLIC_FILES.filter(path=>path.endsWith('.mjs'));
  const map = {sources: paths.map(path=>'../source/'+path), sourcesContent: paths.map(path=>files[path].toString())};
  assert.doesNotThrow(()=>assertPublicBundle(names,map,files));
  assert.throws(()=>assertPublicBundle([...names,'private.mjs'],map,files), /BUNDLE_SCOPE_MISMATCH/);
  assert.throws(()=>assertPublicBundle(names,{...map,sources:[...map.sources.slice(0,-1),'../source/remediation/private.mjs']},files), /BUNDLE_SCOPE_MISMATCH/);
  assert.throws(()=>assertPublicBundle(names,{...map,sourcesContent:[...map.sourcesContent.slice(0,-1),'altered fixture']},files), /BUNDLE_SCOPE_MISMATCH/);
});
test('workflow package lane is manual, exact-main, dry-run, least privilege and public artifact only', () => {
  const workflow = readFileSync(new URL('../.github/workflows/public-worker-candidate.yml', import.meta.url), 'utf8');
  assert.match(workflow,/expected_head_sha:/);
  assert.match(workflow,/permissions:\s+contents: read/);
  assert.match(workflow,/if: github.event_name == 'workflow_dispatch'/);
  assert.match(workflow,/aegis-public-candidate\.mjs prepare/);
  assert.match(workflow,/aegis-public-candidate\.mjs check/);
  assert.match(workflow,/wrangler@4\.110\.0 deploy --dry-run/);
  assert.doesNotMatch(workflow,/secrets\.|CLOUDFLARE_API_TOKEN|versions upload|wrangler deploy(?! --dry-run)|deploy_hooks|remediation\//i);
  assert.match(workflow,/aegis-public\/bundle-sha256sums\.txt/);
  assert.match(workflow,/aegis-public\/source-receipt\.json/);
  assert.doesNotMatch(workflow,/runner\.temp \}\}\/aegis-public\/source(?:\s|$)/);
});

test('checkout contains the complete public Worker and its approved entry point', () => {
  const checkout = Object.fromEntries(PUBLIC_FILES.map(path =>
    [path, readFileSync(new URL('../' + path, import.meta.url))]));
  assert.doesNotThrow(() => publicReceipt({...ctx, files: checkout}));
});
