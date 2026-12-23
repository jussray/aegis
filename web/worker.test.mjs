import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import worker from './worker.mjs';
const request=(path,method='GET')=>worker.fetch(new Request('https://aegis.jussco.company'+path,{method}));
test('public routes, truthful status and protected boundaries',async()=>{
for(const [path,status] of [['/',200],['/design-preview',200],['/health',200],['/robots.txt',200],['/welcome',200],['/signup',200],['/signup/invitation-request',200],['/login',200],['/workspace',503],['/unknown',404]]){
const r=await request(path);assert.equal(r.status,status,path);assert.equal(r.headers.get('cache-control'),'no-store');assert.match(r.headers.get('content-security-policy'),/form-action 'none'/);const h=await request(path,'HEAD');assert.equal(h.status,status);assert.equal(await h.text(),'');if(['/design-preview','/welcome','/signup','/signup/invitation-request','/login','/workspace'].includes(path))assert.equal(r.headers.get('x-robots-tag'),'noindex, nofollow');
}
const health=await (await request('/health')).json();assert.equal(health.privateSecurityRuntime,'not-connected');assert.equal(health.scope,'public-web-worker-only');assert.equal((await request('/login','POST')).status,405);assert.equal((await request('/login','POST')).headers.get('allow'),'GET, HEAD');
});
test('exact artwork hashes preserved',async()=>{for(const [name,hash] of Object.entries({guardian:'b94a5a52d1ce6f3412205c906e50b0269a52005bb6815be58c5eec5f5a0465c9',horizon:'09890ca8c481b389328b24039b7c2cf13e714e26837dc1b15ac617efac0e557e',citadel:'580ae14cf692e61cdb5c49f47b07eb508373239eeacb32dfed6be69be9a9f360'})){const r=await request('/assets/'+name+'.webp');assert.equal(r.headers.get('content-type'),'image/webp');assert.equal(createHash('sha256').update(Buffer.from(await r.arrayBuffer())).digest('hex'),hash);}});
test('real navigation, no credential collection; access template unchanged',async()=>{
const home=await (await request('/')).text();for(const anchor of ['home','command','protect','status','scope','ecosystem'])assert.match(home,new RegExp('id="'+anchor+'"'));assert.match(home,/prefers-reduced-motion/);assert.match(home,/scroll-behavior:auto/);
const invite=await request('/signup/invitation-request');assert.equal(invite.headers.get('content-disposition'),'attachment; filename="aegis-invitation-request.txt"');assert.equal(await invite.text(),'AEGIS — INVITATION REQUEST TEMPLATE\n\nNo information has been submitted. This file is a template only; it is not an account or invitation.\n\nShare through your existing authorized administrator channel. Do not include credentials, tokens or private security evidence.\n\nRequested role: [role]\nAuthorized scope: [scope]\nReason for request: [reason]\n');
for(const p of ['/welcome','/signup','/login','/workspace']){const html=await (await request(p)).text();assert.doesNotMatch(html,/<form|<input|<textarea/);assert.match(html,/name="robots"/);}
});
test('original Greek sanctuary is primary on every public journey screen; legacy artwork remains available',async()=>{
 const greek=await request('/assets/greek-sanctuary.webp');assert.equal(greek.status,200);assert.equal(greek.headers.get('content-type'),'image/webp');assert.equal(createHash('sha256').update(Buffer.from(await greek.arrayBuffer())).digest('hex'),'a2c990a924a7d505065f58dc6ca3ef57401300a1a0efa33ffe15b23b9744e4c6');
 const art=await request('/assets/sanctuary.svg');assert.equal(art.status,200);assert.match(art.headers.get('content-type'),/image\/svg\+xml/);const svg=await art.text();assert.match(svg,/<svg/);assert.doesNotMatch(svg,/<script|<foreignObject|<image/);
 for(const route of ['/','/welcome','/signup','/login','/workspace']){const html=await (await request(route)).text();assert.match(html,/src="\/assets\/greek-sanctuary\.webp"/);assert.doesNotMatch(html,/src="\/assets\/(guardian|horizon|citadel)\.webp"/);}
});

test('public discovery is canonical, bounded and has matching visible FAQs',async()=>{
 const root=await request('/');const html=await root.text();
 assert.match(html,/<title>Aegis \| Human-Authorized Defensive Security<\/title>/);
 assert.match(html,/<link rel="canonical" href="https:\/\/www\.aegis\.jussco\.company\/">/);
 const schema=JSON.parse(html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]);
 const faq=schema['@graph'].find(x=>x['@type']==='FAQPage');
 for(const {name,acceptedAnswer:{text}} of faq.mainEntity) {
  assert.ok(html.includes('<summary>'+name+'</summary><p>'+text+'</p>'));
 }
 const sitemap=await request('/sitemap.xml');assert.equal(sitemap.status,200);assert.match(sitemap.headers.get('content-type'),/application\/xml/);
 assert.deepEqual([... (await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]),['https://www.aegis.jussco.company/']);
 const robotsTxt=await (await request('/robots.txt')).text();assert.ok(robotsTxt.includes('Sitemap: https://www.aegis.jussco.company/sitemap.xml'));
 for(const p of ['/design-preview','/welcome','/signup','/login','/workspace','/health']){
  const response=await request(p);assert.equal(response.headers.get('x-robots-tag'),'noindex, nofollow');
  assert.ok(robotsTxt.includes('Disallow: '+p));
  if(p!=='/health')assert.doesNotMatch(await response.text(),/application\/ld\+json/);
 }
 const llms=await request('/llms.txt');assert.equal(llms.status,200);assert.match(await llms.text(),/private runtime and account access are not connected/);
});
