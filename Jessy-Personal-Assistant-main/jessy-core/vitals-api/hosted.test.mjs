import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHostedApp} from './hosted-server.mjs';
const origin='http://127.0.0.1';
async function serve(t,options={}){
 const app=createHostedApp({origin,...options});
 const server=app.listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const base='http://127.0.0.1:'+server.address().port;
 const request=(route,body={},token,headers={})=>fetch(base+route,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...headers},body:JSON.stringify(body)});
 const open=async()=>{const r=await request('/api/demo/session');assert.equal(r.status,201);return r.json();};
 const command=(token,body)=>request('/api/demo/command',body,token);
 return {base,request,open,command};
}
test('hosted sessions use isolated SQLite state and fixed vitals; resetting restores seed',async t=>{
 const {open,command}=await serve(t);
 const a=await open(),b=await open();assert.notEqual(a.token,b.token);
 assert.equal(a.state.records.length,4);
 let r=await command(a.token,{command:'reading',preset:'afternoon'});
 assert.equal(r.status,200);const s=(await r.json()).state;
 assert.equal(s.records.length,5);assert.equal(s.records.at(-1).glucose,118);
 r=await command(b.token,{command:'ask',question:0});
 const other=(await r.json()).state;assert.equal(other.records.length,4);assert.equal(other.chat.length,1);
 r=await command(a.token,{command:'reset'});assert.deepEqual((await r.json()).state,a.state);
});
test('simulated workflow cannot dispatch; decisions are one-time',async t=>{
 const {open,command}=await serve(t);const {token}=await open();
 let r=await command(token,{command:'prepare',kind:'wellness-follow-up'});
 const state=(await r.json()).state;const item=state.items[0];
 assert.equal(item.payload.test,true);assert.equal(item.destination,'Simulated n8n webhook');
 r=await command(token,{command:'decide',id:item.id,decision:'simulated'});
 assert.equal((await r.json()).state.items[0].status,'simulated');
 assert.equal((await command(token,{command:'decide',id:item.id,decision:'denied'})).status,409);
 assert.equal((await command(token,{command:'prepare',kind:'emergency'})).status,400);
});
test('private inputs, extra fields, cross-origin requests and operator paths rejected',async t=>{
 const {base,open,request,command}=await serve(t);const {token}=await open();
 assert.equal((await command(token,{command:'reading',preset:'morning',glucose:121})).status,400);
 assert.equal((await command(token,{command:'ask',question:'private text'})).status,400);
 assert.equal((await command(token,{command:'prepare',kind:'constructor'})).status,400);
 assert.equal((await command('invalid',{command:'reset'})).status,401);
 assert.equal((await request('/api/demo/session',{},null,{Origin:'https://other.invalid'})).status,403);
 assert.equal((await request('/api/demo/session',{extra:'x'.repeat(1200)})).status,413);
 assert.equal((await request('/api/vitals',{},token)).status,404);
 assert.equal((await fetch(base+'/clone',{method:'POST'})).status,404);
 assert.equal((await fetch(base+'/health')).status,200);
 assert.equal((await fetch(base+'/api/demo/session')).status,403);
});
test('workspace expires after inactivity; shared session and request capacities bounded',async t=>{
 let time=1700000000000;const {open,command,request}=await serve(t,{now:()=>time});
 const a=await open();time+=30*60*1000+1;
 assert.equal((await command(a.token,{command:'reset'})).status,401);
 for(let i=0;i<128;i++)await open();
 assert.equal((await request('/api/demo/session')).status,503);
 for(let i=0;i<110;i++)await request('/api/demo/session');
 assert.equal((await request('/api/demo/session')).status,429);
});
test('records, responses and workflows are capped',async t=>{
 const {open,command}=await serve(t);const {token}=await open();
 let r;
 for(let i=0;i<36;i++)r=await command(token,{command:'reading',preset:'evening'});
 assert.equal((await r.json()).state.records.length,40);
 assert.equal((await command(token,{command:'reading',preset:'morning'})).status,409);
 for(let i=0;i<6;i++)r=await command(token,{command:'ask',question:1});
 assert.equal((await r.json()).state.chat.length,4);
 for(let i=0;i<19;i++)r=await command(token,{command:'prepare',kind:'calm-session'});
 assert.equal((await r.json()).state.items.length,20);
 assert.equal((await command(token,{command:'prepare',kind:'calm-session'})).status,409);
});
