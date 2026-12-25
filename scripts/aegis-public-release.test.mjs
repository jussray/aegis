import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { TARGET, validateGate, validateCandidate, validateAccount, validateDomains,
  activeVersion, validateVersion, uploadVersion, validateArt, validateHealth,
  validateApproval, validateArtifactZip, validateUploadBundle, validateNoBundleDryRun, uploadArguments, invokeWrangler, extractExactZip,
  validateBundleReceipt, validateResponse } from './aegis-public-release.mjs';

const sha='a'.repeat(40), prior='11111111-1111-4111-8111-111111111111', next='22222222-2222-4222-8222-222222222222';
const dig=b=>createHash('sha256').update(b).digest('hex');
const ci=()=>Object.fromEntries(['codeql.yml','installer-validation.yml','aegis-d5.yml','public-web-browser.yml'].map(name=>[name,
  {workflow_runs:[{head_sha:sha,head_branch:'main',event:'push',status:'completed',conclusion:'success'}]}]));
const fixture=()=>({repo:TARGET.repository,ref:'refs/heads/main',event:'workflow_dispatch',actor:'jussray',actorId:'286642846',triggeringActor:'jussray',
  expected:sha,runSha:sha,checkout:sha,main:sha,candidateRunId:'123',previous:prior,releaseRunId:'124',runAttempt:'1',serialized:'true',tokenScopeReviewed:'true',ci:ci(),
  environment:{name:'production',id:44,can_admins_bypass:false,protection_rules:[{type:'required_reviewers',prevent_self_review:true,reviewers:[{type:'User',reviewer:{id:77,login:'synthetic-independent'}}]}],
    deployment_branch_policy:{protected_branches:true,custom_branch_policies:false}}});

test('exact owner main and existing protected production environment with all four exact push workflows',()=>validateGate(fixture()));
for(const [name,patch] of Object.entries({
  'wrong repo':{repo:'jussray/private-aegis'}, 'wrong ref':{ref:'refs/heads/dev'},
  'wrong event':{event:'pull_request'}, 'wrong actor':{actor:'other'},
  'wrong trigger actor':{triggeringActor:'other'}, 'wrong owner ID':{actorId:'123'}, 'rerun attempt':{runAttempt:'2'}, 'no serialization confirmation':{serialized:'false'}, 'no dedicated token scope review confirmation':{tokenScopeReviewed:'false'}, 'wrong source':{checkout:'b'.repeat(40)},
  'stale main':{main:'b'.repeat(40)}, 'wrong workflow head':{runSha:'b'.repeat(40)},
  'invalid candidate':{candidateRunId:'../123'}, 'missing rollback subject':{previous:''},
  'missing prod env':{environment:null}, 'unreviewed prod env':{environment:{name:'production',protection_rules:[]}},
  'self approval allowed':{environment:{...fixture().environment,protection_rules:[{type:'required_reviewers',prevent_self_review:false,reviewers:[{}]}]}},
  'admin bypass true':{environment:{...fixture().environment,can_admins_bypass:true}},
  'admin bypass unverified':{environment:{...fixture().environment,can_admins_bypass:undefined}},
  'self-only reviewer':{environment:{...fixture().environment,protection_rules:[{type:'required_reviewers',prevent_self_review:true,reviewers:[{type:'User',reviewer:{id:TARGET.ownerId,login:'JussRay'}}]}]}},
  'team-only reviewer identity not verified':{environment:{...fixture().environment,protection_rules:[{type:'required_reviewers',prevent_self_review:true,reviewers:[{type:'Team',reviewer:{id:77,login:'team'}}]}]}},
  'any branch allowed':{environment:{...fixture().environment,deployment_branch_policy:null}},
  'missing exact CI':{ci:{}},
})){test('reject '+name,()=>assert.throws(()=>validateGate({...fixture(),...patch}),/AEGIS_RELEASE_/));}
test('skipped/failed/stale canonical browser workflow cannot authorize',()=>{
  for(const patch of [{conclusion:'skipped'},{conclusion:'failure'},{head_sha:'b'.repeat(40)},{status:'in_progress'}]){
    const f=fixture();Object.assign(f.ci['public-web-browser.yml'].workflow_runs[0],patch);
    assert.throws(()=>validateGate(f),/CI_REQUIRED/);
  }
});
const candidate=()=>({expected:sha,candidateRunId:'123',workflow:{id:456,path:'.github/workflows/public-worker-candidate.yml',state:'active'},run:{id:123,workflow_id:456,path:'.github/workflows/public-worker-candidate.yml',
 head_sha:sha,head_branch:'main',event:'workflow_dispatch',status:'completed',conclusion:'success',
 repository:{full_name:TARGET.repository},head_repository:{full_name:TARGET.repository}},
 artifacts:{artifacts:[{id:789,size_in_bytes:123,name:'aegis-public-prepared-only-'+sha,expired:false,digest:'sha256:'+'f'.repeat(64),
 workflow_run:{id:123,head_sha:sha}}]}});
test('accept exact same-repo prepared-only candidate workflow run and exact artifact',()=>validateCandidate(candidate()));
test('reject wrong workflow/run/repo/sha/branch, failed/skipped candidate and absent/expired/duplicate artifact',()=>{
 for(const patch of [{path:'.github/workflows/other.yml'},{workflow_id:999},{id:124},{head_sha:'b'.repeat(40)},{head_branch:'other'},{event:'push'},
 {conclusion:'failure'},{conclusion:'skipped'},{head_repository:{full_name:'other/aegis'}}]){
  const f=candidate();Object.assign(f.run,patch);assert.throws(()=>validateCandidate(f),/PREPARATION_RUN/);
 }
 for(const patch of [{expired:true},{digest:''},{digest:'sha256:'+'0'.repeat(64)},{size_in_bytes:0},{name:'private'},{workflow_run:{id:124,head_sha:sha}}]){
  const f=candidate();Object.assign(f.artifacts.artifacts[0],patch);assert.throws(()=>validateCandidate(f),/PREPARATION_ARTIFACT/);
 }
 const f=candidate();f.artifacts.artifacts.push({...f.artifacts.artifacts[0]});assert.throws(()=>validateCandidate(f),/PREPARATION_ARTIFACT/);
});
test('reject other account value and both wrong-host and private-worker mapping',()=>{
 assert.throws(()=>validateAccount('0'.repeat(32)),/ACCOUNT_MISMATCH/);
 const host=TARGET.hosts[0], domain={hostname:host,service:TARGET.worker,environment:'production',enabled:true};
 validateDomains([domain],host);
 for(const patch of [{service:'aegis-private'},{environment:'preview'},{enabled:false},{hostname:'other.example'}])assert.throws(()=>validateDomains([{...domain,...patch}],host),/DOMAIN_TARGET_MISMATCH/);
 assert.throws(()=>validateDomains([domain,domain],host),/DOMAIN_TARGET_MISMATCH/);
});
test('require singular active version and no bindings on previous/candidate, exact candidate tag',()=>{
 assert.equal(activeVersion({deployments:[{versions:[{version_id:prior,percentage:100}]}]}),prior);
 assert.throws(()=>activeVersion({deployments:[{versions:[{version_id:prior,percentage:50},{version_id:next,percentage:50}]}]}),/ACTIVE_VERSION_UNCERTAIN/);
 const hash='f'.repeat(64);
 const v={id:next,annotations:{'workers/tag':sha,'workers/message':'git:'+sha+' bundle:'+hash},resources:{bindings:[]}};
 validateVersion(v,next,sha,hash);
 assert.throws(()=>validateVersion(v,next,sha,'a'.repeat(64)),/VERSION_SHA/);
 assert.throws(()=>validateVersion({...v,resources:{bindings:[{name:'PRIVATE'}]}},next,sha,hash),/BINDINGS/);
 assert.throws(()=>validateVersion({...v,annotations:{}},next,sha,hash),/VERSION_SHA/);
 assert.throws(()=>validateVersion({...v,id:prior},next,sha,hash),/TARGET_MISMATCH/);
});
test('upload receipt only one exact public target version',()=>{
 assert.equal(uploadVersion(JSON.stringify({type:'version-upload',worker_name:TARGET.worker,version_id:next})),next);
 assert.throws(()=>uploadVersion(JSON.stringify({type:'version-upload',worker_name:'aegis-private',version_id:next})),/UPLOAD_RECEIPT_TARGET_MISMATCH/);
 assert.throws(()=>uploadVersion([1,2].map(()=>JSON.stringify({type:'version-upload',worker_name:TARGET.worker,version_id:next})).join('\n')),/UPLOAD_RECEIPT_TARGET_MISMATCH/);
});
const bundle=()=>{
 const names=['README.md','worker.js','worker.js.map'];const bytes=Object.fromEntries(names.map(n=>[n,Buffer.from(n)]));
 const receipt={schemaVersion:1,headSha:sha,scope:'aegis-public-worker-only',preparedOnly:true,uploaded:false,deployed:false,runtimeVerified:false,
  files:['wrangler.toml','web/worker.mjs','web/artwork.mjs','web/greek-sanctuary.mjs'].map(path=>({path,sha256:'d'.repeat(64)}))};
 return {expected:sha,receipt,stagedReceipt:structuredClone(receipt),archive:bytes,rebuilt:structuredClone(bytes),
 manifest:names.map(n=>dig(bytes[n])+'  bundle/'+n).join('\n')+'\n'};
};
test('sealed receipt/source equality and independent rebuild exact bundle',()=>validateBundleReceipt(bundle()));
test('altered receipt, private artifact, or modified bundle/checksum fail before provider action',()=>{
 let f=bundle();f.receipt.headSha='b'.repeat(40);assert.throws(()=>validateBundleReceipt(f),/SEALED_SOURCE/);
 f=bundle();f.archive.private=Buffer.from('private');assert.throws(()=>validateBundleReceipt(f),/BUNDLE_SCOPE/);
 f=bundle();f.rebuilt['worker.js']=Buffer.from('changed');assert.throws(()=>validateBundleReceipt(f),/BUNDLE_BYTES/);
 f=bundle();f.manifest=f.manifest.replace('bundle/worker.js','bundle/replacement.js');assert.throws(()=>validateBundleReceipt(f),/BUNDLE_BYTES/);
});
test('wrong artwork and falsely activated/private health fail',()=>{
 assert.throws(()=>validateArt(Buffer.from('different image')),/APPROVED_ART_MISMATCH/);
 const health={service:TARGET.worker,status:'reachable',scope:'public-web-worker-only',privateSecurityRuntime:'not-connected'};
 validateHealth(health);assert.throws(()=>validateHealth({...health,privateSecurityRuntime:'connected'}),/PUBLIC_SCOPE/);
});
test('runtime exact GET bytes, HEAD empty, expected locked 503 and no-store',()=>{
 const b=Buffer.from('locked');const r={expectedStatus:503,status:503,expectedType:'text/html; charset=utf-8',type:'text/html; charset=utf-8',cache:'no-store',expectedBytes:b,bytes:b,method:'GET'};
 validateResponse(r);validateResponse({...r,method:'HEAD',bytes:Buffer.alloc(0)});
 for(const change of [{status:200},{cache:'public'},{bytes:Buffer.from('stale')},{type:'text/plain'},{method:'HEAD'}])assert.throws(()=>validateResponse({...r,...change}),/RUNTIME_/);
});

test('workflow identity and artifact preflight cannot accept a disabled or wrong candidate workflow',()=>{
  for(const change of [{state:'disabled_manually'},{path:'.github/workflows/private.yml'},{id:999}]){
    const f=candidate();Object.assign(f.workflow,change);assert.throws(()=>validateCandidate(f),/PREPARATION_RUN/);
  }
});
test('workflow admits secrets only after verified existing protected production environment',async()=>{
  const {readFile}=await import('node:fs/promises');
  const workflow=await readFile(new URL('../.github/workflows/public-worker-release.yml',import.meta.url),'utf8');
  const [before,production]=workflow.split('\n  release:\n');
  assert.ok(production);
  assert.doesNotMatch(before,/secrets\.|CLOUDFLARE_API_TOKEN/);
  assert.match(production,/needs: verify\n[\s\S]*environment: production/);
  assert.match(production,/Recheck live main and protected environment after approval/);
  assert.match(production,/secrets\.AEGIS_PUBLIC_CLOUDFLARE_API_TOKEN/);
  assert.doesNotMatch(workflow,/wrangler[^\n]*deploy(?!\s+--dry-run)/);
  assert.match(before,/node scripts\/aegis-public-release\.mjs gate[\s\S]*node scripts\/aegis-public-release\.mjs download/);
  assert.match(production,/node scripts\/aegis-public-release\.mjs approval[\s\S]*download-approved[\s\S]*scripts\/aegis-public-release\.mjs release/);
});

const approvalFixture=()=>({environment:fixture().environment,actor:'jussray',triggeringActor:'jussray',expected:sha,releaseRunId:'124',
 run:{id:124,run_attempt:1,head_sha:sha,head_branch:'main',event:'workflow_dispatch',status:'in_progress',
  repository:{full_name:TARGET.repository},head_repository:{full_name:TARGET.repository},actor:{id:TARGET.ownerId},
  triggering_actor:{id:TARGET.ownerId},path:'.github/workflows/public-worker-release.yml'},
 approvals:[{state:'approved',environments:[{name:'production',id:44}],user:{id:77,login:'synthetic-independent'}}]});
test('concrete independent native review for current exact run and production environment',()=>validateApproval(approvalFixture()));
test('missing/unrelated/owner/stale/conflicting approval cannot authorize upload or promotion',()=>{
 for(const mutation of [
   f=>f.approvals=[], f=>f.approvals[0].user={id:TARGET.ownerId,login:'JussRay'},
   f=>f.approvals[0].user={id:78,login:'unconfigured'}, f=>f.approvals[0].environments[0].id=45,
   f=>f.approvals[0].state='rejected', f=>f.approvals.push({...f.approvals[0],state:'rejected'}),
   f=>f.run.run_attempt=2, f=>f.run.id=125, f=>f.run.head_sha='b'.repeat(40),f=>f.run.actor.id=123]) {
  const f=approvalFixture();mutation(f);assert.throws(()=>validateApproval(f),/AEGIS_RELEASE_/);
 }
});
test('native ZIP digest is distinct from extracted content hash and exact bytes reject tampering',()=>{
 const bytes=Buffer.from('synthetic archive bytes'), artifact={size_in_bytes:bytes.length,digest:'sha256:'+dig(bytes)};
 validateArtifactZip(bytes,artifact);
 for(const a of [{...artifact,digest:'sha256:'+'0'.repeat(64)},{...artifact,size_in_bytes:bytes.length+1}])assert.throws(()=>validateArtifactZip(bytes,a),/NATIVE_ZIP_DIGEST_MISMATCH/);
 assert.throws(()=>validateArtifactZip(Buffer.from('modified archive bytes!'),artifact),/NATIVE_ZIP_DIGEST_MISMATCH/);
});
test('upload uses only exact prebuilt bytes and isolated config with --no-bundle, never raw source',()=>{
 const bytes=Buffer.from('export default {fetch(){return new Response("public")}}');
 const hash=dig(bytes);
 const config='name = "aegis-public"\nmain = "worker.js"\ncompatibility_date = "2026-11-01"\nno_bundle = true\nfind_additional_modules = false\n';
 const f={bytes,expectedDigest:hash,config,entries:['worker.js','wrangler.toml']};
 validateUploadBundle(f);
 assert.deepEqual(uploadArguments(sha,hash),['versions','upload','--no-bundle','--tag',sha,'--message','git:'+sha+' bundle:'+hash]);
 for(const patch of [{bytes:Buffer.from('modified')},{expectedDigest:'0'.repeat(64)},
  {config:config.replace('worker.js','web/worker.mjs')},{config:config+'routes=[]\n'},
  {config:config.replace('no_bundle = true','no_bundle = false')},{entries:[...f.entries,'private.js']}])
  assert.throws(()=>validateUploadBundle({...f,...patch}),/UPLOAD_BUNDLE_MISMATCH/);
});
test('extract only five expected regular ZIP members and reject extra or traversal path',async()=>{
 const {mkdtemp,writeFile,readFile}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');const {join}=await import('node:path');const {execFileSync}=await import('node:child_process');
 const root=await mkdtemp(join(tmpdir(),'aegis-release-zip-fixture-'));
 // Synthetic archive bytes only; no network or user data.
 for(const extra of ['', '../unrequested.txt','private.js']){
  const zip=join(root,extra===''?'valid.zip':extra.includes('..')?'traversal.zip':'extra.zip');
  const bytes=execFileSync('python3',['-c',`import zipfile,sys,io
b=io.BytesIO()
with zipfile.ZipFile(b,'w') as z:
 for n in ['bundle/README.md','bundle/worker.js','bundle/worker.js.map','bundle-sha256sums.txt','source-receipt.json']:
  z.writestr(n,n)
 if sys.argv[1]: z.writestr(sys.argv[1],'synthetic')
sys.stdout.buffer.write(b.getvalue())`,extra]);
  await writeFile(zip,bytes,{flag:'wx'});
  const dest=zip+'.extracted';
  if(extra==='') {await extractExactZip(zip,dest);assert.equal(await readFile(join(dest,'bundle','worker.js'),'utf8'),'bundle/worker.js');}
  else await assert.rejects(extractExactZip(zip,dest),/ARTIFACT_ZIP_SCOPE_MISMATCH/);
 }
});

test('actual no-bundle dry-run output must match approved worker.js and contain no additional modules',()=>{
 const bytes=Buffer.from('synthetic-approved-worker'), expectedDigest=dig(bytes);
 validateNoBundleDryRun({bytes,expectedDigest,entries:['README.md','worker.js']});
 assert.throws(()=>validateNoBundleDryRun({bytes:Buffer.from('rebundled'),expectedDigest,entries:['README.md','worker.js']}),/NO_BUNDLE_DRY_RUN_MISMATCH/);
 assert.throws(()=>validateNoBundleDryRun({bytes,expectedDigest,entries:['README.md','worker.js','private.js']}),/NO_BUNDLE_DRY_RUN_MISMATCH/);
});
test('no provider upload or promote before archive, isolated no-bundle and actual approval validation',async()=>{
 const {readFile}=await import('node:fs/promises');
 const script=await readFile(new URL('./aegis-public-release.mjs',import.meta.url),'utf8');
 const body=script.slice(script.indexOf('async function publish(e)'));
 assert.match(body,/gate\(e,true\)[\s\S]*verifiedBundle\(e,artifact,true\)[\s\S]*validateNoBundleDryRun[\s\S]*await validateUpload\(\);\s*invokeWrangler\(\{mode:'upload',uploadDirectory:upload,e,approvedDigest\}\)/);
 assert.match(body,/validateVersion\(await cf\(script\+'\/versions\/'\+candidate\),candidate,e.EXPECTED_HEAD_SHA,approvedDigest\)[\s\S]*await gate\(e,true\);await domains\(\);need\(await active\(\)===previous[\s\S]*invokeWrangler\(\{mode:'promote',uploadDirectory:upload,e,candidate\}\)/);
 assert.doesNotMatch(body,/versions','upload'[\s\S]*versions','upload'/);
});

test('actual upload wrapper receives exact isolated cwd, prebuilt config and no-bundle arguments; no GitHub credential inherited',()=>{
 const e={RUNNER_TEMP:'/tmp/synthetic-aegis-runner',EXPECTED_HEAD_SHA:sha,PATH:'/synthetic/bin',HOME:'/synthetic/home',
  CLOUDFLARE_ACCOUNT_ID:'fixture-account',CLOUDFLARE_API_TOKEN:'fixture-token',GH_TOKEN:'fixture-gh-only'};
 const uploadDirectory=e.RUNNER_TEMP+'/aegis-release-upload';const approvedDigest='a'.repeat(64);let calls=[];
 const exec=(...args)=>{calls.push(args);return Buffer.alloc(0);};
 invokeWrangler({mode:'upload',uploadDirectory,e,approvedDigest,exec});
 assert.equal(calls.length,1);
 const [binary,args,options]=calls[0];
 assert.equal(binary,e.RUNNER_TEMP+'/aegis-wrangler/node_modules/.bin/wrangler');
 assert.deepEqual(args,[...uploadArguments(sha,approvedDigest),'--config',uploadDirectory+'/wrangler.toml']);
 assert.equal(options.cwd,uploadDirectory);
 assert.equal(typeof options.cwd,'string');
 assert.equal(options.env.WRANGLER_OUTPUT_FILE_PATH,e.RUNNER_TEMP+'/aegis-public-upload.ndjson');
 assert.equal(options.env.GH_TOKEN,undefined);
 assert.throws(()=>invokeWrangler({mode:'upload',uploadDirectory:true,e,approvedDigest,exec}),/UPLOAD_DIRECTORY_MISMATCH/);
 assert.equal(calls.length,1);
});
test('promotion wrapper receives same exact isolated cwd and singular verified candidate; malformed target never invokes process',()=>{
 const e={RUNNER_TEMP:'/tmp/synthetic-aegis-runner',EXPECTED_HEAD_SHA:sha,PATH:'/synthetic/bin',HOME:'/synthetic/home',
  CLOUDFLARE_ACCOUNT_ID:'fixture-account',CLOUDFLARE_API_TOKEN:'fixture-token',GH_TOKEN:'fixture-gh-only'};
 const uploadDirectory=e.RUNNER_TEMP+'/aegis-release-upload';let calls=[];
 const exec=(...args)=>{calls.push(args);return Buffer.alloc(0);};
 invokeWrangler({mode:'promote',uploadDirectory,e,candidate:next,exec});
 assert.equal(calls.length,1);
 const [,args,options]=calls[0];
 assert.deepEqual(args,['versions','deploy',next+'@100%','--yes','--config',uploadDirectory+'/wrangler.toml']);
 assert.equal(options.cwd,uploadDirectory);
 assert.equal(options.env.WRANGLER_OUTPUT_FILE_PATH,undefined);
 assert.equal(options.env.GH_TOKEN,undefined);
 assert.throws(()=>invokeWrangler({mode:'promote',uploadDirectory,e,candidate:'private',exec}),/PROMOTION_VERSION_MISMATCH/);
 assert.throws(()=>invokeWrangler({mode:'promote',uploadDirectory:'/tmp/private',e,candidate:next,exec}),/UPLOAD_DIRECTORY_MISMATCH/);
 assert.throws(()=>invokeWrangler({mode:'unknown',uploadDirectory,e,candidate:next,exec}),/UNKNOWN_WRANGLER_MODE/);
 assert.equal(calls.length,1);
});
