const test = require('node:test');
const assert = require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {mkdtemp,rm,readdir}=require('node:fs/promises');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const net=require('node:net');

test('real API: authenticated persistence and valid multipart audio reaches the handler', async t=>{
 const dir=await mkdtemp(join(tmpdir(),'jessy-regression-'));
 const listener=net.createServer();
 await new Promise((resolve,reject)=>listener.once('error',reject).listen(0,'127.0.0.1',resolve));
 const port=listener.address().port;
 await new Promise(resolve=>listener.close(resolve));
 const token='test-only-'+require('node:crypto').randomBytes(32).toString('hex');
 const child=spawn(process.execPath,['server.js'],{
   cwd:__dirname,env:{...process.env,HOST:'127.0.0.1',PORT:String(port),JESSY_API_TOKEN:token,JESSY_DATA_DIR:dir,WHISPER_MODEL:join(dir,'deliberately-absent-model'),GROQ_API_KEY:'',N8N_WEBHOOK_TOKEN:'',JESSY_ENABLE_EXTERNAL_AI:'false',JESSY_ENABLE_WEBHOOK_ACTIONS:'false'},stdio:'ignore'
 });
 t.after(async()=>{if(child.exitCode===null&&child.signalCode===null){child.kill();await once(child,'exit');}await rm(dir,{recursive:true,force:true});});
 const base='http://127.0.0.1:'+port;
 const headers={Authorization:'Bearer '+token};
 const deadline=Date.now()+10000;
 while(true){
  try{if((await fetch(base+'/api/auth',{headers})).ok)break;}catch{}
  if(child.exitCode!==null||Date.now()>deadline) assert.fail('API did not start');
  await new Promise(r=>setTimeout(r,100));
 }
 assert.equal((await fetch(base+'/api/vitals')).status,401);
 assert.equal((await fetch(base+'/api/actions')).status,401);
 const jsonPost=(path,data)=>fetch(base+path,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(data)});
 const capabilities=await (await fetch(base+'/api/capabilities',{headers})).json();
 assert.equal(capabilities.externalAI,false);assert.equal(capabilities.workflowDispatch,false);
 assert.equal((await jsonPost('/clone',{prompt:'fictional message'})).status,403);
 assert.equal((await jsonPost('/clone',{prompt:'fictional message',consent:true})).status,503);
 assert.deepEqual(await (await fetch(base+'/api/chats',{headers})).json(),[]);
 assert.equal((await jsonPost('/api/workflows/emergency',{})).status,403);
 assert.equal((await jsonPost('/api/actions',{kind:'unknown'})).status,400);
 const response=await jsonPost('/api/actions',{kind:'emergency',payload:{message:'do not forward'}});
 assert.equal(response.status,201);const action=await response.json();assert.equal(action.status,'pending');assert.equal(action.payload.test,true);assert.notEqual(action.payload.message,'do not forward');
 assert.equal((await jsonPost('/api/actions/'+action.id+'/decision',{decision:'approve'})).status,503);
 const denied=await jsonPost('/api/actions/'+action.id+'/decision',{decision:'deny'});assert.equal((await denied.json()).status,'denied');
 assert.equal((await jsonPost('/api/actions/'+action.id+'/decision',{decision:'approve'})).status,409);
 assert.equal((await jsonPost('/api/vitals',{glucose:'  '})).status,400);

 const post=await fetch(base+'/api/vitals',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({glucose:100,notes:'synthetic test'})});
 assert.equal(post.status,200);
 const values=await (await fetch(base+'/api/vitals',{headers})).json();
 assert.equal(values.length,1);assert.equal(values[0].glucose,100);
 // Valid audio MIME and one file must reach the missing-model handler, not fail the
 // multipart parser. No external speech model or real recording is needed.
 const form=new FormData();form.append('audio',new Blob([Buffer.from('RIFF synthetic test')],{type:'audio/wav'}),'synthetic.wav');
 const result=await fetch(base+'/api/speech-to-text',{method:'POST',headers,body:form});
 assert.equal(result.status,503);
 const cleanupDeadline=Date.now()+2000;
 while((await readdir(join(dir,'uploads'))).length && Date.now()<cleanupDeadline) await new Promise(r=>setTimeout(r,25));
 assert.deepEqual(await readdir(join(dir,'uploads')),[]);
});
