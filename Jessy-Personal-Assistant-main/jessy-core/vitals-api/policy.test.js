const test=require('node:test');
const assert=require('node:assert/strict');
const Database=require('better-sqlite3');
const {policyConfig,webhookUrl,generateReply,boundedJson,createActionStore}=require('./policy');
const key='fixture-only';
const config=policyConfig({JESSY_ENABLE_EXTERNAL_AI:'true',GROQ_API_KEY:key,N8N_WEBHOOK_TOKEN:'t'.repeat(32),JESSY_ENABLE_WEBHOOK_ACTIONS:'true'});
test('external AI disabled by default and consent required; no upstream calls',async()=>{
 let calls=0;const fake=()=>{calls++;throw Error('unexpected fetch')};
 await assert.rejects(generateReply(config,{prompt:'Test',consent:false},fake),{status:403});
 await assert.rejects(generateReply(policyConfig({GROQ_API_KEY:key}),{prompt:'Test',consent:true},fake),{status:503});
 assert.equal(calls,0);
});
test('provider receives only consented text and bounded role-separated history',async()=>{
 let body;
 const result=await generateReply(config,{prompt:'fictional exercise',consent:true,history:[{role:'user',content:'fictional prior message'}]},async (url,options)=>{
  assert.equal(url,'https://api.groq.com/openai/v1/chat/completions');assert.equal(options.redirect,'error');body=JSON.parse(options.body);
  return Response.json({choices:[{message:{content:'fixture reply'}}]});
 });
 assert.equal(result,'fixture reply');assert.deepEqual(body.messages.slice(1),[{role:'user',content:'fictional prior message'},{role:'user',content:'fictional exercise'}]);
 await assert.rejects(generateReply(config,{prompt:'Test',consent:true,history:[{role:'system',content:'bad'}]},()=>assert.fail()),{status:400});
 await assert.rejects(generateReply(config,{prompt:'Test',consent:true},async()=>Response.json({message:'invalid response'})),{status:502});
});
test('upstream limits and webhook destinations reject oversized or non-loopback inputs',async()=>{
 await assert.rejects(boundedJson(Response.json({a:'x'.repeat(512)}),100));
 for(const input of ['https://example.com/webhook/','http://127.0.0.1/admin/','http://127.0.0.1/webhook/?foo=bar','http://user:pw@127.0.0.1/webhook/'])assert.throws(()=>webhookUrl(input,'emergency'));
 assert.equal(webhookUrl('http://127.0.0.1:5678/webhook/','emergency').href,'http://127.0.0.1:5678/webhook/emergency');
});
test('prepare and deny never dispatch; allowlisted fixed payload; disabled approval remains pending',async()=>{
 const db=new Database(':memory:');try{
  let calls=0;const store=createActionStore(db,policyConfig({}),()=>{calls++;throw Error('unexpected')});
  assert.throws(()=>store.create('arbitrary-url'),{status:400});const action=store.create('emergency');
  assert.equal(action.status,'pending');assert.equal(action.payload.test,true);assert.equal(calls,0);
  await assert.rejects(store.decide(action.id,'approve'),{status:503});
  assert.equal((await store.decide(action.id,'deny')).status,'denied');
  await assert.rejects(store.decide(action.id,'approve'),{status:409});
  assert.equal(calls,0);
 }finally{db.close();}
});
test('single approval dispatches exactly once even with concurrent duplicate review',async()=>{
 const db=new Database(':memory:');try{
  let calls=0,done;const gate=new Promise(r=>{done=r});
  const store=createActionStore(db,config,async(url,opts)=>{calls++;assert.equal(url.href,'http://127.0.0.1:5678/webhook/calm-session');assert.equal(JSON.parse(opts.body).test,true);await gate;return new Response(null,{status:204});});
  const action=store.create('calm-session');const first=store.decide(action.id,'approve');await assert.rejects(store.decide(action.id,'approve'),{status:409});done();assert.equal((await first).status,'accepted');assert.equal(calls,1);
 }finally{db.close();}
});
test('expired, failed, and interrupted actions cannot be silently retried',async()=>{
 const db=new Database(':memory:');try{
  const store=createActionStore(db,config,async()=>{throw Error('network')});
  const old=store.create('emergency');db.prepare('UPDATE action_requests SET created_at=? WHERE id=?').run(new Date(Date.now()-16*60*1000).toISOString(),old.id);
  await assert.rejects(store.decide(old.id,'approve'),{status:409});assert.equal(store.list().find(r=>r.id===old.id).status,'expired');
  const a=store.create('calm-escalation');assert.equal((await store.decide(a.id,'approve')).status,'unknown');await assert.rejects(store.decide(a.id,'approve'),{status:409});
  const b=store.create('calm-session');db.prepare("UPDATE action_requests SET status='dispatching' WHERE id=?").run(b.id);
  const restarted=createActionStore(db,config,()=>assert.fail());assert.equal(restarted.list().find(r=>r.id===b.id).status,'unknown');
 }finally{db.close();}
});
