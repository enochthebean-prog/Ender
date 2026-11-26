const {test}=require('node:test'), assert=require('node:assert/strict');
let lib;try{lib=require('./stream.js');}catch{}
test('complete sentences are available before the final response',()=>{
 assert.ok(lib,'stream utilities are missing');
 assert.deepEqual(lib.sentences('Hello there. Still generating'),{ready:['Hello there.'],rest:'Still generating'});
});
test('abbreviations and decimals do not split the audio queue',()=>{
 assert.ok(lib);assert.deepEqual(lib.sentences('Dr. Smith paid 2.5 dollars. Next'),{ready:['Dr. Smith paid 2.5 dollars.'],rest:'Next'});
});
test('history keeps complete exchanges and latest question',()=>{
 assert.ok(lib); const h=[];for(let i=0;i<14;i++) h.push({role:'user',content:'Question '+i},{role:'assistant',content:'Answer '+i});
 const r=lib.history(h,'Latest'); assert.equal(r[0].role,'user');assert.equal(r.at(-1).content,'Latest');assert.ok(r.length<=19);
});
test('multi-segment final transcripts stay in one utterance',()=>{
 assert.ok(lib);const t=new lib.TurnBuffer();t.add(0,'Remind me',true);t.add(1,'to buy milk',true);t.add(1,'to buy milk',true);
 assert.equal(t.flush(),'Remind me to buy milk');assert.equal(t.flush(),'');
});
