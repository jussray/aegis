import test from 'node:test';
import assert from 'node:assert/strict';
import {domains, assessReview} from '../review.mjs';
const valid={target:'Synthetic service v1',scope:'Documentation only',owner:'Reviewer',domains:Object.fromEntries(domains.map(d=>[d.id,{status:'unverified',note:'Independent evidence still needed'}]))};
test('all ten domains require a disposition and supporting note',()=>{assert.equal(domains.length,10);assert.equal(assessReview(valid).status,'READY_FOR_MANUAL_REVIEW');assert.equal(assessReview({...valid,domains:{}}).missing.length,10);});
test('missing preflight and invalid notes hold the review',()=>{assert.equal(assessReview({}).status,'INCOMPLETE');assert.equal(assessReview({...valid,owner:' '}).status,'INCOMPLETE');const id=domains[0].id;assert.equal(assessReview({...valid,domains:{...valid.domains,[id]:{status:'not_applicable',note:''}}}).status,'INCOMPLETE');});
test('manual status cannot assert independent verification or grant authority',()=>{const r=assessReview({...valid,verified:true,approved:true});assert.equal(r.evidence,'UNVERIFIED');assert.equal(r.authority,'NONE');});
test('unknown dispositions and oversized input fail closed',()=>{const id=domains[0].id;assert.equal(assessReview({...valid,domains:{...valid.domains,[id]:{status:'verified',note:'claimed'}}}).status,'INCOMPLETE');assert.equal(assessReview({...valid,target:'x'.repeat(2001)}).status,'INCOMPLETE');});
