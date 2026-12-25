import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile, readdir, appendFile, access, lstat, mkdir, writeFile } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

export const TARGET = Object.freeze({
  repository:'jussray/aegis', ownerId:286642846, worker:'aegis-public',
  hosts:Object.freeze(['aegis.jussco.company','www.aegis.jussco.company']),
  accountFingerprint:'b616305a8c097791b267d3eef32a8d596e4b8c435c9e6275e56a55b42266710e',
  art:'a2c990a924a7d505065f58dc6ca3ef57401300a1a0efa33ffe15b23b9744e4c6',
});
const SHA=/^[a-f0-9]{40}$/;
const HEX=/^[a-f0-9]{64}$/;
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const POS=/^[1-9][0-9]*$/;
const MAX_ZIP=64*1024*1024;
const RELEASE_PATH='.github/workflows/public-worker-release.yml';
const UPLOAD_CONFIG='name = "aegis-public"\nmain = "worker.js"\ncompatibility_date = "2026-11-01"\nno_bundle = true\nfind_additional_modules = false\n';
const CANDIDATE_PATH='.github/workflows/public-worker-candidate.yml';
const workflows=['codeql.yml','installer-validation.yml','aegis-d5.yml','public-web-browser.yml'];
const files=['wrangler.toml','web/worker.mjs','web/artwork.mjs','web/greek-sanctuary.mjs'];
const bundleFiles=['README.md','worker.js','worker.js.map'];
const need=(ok,code)=>{ if(!ok) throw Error(code); };
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const exactList=(a,b)=>Array.isArray(a)&&a.length===b.length&&[...a].sort().join('\n')===[...b].sort().join('\n');

export function validateGate({repo,ref,event,actor,actorId,triggeringActor,expected,runSha,checkout,main,environment,ci,candidateRunId,previous,releaseRunId,runAttempt,serialized,tokenScopeReviewed}) {
  need(repo===TARGET.repository&&ref==='refs/heads/main'&&event==='workflow_dispatch'&&
    actor==='jussray'&&String(actorId)===String(TARGET.ownerId)&&triggeringActor==='jussray','AEGIS_RELEASE_OWNER_MAIN_DISPATCH_REQUIRED');
  need(SHA.test(expected)&&[runSha,checkout,main].every(x=>x===expected),'AEGIS_RELEASE_EXACT_MAIN_MISMATCH');
  need(POS.test(candidateRunId??'')&&UUID.test(previous??'')&&POS.test(releaseRunId??'')&&runAttempt==='1'&&serialized==='true'&&tokenScopeReviewed==='true',
    'AEGIS_RELEASE_CANDIDATE_AND_PREVIOUS_REQUIRED');
  need(environment?.name==='production'&&Number.isSafeInteger(environment.id)&&environment.id>0&&environment.can_admins_bypass===false&&
    environment.protection_rules?.some(rule=>rule.type==='required_reviewers'&&rule.prevent_self_review===true&&
      rule.reviewers?.some(x=>x.type==='User'&&Number.isSafeInteger(x.reviewer?.id)&&x.reviewer.id>0&&x.reviewer.id!==TARGET.ownerId&&
        typeof x.reviewer.login==='string'&&x.reviewer.login.toLowerCase()!==actor.toLowerCase()&&x.reviewer.login.toLowerCase()!==triggeringActor.toLowerCase()))&&
    (environment.deployment_branch_policy?.protected_branches===true||environment.deployment_branch_policy?.custom_branch_policies===true),
    'AEGIS_RELEASE_EXISTING_PROTECTED_ENV_REQUIRED');
  need(exactList(Object.keys(ci??{}),workflows)&&workflows.every(name=>{
    const x=ci[name]?.workflow_runs?.[0];
    return x?.head_sha===expected&&x.head_branch==='main'&&x.event==='push'&&
      x.status==='completed'&&x.conclusion==='success';
  }),'AEGIS_RELEASE_EXACT_MAIN_CI_REQUIRED');
}

export function validateApproval({environment,actor,triggeringActor,approvals,run,expected,releaseRunId}) {
  need(String(run?.id)===releaseRunId&&run.run_attempt===1&&run.head_sha===expected&&run.head_branch==='main'&&
    run.event==='workflow_dispatch'&&run.status==='in_progress'&&run.repository?.full_name===TARGET.repository&&
    run.head_repository?.full_name===TARGET.repository&&run.actor?.id===TARGET.ownerId&&run.triggering_actor?.id===TARGET.ownerId&&[RELEASE_PATH,RELEASE_PATH+'@main',RELEASE_PATH+'@refs/heads/main'].includes(run.path),
    'AEGIS_RELEASE_APPROVAL_RUN_MISMATCH');
  const reviewers=environment.protection_rules.filter(r=>r.type==='required_reviewers'&&r.prevent_self_review===true)
    .flatMap(r=>r.reviewers??[]).filter(r=>r.type==='User').map(r=>r.reviewer);
  const records=Array.isArray(approvals)?approvals.filter(r=>r.environments?.some(env=>env.id===environment.id&&env.name==='production')):[];
  need(records.length===1&&records[0].state==='approved'&&records[0].user?.id!==TARGET.ownerId&&typeof records[0].user?.login==='string'&&
    records[0].user.login.toLowerCase()!==actor.toLowerCase()&&records[0].user.login.toLowerCase()!==triggeringActor.toLowerCase()&&reviewers.some(r=>r?.id===records[0].user?.id&&r?.login===records[0].user?.login),
    'AEGIS_RELEASE_NATIVE_INDEPENDENT_APPROVAL_REQUIRED');
}
export function validateCandidate({expected,candidateRunId,workflow,run,artifacts}) {
  need(workflow?.path===CANDIDATE_PATH&&workflow.state==='active'&&Number.isSafeInteger(workflow.id)&&workflow.id>0&&
    run?.workflow_id===workflow.id&&String(run?.id)===candidateRunId&&
    [CANDIDATE_PATH,CANDIDATE_PATH+'@main',CANDIDATE_PATH+'@refs/heads/main'].includes(run.path)&&run.head_sha===expected&&
    run.head_branch==='main'&&run.event==='workflow_dispatch'&&run.status==='completed'&&
    run.conclusion==='success'&&run.repository?.full_name===TARGET.repository&&
    run.head_repository?.full_name===TARGET.repository,'AEGIS_RELEASE_EXACT_PREPARATION_RUN_REQUIRED');
  const matches=artifacts?.artifacts?.filter(x=>x.name==='aegis-public-prepared-only-'+expected)??[];
  need(matches.length===1&&matches[0].expired===false&&Number.isSafeInteger(matches[0].id)&&matches[0].id>0&&Number.isSafeInteger(matches[0].size_in_bytes)&&matches[0].size_in_bytes>0&&matches[0].size_in_bytes<=MAX_ZIP&&/^sha256:[a-f0-9]{64}$/.test(matches[0].digest??'')&&!/^sha256:0{64}$/.test(matches[0].digest)&&
    String(matches[0].workflow_run?.id)===candidateRunId&&matches[0].workflow_run?.head_sha===expected,
    'AEGIS_RELEASE_EXACT_PREPARATION_ARTIFACT_REQUIRED');
  return matches[0];
}
export function validateArtifactZip(bytes,artifact) {
  need(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=MAX_ZIP&&bytes.length===artifact.size_in_bytes&&
    'sha256:'+digest(bytes)===artifact.digest,'AEGIS_RELEASE_NATIVE_ZIP_DIGEST_MISMATCH');
}
export function validateUploadBundle({bytes,expectedDigest,config,entries}) {
  need(HEX.test(expectedDigest)&&Buffer.isBuffer(bytes)&&bytes.length>0&&digest(bytes)===expectedDigest&&
    config===UPLOAD_CONFIG&&exactList(entries,['worker.js','wrangler.toml']),'AEGIS_RELEASE_UPLOAD_BUNDLE_MISMATCH');
}
export function validateNoBundleDryRun({bytes,expectedDigest,entries}) {
  need(Buffer.isBuffer(bytes)&&HEX.test(expectedDigest)&&digest(bytes)===expectedDigest&&
    exactList(entries,['README.md','worker.js']),'AEGIS_RELEASE_NO_BUNDLE_DRY_RUN_MISMATCH');
}
export function uploadArguments(expected,hash) {
  need(SHA.test(expected)&&HEX.test(hash),'AEGIS_RELEASE_UPLOAD_ARGUMENT_MISMATCH');
  return ['versions','upload','--no-bundle','--tag',expected,'--message','git:'+expected+' bundle:'+hash];
}
// Dependency-inject the process invocation for exact-argument/cwd tests. The
// production caller passes only the prevalidated isolated directory and action.
export function invokeWrangler({mode,uploadDirectory,e,approvedDigest,candidate,exec=execFileSync}) {
  need(typeof e.RUNNER_TEMP==='string'&&isAbsolute(e.RUNNER_TEMP)&&
    uploadDirectory===join(e.RUNNER_TEMP,'aegis-release-upload'),'AEGIS_RELEASE_UPLOAD_DIRECTORY_MISMATCH');
  const isUpload=mode==='upload';
  need(isUpload||mode==='promote','AEGIS_RELEASE_UNKNOWN_WRANGLER_MODE');
  if(!isUpload)need(UUID.test(candidate??''),'AEGIS_RELEASE_PROMOTION_VERSION_MISMATCH');
  const args=isUpload?uploadArguments(e.EXPECTED_HEAD_SHA,approvedDigest):
    ['versions','deploy',candidate+'@100%','--yes'];
  const executable=join(e.RUNNER_TEMP,'aegis-wrangler','node_modules','.bin','wrangler');
  const config=join(uploadDirectory,'wrangler.toml');
  const report=join(e.RUNNER_TEMP,'aegis-public-upload.ndjson');
  try {
    return exec(executable,[...args,'--config',config],{
      cwd:uploadDirectory,stdio:'pipe',timeout:120000,maxBuffer:4194304,
      env:{PATH:e.PATH,HOME:e.HOME,CLOUDFLARE_ACCOUNT_ID:e.CLOUDFLARE_ACCOUNT_ID,
        CLOUDFLARE_API_TOKEN:e.CLOUDFLARE_API_TOKEN,WRANGLER_SEND_METRICS:'false',
        ...(isUpload?{WRANGLER_OUTPUT_FILE_PATH:report}:{})}
    });
  } catch {
    throw Error(isUpload?'AEGIS_RELEASE_UPLOAD_ATTEMPTED_INSPECT_PROVIDER':'AEGIS_RELEASE_PROMOTION_ATTEMPTED_INSPECT_PROVIDER');
  }
}
export function validateAccount(id) {
  need(/^[a-f0-9]{32}$/.test(id??'')&&digest(id)===TARGET.accountFingerprint,'AEGIS_RELEASE_ACCOUNT_MISMATCH');
}
export function validateDomains(domains,host) {
  need(TARGET.hosts.includes(host)&&Array.isArray(domains)&&domains.length===1&&
    domains[0].hostname===host&&domains[0].service===TARGET.worker&&
    domains[0].environment==='production'&&domains[0].enabled===true,'AEGIS_RELEASE_DOMAIN_TARGET_MISMATCH');
}
export function activeVersion(result) {
  const versions=result?.deployments?.[0]?.versions;
  need(Array.isArray(versions)&&versions.length===1&&versions[0].percentage===100&&UUID.test(versions[0].version_id),
    'AEGIS_RELEASE_ACTIVE_VERSION_UNCERTAIN');
  return versions[0].version_id;
}
export function validateVersion(version,id,expected,hash) {
  need(version?.id===id&&Array.isArray(version.resources?.bindings)&&version.resources.bindings.length===0,
    'AEGIS_RELEASE_VERSION_BINDINGS_OR_TARGET_MISMATCH');
  if(expected!==undefined) need(version.annotations?.['workers/tag']===expected&&HEX.test(hash)&&
    version.annotations?.['workers/message']==='git:'+expected+' bundle:'+hash,'AEGIS_RELEASE_VERSION_SHA_MISMATCH');
}
export function uploadVersion(lines) {
  const records=lines.trim().split('\n').map(line=>JSON.parse(line)).filter(row=>row.type==='version-upload');
  need(records.length===1&&records[0].worker_name===TARGET.worker&&UUID.test(records[0].version_id??''),
    'AEGIS_RELEASE_UPLOAD_RECEIPT_TARGET_MISMATCH');
  return records[0].version_id;
}
export function validateArt(bytes) {
  need(digest(bytes)===TARGET.art,'AEGIS_RELEASE_APPROVED_ART_MISMATCH');
}
export function validateHealth(body) {
  need(body?.service===TARGET.worker&&body.status==='reachable'&&body.scope==='public-web-worker-only'&&
    body.privateSecurityRuntime==='not-connected','AEGIS_RELEASE_PUBLIC_SCOPE_MISMATCH');
}
export function validateBundleReceipt({expected,receipt,stagedReceipt,archive,rebuilt,manifest}) {
  need(receipt?.schemaVersion===1&&receipt.headSha===expected&&receipt.scope==='aegis-public-worker-only'&&
    receipt.preparedOnly===true&&receipt.uploaded===false&&receipt.deployed===false&&receipt.runtimeVerified===false&&
    exactList(receipt.files?.map(x=>x.path),files)&&receipt.files.every(x=>HEX.test(x.sha256))&&
    JSON.stringify(receipt)===JSON.stringify(stagedReceipt),'AEGIS_RELEASE_SEALED_SOURCE_MISMATCH');
  need(exactList(Object.keys(archive),bundleFiles)&&exactList(Object.keys(rebuilt),bundleFiles),'AEGIS_RELEASE_PUBLIC_BUNDLE_SCOPE_MISMATCH');
  const lines=manifest.trim().split('\n');
  need(lines.length===bundleFiles.length&&bundleFiles.every(name=>
    lines.includes(digest(archive[name])+'  bundle/'+name)&&digest(archive[name])===digest(rebuilt[name])),
    'AEGIS_RELEASE_PREPARED_BUNDLE_BYTES_MISMATCH');
}
export function validateResponse({expectedStatus,status,expectedType,type,cache,expectedBytes,bytes,method}) {
  need(status===expectedStatus&&type===expectedType&&cache==='no-store','AEGIS_RELEASE_RUNTIME_RESPONSE_MISMATCH');
  need(method==='HEAD'?bytes.length===0:digest(expectedBytes)===digest(bytes),'AEGIS_RELEASE_RUNTIME_BYTES_MISMATCH');
}

function git(...args) {
  return execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
}
async function request(url,token,label) {
  const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000),
    headers:{accept:'application/json',...(token?{authorization:'Bearer '+token}:{})}});
  need(res.ok,label);return res.json();
}
async function gate(e,requireApproval=false) {
  need(e.GH_TOKEN&&SHA.test(e.EXPECTED_HEAD_SHA??'')&&POS.test(e.CANDIDATE_RUN_ID??''),'AEGIS_RELEASE_INPUTS_UNAVAILABLE');
  const api='https://api.github.com/repos/'+TARGET.repository;
  const get=(p)=>request(api+p,e.GH_TOKEN,'AEGIS_RELEASE_GITHUB_READ_FAILED');
  const [main,environment,workflow,run,artifacts,...runs]=await Promise.all([
    get('/git/ref/heads/main'),get('/environments/production'),get('/actions/workflows/public-worker-candidate.yml'),
    get('/actions/runs/'+e.CANDIDATE_RUN_ID),get('/actions/runs/'+e.CANDIDATE_RUN_ID+'/artifacts?per_page=100'),
    ...workflows.map(name=>get('/actions/workflows/'+name+'/runs?branch=main&event=push&per_page=1&head_sha='+e.EXPECTED_HEAD_SHA))
  ]);
  validateGate({repo:e.GITHUB_REPOSITORY,ref:e.GITHUB_REF,event:e.GITHUB_EVENT_NAME,actor:e.GITHUB_ACTOR,actorId:e.GITHUB_ACTOR_ID,
    triggeringActor:e.GITHUB_TRIGGERING_ACTOR,expected:e.EXPECTED_HEAD_SHA,runSha:e.GITHUB_SHA,checkout:git('rev-parse','HEAD'),
    main:main.object?.sha,environment,ci:Object.fromEntries(workflows.map((n,i)=>[n,runs[i]])),
    candidateRunId:e.CANDIDATE_RUN_ID,previous:e.EXPECTED_PREVIOUS_VERSION,releaseRunId:e.GITHUB_RUN_ID,runAttempt:e.GITHUB_RUN_ATTEMPT,serialized:e.CONFIRM_SERIALIZED_RELEASE,tokenScopeReviewed:e.CONFIRM_TOKEN_SCOPE_REVIEW});
  const artifact=validateCandidate({expected:e.EXPECTED_HEAD_SHA,candidateRunId:e.CANDIDATE_RUN_ID,workflow,run,artifacts});
  if(requireApproval) {
    const [releaseRun,approvals]=await Promise.all([get('/actions/runs/'+e.GITHUB_RUN_ID),get('/actions/runs/'+e.GITHUB_RUN_ID+'/approvals')]);
    validateApproval({environment,actor:e.GITHUB_ACTOR,triggeringActor:e.GITHUB_TRIGGERING_ACTOR,approvals,run:releaseRun,
      expected:e.EXPECTED_HEAD_SHA,releaseRunId:e.GITHUB_RUN_ID});
  }
  return artifact;
}
// GitHub's digest covers the exact archive bytes, not the extracted file list.
export async function extractExactZip(zip,destination) {
  const script=`import pathlib,stat,sys,zipfile
src,dst=map(pathlib.Path,sys.argv[1:])
names={'bundle/README.md','bundle/worker.js','bundle/worker.js.map','bundle-sha256sums.txt','source-receipt.json'}
with zipfile.ZipFile(src) as z:
 infos=z.infolist()
 files=[i for i in infos if not i.is_dir()]
 dirs=[i.filename for i in infos if i.is_dir()]
 if set(i.filename for i in files)!=names or len(files)!=len(names) or any(n!='bundle/' for n in dirs) or len(dirs)>1:
  raise ValueError('zip scope')
 if any((i.external_attr >> 16)&0o170000 not in (0,stat.S_IFREG) or i.flag_bits&1 or i.file_size>32*1024*1024 for i in files) or sum(i.file_size for i in files)>64*1024*1024:
  raise ValueError('zip file')
 dst.mkdir()
 (dst/'bundle').mkdir()
 for i in files:
  with (dst/i.filename).open('xb') as f:
   f.write(z.read(i))
`;
  try{execFileSync('python3',['-c',script,zip,destination],{stdio:'pipe',timeout:30000});}
  catch{throw Error('AEGIS_RELEASE_ARTIFACT_ZIP_SCOPE_MISMATCH');}
}
async function downloadArtifact(e,requireApproval=false) {
  const artifact=await gate(e,requireApproval);
  const url='https://api.github.com/repos/'+TARGET.repository+'/actions/artifacts/'+artifact.id+'/zip';
  const first=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(30000),
    headers:{authorization:'Bearer '+e.GH_TOKEN,accept:'application/vnd.github+json'}});
  need(first.status===302,'AEGIS_RELEASE_ARTIFACT_REDIRECT_REQUIRED');
  const signed=new URL(first.headers.get('location')??'');
  // The short-lived storage URL receives no GitHub or Cloudflare credential.
  need(signed.protocol==='https:'&&!signed.username&&!signed.password&&
    (signed.hostname.endsWith('.blob.core.windows.net')||signed.hostname.endsWith('.githubusercontent.com')),
    'AEGIS_RELEASE_ARTIFACT_DOWNLOAD_HOST_MISMATCH');
  const response=await fetch(signed,{redirect:'error',signal:AbortSignal.timeout(90000)});
  need(response.ok&&response.body,'AEGIS_RELEASE_ARTIFACT_DOWNLOAD_FAILED');
  const reader=response.body.getReader();let count=0;const chunks=[];
  for(;;){const {done,value}=await reader.read();if(done)break;count+=value.length;
    need(count<=MAX_ZIP&&count<=artifact.size_in_bytes,'AEGIS_RELEASE_ARTIFACT_SIZE_MISMATCH');chunks.push(Buffer.from(value));}
  const bytes=Buffer.concat(chunks);validateArtifactZip(bytes,artifact);
  const zip=join(e.RUNNER_TEMP,'aegis-approved-artifact.zip');
  await writeFile(zip,bytes,{mode:0o600,flag:'wx'});
  await extractExactZip(zip,join(e.RUNNER_TEMP,'aegis-approved-artifact'));
}
async function verifiedBundle(e,artifact,stageUpload=false) {
  const temp=e.RUNNER_TEMP;
  need(temp&&typeof temp==='string','AEGIS_RELEASE_RUNNER_TEMP_REQUIRED');
  const archived=join(temp,'aegis-approved-artifact'), staged=join(temp,'aegis-release-staged');
  validateArtifactZip(await readFile(join(temp,'aegis-approved-artifact.zip')),artifact);
  need(exactList(await readdir(archived),['bundle','bundle-sha256sums.txt','source-receipt.json']),
    'AEGIS_RELEASE_ARTIFACT_SCOPE_MISMATCH');
  const readRegular=async(path)=>{
    need((await lstat(path)).isFile(),'AEGIS_RELEASE_ARTIFACT_NONREGULAR_FILE');
    return readFile(path);
  };
  const readBundle=async(dir)=>{
    need((await lstat(dir)).isDirectory()&&exactList(await readdir(dir),bundleFiles),'AEGIS_RELEASE_PUBLIC_BUNDLE_SCOPE_MISMATCH');
    return Object.fromEntries(await Promise.all(bundleFiles.map(async n=>[n,await readRegular(join(dir,n))])));
  };
  const receipt=JSON.parse((await readRegular(join(archived,'source-receipt.json'))).toString('utf8'));
  const archiveBundle=await readBundle(join(archived,'bundle'));
  const rebuiltBundle=await readBundle(join(staged,'bundle'));
  validateBundleReceipt({expected:e.EXPECTED_HEAD_SHA,receipt,stagedReceipt:JSON.parse(await readFile(join(staged,'source-receipt.json'),'utf8')),
    archive:archiveBundle,rebuilt:rebuiltBundle,
    manifest:(await readRegular(join(archived,'bundle-sha256sums.txt'))).toString('utf8')});
  // Existing preparation verifier checks exact staging/source bytes and the three bundled module source-map entries.
  execFileSync(process.execPath,['scripts/aegis-public-candidate.mjs','check',staged],{env:{PATH:e.PATH,HOME:e.HOME,GITHUB_REF:e.GITHUB_REF,EXPECTED_HEAD_SHA:e.EXPECTED_HEAD_SHA},stdio:'pipe'});
  const worker=(await import(pathToFileURL(join(staged,'source','web','worker.mjs')).href)).default;
  const art=await worker.fetch(new Request('https://'+TARGET.hosts[1]+'/assets/greek-sanctuary.webp'));
  need(art.status===200,'AEGIS_RELEASE_APPROVED_ART_UNAVAILABLE');validateArt(Buffer.from(await art.arrayBuffer()));
  const approvedBytes=archiveBundle['worker.js'];
  const upload=join(temp,'aegis-release-upload');
  if(stageUpload){
    await mkdir(upload);
    await writeFile(join(upload,'worker.js'),approvedBytes,{mode:0o600,flag:'wx'});
    await writeFile(join(upload,'wrangler.toml'),UPLOAD_CONFIG,{mode:0o600,flag:'wx'});
  }
  return {staged,worker,upload,approvedDigest:digest(approvedBytes)};
}
async function publish(e) {
  const artifact=await gate(e,true);
  const {worker,upload,approvedDigest}=await verifiedBundle(e,artifact,true);
  const wrangler=join(e.RUNNER_TEMP,'aegis-wrangler','node_modules','.bin','wrangler');
  const config=join(upload,'wrangler.toml');
  const dryRun=join(e.RUNNER_TEMP,'aegis-no-bundle-proof');
  const validateUpload=async()=>validateUploadBundle({bytes:await readFile(join(upload,'worker.js')),expectedDigest:approvedDigest,
    config:await readFile(config,'utf8'),entries:await readdir(upload)});
  await validateUpload();
  // Execute the same pinned no-bundle mode without credentials and attest its actual output before any provider mutation.
  execFileSync(wrangler,['versions','upload','--no-bundle','--dry-run','--config',config,'--outdir',dryRun],{
    cwd:upload,stdio:'pipe',timeout:120000,maxBuffer:4194304,
    env:{PATH:e.PATH,HOME:e.HOME,WRANGLER_SEND_METRICS:'false'}
  });
  validateNoBundleDryRun({bytes:await readFile(join(dryRun,'worker.js')),expectedDigest:approvedDigest,entries:await readdir(dryRun)});
  validateAccount(e.CLOUDFLARE_ACCOUNT_ID);
  need(typeof e.CLOUDFLARE_API_TOKEN==='string'&&/^[!-~]+$/.test(e.CLOUDFLARE_API_TOKEN),'AEGIS_RELEASE_DEDICATED_TOKEN_REQUIRED');
  const cfApi='https://api.cloudflare.com/client/v4/accounts/'+e.CLOUDFLARE_ACCOUNT_ID+'/workers';
  const cf=async path=>{const r=await request(cfApi+path,e.CLOUDFLARE_API_TOKEN,'AEGIS_RELEASE_CLOUDFLARE_READ_FAILED');need(r.success===true,'AEGIS_RELEASE_CLOUDFLARE_NO_CONFIRMATION');return r.result;};
  const script='/scripts/'+TARGET.worker;
  const domains=async()=>{for(const host of TARGET.hosts)validateDomains(await cf('/domains?hostname='+host+'&service='+TARGET.worker),host);};
  const previous=e.EXPECTED_PREVIOUS_VERSION;
  const active=async()=>activeVersion(await cf(script+'/deployments'));
  await domains();need(await active()===previous,'AEGIS_RELEASE_ACTIVE_PREVIOUS_CHANGED');
  validateVersion(await cf(script+'/versions/'+previous),previous);
  const report=join(e.RUNNER_TEMP,'aegis-public-upload.ndjson');
  await access(report).then(()=>{throw Error('AEGIS_RELEASE_UPLOAD_OUTPUT_ALREADY_EXISTS');},err=>{need(err.code==='ENOENT','AEGIS_RELEASE_UPLOAD_OUTPUT_UNAVAILABLE');});
  await validateUpload();
  invokeWrangler({mode:'upload',uploadDirectory:upload,e,approvedDigest});
  const candidate=uploadVersion(await readFile(report,'utf8'));
  validateVersion(await cf(script+'/versions/'+candidate),candidate,e.EXPECTED_HEAD_SHA,approvedDigest);
  await gate(e,true);await domains();need(await active()===previous,'AEGIS_RELEASE_ACTIVE_PREVIOUS_CHANGED');
  await validateUpload();
  if(e.GITHUB_STEP_SUMMARY)await appendFile(e.GITHUB_STEP_SUMMARY,
    'Source '+e.EXPECTED_HEAD_SHA+'; verified local upload SHA256 '+approvedDigest+'; prior version '+previous+'; candidate '+candidate+' (not yet promoted).\n');
  invokeWrangler({mode:'promote',uploadDirectory:upload,e,candidate});
  const routes=['/','/welcome','/signup','/login','/workspace','/assets/greek-sanctuary.webp'];
  for(let attempt=0;attempt<4;attempt++){
    try{
      need(await active()===candidate,'AEGIS_RELEASE_CANDIDATE_NOT_ACTIVE');await domains();
      validateVersion(await cf(script+'/versions/'+candidate),candidate,e.EXPECTED_HEAD_SHA,approvedDigest);
      for(const host of TARGET.hosts){
        const origin='https://'+host;
        const health=await request(origin+'/health',null,'AEGIS_RELEASE_PUBLIC_HEALTH_UNAVAILABLE');validateHealth(health);
        for(const path of routes)for(const method of ['GET','HEAD']){
          const expected=await worker.fetch(new Request(origin+path,{method}));
          const actual=await fetch(origin+path,{method,redirect:'error',signal:AbortSignal.timeout(15000)});
          validateResponse({expectedStatus:expected.status,status:actual.status,expectedType:expected.headers.get('content-type'),
            type:actual.headers.get('content-type'),cache:actual.headers.get('cache-control'),
            expectedBytes:Buffer.from(await expected.arrayBuffer()),bytes:Buffer.from(await actual.arrayBuffer()),method});
        }
      }
      if(e.GITHUB_STEP_SUMMARY)await appendFile(e.GITHUB_STEP_SUMMARY,'Provider version and exact public route bytes verified at 100%; private runtime remains disconnected. Browser/device verification still independent.\n');
      console.log('AEGIS_PUBLIC_RELEASE_PROVIDER_AND_ROUTE_BYTES_VERIFIED');return;
    }catch{if(attempt<3)await delay(3000);}
  }
  throw Error('AEGIS_RELEASE_PROMOTION_ATTEMPTED_READBACK_FAILED_INSPECT_PROVIDER_NO_AUTORETRY_OR_ROLLBACK');
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{
    const command=process.argv[2];
    if(command==='gate')await gate(process.env);
    else if(command==='download')await downloadArtifact(process.env);
    else if(command==='download-approved')await downloadArtifact(process.env,true);
    else if(command==='approval')await gate(process.env,true);
    else if(command==='bundle')await verifiedBundle(process.env,await gate(process.env));
    else if(command==='release')await publish(process.env);
    else throw Error('AEGIS_RELEASE_UNKNOWN_COMMAND');
  }catch(error){console.error(/^AEGIS_RELEASE_[A-Z_]+$/.test(error?.message??'')?error.message:'AEGIS_RELEASE_BLOCKED');process.exitCode=1;}
}
