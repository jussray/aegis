import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const SHA = /^[a-f0-9]{40}$/;
export const PUBLIC_FILES = Object.freeze(['wrangler.toml', 'web/worker.mjs', 'web/artwork.mjs', 'web/greek-sanctuary.mjs']);
const PUBLIC_CONFIG = 'name = "aegis-public"\nmain = "web/worker.mjs"\ncompatibility_date = "2026-11-01"\n';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

export function assertExactMain({ expected, head, liveMain, ref }) {
  if (ref !== 'refs/heads/main' || !SHA.test(expected ?? '') || head !== expected || liveMain !== expected)
    throw Error('AEGIS_PUBLIC_CANDIDATE_MAIN_MISMATCH');
}
export function publicReceipt({ expected, head, liveMain, ref, files }) {
  assertExactMain({ expected, head, liveMain, ref });
  if (Object.keys(files).sort().join('\n') !== [...PUBLIC_FILES].sort().join('\n') ||
      String(files['wrangler.toml']) !== PUBLIC_CONFIG ||
      PUBLIC_FILES.some(path => !Buffer.isBuffer(files[path]) || files[path].length === 0))
    throw Error('AEGIS_PUBLIC_CANDIDATE_SCOPE_MISMATCH');
  return { schemaVersion: 1, scope: 'aegis-public-worker-only', headSha: head,
    files: PUBLIC_FILES.map(path => ({path, sha256: digest(files[path])})),
    preparedOnly: true, uploaded: false, deployed: false, runtimeVerified: false };
}

export function assertPublicBundle(bundleNames, map, files) {
  const modulePaths = PUBLIC_FILES.filter(path => path.endsWith('.mjs'));
  const expected = modulePaths.map(path => '../source/' + path).sort();
  if ([...bundleNames].sort().join('\n') !== ['README.md','worker.js','worker.js.map'].sort().join('\n') ||
      !Array.isArray(map?.sources) || !Array.isArray(map?.sourcesContent) ||
      [...map.sources].sort().join('\n') !== expected.join('\n') || map.sourcesContent.length !== modulePaths.length ||
      map.sources.some((path,index) => typeof map.sourcesContent[index] !== 'string' ||
        digest(Buffer.from(map.sourcesContent[index])) !== digest(files[path.slice('../source/'.length)])))
    throw Error('AEGIS_PUBLIC_CANDIDATE_BUNDLE_SCOPE_MISMATCH');
}

function git(...args) {
  return execFileSync('git', args, {stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 16 * 1024 * 1024});
}
function readMain() {
  const value = git('ls-remote', '--exit-code', 'origin', 'refs/heads/main').toString().trim();
  const match = /^([a-f0-9]{40})\s+refs\/heads\/main$/.exec(value);
  if (!match) throw Error('AEGIS_PUBLIC_CANDIDATE_MAIN_UNAVAILABLE');
  return match[1];
}
function main() {
  const [mode, rawDir] = process.argv.slice(2);
  if (!['prepare', 'check'].includes(mode) || !rawDir) throw Error('AEGIS_PUBLIC_CANDIDATE_USAGE');
  const target = resolve(rawDir);
  const expected = process.env.EXPECTED_HEAD_SHA;
  const head = git('rev-parse', 'HEAD').toString().trim();
  const ref = process.env.GITHUB_REF;
  const liveMain = readMain();
  assertExactMain({ expected, head, liveMain, ref });
  const files = Object.fromEntries(PUBLIC_FILES.map(path => [path, git('show', head + ':' + path)]));
  const receipt = publicReceipt({ expected, head, liveMain, ref, files });
  if (mode === 'prepare') {
    mkdirSync(target, {recursive: false});
    for (const [path, bytes] of Object.entries(files)) {
      const destination = join(target, 'source', path);
      mkdirSync(dirname(destination), {recursive: true});
      writeFileSync(destination, bytes, {flag: 'wx', mode: 0o600});
    }
    writeFileSync(join(target, 'source-receipt.json'), JSON.stringify(receipt, null, 2) + '\n', {flag: 'wx', mode: 0o600});
  } else {
    if (JSON.stringify(JSON.parse(readFileSync(join(target, 'source-receipt.json'), 'utf8'))) !== JSON.stringify(receipt) ||
        PUBLIC_FILES.some(path => digest(readFileSync(join(target, 'source', path))) !== digest(files[path])))
      throw Error('AEGIS_PUBLIC_CANDIDATE_STAGED_BYTES_MISMATCH');
    const bundle = join(target, 'bundle');
    assertPublicBundle(readdirSync(bundle), JSON.parse(readFileSync(join(bundle, 'worker.js.map'), 'utf8')), files);
    if (readFileSync(join(bundle, 'worker.js')).length === 0) throw Error('AEGIS_PUBLIC_CANDIDATE_BUNDLE_EMPTY');
  }
  console.log('AEGIS_PUBLIC_CANDIDATE_PREPARED_ONLY');
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { main(); } catch { console.error('AEGIS_PUBLIC_CANDIDATE_BLOCKED'); process.exitCode = 1; }
}
