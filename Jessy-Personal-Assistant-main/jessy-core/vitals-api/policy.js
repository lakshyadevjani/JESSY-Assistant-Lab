const {randomUUID}=require('node:crypto');
const {isText}=require('./security');
const ACTIONS=Object.freeze({
 'emergency': 'Operator-approved notification test; not an emergency.',
 'calm-escalation': 'Operator-approved calm workflow test; no personal data.',
 'calm-session': 'Operator-approved session workflow test; no personal data.'
});
const AI_URL='https://api.groq.com/openai/v1/chat/completions';
const MAX_RESPONSE=256*1024;
class PolicyError extends Error {
 constructor(status,message){super(message);this.status=status;}
}
async function boundedJson(response,max=MAX_RESPONSE){
 if(!response.body) throw new Error('Empty upstream response');
 const reader=response.body.getReader();let length=0;const parts=[];
 try{
  while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>max)throw new Error('Too large');parts.push(Buffer.from(value));}
  return JSON.parse(Buffer.concat(parts).toString('utf8'));
 }finally{await reader.cancel().catch(()=>{});}
}
function webhookUrl(base,name){
 const u=new URL(base);
 // n8n lives on the same host. The operator configures the destination; user inputs never control it.
 if(u.protocol!=='http:' || !['127.0.0.1','localhost','[::1]'].includes(u.hostname) || u.username || u.password || u.search || u.hash || u.pathname!=='/webhook/') throw new Error('Expected a loopback /webhook/ URL');
 return new URL(name,u);
}
function policyConfig(env){
 const workflowBase=env.N8N_WEBHOOK_BASE||'http://127.0.0.1:5678/webhook/';
 const workflowToken=env.N8N_WEBHOOK_TOKEN||'';
 const allowActions=env.JESSY_ENABLE_WEBHOOK_ACTIONS==='true' && workflowToken.length>=32;
 if(workflowToken) webhookUrl(workflowBase,'get-calm-logs');
 return {aiEnabled:env.JESSY_ENABLE_EXTERNAL_AI==='true' && Boolean(env.GROQ_API_KEY),aiKey:env.GROQ_API_KEY||'',workflowBase,workflowToken,allowActions,workflowRead:workflowToken.length>=32};
}
async function generateReply(config,{prompt,history=[],consent,mode='chat'},fetcher=fetch){
 if(consent!==true)throw new PolicyError(403,'Explicit consent to send text to Groq is required');
 if(!config.aiEnabled)throw new PolicyError(503,'External AI is not configured and enabled');
 if(!isText(prompt,4000)||!Array.isArray(history)||history.length>10||!history.every(item=>['user','assistant'].includes(item.role)&&isText(item.content,4000)))throw new PolicyError(400,'Invalid conversation');
 const system=mode==='debate'?'You are a Socratic debate partner. Ask respectful questions, challenge assumptions, and avoid medical, legal or financial advice.':'You are a helpful personal productivity assistant. Do not provide medical diagnosis or act as an emergency service. No tools are available; never claim to have performed external actions.';
 try{
  const response=await fetcher(AI_URL,{method:'POST',headers:{Authorization:'Bearer '+config.aiKey,'Content-Type':'application/json'},body:JSON.stringify({model:'llama-3.1-8b-instant',messages:[{role:'system',content:system},...history,{role:'user',content:prompt}],temperature:0.7,max_tokens:700}),signal:AbortSignal.timeout(15000),redirect:'error'});
  if(!response.ok){await response.body?.cancel();throw new Error('Provider returned error');}
  const data=await boundedJson(response);
  const reply=data.choices?.[0]?.message?.content;
  if(!isText(reply,12000)) throw new Error('Invalid provider response');
  return reply;
 }catch{throw new PolicyError(502,'AI provider unavailable; no reply was saved');}
}
function createActionStore(db,config,fetcher=fetch){
 db.exec(`CREATE TABLE IF NOT EXISTS action_requests (
   id TEXT PRIMARY KEY, kind TEXT NOT NULL, payload TEXT NOT NULL, status TEXT NOT NULL,
   created_at TEXT NOT NULL, decided_at TEXT, completed_at TEXT
 )`);
 // A process restart while a request was in flight cannot establish delivery. Never retry automatically.
 db.prepare("UPDATE action_requests SET status='unknown',completed_at=? WHERE status='dispatching'").run(new Date().toISOString());
 const find=id=>db.prepare('SELECT * FROM action_requests WHERE id=?').get(id);
 const format=row=>({...row,payload:JSON.parse(row.payload),destination:config.workflowRead?webhookUrl(config.workflowBase,row.kind).href:'n8n not configured'});
 const expire=()=>db.prepare("UPDATE action_requests SET status='expired',decided_at=? WHERE status='pending' AND created_at<?").run(new Date().toISOString(),new Date(Date.now()-15*60*1000).toISOString());
 return {
  list(){expire();return db.prepare('SELECT * FROM action_requests ORDER BY created_at DESC LIMIT 100').all().map(format)},
  create(kind){
   if(!Object.hasOwn(ACTIONS,kind))throw new PolicyError(400,'Unknown action');
   expire();
   if(db.prepare("SELECT COUNT(*) AS n FROM action_requests WHERE status='pending'").get().n>=20)throw new PolicyError(429,'Resolve pending requests first');
   const id=randomUUID(),created=new Date().toISOString();
   const payload={requestId:id,timestamp:created,message:ACTIONS[kind],test:true};
   db.prepare("INSERT INTO action_requests(id,kind,payload,status,created_at) VALUES(?,?,?,'pending',?)").run(id,kind,JSON.stringify(payload),created);
   return format(find(id));
  },
  async decide(id,decision){
   if(!['approve','deny'].includes(decision))throw new PolicyError(400,'Invalid decision');
   expire();const row=find(id);if(!row)throw new PolicyError(404,'Action not found');
   if(row.status!=='pending')throw new PolicyError(409,'Action is no longer pending');
   if(decision==='approve'&&!config.allowActions)throw new PolicyError(503,'Webhook dispatch is disabled');
   const next=decision==='deny'?'denied':'dispatching';
   const changed=db.prepare("UPDATE action_requests SET status=?,decided_at=? WHERE id=? AND status='pending'").run(next,new Date().toISOString(),id);
   if(changed.changes!==1)throw new PolicyError(409,'Action is no longer pending');
   if(next==='denied')return format(find(id));
   let outcome='unknown';
   try{
    const result=await fetcher(webhookUrl(config.workflowBase,row.kind),{method:'POST',headers:{'Content-Type':'application/json','X-Jessy-Webhook-Token':config.workflowToken},body:row.payload,signal:AbortSignal.timeout(15000),redirect:'error'});
    if(result.ok)outcome='accepted'; // only HTTP acknowledgement, not proof of downstream delivery
    await result.body?.cancel();
   }catch{/* Ambiguous transport failure: no automatic retry. */}
   db.prepare("UPDATE action_requests SET status=?,completed_at=? WHERE id=? AND status='dispatching'").run(outcome,new Date().toISOString(),id);
   return format(find(id));
  }
 };
}
module.exports={ACTIONS,PolicyError,policyConfig,webhookUrl,boundedJson,generateReply,createActionStore};
